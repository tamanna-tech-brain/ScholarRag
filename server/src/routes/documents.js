const express = require('express');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const { requireAuth } = require('../middleware/auth');
const { createUploadMiddleware, assertPdfMagicBytes } = require('../middleware/upload');
const { AppError } = require('../middleware/errorHandler');
const { getOwnedWorkspace } = require('../utils/workspaceAccess');

function createDocumentRouter({ ragClient, maxFileSizeMb = 20 }) {
  const router = express.Router({ mergeParams: true });
  const upload = createUploadMiddleware(maxFileSizeMb);

  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const documents = await Document.find({ workspaceId: workspace._id })
        .sort({ createdAt: -1 })
        .lean();
      res.json({
        documents: documents.map((d) => ({ ...d, id: d._id.toString() })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/upload', upload.single('file'), async (req, res, next) => {
    let docRecord = null;
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (!req.file) {
        throw new AppError(400, "No file uploaded. Attach a PDF using form field 'file'.");
      }
      assertPdfMagicBytes(req.file.buffer);

      docRecord = await Document.create({
        workspaceId: workspace._id,
        userId: req.user._id,
        filename: req.file.originalname,
        fileSize: req.file.size,
        status: 'processing',
      });

      const ragResult = await ragClient.ingestPdf({
        buffer: req.file.buffer,
        filename: req.file.originalname,
        workspaceId: workspace._id.toString(),
        docId: docRecord._id.toString(),
        chunkSize: workspace.settings?.chunkSize,
        chunkOverlap: workspace.settings?.chunkOverlap,
      });

      docRecord.pageCount = ragResult.page_count || 0;
      docRecord.chunkCount = ragResult.chunk_count || 0;
      docRecord.status = 'indexed';
      await docRecord.save();

      res.status(201).json({
        document: { ...docRecord.toObject(), id: docRecord._id.toString() },
      });
    } catch (err) {
      if (docRecord) {
        docRecord.status = 'failed';
        docRecord.errorMessage = err.message;
        await docRecord.save().catch(() => {});
      }
      next(err);
    }
  });

  router.delete('/:docId', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (!mongoose.Types.ObjectId.isValid(req.params.docId)) {
        throw new AppError(400, 'Invalid document ID.');
      }

      const doc = await Document.findOne({
        _id: req.params.docId,
        workspaceId: workspace._id,
      });
      if (!doc) {
        throw new AppError(404, 'Document not found in this workspace.');
      }

      await Document.deleteOne({ _id: doc._id });
      try {
        await ragClient.deleteDocument(workspace._id.toString(), doc._id.toString());
      } catch (err) {
        console.warn(`Warning: failed to remove vector chunks for ${doc._id}: ${err.message}`);
      }

      res.json({ deleted: true, id: doc._id.toString() });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createDocumentRouter };
