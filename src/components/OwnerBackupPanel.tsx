import { useRef, useState, type ChangeEvent } from 'react';
import { AlertTriangle, CheckCircle2, DownloadCloud, FileUp, Loader2, ShieldCheck, UploadCloud } from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import { portfolioSettingLabel } from '../utils/ownerGovernance';

type Counts = { create: number; update?: number; unchanged: number };

interface RestoreSummary {
  settingsChanged: string[];
  festiveChanged?: boolean;
  cms: Record<string, { create: number; update: number; unchanged: number }>;
  seedHides: Counts;
  rules: Counts;
  invalid: Array<{ where: string; error: string }>;
  invalidCount: number;
  changes: number;
}

interface RestoreResponse {
  ok?: boolean;
  applied?: boolean;
  error?: string;
  summary?: RestoreSummary;
  backupCreatedAtIso?: string;
  result?: { applied: number; failed: Array<{ where: string; error: string }> };
}

const CMS_LABELS: Record<string, string> = {
  announcements: 'Announcements',
  credentials: 'Certifications',
  recognition: 'Honors',
  recommendations: 'Recommendations',
  disciplines: 'Skills & disciplines',
  experience: 'Experience',
};

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export default function OwnerBackupPanel({ isLight }: { isLight: boolean }) {
  const { user } = useFirebase();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [backup, setBackup] = useState<unknown>(null);
  const [preview, setPreview] = useState<RestoreResponse | null>(null);
  const [done, setDone] = useState<RestoreResponse | null>(null);

  const card = isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#090d16]';
  const titleCls = isLight ? 'text-slate-900' : 'text-white';
  const mutedCls = isLight ? 'text-slate-500' : 'text-slate-400';
  const primaryBtn = isLight
    ? 'bg-sky-600 text-white hover:bg-sky-700 border-sky-600'
    : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400 border-cyan-400';
  const ghostBtn = isLight
    ? 'border-slate-300 text-slate-700 hover:border-sky-400'
    : 'border-slate-700 text-slate-200 hover:border-cyan-500/50';

  const authHeaders = async (): Promise<Record<string, string>> =>
    user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {};

  const download = async () => {
    setDownloading(true);
    setError('');
    try {
      const res = await fetch('/api/owner/backup', { credentials: 'include', headers: await authHeaders() });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || `Backup failed (${res.status}).`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Backup failed.');
    } finally {
      setDownloading(false);
    }
  };

  const send = async (apply: boolean, payload: unknown): Promise<RestoreResponse> => {
    const res = await fetch('/api/owner/backup/restore', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
      body: JSON.stringify({ backup: payload, apply }),
    });
    const body = (await res.json().catch(() => ({}))) as RestoreResponse;
    if (!res.ok) throw new Error(body.error || `Restore failed (${res.status}).`);
    return body;
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setError('');
    setPreview(null);
    setDone(null);
    setBackup(null);
    if (!file) return;
    setFileName(file.name);
    if (file.size > MAX_FILE_BYTES) {
      setError('That file is larger than 2 MB, so it cannot be a backup from this site.');
      return;
    }
    setBusy(true);
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const result = await send(false, parsed);
      setBackup(parsed);
      setPreview(result);
    } catch (err) {
      setError(err instanceof SyntaxError ? 'That file is not valid JSON.' : err instanceof Error ? err.message : 'Could not read the file.');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!backup) return;
    setBusy(true);
    setError('');
    try {
      setDone(await send(true, backup));
      setPreview(null);
      setBackup(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  const summary = preview?.summary;

  return (
    <div className="space-y-4">
      <div className={`rounded-xl border p-4 ${card}`}>
        <h3 className={`text-sm font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          What a backup contains
        </h3>
        <p className={`text-[11px] mt-1 ${mutedCls}`}>
          Site Controls, festive themes, all Portfolio CMS content (announcements, certifications, honors, recommendations, skills,
          experience), hidden built-in items, and allow / block rules. Visitor data (inquiries, CV downloads, chats),
          audit logs, delegates, and site translations are never included. Keep the file private: it contains your
          booking link and access rules.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className={`rounded-xl border p-4 flex flex-col gap-3 ${card}`}>
          <div>
            <h4 className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
              <DownloadCloud className="w-3.5 h-3.5 text-cyan-400" />
              Download a backup
            </h4>
            <p className={`text-[11px] mt-0.5 ${mutedCls}`}>A JSON file of everything listed above, as it is right now.</p>
          </div>
          <button
            type="button"
            onClick={() => void download()}
            disabled={downloading}
            className={`self-start inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 ${primaryBtn}`}
          >
            {downloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <DownloadCloud className="w-3.5 h-3.5" />}
            Download backup
          </button>
        </div>

        <div className={`rounded-xl border p-4 flex flex-col gap-3 ${card}`}>
          <div>
            <h4 className={`text-xs font-display font-bold flex items-center gap-1.5 ${titleCls}`}>
              <UploadCloud className="w-3.5 h-3.5 text-cyan-400" />
              Restore from a backup
            </h4>
            <p className={`text-[11px] mt-0.5 ${mutedCls}`}>
              You will see exactly what changes before anything is saved. Restore adds and updates items; it never
              deletes anything.
            </p>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => void onFile(e)} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className={`self-start inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60 ${ghostBtn}`}
          >
            {busy && !preview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
            Choose backup file…
          </button>
          {fileName && <p className={`text-[11px] font-mono break-all ${mutedCls}`}>{fileName}</p>}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
            isLight ? 'border-rose-300 bg-rose-50 text-rose-900' : 'border-rose-500/40 bg-rose-950/30 text-rose-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {summary && (
        <div className={`rounded-xl border p-4 space-y-3 ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className={`text-xs font-display font-bold ${titleCls}`}>
              Preview{preview?.backupCreatedAtIso ? ` — backup from ${new Date(preview.backupCreatedAtIso).toLocaleString()}` : ''}
            </h4>
            <span className={`text-[11px] font-mono ${mutedCls}`}>{summary.changes} change(s)</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead>
                <tr className={`text-left font-mono uppercase text-[10px] ${mutedCls}`}>
                  <th className="py-1 pr-3 font-medium">Content</th>
                  <th className="py-1 pr-3 font-medium">New</th>
                  <th className="py-1 pr-3 font-medium">Updated</th>
                  <th className="py-1 font-medium">Same</th>
                </tr>
              </thead>
              <tbody className={titleCls}>
                {Object.entries(summary.cms).map(([key, c]) => (
                  <tr key={key} className={`border-t ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                    <td className="py-1 pr-3">{CMS_LABELS[key] || key}</td>
                    <td className="py-1 pr-3 tabular-nums">{c.create}</td>
                    <td className="py-1 pr-3 tabular-nums">{c.update}</td>
                    <td className={`py-1 tabular-nums ${mutedCls}`}>{c.unchanged}</td>
                  </tr>
                ))}
                <tr className={`border-t ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                  <td className="py-1 pr-3">Hidden built-in items</td>
                  <td className="py-1 pr-3 tabular-nums">{summary.seedHides.create}</td>
                  <td className="py-1 pr-3">—</td>
                  <td className={`py-1 tabular-nums ${mutedCls}`}>{summary.seedHides.unchanged}</td>
                </tr>
                <tr className={`border-t ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                  <td className="py-1 pr-3">Allow / block rules</td>
                  <td className="py-1 pr-3 tabular-nums">{summary.rules.create}</td>
                  <td className="py-1 pr-3">—</td>
                  <td className={`py-1 tabular-nums ${mutedCls}`}>{summary.rules.unchanged}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="text-[11px]">
            <span className={`font-semibold ${titleCls}`}>Site Controls: </span>
            {summary.settingsChanged.length ? (
              <span className={titleCls}>
                {summary.settingsChanged.length} setting(s) will change —{' '}
                <span className={mutedCls}>{summary.settingsChanged.map(portfolioSettingLabel).join(', ')}</span>
              </span>
            ) : (
              <span className={mutedCls}>no changes</span>
            )}
          </div>
          <div className="text-[11px]">
            <span className={`font-semibold ${titleCls}`}>Festive themes: </span>
            <span className={summary.festiveChanged ? titleCls : mutedCls}>
              {summary.festiveChanged ? 'will be replaced with the backup’s settings' : 'no changes'}
            </span>
          </div>

          {summary.invalidCount > 0 && (
            <div className={`rounded-lg border p-2 text-[11px] ${isLight ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-amber-500/30 bg-amber-950/20 text-amber-200'}`}>
              {summary.invalidCount} item(s) failed validation and will be skipped:
              <ul className="mt-1 list-disc pl-4 space-y-0.5">
                {summary.invalid.map((i) => (
                  <li key={`${i.where}-${i.error}`} className="break-words">
                    <span className="font-mono">{i.where}</span> — {i.error}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void apply()}
              disabled={busy || summary.changes === 0}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50 ${primaryBtn}`}
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              {summary.changes === 0 ? 'Nothing to restore' : `Apply ${summary.changes} change(s)`}
            </button>
            <button
              type="button"
              onClick={() => {
                setPreview(null);
                setBackup(null);
                setFileName('');
              }}
              disabled={busy}
              className={`inline-flex items-center rounded-lg border px-3 py-2 text-xs cursor-pointer disabled:opacity-50 ${ghostBtn}`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {done?.result && (
        <div
          role="status"
          className={`rounded-xl border p-3 text-xs ${
            done.result.failed.length
              ? isLight
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-amber-500/30 bg-amber-950/20 text-amber-200'
              : isLight
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
          }`}
        >
          Restore finished: {done.result.applied} change(s) saved
          {done.result.failed.length ? `, ${done.result.failed.length} failed.` : '.'} It is recorded in the Admin Audit
          Log.
          {done.result.failed.length > 0 && (
            <ul className="mt-1 list-disc pl-4">
              {done.result.failed.slice(0, 10).map((f) => (
                <li key={f.where} className="break-words">
                  <span className="font-mono">{f.where}</span> — {f.error}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
