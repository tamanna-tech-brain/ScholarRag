import { useState } from 'react';
import { Layers, Loader2, AlertCircle, Sparkles } from 'lucide-react';
import { api } from '../../api/client';
import CitationList from '../common/CitationList';

const FIELDS = [
  { key: 'problem', label: 'Problem Statement' },
  { key: 'methodology', label: 'Methodology' },
  { key: 'dataset', label: 'Dataset / Benchmarks' },
  { key: 'results', label: 'Key Results' },
  { key: 'limitations', label: 'Limitations' },
];

export default function ExtractionCards({ workspaceId, documents, onDocumentUpdated }) {
  const indexedDocs = documents.filter((d) => d.status === 'indexed');
  const [extractingId, setExtractingId] = useState(null);
  const [error, setError] = useState('');

  async function handleExtract(docId) {
    setExtractingId(docId);
    setError('');
    try {
      const res = await api.extractPaper(workspaceId, { docId });
      onDocumentUpdated(docId, {
        extraction: {
          problem: res.problem,
          methodology: res.methodology,
          dataset: res.dataset,
          results: res.results,
          limitations: res.limitations,
          citations: res.citations || [],
          extractedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      setError(err.message || 'Extraction failed.');
    } finally {
      setExtractingId(null);
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 sm:p-6 h-full overflow-y-auto">
      <div className="pb-4 border-b border-slate-200">
        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Layers className="h-4 w-4 text-emerald-600" />
          Structured Paper Extraction Cards
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Extracts Problem, Methodology, Dataset, Results, and Limitations per paper with page
          citations.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {indexedDocs.length === 0 ? (
        <div className="mt-8 rounded-xl bg-slate-50 border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
          Upload and index a research paper PDF to extract structured fields.
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {indexedDocs.map((doc) => {
            const ext = doc.extraction;
            const hasExt = Boolean(ext && ext.problem);
            const busy = extractingId === doc.id;

            return (
              <div key={doc.id} className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{doc.filename}</h4>
                    <span className="text-xs text-slate-500">
                      {doc.pageCount} pages · {doc.chunkCount} chunks
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleExtract(doc.id)}
                    className="rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-3.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {hasExt ? 'Re-extract Fields' : 'Extract Fields'}
                  </button>
                </div>

                {hasExt ? (
                  <div className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {FIELDS.map((f) => (
                        <div
                          key={f.key}
                          className={`rounded-lg border border-slate-200 bg-slate-50/50 p-3 ${
                            f.key === 'limitations' ? 'md:col-span-2' : ''
                          }`}
                        >
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                            {f.label}
                          </div>
                          <p className="mt-1 text-sm text-slate-800 leading-relaxed">
                            {ext[f.key]}
                          </p>
                        </div>
                      ))}
                    </div>

                    <CitationList citations={ext.citations} label="Paper Citations" />
                  </div>
                ) : (
                  <div className="p-5 text-xs text-slate-500">
                    Click &ldquo;Extract Fields&rdquo; to populate structured cards for this paper.
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
