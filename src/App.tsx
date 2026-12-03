import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExamBriefingDialog, type BriefingRequest } from './components/ExamBriefingDialog.tsx';
import { ExamHubView } from './components/ExamHubView.tsx';
import { ExamRunnerView } from './components/ExamRunnerView.tsx';
import { HistoryAnalyticsView } from './components/HistoryAnalyticsView.tsx';
import { BookIcon, ChartBarIcon, CompassIcon, MoonIcon, SunIcon } from './components/Icons.tsx';
import { ScoreReportView } from './components/ScoreReportView.tsx';
import { StudyReferenceView } from './components/StudyReferenceView.tsx';
import questionsGlossaryJson from './data/questions-glossary.json' with { type: 'json' };
import presetsJson from './data/presets.json' with { type: 'json' };
import { composeExamSession } from './engine/composer.ts';
import { scoreExamSession } from './engine/scoring.ts';
import {
  applyThemePreference,
  getMissedQuestionIds,
  initializeBackendStorage,
  loadThemePreference,
  saveCompletedExam,
  saveActiveSession,
  saveHistory,
  type ThemePreference,
} from './engine/storage.ts';
import type {
  ActiveExamSession,
  AttemptResult,
  CertId,
  ExamConfig,
  PresetFormDefinition,
  QuestionItem,
} from './types/exam.ts';

type AppView = 'hub' | 'runner' | 'report' | 'history' | 'reference';

const ALL_QUESTIONS = questionsGlossaryJson as QuestionItem[];
const CCAR_QUESTIONS = ALL_QUESTIONS.filter((q) => q.certId === 'CCAR-F');
const CCDV_QUESTIONS = ALL_QUESTIONS.filter((q) => q.certId === 'CCDV-F');
const PRESETS = presetsJson as PresetFormDefinition[];

