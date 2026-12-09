const mongoose = require('mongoose');

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 100,
    },
    mode: {
      type: String,
      enum: ['college', 'research'],
      required: true,
    },
    description: {
      type: String,
      default: '',
      maxlength: 500,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    settings: {
      topK: { type: Number, default: 5, min: 1, max: 20 },
      chunkSize: { type: Number, default: 800, min: 100, max: 4000 },
      chunkOverlap: { type: Number, default: 150, min: 0, max: 1000 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Workspace', workspaceSchema);
