const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { Upload, Booking, Hall, User } = require('../models');
const { upload: uploadConfig } = require('../config/jwt');
const { ROLES } = require('../utils/constants');
const bookingService = require('../services/bookingService');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const folder = file.mimetype.startsWith('image/') ? 'images' : 'documents';
    const uploadDir = path.join(__dirname, `../uploads/${folder}`);
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  if (uploadConfig.allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only JPEG, PNG, GIF, and PDF are allowed.'), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: uploadConfig.maxSize }
});

function resolveUploadPath(filePath) {
  if (!filePath) return null;
  if (/^[a-zA-Z]:[\\/]/.test(filePath)) return filePath;
  if (/^[\\/]{2}/.test(filePath)) return filePath;
  return path.join(__dirname, '..', filePath.replace(/^[/\\]+/, ''));
}

async function getAccessibleUpload(uploadId, user, { allowAdmin = false } = {}) {
  const upload = await Upload.findByPk(uploadId, {
    include: [
      {
        model: Booking,
        as: 'booking',
        attributes: ['id'],
        include: [{ model: Hall, as: 'hall', attributes: ['id', 'owner_id', 'manager_id'] }]
      }
    ]
  });

  if (!upload) {
    return { statusCode: 404, error: 'Upload not found' };
  }

  if (user.role === ROLES.ADMIN) {
    return allowAdmin ? { upload } : { statusCode: 403, error: 'Not authorized to delete this upload' };
  }

  const hall = upload.booking && upload.booking.hall;
  if (!hall || !bookingService.canAccessBooking(user.role, user.id, hall)) {
    return { statusCode: 403, error: 'Not authorized to access this upload' };
  }

  return { upload };
}

class UploadController {
  async uploadFile(req, res, next) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded'
        });
      }

      const bookingId = req.body.booking_id || null;

      // Tenant check before persisting anything: when the upload is tied to a
      // booking, the requester must have access to it (admin=unscoped, owner=own
      // hall, manager=assigned hall). Throws 403/404 before any DB write. The
      // multer temp file is removed in the catch below so nothing is left behind.
      if (bookingId) {
        await bookingService.assertBookingAccess(bookingId, req.user.id, req.user.role);
      }

      const uploadData = {
        booking_id: bookingId,
        file_name: req.file.filename,
        original_name: req.file.originalname,
        file_type: req.file.mimetype,
        file_size: req.file.size,
        file_path: `/${path.relative(path.join(__dirname, '..'), req.file.path).replace(/\\/g, '/')}`,
        uploaded_by: req.user.id
      };

      const uploadRecord = await Upload.create(uploadData);

      res.status(201).json({
        success: true,
        message: 'File uploaded successfully',
        data: uploadRecord
      });
    } catch (error) {
      if (req.file && req.file.path) {
        try {
          fs.unlinkSync(req.file.path);
        } catch (cleanupError) {
          console.error('Failed to remove upload on rejection:', cleanupError);
        }
      }
      next(error);
    }
  }

  async getUploadsByBooking(req, res, next) {
    try {
      await bookingService.assertBookingAccess(req.params.bookingId, req.user.id, req.user.role);

      const uploads = await Upload.findAll({
        where: { booking_id: req.params.bookingId },
        include: [{ model: User, as: 'uploader', attributes: ['id', 'name'] }]
      });

      res.json({
        success: true,
        data: uploads
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteUpload(req, res, next) {
    try {
      const result = await getAccessibleUpload(req.params.id, req.user, { allowAdmin: false });

      if (result.error) {
        return res.status(result.statusCode).json({
          success: false,
          message: result.error
        });
      }

      const upload = result.upload;
      const filePath = resolveUploadPath(upload.file_path);

      if (filePath && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      await upload.destroy();

      res.json({
        success: true,
        message: 'File deleted successfully'
      });
    } catch (error) {
      next(error);
    }
  }

  async downloadFile(req, res, next) {
    try {
      const result = await getAccessibleUpload(req.params.id, req.user, { allowAdmin: true });

      if (result.error) {
        return res.status(result.statusCode).json({
          success: false,
          message: result.error
        });
      }

      const upload = result.upload;
      const filePath = resolveUploadPath(upload.file_path);

      if (!filePath || !fs.existsSync(filePath)) {
        return res.status(404).json({
          success: false,
          message: 'File not found on server'
        });
      }

      res.download(filePath, upload.original_name);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = {
  uploadController: new UploadController(),
  upload
};
