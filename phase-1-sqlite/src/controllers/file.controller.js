const { env } = require('../config/env');
const { getDb, runInTransaction } = require('../config/database');
const ApiError = require('../utils/apiError.util');
const asyncHandler = require('../utils/asyncHandler.util');
const { assertContractPartyOrAdmin } = require('./contract.controller');
const { validatePositiveInteger } = require('../utils/validation.util');
const {
  saveUploadedFile,
  isLocalStoredFilename,
  getSafeFileInfo,
  deleteFileIfExists,
  createDownloadStream,
} = require('../utils/file.util');

function pipeFileDownload(res, fileInfo) {
  res.setHeader('Content-Type', fileInfo.mimeType);
  res.setHeader('Content-Length', String(fileInfo.sizeBytes));
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileInfo.downloadName}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const stream = createDownloadStream(fileInfo.fullPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { message: 'Failed to stream file download' },
      });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

// --- Milestone Deliverable Files ---

const uploadMilestoneDeliverable = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');
  const db = getDb();

  const existing = await db.get(
    `SELECT m.*, ct.client_id, ct.freelancer_id, ct.status AS contract_status
     FROM milestones m
     INNER JOIN contracts ct ON ct.id = m.contract_id
     WHERE m.id = ?`,
    [milestoneId]
  );

  if (!existing) {
    throw new ApiError(404, 'Milestone not found');
  }

  if (Number(existing.freelancer_id) !== Number(req.user.id)) {
    throw new ApiError(
      403,
      'Access denied. Only the assigned freelancer can upload deliverables for this milestone'
    );
  }

  if (existing.contract_status !== 'active') {
    throw new ApiError(409, 'Cannot upload deliverables for an inactive contract');
  }

  if (!['pending', 'rejected'].includes(existing.status)) {
    throw new ApiError(
      409,
      `Deliverables can only be uploaded when milestone is pending or rejected (current status: ${existing.status})`
    );
  }

  const saved = await saveUploadedFile(
    env.uploadDir,
    req.file,
    `milestone-${milestoneId}`
  );

  let updatedMilestone;
  try {
    updatedMilestone = await runInTransaction(async (txDb) => {
      const current = await txDb.get('SELECT status FROM milestones WHERE id = ?', [
        milestoneId,
      ]);
      if (!current || !['pending', 'rejected'].includes(current.status)) {
        throw new ApiError(409, 'Milestone status changed before upload could finish');
      }

      await txDb.run(
        `UPDATE milestones
         SET deliverable_path = ?,
             status = 'submitted',
             submitted_at = CURRENT_TIMESTAMP,
             approved_at = NULL,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = ?`,
        [saved.storedFilename, milestoneId]
      );

      return txDb.get('SELECT * FROM milestones WHERE id = ?', [milestoneId]);
    });
  } catch (err) {
    await deleteFileIfExists(env.uploadDir, saved.storedFilename);
    throw err;
  }

  // Clean up previous local deliverable file only after DB update succeeds.
  if (
    existing.deliverable_path &&
    existing.deliverable_path !== saved.storedFilename
  ) {
    await deleteFileIfExists(env.uploadDir, existing.deliverable_path);
  }

  res.status(200).json({
    success: true,
    message: 'Milestone deliverable uploaded and submitted successfully',
    data: {
      milestone: updatedMilestone,
      file: {
        filename: saved.storedFilename,
        size_bytes: saved.sizeBytes,
        mime_type: saved.mimeType,
      },
    },
  });
});

const downloadMilestoneDeliverable = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');
  const db = getDb();

  const record = await db.get(
    `SELECT m.id, m.deliverable_path, ct.client_id, ct.freelancer_id
     FROM milestones m
     INNER JOIN contracts ct ON ct.id = m.contract_id
     WHERE m.id = ?`,
    [milestoneId]
  );

  if (!record) {
    throw new ApiError(404, 'Milestone not found');
  }

  assertContractPartyOrAdmin(record, req.user);

  if (!record.deliverable_path) {
    throw new ApiError(404, 'No deliverable file is attached to this milestone');
  }

  if (!isLocalStoredFilename(record.deliverable_path)) {
    throw new ApiError(
      400,
      'This milestone uses an external or invalid deliverable reference rather than a downloadable local file'
    );
  }

  const fileInfo = await getSafeFileInfo(env.uploadDir, record.deliverable_path);
  pipeFileDownload(res, fileInfo);
});

