'use client';

import React, { useEffect, useId, useState } from 'react';
import { usePreferences } from '@/lib/i18n';

interface MermaidDiagramProps {
  code: string;
  className?: string;
}

function normalizeMermaidSyntax(raw: string): string {
  let s = raw
    .replace(/```mermaid/gi, '')
    .replace(/```/g, '')
    .replace(/→/g, '-->')
    .trim();

  if (!s) return '';

  // Prefer vertical flowchart TD so diagrams look crisp inside the 360px right Co-Pilot pane
  if (/^(graph|flowchart)\s+(LR|RL)\b/i.test(s)) {
    s = s.replace(/^(graph|flowchart)\s+(LR|RL)\b/i, 'flowchart TD');
  } else if (!/^(flowchart|graph)\b/i.test(s)) {
    s = `flowchart TD\n${s}`;
  }

  // Fix space-padded pipe labels like `-->| "Bobot 5" |` or `-.->| "Label" |` -> `-->|"Bobot 5"|`
  s = s.replace(/(-->|-.->|==>)\s*\|\s*"?([^"|]+?)"?\s*\|/g, (_, arrow, label) => {
    const clean = String(label).replace(/"/g, "'").trim();
    return `${arrow}|"${clean}"|`;
  });

  // Ensure node bracket labels are cleanly double-quoted
  s = s.replace(/([A-Za-z0-9_]+)\[([^"\]]+)\]/g, (_, id, label) => {
    const safe = String(label).replace(/"/g, "'").replace(/[<>]/g, '').trim();
    return `${id}["${safe}"]`;
  });

  return s;
}

export function MermaidDiagram({ code, className = '' }: MermaidDiagramProps) {
  const rawId = useId().replace(/:/g, '');
  const { calmMode } = usePreferences();
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    async function renderChart() {
      const normalized = normalizeMermaidSyntax(code || '');
      if (!normalized) {
        setSvg('');
        setError(false);
        return;
      }
      try {
        const mermaid = (await import('mermaid')).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          suppressErrorRendering: true,
          theme: 'base',
          themeVariables: calmMode
            ? {
                primaryColor: '#F8FAFC',
                primaryTextColor: '#0F172A',
                primaryBorderColor: '#64748B',
                lineColor: '#475569',
                secondaryColor: '#F1F5F9',
                tertiaryColor: '#F8FAFC',
                fontFamily: 'var(--font-jakarta), Plus Jakarta Sans, sans-serif',
              }
            : {
                primaryColor: '#EFF6FF',
                primaryTextColor: '#0F172A',
                primaryBorderColor: '#2563EB',
                lineColor: '#475569',
                secondaryColor: '#ECFDF5',
                secondaryBorderColor: '#10B981',
                tertiaryColor: '#FEF3C7',
                fontFamily: 'var(--font-jakarta), Plus Jakarta Sans, sans-serif',
              },
        });
        const uniqueId = `echo-mmd-${rawId}-${Math.floor(Math.random() * 100000)}`;
        const rendered = await mermaid.render(uniqueId, normalized);
        if (active) {
          setSvg(rendered.svg);
          setError(false);
        }
      } catch {
        // Fallback: extract quoted node labels into a clean vertical chain so an SVG diagram always renders
        try {
          const labels = Array.from(normalized.matchAll(/\["([^"]+)"\]/g)).map((m) => m[1]);
          if (labels.length >= 2) {
            const mermaid = (await import('mermaid')).default;
            const safeGraph = [
              'flowchart TD',
              ...labels.slice(0, 5).map((lbl, i) => `  N${i}["${lbl.replace(/"/g, "'")}"]`),
              ...labels.slice(0, 4).map((_, i) => `  N${i} --> N${i + 1}`),
            ].join('\n');
            const rendered = await mermaid.render(
              `echo-mmd-fb-${rawId}-${Math.floor(Math.random() * 100000)}`,
              safeGraph
            );
            if (active) {
              setSvg(rendered.svg);
              setError(false);
              return;
            }
          }
        } catch {
          // fall through to code view
        }
        if (active) setError(true);
      }
    }
    renderChart();
    return () => {
      active = false;
    };
  }, [code, calmMode, rawId]);

  if (error || !svg) {
    return (
      <pre
        className={`overflow-x-auto rounded-2xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-600 ${className}`}
      >
        {code}
      </pre>
    );
  }

  return (
    <div
      className={`w-full overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] [&_svg]:mx-auto [&_svg]:max-h-72 [&_svg]:max-w-full ${className}`}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
