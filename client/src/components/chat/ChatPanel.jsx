import { useEffect, useRef, useState } from 'react';
import { Send, Trash2, AlertTriangle, Loader2, Sparkles, AlertCircle } from 'lucide-react';
import { api } from '../../api/client';
import CitationList from '../common/CitationList';

function renderFormattedContent(text) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? (
      <strong key={idx} className="font-semibold">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export default function ChatPanel({
  workspaceId,
  mode,
  messages,
  hasIndexedDocs,
  selectedDocIds,
  onMessagesChange,
}) {
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const starterQuestions =
    mode === 'college'
      ? [
          'What are the core concepts covered in these lecture notes?',
          'Explain the key definitions and time/space complexities.',
          'What topics are listed on the syllabus?',
        ]
      : [
          'What problem do the uploaded papers address and what methods do they propose?',
          'What datasets and evaluation metrics are reported?',
          'What limitations are acknowledged by the authors?',
        ];

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    setError('');
    setSending(true);
    setQuestion('');

    try {
      const res = await api.askQuestion(workspaceId, {
        question: trimmed,
        docIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
      });
      onMessagesChange([...messages, res.userMessage, res.assistantMessage]);
    } catch (err) {
      setError(err.message || 'Failed to get answer.');
      setQuestion(trimmed);
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    setError('');
    try {
      await api.clearChat(workspaceId);
      onMessagesChange([]);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Grounded Q&amp;A {selectedDocIds.length > 0 && `(${selectedDocIds.length} filtered)`}
          </h3>
          <p className="text-xs text-slate-500">
            Answers cite exact PDF pages and refuse if your documents lack the answer.
          </p>
        </div>

        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClear}
            className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-rose-600 px-2.5 py-1.5 rounded-lg hover:bg-rose-50 transition cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Chat
          </button>
        )}
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto py-8">
            <div className="h-12 w-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
              <Sparkles className="h-6 w-6" />
            </div>
            <h4 className="text-base font-semibold text-slate-900">
              {hasIndexedDocs
                ? 'Ask anything in your uploaded PDFs'
                : 'Upload a PDF on the left to begin'}
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              ScholarRAG retrieves the top MMR-reranked chunks and cites exact page numbers.
            </p>

            {hasIndexedDocs && (
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {starterQuestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => submitQuestion(q)}
                    className="text-xs text-left bg-slate-50 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 text-slate-700 hover:text-indigo-700 px-3 py-2 rounded-xl transition cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id || idx}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    isUser
                      ? 'bg-indigo-600 text-white'
                      : msg.refused
                      ? 'bg-amber-50 border border-amber-200 text-amber-900'
                      : 'bg-slate-50 border border-slate-200 text-slate-800'
                  }`}
                >
                  {msg.refused && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 mb-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Insufficient Document Context
                    </div>
                  )}
                  <div className="whitespace-pre-wrap leading-relaxed">
                    {renderFormattedContent(msg.content)}
                  </div>
                  {!isUser && <CitationList citations={msg.citations} />}
                </div>
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex justify-start">
            <div className="bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-500 inline-flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Retrieving chunks &amp; generating cited answer...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Error + Input */}
      <div className="p-4 border-t border-slate-200 bg-white">
        {error && (
          <div className="mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={!hasIndexedDocs || sending}
            placeholder={
              hasIndexedDocs
                ? 'Ask a question grounded in your documents...'
                : 'Upload and index a PDF first...'
            }
            data-testid="chat-input"
            className="flex-1 rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={!hasIndexedDocs || sending || !question.trim()}
            data-testid="chat-submit"
            className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2.5 text-sm font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
}
