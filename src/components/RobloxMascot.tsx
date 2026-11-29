'use client';

import React, { useEffect, useState } from 'react';

interface RobloxMascotProps {
  size?: 'sm' | 'md' | 'lg';
  listening?: boolean;
  speaking?: boolean;
  alert?: boolean;
  className?: string;
}

export function RobloxMascot({
  size = 'md',
  listening = false,
  speaking: speakingProp = false,
  alert = false,
  className = '',
}: RobloxMascotProps) {
  const [globalSpeaking, setGlobalSpeaking] = useState(false);

  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<{ speaking?: boolean }>).detail;
      setGlobalSpeaking(Boolean(detail?.speaking));
    };
    window.addEventListener('echo-tts-state', handler);
    return () => window.removeEventListener('echo-tts-state', handler);
  }, []);

  const isTalking = speakingProp || globalSpeaking;
  const dim =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-16 w-16 sm:h-20 sm:w-20'
        : 'h-12 w-12';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center transition-transform duration-150 ${
        isTalking ? 'animate-mascot-talk' : 'hover:-translate-y-0.5'
      } ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" className={dim} fill="none">
        {/* Soft Headband Arch */}
        <path
          d="M 17 48 C 17 15, 83 15, 83 48"
          stroke="#38BDF8"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        <path
          d="M 17 48 C 17 15, 83 15, 83 48"
          stroke="#334155"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Mini Top Stud */}
        <rect
          x="39"
          y="9"
          width="22"
          height="9"
          rx="4.5"
          fill={alert ? '#FECDD3' : '#FACC15'}
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Modern Rounded Pastel Head */}
        <rect
          x="20"
          y="18"
          width="60"
          height="64"
          rx="20"
          fill={alert ? '#FFE4E6' : '#FDE047'}
          stroke="#334155"
          strokeWidth="2"
        />

        {/* Subtle Top-Left Specular Shine */}
        <rect
          x="27"
          y="23"
          width="17"
          height="5.5"
          rx="2.75"
          fill="#FEF9C3"
          opacity="0.9"
        />

        {/* Sky Blue Headphones Earcups */}
        <rect
          x="10"
          y="38"
          width="12"
          height="26"
          rx="6"
          fill="#38BDF8"
          stroke="#334155"
          strokeWidth="2"
        />
        <rect
          x="13"
          y="43"
          width="3.5"
          height="16"
          rx="1.75"
          fill="#BAE6FD"
        />
        <rect
          x="78"
          y="38"
          width="12"
          height="26"
          rx="6"
          fill="#38BDF8"
          stroke="#334155"
          strokeWidth="2"
        />
        <rect
          x="83.5"
          y="43"
          width="3.5"
          height="16"
          rx="1.75"
          fill="#BAE6FD"
        />

        {/* Expressive Eyes with Catchlights */}
        <circle cx="39" cy="47" r="4.8" fill="#1E293B" />
        <circle cx="61" cy="47" r="4.8" fill="#1E293B" />
        <circle cx="37.4" cy="45.2" r="1.7" fill="#FFFFFF" />
        <circle cx="59.4" cy="45.2" r="1.7" fill="#FFFFFF" />

        {/* Soft Pastel Cheeks */}
        <ellipse cx="30" cy="56" rx="5" ry="2.8" fill="#FDA4AF" opacity="0.7" />
        <ellipse cx="70" cy="56" rx="5" ry="2.8" fill="#FDA4AF" opacity="0.7" />

        {/* Mouth Expression */}
        {isTalking ? (
          <rect
            x="43"
            y="57"
            width="14"
            height="10"
            rx="5"
            fill="#FB7185"
            stroke="#334155"
            strokeWidth="2"
          />
        ) : listening ? (
          <circle
            cx="50"
            cy="61.5"
            r="4"
            fill="#38BDF8"
            stroke="#334155"
            strokeWidth="2"
          />
        ) : (
          <path
            d="M 42 59 Q 50 66.5 58 59"
            stroke="#334155"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}

        {/* Clean Minimal Neck Collar */}
        <rect
          x="36"
          y="82"
          width="28"
          height="9"
          rx="4.5"
          fill="#60A5FA"
          stroke="#334155"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
}
