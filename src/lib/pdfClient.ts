'use client';

export interface ExtractedPdfPage {
  slideNumber: number;
  rawText: string;
  firstLineTitle: string;
  isCoreMaterial: boolean;
}

const NON_CORE_PATTERNS = [
  /^\s*(daftar\s+isi|table\s+of\s+contents|outline|agenda)\b/i,
  /^\s*(terima\s+kasih|thank\s+you|any\s+questions|q\s*&\s*a|sekian|selesai)\b/i,
  /^\s*(daftar\s+pustaka|referensi|references|bibliography)\b/i,
  /^\s*(identitas|biodata|disusun\s+oleh|oleh\s*:|kelompok\s+\d)/i,
];

function normalizeLine(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

function stripNoiseTokens(lines: string[], repeatedHeaders: Set<string>): string[] {
  return lines
    .map((line) => normalizeLine(line))
    .filter((line) => {
      if (!line) return false;
      // Drop repeated document header/footer strings (e.g. "Basis Data - SQL Lanjut MySQL 8.0")
      if (repeatedHeaders.has(line.toLowerCase())) return false;
      // Drop standalone page numbers or "Halaman 22" / "Page 5 / 57"
      if (/^(hal(aman)?\.?\s*|page\s*)?\d+(\s*(\/|of|dari)\s*\d+)?$/i.test(line)) return false;
      // Drop tiny isolated code line numbers (e.g. "6", "7", "8")
      if (/^\d{1,3}$/.test(line)) return false;
      return true;
    })
    .map((line) =>
      // Remove leading line-number runs pasted into PDF code blocks like "6 7 -- (B)"
      line
        .replace(/^\d{1,2}\s+(?=\d{1,2}\s+|[A-Z-]{2,})/g, '')
        .replace(/\s+\d{1,3}\s*$/g, (m) => (m.trim().length <= 2 ? '' : m))
        .trim()
    )
    .filter(Boolean);
}

function detectCoreMaterial(cleanLines: string[], pageNum: number, totalPages: number): boolean {
  const joined = cleanLines.join(' ').trim();
  // Very short / nearly empty pages are usually dividers, covers, or thank-you slides
  if (joined.length < 45) return false;
  if (pageNum === 1 && totalPages >= 5 && joined.length < 180) return false;

  const headSample = cleanLines.slice(0, 3).join(' ');
  if (NON_CORE_PATTERNS.some((rx) => rx.test(headSample))) {
    // Allow if the page actually has dense body text beyond the heading (e.g., long content page)
    if (joined.length < 320) return false;
  }

  return true;
}

function pickCleanHeading(cleanLines: string[], pageNum: number): string {
  // Prefer a clear section heading (e.g. "6 GROUP BY: Mengelompokkan Data" or "LEFT JOIN")
  for (const line of cleanLines.slice(0, 8)) {
    const trimmed = line.replace(/^[-•●▪]\s*/, '').trim();
    if (trimmed.length >= 6 && trimmed.length <= 92 && !/^\d+(\.\d+)*$/.test(trimmed)) {
      if (
        /^\d+(\.\d+)*\s+[A-Za-z]/.test(trimmed) ||
        /^(bab|chapter|materi|topik|konsep|studi kasus|perbandingan)\b/i.test(trimmed) ||
        trimmed.split(' ').length <= 12
      ) {
        return trimmed;
      }
    }
  }
  const fallback = cleanLines[0]?.slice(0, 80).trim();
  return fallback || `Slide ${pageNum}`;
}

export async function extractPdfSlides(file: File): Promise<ExtractedPdfPage[]> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;

  // Pass 1: Extract structured visual lines per page using Y-coordinates
  const pageLineGroups: string[][] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    const rows: Array<{ y: number; parts: string[] }> = [];
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const y = Array.isArray(item.transform) ? Math.round(item.transform[5] / 4) * 4 : 0;
      const existing = rows.find((r) => Math.abs(r.y - y) <= 4);
      if (existing) {
        existing.parts.push(item.str.trim());
      } else {
        rows.push({ y, parts: [item.str.trim()] });
      }
    }

    rows.sort((a, b) => b.y - a.y);
    const lines = rows.map((r) => normalizeLine(r.parts.join(' '))).filter(Boolean);
    pageLineGroups.push(lines);
  }

  // Pass 2: Detect repeating header/footer boilerplate across >= 35% of pages
  const lineFreq = new Map<string, number>();
  if (pdf.numPages >= 3) {
    for (const lines of pageLineGroups) {
      const edgeCandidates = new Set<string>();
      for (const l of [...lines.slice(0, 2), ...lines.slice(-2)]) {
        const key = l.toLowerCase();
        if (key.length >= 4 && key.length <= 100) edgeCandidates.add(key);
      }
      for (const key of edgeCandidates) {
        lineFreq.set(key, (lineFreq.get(key) || 0) + 1);
      }
    }
  }

  const repeatedThreshold = Math.max(3, Math.ceil(pdf.numPages * 0.35));
  const repeatedHeaders = new Set<string>();
  for (const [key, count] of lineFreq.entries()) {
    if (count >= repeatedThreshold) repeatedHeaders.add(key);
  }

  // Pass 3: Build clean pages with core-material flags
  const pages: ExtractedPdfPage[] = [];
  for (let idx = 0; idx < pageLineGroups.length; idx++) {
    const pageNum = idx + 1;
    const cleanLines = stripNoiseTokens(pageLineGroups[idx], repeatedHeaders);
    const isCoreMaterial = detectCoreMaterial(cleanLines, pageNum, pdf.numPages);
    const rawText = cleanLines.join('\n').trim();
    const firstLineTitle = pickCleanHeading(cleanLines, pageNum);

    pages.push({
      slideNumber: pageNum,
      rawText: rawText || `Slide ${pageNum}`,
      firstLineTitle,
      isCoreMaterial,
    });
  }

  return pages;
}
