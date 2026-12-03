import { useEffect, useRef, useState } from 'react';
import { getBlueprint } from '../engine/blueprints.ts';
import { exportBackupJson, parseImportedBackup } from '../engine/storage.ts';
import type { AttemptResult, CertId } from '../types/exam.ts';
import { DomainRadarChart } from './DomainRadarChart.tsx';
import { DownloadIcon } from './Icons.tsx';

interface HistoryAnalyticsViewProps {
  certId: CertId;
  history: readonly AttemptResult[];
  onViewReport: (result: AttemptResult) => void;
  onImportHistory: (imported: AttemptResult[]) => void;
  onClearCertHistory: (certId: CertId) => void;
  onBackToHub: () => void;
}

export function HistoryAnalyticsView({
  certId,
  history,
  onViewReport,
  onImportHistory,
  onClearCertHistory,
  onBackToHub,
}: HistoryAnalyticsViewProps) {
  const blueprint = getBlueprint(certId);
  const certAttempts = history.filter((h) => h.certId === certId);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const confirmClearRef = useRef<HTMLDialogElement>(null);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [importStatus, setImportStatus] = useState<string | null>(null);

  useEffect(() => {
    const dlg = confirmClearRef.current;
    if (!dlg) return;
    if (showClearConfirm && !dlg.open) dlg.showModal();
    else if (!showClearConfirm && dlg.open) dlg.close();
  }, [showClearConfirm]);

  const cumulativeByDomain = blueprint.domains.map((dom) => {
    let correct = 0;
    let total = 0;
    for (const attempt of certAttempts) {
      const row = attempt.domainBreakdown.find((d) => d.domainId === dom.id);
      if (row) {
        correct += row.correct;
        total += row.total;
      }
    }
    const pct = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0;
    return { ...dom, correct, total, pct };
  });

  const handleDownloadBackup = () => {
    const json = exportBackupJson(history);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `claude-cert-progress-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportedBackup(text);
      onImportHistory(parsed);
      setImportStatus(`Imported ${parsed.length} attempt records cleanly.`);
    } catch {
      setImportStatus('Could not import file — expected valid JSON progress backup.');
    }
    e.target.value = '';
  };

  return (
    <div className="hub-layout">
      <div className="section-header">
        <div>
          <h1 className="section-title">{blueprint.shortTitle} Analytics &amp; Progress Backup</h1>
          <p className="section-desc">
            Cumulative domain mastery, past scaled score history, and portable JSON export and import.
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button type="button" className="btn" onClick={handleDownloadBackup}>
            <DownloadIcon width={16} height={16} />
            Export JSON
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => fileInputRef.current?.click()}
          >
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
          {certAttempts.length > 0 && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => setShowClearConfirm(true)}
            >
              Clear {blueprint.shortTitle} History
            </button>
          )}
          <button type="button" className="btn" onClick={onBackToHub}>
            Back to Hub
          </button>
        </div>
      </div>

      {importStatus && (
        <div className="card-subtle" role="status">
          {importStatus}
        </div>
      )}

      <section className="card" style={{ display: 'grid', gap: '16px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>Cumulative Domain Mastery ({blueprint.shortTitle})</h2>
        {cumulativeByDomain.every((d) => d.total === 0) ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            Complete any {blueprint.shortTitle} exam or domain drill to populate mastery telemetry.
          </p>
        ) : (
          <div className="analytics-grid">
            <div style={{ display: 'grid', gap: '8px' }}>
              {cumulativeByDomain.map((dom) => {
                const badgeClass =
                  dom.total === 0
                    ? ''
                    : dom.pct >= 80
                      ? 'badge-pass'
                      : dom.pct >= 72
                        ? 'badge-warn'
                        : 'badge-fail';
                return (
                  <div
                    key={dom.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-sm)',
                      backgroundColor: 'var(--bg-subtle)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9375rem' }}>
                        {dom.id}: {dom.name}
                      </div>
                      <div style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                        {dom.weightPct}% blueprint weight
                      </div>
                    </div>
                    <span className={`badge ${badgeClass}`} style={{ flexShrink: 0 }}>
                      {dom.total > 0 ? `${Math.round(dom.pct)}% (${dom.correct}/${dom.total})` : 'No data'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'grid', justifyItems: 'center' }}>
              <DomainRadarChart
                domains={cumulativeByDomain.map((d) => ({
                  id: d.id,
                  name: d.name,
                  correct: d.correct,
                  total: d.total,
                  pct: Math.round(d.pct),
                }))}
                size="large"
              />
            </div>
          </div>
        )}
      </section>

      <section className="card" style={{ display: 'grid', gap: '12px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>Completed Attempts ({certAttempts.length})</h2>
        {certAttempts.length === 0 ? (
          <p style={{ color: 'var(--ink-secondary)' }}>
            No saved attempts for {blueprint.shortTitle} yet.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Form / Drill</th>
                  <th>Mode</th>
                  <th>Raw</th>
                  <th>Scaled Score</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {certAttempts.map((item) => (
                  <tr key={item.id}>
                    <td>{new Date(item.completedAt).toLocaleDateString()}</td>
                    <td>{item.title}</td>
                    <td>{item.mode === 'study' ? 'Study' : 'Proctored'}</td>
                    <td style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {item.rawCorrect}/{item.totalItems} ({item.rawPct}%)
                    </td>
                    <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                      {item.scaledScore}
                    </td>
                    <td>
                      <span className={`badge ${item.passed ? 'badge-pass' : 'badge-fail'}`}>
                        {item.passed ? 'PASS' : 'BELOW 720'}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onViewReport(item)}
                      >
                        Review Report
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <dialog
        ref={confirmClearRef}
        aria-labelledby="clear-history-title"
        onCancel={(e) => {
          e.preventDefault();
          setShowClearConfirm(false);
        }}
      >
        <div className="dialog-body">
          <h2 id="clear-history-title" className="section-title">
            Clear {blueprint.shortTitle} History?
          </h2>
          <p className="section-desc">
            This permanently removes all {certAttempts.length} saved {blueprint.shortTitle} attempt scores from local browser storage. Export a JSON backup first if you want to keep a copy.
          </p>
          <div className="dialog-actions">
            <button type="button" className="btn" onClick={() => setShowClearConfirm(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                setShowClearConfirm(false);
                onClearCertHistory(certId);
              }}
            >
              Delete Track History
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
