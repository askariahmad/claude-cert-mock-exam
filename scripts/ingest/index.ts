import fs from 'node:fs/promises';
import path from 'node:path';
import type {
  CertId,
  PresetFormDefinition,
  QuestionBankBundle,
  QuestionItem,
} from '../../src/types/exam.ts';
import { ERRATA_PATCHES } from './errataOverrides.ts';
import { fingerprintQuestion, normalizeRawQuestion, type RawParsedQuestion } from './normalize.ts';
import { sourcePath } from './pdfText.ts';
import { parsePracticalHtml } from './parsers/parsePracticalHtml.ts';
import { parseTestFormatA } from './parsers/parseTestFormatA.ts';
import { parseCcarPracticeSet, parseCcdvPracticeSet } from './parsers/parsePracticeSets.ts';
import {
  parseCcar49Questions,
  parseCcar60DomainSet,
  parseCcarExamGuide12,
  parseCcarGuideWithPractice76,
  parseCcarPrepGuide22,
  parseCcdvExamGuide3,
  parseCcdvOct50,
  parseCcdvPrepBank26,
  parseCcdvSampleTest53,
} from './parsers/parseDomainSetsAndGuides.ts';

interface IngestSourceTask {
  certId: CertId;
  sourceSet: string;
  sourceFile: string;
  presetId?: string;
  presetTitle?: string;
  presetDescription?: string;
  timeLimitMinutes?: number;
  isFullLength?: boolean;
  load: () => Promise<RawParsedQuestion[]>;
}

