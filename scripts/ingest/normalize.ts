import type { CertId, QuestionItem, QuestionOption } from '../../src/types/exam.ts';
import { findErrataPatch } from './errataOverrides.ts';

export interface RawParsedQuestion {
  certId: CertId;
  sourceSet: string;
  sourceRef: string;
  domainId?: string;
  subskillId?: string;
  scenarioId?: string;
  questionType?: 'single' | 'multi';
  selectCount?: number;
  situation?: string;
  prompt: string;
  options: Array<{
    letter: string;
    text: string;
    explanation?: string;
  }>;
  correctLetters: string[];
  overallExplanation: string;
}

export function cleanText(input: string): string {
  return input
    .replace(/\u00a0/g, ' ')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201c|\u201d/g, '"')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function fingerprintQuestion(prompt: string, situation?: string): string {
  const combined = `${situation ?? ''} ${prompt}`.toLowerCase();
  return combined
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 220);
}

/**
 * Replaces source option letters (e.g., "Option B", "Why C:", "A and D") with
 * stable placeholders {{OPT:<optionId>}} so explanations remain accurate after
 * option-order shuffling.
 */
export function tokenizeLetterReferences(
  text: string,
  letterToId: Record<string, string>,
): string {
  if (!text) return text;
  let result = text;

  const replaceLetter = (letter: string) => {
    const id = letterToId[letter.toUpperCase()];
    return id ? `{{OPT:${id}}}` : letter;
  };

  result = result.replace(/\bWhy ([A-E]):/g, (_, l: string) => `Why ${replaceLetter(l)}:`);
  result = result.replace(
    /\bCorrect(?:\s+answer)?:\s*([A-E])(?:\s*,\s*([A-E]))?(?=[.\s]|$)/gi,
    (_, l1: string, l2?: string) =>
      l2
        ? `Correct answer: ${replaceLetter(l1)}, ${replaceLetter(l2)}`
        : `Correct answer: ${replaceLetter(l1)}`,
  );
  result = result.replace(/\b(Options?)\s+([A-E])(?:\s*(?:,|and|or)\s*([A-E]))*\b/g, (full) =>
    full.replace(/\b([A-E])\b/g, (m) => replaceLetter(m)),
  );
  result = result.replace(
    /(?:^|[.;]\s+)([A-E])\s+(is|addresses|fails|works|adds|routes|reduces|fixes|gives|uses|proposes|recommends|directs|puts|moves|creates|replaces|truncates|ignores|misses|assumes)\b/g,
    (full, l: string, verb: string) => full.replace(`${l} ${verb}`, `${replaceLetter(l)} ${verb}`),
  );
  result = result.replace(/\(([A-E](?:\s*,\s*[A-E])*)\)/g, (full, inner: string) =>
    full.replace(
      inner,
      inner.replace(/\b([A-E])\b/g, (l) => replaceLetter(l)),
    ),
  );

  return result;
}

