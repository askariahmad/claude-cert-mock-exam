import { describe, expect, it } from 'vitest';
import { getBlueprint } from '../src/engine/blueprints.ts';
import {
  computeScaledScore,
  isResponseCorrect,
  resolveExplanationLetters,
  scoreExamSession,
} from '../src/engine/scoring.ts';
import type { ActiveExamSession, QuestionItem } from '../src/types/exam.ts';

function makeQuestion(overrides: Partial<QuestionItem> = {}): QuestionItem {
  return {
    id: overrides.id ?? 'q_1',
    certId: overrides.certId ?? 'CCAR-F',
    domainId: overrides.domainId ?? 'D1',
    scenarioId: overrides.scenarioId ?? 'S1',
    questionType: overrides.questionType ?? 'single',
    selectCount: overrides.selectCount ?? 1,
    prompt: overrides.prompt ?? 'Sample architecture prompt?',
    options: overrides.options ?? [
      { id: 'o1', text: 'Option 1' },
      { id: 'o2', text: 'Option 2' },
      { id: 'o3', text: 'Option 3' },
      { id: 'o4', text: 'Option 4' },
    ],
    correctOptionIds: overrides.correctOptionIds ?? ['o1'],
    overallExplanation: overrides.overallExplanation ?? '{{OPT:o1}} is correct while {{OPT:o2}} is false.',
    sourceSet: 'Unit Test',
    sourceRef: 'UT1',
    difficultyWeight: overrides.difficultyWeight ?? 1.0,
  };
}

describe('Official Scaled Scoring & Grading Engine', () => {
  it('enforces all-or-nothing grading on Select-TWO items with zero partial credit', () => {
    const multiQ = makeQuestion({
      id: 'q_multi',
      certId: 'CCDV-F',
      questionType: 'multi',
      selectCount: 2,
      correctOptionIds: ['o2', 'o4'],
    });

    expect(isResponseCorrect(multiQ, ['o2', 'o4'])).toBe(true);
    expect(isResponseCorrect(multiQ, ['o4', 'o2'])).toBe(true);
    expect(isResponseCorrect(multiQ, ['o2'])).toBe(false);
    expect(isResponseCorrect(multiQ, ['o2', 'o3'])).toBe(false);
    expect(isResponseCorrect(multiQ, ['o1', 'o2', 'o4'])).toBe(false);
    expect(isResponseCorrect(multiQ, [])).toBe(false);
  });

  it('maps 0%, 72%, and 100% proficiency to exact 100, 720, and 1000 scaled scores', () => {
    const bp = getBlueprint('CCAR-F');
    expect(computeScaledScore(0, bp)).toBe(100);
    expect(computeScaledScore(0.72, bp)).toBe(720);
    expect(computeScaledScore(1, bp)).toBe(1000);
    expect(computeScaledScore(0.71, bp)).toBeLessThan(720);
    expect(computeScaledScore(0.73, bp)).toBeGreaterThan(720);
  });

  it('determines PASS/FAIL strictly from total scaled score >= 720 even with a weak domain', () => {
    const d1Qs = Array.from({ length: 16 }, (_, i) =>
      makeQuestion({ id: `d1_${i}`, domainId: 'D1' }),
    );
    const d2Qs = Array.from({ length: 11 }, (_, i) =>
      makeQuestion({ id: `d2_${i}`, domainId: 'D2' }),
    );
    const d3Qs = Array.from({ length: 12 }, (_, i) =>
      makeQuestion({ id: `d3_${i}`, domainId: 'D3' }),
    );
    const d4Qs = Array.from({ length: 12 }, (_, i) =>
      makeQuestion({ id: `d4_${i}`, domainId: 'D4' }),
    );
    const d5Qs = Array.from({ length: 9 }, (_, i) =>
      makeQuestion({ id: `d5_${i}`, domainId: 'D5' }),
    );
    const questions = [...d1Qs, ...d2Qs, ...d3Qs, ...d4Qs, ...d5Qs];
    const answers: Record<string, string[]> = {};
    // Get 100% on D1-D4 (51/51) and 0% on D5 (0/9) -> 85% weighted overall (>= 720 PASS)
    for (const q of [...d1Qs, ...d2Qs, ...d3Qs, ...d4Qs]) {
      answers[q.id] = ['o1'];
    }

    const session: ActiveExamSession = {
      id: 'sess_1',
      config: {
        certId: 'CCAR-F',
        mode: 'proctored',
        kind: 'blueprint-mock',
        title: 'Mock',
        questionCount: 60,
        timeLimitMinutes: 120,
        shuffleOptions: false,
        seed: 1,
      },
      questions,
      optionOrders: Object.fromEntries(questions.map((q) => [q.id, ['o1', 'o2', 'o3', 'o4']])),
      answers,
      checkedInStudy: {},
      flaggedIds: [],
      currentIndex: 0,
      startedAt: new Date().toISOString(),
      elapsedSeconds: 1800,
      isPaused: false,
    };

    const result = scoreExamSession(session);
    expect(result.passed).toBe(true);
    expect(result.scaledScore).toBeGreaterThanOrEqual(720);
    const d5Breakdown = result.domainBreakdown.find((d) => d.domainId === 'D5');
    expect(d5Breakdown?.accuracyPct).toBe(0);
    expect(d5Breakdown?.band).toBe('needs-review');
  });

  it('resolves {{OPT:id}} explanation tokens to shuffled live display letters', () => {
    const resolved = resolveExplanationLetters(
      'Choice {{OPT:o1}} handles errors properly whereas {{OPT:o3}} hallucinates.',
      ['o3', 'o2', 'o4', 'o1'],
    );
    expect(resolved).toBe('Choice D handles errors properly whereas A hallucinates.');
  });
});
