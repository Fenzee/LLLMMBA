'use client';

import React from 'react';
import type { VisualScene } from '@/types/echo';

interface CuteSlideIllustrationProps {
  scene?: VisualScene;
  labels?: string[];
  mascotTip?: string;
  className?: string;
}

function MiniBloxy({ x, y, scale = 1, happy = true, surprised = false }: { x: number | string; y: number | string; scale?: number; happy?: boolean; surprised?: boolean }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      {/* Headband */}
      <path d="M12 30 C12 4, 68 4, 68 30" fill="none" stroke="#38BDF8" strokeWidth="5.5" strokeLinecap="round" />
      {/* Top stud */}
      <rect x="29" y="3" width="22" height="8" rx="4" fill="#FACC15" stroke="#334155" strokeWidth="2" />
      {/* Head */}
      <rect x="14" y="10" width="52" height="54" rx="15" fill="#FDE047" stroke="#334155" strokeWidth="2.2" />
      {/* Shine */}
      <rect x="20" y="15" width="14" height="5" rx="2.5" fill="#FEF9C3" />
      {/* Earcups */}
      <rect x="6" y="28" width="10" height="20" rx="5" fill="#38BDF8" stroke="#334155" strokeWidth="2" />
      <rect x="64" y="28" width="10" height="20" rx="5" fill="#38BDF8" stroke="#334155" strokeWidth="2" />
      {/* Eyes */}
      <circle cx="30" cy="34" r="4" fill="#1E293B" />
      <circle cx="50" cy="34" r="4" fill="#1E293B" />
      <circle cx="28.6" cy="32.5" r="1.4" fill="#FFFFFF" />
      <circle cx="48.6" cy="32.5" r="1.4" fill="#FFFFFF" />
      {/* Cheeks */}
      <ellipse cx="23" cy="42" rx="4" ry="2.2" fill="#FB7185" opacity="0.55" />
      <ellipse cx="57" cy="42" rx="4" ry="2.2" fill="#FB7185" opacity="0.55" />
      {/* Mouth */}
      {surprised ? (
        <circle cx="40" cy="47" r="4.5" fill="#FB7185" stroke="#334155" strokeWidth="2" />
      ) : happy ? (
        <path d="M33 44 Q40 52 47 44" fill="none" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
      ) : (
        <line x1="35" y1="46" x2="45" y2="46" stroke="#334155" strokeWidth="2.5" strokeLinecap="round" />
      )}
      {/* Cute Shirt/Body */}
      <rect x="24" y="64" width="32" height="16" rx="8" fill="#2563EB" stroke="#334155" strokeWidth="2" />
    </g>
  );
}

