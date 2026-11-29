'use client';

import React from 'react';
import { usePreferences } from '@/lib/i18n';

export function BionicText({ text, className = '' }: { text: string; className?: string }) {
  const { bionicMode } = usePreferences();

  if (!bionicMode) {
    return <span className={className}>{text}</span>;
  }

  const words = text.split(/(\s+)/);
  return (
    <span className={className}>
      {words.map((token, idx) => {
        if (/^\s+$/.test(token) || token.length < 2) {
          return <React.Fragment key={idx}>{token}</React.Fragment>;
        }
        const boldLen = Math.max(1, Math.ceil(token.length * 0.42));
        return (
          <React.Fragment key={idx}>
            <strong className="font-extrabold text-[#111111]">{token.slice(0, boldLen)}</strong>
            <span className="font-normal text-slate-700">{token.slice(boldLen)}</span>
          </React.Fragment>
        );
      })}
    </span>
  );
}
