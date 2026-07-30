const documentService = require('../services/documentService');
const { logActivity } = require('../middleware/logger');
const path = require('path');

class DocumentController {
  async generateAgreement(req, res, next) {
    try {
      const document = await documentService.generateDocument('agreement', req.params.bookingId, req.user.id);
      await logActivity(req, 'generate', 'document', document.id, null, { type: 'agreement', booking_id: req.params.bookingId });
      
      res.json({
        success: true,
        message: 'Agreement generated successfully',
        data: {
          id: document.id,
          document_type: document.document_type,
          path: `/api/documents/${document.id}/download`
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async generateReceipt(req, res, next) {
    try {
      const document = await documentService.generateDocument('receipt', req.params.paymentId, req.user.id);
      await logActivity(req, 'generate', 'document', document.id, null, { type: 'receipt', payment_id: req.params.paymentId });
      
      res.json({
        success: true,
        message: 'Receipt generated successfully',
        data: {
          id: document.id,
          document_type: document.document_type,
          path: `/api/documents/${document.id}/download`
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async generateInvoice(req, res, next) {
    try {
      const document = await documentService.generateDocument('invoice', req.params.bookingId, req.user.id);
      await logActivity(req, 'generate', 'document', document.id, null, { type: 'invoice', booking_id: req.params.bookingId });
      
      res.json({
        success: true,
        message: 'Invoice generated successfully',
        data: {
          id: document.id,
          document_type: document.document_type,
          path: `/api/documents/${document.id}/download`
        }
      });
    } catch (error) {
      next(error);
    }
  }

  async downloadDocument(req, res, next) {
    try {
      const document = await documentService.getDocument(req.params.id, req.user.id, req.user.role);
      
      res.download(document.document_path, path.basename(document.document_path));
    } catch (error) {
      next(error);
    }
  }

  async getDocumentsByBooking(req, res, next) {
    try {
      const documents = await documentService.getDocumentsByBooking(req.params.bookingId, req.user.id, req.user.role);
      
      res.json({
        success: true,
        data: documents
      });
    } catch (error) {
      next(error);
    }
  }

  async viewDocument(req, res, next) {
    try {
      const document = await documentService.getDocument(req.params.id, req.user.id, req.user.role);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${path.basename(document.document_path)}"`);
      res.sendFile(path.resolve(document.document_path));
    } catch (error) {
      next(error);
    }
  }

  async deleteDocument(req, res, next) {
    try {
      const result = await documentService.deleteDocument(req.params.id, req.user.id, req.user.role);
      await logActivity(req, 'delete', 'document', req.params.id);

      res.json({
        success: true,
        message: result.message
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new DocumentController();
