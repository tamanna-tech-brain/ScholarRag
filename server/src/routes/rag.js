const express = require('express');
const mongoose = require('mongoose');
const Document = require('../models/Document');
const ChatMessage = require('../models/ChatMessage');
const { requireAuth } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');
const { getOwnedWorkspace } = require('../utils/workspaceAccess');

function createRagRouter({ ragClient }) {
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth);

  // Chat history & grounded Q&A (shared across both modes)
  router.get('/chat', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const messages = await ChatMessage.find({ workspaceId: workspace._id })
        .sort({ createdAt: 1 })
        .lean();
      res.json({ messages: messages.map((m) => ({ ...m, id: m._id.toString() })) });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/chat', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      await ChatMessage.deleteMany({ workspaceId: workspace._id });
      res.json({ cleared: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/chat', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      const { question, topK, docIds } = req.body || {};
      if (!question || !String(question).trim()) {
        throw new AppError(400, 'Question cannot be empty.');
      }

      const trimmedQuestion = String(question).trim();
      const recent = await ChatMessage.find({ workspaceId: workspace._id })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean();
      const history = recent.reverse().map((m) => ({ role: m.role, content: m.content }));

      const ragResp = await ragClient.query({
        workspaceId: workspace._id.toString(),
        mode: workspace.mode,
        question: trimmedQuestion,
        topK: topK || workspace.settings?.topK || 5,
        docIds,
        history,
      });

      const userMessage = await ChatMessage.create({
        workspaceId: workspace._id,
        userId: req.user._id,
        role: 'user',
        content: trimmedQuestion,
      });

      const assistantMessage = await ChatMessage.create({
        workspaceId: workspace._id,
        userId: req.user._id,
        role: 'assistant',
        content: ragResp.answer,
        citations: ragResp.citations || [],
        refused: Boolean(ragResp.refused),
      });

      res.json({
        userMessage: { ...userMessage.toObject(), id: userMessage._id.toString() },
        assistantMessage: { ...assistantMessage.toObject(), id: assistantMessage._id.toString() },
        retrievedCount: ragResp.retrieved_count ?? 0,
      });
    } catch (err) {
      next(err);
    }
  });

  // College mode endpoints
  router.post('/college/summary', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (workspace.mode !== 'college') {
        throw new AppError(400, 'Summary generation is only available in College mode.');
      }
      const { docIds, topic, topK } = req.body || {};
      const result = await ragClient.collegeSummary({
        workspaceId: workspace._id.toString(),
        docIds,
        topic,
        topK,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/college/quiz', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (workspace.mode !== 'college') {
        throw new AppError(400, 'Quiz generation is only available in College mode.');
      }
      const { docIds, topic, numQuestions = 5, difficulty = 'medium', topK } = req.body || {};
      const result = await ragClient.collegeQuiz({
        workspaceId: workspace._id.toString(),
        docIds,
        topic,
        numQuestions,
        difficulty,
        topK,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // Research mode endpoints
  router.post('/research/extract', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (workspace.mode !== 'research') {
        throw new AppError(400, 'Paper extraction is only available in Research mode.');
      }
      const { docId, topK } = req.body || {};
      if (!docId || !mongoose.Types.ObjectId.isValid(docId)) {
        throw new AppError(400, 'A valid docId is required for paper extraction.');
      }

      const doc = await Document.findOne({ _id: docId, workspaceId: workspace._id });
      if (!doc) {
        throw new AppError(404, 'Document not found in this workspace.');
      }
      if (doc.status !== 'indexed') {
        throw new AppError(400, 'Document must be indexed before extraction.');
      }

      const result = await ragClient.researchExtract({
        workspaceId: workspace._id.toString(),
        docId: doc._id.toString(),
        filename: doc.filename,
        topK,
      });

      if (!result.refused) {
        doc.extraction = {
          problem: result.problem,
          methodology: result.methodology,
          dataset: result.dataset,
          results: result.results,
          limitations: result.limitations,
          citations: result.citations || [],
          extractedAt: new Date(),
        };
        await doc.save();
      }

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/research/compare', async (req, res, next) => {
    try {
      const workspace = await getOwnedWorkspace(req.params.id, req.user._id);
      if (workspace.mode !== 'research') {
        throw new AppError(400, 'Paper comparison is only available in Research mode.');
      }
      const { docIds, aspect, topKPerPaper = 4 } = req.body || {};
      const uniqueIds = Array.isArray(docIds) ? [...new Set(docIds.map(String))] : [];
      if (uniqueIds.length < 2) {
        throw new AppError(400, 'Select at least 2 distinct papers (docIds) to compare.');
      }
      if (uniqueIds.some((id) => !mongoose.Types.ObjectId.isValid(id))) {
        throw new AppError(400, 'All selected docIds must be valid document identifiers.');
      }

      const docs = await Document.find({
        _id: { $in: uniqueIds },
        workspaceId: workspace._id,
        status: 'indexed',
      }).lean();
      if (docs.length < 2) {
        throw new AppError(404, 'At least 2 indexed documents must exist in this workspace.');
      }

      const result = await ragClient.researchCompare({
        workspaceId: workspace._id.toString(),
        docIds: docs.map((d) => d._id.toString()),
        aspect,
        topKPerPaper,
      });

      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createRagRouter };
