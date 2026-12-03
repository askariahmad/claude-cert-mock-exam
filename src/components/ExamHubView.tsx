import { getBlueprint } from '../engine/blueprints.ts';
import type {
  ActiveExamSession,
  AttemptResult,
  CertId,
  PresetFormDefinition,
  QuestionItem,
} from '../types/exam.ts';
import type { BriefingRequest } from './ExamBriefingDialog.tsx';
import { DomainRadarChart } from './DomainRadarChart.tsx';
import { CheckCircleIcon, ClockIcon, PlayIcon } from './Icons.tsx';

interface ExamHubViewProps {
  certId: CertId;
  questions: readonly QuestionItem[];
  presets: readonly PresetFormDefinition[];
  history: readonly AttemptResult[];
  activeSession: ActiveExamSession | null;
  missedCount: number;
  onResumeActive: () => void;
  onDiscardActive: () => void;
  onOpenBriefing: (req: BriefingRequest) => void;
  onOpenHistory: () => void;
  onOpenStudyGuide: () => void;
}

export function ExamHubView({
  certId,
  questions,
  presets,
  history,
  activeSession,
  missedCount,
  onResumeActive,
  onDiscardActive,
  onOpenBriefing,
  onOpenHistory,
  onOpenStudyGuide,
}: ExamHubViewProps) {
  const blueprint = getBlueprint(certId);
  const certHistory = history.filter((h) => h.certId === certId);
  const latestFull = certHistory.find((h) => h.isFullOfficialExam) ?? certHistory[0];
  const multiCount = questions.filter((q) => q.questionType === 'multi').length;
  const certPresets = presets.filter((p) => p.certId === certId);

  return (
    <div className="hub-layout">
      {activeSession && (
        <section
          aria-label="In-progress session"
          className="card"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
          }}
        >
          <div style={{ display: 'grid', gap: '4px' }}>
            <h2 style={{ fontSize: '1.125rem' }}>
              Paused Session: {activeSession.config.title}
            </h2>
            <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
              {Object.keys(activeSession.answers).length} of {activeSession.questions.length} items answered ({activeSession.config.certId} {activeSession.config.mode} mode)
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={onDiscardActive}>
              Discard Saved Attempt
            </button>
            <button type="button" className="btn btn-primary" onClick={onResumeActive}>
              <PlayIcon width={16} height={16} />
              Resume Exam
            </button>
          </div>
        </section>
      )}

      <section className="hub-hero">
        <div className="card" style={{ display: 'grid', gap: '16px' }}>
          <div style={{ display: 'grid', gap: '8px' }}>
            <h1 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.15rem)' }}>
              {blueprint.title}
            </h1>
            <p className="section-desc">
              {blueprint.version} exam simulator across {blueprint.domains.length} weighted domains.
            </p>
          </div>

          <div className="spec-row">
            <div className="spec-cell">
              <span className="spec-value">{blueprint.totalItems}</span>
              <span className="spec-label">Items per official exam</span>
            </div>
            <div className="spec-cell">
              <span className="spec-value">{blueprint.timeLimitMinutes} min</span>
              <span className="spec-label">Pearson VUE time limit</span>
            </div>
            <div className="spec-cell">
              <span className="spec-value">{blueprint.passingScaledScore} / 1000</span>
              <span className="spec-label">Passing cut score</span>
            </div>
            <div className="spec-cell">
              <span className="spec-value">{questions.length}</span>
              <span className="spec-label">Unique items in bank</span>
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: '1rem', marginBottom: '8px' }}>
              Official Domain Blueprint Weights
            </h2>
            <div className="chip-row">
              {blueprint.domains.map((d) => (
                <span key={d.id} className="badge">
                  {d.code} {d.name} ({d.weightPct}%)
                </span>
              ))}
            </div>
          </div>
        </div>

        <aside className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
          <div style={{ display: 'grid', gap: '12px' }}>
            <h2 style={{ fontSize: '1.125rem' }}>Readiness Snapshot</h2>
            {latestFull ? (
              <div style={{ display: 'grid', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
                  <span className="scaled-score-number" style={{ fontSize: '2.25rem' }}>
                    {latestFull.scaledScore}
                  </span>
                  <span className={`badge ${latestFull.passed ? 'badge-pass' : 'badge-fail'}`}>
                    {latestFull.passed ? 'PASS' : 'BELOW 720'}
                  </span>
                </div>
                <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                  Latest: {latestFull.title} ({latestFull.rawCorrect}/{latestFull.totalItems} correct)
                </p>
                {(() => {
                  const domStats = blueprint.domains.map((dom) => {
                    let correct = 0;
                    let total = 0;
                    for (const attempt of certHistory) {
                      const row = attempt.domainBreakdown.find((d) => d.domainId === dom.id);
                      if (row) {
                        correct += row.correct;
                        total += row.total;
                      }
                    }
                    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
                    return { id: dom.id, name: dom.name, correct, total, pct };
                  });
                  const attempted = domStats.filter((d) => d.total > 0);
                  const weakest = attempted.length
                    ? attempted.reduce((min, cur) => (cur.pct < min.pct ? cur : min))
                    : null;

                  return (
                    <>
                      <DomainRadarChart
                        domains={domStats}
                        size="compact"
                        onClick={onOpenHistory}
                      />
                      {weakest && (
                        <p style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
                          Focus area: <strong>{weakest.id} {weakest.name}</strong> ({weakest.pct}% across {weakest.total} items)
                        </p>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
                No completed {blueprint.shortTitle} attempts yet. Start an official blueprint mock or a domain drill to establish your baseline score on the 100 to 1,000 scale.
              </p>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" className="btn btn-sm" onClick={onOpenHistory}>
              Analytics ({certHistory.length})
            </button>
            <button type="button" className="btn btn-sm" onClick={onOpenStudyGuide}>
              Study &amp; Exam Rules
            </button>
          </div>
        </aside>
      </section>

      <section aria-labelledby="custom-launchers-heading">
        <div className="section-header">
          <div>
            <h2 id="custom-launchers-heading" className="section-title">
              Dynamic Blueprint &amp; Targeted Drills
            </h2>
            <p className="section-desc">
              Composed cleanly from all deduplicated {blueprint.shortTitle} question pools with shuffled answer positions.
            </p>
          </div>
        </div>

        <div className="action-grid">
          <article className="mode-card">
            <div style={{ display: 'grid', gap: '8px' }}>
              <h3 style={{ fontSize: '1.125rem' }}>
                Blueprint-Weighted Mock ({blueprint.totalItems} Qs)
              </h3>
              <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
                {blueprint.scenarios
                  ? 'Samples 60 architecture items weighted across D1 to D5 and 4 selected exam scenarios.'
                  : 'Samples 53 developer items weighted across all 8 domains including Select-TWO prompts.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                onOpenBriefing({
                  certId,
                  kind: 'blueprint-mock',
                  defaultTitle: `${blueprint.shortTitle} Blueprint Mock Exam`,
                  defaultCount: blueprint.totalItems,
                  maxAvailable: questions.length,
                })
              }
            >
              Configure Blueprint Mock
            </button>
          </article>

          <article className="mode-card">
            <div style={{ display: 'grid', gap: '8px' }}>
              <h3 style={{ fontSize: '1.125rem' }}>
                Domain-Targeted Drill
              </h3>
              <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
                Select specific blueprint domains ({blueprint.domains[0]?.code} to {blueprint.domains[blueprint.domains.length - 1]?.code}) and drill at your own pace in Study or Proctored mode.
              </p>
            </div>
            <button
              type="button"
              className="btn"
              onClick={() =>
                onOpenBriefing({
                  certId,
                  kind: 'domain-drill',
                  defaultTitle: `${blueprint.shortTitle} Domain Drill`,
                  defaultCount: 20,
                  maxAvailable: questions.length,
                })
              }
            >
              Select Domains
            </button>
          </article>

          <article className="mode-card">
            <div style={{ display: 'grid', gap: '8px' }}>
              <h3 style={{ fontSize: '1.125rem' }}>
                {multiCount > 0 && missedCount === 0
                  ? `Select-TWO Drill (${multiCount} Qs)`
                  : `Missed Questions Review (${missedCount} Qs)`}
              </h3>
              <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
                {missedCount > 0
                  ? 'Re-attempt every item you answered incorrectly across your stored sessions until mastery.'
                  : multiCount > 0
                    ? 'Practice Select-TWO multi-response items governed by strict all-or-nothing scoring.'
                    : 'Complete any test with missed items to unlock automated wrong-answer remediation.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {missedCount > 0 && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() =>
                    onOpenBriefing({
                      certId,
                      kind: 'missed-review',
                      defaultTitle: `${blueprint.shortTitle} Missed Items Remediation`,
                      defaultCount: missedCount,
                      maxAvailable: missedCount,
                    })
                  }
                >
                  Practice Missed ({missedCount})
                </button>
              )}
              {multiCount > 0 && (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    onOpenBriefing({
                      certId,
                      kind: 'multi-response-drill',
                      defaultTitle: `${blueprint.shortTitle} Select-TWO Multi-Response Drill`,
                      defaultCount: Math.min(20, multiCount),
                      maxAvailable: multiCount,
                    })
                  }
                >
                  Practice Select-TWO ({multiCount})
                </button>
              )}
              {missedCount === 0 && multiCount === 0 && (
                <button type="button" className="btn" disabled>
                  No Missed Items Yet
                </button>
              )}
            </div>
          </article>
        </div>
      </section>

      <section aria-labelledby="preset-forms-heading">
        <div className="section-header">
          <div>
            <h2 id="preset-forms-heading" className="section-title">
              Published {blueprint.shortTitle} Practice Exam Forms ({certPresets.length})
            </h2>
            <p className="section-desc">
              Exact extracted forms preserved alongside dynamic blueprint mixes.
            </p>
          </div>
        </div>

        <div className="preset-grid">
          {certPresets.map((preset) => (
            <article key={preset.id} className="mode-card">
              <div style={{ display: 'grid', gap: '8px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <span className="badge">{preset.questionIds.length} items</span>
                  <span className="badge">
                    <ClockIcon width={14} height={14} />
                    {preset.timeLimitMinutes} min
                  </span>
                  {preset.isFullLength && (
                    <span className="badge badge-pass">
                      <CheckCircleIcon width={14} height={14} />
                      Full Form
                    </span>
                  )}
                </div>
                <h3 style={{ fontSize: '1.0625rem' }}>{preset.title}</h3>
                <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                  {preset.description}
                </p>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  onOpenBriefing({
                    certId,
                    kind: 'preset',
                    preset,
                    defaultTitle: preset.title,
                    defaultCount: preset.questionIds.length,
                    maxAvailable: preset.questionIds.length,
                  })
                }
              >
                Open Briefing
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
