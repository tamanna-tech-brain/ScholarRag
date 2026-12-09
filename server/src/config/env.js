const dotenv = require('dotenv');

dotenv.config();

function getEnv() {
  return {
    port: parseInt(process.env.PORT || '5000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/scholarrag',
    jwtSecret: process.env.JWT_SECRET || 'dev-only-scholarrag-secret-change-in-prod',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
    ragServiceUrl: (process.env.RAG_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, ''),
    maxFileSizeMb: parseFloat(process.env.MAX_FILE_SIZE_MB || '20'),
    clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  };
}

module.exports = { getEnv };
