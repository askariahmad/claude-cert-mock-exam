import type {
  ActiveExamSession,
  AttemptResult,
  DomainPerformanceBand,
  DomainScoreBreakdown,
  ExamBlueprint,
  QuestionItem,
  ScenarioScoreBreakdown,
  ScoredQuestionResponse,
} from '../types/exam.ts';
import { getBlueprint } from './blueprints.ts';

/**
 * Deterministic PRNG (Mulberry32) so seeded option shuffles and exam forms
 * can be reproduced reliably without re-introducing letter bias.
 */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rng = createPrng(seed);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/**
 * All-or-nothing item grading matching official Anthropic/Pearson VUE rules:
 * - Single-select: selected option ID must match the single correct option ID.
 * - Multi-response ("Select TWO"): ZERO partial credit; selected set must
 *   exactly equal the required set of correct option IDs.
 * - Guessing carries zero penalty (unanswered = 0).
 */
export function isResponseCorrect(
  question: QuestionItem,
  selectedOptionIds: readonly string[],
): boolean {
  if (selectedOptionIds.length !== question.selectCount) return false;
  if (selectedOptionIds.length !== question.correctOptionIds.length) return false;
  const uniqueSelected = new Set(selectedOptionIds);
  if (uniqueSelected.size !== question.correctOptionIds.length) return false;
  return question.correctOptionIds.every((id) => uniqueSelected.has(id));
}

/**
 * Criterion-referenced piecewise-linear 100–1,000 scaled score anchored
 * directly at the 720 passing cut score (~72% domain-weighted proficiency).
 */
export function computeScaledScore(
  weightedFraction: number,
  blueprint: ExamBlueprint,
): number {
  const w = Math.max(0, Math.min(1, weightedFraction));
  const cut = blueprint.passingRawPctReference;
  const { minScale, maxScale, passingScaledScore } = blueprint;

  let rawScale: number;
  if (w <= cut) {
    rawScale = minScale + (w / cut) * (passingScaledScore - minScale);
  } else {
    rawScale =
      passingScaledScore +
      ((w - cut) / (1 - cut)) * (maxScale - passingScaledScore);
  }
  return Math.max(minScale, Math.min(maxScale, Math.round(rawScale)));
}

export function classifyDomainBand(accuracyPct: number): DomainPerformanceBand {
  if (accuracyPct >= 80) return 'strong';
  if (accuracyPct >= 72) return 'on-track';
  return 'needs-review';
}

/**
 * Evaluates a completed exam session, producing raw score, difficulty/blueprint-
 * weighted proficiency, 100–1,000 scaled score, PASS/FAIL (strictly >= 720),
 * and diagnostic domain & scenario breakdowns.
 */
