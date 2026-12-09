import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Microscope,
  MessageSquare,
  HelpCircle,
  GitCompare,
  Layers,
  Menu,
  SlidersHorizontal,
  Loader2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { api } from '../api/client';
import DocumentSidebar from '../components/common/DocumentSidebar';
import ChatPanel from '../components/chat/ChatPanel';
import SummaryTab from '../components/college/SummaryTab';
import QuizTab from '../components/college/QuizTab';
import CompareView from '../components/research/CompareView';
import ExtractionCards from '../components/research/ExtractionCards';

export default function WorkspaceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [workspace, setWorkspace] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedDocIds, setSelectedDocIds] = useState([]);
  const [activeTab, setActiveTab] = useState('chat');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // Settings popover state
  const [showSettings, setShowSettings] = useState(false);
  const [topK, setTopK] = useState(5);
  const [chunkSize, setChunkSize] = useState(800);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError('');
    api
      .getWorkspace(id)
      .then((res) => {
        setWorkspace(res.workspace);
        setDocuments(res.documents || []);
        setMessages(res.messages || []);
        setTopK(res.workspace?.settings?.topK ?? 5);
        setChunkSize(res.workspace?.settings?.chunkSize ?? 800);
        setActiveTab('chat');
        setSelectedDocIds([]);
      })
      .catch((err) => setError(err.message || 'Failed to load workspace.'))
      .finally(() => setLoading(false));
  }, [id]);

  function handleToggleDoc(docId) {
    setSelectedDocIds((prev) =>
      prev.includes(docId) ? prev.filter((d) => d !== docId) : [...prev, docId]
    );
  }

  function handleDocumentUpdated(docId, patch) {
    setDocuments((prev) => prev.map((d) => (d.id === docId ? { ...d, ...patch } : d)));
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await api.updateWorkspace(id, {
        settings: {
          topK: Number(topK),
          chunkSize: Number(chunkSize),
        },
      });
      setWorkspace(res.workspace);
      setShowSettings(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-500 gap-2">
        <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
        <span className="text-sm">Loading workspace...</span>
      </div>
    );
  }

  if (error && !workspace) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-2xl p-6 text-center">
          <AlertCircle className="h-8 w-8 text-rose-500 mx-auto" />
          <p className="mt-3 text-sm text-rose-700">{error}</p>
          <button
            onClick={() => navigate('/workspaces')}
            className="mt-4 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm cursor-pointer"
          >
            Back to Workspaces
          </button>
        </div>
      </div>
    );
  }

  const isCollege = workspace.mode === 'college';
  const hasIndexedDocs = documents.some((d) => d.status === 'indexed');

  const tabs = isCollege
    ? [
        { id: 'chat', label: 'Ask & Cite', icon: MessageSquare },
        { id: 'summary', label: 'Summary', icon: FileText },
        { id: 'quiz', label: 'Practice Quiz', icon: HelpCircle },
      ]
    : [
        { id: 'chat', label: 'Ask & Cite', icon: MessageSquare },
        { id: 'compare', label: 'Compare Papers', icon: GitCompare },
        { id: 'extract', label: 'Paper Extractions', icon: Layers },
      ];

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      {/* Top Bar */}
      <header className="h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="lg:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
            aria-label="Open documents drawer"
          >
            <Menu className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={() => navigate('/workspaces')}
            className="inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Workspaces</span>
          </button>

          <span className="text-slate-300">/</span>

          <h1 className="font-bold text-slate-900 truncate text-sm sm:text-base">
            {workspace.name}
          </h1>

          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${
              isCollege
                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            }`}
          >
            {isCollege ? <BookOpen className="h-3 w-3" /> : <Microscope className="h-3 w-3" />}
            {isCollege ? 'College Mode' : 'Research Mode'}
          </span>
        </div>

        {/* RAG Settings Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setShowSettings((s) => !s)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg px-2.5 py-1.5 hover:bg-slate-50 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              k={workspace.settings?.topK ?? 5} · chunk={workspace.settings?.chunkSize ?? 800}
            </span>
          </button>

          {showSettings && (
            <form
              onSubmit={handleSaveSettings}
              className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-4 z-30 space-y-3"
            >
              <div className="text-xs font-bold text-slate-900">RAG Pipeline Settings</div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Top-K (MMR Retrieval)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={topK}
                  onChange={(e) => setTopK(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">
                  Chunk Size (tokens, new uploads)
                </label>
                <input
                  type="number"
                  min={100}
                  max={4000}
                  step={50}
                  value={chunkSize}
                  onChange={(e) => setChunkSize(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="text-xs text-slate-500 px-2 py-1"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="text-xs bg-indigo-600 text-white px-3 py-1 rounded-lg font-medium cursor-pointer"
                >
                  {savingSettings ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          )}
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {/* Desktop Sidebar */}
        <div className="hidden lg:flex h-full">
          <DocumentSidebar
            workspaceId={id}
            mode={workspace.mode}
            documents={documents}
            selectedDocIds={selectedDocIds}
            onToggleDoc={handleToggleDoc}
            onUploaded={(doc) => setDocuments((prev) => [doc, ...prev])}
            onDeleted={(docId) => {
              setDocuments((prev) => prev.filter((d) => d.id !== docId));
              setSelectedDocIds((prev) => prev.filter((d) => d !== docId));
            }}
          />
        </div>

        {/* Mobile Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div className="relative z-10 h-full">
              <DocumentSidebar
                workspaceId={id}
                mode={workspace.mode}
                documents={documents}
                selectedDocIds={selectedDocIds}
                onToggleDoc={handleToggleDoc}
                onUploaded={(doc) => setDocuments((prev) => [doc, ...prev])}
                onDeleted={(docId) => {
                  setDocuments((prev) => prev.filter((d) => d.id !== docId));
                  setSelectedDocIds((prev) => prev.filter((d) => d !== docId));
                }}
                onCloseMobile={() => setMobileDrawerOpen(false)}
              />
            </div>
            <div
              className="flex-1 bg-slate-900/40"
              onClick={() => setMobileDrawerOpen(false)}
            />
          </div>
        )}

        {/* Right Panel with Mode Tabs */}
        <main className="flex-1 flex flex-col min-w-0 p-3 sm:p-5 gap-3">
          <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 w-fit">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer ${
                    active
                      ? isCollege
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 min-h-0">
            {activeTab === 'chat' && (
              <ChatPanel
                workspaceId={id}
                mode={workspace.mode}
                messages={messages}
                hasIndexedDocs={hasIndexedDocs}
                selectedDocIds={selectedDocIds}
                onMessagesChange={setMessages}
              />
            )}

            {activeTab === 'summary' && isCollege && (
              <SummaryTab
                workspaceId={id}
                hasIndexedDocs={hasIndexedDocs}
                selectedDocIds={selectedDocIds}
              />
            )}

            {activeTab === 'quiz' && isCollege && (
              <QuizTab
                workspaceId={id}
                hasIndexedDocs={hasIndexedDocs}
                selectedDocIds={selectedDocIds}
              />
            )}

            {activeTab === 'compare' && !isCollege && (
              <CompareView workspaceId={id} documents={documents} />
            )}

            {activeTab === 'extract' && !isCollege && (
              <ExtractionCards
                workspaceId={id}
                documents={documents}
                onDocumentUpdated={handleDocumentUpdated}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
