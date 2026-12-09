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

const chatMessageSchema = new mongoose.Schema(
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
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    citations: {
      type: [citationSchema],
      default: [],
    },
    refused: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ChatMessage', chatMessageSchema);
