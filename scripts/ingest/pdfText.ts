import fs from 'node:fs/promises';
import path from 'node:path';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfPageText {
  pageNumber: number;
  lines: string[];
  text: string;
}

/**
 * Extracts text lines per PDF page while reconstructing visual line breaks
 * from Y coordinates so wrapped options and answer markers stay intact.
 */
export async function extractPdfPages(filePath: string): Promise<PdfPageText[]> {
  const bytes = new Uint8Array(await fs.readFile(filePath));
  const loadingTask = getDocument({
    data: bytes,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });
  const pdf = await loadingTask.promise;
  const pages: PdfPageText[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    type TextRun = { str: string; x: number; y: number; hasEOL: boolean };
    const runs: TextRun[] = [];
    for (const item of content.items) {
      if ('str' in item) {
        const transform = item.transform as number[];
        runs.push({
          str: item.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          hasEOL: Boolean(item.hasEOL),
        });
      }
    }

    const lines: string[] = [];
    let currentLine = '';
    let lastY: number | null = null;

    for (const run of runs) {
      const yDelta = lastY === null ? 0 : Math.abs(run.y - lastY);
      if (lastY !== null && yDelta > 3.5) {
        if (currentLine.trim().length > 0) {
          lines.push(currentLine.replace(/\s+/g, ' ').trim());
        }
        currentLine = '';
      }

      if (currentLine.length > 0 && run.str.length > 0 && !currentLine.endsWith(' ') && !run.str.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += run.str;
      lastY = run.y;

      if (run.hasEOL) {
        if (currentLine.trim().length > 0) {
          lines.push(currentLine.replace(/\s+/g, ' ').trim());
        }
        currentLine = '';
        lastY = null;
      }
    }

    if (currentLine.trim().length > 0) {
      lines.push(currentLine.replace(/\s+/g, ' ').trim());
    }

    pages.push({
      pageNumber,
      lines,
      text: lines.join('\n'),
    });
  }

  return pages;
}

export const SOURCE_DATA_ROOT = String.raw`C:\Users\Ahmad\Downloads\Claude Certifications Preparation Data 2026`;

export function sourcePath(...segments: string[]): string {
  return path.join(SOURCE_DATA_ROOT, ...segments);
}
