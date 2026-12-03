import type { CertId } from '../../../src/types/exam.ts';
import type { RawParsedQuestion } from '../normalize.ts';
import { extractPdfPages } from '../pdfText.ts';

const CCDV_DOMAIN_NAME_TO_ID: Record<string, string> = {
  'agents and workflows': 'D1',
  'applications and integration': 'D2',
  'claude code': 'D3',
  'eval, testing, and debugging': 'D4',
  'eval, testing and debugging': 'D4',
  'model selection and optimization': 'D5',
  'prompt and context engineering': 'D6',
  'security and safety': 'D7',
  'tools and mcps': 'D8',
};

function stripPageFooter(line: string): boolean {
  return /^Page\s+\d+\s+of\s+\d+$/i.test(line);
}

/**
 * Parses CCAR-F Practice Exam Set A & Set B (Q1..Q60 + Part B Answer Key).
 */
export async function parseCcarPracticeSet(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines).filter((l) => !stripPageFooter(l));

  const partAIdx = allLines.findIndex((l) => /^Q1\.\s+/.test(l));
  const partBIdx = allLines.findIndex((l) => /^5\.\s*Part B\b/i.test(l) || /^Part B\b/i.test(l));
  if (partAIdx === -1 || partBIdx === -1) {
    throw new Error(`Could not locate Part A / Part B in ${sourceSet}`);
  }

  const questionLines = allLines.slice(partAIdx, partBIdx);
  const keyStart = allLines.findIndex((l, i) => i >= partBIdx && /^1\s+[A-D]\s+D[1-5]\b/.test(l));
  const keyLines = allLines.slice(keyStart === -1 ? partBIdx : keyStart);

  // Parse Part B answers + domain + rationale
  const answersMap = new Map<
    number,
    { letter: string; domainId: string; rationale: string }
  >();
  let activeKeyNum: number | null = null;
  let activeEntry: { letter: string; domainId: string; parts: string[] } | null = null;

  for (const line of keyLines) {
    const rowStart = line.match(
      /^(\d{1,2})\s+([A-D])\s+(D[1-5])(?:\/D[1-5]|\s*[–-]\s*D[1-5])?(?:\s+(.*))?$/,
    );
    if (rowStart) {
      if (activeKeyNum !== null && activeEntry) {
        answersMap.set(activeKeyNum, {
          letter: activeEntry.letter,
          domainId: activeEntry.domainId,
          rationale: activeEntry.parts.join(' ').trim(),
        });
      }
      activeKeyNum = Number(rowStart[1]);
      activeEntry = {
        letter: rowStart[2]!,
        domainId: rowStart[3]!,
        parts: rowStart[4] ? [rowStart[4]] : [],
      };
    } else if (activeEntry && !/^Q\s+Answer\s+Domain/i.test(line)) {
      activeEntry.parts.push(line);
    }
  }
  if (activeKeyNum !== null && activeEntry) {
    answersMap.set(activeKeyNum, {
      letter: activeEntry.letter,
      domainId: activeEntry.domainId,
      rationale: activeEntry.parts.join(' ').trim(),
    });
  }

  // Parse Part A questions
  const results: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let stemParts: string[] = [];
  let options: Array<{ letter: string; parts: string[] }> = [];

  const flushQ = () => {
    if (qNum === null) return;
    const key = answersMap.get(qNum);
    if (!key) return;
    results.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      domainId: key.domainId,
      prompt: stemParts.join(' ').trim(),
      options: options.map((o) => ({ letter: o.letter, text: o.parts.join(' ').trim() })),
      correctLetters: [key.letter],
      overallExplanation: key.rationale,
      questionType: 'single',
      selectCount: 1,
    });
  };

  for (const line of questionLines) {
    const qStart = line.match(/^Q(\d{1,2})\.\s+(.*)$/);
    if (qStart) {
      flushQ();
      qNum = Number(qStart[1]);
      stemParts = [qStart[2]!];
      options = [];
      continue;
    }
    if (qNum === null) continue;
    const optStart = line.match(/^([A-D])\.\s+(.*)$/);
    if (optStart) {
      options.push({ letter: optStart[1]!, parts: [optStart[2]!] });
    } else if (options.length > 0) {
      options[options.length - 1]!.parts.push(line);
    } else {
      stemParts.push(line);
    }
  }
  flushQ();

  return results;
}