const CCAR_DOMAIN_KEYWORDS: Record<string, RegExp[]> = {
  D1: [
    /\bstop_reason\b/i,
    /\bend_turn\b/i,
    /\bpretooluse\b/i,
    /\bposttooluse\b/i,
    /\bcoordinator\b/i,
    /\bsubagent\b/i,
    /\bhub-and-spoke\b/i,
    /\bfork_session\b/i,
    /\b--resume\b/i,
    /\bagentdefinition\b/i,
    /\btask tool\b/i,
    /\bagent sdk\b/i,
    /\bhook\b/i,
    /\bprogrammatic precondition\b/i,
  ],
  D2: [
    /\bmcp\b/i,
    /\biserror\b/i,
    /\btool_choice\b/i,
    /\b\.mcp\.json\b/i,
    /\btool description/i,
    /\bgrep\b/i,
    /\bglob\b/i,
    /\bbash\b/i,
    /\b18 tools?\b/i,
    /\bmcp resource/i,
    /\bbuilt-in tool/i,
  ],
  D3: [
    /\bclaude\.md\b/i,
    /\b\.claude\/rules\b/i,
    /\b\.claude\/commands\b/i,
    /\b\.claude\/skills\b/i,
    /\bcontext:\s*fork\b/i,
    /\bargument-hint\b/i,
    /\bplan mode\b/i,
    /\bplanning mode\b/i,
    /\b--print\b|\b-p\b|\b--output-format\b|\b--json-schema\b|\b--bare\b/i,
    /\b\/compact\b|\b\/memory\b/i,
    /\bci\/cd\b|\bpull request\b|\bpre-merge\b/i,
  ],
  D4: [
    /\bfew-shot\b/i,
    /\bjson schema\b/i,
    /\bstrict:\s*true\b|\boutput_config\b/i,
    /\bmessage batches\b|\bbatch api\b|\bcustom_id\b/i,
    /\bvalidation loop\b|\bretry-with-error\b|\bstated_total\b|\bcalculated_total\b/i,
    /\bfalse positive/i,
    /\balert fatigue\b/i,
    /\bsentiment\b|\bexplicit criteria\b/i,
    /\bindependent.*instance\b|\bsame-session self-review\b/i,
  ],
  D5: [
    /\blost-in-the-middle\b/i,
    /\bcase facts\b/i,
    /\bprogressive summarization\b/i,
    /\bscratchpad\b/i,
    /\bprovenance\b|\bclaim-source\b/i,
    /\bcoverage annotation/i,
    /\bstratified\b|\bconfidence calibrat/i,
    /\bescalat(e|ion)\b|\bhuman agent\b|\bhandoff\b/i,
    /\baccess failure\b|\bempty result\b/i,
    /\bcrash recovery\b|\bmanifest\b/i,
  ],
};

const CCAR_SCENARIO_KEYWORDS: Record<string, RegExp[]> = {
  S1: [/\bcustomer support\b/i, /\brefund\b/i, /\bget_customer\b/i, /\blookup_order\b/i, /\bescalate_to_human\b/i],
  S2: [/\bcode generation\b/i, /\bclaude\.md\b/i, /\bskill\b/i, /\bplan mode\b/i, /\bslash command\b/i, /\b\.claude\/rules\b/i],
  S3: [/\bmulti-agent research\b/i, /\bweb-search\b/i, /\bdocument-analysis\b/i, /\bsynthesis\b/i, /\bprovenance\b/i],
  S4: [/\bdeveloper productivity\b/i, /\b18 tools?\b/i, /\bunfamiliar codebase\b/i, /\bgrep\b.*\bread\b/i, /\bbash\b/i],
  S5: [/\bcontinuous integration\b/i, /\bci\/cd\b/i, /\bpull request\b/i, /\b--output-format\b/i, /\bclaude -p\b/i],
  S6: [/\bstructured data extraction\b/i, /\binvoice\b/i, /\bjson schema\b/i, /\bstated_total\b/i, /\bdetected_pattern\b/i],
};

const CCDV_DOMAIN_KEYWORDS: Record<string, RegExp[]> = {
  D1: [/\bagentic loop\b|\bstop_reason\b|\bsubagent\b|\borchestrator\b|\bevaluator-optimizer\b|\bsupervisor\b/i],
  D2: [/\btool_use_id\b|\btool_result\b|\bsdk\b|\basync\b|\bstreaming\b|\bmessage_stop\b|\bclient\b|\bbatch\b|\bcustom_id\b|\bsystem lifecycle\b|\bfunctional requirement\b/i],
  D3: [/\bclaude\.md\b|\bclaude code\b|\bslash command\b|\bplan mode\b|\b--print\b|\bskill\b/i],
  D4: [/\beval\b|\badversarial slice\b|\blogging\b|\bdebug\b|\btracing\b|\bsmoke test\b|\btelemetry\b/i],
  D5: [/\bprompt cach|\bcache_read\b|\bcache breakpoint\b|\bprefix\b|\bmax_tokens\b|\btoken count|\bextended thinking\b|\breasoning effort\b|\bmodel tier\b|\bpin\b|\bhaiku\b|\bopus\b|\bsonnet\b/i],
  D6: [/\bfew-shot\b|\bstructured output\b|\bjson schema\b|\bcompaction\b|\bcontext window\b|\bretrieval\b|\bdelimiter\b|\bxml tag\b/i],
  D7: [/\bsecret\b|\bapi key\b|\bcredential\b|\bleast privilege\b|\bjailbreak\b|\bguardrail\b|\bpki\b|\boauth\b|\bprivacy\b|\bredact\b|\bzero data retention\b|\bpretooluse\b|\bposttooluse\b|\bhook\b/i],
  D8: [/\bmcp\b|\btool schema\b|\btool description\b|\biserror\b|\binspector\b|\bresources?\b|\bprompt template\b/i],
};

