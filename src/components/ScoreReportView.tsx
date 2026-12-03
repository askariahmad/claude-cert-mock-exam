import { useMemo, useState } from 'react';
import { getBlueprint } from '../engine/blueprints.ts';
import { resolveExplanationLetters } from '../engine/scoring.ts';
import type { AttemptResult, QuestionItem } from '../types/exam.ts';
import type { BriefingRequest } from './ExamBriefingDialog.tsx';
import { CheckCircleIcon, XCircleIcon } from './Icons.tsx';
import { RichText } from './RichText.tsx';

interface ScoreReportViewProps {
  result: AttemptResult;
  questions: readonly QuestionItem[];
  onOpenBriefing: (req: BriefingRequest) => void;
  onBackToHub: () => void;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function ScoreReportView({
  result,
  questions,
  onOpenBriefing,
  onBackToHub,
}: ScoreReportViewProps) {
  const blueprint = getBlueprint(result.certId);
  const questionById = useMemo(
    () => new Map(questions.map((q) => [q.id, q])),
    [questions],
  );
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'flagged'>('incorrect');

  const incorrectCount = result.responses.filter((r) => !r.isCorrect).length;
  const flaggedCount = result.flaggedIds.length;
  const meterScale = Math.max(0.05, Math.min(1, (result.scaledScore - 100) / 900));

  const filteredResponses = result.responses.filter((resp) => {
    if (reviewFilter === 'incorrect') return !resp.isCorrect;
    if (reviewFilter === 'flagged') return result.flaggedIds.includes(resp.questionId);
    return true;
  });

  return (
    <div className="hub-layout">
      <div className="section-header">
        <div>
          <h1 className="section-title">Official Scaled Score Report</h1>
          <p className="section-desc">
            {result.title} ({blueprint.shortTitle}, completed {new Date(result.completedAt).toLocaleString()})
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {incorrectCount > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                onOpenBriefing({
                  certId: result.certId,
                  kind: 'missed-review',
                  defaultTitle: `${blueprint.shortTitle} Missed Items Remediation`,
                  defaultCount: incorrectCount,
                  maxAvailable: incorrectCount,
                })
              }
            >
              Drill Missed Items ({incorrectCount})
            </button>
          )}
          <button type="button" className="btn" onClick={onBackToHub}>
            Back to Exam Hub
          </button>
        </div>
      </div>