const TASKS: IngestSourceTask[] = [
  // CCAR-F Sources
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practice Test 1',
    sourceFile: 'CCAR-F Parctice Test 1 Questions and Answers.pdf',
    presetId: 'ccar-practice-test-1',
    presetTitle: 'CCAR-F Practice Test 1',
    presetDescription: '60 architecture questions with per-option distractor analysis and overall explanations.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseTestFormatA(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F Parctice Test 1 Questions and Answers.pdf'),
        'CCAR-F',
        'CCAR-F Practice Test 1',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practice Test 2',
    sourceFile: 'CCAR-F Parctice Test 2 Questions and Answers.pdf',
    presetId: 'ccar-practice-test-2',
    presetTitle: 'CCAR-F Practice Test 2',
    presetDescription: '60 second full-length practice test with complete per-option feedback.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseTestFormatA(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F Parctice Test 2 Questions and Answers.pdf'),
        'CCAR-F',
        'CCAR-F Practice Test 2',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practice Exam Set A',
    sourceFile: 'CCAR-F_Practice_Exam_Set_A 2026.pdf',
    presetId: 'ccar-set-a',
    presetTitle: 'CCAR-F Practice Exam Set A',
    presetDescription: '60 domain-tagged mixed questions modeled on the D1–D5 blueprint.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcarPracticeSet(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F_Practice_Exam_Set_A 2026.pdf'),
        'CCAR-F Practice Exam Set A',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practice Exam Set B',
    sourceFile: 'CCAR-F_Practice_Exam_Set_B 2026.pdf',
    presetId: 'ccar-set-b',
    presetTitle: 'CCAR-F Practice Exam Set B',
    presetDescription: '60 domain-tagged mixed questions (shuffled automatically to remove key-letter bias).',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcarPracticeSet(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F_Practice_Exam_Set_B 2026.pdf'),
        'CCAR-F Practice Exam Set B',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practical Test (EN)',
    sourceFile: 'practical_test_en.html',
    presetId: 'ccar-practical-en',
    presetTitle: 'CCAR-F Scenario Practical Test',
    presetDescription: '60 scenario-driven questions across 4 official scenario vignettes (15 items each).',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () => parsePracticalHtml(),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F 60 Domain Questions',
    sourceFile: 'CCAR-F_60_Practice_Questions_Answers 2026.pdf',
    presetId: 'ccar-60-domain',
    presetTitle: 'CCAR-F Balanced 60-Question Set',
    presetDescription: '60 items structured evenly across Domains 1–5 (12 per domain) for balanced review.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcar60DomainSet(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F_60_Practice_Questions_Answers 2026.pdf'),
        'CCAR-F 60 Domain Questions',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F 49 Commonly Asked',
    sourceFile: 'CCAR-F Most Commonly asked 49 Questions.pdf',
    presetId: 'ccar-49-common',
    presetTitle: 'CCAR-F Most Commonly Asked (49 Qs)',
    presetDescription: '49 focused high-yield scenario questions frequently emphasized in preparation guides.',
    timeLimitMinutes: 98,
    isFullLength: false,
    load: () =>
      parseCcar49Questions(
        sourcePath('CCAR-F', 'CCAR-F Practice Questions and Answers', 'CCAR-F Most Commonly asked 49 Questions.pdf'),
        'CCAR-F 49 Commonly Asked',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Prep Guide 22-Item Exam',
    sourceFile: 'CCAR-F_Certification_Preparation_Guide_2026.pdf',
    presetId: 'ccar-prep-22',
    presetTitle: 'CCAR-F Prep Guide Mini-Exam (22 Qs)',
    presetDescription: '22 timed scenario questions from the 2026 Preparation Guide (45-minute target).',
    timeLimitMinutes: 45,
    isFullLength: false,
    load: () =>
      parseCcarPrepGuide22(
        sourcePath('CCAR-F_Certification_Preparation_Guide_2026.pdf'),
        'CCAR-F Prep Guide 22-Item Exam',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Official Exam Guide Samples',
    sourceFile: 'CCAR-F Exam Guide 2026.pdf',
    load: () =>
      parseCcarExamGuide12(
        sourcePath('CCAR-F', 'CCAR-F Exam Guide 2026.pdf'),
        'CCAR-F Official Exam Guide Samples',
      ),
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Extended Guide Practice Bank',
    sourceFile: 'CCAR-F Exam Guide with Practice Test Questions.pdf',
    load: () =>
      parseCcarGuideWithPractice76(
        sourcePath('CCAR-F', 'CCAR-F Exam Guide with Practice Test Questions.pdf'),
        'CCAR-F Extended Guide Practice Bank',
      ),
  },

  // CCDV-F Sources
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Practice Test 1',
    sourceFile: 'CCDV-F Parctice Test 1 Questions and Answers.pdf',
    presetId: 'ccdv-practice-test-1',
    presetTitle: 'CCDV-F Practice Test 1',
    presetDescription: '53 questions including Select-TWO multi-response items with all-or-nothing grading.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseTestFormatA(
        sourcePath('CCDV-F', 'CCDV-F Parctice Test 1 Questions and Answers.pdf'),
        'CCDV-F',
        'CCDV-F Practice Test 1',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Practice Test 2',
    sourceFile: 'CCDV-F Parctice Test 2 Questions and Answers.pdf',
    presetId: 'ccdv-practice-test-2',
    presetTitle: 'CCDV-F Practice Test 2',
    presetDescription: '53 second full-length developer test with Select-TWO items and per-option explanations.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseTestFormatA(
        sourcePath('CCDV-F', 'CCDV-F Parctice Test 2 Questions and Answers.pdf'),
        'CCDV-F',
        'CCDV-F Practice Test 2',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Sample Test Questions',
    sourceFile: 'CCVD-F Sample Test Questions and Answers.pdf',
    presetId: 'ccdv-sample-test',
    presetTitle: 'CCDV-F Blueprint Sample Test (53 Qs)',
    presetDescription: '53 items proportioned strictly to all 8 CCDV-F blueprint weights with multi-response items.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcdvSampleTest53(
        sourcePath('CCDV-F', 'CCVD-F Sample Test Questions and Answers.pdf'),
        'CCDV-F Sample Test Questions',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Practice Exam Set A',
    sourceFile: 'CCDV-F_Practice_Exam_Set_A.pdf',
    presetId: 'ccdv-set-a',
    presetTitle: 'CCDV-F Practice Exam Set A',
    presetDescription: '53 domain-mixed questions across all 8 CCDV-F domains with answer-key rationales.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcdvPracticeSet(
        sourcePath('CCDV-F', 'CCDV-F_Practice_Exam_Set_A.pdf'),
        'CCDV-F Practice Exam Set A',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Practice Exam Set B',
    sourceFile: 'CCDV-F_Practice_Exam_Set_B.pdf',
    presetId: 'ccdv-set-b',
    presetTitle: 'CCDV-F Practice Exam Set B',
    presetDescription: '53 domain-mixed questions (Set B) matching the 120-minute format.',
    timeLimitMinutes: 120,
    isFullLength: true,
    load: () =>
      parseCcdvPracticeSet(
        sourcePath('CCDV-F', 'CCDV-F_Practice_Exam_Set_B.pdf'),
        'CCDV-F Practice Exam Set B',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Practice Questions Oct 2026',
    sourceFile: 'CCDV-F Practice Questions Oct 2026.pdf',
    presetId: 'ccdv-oct-50',
    presetTitle: 'CCDV-F Topical Bank (50 Qs)',
    presetDescription: '50 developer practice items with distractor breakdowns across API, MCP, Security & Model Optimization.',
    timeLimitMinutes: 110,
    isFullLength: false,
    load: () =>
      parseCcdvOct50(
        sourcePath('CCDV-F', 'CCDV-F Practice Questions Oct 2026.pdf'),
        'CCDV-F Practice Questions Oct 2026',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Prep Guide 26-Item Bank',
    sourceFile: 'CCDV-F_Certification_Preparation_Guide_2026.pdf',
    presetId: 'ccdv-prep-26',
    presetTitle: 'CCDV-F Prep Guide Question Bank (26 Qs)',
    presetDescription: '26 preparation-guide items practicing API mechanics, caching, and Select-TWO scoring.',
    timeLimitMinutes: 55,
    isFullLength: false,
    load: () =>
      parseCcdvPrepBank26(
        sourcePath('CCDV-F_Certification_Preparation_Guide_2026.pdf'),
        'CCDV-F Prep Guide 26-Item Bank',
      ),
  },
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Official Exam Guide Samples',
    sourceFile: 'CCDV-F Exam Guide.pdf',
    load: () =>
      parseCcdvExamGuide3(
        sourcePath('CCDV-F', 'CCDV-F Exam Guide.pdf'),
        'CCDV-F Official Exam Guide Samples',
      ),
  },
];

