import { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
} from 'lucide-react';
import { api } from '../../api/client';

function StatusBadge({ status }) {
  if (status === 'indexed') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
        <CheckCircle2 className="h-3 w-3" />
        Indexed
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
        <AlertCircle className="h-3 w-3" />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
      <Loader2 className="h-3 w-3 animate-spin" />
      Processing
    </span>
  );
}

export default function DocumentSidebar({
  workspaceId,
  mode,
  documents,
  selectedDocIds,
  onToggleDoc,
  onUploaded,
  onDeleted,
  onCloseMobile,
}) {
  const fileInputRef = useRef(null);
  const [uploadState, setUploadState] = useState(null); // { filename, progress, stage }
  const [uploadError, setUploadError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  async function processFiles(fileList) {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    setUploadError('');
    for (const file of files) {
      if (!file.name.toLowerCase().endsWith('.pdf')) {
        setUploadError(`"${file.name}" is not a PDF file (.pdf).`);
        continue;
      }

      setUploadState({ filename: file.name, progress: 0, stage: 'uploading' });
      try {
        const res = await api.uploadPdfWithProgress(workspaceId, file, {
          onUploadProgress: (pct) => {
            setUploadState((prev) =>
              prev ? { ...prev, progress: pct, stage: pct >= 100 ? 'processing' : 'uploading' } : prev
            );
          },
          onProcessingStart: () => {
            setUploadState((prev) => (prev ? { ...prev, progress: 100, stage: 'processing' } : prev));
          },
        });
        setUploadState(null);
        onUploaded(res.document);
      } catch (err) {
        setUploadState(null);
        setUploadError(err.message || 'Upload failed.');
        break;
      }
    }
  }

  async function handleFileSelect(e) {
    const files = e.target.files;
    await processFiles(files);
    e.target.value = '';
  }

  function handleDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    if (!uploadState) setIsDragging(true);
  }

  function handleDragLeave(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  async function handleDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploadState) return;
    await processFiles(e.dataTransfer?.files);
  }

  async function handleDelete(docId) {
    setUploadError('');
    try {
      await api.deleteDocument(workspaceId, docId);
      onDeleted(docId);
    } catch (err) {
      setUploadError(err.message);
    }
  }

  const isCollege = mode === 'college';

  return (
    <aside className="w-80 bg-white border-r border-slate-200 flex flex-col h-full">
      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            {isCollege ? 'Course Materials' : 'Research Papers'}
          </h2>
          <p className="text-xs text-slate-500">
            {documents.length} PDF{documents.length === 1 ? '' : 's'} in workspace
          </p>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1 rounded-lg text-slate-400 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      {/* Upload Dropzone / Button */}
      <div
        className="p-4 border-b border-slate-100"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,application/pdf"
          onChange={handleFileSelect}
          className="hidden"
          data-testid="pdf-file-input"
        />
        <button
          type="button"
          disabled={Boolean(uploadState)}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full border-2 border-dashed rounded-xl p-3.5 text-center transition cursor-pointer ${
            isDragging
              ? isCollege
                ? 'border-indigo-500 bg-indigo-50'
                : 'border-emerald-500 bg-emerald-50'
              : isCollege
              ? 'border-indigo-200 hover:border-indigo-400 hover:bg-indigo-50/40'
              : 'border-emerald-200 hover:border-emerald-400 hover:bg-emerald-50/40'
          } disabled:opacity-60`}
        >
          <Upload
            className={`h-5 w-5 mx-auto ${isCollege ? 'text-indigo-600' : 'text-emerald-600'}`}
          />
          <span className="block mt-1.5 text-xs font-semibold text-slate-800">
            {isDragging ? 'Drop PDF here to upload' : 'Click or Drag & Drop PDF'}
          </span>
          <span className="block text-[11px] text-slate-500 mt-0.5">
            Max 20 MB · Page citations preserved
          </span>
        </button>

        {uploadState && (
          <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span className="truncate max-w-[180px]">{uploadState.filename}</span>
              <span>
                {uploadState.stage === 'processing'
                  ? 'Indexing chunks...'
                  : `${uploadState.progress}%`}
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  isCollege ? 'bg-indigo-600' : 'bg-emerald-600'
                }`}
                style={{ width: `${uploadState.progress}%` }}
              />
            </div>
          </div>
        )}

        {uploadError && (
          <div className="mt-2.5 rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700 flex items-start gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>

      {/* Document List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {documents.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8 px-3">
            Upload at least one PDF to start asking grounded questions.
          </p>
        ) : (
          documents.map((doc) => {
            const isSelected = selectedDocIds.includes(doc.id);
            return (
              <div
                key={doc.id}
                className={`rounded-xl border p-3 transition ${
                  isSelected
                    ? 'border-indigo-300 bg-indigo-50/40'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleDoc(doc.id)}
                    title="Filter Q&A or select for comparison"
                    className="mt-1 rounded border-slate-300 text-indigo-600 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-900 break-words">
                        {doc.filename}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc.id)}
                        title="Delete document"
                        className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <StatusBadge status={doc.status} />
                      {doc.status === 'indexed' && (
                        <span className="text-[11px] text-slate-500">
                          {doc.pageCount}p · {doc.chunkCount} chunks
                        </span>
                      )}
                    </div>

                    {doc.status === 'failed' && doc.errorMessage && (
                      <p className="mt-1.5 text-[11px] text-rose-600">{doc.errorMessage}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {documents.length > 0 && (
        <div className="p-3 border-t border-slate-100 text-[11px] text-slate-500 flex items-center gap-1.5">
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <span>
            {selectedDocIds.length > 0
              ? `Filtering Q&A to ${selectedDocIds.length} selected PDF(s)`
              : 'All indexed PDFs active in Q&A'}
          </span>
        </div>
      )}
    </aside>
  );
}
