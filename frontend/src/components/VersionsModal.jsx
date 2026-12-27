import React from 'react';
import { X, RotateCcw, CheckCircle2, Sparkles } from 'lucide-react';
import { formatBytes } from '../api';

export default function VersionsModal({ data, onClose, onRestore, restoring }) {
  if (!data) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-slate-900">Version History</h3>
            <p className="text-xs text-slate-500">
              {data.filename} · Latest {data.max_versions_kept} versions kept automatically
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        <div className="p-5 space-y-3 max-h-96 overflow-y-auto">
          {data.versions.map((v) => {
            const isActive = v.id === data.current_version_id;
            return (
              <div
                key={v.id}
                className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                  isActive ? 'border-blue-300 bg-blue-50/50' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-900">
                      Version v{v.version_number}
                    </span>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700">
                        <CheckCircle2 className="w-3 h-3" /> Active
                      </span>
                    )}
                    {v.is_deduplicated && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                        <Sparkles className="w-3 h-3" /> Dedup
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    {formatBytes(v.size_bytes)} · Uploaded by {v.uploaded_by_name || 'Member'} ·{' '}
                    {new Date(v.created_at).toLocaleString()}
                  </p>
                </div>

                {!isActive && (
                  <button
                    disabled={restoring}
                    onClick={() => onRestore(data.file_id, v.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium disabled:opacity-50"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
