const request = require('supertest');
const mongoose = require('mongoose');
const { createApp } = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const { AppError } = require('../src/middleware/errorHandler');
const User = require('../src/models/User');
const Workspace = require('../src/models/Workspace');
const Document = require('../src/models/Document');
const ChatMessage = require('../src/models/ChatMessage');

function buildMockRagClient() {
  return {
    health: jest.fn().mockResolvedValue({ status: 'ok' }),
    ingestPdf: jest.fn().mockResolvedValue({
      doc_id: 'mock-doc',
      filename: 'sample.pdf',
      workspace_id: 'mock-ws',
      page_count: 3,
      chunk_count: 5,
      status: 'indexed',
    }),
    deleteDocument: jest.fn().mockResolvedValue({ deleted: true }),
    deleteWorkspace: jest.fn().mockResolvedValue({ deleted: true }),
    query: jest.fn().mockResolvedValue({
      answer: 'Binary search operates in O(log n) time [1].',
      citations: [
        {
          filename: 'sample.pdf',
          page: 2,
          snippet: 'Binary search cuts the search interval in half at each step.',
          doc_id: 'mock-doc',
          score: 0.87,
        },
      ],
      refused: false,
      retrieved_count: 1,
      mode: 'college',
    }),
    collegeSummary: jest.fn().mockResolvedValue({
      title: 'Algorithms Summary',
      overview: 'Covers search and sorting algorithms.',
      key_concepts: ['Binary Search', 'Merge Sort'],
      exam_takeaways: ['Know Big-O bounds.'],
      citations: [{ filename: 'sample.pdf', page: 1, snippet: 'Sorting basics' }],
      refused: false,
    }),
    collegeQuiz: jest.fn().mockResolvedValue({
      topic: 'Algorithms Quiz',
      questions: [
        {
          question: 'What is binary search time complexity?',
          options: ['O(log n)', 'O(n^2)', 'O(n!)', 'O(2^n)'],
          correct_index: 0,
          explanation: 'Halves search space each step.',
          citation: { filename: 'sample.pdf', page: 2, snippet: 'O(log n)' },
        },
      ],
      citations: [],
      refused: false,
    }),
    researchExtract: jest.fn().mockResolvedValue({
      doc_id: 'doc1',
      filename: 'paper1.pdf',
      problem: 'High memory footprint in KV cache',
      methodology: 'PagedAttention block allocation',
      dataset: 'ShareGPT & Alpaca',
      results: '2-4x higher throughput',
      limitations: 'Requires custom CUDA kernel',
      citations: [{ filename: 'paper1.pdf', page: 1, snippet: 'PagedAttention...' }],
      refused: false,
    }),
    researchCompare: jest.fn().mockResolvedValue({
      papers: [
        { doc_id: 'doc1', filename: 'paper1.pdf' },
        { doc_id: 'doc2', filename: 'paper2.pdf' },
      ],
      rows: [
        {
          dimension: 'Methodology',
          cells: [
            { doc_id: 'doc1', filename: 'paper1.pdf', summary: 'Method A' },
            { doc_id: 'doc2', filename: 'paper2.pdf', summary: 'Method B' },
          ],
        },
      ],
      synthesis: 'Paper 1 optimizes memory while Paper 2 optimizes compute.',
      citations: [],
      refused: false,
    }),
  };
}

