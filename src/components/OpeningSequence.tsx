import { useCallback, useEffect, useState } from 'react';
import { ArrowRight } from '@phosphor-icons/react';

interface OpeningSequenceProps {
  onComplete: () => void;
}

export function OpeningSequence({ onComplete }: OpeningSequenceProps) {
  const [exiting, setExiting] = useState(false);

  const handleEnter = useCallback(() => {
    if (exiting) return;
    setExiting(true);
    window.setTimeout(onComplete, 320);
  }, [exiting, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleEnter();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEnter]);

  return (
    <div
      className={`bg-dot-grid fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-primary)] select-none transition-all duration-300 ${
        exiting ? 'scale-[1.02] opacity-0' : 'scale-100 opacity-100'
      }`}
    >
      <div className="flex flex-col items-center">
        {/* Beat 1 -> Beat 2: Single node fades in close-up, zooms out as tilted orbit draws into exact Orbital Apex Glyph */}
        <div className="intro-camera-zoom flex h-24 w-24 items-center justify-center">
          <svg
            width="84"
            height="84"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="overflow-visible"
          >
            <ellipse
              cx="12"
              cy="12.5"
              rx="9.25"
              ry="5.25"
              transform="rotate(-28 12 12.5)"
              stroke="currentColor"
              strokeWidth="1.5"
              className="intro-orbit-draw"
            />
            <circle
              cx="16.4"
              cy="6.3"
              r="2.6"
              fill="currentColor"
              className="intro-node-fade"
            />
          </svg>
        </div>

        {/* Beat 3: // apOgee wordmark fades in */}
        <h1 className="intro-wordmark-in font-heading mt-3 text-3xl font-bold tracking-tight">
          // apOgee
        </h1>

        {/* Beat 4: Ultra-minimal Start Observing CTA */}
        <button
          type="button"
          onClick={handleEnter}
          className="intro-cta-in mono-cta-sheen group font-mono-data mt-7 flex items-center gap-2 rounded border border-[var(--border-strong)] bg-[var(--surface-tile)] px-5 py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-box)]"
        >
          <span>Start Observing</span>
          <ArrowRight
            size={13}
            className="transition-transform duration-150 group-hover:translate-x-0.5"
          />
        </button>
      </div>
    </div>
  );
}