const deleteMilestoneDeliverable = asyncHandler(async (req, res) => {
  const milestoneId = validatePositiveInteger(req.params.id, 'Milestone ID');

  const previousPath = await runInTransaction(async (db) => {
    const record = await db.get(
      `SELECT m.id, m.status, m.deliverable_path, ct.freelancer_id
       FROM milestones m
       INNER JOIN contracts ct ON ct.id = m.contract_id
       WHERE m.id = ?`,
      [milestoneId]
    );

    if (!record) {
      throw new ApiError(404, 'Milestone not found');
    }

    if (
      req.user.role !== 'admin' &&
      Number(record.freelancer_id) !== Number(req.user.id)
    ) {
      throw new ApiError(
        403,
        'Access denied. Only the assigned freelancer or an admin can remove this deliverable'
      );
    }

    if (record.status === 'approved') {
      throw new ApiError(
        409,
        'Cannot delete deliverable from an approved milestone'
      );
    }

    if (!record.deliverable_path) {
      throw new ApiError(404, 'No deliverable file is attached to this milestone');
    }

    await db.run(
      `UPDATE milestones
       SET deliverable_path = NULL,
           status = CASE WHEN status = 'submitted' THEN 'pending' ELSE status END,
           submitted_at = CASE WHEN status = 'submitted' THEN NULL ELSE submitted_at END,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [milestoneId]
    );

    return record.deliverable_path;
  });

  await deleteFileIfExists(env.uploadDir, previousPath);

  res.status(200).json({
    success: true,
    message: 'Milestone deliverable removed successfully',
  });
});

const listContractFiles = asyncHandler(async (req, res) => {
  const contractId = validatePositiveInteger(req.params.contractId, 'Contract ID');
  const db = getDb();

  const contract = await db.get(
    'SELECT id, client_id, freelancer_id FROM contracts WHERE id = ?',
    [contractId]
  );
  if (!contract) {
    throw new ApiError(404, 'Contract not found');
  }

  assertContractPartyOrAdmin(contract, req.user);

  const milestones = await db.all(
    `SELECT id, title, status, deliverable_path, submitted_at, approved_at
     FROM milestones
     WHERE contract_id = ? AND deliverable_path IS NOT NULL
     ORDER BY id ASC`,
    [contractId]
  );

  const files = [];
  for (const m of milestones) {
    const isLocal = isLocalStoredFilename(m.deliverable_path);
    let sizeBytes = null;
    if (isLocal) {
      try {
        const info = await getSafeFileInfo(env.uploadDir, m.deliverable_path);
        sizeBytes = info.sizeBytes;
      } catch (_) {
        sizeBytes = null;
      }
    }
    files.push({
      milestone_id: m.id,
      milestone_title: m.title,
      milestone_status: m.status,
      filename: isLocal ? m.deliverable_path : null,
      is_local_file: isLocal,
      size_bytes: sizeBytes,
      submitted_at: m.submitted_at,
      approved_at: m.approved_at,
      download_url: isLocal ? `/api/v1/milestones/${m.id}/deliverable` : null,
    });
  }

  res.status(200).json({
    success: true,
    data: {
      contract_id: contractId,
      files,
    },
  });
});

// --- Gig Attachment Files ---

const uploadGigAttachment = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const db = getDb();

  const gig = await db.get('SELECT id, client_id, status, attachment_path FROM gigs WHERE id = ?', [
    gigId,
  ]);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }

  if (req.user.role !== 'admin' && Number(gig.client_id) !== Number(req.user.id)) {
    throw new ApiError(403, 'Access denied. Only the gig owner can upload attachments');
  }

  const saved = await saveUploadedFile(env.uploadDir, req.file, `gig-${gigId}`);

  try {
    await db.run(
      'UPDATE gigs SET attachment_path = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [saved.storedFilename, gigId]
    );
  } catch (err) {
    await deleteFileIfExists(env.uploadDir, saved.storedFilename);
    throw err;
  }

  if (gig.attachment_path && gig.attachment_path !== saved.storedFilename) {
    await deleteFileIfExists(env.uploadDir, gig.attachment_path);
  }

  res.status(200).json({
    success: true,
    message: 'Gig attachment uploaded successfully',
    data: {
      gig_id: gigId,
      file: {
        filename: saved.storedFilename,
        size_bytes: saved.sizeBytes,
        mime_type: saved.mimeType,
        download_url: `/api/v1/gigs/${gigId}/attachment`,
      },
    },
  });
});

const downloadGigAttachment = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const db = getDb();

  const gig = await db.get('SELECT id, attachment_path FROM gigs WHERE id = ?', [gigId]);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  if (!gig.attachment_path) {
    throw new ApiError(404, 'No attachment file is associated with this gig');
  }
  if (!isLocalStoredFilename(gig.attachment_path)) {
    throw new ApiError(400, 'Invalid attachment file reference');
  }

  const fileInfo = await getSafeFileInfo(env.uploadDir, gig.attachment_path);
  pipeFileDownload(res, fileInfo);
});

const deleteGigAttachment = asyncHandler(async (req, res) => {
  const gigId = validatePositiveInteger(req.params.id, 'Gig ID');
  const db = getDb();

  const gig = await db.get('SELECT id, client_id, attachment_path FROM gigs WHERE id = ?', [
    gigId,
  ]);
  if (!gig) {
    throw new ApiError(404, 'Gig not found');
  }
  if (req.user.role !== 'admin' && Number(gig.client_id) !== Number(req.user.id)) {
    throw new ApiError(403, 'Access denied. Only the gig owner can remove attachments');
  }
  if (!gig.attachment_path) {
    throw new ApiError(404, 'No attachment file is associated with this gig');
  }

  await db.run(
    'UPDATE gigs SET attachment_path = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [gigId]
  );
  await deleteFileIfExists(env.uploadDir, gig.attachment_path);

  res.status(200).json({
    success: true,
    message: 'Gig attachment removed successfully',
  });
});

module.exports = {
  uploadMilestoneDeliverable,
  downloadMilestoneDeliverable,
  deleteMilestoneDeliverable,
  listContractFiles,
  uploadGigAttachment,
  downloadGigAttachment,
  deleteGigAttachment,
};
