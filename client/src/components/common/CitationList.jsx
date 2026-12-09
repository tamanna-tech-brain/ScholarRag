import { useState } from 'react';
import { FileText, ChevronDown, ChevronUp } from 'lucide-react';

export default function CitationList({ citations = [], label = 'Sources' }) {
  const [expandedIdx, setExpandedIdx] = useState(null);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 pt-2.5 border-t border-slate-200/80">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        {label} ({citations.length})
      </div>
      <div className="flex flex-wrap gap-1.5">
        {citations.map((cit, idx) => {
          const isOpen = expandedIdx === idx;
          return (
            <button
              key={`${cit.filename}-${cit.page}-${idx}`}
              type="button"
              onClick={() => setExpandedIdx(isOpen ? null : idx)}
              data-testid={`citation-pill-${idx}`}
              className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-md border transition cursor-pointer ${
                isOpen
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileText className="h-3 w-3 shrink-0" />
              <span className="font-medium truncate max-w-[160px]">{cit.filename}</span>
              <span className="text-slate-400">·</span>
              <span>p.{cit.page}</span>
              {isOpen ? (
                <ChevronUp className="h-3 w-3 shrink-0" />
              ) : (
                <ChevronDown className="h-3 w-3 shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {expandedIdx !== null && citations[expandedIdx] && (
        <div
          data-testid="citation-snippet-box"
          className="mt-2 rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs text-slate-700 leading-relaxed"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-500 mb-1">
            <span className="font-semibold text-slate-700">
              {citations[expandedIdx].filename} — Page {citations[expandedIdx].page}
            </span>
            {citations[expandedIdx].score !== undefined &&
              citations[expandedIdx].score !== null && (
                <span>Similarity: {(citations[expandedIdx].score * 100).toFixed(0)}%</span>
              )}
          </div>
          <p className="italic text-slate-600">&ldquo;{citations[expandedIdx].snippet}&rdquo;</p>
        </div>
      )}
    </div>
  );
}
