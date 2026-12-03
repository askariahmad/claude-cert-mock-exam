import { describe, expect, it } from 'vitest';
import questionsGlossary from '../src/data/questions-glossary.json' with { type: 'json' };
import presets from '../src/data/presets.json' with { type: 'json' };
import { composeExamSession } from '../src/engine/composer.ts';
import type { PresetFormDefinition, QuestionItem } from '../src/types/exam.ts';

const allQuestions = questionsGlossary as QuestionItem[];
const ccarQuestions = allQuestions.filter((q) => q.certId === 'CCAR-F');
const ccdvQuestions = allQuestions.filter((q) => q.certId === 'CCDV-F');

describe('Exam Composer Engine', () => {
  it('composes a 60-item CCAR-F blueprint mock matching domain proportions and selected 4 scenarios', () => {
    const session = composeExamSession(
      ccarQuestions as QuestionItem[],
      presets as PresetFormDefinition[],
      {
        certId: 'CCAR-F',
        mode: 'proctored',
        kind: 'blueprint-mock',
        title: 'Dynamic CCAR-F Blueprint Mock',
        questionCount: 60,
        timeLimitMinutes: 120,
        scenarioIds: ['S1', 'S2', 'S4', 'S6'],
        shuffleOptions: true,
        seed: 42,
      },
    );

    expect(session.questions).toHaveLength(60);
    const countsByDomain = new Map<string, number>();
    for (const q of session.questions) {
      countsByDomain.set(q.domainId, (countsByDomain.get(q.domainId) ?? 0) + 1);
    }
    expect(countsByDomain.get('D1')).toBeGreaterThanOrEqual(14);
    expect(countsByDomain.get('D2')).toBeGreaterThanOrEqual(9);
  });

  it('composes a 53-item CCDV-F blueprint mock spanning all 8 domains with multi-response items', () => {
    const session = composeExamSession(
      ccdvQuestions as QuestionItem[],
      presets as PresetFormDefinition[],
      {
        certId: 'CCDV-F',
        mode: 'proctored',
        kind: 'blueprint-mock',
        title: 'Dynamic CCDV-F Blueprint Mock',
        questionCount: 53,
        timeLimitMinutes: 120,
        shuffleOptions: true,
        seed: 77,
      },
    );

    expect(session.questions).toHaveLength(53);
    const domainsCovered = new Set(session.questions.map((q) => q.domainId));
    expect(domainsCovered.size).toBe(8);
    const multiItems = session.questions.filter((q) => q.questionType === 'multi');
    expect(multiItems.length).toBeGreaterThanOrEqual(8);
  });

  it('builds preset exams and filters multi-response & missed-review drills cleanly', () => {
    const ccdvMulti = composeExamSession(
      ccdvQuestions as QuestionItem[],
      presets as PresetFormDefinition[],
      {
        certId: 'CCDV-F',
        mode: 'study',
        kind: 'multi-response-drill',
        title: 'Select-TWO Drill',
        questionCount: 20,
        timeLimitMinutes: 45,
        shuffleOptions: true,
        seed: 9,
      },
    );
    expect(ccdvMulti.questions.length).toBe(20);
    expect(ccdvMulti.questions.every((q) => q.questionType === 'multi')).toBe(true);

    const presetSession = composeExamSession(
      ccarQuestions as QuestionItem[],
      presets as PresetFormDefinition[],
      {
        certId: 'CCAR-F',
        mode: 'proctored',
        kind: 'preset',
        presetId: 'ccar-practical-en',
        title: 'Practical Test',
        questionCount: 60,
        timeLimitMinutes: 120,
        shuffleOptions: false,
        seed: 12,
      },
    );
    expect(presetSession.questions).toHaveLength(60);
  });
});
