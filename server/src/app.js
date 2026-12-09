const express = require('express');
const cors = require('cors');
const { getEnv } = require('./config/env');
const { createRagClient } = require('./services/ragClient');
const { createAuthRouter } = require('./routes/auth');
const { createWorkspaceRouter } = require('./routes/workspaces');
const { createDocumentRouter } = require('./routes/documents');
const { createRagRouter } = require('./routes/rag');
const { errorHandler } = require('./middleware/errorHandler');

function createApp(options = {}) {
  const env = getEnv();
  const ragClient = options.ragClient || createRagClient(env.ragServiceUrl);
  const maxFileSizeMb =
    options.maxFileSizeMb !== undefined ? options.maxFileSizeMb : env.maxFileSizeMb;

  const app = express();

  app.use(
    cors({
      origin: env.clientOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', async (_req, res) => {
    let ragStatus = 'unknown';
    try {
      const ragHealth = await ragClient.health();
      ragStatus = ragHealth?.status || 'ok';
    } catch {
      ragStatus = 'unreachable';
    }
    res.json({ status: 'ok', ragService: ragStatus });
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api/workspaces', createWorkspaceRouter({ ragClient }));
  app.use('/api/workspaces/:id/documents', createDocumentRouter({ ragClient, maxFileSizeMb }));
  app.use('/api/workspaces/:id', createRagRouter({ ragClient }));

  app.use((_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