export function App() {
  const [certId, setCertId] = useState<CertId>('CCAR-F');
  const [view, setView] = useState<AppView>('hub');
  const [theme, setTheme] = useState<ThemePreference>(() => loadThemePreference());
  const [history, setHistory] = useState<AttemptResult[]>([]);
  const [activeSession, setActiveSession] = useState<ActiveExamSession | null>(null);
  const [activeReport, setActiveReport] = useState<AttemptResult | null>(null);
  const [briefingRequest, setBriefingRequest] = useState<BriefingRequest | null>(null);
  const [storageReady, setStorageReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    initializeBackendStorage()
      .then((data) => {
        if (cancelled) return;
        setHistory(data.history);
        setActiveSession(data.activeSession);
        setStorageReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setStorageError(
          error instanceof Error ? error.message : 'Could not open the local database.',
        );
        setStorageReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const persist = useCallback((operation: Promise<void>) => {
    void operation
      .then(() => setStorageError(null))
      .catch((error: unknown) => {
        setStorageError(
          error instanceof Error ? error.message : 'Could not save to the local database.',
        );
      });
  }, []);

  const certQuestions = useMemo(
    () => (certId === 'CCAR-F' ? CCAR_QUESTIONS : CCDV_QUESTIONS),
    [certId],
  );

  const missedIds = useMemo(() => getMissedQuestionIds(history, certId), [history, certId]);

  const cycleTheme = () => {
    const order: ThemePreference[] = ['light', 'dark', 'system'];
    const next = order[(order.indexOf(theme) + 1) % order.length]!;
    setTheme(next);
    applyThemePreference(next);
  };

  const handleStartExam = useCallback(
    (config: ExamConfig) => {
      const pool = config.certId === 'CCAR-F' ? CCAR_QUESTIONS : CCDV_QUESTIONS;
      const missedForConfig = getMissedQuestionIds(history, config.certId);
      const session = composeExamSession(pool, PRESETS, config, missedForConfig);
      setCertId(config.certId);
      setActiveSession(session);
      persist(saveActiveSession(session));
      setBriefingRequest(null);
      setView('runner');
    },
    [history, persist],
  );

  const handleUpdateSession = useCallback(
    (next: ActiveExamSession) => {
      setActiveSession(next);
      persist(saveActiveSession(next));
    },
    [persist],
  );

  const handleSubmitExam = useCallback(
    (finalSession: ActiveExamSession) => {
      const scored = scoreExamSession(finalSession);
      const nextHistory = [scored, ...history.filter((item) => item.id !== scored.id)];
      setHistory(nextHistory);
      setActiveSession(null);
      persist(saveCompletedExam(nextHistory));
      setActiveReport(scored);
      setCertId(scored.certId);
      setView('report');
    },
    [history, persist],
  );

  const handleImportHistory = useCallback(
    (imported: AttemptResult[]) => {
      const mergedMap = new Map<string, AttemptResult>();
      for (const item of [...imported, ...history]) {
        mergedMap.set(item.id, item);
      }
      const next = [...mergedMap.values()].sort(
        (a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime(),
      );
      setHistory(next);
      persist(saveHistory(next));
    },
    [history, persist],
  );

  const handleClearCertHistory = useCallback(
    (id: CertId) => {
      const next = history.filter((item) => item.certId !== id);
      setHistory(next);
      persist(saveHistory(next));
    },
    [history, persist],
  );

  const reportQuestions = activeReport
    ? activeReport.certId === 'CCAR-F'
      ? CCAR_QUESTIONS
      : CCDV_QUESTIONS
    : certQuestions;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark" aria-hidden="true">
              <CompassIcon />
            </div>
            <div>
              <div className="brand-title">Claude Certification Workbench</div>
              <div className="brand-subtitle">
                Scaled scoring simulator (100 to 1,000, cut score 720)
              </div>
            </div>
          </div>

          <nav className="topbar-nav" aria-label="Primary navigation">
            {view !== 'runner' && (
              <>
                <div className="track-switch" role="group" aria-label="Certification track">
                  <button
                    type="button"
                    className="track-btn"
                    aria-pressed={certId === 'CCAR-F'}
                    onClick={() => {
                      setCertId('CCAR-F');
                      if (view === 'report') setView('hub');
                    }}
                  >
                    Architect (CCAR-F)
                  </button>
                  <button
                    type="button"
                    className="track-btn"
                    aria-pressed={certId === 'CCDV-F'}
                    onClick={() => {
                      setCertId('CCDV-F');
                      if (view === 'report') setView('hub');
                    }}
                  >
                    Developer (CCDV-F)
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={view === 'hub'}
                  onClick={() => setView('hub')}
                >
                  Exam Hub
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={view === 'history'}
                  onClick={() => setView('history')}
                >
                  <ChartBarIcon width={15} height={15} />
                  Analytics
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-pressed={view === 'reference'}
                  onClick={() => setView('reference')}
                >
                  <BookIcon width={15} height={15} />
                  Reference
                </button>
              </>
            )}

            <button
              type="button"
              className="btn btn-sm"
              aria-label={`Color theme: ${theme}. Click to cycle`}
              onClick={cycleTheme}
            >
              {theme === 'dark' ? <MoonIcon width={15} height={15} /> : <SunIcon width={15} height={15} />}
              {theme === 'system' ? 'Auto' : theme === 'dark' ? 'Dark' : 'Light'}
            </button>
          </nav>
        </div>
      </header>

      <main className="main-container">
        {!storageReady ? (
          <p role="status">Connecting to local database…</p>
        ) : (
          <>
            {storageError && <p role="alert">Local database error: {storageError}</p>}

            {view === 'hub' && (
              <ExamHubView
                certId={certId}
                questions={certQuestions}
                presets={PRESETS}
                history={history}
                activeSession={activeSession}
                missedCount={missedIds.size}
                onResumeActive={() => setView('runner')}
                onDiscardActive={() => {
                  setActiveSession(null);
                  persist(saveActiveSession(null));
                }}
                onOpenBriefing={(req) => setBriefingRequest(req)}
                onOpenHistory={() => setView('history')}
                onOpenStudyGuide={() => setView('reference')}
              />
            )}

            {view === 'runner' && activeSession && (
              <ExamRunnerView
                session={activeSession}
                onUpdateSession={handleUpdateSession}
                onSubmitExam={handleSubmitExam}
                onExitToHub={() => setView('hub')}
              />
            )}

            {view === 'report' && activeReport && (
              <ScoreReportView
                result={activeReport}
                questions={reportQuestions}
                onOpenBriefing={(req) => setBriefingRequest(req)}
                onBackToHub={() => setView('hub')}
              />
            )}

            {view === 'history' && (
              <HistoryAnalyticsView
                certId={certId}
                history={history}
                onViewReport={(r) => {
                  setActiveReport(r);
                  setView('report');
                }}
                onImportHistory={handleImportHistory}
                onClearCertHistory={handleClearCertHistory}
                onBackToHub={() => setView('hub')}
              />
            )}

            {view === 'reference' && (
              <StudyReferenceView certId={certId} onBackToHub={() => setView('hub')} />
            )}
          </>
        )}
      </main>

      <ExamBriefingDialog
        request={briefingRequest}
        onClose={() => setBriefingRequest(null)}
        onStart={handleStartExam}
      />
    </div>
  );
}