      <section className="card score-hero">
        <div className="scaled-score-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 600, color: 'var(--ink-secondary)' }}>Scaled Score</span>
            <span className={`badge ${result.passed ? 'badge-pass' : 'badge-fail'}`}>
              {result.passed ? 'PASS' : 'FAIL'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span className="scaled-score-number">{result.scaledScore}</span>
            <span style={{ color: 'var(--ink-secondary)', fontWeight: 600 }}>/ 1,000</span>
          </div>
          <div className="meter-track" aria-label={`Scaled score ${result.scaledScore} out of 1000`}>
            <div
              className={`meter-fill ${result.passed ? 'is-pass' : 'is-fail'}`}
              style={{ transform: `scaleX(${meterScale})` }}
            />
          </div>
          <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
            Passing cut score: 720. Pass/Fail is determined strictly by your total scaled score, not individual domain percentages.
          </p>
        </div>

        <div style={{ display: 'grid', gap: '16px' }}>
          <div className="spec-row" style={{ borderTop: 'none', paddingTop: 0 }}>
            <div className="spec-cell">
              <span className="spec-value">
                {result.rawCorrect} / {result.totalItems}
              </span>
              <span className="spec-label">Raw correct ({result.rawPct}%)</span>
            </div>
            <div className="spec-cell">
              <span className="spec-value">{result.weightedPct}%</span>
              <span className="spec-label">Blueprint-weighted accuracy</span>
            </div>
            <div className="spec-cell">
              <span className="spec-value">
                {result.singleTotal > 0 ? `${result.singleCorrect}/${result.singleTotal}` : 'None'}
              </span>
              <span className="spec-label">Single-choice accuracy</span>
            </div>
            {result.multiTotal > 0 && (
              <div className="spec-cell">
                <span className="spec-value">
                  {result.multiCorrect}/{result.multiTotal}
                </span>
                <span className="spec-label">Select-TWO (all-or-nothing)</span>
              </div>
            )}
            <div className="spec-cell">
              <span className="spec-value">{formatDuration(result.elapsedSeconds)}</span>
              <span className="spec-label">Elapsed time ({result.timeLimitMinutes}m limit)</span>
            </div>
          </div>

          <div style={{ display: 'grid', gap: '8px' }}>
            <h2 style={{ fontSize: '1.0625rem' }}>Domain Diagnostic Performance</h2>
            {result.domainBreakdown
              .filter((d) => d.total > 0)
              .map((dom) => (
                <div key={dom.domainId} className="domain-row">
                  <div className="domain-row-head">
                    <span style={{ fontWeight: 500, minWidth: 0 }}>
                      {dom.code} {dom.name} ({dom.weightPct}% weight)
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>
                        {dom.correct}/{dom.total} ({dom.accuracyPct}%)
                      </span>
                      <span
                        className={`badge ${dom.band === 'strong' ? 'badge-pass' : dom.band === 'on-track' ? 'badge-warn' : 'badge-fail'}`}
                      >
                        {dom.band === 'strong' ? 'Strong' : dom.band === 'on-track' ? 'Near Cut' : 'Review'}
                      </span>
                    </div>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill ${dom.band === 'strong' ? 'is-pass' : dom.band === 'on-track' ? 'is-warn' : 'is-fail'}`}
                      style={{ transform: `scaleX(${Math.max(0.02, dom.accuracyPct / 100)})` }}
                    />
                  </div>
                </div>
              ))}
          </div>

          {result.scenarioBreakdown && result.scenarioBreakdown.length > 0 && (
            <div style={{ display: 'grid', gap: '8px' }}>
              <h2 style={{ fontSize: '1.0625rem' }}>Scenario Context Performance</h2>
              <div className="chip-row">
                {result.scenarioBreakdown.map((sc) => (
                  <span key={sc.scenarioId} className="badge">
                    {sc.scenarioId} {sc.title}: {sc.correct}/{sc.total} ({sc.accuracyPct}%)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section style={{ display: 'grid', gap: '16px' }}>
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div>
            <h2 className="section-title">Item-by-Item Rationale Review</h2>
            <p className="section-desc">
              Option letters reflect the exact randomized choice sequence shown during your attempt.
            </p>
          </div>
          <div className="chip-row">
            <button
              type="button"
              className="filter-chip"
              aria-pressed={reviewFilter === 'incorrect'}
              onClick={() => setReviewFilter('incorrect')}
            >
              Incorrect &amp; Open ({incorrectCount})
            </button>
            <button
              type="button"
              className="filter-chip"
              aria-pressed={reviewFilter === 'flagged'}
              onClick={() => setReviewFilter('flagged')}
            >
              Flagged ({flaggedCount})
            </button>
            <button
              type="button"
              className="filter-chip"
              aria-pressed={reviewFilter === 'all'}
              onClick={() => setReviewFilter('all')}
            >
              All Items ({result.totalItems})
            </button>
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <div className="card">
            <p style={{ color: 'var(--ink-secondary)' }}>
              No items match this filter cleanly, switch tabs above to inspect other items.
            </p>
          </div>
        ) : (
          filteredResponses.map((resp) => {
            const q = questionById.get(resp.questionId);
            if (!q) return null;
            const globalIdx = result.responses.indexOf(resp) + 1;
            const optMap = new Map(q.options.map((o) => [o.id, o]));
            const ordered = resp.optionOrder
              .map((id) => optMap.get(id))
              .filter((o): o is NonNullable<typeof o> => Boolean(o));

            return (
              <article key={q.id} className="review-item">
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div className="chip-row">
                    <span className="badge">Question {globalIdx}</span>
                    <span className="badge badge-accent">{q.domainId}</span>
                    {q.scenarioId && <span className="badge">{q.scenarioId}</span>}
                    <span className={`badge ${resp.isCorrect ? 'badge-pass' : 'badge-fail'}`}>
                      {resp.isCorrect ? 'Correct' : resp.isUnanswered ? 'Unanswered' : resp.isIncompleteMulti ? 'Incomplete Select-TWO' : 'Incorrect'}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.8125rem', color: 'var(--ink-muted)' }}>
                    Source: {q.sourceSet} ({q.sourceRef})
                  </span>
                </div>

                {q.situation && (
                  <div className="situation-box">
                    <RichText text={q.situation} />
                  </div>
                )}

                <div className="question-stem">
                  <RichText text={q.prompt} />
                </div>

                <div className="options-list">
                  {ordered.map((opt, idx) => {
                    const wasPicked = resp.selectedOptionIds.includes(opt.id);
                    const isKey = q.correctOptionIds.includes(opt.id);
                    return (
                      <div
                        key={opt.id}
                        className={`option-item ${isKey ? 'is-correct' : wasPicked ? 'is-incorrect' : ''}`}
                        style={{ cursor: 'default' }}
                      >
                        <span className="option-letter">{LETTERS[idx] ?? idx + 1}</span>
                        <div style={{ display: 'grid', gap: '4px' }}>
                          <span>
                            <RichText text={opt.text} />
                          </span>
                          {opt.explanation && (
                            <span style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                              <RichText text={resolveExplanationLetters(opt.explanation, resp.optionOrder)} />
                            </span>
                          )}
                        </div>
                        <span aria-hidden="true" style={{ color: isKey ? 'var(--pass)' : wasPicked ? 'var(--fail)' : 'transparent' }}>
                          {isKey ? <CheckCircleIcon /> : wasPicked ? <XCircleIcon /> : null}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="rationale-panel">
                  <strong>Architectural Explanation</strong>
                  <p>
                    <RichText text={resolveExplanationLetters(q.overallExplanation, resp.optionOrder)} />
                  </p>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
