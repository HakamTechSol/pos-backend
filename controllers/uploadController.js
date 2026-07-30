const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { Upload } = require('../models');
const { upload: uploadConfig } = require('../config/jwt');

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

class UploadController {
  async uploadFile(req, res, next) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: 'No file uploaded'
        });
      }

      const uploadData = {
        booking_id: req.body.booking_id || null,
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
      next(error);
    }
  }

  async getUploadsByBooking(req, res, next) {
    try {
      const uploads = await Upload.findAll({
        where: { booking_id: req.params.bookingId },
        include: [{ model: Upload.associations.uploader, as: 'uploader', attributes: ['id', 'name'] }]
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
      const upload = await Upload.findByPk(req.params.id);

      if (!upload) {
        return res.status(404).json({
          success: false,
          message: 'Upload not found'
        });
      }

      if (upload.file_path && fs.existsSync(upload.file_path)) {
        fs.unlinkSync(upload.file_path);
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
      const upload = await Upload.findByPk(req.params.id);

      if (!upload) {
        return res.status(404).json({
          success: false,
          message: 'File not found'
        });
      }

      if (!fs.existsSync(upload.file_path)) {
        return res.status(404).json({
          success: false,
          message: 'File not found on server'
        });
      }

      res.download(upload.file_path, upload.original_name);
    } catch (error) {
      next(error);
    }
  }
}

module.exports = {
  uploadController: new UploadController(),
  upload
};
