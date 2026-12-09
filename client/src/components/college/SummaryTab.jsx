import { useState } from 'react';
import { BookOpen, Sparkles, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../../api/client';
import CitationList from '../common/CitationList';

export default function SummaryTab({ workspaceId, hasIndexedDocs, selectedDocIds }) {
  const [topic, setTopic] = useState('');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleGenerate(e) {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.generateSummary(workspaceId, {
        topic: topic.trim() || undefined,
        docIds: selectedDocIds.length > 0 ? selectedDocIds : undefined,
      });
      setSummary(res);
    } catch (err) {
      setError(err.message || 'Summary generation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 h-full overflow-y-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-200">
        <div>
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-indigo-600" />
            Structured Study Summary
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Generates a Pydantic-validated overview, key concepts, and exam takeaways from your notes.
          </p>
        </div>
      </div>

      <form onSubmit={handleGenerate} className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <input
          type="text"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          disabled={!hasIndexedDocs || loading}
          placeholder="Optional topic focus (e.g., B-Trees, Dynamic Programming, Module 2)..."
          className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
        />
        <button
          type="submit"
          disabled={!hasIndexedDocs || loading}
          className="rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-4 py-2 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Generate Summary
        </button>
      </form>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!summary && !loading && (
        <div className="mt-10 text-center text-sm text-slate-400">
          {hasIndexedDocs
            ? 'Click "Generate Summary" to distill your uploaded course notes.'
            : 'Upload and index course PDFs first.'}
        </div>
      )}

      {summary && (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl bg-indigo-50/60 border border-indigo-200 p-4">
            <h4 className="text-lg font-bold text-slate-900">{summary.title}</h4>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed">{summary.overview}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 p-4">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Key Concepts
              </h5>
              <ul className="space-y-2">
                {summary.key_concepts?.map((concept, i) => (
                  <li key={i} className="text-sm text-slate-800 flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{concept}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                Exam Takeaways
              </h5>
              <ul className="space-y-2">
                {summary.exam_takeaways?.length ? (
                  summary.exam_takeaways.map((item, i) => (
                    <li key={i} className="text-sm text-slate-800 flex items-start gap-2">
                      <span className="h-5 w-5 rounded-full bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-xs text-slate-400">No additional takeaways returned.</li>
                )}
              </ul>
            </div>
          </div>

          <CitationList citations={summary.citations} label="Summary Sources" />
        </div>
      )}
    </div>
  );
}
