import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BookOpen,
  Microscope,
  Plus,
  Trash2,
  FileText,
  LogOut,
  Sparkles,
  Loader2,
  AlertCircle,
  X,
  ArrowRight,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function WorkspacesPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [workspaces, setWorkspaces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create Modal state
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState('');
  const [mode, setMode] = useState('college');
  const [description, setDescription] = useState('');
  const [topK, setTopK] = useState(5);
  const [chunkSize, setChunkSize] = useState(800);
  const [creating, setCreating] = useState(false);

  async function loadWorkspaces() {
    setLoading(true);
    setError('');
    try {
      const res = await api.listWorkspaces();
      setWorkspaces(res.workspaces || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadWorkspaces();
  }, []);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const res = await api.createWorkspace({
        name,
        mode,
        description,
        settings: {
          topK: Number(topK) || 5,
          chunkSize: Number(chunkSize) || 800,
          chunkOverlap: 150,
        },
      });
      setShowModal(false);
      setName('');
      setDescription('');
      navigate(`/workspaces/${res.workspace.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(e, wsId) {
    e.stopPropagation();
    try {
      await api.deleteWorkspace(wsId);
      setWorkspaces((prev) => prev.filter((w) => w.id !== wsId));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5 font-bold text-lg text-slate-900">
            <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>ScholarRAG</span>
          </div>

          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-600 hidden sm:inline">
              Signed in as <strong className="text-slate-900">{user?.name}</strong>
            </span>
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Your Workspaces</h1>
            <p className="text-sm text-slate-500 mt-1">
              Each workspace isolates documents in its own vector collection and tailors prompts to
              its mode.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 text-sm font-medium shadow-xs cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>New Workspace</span>
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-lg bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="mt-16 flex flex-col items-center justify-center text-slate-500 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            <span className="text-sm">Loading workspaces...</span>
          </div>
        ) : workspaces.length === 0 ? (
          <div className="mt-10 bg-white border border-dashed border-slate-300 rounded-2xl p-12 text-center">
            <Sparkles className="h-10 w-10 text-indigo-500 mx-auto" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900">No workspaces yet</h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Create a <strong>College</strong> workspace for lecture notes &amp; quizzes, or a{' '}
              <strong>Research</strong> workspace to compare and extract papers.
            </p>
            <button
              onClick={() => setShowModal(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 text-sm font-medium cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create First Workspace
            </button>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {workspaces.map((ws) => {
              const isCollege = ws.mode === 'college';
              return (
                <div
                  key={ws.id}
                  onClick={() => navigate(`/workspaces/${ws.id}`)}
                  className="group bg-white border border-slate-200 hover:border-indigo-300 rounded-xl p-5 shadow-xs hover:shadow-md transition cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                          isCollege
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {isCollege ? (
                          <BookOpen className="h-3.5 w-3.5" />
                        ) : (
                          <Microscope className="h-3.5 w-3.5" />
                        )}
                        {isCollege ? 'College Assistant' : 'Research Intelligence'}
                      </span>

                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, ws.id)}
                        aria-label={`Delete ${ws.name}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <h3 className="mt-3 text-lg font-semibold text-slate-900 group-hover:text-indigo-700 transition">
                      {ws.name}
                    </h3>
                    <p className="mt-1 text-sm text-slate-500 line-clamp-2">
                      {ws.description ||
                        (isCollege
                          ? 'Course notes, Q&A with citations, summaries & MCQ quizzes.'
                          : 'Paper Q&A, structured extraction & multi-paper comparison.')}
                    </p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" />
                      {ws.documentCount ?? 0} PDF{(ws.documentCount ?? 0) === 1 ? '' : 's'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-indigo-600 group-hover:translate-x-0.5 transition">
                      Open <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Create Workspace Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Create Workspace</h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Choose Workspace Mode
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('college')}
                    className={`text-left rounded-xl p-3.5 border-2 transition cursor-pointer ${
                      mode === 'college'
                        ? 'border-indigo-600 bg-indigo-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                      <BookOpen className="h-4 w-4 text-indigo-600" />
                      College Assistant
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Syllabus &amp; notes QA, study summaries, and MCQ quizzes.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('research')}
                    className={`text-left rounded-xl p-3.5 border-2 transition cursor-pointer ${
                      mode === 'research'
                        ? 'border-emerald-600 bg-emerald-50/70'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-semibold text-sm text-slate-900">
                      <Microscope className="h-4 w-4 text-emerald-600" />
                      Research Intelligence
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Paper Q&amp;A, side-by-side compare, and field extraction.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="ws-name" className="block text-sm font-medium text-slate-700 mb-1">
                  Workspace Name
                </label>
                <input
                  id="ws-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={mode === 'college' ? 'CS 301 Operating Systems' : 'LLM Efficiency Papers'}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label htmlFor="ws-desc" className="block text-sm font-medium text-slate-700 mb-1">
                  Description <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <input
                  id="ws-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Exam revision notes or literature review focus"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label htmlFor="ws-topk" className="block text-xs font-medium text-slate-600 mb-1">
                    Retrieval Top-K (MMR)
                  </label>
                  <input
                    id="ws-topk"
                    type="number"
                    min={1}
                    max={20}
                    value={topK}
                    onChange={(e) => setTopK(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="ws-chunk" className="block text-xs font-medium text-slate-600 mb-1">
                    Chunk Size (tokens)
                  </label>
                  <input
                    id="ws-chunk"
                    type="number"
                    min={100}
                    max={4000}
                    step={50}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white inline-flex items-center gap-2 cursor-pointer"
                >
                  {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create Workspace
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
