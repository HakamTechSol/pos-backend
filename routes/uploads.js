const express = require('express');
const router = express.Router();
const { uploadController, upload } = require('../controllers/uploadController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.post('/', upload.single('file'), uploadController.uploadFile);
router.get('/booking/:bookingId', uploadController.getUploadsByBooking);
router.delete('/:id', uploadController.deleteUpload);
router.get('/:id/download', uploadController.downloadFile);

module.exports = router;
