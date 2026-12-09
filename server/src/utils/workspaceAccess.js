const mongoose = require('mongoose');
const Workspace = require('../models/Workspace');
const { AppError } = require('../middleware/errorHandler');

async function getOwnedWorkspace(workspaceId, userId) {
  if (!mongoose.Types.ObjectId.isValid(workspaceId)) {
    throw new AppError(400, 'Invalid workspace ID.');
  }
  const workspace = await Workspace.findById(workspaceId);
  if (!workspace) {
    throw new AppError(404, 'Workspace not found.');
  }
  if (!workspace.userId.equals(userId)) {
    throw new AppError(403, 'You do not have access to this workspace.');
  }
  return workspace;
}

module.exports = { getOwnedWorkspace };
