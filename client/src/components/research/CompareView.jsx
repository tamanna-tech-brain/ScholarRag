import { useState } from 'react';
import { GitCompare, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import CitationList from '../common/CitationList';

export default function CompareView({ workspaceId, documents }) {
  const indexedDocs = documents.filter((d) => d.status === 'indexed');
  const [compareIds, setCompareIds] = useState([]);
  const [aspect, setAspect] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function togglePaper(id) {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCompare(e) {
    e.preventDefault();
    if (compareIds.length < 2) {
      setError('Select at least 2 indexed papers to compare side by side.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await api.comparePapers(workspaceId, {
        docIds: compareIds,
        aspect: aspect.trim() || undefined,
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Comparison failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 h-full overflow-y-auto">
      <div className="pb-4 border-b border-slate-200">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <GitCompare className="h-4 w-4 text-emerald-600" />
          Side-by-Side Paper Comparison
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Retrieves chunks independently per paper so each paper gets fair representation before
          synthesizing the comparison table.
        </p>
      </div>

      {indexedDocs.length < 2 ? (
        <div className="mt-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Upload and index at least <strong>2 research papers</strong> in this workspace to unlock
          side-by-side comparison.
        </div>
      ) : (
        <form onSubmit={handleCompare} className="mt-4 space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Select 2+ Papers ({compareIds.length} selected)
            </div>
            <div className="flex flex-wrap gap-2">
              {indexedDocs.map((doc) => {
                const active = compareIds.includes(doc.id);
                return (
                  <label
                    key={doc.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition ${
                      active
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => togglePaper(doc.id)}
                      className="rounded text-emerald-600"
                    />
                    <span className="truncate max-w-[200px]">{doc.filename}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={aspect}
              onChange={(e) => setAspect(e.target.value)}
              placeholder="Optional focus aspect (e.g., training efficiency, memory overhead, datasets)..."
              className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={loading || compareIds.length < 2}
              className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              Compare Selected
            </button>
          </div>
        </form>
      )}

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && !result.refused && (
        <div className="mt-6 space-y-5">
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
              Cross-Paper Synthesis
            </h4>
            <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">{result.synthesis}</p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600 w-44">
                    Dimension
                  </th>
                  {result.papers?.map((paper) => (
                    <th
                      key={paper.doc_id}
                      className="px-4 py-3 text-left text-xs font-semibold text-slate-800"
                    >
                      {paper.filename}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {result.rows?.map((row, idx) => (
                  <tr key={idx} className="align-top hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-semibold text-slate-900 bg-slate-50/40">
                      {row.dimension}
                    </td>
                    {result.papers?.map((paper) => {
                      const cell = row.cells?.find(
                        (c) => c.doc_id === paper.doc_id || c.filename === paper.filename
                      );
                      return (
                        <td key={paper.doc_id} className="px-4 py-3 text-slate-700 leading-relaxed">
                          {cell?.summary || '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <CitationList citations={result.citations} label="Evidence Chunks Used" />
        </div>
      )}
    </div>
  );
}
