const express = require('express');
const Workspace = require('../models/Workspace');
const Document = require('../models/Document');
const ChatMessage = require('../models/ChatMessage');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { getOwnedWorkspace } = require('../utils/workspaceAccess');

function createWorkspaceRouter({ ragClient }) {
  const router = express.Router();
  router.use(requireAuth);

  router.get('/', async (req, res, next) => {
    try {
      const workspaces = await Workspace.find({ userId: req.user._id })
        .sort({ updatedAt: -1 })
        .lean();

      const ids = workspaces.map((w) => w._id);
      const docCounts = await Document.aggregate([
        { $match: { workspaceId: { $in: ids } } },
        { $group: { _id: '$workspaceId', count: { $sum: 1 } } },
      ]);
      const countMap = new Map(docCounts.map((d) => [d._id.toString(), d.count]));

      const enriched = workspaces.map((w) => ({
        ...w,
        id: w._id.toString(),
        documentCount: countMap.get(w._id.toString()) || 0,
      }));
      res.json({ workspaces: enriched });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      const { name, mode, description, settings } = req.body || {};
      if (!name || !String(name).trim()) {
        throw new AppError(400, 'Workspace name is required.');
      }
      if (!['college', 'research'].includes(mode)) {
        throw new AppError(400, "Workspace mode must be 'college' or 'research'.");
      }
      if (
        settings &&
        settings.chunkSize !== undefined &&
        settings.chunkOverlap !== undefined &&
        Number(settings.chunkOverlap) >= Number(settings.chunkSize)
      ) {
        throw new AppError(400, 'chunkOverlap must be strictly smaller than chunkSize.');
      }

      const workspace = await Workspace.create({
        name: String(name).trim(),
        mode,
        description: description ? String(description).trim() : '',
        userId: req.user._id,
        settings: settings || undefined,
      });

      res.status(201).json({
        workspace: {
          ...workspace.toObject(),
          id: workspace._id.toString(),
          documentCount: 0,
        },
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const [documents, messages] = await Promise.all([
        Document.find({ workspaceId: workspace._id }).sort({ createdAt: -1 }).lean(),
        ChatMessage.find({ workspaceId: workspace._id }).sort({ createdAt: 1 }).lean(),
      ]);

      res.json({
        workspace: { ...workspace.toObject(), id: workspace._id.toString() },
        documents: documents.map((d) => ({ ...d, id: d._id.toString() })),
        messages: messages.map((m) => ({ ...m, id: m._id.toString() })),
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/:id', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const { name, description, settings } = req.body || {};

      if (name !== undefined) {
        if (!String(name).trim()) throw new AppError(400, 'Workspace name cannot be empty.');
        workspace.name = String(name).trim();
      }
      if (description !== undefined) {
        workspace.description = String(description).trim();
      }
      if (settings && typeof settings === 'object') {
        if (settings.topK !== undefined) workspace.settings.topK = settings.topK;
        if (settings.chunkSize !== undefined) workspace.settings.chunkSize = settings.chunkSize;
        if (settings.chunkOverlap !== undefined) {
          workspace.settings.chunkOverlap = settings.chunkOverlap;
        }
        if (workspace.settings.chunkOverlap >= workspace.settings.chunkSize) {
          throw new AppError(400, 'chunkOverlap must be strictly smaller than chunkSize.');
        }
      }

      await workspace.save();
      res.json({ workspace: { ...workspace.toObject(), id: workspace._id.toString() } });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const wsId = workspace._id.toString();

      await Promise.all([
        Document.deleteMany({ workspaceId: workspace._id }),
        ChatMessage.deleteMany({ workspaceId: workspace._id }),
        Workspace.deleteOne({ _id: workspace._id }),
      ]);

      try {
        await ragClient.deleteWorkspace(wsId);
      } catch (err) {
        console.warn(`Warning: failed to clean vector collection for ${wsId}: ${err.message}`);
      }

      res.json({ deleted: true, id: wsId });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createWorkspaceRouter };
