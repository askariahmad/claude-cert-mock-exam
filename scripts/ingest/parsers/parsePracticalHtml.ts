import fs from 'node:fs/promises';
import type { RawParsedQuestion } from '../normalize.ts';
import { sourcePath } from '../pdfText.ts';

interface HtmlQuestion {
  n: number;
  scenario: string;
  situation: string;
  question: string;
  options: Array<{ letter: string; text: string; correct: boolean }>;
  correct: string;
  explanation: string;
  global_n: number;
}

const SCENARIO_TO_ID: Record<string, string> = {
  'Customer Support Agent': 'S1',
  'Code Generation with Claude Code': 'S2',
  'Multi-agent Research System': 'S3',
  'Developer Productivity Tools': 'S4',
  'Claude Code for Continuous Integration': 'S5',
  'Structured Data Extraction': 'S6',
};

export async function parsePracticalHtml(): Promise<RawParsedQuestion[]> {
  const file = sourcePath('CCAR-F', 'claude-certified-architect-main', 'practical_test_en.html');
  const html = await fs.readFile(file, 'utf8');
  const match = html.match(/const QUESTIONS = (\[[\s\S]*?\]);/);
  if (!match) {
    throw new Error('Could not locate QUESTIONS array in practical_test_en.html');
  }
  const items = JSON.parse(match[1]) as HtmlQuestion[];
  return items.map((q) => ({
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practical Test (EN)',
    sourceRef: `Q${q.global_n}`,
    scenarioId: SCENARIO_TO_ID[q.scenario],
    situation: q.situation,
    prompt: q.question,
    options: q.options.map((o) => ({ letter: o.letter, text: o.text })),
    correctLetters: [q.correct],
    overallExplanation: q.explanation,
    questionType: 'single',
    selectCount: 1,
  }));
}
