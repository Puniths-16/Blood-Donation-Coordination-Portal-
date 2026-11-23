import { Download, X } from 'lucide-react';
import { useEffect } from 'react';

export interface PrivateDocPreview {
  title: string;
  subtitle: string;
  fileName: string;
  blobUrl: string;
  contentType: string;
}

interface PrivateDocumentModalProps {
  preview: PrivateDocPreview | null;
  onClose: () => void;
}

export function PrivateDocumentModal({ preview, onClose }: PrivateDocumentModalProps) {
  useEffect(() => {
    if (!preview) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [preview, onClose]);

  if (!preview) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={preview.title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-semibold text-slate-950">
              {preview.title}
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-slate-500">{preview.subtitle}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <a
              href={preview.blobUrl}
              download={preview.fileName}
              className="btn-secondary-3d inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close document preview"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4">
          {preview.contentType.includes('pdf') ? (
            <iframe
              src={preview.blobUrl}
              title={preview.fileName}
              className="h-[68vh] w-full rounded-xl border border-slate-200 bg-white"
            />
          ) : (
            <div className="flex justify-center">
              <img
                src={preview.blobUrl}
                alt={preview.title}
                className="max-h-[68vh] rounded-xl border border-slate-200 bg-white object-contain"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
