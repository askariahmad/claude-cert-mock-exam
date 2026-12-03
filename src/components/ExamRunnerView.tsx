import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getBlueprint } from '../engine/blueprints.ts';
import { isResponseCorrect, resolveExplanationLetters } from '../engine/scoring.ts';
import type { ActiveExamSession } from '../types/exam.ts';
import {
  CheckCircleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  FlagIcon,
  KeyboardIcon,
  PauseIcon,
  PlayIcon,
  XCircleIcon,
} from './Icons.tsx';
import { RichText } from './RichText.tsx';

interface ExamRunnerViewProps {
  session: ActiveExamSession;
  onUpdateSession: (next: ActiveExamSession) => void;
  onSubmitExam: (finalSession: ActiveExamSession) => void;
  onExitToHub: () => void;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function ExamRunnerView({
  session,
  onUpdateSession,
  onSubmitExam,
  onExitToHub,
}: ExamRunnerViewProps) {
  const blueprint = getBlueprint(session.config.certId);
  const submitDialogRef = useRef<HTMLDialogElement>(null);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [paletteFilter, setPaletteFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');

  const totalLimitSeconds = session.config.timeLimitMinutes * 60;
  const remainingSeconds = Math.max(0, totalLimitSeconds - session.elapsedSeconds);
  const currentQuestion = session.questions[session.currentIndex]!;
  const orderedIds =
    session.optionOrders[currentQuestion.id] ?? currentQuestion.options.map((o) => o.id);
  const optionLookup = useMemo(
    () => new Map(currentQuestion.options.map((o) => [o.id, o])),
    [currentQuestion],
  );
  const orderedOptions = orderedIds
    .map((id) => optionLookup.get(id))
    .filter((o): o is NonNullable<typeof o> => Boolean(o));

  const selectedIds = session.answers[currentQuestion.id] ?? [];
  const isFlagged = session.flaggedIds.includes(currentQuestion.id);
  const isStudyChecked = Boolean(
    session.config.mode === 'study' && session.checkedInStudy[currentQuestion.id],
  );
  const domainMeta = blueprint.domains.find((d) => d.id === currentQuestion.domainId);
  const scenarioMeta = blueprint.scenarios?.find((s) => s.id === currentQuestion.scenarioId);

  const unansweredCount = session.questions.filter(
    (q) => (session.answers[q.id]?.length ?? 0) === 0,
  ).length;
  const incompleteMultiCount = session.questions.filter((q) => {
    const count = session.answers[q.id]?.length ?? 0;
    return q.questionType === 'multi' && count > 0 && count < q.selectCount;
  }).length;
  const flaggedCount = session.flaggedIds.length;

  // Countdown tick (every second unless paused or modal open)
  useEffect(() => {
    if (session.isPaused || showSubmitModal) return;
    const id = window.setInterval(() => {
      const nextElapsed = session.elapsedSeconds + 1;
      if (nextElapsed >= totalLimitSeconds) {
        onSubmitExam({ ...session, elapsedSeconds: totalLimitSeconds });
      } else {
        onUpdateSession({ ...session, elapsedSeconds: nextElapsed });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [session, showSubmitModal, totalLimitSeconds, onSubmitExam, onUpdateSession]);

  // Sync submit review <dialog>
  useEffect(() => {
    const dlg = submitDialogRef.current;
    if (!dlg) return;
    if (showSubmitModal && !dlg.open) {
      dlg.showModal();
    } else if (!showSubmitModal && dlg.open) {
      dlg.close();
    }
  }, [showSubmitModal]);

  const toggleOption = useCallback(
    (optionId: string) => {
      if (isStudyChecked) return;
      let nextSelected: string[];
      if (currentQuestion.questionType === 'single') {
        nextSelected = [optionId];
      } else {
        const exists = selectedIds.includes(optionId);
        if (exists) {
          nextSelected = selectedIds.filter((id) => id !== optionId);
        } else if (selectedIds.length >= currentQuestion.selectCount) {
          nextSelected = [...selectedIds.slice(1), optionId];
        } else {
          nextSelected = [...selectedIds, optionId];
        }
      }
      onUpdateSession({
        ...session,
        answers: { ...session.answers, [currentQuestion.id]: nextSelected },
      });
    },
    [currentQuestion, isStudyChecked, onUpdateSession, selectedIds, session],
  );

  const toggleFlag = useCallback(() => {
    const nextFlagged = isFlagged
      ? session.flaggedIds.filter((id) => id !== currentQuestion.id)
      : [...session.flaggedIds, currentQuestion.id];
    onUpdateSession({ ...session, flaggedIds: nextFlagged });
  }, [currentQuestion.id, isFlagged, onUpdateSession, session]);

  const goToQuestion = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(session.questions.length - 1, index));
      onUpdateSession({ ...session, currentIndex: clamped });
    },
    [onUpdateSession, session],
  );

  const checkStudyAnswer = useCallback(() => {
    if (session.config.mode !== 'study' || selectedIds.length === 0) return;
    onUpdateSession({
      ...session,
      checkedInStudy: { ...session.checkedInStudy, [currentQuestion.id]: true },
    });
  }, [currentQuestion.id, onUpdateSession, selectedIds.length, session]);

  // Keyboard shortcuts
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (showSubmitModal || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToQuestion(session.currentIndex - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToQuestion(session.currentIndex + 1);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFlag();
      } else if (/^[1-5]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const opt = orderedOptions[idx];
        if (opt) {
          e.preventDefault();
          toggleOption(opt.id);
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [goToQuestion, orderedOptions, session.currentIndex, showSubmitModal, toggleFlag, toggleOption]);

  const jumpToFirstAttention = () => {
    const idx = session.questions.findIndex((q) => {
      const len = session.answers[q.id]?.length ?? 0;
      return len === 0 || (q.questionType === 'multi' && len < q.selectCount);
    });
    setShowSubmitModal(false);
    if (idx >= 0) goToQuestion(idx);
  };

  const studyIsCorrect = isStudyChecked && isResponseCorrect(currentQuestion, selectedIds);

  return (
    <div className="runner-shell">
      <div className="runner-hud">
        <div style={{ display: 'grid', gap: '4px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            <h1 style={{ fontSize: '1.125rem' }}>{session.config.title}</h1>
            <span className="badge badge-accent">
              {session.config.mode === 'study' ? 'Study Mode' : 'Proctored Mode'}
            </span>
          </div>
          <span style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
            Question {session.currentIndex + 1} of {session.questions.length} (Answered: {session.questions.length - unansweredCount})
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          <div
            className={`timer-readout ${remainingSeconds <= 600 ? 'is-low' : ''}`}
            aria-label={`Time remaining ${formatClock(remainingSeconds)}`}
          >
            <ClockIcon width={16} height={16} />
            <span>{formatClock(remainingSeconds)}</span>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onUpdateSession({ ...session, isPaused: !session.isPaused })}
          >
            {session.isPaused ? <PlayIcon width={14} height={14} /> : <PauseIcon width={14} height={14} />}
            {session.isPaused ? 'Resume' : 'Pause'}
          </button>

          <button
            type="button"
            className="btn btn-sm"
            popoverTarget="runner-shortcuts-popover"
          >
            <KeyboardIcon width={15} height={15} />
            Shortcuts
          </button>

          <button
            type="button"
            className="btn btn-sm"
            onClick={onExitToHub}
          >
            Save &amp; Exit
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowSubmitModal(true)}
          >
            Review &amp; Submit
          </button>
        </div>
      </div>

      <div id="runner-shortcuts-popover" popover="auto">
        <div style={{ display: 'grid', gap: '8px', fontSize: '0.875rem' }}>
          <strong style={{ fontSize: '0.9375rem' }}>Exam Keyboard Shortcuts</strong>
          <span>Keys 1 to 5: Select or toggle option A to E</span>
          <span>Key F: Flag or unflag current item</span>
          <span>Left / Right Arrows: Previous or Next item</span>
        </div>
      </div>

      {session.isPaused ? (
        <section className="card" style={{ display: 'grid', gap: '16px', justifyItems: 'start' }}>
          <h2 className="section-title">Exam Timer Paused</h2>
          <p className="section-desc">
            Question content is hidden while paused to protect timed simulation integrity. Resume whenever you are ready to continue.
          </p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onUpdateSession({ ...session, isPaused: false })}
          >
            <PlayIcon width={16} height={16} />
            Resume Attempt
          </button>
        </section>
      ) : (
        <div className="runner-columns">
          <article className="card question-card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <div className="chip-row">
                <span className="badge badge-accent">
                  {domainMeta ? `${domainMeta.code} ${domainMeta.name}` : currentQuestion.domainId}
                </span>
                {scenarioMeta && (
                  <span className="badge">
                    {scenarioMeta.id}: {scenarioMeta.title}
                  </span>
                )}
                <span className={`badge ${currentQuestion.questionType === 'multi' ? 'badge-warn' : ''}`}>
                  {currentQuestion.questionType === 'multi'
                    ? `Select ${currentQuestion.selectCount} options (all-or-nothing)`
                    : 'Single choice'}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-sm"
                aria-pressed={isFlagged}
                style={
                  isFlagged
                    ? { backgroundColor: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--warn)' }
                    : undefined
                }
                onClick={toggleFlag}
              >
                <FlagIcon width={14} height={14} />
                {isFlagged ? 'Flagged' : 'Flag Item'}
              </button>
            </div>

            {currentQuestion.situation && (
              <div className="situation-box">
                <strong style={{ display: 'block', marginBottom: '4px', color: 'var(--ink-primary)' }}>
                  Scenario Context
                </strong>
                <RichText text={currentQuestion.situation} />
              </div>
            )}

            <div className="question-stem">
              <RichText text={currentQuestion.prompt} />
            </div>

            <div
              className="options-list"
              role={currentQuestion.questionType === 'multi' ? 'group' : 'radiogroup'}
              aria-label={`Answer choices for question ${session.currentIndex + 1}`}
            >
              {orderedOptions.map((opt, idx) => {
                const isSelected = selectedIds.includes(opt.id);
                const isCorrectOpt = currentQuestion.correctOptionIds.includes(opt.id);
                let stateClass = '';
                if (isStudyChecked) {
                  if (isCorrectOpt) stateClass = 'is-correct';
                  else if (isSelected && !isCorrectOpt) stateClass = 'is-incorrect';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    role={currentQuestion.questionType === 'multi' ? 'checkbox' : 'radio'}
                    aria-checked={isSelected}
                    className={`option-item ${stateClass}`}
                    onClick={() => toggleOption(opt.id)}
                  >
                    <span className="option-letter">{OPTION_LETTERS[idx] ?? idx + 1}</span>
                    <span style={{ lineHeight: 1.5 }}>
                      <RichText text={opt.text} />
                    </span>
                    {isStudyChecked && (
                      <span aria-hidden="true" style={{ color: isCorrectOpt ? 'var(--pass)' : isSelected ? 'var(--fail)' : 'transparent' }}>
                        {isCorrectOpt ? <CheckCircleIcon /> : isSelected ? <XCircleIcon /> : null}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {session.config.mode === 'study' && !isStudyChecked && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={selectedIds.length < currentQuestion.selectCount}
                  onClick={checkStudyAnswer}
                >
                  Check Answer
                </button>
                <span style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                  {selectedIds.length} of {currentQuestion.selectCount} selected
                </span>
              </div>
            )}

            {isStudyChecked && (
              <div className="rationale-panel" aria-live="polite">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className={`badge ${studyIsCorrect ? 'badge-pass' : 'badge-fail'}`}>
                    {studyIsCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                  <strong>Explanation &amp; Distractor Analysis</strong>
                </div>
                <p>
                  <RichText text={resolveExplanationLetters(currentQuestion.overallExplanation, orderedIds)} />
                </p>
                {orderedOptions.some((o) => o.explanation) && (
                  <div style={{ display: 'grid', gap: '6px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                    {orderedOptions.map((o, idx) =>
                      o.explanation ? (
                        <div key={o.id} style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
                          <strong>{OPTION_LETTERS[idx]}: </strong>
                          <RichText text={resolveExplanationLetters(o.explanation, orderedIds)} />
                        </div>
                      ) : null,
                    )}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
              <button
                type="button"
                className="btn"
                disabled={session.currentIndex === 0}
                onClick={() => goToQuestion(session.currentIndex - 1)}
              >
                <ChevronLeftIcon width={16} height={16} />
                Previous
              </button>

              {session.currentIndex < session.questions.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => goToQuestion(session.currentIndex + 1)}
                >
                  Next Question
                  <ChevronRightIcon width={16} height={16} />
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setShowSubmitModal(true)}
                >
                  Finish &amp; Review All
                </button>
              )}
            </div>
          </article>

          <aside className="palette-card" aria-label="Question navigator">
            <div style={{ display: 'grid', gap: '8px' }}>
              <strong style={{ fontSize: '0.9375rem' }}>Item Navigator</strong>
              <div className="chip-row">
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={paletteFilter === 'all'}
                  onClick={() => setPaletteFilter('all')}
                >
                  All ({session.questions.length})
                </button>
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={paletteFilter === 'unanswered'}
                  onClick={() => setPaletteFilter('unanswered')}
                >
                  Open ({unansweredCount})
                </button>
                <button
                  type="button"
                  className="filter-chip"
                  aria-pressed={paletteFilter === 'flagged'}
                  onClick={() => setPaletteFilter('flagged')}
                >
                  Flagged ({flaggedCount})
                </button>
              </div>
            </div>

            <div className="palette-grid">
              {session.questions.map((q, idx) => {
                const answered = (session.answers[q.id]?.length ?? 0) > 0;
                const flagged = session.flaggedIds.includes(q.id);
                if (paletteFilter === 'unanswered' && answered) return null;
                if (paletteFilter === 'flagged' && !flagged) return null;

                return (
                  <button
                    key={q.id}
                    type="button"
                    className={`palette-tile ${answered ? 'is-answered' : ''} ${flagged ? 'is-flagged' : ''} ${idx === session.currentIndex ? 'is-current' : ''}`}
                    aria-label={`Jump to question ${idx + 1}${answered ? ', answered' : ', unanswered'}${flagged ? ', flagged' : ''}`}
                    onClick={() => goToQuestion(idx)}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      <dialog
        ref={submitDialogRef}
        aria-labelledby="submit-review-title"
        onCancel={(e) => {
          e.preventDefault();
          setShowSubmitModal(false);
        }}
      >
        <div className="dialog-body">
          <h2 id="submit-review-title" className="section-title">
            Submit Exam for Scaled Scoring
          </h2>
          <div className="card-subtle" style={{ display: 'grid', gap: '8px' }}>
            <div>
              <strong>Answered:</strong> {session.questions.length - unansweredCount} of {session.questions.length}
            </div>
            {unansweredCount > 0 && (
              <div style={{ color: 'var(--warn)' }}>
                <strong>Unanswered items:</strong> {unansweredCount} (no penalty for guessing — consider selecting your best choice)
              </div>
            )}
            {incompleteMultiCount > 0 && (
              <div style={{ color: 'var(--fail)' }}>
                <strong>Incomplete Select-TWO items:</strong> {incompleteMultiCount} (partial credit is disabled)
              </div>
            )}
            {flaggedCount > 0 && (
              <div>
                <strong>Flagged for review:</strong> {flaggedCount}
              </div>
            )}
          </div>

          <div className="dialog-actions">
            {(unansweredCount > 0 || incompleteMultiCount > 0) && (
              <button type="button" className="btn" onClick={jumpToFirstAttention}>
                Jump to Open Item
              </button>
            )}
            <button type="button" className="btn" onClick={() => setShowSubmitModal(false)}>
              Keep Reviewing
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setShowSubmitModal(false);
                onSubmitExam(session);
              }}
            >
              Submit Exam
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
