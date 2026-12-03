import { describe, expect, it } from 'vitest';
import questionsGlossary from '../src/data/questions-glossary.json' with { type: 'json' };
import ingestionReport from '../src/data/ingestion-report.json' with { type: 'json' };
import presets from '../src/data/presets.json' with { type: 'json' };
import { getBlueprint } from '../src/engine/blueprints.ts';
import { seededShuffle } from '../src/engine/scoring.ts';
import type { QuestionItem } from '../src/types/exam.ts';

const allQuestions = questionsGlossary as QuestionItem[];
const ccarQuestions = allQuestions.filter((q) => q.certId === 'CCAR-F');
const ccdvQuestions = allQuestions.filter((q) => q.certId === 'CCDV-F');

describe('Ingested JSON Question Banks', () => {
  it('ingests all 18 source sets cleanly with zero quarantined items', () => {
    expect(ingestionReport.quarantinedCount).toBe(0);
    expect(ingestionReport.sourceBreakdown).toHaveLength(18);
    expect(ingestionReport.totalUniqueRetained).toBeGreaterThan(750);
  });

  it('guarantees referential integrity, unique IDs, and valid option tokens for CCAR-F and CCDV-F', () => {
    const bundles: Array<{ certId: 'CCAR-F' | 'CCDV-F'; items: QuestionItem[] }> = [
      { certId: 'CCAR-F', items: ccarQuestions as QuestionItem[] },
      { certId: 'CCDV-F', items: ccdvQuestions as QuestionItem[] },
    ];

    for (const { certId, items } of bundles) {
      const bp = getBlueprint(certId);
      const validDomainIds = new Set(bp.domains.map((d) => d.id));
      const seenIds = new Set<string>();

      for (const q of items) {
        expect(seenIds.has(q.id)).toBe(false);
        seenIds.add(q.id);

        expect(q.certId).toBe(certId);
        expect(validDomainIds.has(q.domainId)).toBe(true);
        expect(q.prompt.trim().length).toBeGreaterThan(8);
        expect(q.options.length).toBeGreaterThanOrEqual(4);
        expect(q.correctOptionIds.length).toBe(q.selectCount);

        const optIds = new Set(q.options.map((o) => o.id));
        expect(optIds.size).toBe(q.options.length);
        for (const cid of q.correctOptionIds) {
          expect(optIds.has(cid)).toBe(true);
        }

        const tokens = [...q.overallExplanation.matchAll(/\{\{OPT:([^}]+)\}\}/g)];
        for (const m of tokens) {
          expect(optIds.has(m[1]!)).toBe(true);
        }
      }
    }
  });

  it('applies verified errata patches for CCDV-F 5.9 and CCAR-F PT2 Q25', () => {
    const q59 = (ccdvQuestions as QuestionItem[]).find(
      (q) => q.sourceSet === 'CCDV-F Sample Test Questions' && q.sourceRef === '5.9',
    );
    expect(q59).toBeDefined();
    expect(q59?.questionType).toBe('single');
    expect(q59?.selectCount).toBe(1);
    const correctOpt59 = q59?.options.find((o) => o.id === q59.correctOptionIds[0]);
    expect(correctOpt59?.text).toMatch(/Fast Mode/i);

    const q25 = (ccarQuestions as QuestionItem[]).find(
      (q) => q.sourceSet === 'CCAR-F Practice Test 2' && q.sourceRef === 'Q25',
    );
    expect(q25).toBeDefined();
    expect(q25?.questionType).toBe('single');
    expect(q25?.selectCount).toBe(1);
    const correctOpt25 = q25?.options.find((o) => o.id === q25.correctOptionIds[0]);
    expect(correctOpt25?.text).toMatch(/structured error metadata/i);
  });

  it('eliminates Set B letter-B answer bias when deterministic seeded shuffle is applied', () => {
    const setBPreset = presets.find((p) => p.id === 'ccar-set-b');
    expect(setBPreset).toBeDefined();
    const byId = new Map((ccarQuestions as QuestionItem[]).map((q) => [q.id, q]));
    const counts = [0, 0, 0, 0];
    setBPreset!.questionIds.forEach((id, idx) => {
      const q = byId.get(id)!;
      const shuffled = seededShuffle(
        q.options.map((o) => o.id),
        2026 + idx * 31,
      );
      const pos = shuffled.indexOf(q.correctOptionIds[0]!);
      counts[pos] = (counts[pos] ?? 0) + 1;
    });
    for (const c of counts) {
      expect(c).toBeGreaterThanOrEqual(8);
    }
  });
});