function truncateLabel(text: string | undefined, fallback: string, maxLen = 22): string {
  const clean = (text || fallback).trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

export function CuteSlideIllustration({
  scene = 'concept_intro',
  labels = [],
  mascotTip,
  className = '',
}: CuteSlideIllustrationProps) {
  const l1 = truncateLabel(labels[0], 'Core Idea');
  const l2 = truncateLabel(labels[1], 'Key Mechanism');
  const l3 = truncateLabel(labels[2], 'Outcome');

  return (
    <div className={`flex flex-col items-center justify-between gap-3 ${className}`}>
      <div className="w-full overflow-hidden rounded-2xl border border-slate-200/90 bg-gradient-to-b from-[#F8FAFC] to-white p-3">
        <svg viewBox="0 0 360 220" className="mx-auto h-auto w-full max-w-[360px]" role="img" aria-label={scene}>
          {/* Soft ambient pastel blobs */}
          <circle cx="58" cy="42" r="34" fill="#EFF6FF" />
          <circle cx="305" cy="176" r="40" fill="#ECFDF5" />

          {scene === 'database_tables' && (
            <g>
              {/* Left Table Card */}
              <rect x="24" y="34" width="110" height="86" rx="14" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.2" />
              <rect x="24" y="34" width="110" height="24" rx="12" fill="#DBEAFE" />
              <text x="79" y="50" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E3A8A">{l1}</text>
              <line x1="36" y1="74" x2="122" y2="74" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
              <line x1="36" y1="90" x2="108" y2="90" stroke="#93C5FD" strokeWidth="4" strokeLinecap="round" />
              <line x1="36" y1="106" x2="96" y2="106" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />

              {/* Right Table Card */}
              <rect x="226" y="34" width="110" height="86" rx="14" fill="#FFFFFF" stroke="#10B981" strokeWidth="2.2" />
              <rect x="226" y="34" width="110" height="24" rx="12" fill="#D1FAE5" />
              <text x="281" y="50" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">{l2}</text>
              <line x1="238" y1="74" x2="324" y2="74" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
              <line x1="238" y1="90" x2="310" y2="90" stroke="#6EE7B7" strokeWidth="4" strokeLinecap="round" />
              <line x1="238" y1="106" x2="296" y2="106" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />

              {/* Cute Bridge Link */}
              <path d="M136 77 L224 77" stroke="#F59E0B" strokeWidth="3.5" strokeDasharray="6 4" strokeLinecap="round" />
              <rect x="148" y="64" width="64" height="24" rx="12" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2" />
              <text x="180" y="80" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#92400E">{l3}</text>

              <MiniBloxy x="140" y="128" scale={0.95} />
            </g>
          )}

          {scene === 'compare_vs' && (
            <g>
              {/* Left Pill */}
              <rect x="22" y="36" width="128" height="72" rx="16" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.2" />
              <text x="86" y="64" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2563EB">OPTION A</text>
              <text x="86" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">{l1}</text>

              {/* Right Pill */}
              <rect x="210" y="36" width="128" height="72" rx="16" fill="#ECFDF5" stroke="#10B981" strokeWidth="2.2" />
              <text x="274" y="64" textAnchor="middle" fontSize="10" fontWeight="800" fill="#059669">OPTION B</text>
              <text x="274" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">{l2}</text>

              {/* VS Badge */}
              <circle cx="180" cy="72" r="20" fill="#FDE047" stroke="#334155" strokeWidth="2.2" />
              <text x="180" y="77" textAnchor="middle" fontSize="12" fontWeight="900" fill="#1E293B">VS</text>

              {/* Bottom Takeaway Banner */}
              <rect x="122" y="160" width="206" height="34" rx="14" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.8" />
              <text x="225" y="181" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#334155">{l3}</text>
              <MiniBloxy x="32" y="126" scale={0.95} />
            </g>
          )}

          {scene === 'process_steps' && (
            <g>
              {/* Step 1 */}
              <rect x="24" y="122" width="94" height="58" rx="14" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2" />
              <circle cx="42" cy="138" r="9" fill="#2563EB" />
              <text x="42" y="142" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">1</text>
              <text x="71" y="164" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F172A">{l1}</text>

              {/* Step 2 */}
              <rect x="134" y="82" width="94" height="58" rx="14" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2" />
              <circle cx="152" cy="98" r="9" fill="#F59E0B" />
              <text x="152" y="102" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">2</text>
              <text x="181" y="124" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F172A">{l2}</text>

              {/* Step 3 */}
              <rect x="244" y="40" width="94" height="58" rx="14" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
              <circle cx="262" cy="56" r="9" fill="#10B981" />
              <text x="262" y="60" textAnchor="middle" fontSize="10" fontWeight="800" fill="#FFFFFF">3</text>
              <text x="291" y="82" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0F172A">{l3}</text>

              {/* Upward arrows */}
              <path d="M118 140 Q126 112 132 110" fill="none" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M228 100 Q236 72 242 70" fill="none" stroke="#64748B" strokeWidth="2.2" strokeLinecap="round" />

              <MiniBloxy x="248" y="122" scale={0.92} />
            </g>
          )}

          {scene === 'warning_trap' && (
            <g>
              {/* Cute Warning Triangle */}
              <path d="M180 24 L232 112 L128 112 Z" fill="#FFE4E6" stroke="#E11D48" strokeWidth="2.5" strokeLinejoin="round" />
              <rect x="176" y="54" width="8" height="28" rx="4" fill="#E11D48" />
              <circle cx="180" cy="94" r="5" fill="#E11D48" />

              {/* Left & Right Pitfall tags */}
              <rect x="20" y="132" width="144" height="36" rx="12" fill="#FFF1F2" stroke="#FDA4AF" strokeWidth="1.8" />
              <text x="92" y="154" textAnchor="middle" fontSize="10" fontWeight="700" fill="#9F1239">{l1}</text>

              <rect x="196" y="132" width="144" height="36" rx="12" fill="#ECFDF5" stroke="#6EE7B7" strokeWidth="1.8" />
              <text x="268" y="154" textAnchor="middle" fontSize="10" fontWeight="700" fill="#065F46">{l2}</text>

              <MiniBloxy x="256" y="34" scale={0.85} surprised />
            </g>
          )}

          {scene === 'network_graph' && (
            <g>
              {/* Edges */}
              <line x1="88" y1="66" x2="184" y2="54" stroke="#94A3B8" strokeWidth="2.5" />
              <line x1="88" y1="66" x2="152" y2="148" stroke="#94A3B8" strokeWidth="2.5" />
              <line x1="184" y1="54" x2="278" y2="96" stroke="#2563EB" strokeWidth="3" />
              <line x1="152" y1="148" x2="278" y2="96" stroke="#10B981" strokeWidth="2.5" strokeDasharray="5 4" />

              {/* Nodes */}
              <circle cx="88" cy="66" r="28" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.2" />
              <text x="88" y="70" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E3A8A">{l1.slice(0, 11)}</text>

              <circle cx="184" cy="54" r="26" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="2.2" />
              <text x="184" y="58" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400E">{l2.slice(0, 11)}</text>

              <circle cx="278" cy="96" r="28" fill="#ECFDF5" stroke="#10B981" strokeWidth="2.2" />
              <text x="278" y="100" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065F46">{l3.slice(0, 11)}</text>

              <circle cx="152" cy="148" r="18" fill="#FFFFFF" stroke="#64748B" strokeWidth="2" />
              <MiniBloxy x="22" y="124" scale={0.88} />
            </g>
          )}

          {scene === 'analogy_story' && (
            <g>
              {/* Thought Cloud */}
              <rect x="118" y="28" width="218" height="92" rx="22" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2.2" />
              <circle cx="106" cy="112" r="8" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2" />
              <circle cx="92" cy="126" r="5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.8" />
              <text x="227" y="56" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2563EB">ANALOGY</text>
              <text x="227" y="79" textAnchor="middle" fontSize="11" fontWeight="700" fill="#0F172A">{l1}</text>
              <text x="227" y="101" textAnchor="middle" fontSize="10" fontWeight="600" fill="#475569">{l2}</text>

              {/* Sparkle pill */}
              <rect x="150" y="142" width="160" height="32" rx="16" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.8" />
              <text x="230" y="162" textAnchor="middle" fontSize="10" fontWeight="700" fill="#92400E">✨ {l3}</text>

              <MiniBloxy x="20" y="114" scale={1.02} />
            </g>
          )}

          {scene === 'summary_trophy' && (
            <g>
              {/* Cute Trophy */}
              <path d="M148 40 H212 V78 C212 98 198 110 180 110 C162 110 148 98 148 78 Z" fill="#FDE047" stroke="#D97706" strokeWidth="2.5" />
              <path d="M148 50 C130 50 130 76 148 78" fill="none" stroke="#D97706" strokeWidth="2.5" />
              <path d="M212 50 C230 50 230 76 212 78" fill="none" stroke="#D97706" strokeWidth="2.5" />
              <rect x="173" y="110" width="14" height="18" fill="#F59E0B" />
              <rect x="156" y="128" width="48" height="10" rx="5" fill="#D97706" />
              <text x="180" y="78" textAnchor="middle" fontSize="18">★</text>

              {/* 3 Achievement Badges */}
              <rect x="22" y="154" width="100" height="32" rx="12" fill="#ECFDF5" stroke="#10B981" strokeWidth="1.8" />
              <text x="72" y="174" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#065F46">✓ {l1.slice(0, 13)}</text>

              <rect x="130" y="154" width="100" height="32" rx="12" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.8" />
              <text x="180" y="174" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E3A8A">✓ {l2.slice(0, 13)}</text>

              <rect x="238" y="154" width="100" height="32" rx="12" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.8" />
              <text x="288" y="174" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#92400E">✓ {l3.slice(0, 13)}</text>

              <MiniBloxy x="262" y="42" scale={0.92} />
            </g>
          )}

          {scene === 'concept_intro' && (
            <g>
              {/* Floating Lightbulb */}
              <circle cx="242" cy="64" r="32" fill="#FEF9C3" stroke="#F59E0B" strokeWidth="2.4" />
              <rect x="231" y="96" width="22" height="12" rx="5" fill="#CBD5E1" stroke="#475569" strokeWidth="1.8" />
              <path d="M236 62 Q242 50 248 62" fill="none" stroke="#D97706" strokeWidth="2.5" strokeLinecap="round" />

              {/* Concept Chips */}
              <rect x="138" y="124" width="200" height="32" rx="12" fill="#EFF6FF" stroke="#2563EB" strokeWidth="2" />
              <text x="238" y="144" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#1E3A8A">{l1}</text>

              <rect x="138" y="164" width="200" height="32" rx="12" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
              <text x="238" y="184" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#065F46">{l2}</text>

              {/* Sparkles */}
              <circle cx="192" cy="40" r="4" fill="#38BDF8" />
              <circle cx="294" cy="46" r="5" fill="#FB7185" />
              <circle cx="288" cy="96" r="3.5" fill="#10B981" />

              <MiniBloxy x="34" y="88" scale={1.1} />
            </g>
          )}
        </svg>
      </div>

      {/* Cute Bloxy Memory Tip Pill */}
      {mascotTip && (
        <div className="w-full rounded-2xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-amber-950">
          <span className="mr-1.5 font-extrabold text-amber-700">💡 Bloxy Tip:</span>
          {mascotTip}
        </div>
      )}
    </div>
  );
}
