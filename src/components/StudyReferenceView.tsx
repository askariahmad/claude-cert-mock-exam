import ingestionReport from '../data/ingestion-report.json' with { type: 'json' };
import { getBlueprint } from '../engine/blueprints.ts';
import type { CertId } from '../types/exam.ts';

interface StudyReferenceViewProps {
  certId: CertId;
  onBackToHub: () => void;
}

const UNIVERSAL_REFLEXES = [
  {
    principle: 'Diagnose failure mechanism before prescribing',
    guidance:
      'Trace whether information actually reaches the failing layer before changing system prompt wording.',
  },
  {
    principle: 'Match intervention determinism to business risk',
    guidance:
      'Use programmatic gates, tool schemas, and hooks for irreversible/financial rules rather than probabilistic prompt text.',
  },
  {
    principle: 'Fix bugs at their upstream origin',
    guidance:
      'Coordinator decomposition bugs require fixing coordinator task breakdowns, not narrowing downstream search subagents.',
  },
  {
    principle: 'Separate capability design from runtime reliability',
    guidance:
      'Tool contracts define interfaces and isError payloads; execution logic handles context pruning, retry flags, and escalation paths.',
  },
];

export function StudyReferenceView({ certId, onBackToHub }: StudyReferenceViewProps) {
  const blueprint = getBlueprint(certId);

  return (
    <div className="hub-layout">
      <div className="section-header">
        <div>
          <h1 className="section-title">{blueprint.title} Study &amp; Policy Reference</h1>
          <p className="section-desc">
            Official blueprint weights, Pearson VUE administration policies, and ingested corpus breakdown.
          </p>
        </div>
        <button type="button" className="btn" onClick={onBackToHub}>
          Back to Exam Hub
        </button>
      </div>

      <section className="card" style={{ display: 'grid', gap: '16px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>Scoring &amp; Exam-Day Rules</h2>
        <div className="spec-row">
          <div className="spec-cell">
            <span className="spec-value">100 to 1,000</span>
            <span className="spec-label">Scaled reporting range</span>
          </div>
          <div className="spec-cell">
            <span className="spec-value">720</span>
            <span className="spec-label">Standard-setting cut score</span>
          </div>
          <div className="spec-cell">
            <span className="spec-value">14 / 30 / 90 days</span>
            <span className="spec-label">Mandatory retake cooldowns</span>
          </div>
          <div className="spec-cell">
            <span className="spec-value">12 months</span>
            <span className="spec-label">Credential validity (free renewal)</span>
          </div>
        </div>
        <p style={{ fontSize: '0.9375rem', color: 'var(--ink-secondary)' }}>
          Pass/Fail is determined strictly by your total scaled score (720 or higher). Section percentages help target weak areas but never override the total scaled result. Multi-response questions receive zero partial credit. Up to 4 attempts are permitted per exam within a rolling 12-month window.
        </p>
      </section>

      <section className="card" style={{ display: 'grid', gap: '16px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>Content Blueprint Breakdown</h2>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Domain Name</th>
                <th>Exam Weight</th>
                <th>Target Items ({blueprint.totalItems})</th>
              </tr>
            </thead>
            <tbody>
              {blueprint.domains.map((dom) => (
                <tr key={dom.id}>
                  <td>{dom.code}</td>
                  <td>{dom.name}</td>
                  <td>{dom.weightPct}%</td>
                  <td>{dom.targetItemCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {blueprint.scenarios && (
        <section className="card" style={{ display: 'grid', gap: '16px' }}>
          <h2 style={{ fontSize: '1.125rem' }}>Six Official Architectural Scenarios (4 Selected per Exam)</h2>
          <div className="preset-grid">
            {blueprint.scenarios.map((scen) => (
              <div key={scen.id} className="card-subtle" style={{ display: 'grid', gap: '4px' }}>
                <strong>
                  {scen.id}: {scen.title}
                </strong>
                <span style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                  {scen.summary}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card" style={{ display: 'grid', gap: '16px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>Architectural Pattern Reflexes</h2>
        <div className="preset-grid">
          {UNIVERSAL_REFLEXES.map((r) => (
            <div key={r.principle} className="card-subtle" style={{ display: 'grid', gap: '4px' }}>
              <strong>{r.principle}</strong>
              <span style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                {r.guidance}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="card" style={{ display: 'grid', gap: '12px' }}>
        <h2 style={{ fontSize: '1.125rem' }}>
          Ingested Dataset Audit ({ingestionReport.totalUniqueRetained} unique of {ingestionReport.totalRawExtracted} raw items)
        </h2>
        <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
          {ingestionReport.duplicatesRemoved} duplicate stems consolidated, {ingestionReport.errataPatchesApplied} source PDF errata patches verified, {ingestionReport.quarantinedCount} quarantined items.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Source Set</th>
                <th>Track</th>
                <th>Extracted</th>
                <th>Retained Unique</th>
                <th>Multi-Response</th>
              </tr>
            </thead>
            <tbody>
              {ingestionReport.sourceBreakdown.map((src) => (
                <tr key={src.sourceSet}>
                  <td>{src.sourceSet}</td>
                  <td>{src.certId}</td>
                  <td>{src.extracted}</td>
                  <td>{src.retained}</td>
                  <td>{src.multiCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
