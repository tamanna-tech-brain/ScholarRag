const { getEnv } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');

async function start() {
  const env = getEnv();
  await connectDB(env.mongoUri);
  console.log(`Connected to MongoDB at ${env.mongoUri}`);

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`ScholarRAG Express API listening on http://localhost:${env.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start ScholarRAG server:', err);
  process.exit(1);
});
