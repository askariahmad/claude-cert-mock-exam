import type { CertId } from '../../../src/types/exam.ts';
import type { RawParsedQuestion } from '../normalize.ts';
import { extractPdfPages } from '../pdfText.ts';
import { findErrataPatch } from '../errataOverrides.ts';

function fixLigatures(s: string): string {
  return s
    .replace(
      /\b(\w*?)(speci|con|of|de|signi|certi|identi|modi|veri|noti|classi|quali|simpli|uni|bene|dif|insuf|suf|super|re|arti|traf|scaf|pro|clari|ampli|magni|recti|justi|satis|grati|multi|e|af)\s+(fi|fl|ff)\s*(\w*)/gi,
      '$1$2$3$4',
    )
    .replace(/\b(fi|fl)\s+(rst|ts|x|le|les|ll|nd|eld|elds|nal|xed|ne|ag|ags|ow|ows|ex)\b/gi, '$1$2')
    .replace(/\bwork\s+fl\s+ow(s?)\b/gi, 'workflow$1')
    .replace(/\bdi\s+ff\s+er/gi, 'differ')
    .replace(/\bo\s+ff\s+er/gi, 'offer')
    .replace(/\bbu\s+ff\s+er/gi, 'buffer')
    .replace(/\s+/g, ' ')
    .trim();
}