describe('ScholarRAG Express API', () => {
  let app;
  let mockRag;
  const dbName = `scholarrag_test_${process.pid}`;
  const mongoUri = `mongodb://127.0.0.1:27017/${dbName}`;

  beforeAll(async () => {
    await connectDB(mongoUri);
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Workspace.deleteMany({}),
      Document.deleteMany({}),
      ChatMessage.deleteMany({}),
    ]);
    mockRag = buildMockRagClient();
    app = createApp({ ragClient: mockRag, maxFileSizeMb: 0.05 }); // ~51 KB upload cap for size tests
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await disconnectDB();
  });

  async function registerUser(email = 'alice@example.com', name = 'Alice') {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name, email, password: 'password123' });
    return res.body;
  }

  test('auth register, duplicate rejection, login, and JWT guard', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'password123' });
    expect(reg.status).toBe(201);
    expect(reg.body.token).toBeTruthy();
    expect(reg.body.user.passwordHash).toBeUndefined();

    // Duplicate email rejected
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Alice 2', email: 'alice@example.com', password: 'password123' });
    expect(dup.status).toBe(409);

    // Wrong password rejected
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'wrong' });
    expect(badLogin.status).toBe(401);

    // Valid login succeeds
    const goodLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'password123' });
    expect(goodLogin.status).toBe(200);
    expect(goodLogin.body.token).toBeTruthy();

    // Missing token blocked
    const unauth = await request(app).get('/api/workspaces');
    expect(unauth.status).toBe(401);

    // /me with token works
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${goodLogin.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('alice@example.com');
  });

  test('workspace CRUD, validation, and cross-user isolation', async () => {
    const alice = await registerUser('alice@example.com', 'Alice');
    const bob = await registerUser('bob@example.com', 'Bob');

    // Invalid mode rejected
    const badWs = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ name: 'Bad', mode: 'invalid' });
    expect(badWs.status).toBe(400);

    // Invalid chunk overlap >= chunk size rejected
    const badChunkWs = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        name: 'Bad Chunking',
        mode: 'college',
        settings: { chunkSize: 150, chunkOverlap: 150 },
      });
    expect(badChunkWs.status).toBe(400);

    // Create college workspace
    const createRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ name: 'CS101 Algorithms', mode: 'college', description: 'Midterm prep' });
    expect(createRes.status).toBe(201);
    const wsId = createRes.body.workspace.id;

    // List workspaces
    const listRes = await request(app)
      .get('/api/workspaces')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.workspaces).toHaveLength(1);

    // Update settings
    const patchRes = await request(app)
      .patch(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ settings: { topK: 7 } });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.workspace.settings.topK).toBe(7);

    // Cross-user isolation: Bob gets 403
    const bobGet = await request(app)
      .get(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(bobGet.status).toBe(403);

    // Invalid workspace ID returns 400
    const badId = await request(app)
      .get('/api/workspaces/not-an-object-id')
      .set('Authorization', `Bearer ${alice.token}`);
    expect(badId.status).toBe(400);

    // Delete workspace cleans DB & vector store
    const delRes = await request(app)
      .delete(`/api/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(delRes.status).toBe(200);
    expect(mockRag.deleteWorkspace).toHaveBeenCalledWith(wsId);
  });

  test('PDF upload validation (type, magic bytes, size) and RAG error handling', async () => {
    const alice = await registerUser();
    const wsRes = await request(app)
      .post('/api/workspaces')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ name: 'Notes', mode: 'college' });
    const wsId = wsRes.body.workspace.id;

    // 1) Non-PDF extension/mimetype rejected
    const txtUpload = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', Buffer.from('plain text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });
    expect(txtUpload.status).toBe(400);

    // 2) Spoofed .pdf without %PDF- magic bytes rejected
    const fakePdf = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', Buffer.from('not really a pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });
    expect(fakePdf.status).toBe(400);

    // 3) Oversized file (> 0.05 MB = ~52 KB) rejected with 413
    const bigBuffer = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(65 * 1024, 'a')]);
    const bigUpload = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', bigBuffer, {
        filename: 'huge.pdf',
        contentType: 'application/pdf',
      });
    expect(bigUpload.status).toBe(413);

    // 4) Valid PDF succeeds (including Windows application/octet-stream MIME) and triggers mocked RAG ingest
    const validPdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
    const okUpload = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', validPdf, {
        filename: 'syllabus.pdf',
        contentType: 'application/pdf',
      });
    expect(okUpload.status).toBe(201);
    expect(okUpload.body.document.status).toBe('indexed');
    expect(okUpload.body.document.pageCount).toBe(3);
    expect(mockRag.ingestPdf).toHaveBeenCalledTimes(1);

    const octetUpload = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', validPdf, {
        filename: 'windows_notes.pdf',
        contentType: 'application/octet-stream',
      });
    expect(octetUpload.status).toBe(201);
    expect(octetUpload.body.document.status).toBe('indexed');

    // 5) RAG failure marks document status='failed' and surfaces 502 cleanly
    mockRag.ingestPdf.mockRejectedValueOnce(new AppError(502, 'RAG service unavailable'));
    const failUpload = await request(app)
      .post(`/api/workspaces/${wsId}/documents/upload`)
      .set('Authorization', `Bearer ${alice.token}`)
      .attach('file', validPdf, {
        filename: 'broken.pdf',
        contentType: 'application/pdf',
      });
    expect(failUpload.status).toBe(502);
    const failedDoc = await Document.findOne({ filename: 'broken.pdf' });
    expect(failedDoc.status).toBe('failed');
    expect(failedDoc.errorMessage).toContain('RAG service unavailable');
  });

  test('chat persistence, mode guards, college summary/quiz, and research extract/compare', async () => {
    const alice = await registerUser();

    const colWs = (
      await request(app)
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ name: 'DBMS', mode: 'college' })
    ).body.workspace;

    const resWs = (
      await request(app)
        .post('/api/workspaces')
        .set('Authorization', `Bearer ${alice.token}`)
        .send({ name: 'LLM Papers', mode: 'research' })
    ).body.workspace;

    // Chat in College mode persists user + assistant messages with citations
    const chatRes = await request(app)
      .post(`/api/workspaces/${colWs.id}/chat`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ question: 'What is binary search complexity?' });
    expect(chatRes.status).toBe(200);
    expect(chatRes.body.assistantMessage.citations).toHaveLength(1);
    expect(mockRag.query).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: colWs.id, mode: 'college' })
    );

    // College mode allows summary & quiz, rejects research endpoints
    const sumRes = await request(app)
      .post(`/api/workspaces/${colWs.id}/college/summary`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({});
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.title).toBe('Algorithms Summary');

    const quizRes = await request(app)
      .post(`/api/workspaces/${colWs.id}/college/quiz`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ numQuestions: 1 });
    expect(quizRes.status).toBe(200);
    expect(quizRes.body.questions).toHaveLength(1);

    const wrongMode = await request(app)
      .post(`/api/workspaces/${colWs.id}/research/compare`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ docIds: ['a', 'b'] });
    expect(wrongMode.status).toBe(400);

    // Upload 2 papers to Research workspace & test extract + compare
    const validPdf = Buffer.from('%PDF-1.4\n%test');
    const doc1 = (
      await request(app)
        .post(`/api/workspaces/${resWs.id}/documents/upload`)
        .set('Authorization', `Bearer ${alice.token}`)
        .attach('file', validPdf, { filename: 'paper1.pdf', contentType: 'application/pdf' })
    ).body.document;

    const doc2 = (
      await request(app)
        .post(`/api/workspaces/${resWs.id}/documents/upload`)
        .set('Authorization', `Bearer ${alice.token}`)
        .attach('file', validPdf, { filename: 'paper2.pdf', contentType: 'application/pdf' })
    ).body.document;

    // Extract caches structured fields onto Document
    const extRes = await request(app)
      .post(`/api/workspaces/${resWs.id}/research/extract`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ docId: doc1.id });
    expect(extRes.status).toBe(200);
    const updatedDoc1 = await Document.findById(doc1.id);
    expect(updatedDoc1.extraction.problem).toBe('High memory footprint in KV cache');

    // Compare requires 2+ distinct indexed docs
    const onePaper = await request(app)
      .post(`/api/workspaces/${resWs.id}/research/compare`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ docIds: [doc1.id] });
    expect(onePaper.status).toBe(400);

    const dupPaper = await request(app)
      .post(`/api/workspaces/${resWs.id}/research/compare`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ docIds: [doc1.id, doc1.id] });
    expect(dupPaper.status).toBe(400);

    const cmpRes = await request(app)
      .post(`/api/workspaces/${resWs.id}/research/compare`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ docIds: [doc1.id, doc2.id] });
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.rows).toHaveLength(1);
    expect(mockRag.researchCompare).toHaveBeenCalledTimes(1);
  });
});
