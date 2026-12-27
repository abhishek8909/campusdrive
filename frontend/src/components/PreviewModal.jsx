import React from 'react';
import { X, Download } from 'lucide-react';
import { getFilePreviewUrl } from '../api';

/**
 * Bonus Feature: In-browser preview modal for PDFs and Images (PNG/JPG).
 */
export default function PreviewModal({ file, onClose }) {
  if (!file) return null;

  const isPdf = file.mime_type === 'application/pdf' || file.filename.toLowerCase().endsWith('.pdf');
  const isImage = file.mime_type?.startsWith('image/');
  const previewUrl = getFilePreviewUrl(file.id, true);
  const downloadUrl = getFilePreviewUrl(file.id, false);

  return (
    <div className="fixed inset-0 bg-slate-900/75 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[82vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
          <div>
            <h3 className="font-bold text-slate-900 text-sm">{file.filename}</h3>
            {file.ai_summary && (
              <p className="text-xs text-slate-500 line-clamp-1 mt-0.5">{file.ai_summary}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={downloadUrl}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium"
            >
              <Download className="w-3.5 h-3.5" /> Download
            </a>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100">
              <X className="w-5 h-5 text-slate-500" />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 flex items-center justify-center overflow-auto p-3">
          {isPdf ? (
            <iframe
              src={previewUrl}
              title={file.filename}
              className="w-full h-full rounded-lg border border-slate-200 bg-white"
            />
          ) : isImage ? (
            <img
              src={previewUrl}
              alt={file.filename}
              className="max-w-full max-h-full object-contain rounded-lg shadow"
            />
          ) : (
            <div className="text-center text-slate-600 text-sm p-8">
              In-browser preview supports PDF, PNG, and JPG files. Click <b>Download</b> to open DOCX files.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