/**
 * Parses CCDV-F Practice Exam Set A & Set B (1..53 + Answer Key).
 */
export async function parseCcdvPracticeSet(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines).filter((l) => !stripPageFooter(l));

  const q1Idx = allLines.findIndex((l) => /^1\.\s+/.test(l));
  const keyHeaderIdx = allLines.findIndex(
    (l, i) => i > q1Idx && /^Answer Key\b/i.test(l),
  );
  if (q1Idx === -1 || keyHeaderIdx === -1) {
    throw new Error(`Could not locate Q1 or Answer Key in ${sourceSet}`);
  }

  const questionLines = allLines.slice(q1Idx, keyHeaderIdx);
  const keyLines = allLines.slice(keyHeaderIdx);

  const answersMap = new Map<
    number,
    { letters: string[]; domainId?: string; rationale: string }
  >();
  let activeNum: number | null = null;
  let activeKey: { letters: string[]; domainId?: string; parts: string[] } | null = null;

  for (const line of keyLines) {
    const m = line.match(/^Q(\d{1,2})\.\s*Correct answer:\s*([A-E,\s]+?)\s*\[([^\]]+)\]\s*(.*)$/i);
    if (m) {
      if (activeNum !== null && activeKey) {
        answersMap.set(activeNum, {
          letters: activeKey.letters,
          domainId: activeKey.domainId,
          rationale: activeKey.parts.join(' ').trim(),
        });
      }
      activeNum = Number(m[1]);
      const letters = m[2]!
        .split(/[\s,]+/)
        .map((s) => s.trim().toUpperCase())
        .filter((s) => /^[A-E]$/.test(s));
      const domainName = m[3]!.trim().toLowerCase();
      activeKey = {
        letters,
        domainId: CCDV_DOMAIN_NAME_TO_ID[domainName],
        parts: m[4] ? [m[4]] : [],
      };
    } else if (activeKey) {
      activeKey.parts.push(line);
    }
  }
  if (activeNum !== null && activeKey) {
    answersMap.set(activeNum, {
      letters: activeKey.letters,
      domainId: activeKey.domainId,
      rationale: activeKey.parts.join(' ').trim(),
    });
  }

  const results: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let stemParts: string[] = [];
  let options: Array<{ letter: string; parts: string[] }> = [];

  const flushQ = () => {
    if (qNum === null) return;
    const key = answersMap.get(qNum);
    if (!key) return;
    results.push({
      certId: 'CCDV-F' as CertId,
      sourceSet,
      sourceRef: `Q${qNum}`,
      domainId: key.domainId,
      prompt: stemParts.join(' ').trim(),
      options: options.map((o) => ({ letter: o.letter, text: o.parts.join(' ').trim() })),
      correctLetters: key.letters,
      overallExplanation: key.rationale,
    });
  };

  for (const line of questionLines) {
    const qStart = line.match(/^(\d{1,2})\.\s+(.*)$/);
    if (qStart && Number(qStart[1]) === results.length + (qNum !== null ? 2 : 1)) {
      flushQ();
      qNum = Number(qStart[1]);
      stemParts = [qStart[2]!];
      options = [];
      continue;
    }
    if (qNum === null) continue;
    const optStart = line.match(/^([A-E])\)\s+(.*)$/);
    if (optStart) {
      options.push({ letter: optStart[1]!, parts: [optStart[2]!] });
    } else if (options.length > 0) {
      options[options.length - 1]!.parts.push(line);
    } else {
      stemParts.push(line);
    }
  }
  flushQ();

  return results;
}
