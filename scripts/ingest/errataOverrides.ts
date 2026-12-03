import type { CertId } from '../../src/types/exam.ts';

export interface ErrataPatch {
  certId: CertId;
  sourceSet: string;
  sourceRef: string;
  reason: string;
  action: 'patch-answer' | 'quarantine';
  correctLetters?: string[];
  selectCount?: number;
  note?: string;
}

/**
 * Verified source discrepancies found during audit of the 2026 PDFs.
 * Patches preserve authentic items while fixing known answer-key typos.
 */
export const ERRATA_PATCHES: ErrataPatch[] = [
  {
    certId: 'CCDV-F',
    sourceSet: 'CCDV-F Sample Test Questions',
    sourceRef: '5.9',
    reason:
      'Question 5.9 asks for a single choice recommending Fast Mode (Option C), whereas the PDF answer key mistakenly prints "A, D".',
    action: 'patch-answer',
    correctLetters: ['C'],
    selectCount: 1,
    note: 'Patched via errata-overrides: single-select option C matches Fast Mode rationale.',
  },
  {
    certId: 'CCAR-F',
    sourceSet: 'CCAR-F Practice Test 2',
    sourceRef: 'Q25',
    reason:
      'Source PDF mistakenly prints "(correct)" on both Option B and Option D even though Option B\'s own explanation rejects Option B ("The data type is not the issue") and the overall explanation confirms Option D alone is correct.',
    action: 'patch-answer',
    correctLetters: ['D'],
    selectCount: 1,
    note: 'Patched via errata-overrides: Option D alone is correct.',
  },
];

export function findErrataPatch(
  certId: CertId,
  sourceSet: string,
  sourceRef: string,
): ErrataPatch | undefined {
  return ERRATA_PATCHES.find(
    (p) => p.certId === certId && p.sourceSet === sourceSet && p.sourceRef === sourceRef,
  );
}
