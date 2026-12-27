import React, { useEffect, useState, useCallback } from 'react';
import {
  Cloud,
  Upload,
  FileText,
  Download,
  Share2,
  History,
  Trash2,
  Eye,
  Copy,
  LogOut,
  Activity,
  HardDrive,
  Sparkles,
  Check,
  AlertCircle,
} from 'lucide-react';
import { apiRequest, formatBytes, getToken, setToken, getFilePreviewUrl } from './api';
import AuthView from './components/AuthView';
import UsageChart from './components/UsageChart';
import VersionsModal from './components/VersionsModal';
import PreviewModal from './components/PreviewModal';

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [files, setFiles] = useState([]);
  const [usage, setUsage] = useState(null);
  const [activeTab, setActiveTab] = useState('files'); // 'files' | 'activity'
  const [uploading, setUploading] = useState(false);
  const [banner, setBanner] = useState(null); // { type: 'success'|'error', text: string }
  const [sharePopup, setSharePopup] = useState(null); // { filename, share_url, expires_at }
  const [versionsData, setVersionsData] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  const loadWorkspace = useCallback(async (currentUser) => {
    const [filesRes, usageRes] = await Promise.all([
      apiRequest('/api/files'),
      apiRequest(`/api/tenants/${currentUser.tenant_id}/usage`),
    ]);
    setFiles(filesRes.files || []);
    setUsage(usageRes);
  }, []);

  useEffect(() => {
    const init = async () => {
      if (!getToken()) {
        setBooting(false);
        return;
      }
      try {
        const res = await apiRequest('/api/auth/me');
        setUser(res.user);
        await loadWorkspace(res.user);
      } catch {
        setToken(null);
      } finally {
        setBooting(false);
      }
    };
    init();
  }, [loadWorkspace]);

  const handleAuthSuccess = async (authedUser) => {
    setUser(authedUser);
    await loadWorkspace(authedUser);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setFiles([]);
    setUsage(null);
    setBanner(null);
  };

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiRequest('/api/files', {
        method: 'POST',
        body: formData,
      });
      setBanner({ type: 'success', text: res.message });
      await loadWorkspace(user);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setUploading(false);
    }
  };

  const handleShare = async (file) => {
    setBanner(null);
    try {
      const res = await apiRequest(`/api/files/${file.id}/share`, { method: 'POST' });
      setSharePopup({
        filename: file.filename,
        share_url: res.share_url,
        expires_at: res.expires_at,
        expires_in_minutes: res.expires_in_minutes,
      });
      setCopiedShare(false);
      await loadWorkspace(user);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleOpenVersions = async (fileId) => {
    try {
      const res = await apiRequest(`/api/files/${fileId}/versions`);
      setVersionsData(res);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleRestoreVersion = async (fileId, versionId) => {
    setRestoring(true);
    try {
      const res = await apiRequest(`/api/files/${fileId}/versions/${versionId}/restore`, {
        method: 'POST',
      });
      setBanner({ type: 'success', text: res.message });
      setVersionsData(null);
      await loadWorkspace(user);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setRestoring(false);
    }
  };

  const handleDelete = async (file) => {
    if (!window.confirm(`Delete "${file.filename}" and all its stored versions?`)) return;
    setBanner(null);
    try {
      const res = await apiRequest(`/api/files/${file.id}`, { method: 'DELETE' });
      setBanner({ type: 'success', text: res.message });
      await loadWorkspace(user);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const copyText = (text, setter) => {
    navigator.clipboard.writeText(text);
    setter(true);
    setTimeout(() => setter(false), 2000);
  };

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        Loading CampusDrive...
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthSuccess={handleAuthSuccess} />;
  }

  const usedPct = usage?.percent_used || 0;
  const barColor =
    usedPct >= 90 ? 'bg-red-600' : usedPct >= 70 ? 'bg-amber-500' : 'bg-blue-600';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-700 text-white">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-slate-900 leading-none">CampusDrive</h1>
                <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                  {user.tenantName}
                </span>
                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600 capitalize">
                  {user.role}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Signed in as {user.name} ({user.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {user.inviteCode && (
              <button
                onClick={() => copyText(user.inviteCode, setCopiedInvite)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700"
                title="Share this invite code with members of your club/department"
              >
                {copiedInvite ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Invite: <span className="font-mono font-bold">{user.inviteCode}</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium"
            >
              <LogOut className="w-3.5 h-3.5" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Status Banner */}
        {banner && (
          <div
            className={`p-3.5 rounded-xl border flex items-start gap-2.5 text-sm ${
              banner.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{banner.text}</span>
          </div>
        )}

        {/* Expiring Share Link Popup Banner */}
        {sharePopup && (
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-blue-900 uppercase">
                Expiring Share Link ({sharePopup.expires_in_minutes} min) — {sharePopup.filename}
              </p>
              <p className="text-xs text-blue-700 font-mono truncate mt-0.5">
                {sharePopup.share_url}
              </p>
              <p className="text-[11px] text-blue-600 mt-0.5">
                Expires at {new Date(sharePopup.expires_at).toLocaleTimeString()} (returns HTTP 410 afterwards)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => copyText(sharePopup.share_url, setCopiedShare)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium"
              >
                {copiedShare ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedShare ? 'Copied!' : 'Copy Link'}
              </button>
              <button
                onClick={() => setSharePopup(null)}
                className="text-xs text-blue-700 hover:underline px-2"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Top Grid: Quota Meter + Upload + Usage Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Quota Meter Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1.5">
                  <HardDrive className="w-4 h-4 text-blue-600" /> Tenant Quota Meter
                </span>
                <span className="text-xs font-bold text-slate-700">{usedPct}% used</span>
              </div>

              <div className="mt-3">
                <div className="text-2xl font-bold text-slate-900">
                  {formatBytes(usage?.used_bytes || 0)}{' '}
                  <span className="text-sm font-normal text-slate-500">
                    / {formatBytes(usage?.quota_bytes || 15 * 1024 * 1024)}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden mt-2.5">
                  <div
                    className={`h-full ${barColor} transition-all duration-300`}
                    style={{ width: `${Math.min(100, usedPct)}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs text-slate-500 mt-2">
                  <span>Remaining: {formatBytes(usage?.remaining_bytes || 0)}</span>
                  <span>Max 3 versions/file</span>
                </div>
              </div>
            </div>

            {usage?.dedup_saved_bytes > 0 && (
              <div className="mt-4 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
                Deduplication saved <b>{formatBytes(usage.dedup_saved_bytes)}</b>
              </div>
            )}

            <label className="mt-4 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer transition">
              <Upload className="w-4 h-4" />
              {uploading ? 'Uploading to Cloud...' : 'Upload File (PDF, PNG, JPG, DOCX)'}
              <input
                type="file"
                className="hidden"
                disabled={uploading}
                onChange={handleUpload}
              />
            </label>
          </div>

          {/* Usage Chart Over Time Card (Bonus) */}
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Storage Usage Over Time (15 MB Tenant Limit)
              </h2>
              <span className="text-xs text-slate-400">
                Cloud Object Storage · Stateless PaaS
              </span>
            </div>
            <UsageChart history={usage?.history || []} quotaBytes={usage?.quota_bytes} />
          </div>
        </div>

        {/* Tabs: Files vs Activity Log */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 px-5">
            <div className="flex gap-6">
              <button
                onClick={() => setActiveTab('files')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'files'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <FileText className="w-4 h-4" /> Private Files ({files.length})
              </button>
              <button
                onClick={() => setActiveTab('activity')}
                className={`py-3.5 text-sm font-semibold border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'activity'
                    ? 'border-blue-700 text-blue-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <Activity className="w-4 h-4" /> Activity Log ({usage?.activity?.length || 0})
              </button>
            </div>
            <span className="text-xs text-slate-400 hidden sm:inline">
              Re-uploading the same filename automatically creates a new version (max 3 kept)
            </span>
          </div>

          {activeTab === 'files' ? (
            files.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-sm">
                No files in <b>{user.tenantName}</b> yet. Upload a PDF, PNG, JPG, or DOCX to get started.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-5 py-3">File &amp; AI Tags</th>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3">Size</th>
                      <th className="px-4 py-3">Updated</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {files.map((file) => {
                      const canPreview =
                        file.mime_type === 'application/pdf' ||
                        file.mime_type?.startsWith('image/');
                      return (
                        <tr key={file.id} className="hover:bg-slate-50/70">
                          <td className="px-5 py-3.5">
                            <div className="font-medium text-slate-900 flex items-center gap-2">
                              <span>{file.filename}</span>
                              {file.current_version?.is_deduplicated && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-700">
                                  DEDUP
                                </span>
                              )}
                            </div>
                            {file.ai_tags?.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {file.ai_tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium"
                                  >
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            <span className="font-semibold">
                              v{file.current_version?.version_number || 1}
                            </span>{' '}
                            <span className="text-slate-400">({file.version_count}/3 kept)</span>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600 font-mono">
                            {formatBytes(file.current_version?.size_bytes || 0)}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-500">
                            {new Date(file.updated_at).toLocaleString()}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {canPreview && (
                                <button
                                  onClick={() => setPreviewFile(file)}
                                  title="Preview in browser"
                                  className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                              )}
                              <a
                                href={getFilePreviewUrl(file.id, false)}
                                title="Download file"
                                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                              >
                                <Download className="w-4 h-4" />
                              </a>
                              <button
                                onClick={() => handleOpenVersions(file.id)}
                                title="Versions & Restore"
                                className="p-1.5 rounded-lg hover:bg-slate-200 text-slate-600"
                              >
                                <History className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleShare(file)}
                                title="Create 10-min expiring share link"
                                className="p-1.5 rounded-lg hover:bg-blue-100 text-blue-700"
                              >
                                <Share2 className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDelete(file)}
                                title="Delete file and free space"
                                className="p-1.5 rounded-lg hover:bg-red-100 text-red-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="divide-y divide-slate-100">
              {(usage?.activity || []).length === 0 ? (
                <div className="p-10 text-center text-slate-500 text-sm">
                  No tenant activity recorded yet.
                </div>
              ) : (
                usage.activity.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold uppercase ${
                          log.action === 'delete'
                            ? 'bg-red-100 text-red-700'
                            : log.action === 'upload'
                            ? 'bg-blue-100 text-blue-700'
                            : log.action === 'share'
                            ? 'bg-purple-100 text-purple-700'
                            : log.action === 'restore'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.action}
                      </span>
                      <span className="font-medium text-slate-900">{log.file_name}</span>
                      {log.details && (
                        <span className="text-xs text-slate-500">— {log.details}</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {log.user_name} · {new Date(log.created_at).toLocaleString()}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </main>

      <VersionsModal
        data={versionsData}
        onClose={() => setVersionsData(null)}
        onRestore={handleRestoreVersion}
        restoring={restoring}
      />

      <PreviewModal file={previewFile} onClose={() => setPreviewFile(null)} />
    </div>
  );
}