function scoreRegexMap(text: string, map: Record<string, RegExp[]>): string {
  let bestKey = Object.keys(map)[0]!;
  let bestScore = -1;
  for (const [key, patterns] of Object.entries(map)) {
    let score = 0;
    for (const pat of patterns) {
      if (pat.test(text)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }
  return bestKey;
}

export function normalizeRawQuestion(
  rawInput: RawParsedQuestion,
  seqIndex: number,
): QuestionItem | null {
  const errata = findErrataPatch(rawInput.certId, rawInput.sourceSet, rawInput.sourceRef);
  if (errata?.action === 'quarantine') {
    return null;
  }
  const raw: RawParsedQuestion =
    errata?.action === 'patch-answer'
      ? {
          ...rawInput,
          correctLetters: errata.correctLetters ?? rawInput.correctLetters,
          selectCount: errata.selectCount ?? rawInput.selectCount,
          questionType:
            (errata.selectCount ?? rawInput.selectCount ?? 1) > 1 ? 'multi' : 'single',
        }
      : rawInput;

  if (!raw.prompt || raw.options.length < 4 || raw.correctLetters.length === 0) {
    return null;
  }

  const combinedText = `${raw.situation ?? ''} ${raw.prompt} ${raw.overallExplanation}`;
  const isMultiByText = /\bselect\s+two\b|\bwhich\s+two\b|\bchoose\s+two\b/i.test(raw.prompt);
  const selectCount = raw.selectCount ?? (isMultiByText || raw.correctLetters.length > 1 ? Math.max(2, raw.correctLetters.length) : 1);
  const questionType = raw.questionType ?? (selectCount > 1 ? 'multi' : 'single');

  const baseId = `${raw.certId.toLowerCase()}_${raw.sourceSet.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${seqIndex}`;
  const letterToId: Record<string, string> = {};
  const options: QuestionOption[] = raw.options.map((opt, idx) => {
    const id = `${baseId}_o${idx + 1}`;
    letterToId[opt.letter.toUpperCase()] = id;
    return {
      id,
      text: cleanText(opt.text),
      explanation: opt.explanation ? cleanText(opt.explanation) : undefined,
    };
  });

  const correctOptionIds = raw.correctLetters
    .map((l) => letterToId[l.toUpperCase()])
    .filter((id): id is string => Boolean(id));

  if (correctOptionIds.length !== selectCount) {
    return null;
  }

  const domainId =
    raw.domainId ??
    (raw.certId === 'CCAR-F'
      ? scoreRegexMap(combinedText, CCAR_DOMAIN_KEYWORDS)
      : scoreRegexMap(combinedText, CCDV_DOMAIN_KEYWORDS));

  const scenarioId =
    raw.certId === 'CCAR-F'
      ? raw.scenarioId ?? scoreRegexMap(combinedText, CCAR_SCENARIO_KEYWORDS)
      : undefined;

  const overallExplanation = tokenizeLetterReferences(
    cleanText(raw.overallExplanation || ''),
    letterToId,
  );

  for (const opt of options) {
    if (opt.explanation) {
      opt.explanation = tokenizeLetterReferences(opt.explanation, letterToId);
    }
  }

  const wordCount = combinedText.split(/\s+/).length;
  const difficultyWeight =
    questionType === 'multi' ? 1.12 : wordCount > 110 ? 1.04 : 0.96;

  return {
    id: baseId,
    certId: raw.certId,
    domainId,
    subskillId: raw.subskillId,
    scenarioId,
    questionType,
    selectCount,
    situation: raw.situation ? cleanText(raw.situation) : undefined,
    prompt: cleanText(raw.prompt),
    options,
    correctOptionIds,
    overallExplanation:
      overallExplanation ||
      options
        .filter((o) => correctOptionIds.includes(o.id) && o.explanation)
        .map((o) => o.explanation)
        .join(' '),
    sourceSet: raw.sourceSet,
    sourceRef: raw.sourceRef,
    difficultyWeight,
  };
}
