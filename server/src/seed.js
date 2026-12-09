const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { getEnv } = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const { createRagClient } = require('./services/ragClient');
const User = require('./models/User');
const Workspace = require('./models/Workspace');
const Document = require('./models/Document');
const ChatMessage = require('./models/ChatMessage');

async function seedDocument({ ragClient, workspace, user, filePath, filename }) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Sample PDF not found at ${filePath}`);
  }
  const buffer = fs.readFileSync(filePath);

  const existing = await Document.findOne({ workspaceId: workspace._id, filename });
  if (existing && existing.status === 'indexed') {
    return existing;
  }

  const doc =
    existing ||
    (await Document.create({
      workspaceId: workspace._id,
      userId: user._id,
      filename,
      fileSize: buffer.length,
      status: 'processing',
    }));

  try {
    const ragRes = await ragClient.ingestPdf({
      buffer,
      filename,
      workspaceId: workspace._id.toString(),
      docId: doc._id.toString(),
      chunkSize: workspace.settings.chunkSize,
      chunkOverlap: workspace.settings.chunkOverlap,
    });
    doc.pageCount = ragRes.page_count;
    doc.chunkCount = ragRes.chunk_count;
    doc.status = 'indexed';
    await doc.save();
  } catch (err) {
    doc.status = 'failed';
    doc.errorMessage = err.message;
    await doc.save();
    throw err;
  }
  return doc;
}

async function main() {
  const env = getEnv();
  await connectDB(env.mongoUri);
  const ragClient = createRagClient(env.ragServiceUrl);

  const demoEmail = 'demo@scholarrag.edu';
  let user = await User.findOne({ email: demoEmail });
  if (!user) {
    const passwordHash = await bcrypt.hash('ScholarDemo123!', 10);
    user = await User.create({
      name: 'Demo Scholar',
      email: demoEmail,
      passwordHash,
    });
    console.log(`Created demo user: ${demoEmail} / ScholarDemo123!`);
  } else {
    console.log(`Demo user already exists: ${demoEmail}`);
  }

  // 1. College Workspace
  let collegeWs = await Workspace.findOne({
    userId: user._id,
    name: 'CS301 Systems & Algorithms',
  });
  if (!collegeWs) {
    collegeWs = await Workspace.create({
      userId: user._id,
      name: 'CS301 Systems & Algorithms',
      mode: 'college',
      description: 'Course syllabus, B+ Trees, ACID transactions, virtual memory & TCP notes.',
    });
  }

  // 2. Research Workspace
  let researchWs = await Workspace.findOne({
    userId: user._id,
    name: 'Efficient LLM Systems Survey',
  });
  if (!researchWs) {
    researchWs = await Workspace.create({
      userId: user._id,
      name: 'Efficient LLM Systems Survey',
      mode: 'research',
      description: 'FlashAttention, LoRA, QLoRA, PagedAttention & Speculative Decoding.',
    });
  }

  const rootDir = path.resolve(__dirname, '..', '..');
  const collegePdf = path.join(rootDir, 'eval', 'data', 'college_cs_syllabus_and_notes.pdf');
  const researchPdf = path.join(rootDir, 'eval', 'data', 'research_efficient_transformers_survey.pdf');
  const loraPdf = path.join(rootDir, 'eval', 'e2e', 'fixtures', 'paper_lora.pdf');

  await seedDocument({
    ragClient,
    workspace: collegeWs,
    user,
    filePath: collegePdf,
    filename: 'college_cs_syllabus_and_notes.pdf',
  });

  await seedDocument({
    ragClient,
    workspace: researchWs,
    user,
    filePath: researchPdf,
    filename: 'research_efficient_transformers_survey.pdf',
  });

  if (fs.existsSync(loraPdf)) {
    await seedDocument({
      ragClient,
      workspace: researchWs,
      user,
      filePath: loraPdf,
      filename: 'paper_lora.pdf',
    });
  }

  const existingChats = await ChatMessage.countDocuments({ workspaceId: collegeWs._id });
  if (existingChats === 0) {
    await ChatMessage.create([
      {
        workspaceId: collegeWs._id,
        userId: user._id,
        role: 'user',
        content: 'What are the three ARIES recovery phases in order?',
      },
      {
        workspaceId: collegeWs._id,
        userId: user._id,
        role: 'assistant',
        content: 'Under ARIES recovery, the three phases execute in order: Analysis, Redo, and Undo [1].',
        citations: [
          {
            filename: 'college_cs_syllabus_and_notes.pdf',
            page: 3,
            snippet: 'Under ARIES recovery, the three phases run in exact order: Analysis, Redo, and Undo.',
          },
        ],
        refused: false,
      },
    ]);
  }

  console.log('Seed completed successfully!');
  await disconnectDB();
}

main().catch(async (err) => {
  console.error('Seed failed:', err.message);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
