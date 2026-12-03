import { useEffect, useRef, useState } from 'react';
import { getBlueprint } from '../engine/blueprints.ts';
import type { CertId, ExamConfig, ExamMode, PresetFormDefinition } from '../types/exam.ts';
import { ClockIcon } from './Icons.tsx';

export interface BriefingRequest {
  certId: CertId;
  kind: ExamConfig['kind'];
  preset?: PresetFormDefinition;
  defaultTitle: string;
  defaultCount: number;
  maxAvailable: number;
  domainFilterIds?: string[];
}

interface ExamBriefingDialogProps {
  request: BriefingRequest | null;
  onClose: () => void;
  onStart: (config: ExamConfig) => void;
}

export function ExamBriefingDialog({ request, onClose, onStart }: ExamBriefingDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const blueprint = request ? getBlueprint(request.certId) : null;

  const [mode, setMode] = useState<ExamMode>('proctored');
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [questionCount, setQuestionCount] = useState(60);
  const [selectedScenarios, setSelectedScenarios] = useState<string[]>([]);
  const [selectedDomains, setSelectedDomains] = useState<string[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (request) {
      setMode(request.kind === 'domain-drill' || request.kind === 'missed-review' || request.kind === 'multi-response-drill' ? 'study' : 'proctored');
      setShuffleOptions(true);
      setQuestionCount(Math.min(request.defaultCount, request.maxAvailable));
      const bp = getBlueprint(request.certId);
      setSelectedScenarios(bp.scenarios ? bp.scenarios.slice(0, 4).map((s) => s.id) : []);
      setSelectedDomains(request.domainFilterIds ?? bp.domains.map((d) => d.id));
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [request]);

  const toggleScenario = (id: string) => {
    setSelectedScenarios((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const toggleDomain = (id: string) => {
    setSelectedDomains((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleLaunch = () => {
    if (!request || !blueprint) return;
    const isPreset = request.kind === 'preset' && request.preset;
    const count = isPreset ? request.preset!.questionIds.length : questionCount;
    const minutes = isPreset
      ? request.preset!.timeLimitMinutes
      : Math.max(15, Math.round((count / blueprint.totalItems) * blueprint.timeLimitMinutes));

    onStart({
      certId: request.certId,
      mode,
      kind: request.kind,
      presetId: request.preset?.id,
      title: request.defaultTitle,
      questionCount: count,
      timeLimitMinutes: minutes,
      scenarioIds: request.kind === 'blueprint-mock' && blueprint.scenarios ? selectedScenarios : undefined,
      domainFilterIds: request.kind === 'domain-drill' ? selectedDomains : undefined,
      shuffleOptions,
      seed: Math.floor(Date.now() % 1_000_000),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="briefing-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {request && blueprint && (
        <div className="dialog-body">
          <div>
            <h2 id="briefing-dialog-title" className="section-title">
              {request.defaultTitle}
            </h2>
            <p className="section-desc">
              {blueprint.shortTitle} simulation rules: 100 to 1,000 scale, passing score 720, zero penalty for guessing.
            </p>
          </div>

          <div className="card-subtle" style={{ display: 'grid', gap: '8px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
              <span className="badge badge-accent">
                {request.kind === 'preset' && request.preset
                  ? `${request.preset.questionIds.length} items`
                  : `${questionCount} items`}
              </span>
              <span className="badge">
                <ClockIcon width={14} height={14} />
                {request.kind === 'preset' && request.preset
                  ? `${request.preset.timeLimitMinutes} min`
                  : `${Math.max(15, Math.round((questionCount / blueprint.totalItems) * blueprint.timeLimitMinutes))} min`}
              </span>
              {request.certId === 'CCDV-F' && (
                <span className="badge">All-or-nothing Select-TWO grading</span>
              )}
            </div>
            <p style={{ fontSize: '0.875rem', color: 'var(--ink-secondary)' }}>
              Option positions are deterministically shuffled when enabled, and explanation letter references resolve dynamically to match the choices on screen.
            </p>
          </div>

          <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
            <legend style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '4px' }}>
              Delivery Mode
            </legend>
            <div className="chip-row">
              <button
                type="button"
                className="filter-chip"
                aria-pressed={mode === 'proctored'}
                onClick={() => setMode('proctored')}
              >
                Proctored Exam
              </button>
              <button
                type="button"
                className="filter-chip"
                aria-pressed={mode === 'study'}
                onClick={() => setMode('study')}
              >
                Study Mode
              </button>
            </div>
            <span style={{ fontSize: '0.8125rem', color: 'var(--ink-secondary)' }}>
              Proctored Exam grades on submission; Study Mode unlocks per-item rationale checking.
            </span>
          </fieldset>

          {request.kind !== 'preset' && request.maxAvailable > 10 && (
            <label style={{ display: 'grid', gap: '4px', fontSize: '0.9375rem', fontWeight: 500 }}>
              <span>Question Count (up to {request.maxAvailable})</span>
              <input
                type="number"
                min={Math.min(5, request.maxAvailable)}
                max={request.maxAvailable}
                value={questionCount}
                onChange={(e) =>
                  setQuestionCount(
                    Math.max(1, Math.min(request.maxAvailable, Number(e.target.value) || 1)),
                  )
                }
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-strong)',
                  backgroundColor: 'var(--bg-surface)',
                  width: '140px',
                }}
              />
            </label>
          )}

          {request.kind === 'blueprint-mock' && blueprint.scenarios && (
            <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
              <legend style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '4px' }}>
                Select 4 of 6 Official Scenarios ({selectedScenarios.length}/4 active)
              </legend>
              <div className="chip-row">
                {blueprint.scenarios.map((scen) => (
                  <button
                    key={scen.id}
                    type="button"
                    className="filter-chip"
                    aria-pressed={selectedScenarios.includes(scen.id)}
                    onClick={() => toggleScenario(scen.id)}
                  >
                    {scen.id}: {scen.title}
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          {request.kind === 'domain-drill' && (
            <fieldset style={{ border: 'none', padding: 0, margin: 0, display: 'grid', gap: '8px' }}>
              <legend style={{ fontWeight: 600, fontSize: '0.9375rem', marginBottom: '4px' }}>
                Target Blueprint Domains
              </legend>
              <div className="chip-row">
                {blueprint.domains.map((dom) => (
                  <button
                    key={dom.id}
                    type="button"
                    className="filter-chip"
                    aria-pressed={selectedDomains.includes(dom.id)}
                    onClick={() => toggleDomain(dom.id)}
                  >
                    {dom.code} {dom.name} ({dom.weightPct}%)
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.9375rem' }}>
            <input
              type="checkbox"
              checked={shuffleOptions}
              onChange={(e) => setShuffleOptions(e.target.checked)}
            />
            <span>Shuffle option positions (recommended to eliminate fixed answer-letter bias)</span>
          </label>

          <div className="dialog-actions">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleLaunch}>
              Start Session
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
