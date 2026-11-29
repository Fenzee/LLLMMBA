'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Highlighter, Loader2, Sparkles } from 'lucide-react';
import { usePreferences } from '@/lib/i18n';

interface PdfSlideViewerProps {
  pdfUrl: string | null;
  slideNumber: number;
  rawText: string;
  onHighlightExplain: (selectedText: string) => void;
  explaining: boolean;
}

interface FloatingAnchor {
  top: number;
  left: number;
}

export function PdfSlideViewer({
  pdfUrl,
  slideNumber,
  rawText,
  onHighlightExplain,
  explaining,
}: PdfSlideViewerProps) {
  const { lang, t } = usePreferences();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textBoxRef = useRef<HTMLDivElement | null>(null);
  const [selectedText, setSelectedText] = useState('');
  const [floatingPos, setFloatingPos] = useState<FloatingAnchor | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [showSourceText, setShowSourceText] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let renderTask: any = null;

    async function renderPage() {
      if (!pdfUrl || !canvasRef.current) return;
      setRenderingPdf(true);
      try {
        const pdfjsLib = await import('pdfjs-dist');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const pdf = await pdfjsLib.getDocument(pdfUrl).promise;
        const safePage = Math.max(1, Math.min(slideNumber, pdf.numPages));
        const page = await pdf.getPage(safePage);
        if (cancelled || !canvasRef.current) return;

        const viewport = page.getViewport({ scale: 1.4 });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
        if (!cancelled) {
          setPdfError(false);
          setRenderingPdf(false);
        }
      } catch (err) {
        console.warn('PDF render warning:', err);
        if (!cancelled) {
          setPdfError(true);
          setRenderingPdf(false);
        }
      }
    }

    renderPage();
    return () => {
      cancelled = true;
      if (renderTask?.cancel) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancel errors
        }
      }
    };
  }, [pdfUrl, slideNumber]);

  const clearSelectionPill = useCallback(() => {
    setSelectedText('');
    setFloatingPos(null);
  }, []);

  // Reset selection when switching slides
  useEffect(() => {
    clearSelectionPill();
  }, [slideNumber, clearSelectionPill]);

  // Dismiss floating pill if selection is cleared elsewhere
  useEffect(() => {
    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        setSelectedText('');
        setFloatingPos(null);
      }
    };
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, []);

  const handleTextSelect = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim() || '';
    const box = textBoxRef.current;
    if (!sel || text.length < 4 || !box || sel.rangeCount === 0) {
      clearSelectionPill();
      return;
    }

    const range = sel.getRangeAt(0);
    if (!box.contains(range.commonAncestorContainer)) {
      return;
    }

    const rect = range.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const rawLeft = rect.left - boxRect.left + rect.width / 2;
    const clampedLeft = Math.max(78, Math.min(boxRect.width - 78, rawLeft));
    const aboveTop = rect.top - boxRect.top - 42;
    const resolvedTop = aboveTop < 4 ? rect.bottom - boxRect.top + 8 : aboveTop;

    setSelectedText(text);
    setFloatingPos({
      top: resolvedTop,
      left: clampedLeft,
    });
  };

  const triggerExplain = () => {
    if (!selectedText || explaining) return;
    const textToExplain = selectedText;
    clearSelectionPill();
    window.getSelection()?.removeAllRanges();
    onHighlightExplain(textToExplain);
  };

  const hasCanvas = Boolean(pdfUrl && !pdfError);
  const isTextExpanded = showSourceText || !hasCanvas;

  return (
    <div className="space-y-3">
      {hasCanvas && (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/80 p-3 shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          {renderingPdf && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[2px]">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            </div>
          )}
          <canvas
            ref={canvasRef}
            className="mx-auto h-auto max-h-[420px] max-w-full rounded-xl bg-white shadow-sm"
          />

          {/* Compact Toggle Bar — keeps noisy raw PDF text hidden unless student wants to highlight */}
          {rawText.trim().length > 0 && (
            <div className="mt-2.5 flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => setShowSourceText((prev) => !prev)}
                aria-expanded={showSourceText}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                  showSourceText
                    ? 'border-blue-200 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <Highlighter className="h-3.5 w-3.5 text-blue-600" />
                <span>
                  {lang === 'id' ? 'Highlight Teks Asli' : 'Highlight Source Text'}
                </span>
                {showSourceText ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {explaining && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {t.explaining}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {isTextExpanded && (
        <div
          ref={textBoxRef}
          className="relative rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_4px_18px_rgba(15,23,42,0.03)]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wide text-slate-400">
              {t.highlightHint}
            </span>
            {explaining && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                <Loader2 className="h-3 w-3 animate-spin" />
                {t.explaining}
              </span>
            )}
          </div>

          {/* Single sleek floating Explain AI pill anchored above highlighted text */}
          {selectedText && floatingPos && (
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={triggerExplain}
              disabled={explaining}
              style={{
                top: `${floatingPos.top}px`,
                left: `${floatingPos.left}px`,
              }}
              className="tactile-btn-primary absolute z-20 inline-flex -translate-x-1/2 items-center gap-1.5 !rounded-full px-3.5 py-1.5 text-xs font-bold shadow-lg"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {lang === 'id' ? 'Jelaskan AI' : 'Explain AI'}
            </button>
          )}

          <p
            onMouseUp={handleTextSelect}
            onTouchEnd={handleTextSelect}
            onKeyUp={handleTextSelect}
            className="max-h-48 cursor-text select-text overflow-y-auto whitespace-pre-line rounded-xl bg-slate-50/80 p-3.5 text-xs leading-relaxed text-slate-700 selection:bg-blue-100 selection:text-blue-950 sm:text-sm"
          >
            {rawText || `Slide ${slideNumber}`}
          </p>
        </div>
      )}
    </div>
  );
}