async function main() {
  const ccarfMap = new Map<string, QuestionItem>();
  const ccdvfMap = new Map<string, QuestionItem>();
  const presets: PresetFormDefinition[] = [];
  const sourceBreakdown: QuestionBankBundle['report']['sourceBreakdown'] = [];

  let totalRawExtracted = 0;
  let duplicatesRemoved = 0;
  let quarantinedCount = 0;

  for (const task of TASKS) {
    const rawList = await task.load();
    totalRawExtracted += rawList.length;

    const targetMap = task.certId === 'CCAR-F' ? ccarfMap : ccdvfMap;
    const presetQuestionIds: string[] = [];
    let retainedForSource = 0;
    let multiCount = 0;

    rawList.forEach((raw, idx) => {
      const normalized = normalizeRawQuestion(raw, idx + 1);
      if (!normalized) {
        quarantinedCount += 1;
        return;
      }

      const fp = `${normalized.certId}:${fingerprintQuestion(normalized.prompt, normalized.situation)}`;
      const existing = targetMap.get(fp);

      if (existing) {
        duplicatesRemoved += 1;
        // Keep the existing ID in preset list, but enrich if the newcomer has per-option rationales
        const newcomerHasOptExp = normalized.options.some((o) => Boolean(o.explanation));
        const existingHasOptExp = existing.options.some((o) => Boolean(o.explanation));
        if (newcomerHasOptExp && !existingHasOptExp) {
          existing.options = existing.options.map((eo, i) => ({
            ...eo,
            explanation: normalized.options[i]?.explanation ?? eo.explanation,
          }));
        }
        if (normalized.overallExplanation.length > existing.overallExplanation.length) {
          existing.overallExplanation = normalized.overallExplanation;
        }
        if (!existing.scenarioId && normalized.scenarioId) {
          existing.scenarioId = normalized.scenarioId;
        }
        presetQuestionIds.push(existing.id);
      } else {
        targetMap.set(fp, normalized);
        retainedForSource += 1;
        if (normalized.questionType === 'multi') multiCount += 1;
        presetQuestionIds.push(normalized.id);
      }
    });

    if (task.presetId && task.presetTitle && task.presetDescription) {
      presets.push({
        id: task.presetId,
        certId: task.certId,
        title: task.presetTitle,
        description: task.presetDescription,
        sourceFile: task.sourceFile,
        questionIds: presetQuestionIds,
        timeLimitMinutes: task.timeLimitMinutes ?? 120,
        isFullLength: Boolean(task.isFullLength),
      });
    }

    sourceBreakdown.push({
      sourceSet: task.sourceSet,
      certId: task.certId,
      extracted: rawList.length,
      retained: retainedForSource,
      multiCount,
    });
  }

  const ccarfQuestions = Array.from(ccarfMap.values());
  const ccdvfQuestions = Array.from(ccdvfMap.values());

  const bundle: QuestionBankBundle = {
    generatedAt: new Date().toISOString(),
    ccarfQuestions,
    ccdvfQuestions,
    presets,
    report: {
      totalRawExtracted,
      totalUniqueRetained: ccarfQuestions.length + ccdvfQuestions.length,
      duplicatesRemoved,
      errataPatchesApplied: ERRATA_PATCHES.length,
      quarantinedCount,
      sourceBreakdown,
    },
  };

  const outDir = path.resolve('src/data');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(
    path.join(outDir, 'ccarf-questions.json'),
    JSON.stringify(ccarfQuestions, null, 2),
    'utf8',
  );
  await fs.writeFile(
    path.join(outDir, 'ccdvf-questions.json'),
    JSON.stringify(ccdvfQuestions, null, 2),
    'utf8',
  );
  await fs.writeFile(
    path.join(outDir, 'presets.json'),
    JSON.stringify(presets, null, 2),
    'utf8',
  );
  await fs.writeFile(
    path.join(outDir, 'ingestion-report.json'),
    JSON.stringify(bundle.report, null, 2),
    'utf8',
  );

  console.log('Ingestion complete:');
  console.log(JSON.stringify(bundle.report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
