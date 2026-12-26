const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const ApiError = require('./apiError.util');

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.zip',
  '.doc',
  '.docx',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/csv',
  'application/json',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/zip',
  'application/x-zip-compressed',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const MIME_BY_EXTENSION = {
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function validateOriginalFilename(originalName) {
  if (typeof originalName !== 'string' || originalName.trim() === '') {
    throw new ApiError(400, 'File must have a valid filename');
  }
  if (originalName.includes('\0')) {
    throw new ApiError(400, 'Invalid filename');
  }
  if (originalName.includes('..') || originalName.includes('/') || originalName.includes('\\')) {
    throw new ApiError(400, 'Filename contains invalid path characters');
  }
  const cleaned = originalName.trim();
  if (cleaned.length > 180) {
    throw new ApiError(400, 'Filename is too long (max 180 characters)');
  }
  return cleaned;
}

function validateFileExtensionAndMime(originalName, mimeType) {
  const safeName = validateOriginalFilename(originalName);
  const ext = path.extname(safeName).toLowerCase();

  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new ApiError(
      400,
      `File type "${ext || 'unknown'}" is not allowed. Allowed types: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`
    );
  }

  if (!mimeType || !ALLOWED_MIME_TYPES.has(String(mimeType).toLowerCase())) {
    throw new ApiError(400, `Unsupported MIME type: ${mimeType || 'unknown'}`);
  }

  return { safeName, ext };
}

function generateSafeFilename(originalName, prefix = 'file') {
  const safeName = validateOriginalFilename(originalName);
  const ext = path.extname(safeName).toLowerCase();
  if (!ext || !ALLOWED_EXTENSIONS.has(ext)) {
    throw new ApiError(400, 'File extension is not allowed');
  }
  const safePrefix = String(prefix).replace(/[^a-z0-9_-]/gi, '').toLowerCase() || 'file';
  return `${safePrefix}-${crypto.randomUUID()}${ext}`;
}

function resolveSafeFilePath(baseDir, storedFilename) {
  if (typeof storedFilename !== 'string' || storedFilename.trim() === '') {
    throw new ApiError(400, 'Invalid stored filename');
  }
  if (
    storedFilename.includes('\0') ||
    storedFilename.includes('..') ||
    storedFilename.includes('/') ||
    storedFilename.includes('\\') ||
    path.isAbsolute(storedFilename)
  ) {
    throw new ApiError(400, 'Invalid file path');
  }

  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, storedFilename);

  if (!resolvedTarget.startsWith(`${resolvedBase}${path.sep}`)) {
    throw new ApiError(400, 'Path traversal detected');
  }

  return resolvedTarget;
}

async function saveUploadedFile(baseDir, file, prefix = 'deliverable') {
  if (!file || !file.buffer) {
    throw new ApiError(400, 'No file uploaded. Attach a file under field name "file"');
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw new ApiError(400, 'Uploaded file cannot be empty');
  }

  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(413, 'File exceeds the maximum allowed size of 5 MB');
  }

  validateFileExtensionAndMime(file.originalname, file.mimetype);
  const storedFilename = generateSafeFilename(file.originalname, prefix);
  const fullPath = resolveSafeFilePath(baseDir, storedFilename);

  await fsp.mkdir(baseDir, { recursive: true });
  await fsp.writeFile(fullPath, file.buffer, { flag: 'wx' });

  return {
    storedFilename,
    sizeBytes: file.buffer.length,
    mimeType: getMimeTypeForFilename(storedFilename),
  };
}

function getMimeTypeForFilename(filename) {
  const ext = path.extname(String(filename)).toLowerCase();
  return MIME_BY_EXTENSION[ext] || 'application/octet-stream';
}

function isLocalStoredFilename(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    return false;
  }
  return (
    !value.startsWith('http://') &&
    !value.startsWith('https://') &&
    !value.includes('/') &&
    !value.includes('\\') &&
    !value.includes('..') &&
    !value.includes('\0')
  );
}

async function getSafeFileInfo(baseDir, storedFilename) {
  const fullPath = resolveSafeFilePath(baseDir, storedFilename);
  let stats;
  try {
    stats = await fsp.stat(fullPath);
  } catch (err) {
    if (err.code === 'ENOENT') {
      throw new ApiError(404, 'File not found on server storage');
    }
    throw err;
  }

  if (!stats.isFile()) {
    throw new ApiError(404, 'Requested resource is not a downloadable file');
  }

  return {
    fullPath,
    sizeBytes: stats.size,
    mimeType: getMimeTypeForFilename(storedFilename),
    downloadName: path.basename(storedFilename),
  };
}

async function deleteFileIfExists(baseDir, storedFilename) {
  if (!isLocalStoredFilename(storedFilename)) {
    return false;
  }
  const fullPath = resolveSafeFilePath(baseDir, storedFilename);
  try {
    await fsp.unlink(fullPath);
    return true;
  } catch (err) {
    if (err.code === 'ENOENT') {
      return false;
    }
    throw err;
  }
}

function createDownloadStream(fullPath) {
  return fs.createReadStream(fullPath);
}

module.exports = {
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE_BYTES,
  validateOriginalFilename,
  validateFileExtensionAndMime,
  generateSafeFilename,
  resolveSafeFilePath,
  saveUploadedFile,
  getMimeTypeForFilename,
  isLocalStoredFilename,
  getSafeFileInfo,
  deleteFileIfExists,
  createDownloadStream,
};
