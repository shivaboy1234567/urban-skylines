interface TitleOverlayProps {
  hasSave: boolean;
  savedCityName?: string;
  onStart: () => void;
  onNewBlank: () => void;
}

export function TitleOverlay({ hasSave, savedCityName, onStart, onNewBlank }: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-12">
      {/* Subtle scrim on upper-left sky corner for guaranteed WCAG contrast */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 55% at 14% 18%, rgba(16, 24, 34, 0.56) 0%, rgba(16, 24, 34, 0.22) 52%, transparent 100%)',
        }}
      />

      <div className="relative z-10 max-w-md pt-4 md:pt-8">
        {/* Custom inline SVG architectural skyline emblem & lockup */}
        <svg
          viewBox="0 0 360 88"
          className="w-[290px] md:w-[360px] h-auto mb-3"
          role="img"
          aria-label="Urban Skylines"
        >
          {/* Minimal architectural skyline silhouette */}
          <g fill="#e09f3e">
            <rect x="2" y="24" width="12" height="16" rx="1" />
            <rect x="17" y="10" width="14" height="30" rx="1" />
            <polygon points="24,2 21,10 27,10" />
            <rect x="34" y="18" width="11" height="22" rx="1" />
            <rect x="48" y="28" width="16" height="12" rx="1" />
            <rect x="2" y="42" width="66" height="2.5" rx="1" fill="#f4f1ea" opacity="0.9" />
          </g>
          <text
            x="80"
            y="38"
            fill="#f4f1ea"
            fontFamily="Outfit, system-ui, sans-serif"
            fontSize="36"
            fontWeight="700"
            letterSpacing="0.02em"
          >
            URBAN
          </text>
          <text
            x="2"
            y="76"
            fill="#f4f1ea"
            fontFamily="Outfit, system-ui, sans-serif"
            fontSize="36"
            fontWeight="600"
            letterSpacing="0.14em"
          >
            SKYLINES
          </text>
        </svg>

        <p
          className="text-sm md:text-base mb-6 max-w-sm leading-relaxed"
          style={{ color: 'rgba(244, 241, 234, 0.92)', textShadow: '0 1px 4px rgba(10,16,24,0.5)' }}
        >
          Plan the city. Build the systems. Watch it come alive.
        </p>

        <div className="flex flex-wrap items-center gap-3 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="px-7 py-3 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: '#e09f3e',
              color: '#141c26',
              boxShadow: '0 6px 20px rgba(0, 0, 0, 0.28)',
            }}
          >
            {hasSave && savedCityName ? `Resume ${savedCityName}` : 'Enter City'}
          </button>

          <button
            type="button"
            onClick={onNewBlank}
            className="px-5 py-3 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:bg-[#1e2937]"
            style={{
              backgroundColor: 'rgba(18, 25, 34, 0.88)',
              color: '#f4f1ea',
              border: '1px solid rgba(244, 241, 234, 0.25)',
            }}
          >
            New Blank Valley
          </button>
        </div>
      </div>

      {/* Soft bottom scrim for crisp control hint legibility */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 h-20"
        style={{
          background: 'linear-gradient(to top, rgba(14, 20, 28, 0.56) 0%, transparent 100%)',
        }}
      />

      {/* Single flat borderless control hint line in bottom safe margin */}
      <div
        className="relative z-10 text-xs font-medium tracking-wide"
        style={{
          color: 'rgba(244, 241, 234, 0.92)',
          textShadow: '0 1px 3px rgba(10, 16, 24, 0.65)',
        }}
      >
        WASD Pan · Q / E Rotate · Scroll Zoom · Esc Cancel · Enter Start
      </div>
    </div>
  );
}