const CCDV_DOMAIN_MAP: Record<string, string> = {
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

/**
 * Parses CCAR-F_60_Practice_Questions_Answers 2026.pdf
 */
export async function parseCcar60DomainSet(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const keyIdx = allLines.findIndex((l) => /^Answer Key\s*&\s*Explanations/i.test(l));
  const qLines = allLines.slice(0, keyIdx);
  const kLines = allLines.slice(keyIdx);

  const keyMap = new Map<number, { letter: string; rationale: string; domainId?: string }>();
  let curDomain = 'D1';
  let activeQ: number | null = null;
  let activeLetter = '';
  let activeRat: string[] = [];

  for (const line of kLines) {
    const dom = line.match(/^Domain\s+([1-5])\b/i);
    if (dom) {
      curDomain = `D${dom[1]}`;
      continue;
    }
    const qk = line.match(/^Q(\d{1,2})\s*[—-]\s*Answer:\s*([A-D])\b(.*)$/i);
    if (qk) {
      if (activeQ !== null) {
        keyMap.set(activeQ, { letter: activeLetter, rationale: activeRat.join(' ').trim(), domainId: curDomain });
      }
      activeQ = Number(qk[1]);
      activeLetter = qk[2]!.toUpperCase();
      activeRat = qk[3] ? [qk[3].trim()] : [];
    } else if (activeQ !== null && !/^Domain\s+\d/i.test(line)) {
      activeRat.push(line);
    }
  }
  if (activeQ !== null) {
    keyMap.set(activeQ, { letter: activeLetter, rationale: activeRat.join(' ').trim(), domainId: curDomain });
  }

  const out: RawParsedQuestion[] = [];
  let qDomain = 'D1';
  let qNum: number | null = null;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];

  const flush = () => {
    if (qNum === null) return;
    const key = keyMap.get(qNum);
    if (!key) return;
    out.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      domainId: key.domainId ?? qDomain,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: [key.letter],
      overallExplanation: fixLigatures(key.rationale),
    });
  };

  for (const line of qLines) {
    const dom = line.match(/^Domain\s+([1-5])\b/i);
    if (dom) {
      qDomain = `D${dom[1]}`;
      continue;
    }
    const qStart = line.match(/^Q(\d{1,2})\.\s+(.*)$/);
    if (qStart) {
      flush();
      qNum = Number(qStart[1]);
      stem = [qStart[2]!];
      opts = [];
      continue;
    }
    if (qNum === null) continue;
    const oStart = line.match(/^([A-D])\.\s+(.*)$/);
    if (oStart) opts.push({ letter: oStart[1]!, parts: [oStart[2]!] });
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCAR-F Most Commonly asked 49 Questions.pdf
 */
export async function parseCcar49Questions(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const lines = pages.flatMap((p) => p.lines);

  const out: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];
  let answerLetters: string[] = [];
  let rationaleParts: string[] = [];
  let inAnswer = false;

  const flush = () => {
    if (qNum === null || opts.length < 4 || answerLetters.length === 0) return;
    out.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: answerLetters,
      overallExplanation: fixLigatures(rationaleParts.join(' ')),
    });
  };

  for (const line of lines) {
    const qStart = line.match(/^Question\s+(\d{1,2}):\s*(.*)$/i);
    if (qStart) {
      flush();
      qNum = Number(qStart[1]);
      stem = qStart[2] ? [qStart[2]] : [];
      opts = [];
      answerLetters = [];
      rationaleParts = [];
      inAnswer = false;
      continue;
    }
    if (qNum === null) continue;

    const ansStart = line.match(/^Answer:\s*([A-D])\.\s*(.*)$/i);
    if (ansStart) {
      answerLetters = [ansStart[1]!.toUpperCase()];
      rationaleParts = [ansStart[2] ?? ''];
      inAnswer = true;
      continue;
    }
    const optStart = line.match(/^(?:•\s*)?([A-D])\.\s+(.*)$/);
    if (optStart && !inAnswer) {
      opts.push({ letter: optStart[1]!, parts: [optStart[2]!] });
      continue;
    }
    if (inAnswer) rationaleParts.push(line);
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCAR-F_Certification_Preparation_Guide_2026.pdf Section 10 (22 scenario items)
 */
export async function parseCcarPrepGuide22(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const startIdx = allLines.findIndex((l) => /^10\.1\s+Practice examination/i.test(l));
  const keyIdx = allLines.findIndex((l) => /^10\.2\s+Answer key/i.test(l));
  const endIdx = allLines.findIndex((l, i) => i > keyIdx && /^11\.\s+/i.test(l));
  if (startIdx === -1 || keyIdx === -1) return [];

  const qLines = allLines.slice(startIdx, keyIdx);
  const kLines = allLines.slice(keyIdx, endIdx === -1 ? allLines.length : endIdx);

  const keyMap = new Map<number, { letter: string; rationale: string }>();
  let activeQ: number | null = null;
  let activeLetter = '';
  let activeRat: string[] = [];

  for (const line of kLines) {
    const m = line.match(/^Q(\d{1,2})\s*[—-]\s*Answer\s+([A-D])\.?\s*(.*)$/i);
    if (m) {
      if (activeQ !== null) keyMap.set(activeQ, { letter: activeLetter, rationale: activeRat.join(' ').trim() });
      activeQ = Number(m[1]);
      activeLetter = m[2]!.toUpperCase();
      activeRat = m[3] ? [m[3]] : [];
    } else if (activeQ !== null) {
      activeRat.push(line);
    }
  }
  if (activeQ !== null) keyMap.set(activeQ, { letter: activeLetter, rationale: activeRat.join(' ').trim() });

  const out: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];

  const flush = () => {
    if (qNum === null) return;
    const key = keyMap.get(qNum);
    if (!key) return;
    out.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: [key.letter],
      overallExplanation: fixLigatures(key.rationale),
    });
  };

  for (const line of qLines) {
    const qm = line.match(/^Q(\d{1,2})\.\s+(.*)$/);
    if (qm) {
      flush();
      qNum = Number(qm[1]);
      stem = [qm[2]!];
      opts = [];
      continue;
    }
    if (qNum === null) continue;
    const om = line.match(/^([A-D])\.\s+(.*)$/);
    if (om) opts.push({ letter: om[1]!, parts: [om[2]!] });
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCAR-F Exam Guide 2026.pdf 12 Official Sample Questions
 */
export async function parseCcarExamGuide12(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages
    .flatMap((p) => p.lines)
    .filter((l) => !/^Claude Certification Program Exam guide$/i.test(l));
  const startIdx = allLines.findIndex((l) => /^Question\s+1:\s+Production data/i.test(l));
  const endIdx = allLines.findIndex(
    (l, i) => i > startIdx && /^(?:10\.\s+How\s+the\s+Exam\s+Is\s+Scored|Section\s+4:)/i.test(l),
  );
  if (startIdx === -1) return [];
  const lines = allLines.slice(startIdx, endIdx === -1 ? allLines.length : endIdx);

  const out: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];
  let ansLetters: string[] = [];
  let ratParts: string[] = [];
  let inAns = false;

  const flush = () => {
    if (qNum === null || opts.length < 4 || ansLetters.length === 0) return;
    out.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Sample Q${qNum}`,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: ansLetters,
      overallExplanation: fixLigatures(ratParts.join(' ')),
    });
  };

  for (const line of lines) {
    const qm = line.match(/^Question\s+(\d{1,2}):\s*(.*)$/);
    if (qm) {
      flush();
      qNum = Number(qm[1]);
      stem = qm[2] ? [qm[2]] : [];
      opts = [];
      ansLetters = [];
      ratParts = [];
      inAns = false;
      continue;
    }
    if (qNum === null) continue;
    const am = line.match(/^Correct Answer:\s*([A-D](?:\s*,\s*[A-D])*)\.\s*(.*)$/i);
    if (am) {
      ansLetters = am[1]!
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter(Boolean);
      ratParts = am[2] ? [am[2]] : [];
      inAns = true;
      continue;
    }
    const om = line.match(/^([A-D])[.)]\s+(.*)$/);
    if (om && !inAns) {
      opts.push({ letter: om[1]!, parts: [om[2]!] });
      continue;
    }
    if (inAns) ratParts.push(line);
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCAR-F Exam Guide with Practice Test Questions.pdf Practice Test section (Q1-Q76)
 */
export async function parseCcarGuideWithPractice76(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const startIdx = allLines.findIndex((l) => /^Practice Test$/i.test(l));
  const endIdx = allLines.findIndex((l, i) => i > startIdx && /^Practical Exercises$/i.test(l));
  if (startIdx === -1) return [];
  const lines = allLines.slice(startIdx, endIdx === -1 ? allLines.length : endIdx);

  const out: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let scenario = '';
  let situation: string[] = [];
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];
  let correctLetters: string[] = [];
  let ratParts: string[] = [];
  let section: 'sit' | 'q' | 'opt' | 'why' = 'sit';

  const SCEN_MAP: Record<string, string> = {
    'customer support agent': 'S1',
    'code generation with claude code': 'S2',
    'multi-agent research system': 'S3',
    'developer productivity tools': 'S4',
    'claude code for continuous integration': 'S5',
    'structured data extraction': 'S6',
    'conversational ai architecture patterns': 'S1',
  };

  const flush = () => {
    if (qNum === null || opts.length < 4 || correctLetters.length === 0) return;
    let sitText = fixLigatures(situation.join(' '));
    let promptText = fixLigatures(stem.join(' '));
    if (!promptText && sitText) {
      const qMatch = sitText.match(/^(.*?[.!])\s+([^.!?]*\?)$/);
      if (qMatch) {
        sitText = qMatch[1]!.trim();
        promptText = qMatch[2]!.trim();
        // Handle PDFs that repeat the exact trailing question twice (e.g., Q71)
        const dupMatch = sitText.match(/^(.*?[.!])\s+([^.!?]*\?)$/);
        if (dupMatch && dupMatch[2]!.trim().toLowerCase() === promptText.toLowerCase()) {
          sitText = dupMatch[1]!.trim();
        }
      } else {
        promptText = sitText;
        sitText = '';
      }
    }
    out.push({
      certId: 'CCAR-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      scenarioId: SCEN_MAP[scenario.toLowerCase()] ?? undefined,
      situation: sitText || undefined,
      prompt: promptText,
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters,
      overallExplanation: fixLigatures(ratParts.join(' ')),
    });
  };

  for (const line of lines) {
    if (/^Scenario:\s*/i.test(line) && !/^Question\s+\d+/.test(line)) continue;
    const qm = line.match(/^Question\s+(\d{1,2})\s*\(Scenario:\s*([^)]+)\)\s*$/i);
    if (qm) {
      flush();
      qNum = Number(qm[1]);
      scenario = qm[2]!.trim();
      situation = [];
      stem = [];
      opts = [];
      correctLetters = [];
      ratParts = [];
      section = 'sit';
      continue;
    }
    if (qNum === null) continue;
    const whyM = line.match(/^Why\s+([A-D]):\s*(.*)$/i);
    if (whyM) {
      section = 'why';
      if (correctLetters.length === 0) correctLetters = [whyM[1]!.toUpperCase()];
      ratParts = [whyM[2] ?? ''];
      continue;
    }
    if (/^Situation:\s*/i.test(line)) {
      section = 'sit';
      situation.push(line.replace(/^Situation:\s*/i, ''));
      continue;
    }
    const om = line.match(/^(?:•\s*)?([A-D])\)\s+(.*)$/);
    if (om && section !== 'why') {
      section = 'opt';
      let txt = om[2]!;
      if (/\[CORRECT\]/i.test(txt)) {
        correctLetters.push(om[1]!.toUpperCase());
        txt = txt.replace(/\[CORRECT\]/gi, '').trim();
      }
      opts.push({ letter: om[1]!, parts: txt ? [txt] : [] });
      continue;
    }
    if (section === 'why') ratParts.push(line);
    else if (section === 'opt' && opts.length > 0) {
      let txt = line;
      if (/\[CORRECT\]/i.test(txt)) {
        correctLetters.push(opts[opts.length - 1]!.letter.toUpperCase());
        txt = txt.replace(/\[CORRECT\]/gi, '').trim();
      }
      if (txt) opts[opts.length - 1]!.parts.push(txt);
    } else if (section === 'sit') {
      if (
        /^(What|Which|How)\b.*\?$/.test(line) &&
        situation.length > 0
      ) {
        section = 'q';
        stem.push(line);
      } else {
        situation.push(line);
      }
    } else {
      stem.push(line);
    }
  }
  flush();
  return out;
}

/**
 * Parses CCDV-F Exam Guide.pdf 3 Sample Questions
 */
export async function parseCcdvExamGuide3(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const startIdx = allLines.findIndex((l) => /^Sample\s+1\b/i.test(l));
  const keyIdx = allLines.findIndex((l, i) => i > startIdx && /^Answer key and rationale/i.test(l));
  const endIdx = allLines.findIndex((l, i) => i > keyIdx && /^9\.\s+Scoring/i.test(l));
  if (startIdx === -1 || keyIdx === -1) return [];

  const qLines = allLines.slice(startIdx, keyIdx);
  const kLines = allLines.slice(keyIdx, endIdx === -1 ? allLines.length : endIdx);

  const keyMap = new Map<number, { letter: string; rationale: string }>();
  let activeS: number | null = null;
  let activeL = '';
  let activeR: string[] = [];
  for (const line of kLines) {
    const m = line.match(/^Sample\s+(\d+):\s*([A-D])\.\s*(.*)$/i);
    if (m) {
      if (activeS !== null) keyMap.set(activeS, { letter: activeL, rationale: activeR.join(' ').trim() });
      activeS = Number(m[1]);
      activeL = m[2]!.toUpperCase();
      activeR = [m[3] ?? ''];
    } else if (activeS !== null) activeR.push(line);
  }
  if (activeS !== null) keyMap.set(activeS, { letter: activeL, rationale: activeR.join(' ').trim() });

  const out: RawParsedQuestion[] = [];
  let sNum: number | null = null;
  let domId = 'D1';
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];

  const flush = () => {
    if (sNum === null) return;
    const key = keyMap.get(sNum);
    if (!key) return;
    out.push({
      certId: 'CCDV-F',
      sourceSet,
      sourceRef: `Sample ${sNum}`,
      domainId: domId,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: [key.letter],
      overallExplanation: fixLigatures(key.rationale),
    });
  };

  for (const line of qLines) {
    const sm = line.match(/^Sample\s+(\d+)\s*[·-]\s*Domain\s+(\d)/i);
    if (sm) {
      flush();
      sNum = Number(sm[1]);
      domId = `D${sm[2]}`;
      stem = [];
      opts = [];
      continue;
    }
    if (sNum === null) continue;
    const om = line.match(/^([A-D])\.\s+(.*)$/);
    if (om) opts.push({ letter: om[1]!, parts: [om[2]!] });
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCDV-F_Certification_Preparation_Guide_2026.pdf Practice Question Bank (26 items)
 */
export async function parseCcdvPrepBank26(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const startIdx = allLines.findIndex((l) => /^5\.1\s+Questions/i.test(l));
  const keyIdx = allLines.findIndex((l) => /^5\.2\s+Answers|^Answer key and rationale/i.test(l));
  const endIdx = allLines.findIndex((l, i) => i > keyIdx && /^Resources and Sources$/i.test(l));
  if (startIdx === -1 || keyIdx === -1) return [];

  const qLines = allLines.slice(startIdx, keyIdx);
  const kLines = allLines.slice(keyIdx, endIdx === -1 ? allLines.length : endIdx);

  const keyMap = new Map<number, { letters: string[]; rationale: string }>();
  let activeNum: number | null = null;
  let activeLetters: string[] = [];
  let activeRat: string[] = [];

  for (const line of kLines) {
    const m = line.match(/^(\d{1,2})\s+([A-E](?:\s*[,&]\s*[A-E]|\s+and\s+[A-E])?)\s*$/i);
    if (m) {
      if (activeNum !== null) {
        keyMap.set(activeNum, { letters: activeLetters, rationale: activeRat.join(' ').trim() });
      }
      activeNum = Number(m[1]);
      activeLetters = m[2]!.toUpperCase().match(/[A-E]/g) ?? [];
      activeRat = [];
    } else if (activeNum !== null && !/^#\s+Answer\s+Rationale/i.test(line)) {
      activeRat.push(line);
    }
  }
  if (activeNum !== null) {
    keyMap.set(activeNum, { letters: activeLetters, rationale: activeRat.join(' ').trim() });
  }

  const out: RawParsedQuestion[] = [];
  let qNum: number | null = null;
  let domId = 'D2';
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];

  const flush = () => {
    if (qNum === null) return;
    const key = keyMap.get(qNum);
    if (!key) return;
    out.push({
      certId: 'CCDV-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      domainId: domId,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: key.letters,
      overallExplanation: fixLigatures(key.rationale),
    });
  };

  for (const line of qLines) {
    const qm = line.match(/^Q(\d{1,2})\s+(.+)$/);
    if (qm) {
      flush();
      qNum = Number(qm[1]);
      domId = CCDV_DOMAIN_MAP[qm[2]!.trim().toLowerCase()] ?? 'D2';
      stem = [];
      opts = [];
      continue;
    }
    if (qNum === null) continue;
    const om = line.match(/^([A-E])\.\s+(.*)$/);
    if (om) opts.push({ letter: om[1]!, parts: [om[2]!] });
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCVD-F Sample Test Questions and Answers.pdf (53 items, Question X.Y)
 */
export async function parseCcdvSampleTest53(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const startIdx = allLines.findIndex((l) => /^Question\s+1\.1\b/i.test(l));
  const keyIdx = allLines.findIndex((l) => /^Answer Key\s*&\s*Rationales/i.test(l));
  if (startIdx === -1 || keyIdx === -1) return [];

  const qLines = allLines.slice(startIdx, keyIdx);
  const kLines = allLines.slice(keyIdx);

  const keyMap = new Map<string, { letters: string[]; rationale: string; domainNum: string }>();
  let activeRef: string | null = null;
  let activeLetters: string[] = [];
  let activeRat: string[] = [];

  for (const line of kLines) {
    const m = line.match(/^(\d\.\d{1,2})\s*[—-]\s*Correct:\s*([A-E,\s]+)$/i);
    if (m) {
      if (activeRef) {
        keyMap.set(activeRef, {
          letters: activeLetters,
          rationale: activeRat.join(' ').trim(),
          domainNum: activeRef.split('.')[0]!,
        });
      }
      activeRef = m[1]!;
      activeLetters = m[2]!.toUpperCase().match(/[A-E]/g) ?? [];
      activeRat = [];
    } else if (activeRef && !/^Domain\s+\d:/i.test(line)) {
      activeRat.push(line);
    }
  }
  if (activeRef) {
    keyMap.set(activeRef, {
      letters: activeLetters,
      rationale: activeRat.join(' ').trim(),
      domainNum: activeRef.split('.')[0]!,
    });
  }

  const out: RawParsedQuestion[] = [];
  let curRef: string | null = null;
  let isMulti = false;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];

  const flush = () => {
    if (!curRef) return;
    const key = keyMap.get(curRef);
    if (!key) return;
    const patch = findErrataPatch('CCDV-F', sourceSet, curRef);
    const correctLetters = patch?.correctLetters ?? key.letters;
    const selectCount = patch?.selectCount ?? (isMulti ? 2 : 1);
    const rationale = patch?.note ? `${key.rationale} [${patch.note}]` : key.rationale;

    out.push({
      certId: 'CCDV-F',
      sourceSet,
      sourceRef: curRef,
      domainId: `D${key.domainNum}`,
      questionType: selectCount > 1 ? 'multi' : 'single',
      selectCount,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters,
      overallExplanation: fixLigatures(rationale),
    });
  };

  for (const line of qLines) {
    if (/^Domain\s+\d:/i.test(line)) continue;
    const qm = line.match(/^Question\s+(\d\.\d{1,2})\s*[·-]?\s*(.*)$/i);
    if (qm) {
      flush();
      curRef = qm[1]!;
      isMulti = /Multiple response|select TWO/i.test(qm[2] ?? '');
      stem = [];
      opts = [];
      continue;
    }
    if (!curRef) continue;
    const om = line.match(/^([A-E])\.\s+(.*)$/);
    if (om) opts.push({ letter: om[1]!, parts: [om[2]!] });
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}

/**
 * Parses CCDV-F Practice Questions Oct 2026.pdf (50 domain-grouped items)
 */
export async function parseCcdvOct50(
  filePath: string,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);
  const endIdx = allLines.findIndex((l) => /^Quick answer key/i.test(l));
  const lines = allLines.slice(0, endIdx === -1 ? allLines.length : endIdx);

  const TOPIC_TO_DOMAIN: Array<[RegExp, string]> = [
    [/claude api mechanics|software engineering|understanding requirements|systems life cycle|application design|configuration management/i, 'D2'],
    [/agent/i, 'D1'],
    [/claude code/i, 'D3'],
    [/eval|debug|testing/i, 'D4'],
    [/model selection|token|cost|optimization|llm fundamentals/i, 'D5'],
    [/prompt|context|output handling/i, 'D6'],
    [/security|safety|guardrail|secret|hook/i, 'D7'],
    [/tool|mcp/i, 'D8'],
  ];

  const out: RawParsedQuestion[] = [];
  let curDomain = 'D2';
  let qNum: number | null = null;
  let stem: string[] = [];
  let opts: Array<{ letter: string; parts: string[] }> = [];
  let ansLetters: string[] = [];
  let ratParts: string[] = [];
  let inAns = false;

  const flush = () => {
    if (qNum === null || opts.length < 4 || ansLetters.length === 0) return;
    out.push({
      certId: 'CCDV-F',
      sourceSet,
      sourceRef: `Q${qNum}`,
      domainId: curDomain,
      prompt: fixLigatures(stem.join(' ')),
      options: opts.map((o) => ({ letter: o.letter, text: fixLigatures(o.parts.join(' ')) })),
      correctLetters: ansLetters,
      overallExplanation: fixLigatures(ratParts.join(' ')),
    });
  };

  for (const line of lines) {
    if (qNum === null || inAns) {
      for (const [re, dom] of TOPIC_TO_DOMAIN) {
        if (line.length < 65 && !/^Q\d+\./.test(line) && !/^Answer:|^Others:/i.test(line) && re.test(line)) {
          curDomain = dom;
          break;
        }
      }
    }
    const qm = line.match(/^Q(\d{1,2})\.\s+(.*)$/);
    if (qm) {
      flush();
      qNum = Number(qm[1]);
      stem = [qm[2]!];
      opts = [];
      ansLetters = [];
      ratParts = [];
      inAns = false;
      continue;
    }
    if (qNum === null) continue;
    const am = line.match(/^Answer:\s*([A-D])\.\s*(.*)$/i);
    if (am) {
      ansLetters = [am[1]!.toUpperCase()];
      ratParts = [am[2] ?? ''];
      inAns = true;
      continue;
    }
    const om = line.match(/^(?:•\s*)?([A-D])\.\s+(.*)$/);
    if (om && !inAns) {
      opts.push({ letter: om[1]!, parts: [om[2]!] });
      continue;
    }
    if (inAns) ratParts.push(line);
    else if (opts.length > 0) opts[opts.length - 1]!.parts.push(line);
    else stem.push(line);
  }
  flush();
  return out;
}
