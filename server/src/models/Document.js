const mongoose = require('mongoose');

const citationSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    page: { type: Number, required: true },
    snippet: { type: String, required: true },
    doc_id: { type: String },
    score: { type: Number },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    filename: {
      type: String,
      required: true,
      trim: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    pageCount: {
      type: Number,
      default: 0,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['uploading', 'processing', 'indexed', 'failed'],
      default: 'processing',
    },
    errorMessage: {
      type: String,
      default: null,
    },
    extraction: {
      problem: String,
      methodology: String,
      dataset: String,
      results: String,
      limitations: String,
      citations: [citationSchema],
      extractedAt: Date,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Document', documentSchema);