export function scoreExamSession(session: ActiveExamSession): AttemptResult {
  const blueprint = getBlueprint(session.config.certId);
  const domainTotals = new Map<string, { correct: number; total: number }>();
  const scenarioTotals = new Map<string, { correct: number; total: number }>();

  let rawCorrect = 0;
  let singleCorrect = 0;
  let singleTotal = 0;
  let multiCorrect = 0;
  let multiTotal = 0;
  let weightedSum = 0;
  let weightTotal = 0;

  const domainWeightLookup = new Map(
    blueprint.domains.map((d) => [d.id, d.weightPct / 100]),
  );

  // Measure domain counts in this session so off-weight forms stay balanced
  const sessionDomainCounts = new Map<string, number>();
  for (const q of session.questions) {
    sessionDomainCounts.set(q.domainId, (sessionDomainCounts.get(q.domainId) ?? 0) + 1);
  }

  const responses: ScoredQuestionResponse[] = session.questions.map((q) => {
    const selected = session.answers[q.id] ?? [];
    const correct = isResponseCorrect(q, selected);
    const isUnanswered = selected.length === 0;
    const isIncompleteMulti =
      q.questionType === 'multi' &&
      selected.length > 0 &&
      selected.length < q.selectCount;

    if (correct) rawCorrect += 1;
    if (q.questionType === 'multi') {
      multiTotal += 1;
      if (correct) multiCorrect += 1;
    } else {
      singleTotal += 1;
      if (correct) singleCorrect += 1;
    }

    const domStat = domainTotals.get(q.domainId) ?? { correct: 0, total: 0 };
    domStat.total += 1;
    if (correct) domStat.correct += 1;
    domainTotals.set(q.domainId, domStat);

    if (q.scenarioId) {
      const scenStat = scenarioTotals.get(q.scenarioId) ?? { correct: 0, total: 0 };
      scenStat.total += 1;
      if (correct) scenStat.correct += 1;
      scenarioTotals.set(q.scenarioId, scenStat);
    }

    // Weight item by difficulty calibration AND blueprint domain proportion
    // when multiple domains appear, preventing tiny domains from under-weighting.
    const domainTargetShare = domainWeightLookup.get(q.domainId) ?? 1 / blueprint.domains.length;
    const domainCount = sessionDomainCounts.get(q.domainId) ?? 1;
    const blueprintPerItemFactor =
      sessionDomainCounts.size >= Math.min(3, blueprint.domains.length)
        ? (domainTargetShare * session.questions.length) / domainCount
        : 1;
    const effectiveWeight = (q.difficultyWeight || 1) * blueprintPerItemFactor;
    weightTotal += effectiveWeight;
    if (correct) weightedSum += effectiveWeight;

    return {
      questionId: q.id,
      selectedOptionIds: [...selected],
      optionOrder: session.optionOrders[q.id] ?? q.options.map((o) => o.id),
      isCorrect: correct,
      isUnanswered,
      isIncompleteMulti,
    };
  });

  const totalItems = session.questions.length;
  const rawPct = totalItems > 0 ? Math.round((rawCorrect / totalItems) * 1000) / 10 : 0;
  const weightedFraction = weightTotal > 0 ? weightedSum / weightTotal : 0;
  const weightedPct = Math.round(weightedFraction * 1000) / 10;
  const scaledScore = computeScaledScore(weightedFraction, blueprint);
  const passed = scaledScore >= blueprint.passingScaledScore;

  const domainBreakdown: DomainScoreBreakdown[] = blueprint.domains.map((dom) => {
    const stat = domainTotals.get(dom.id) ?? { correct: 0, total: 0 };
    const accuracyPct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 1000) / 10 : 0;
    return {
      domainId: dom.id,
      code: dom.code,
      name: dom.name,
      weightPct: dom.weightPct,
      correct: stat.correct,
      total: stat.total,
      accuracyPct,
      band: stat.total > 0 ? classifyDomainBand(accuracyPct) : 'needs-review',
    };
  });

  const scenarioBreakdown: ScenarioScoreBreakdown[] | undefined = blueprint.scenarios
    ? blueprint.scenarios
        .filter((s) => (scenarioTotals.get(s.id)?.total ?? 0) > 0)
        .map((s) => {
          const stat = scenarioTotals.get(s.id)!;
          return {
            scenarioId: s.id,
            title: s.title,
            correct: stat.correct,
            total: stat.total,
            accuracyPct: Math.round((stat.correct / stat.total) * 1000) / 10,
          };
        })
    : undefined;

  return {
    id: session.id,
    certId: session.config.certId,
    title: session.config.title,
    kind: session.config.kind,
    mode: session.config.mode,
    completedAt: new Date().toISOString(),
    elapsedSeconds: session.elapsedSeconds,
    timeLimitMinutes: session.config.timeLimitMinutes,
    isFullOfficialExam: totalItems === blueprint.totalItems,
    rawCorrect,
    totalItems,
    rawPct,
    weightedPct,
    scaledScore,
    passed,
    singleCorrect,
    singleTotal,
    multiCorrect,
    multiTotal,
    domainBreakdown,
    scenarioBreakdown,
    responses,
    flaggedIds: [...session.flaggedIds],
  };
}

/**
 * Formats tokenized option references ({{OPT:optionId}}) into the live letter
 * (A, B, C, D, E) displayed for this attempt's shuffled option order.
 */
export function resolveExplanationLetters(
  text: string,
  orderedOptionIds: readonly string[],
): string {
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];
  return text.replace(/\{\{OPT:([^}]+)\}\}/g, (_, optionId: string) => {
    const idx = orderedOptionIds.indexOf(optionId);
    return idx >= 0 && idx < LETTERS.length ? LETTERS[idx]! : 'this option';
  });
}
