import type { CertId } from '../../../src/types/exam.ts';
import type { RawParsedQuestion } from '../normalize.ts';
import { extractPdfPages } from '../pdfText.ts';

/**
 * Parses PDFs formatted as:
 * Question N:
 * <stem>
 * a.) <text> [(correct)]
 * Explanation
 * <option explanation>
 * ...
 * Overall explanation
 * <overall text>
 */
export async function parseTestFormatA(
  filePath: string,
  certId: CertId,
  sourceSet: string,
): Promise<RawParsedQuestion[]> {
  const pages = await extractPdfPages(filePath);
  const allLines = pages.flatMap((p) => p.lines);

  const blocks: string[][] = [];
  let current: string[] | null = null;
  for (const line of allLines) {
    if (/^Question\s+\d+\s*:?\s*$/.test(line)) {
      if (current) blocks.push(current);
      current = [line];
    } else if (current) {
      current.push(line);
    }
  }
  if (current) blocks.push(current);

  const results: RawParsedQuestion[] = [];

  for (const lines of blocks) {
    const headerMatch = lines[0]!.match(/^Question\s+(\d+)/);
    const sourceRef = `Q${headerMatch ? headerMatch[1] : results.length + 1}`;

    const stemLines: string[] = [];
    const options: Array<{ letter: string; text: string; explanation?: string }> = [];
    const correctLetters: string[] = [];
    const overallLines: string[] = [];

    let section: 'stem' | 'option' | 'optExp' | 'overall' = 'stem';
    let currentOptLines: string[] = [];
    let currentOptExpLines: string[] = [];
    let currentLetter = '';

    const flushOption = () => {
      if (!currentLetter) return;
      let rawText = currentOptLines.join(' ').trim();
      if (/\(correct\)/i.test(rawText)) {
        correctLetters.push(currentLetter.toUpperCase());
        rawText = rawText.replace(/\(correct\)/gi, '').trim();
      }
      options.push({
        letter: currentLetter.toUpperCase(),
        text: rawText,
        explanation: currentOptExpLines.join(' ').trim() || undefined,
      });
      currentLetter = '';
      currentOptLines = [];
      currentOptExpLines = [];
    };

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i]!;
      const optStart = line.match(/^([a-e])\.\)\s*(.*)$/i);
      if (optStart) {
        flushOption();
        section = 'option';
        currentLetter = optStart[1]!.toUpperCase();
        if (optStart[2]) currentOptLines.push(optStart[2]);
        continue;
      }
      if (/^Explanation\s*$/i.test(line)) {
        section = 'optExp';
        continue;
      }
      if (/^Overall explanation\s*$/i.test(line)) {
        flushOption();
        section = 'overall';
        continue;
      }

      if (section === 'stem') stemLines.push(line);
      else if (section === 'option') currentOptLines.push(line);
      else if (section === 'optExp') currentOptExpLines.push(line);
      else if (section === 'overall') overallLines.push(line);
    }
    flushOption();

    results.push({
      certId,
      sourceSet,
      sourceRef,
      prompt: stemLines.join(' ').trim(),
      options,
      correctLetters,
      overallExplanation: overallLines.join(' ').trim(),
    });
  }

  return results;
}
