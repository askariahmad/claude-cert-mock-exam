import type {
  ActiveExamSession,
  ExamConfig,
  PresetFormDefinition,
  QuestionItem,
} from '../types/exam.ts';
import { getBlueprint } from './blueprints.ts';
import { seededShuffle } from './scoring.ts';

function buildOptionOrders(
  questions: readonly QuestionItem[],
  shuffleOptions: boolean,
  seed: number,
): Record<string, string[]> {
  const orders: Record<string, string[]> = {};
  questions.forEach((q, idx) => {
    const ids = q.options.map((o) => o.id);
    orders[q.id] = shuffleOptions ? seededShuffle(ids, seed + idx * 31 + 7) : ids;
  });
  return orders;
}

/**
 * Selects blueprint-proportioned items for CCAR-F (60 items across 5 domains and
 * 4 of 6 scenarios) or CCDV-F (53 items across 8 domains with multi-response mix).
 */
function sampleBlueprintMock(
  pool: readonly QuestionItem[],
  config: ExamConfig,
): QuestionItem[] {
  const blueprint = getBlueprint(config.certId);
  const pickedIds = new Set<string>();
  const picked: QuestionItem[] = [];

  const targetTotal = Math.min(config.questionCount || blueprint.totalItems, pool.length);

  // For CCAR-F, choose 4 scenarios (from user selection or randomly seeded)
  let allowedScenarios: Set<string> | null = null;
  if (blueprint.scenarios && blueprint.scenarios.length > 0) {
    const chosenScenarios =
      config.scenarioIds && config.scenarioIds.length > 0
        ? config.scenarioIds
        : seededShuffle(
            blueprint.scenarios.map((s) => s.id),
            config.seed,
          ).slice(0, blueprint.scenariosPerExam ?? 4);
    allowedScenarios = new Set(chosenScenarios);
  }

  for (let dIdx = 0; dIdx < blueprint.domains.length; dIdx += 1) {
    const domain = blueprint.domains[dIdx]!;
    const targetCount = Math.max(
      1,
      Math.round((domain.targetItemCount * targetTotal) / blueprint.totalItems),
    );

    const domainCandidates = seededShuffle(
      pool.filter((q) => q.domainId === domain.id && !pickedIds.has(q.id)),
      config.seed + dIdx * 97,
    );

    let prioritized = domainCandidates;
    if (allowedScenarios) {
      const inScenario = domainCandidates.filter(
        (q) => !q.scenarioId || allowedScenarios.has(q.scenarioId),
      );
      const outScenario = domainCandidates.filter(
        (q) => q.scenarioId && !allowedScenarios.has(q.scenarioId),
      );
      prioritized = [...inScenario, ...outScenario];
    } else if (config.certId === 'CCDV-F') {
      // Ensure realistic multi-response exposure (~20% Select-TWO items)
      const multi = domainCandidates.filter((q) => q.questionType === 'multi');
      const single = domainCandidates.filter((q) => q.questionType === 'single');
      const desiredMulti = Math.min(multi.length, Math.round(targetCount * 0.22));
      prioritized = [
        ...multi.slice(0, desiredMulti),
        ...single,
        ...multi.slice(desiredMulti),
      ];
    }

    for (const q of prioritized) {
      if (picked.filter((p) => p.domainId === domain.id).length >= targetCount) break;
      pickedIds.add(q.id);
      picked.push(q);
    }
  }

  // Top up to exact exam length if any domain had fewer unique items than target
  if (picked.length < targetTotal) {
    const remaining = seededShuffle(
      pool.filter((q) => !pickedIds.has(q.id)),
      config.seed + 999,
    );
    for (const q of remaining) {
      if (picked.length >= targetTotal) break;
      pickedIds.add(q.id);
      picked.push(q);
    }
  }

  return seededShuffle(picked.slice(0, targetTotal), config.seed + 53);
}

export function composeExamSession(
  certQuestions: readonly QuestionItem[],
  presets: readonly PresetFormDefinition[],
  config: ExamConfig,
  missedQuestionIds?: ReadonlySet<string>,
): ActiveExamSession {
  const byId = new Map(certQuestions.map((q) => [q.id, q]));
  let selected: QuestionItem[] = [];

  if (config.kind === 'preset' && config.presetId) {
    const preset = presets.find((p) => p.id === config.presetId);
    if (!preset) {
      throw new Error(`Preset form not found: ${config.presetId}`);
    }
    selected = preset.questionIds
      .map((id) => byId.get(id))
      .filter((q): q is QuestionItem => Boolean(q));
  } else if (config.kind === 'blueprint-mock') {
    selected = sampleBlueprintMock(certQuestions, config);
  } else {
    let filtered = [...certQuestions];
    if (config.kind === 'domain-drill' && config.domainFilterIds?.length) {
      const domSet = new Set(config.domainFilterIds);
      filtered = filtered.filter((q) => domSet.has(q.domainId));
    } else if (config.kind === 'scenario-drill' && config.scenarioIds?.length) {
      const scenSet = new Set(config.scenarioIds);
      filtered = filtered.filter((q) => q.scenarioId && scenSet.has(q.scenarioId));
    } else if (config.kind === 'multi-response-drill') {
      filtered = filtered.filter((q) => q.questionType === 'multi');
    } else if (config.kind === 'missed-review' && missedQuestionIds) {
      filtered = filtered.filter((q) => missedQuestionIds.has(q.id));
    }
    selected = seededShuffle(filtered, config.seed).slice(0, config.questionCount);
  }

  return {
    id: `attempt_${config.certId.toLowerCase()}_${Date.now()}_${config.seed}`,
    config,
    questions: selected,
    optionOrders: buildOptionOrders(selected, config.shuffleOptions, config.seed),
    answers: {},
    checkedInStudy: {},
    flaggedIds: [],
    currentIndex: 0,
    startedAt: new Date().toISOString(),
    elapsedSeconds: 0,
    isPaused: false,
  };
}
