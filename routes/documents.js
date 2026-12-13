const express = require('express');
const router = express.Router();
const documentController = require('../controllers/documentController');
const { authenticate } = require('../middleware/auth');
const { requireOwner } = require('../middleware/roleCheck');

router.use(authenticate);

router.get('/booking/:bookingId', documentController.getDocumentsByBooking);
router.post('/agreement/:bookingId', documentController.generateAgreement);
router.post('/receipt/:paymentId', documentController.generateReceipt);
router.post('/invoice/:bookingId', documentController.generateInvoice);
router.get('/:id/view', documentController.viewDocument);
router.get('/:id/download', documentController.downloadDocument);
router.delete('/:id', requireOwner, documentController.deleteDocument);

module.exports = router;
