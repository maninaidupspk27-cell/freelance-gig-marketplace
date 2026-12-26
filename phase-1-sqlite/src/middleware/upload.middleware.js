const multer = require('multer');
const ApiError = require('../utils/apiError.util');
const {
  MAX_FILE_SIZE_BYTES,
  validateFileExtensionAndMime,
} = require('../utils/file.util');

const storage = multer.memoryStorage();

const uploader = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(req, file, cb) {
    try {
      validateFileExtensionAndMime(file.originalname, file.mimetype);
      cb(null, true);
    } catch (err) {
      cb(err, false);
    }
  },
});

function uploadSingleFile(fieldName = 'file') {
  return (req, res, next) => {
    uploader.single(fieldName)(req, res, (err) => {
      if (!err) {
        return next();
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return next(
            new ApiError(413, 'File exceeds the maximum allowed size of 5 MB')
          );
        }
        return next(new ApiError(400, `Upload error: ${err.message}`));
      }
      return next(err);
    });
  };
}

module.exports = { uploadSingleFile };
