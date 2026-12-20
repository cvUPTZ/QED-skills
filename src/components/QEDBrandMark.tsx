import React from 'react';

export type BrandLogoVariant = 'symbol' | 'app-icon' | 'horizontal' | 'vertical' | 'monogram';
export type BrandLogoTone =
  | 'full'
  | 'full-dark'
  | 'accent-tile'
  | 'mono-ink'
  | 'mono-white'
  | 'black';

interface TonePalette {
  tileBg: string | null;
  frame: string;
  halmos: string;
  wordmark: string;
  subtext: string;
  rule: string;
}

const PALETTES: Record<BrandLogoTone, TonePalette> = {
  full: {
    tileBg: null,
    frame: '#0A0E1A',
    halmos: '#E5484D',
    wordmark: '#0A0E1A',
    subtext: '#3B4256',
    rule: '#DED9CE',
  },
  'full-dark': {
    tileBg: null,
    frame: '#F3F4F6',
    halmos: '#FF8A80',
    wordmark: '#F3F4F6',
    subtext: '#9BA5BE',
    rule: '#2A3150',
  },
  'accent-tile': {
    tileBg: '#9B27E0',
    frame: '#FFFDF8',
    halmos: '#E5484D',
    wordmark: '#0A0E1A',
    subtext: '#3B4256',
    rule: '#DED9CE',
  },
  'mono-ink': {
    tileBg: null,
    frame: '#0A0E1A',
    halmos: '#0A0E1A',
    wordmark: '#0A0E1A',
    subtext: '#0A0E1A',
    rule: '#0A0E1A',
  },
  'mono-white': {
    tileBg: null,
    frame: '#FFFFFF',
    halmos: '#FFFFFF',
    wordmark: '#FFFFFF',
    subtext: '#FFFFFF',
    rule: 'rgba(255,255,255,0.45)',
  },
  black: {
    tileBg: null,
    frame: '#000000',
    halmos: '#000000',
    wordmark: '#000000',
    subtext: '#000000',
    rule: '#000000',
  },
};

interface QEDSymbolSvgProps {
  size?: number;
  tone?: BrandLogoTone;
  asTile?: boolean;
  showGrid?: boolean;
  showClearSpace?: boolean;
  className?: string;
}

/**
 * Core 8x8 Swiss-Geometric QED Brand Mark:
 * Open axiomatic Q-frame (units 2..6, stroke 1u = 8px) + solid Halmos proof tombstone (∎)
 * anchored in the lower-right corner (1.5u × 1.5u).
 */
export const QEDSymbolSvg: React.FC<QEDSymbolSvgProps> = ({
  size = 32,
  tone = 'accent-tile',
  asTile = false,
  showGrid = false,
  showClearSpace = false,
  className,
}) => {
  const pal = PALETTES[tone];
  const hasTile = asTile || tone === 'accent-tile';
  const tileFill = pal.tileBg ?? (tone === 'full-dark' ? '#171D2E' : '#FAF8F3');
  const gridLines = [8, 16, 24, 32, 40, 48, 56];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="شعار QED الهندسي"
    >
      {hasTile && (
        <rect
          x="0"
          y="0"
          width="64"
          height="64"
          rx="10"
          fill={tileFill}
          stroke={tone === 'full' ? '#E2DDD2' : undefined}
          strokeWidth={tone === 'full' ? '1.5' : undefined}
        />
      )}

      {/* Optional 1x clear space boundary */}
      {showClearSpace && (
        <rect
          x="8"
          y="8"
          width="48"
          height="48"
          fill="none"
          stroke="#6C22A6"
          strokeWidth="0.9"
          strokeDasharray="3 2"
          opacity="0.7"
        />
      )}

      {/* Optional 8x8 Swiss construction grid */}
      {showGrid && (
        <g stroke="#94A3B8" strokeWidth="0.5" opacity="0.55">
          {gridLines.map((n) => (
            <React.Fragment key={n}>
              <line x1={n} y1="0" x2={n} y2="64" />
              <line x1="0" y1={n} x2="64" y2={n} />
            </React.Fragment>
          ))}
          <line x1="16" y1="16" x2="48" y2="48" stroke="#9B27E0" strokeDasharray="2 2" />
          <circle cx="32" cy="32" r="16" fill="none" stroke="#E5484D" strokeDasharray="2 2" />
        </g>
      )}

      {/* Open Axiomatic Q-Frame */}
      <path d="M16 16H48V38H40V24H24V40H32V48H16Z" fill={pal.frame} />

      {/* Solid Halmos Proof Tombstone (∎) */}
      <rect x="36" y="36" width="12" height="12" rx="2" fill={pal.halmos} />
    </svg>
  );
};

/**
 * QED Design System v2.0 Brand Mark:
 * Spaced bold monospace `QED` + crimson rounded square tombstone `∎` (#E5484D / Dark #FF8A80).
 */
export const QEDMonogramV2: React.FC<{ size?: number; className?: string }> = ({
  size = 16,
  className = '',
}) => (
  <span
    dir="ltr"
    className={`qv2-brand-monogram inline-flex items-center gap-2 select-none ${className}`}
    style={{ fontSize: `${size}px` }}
  >
    <span className="qv2-brand-letters">QED</span>
    <span className="qv2-brand-stamp" aria-hidden="true" />
  </span>
);

interface QEDBrandMarkProps {
  variant?: BrandLogoVariant;
  tone?: BrandLogoTone;
  size?: number;
  showGrid?: boolean;
  showClearSpace?: boolean;
  className?: string;
}

export const QEDBrandMark: React.FC<QEDBrandMarkProps> = ({
  variant = 'horizontal',
  tone = 'full',
  size = 34,
  showGrid = false,
  showClearSpace = false,
  className = '',
}) => {
  const pal = PALETTES[tone];

  if (variant === 'symbol') {
    return (
      <QEDSymbolSvg
        size={size}
        tone={tone}
        asTile={false}
        showGrid={showGrid}
        showClearSpace={showClearSpace}
        className={className}
      />
    );
  }

  if (variant === 'app-icon') {
    return (
      <QEDSymbolSvg
        size={size}
        tone={tone}
        asTile
        showGrid={showGrid}
        showClearSpace={showClearSpace}
        className={className}
      />
    );
  }

  if (variant === 'monogram') {
    return (
      <span
        dir="ltr"
        className={`font-mono-math inline-flex items-center gap-1.5 font-bold tracking-tight ${className}`}
        style={{ color: pal.wordmark }}
      >
        <span style={{ fontSize: `${Math.round(size * 0.56)}px`, lineHeight: 1 }}>QED</span>
        <span
          className="inline-block shrink-0"
          style={{
            width: `${Math.max(8, Math.round(size * 0.28))}px`,
            height: `${Math.max(8, Math.round(size * 0.28))}px`,
            backgroundColor: pal.halmos,
          }}
        />
      </span>
    );
  }

  if (variant === 'vertical') {
    return (
      <div className={`inline-flex flex-col items-center text-center ${className}`}>
        <QEDSymbolSvg
          size={size}
          tone={tone}
          asTile={tone === 'accent-tile'}
          showGrid={showGrid}
          showClearSpace={showClearSpace}
        />
        <div
          dir="ltr"
          className="font-mono-math mt-2.5 text-lg font-bold tracking-[0.14em]"
          style={{ color: pal.wordmark }}
        >
          QED
        </div>
        <div
          className="my-1.5 h-px w-10"
          style={{ backgroundColor: pal.rule }}
        />
        <div className="text-xs font-bold" style={{ color: pal.wordmark }}>
          استوديو الرياضيات
        </div>
        <div className="mt-0.5 text-[10px]" style={{ color: pal.subtext }}>
          المنهاج الجزائري · 1AP–3AS
        </div>
      </div>
    );
  }

  // Default: Horizontal RTL Lockup
  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      <QEDSymbolSvg
        size={size}
        tone={tone === 'full' ? 'accent-tile' : tone}
        asTile={tone === 'full' || tone === 'accent-tile'}
        showGrid={showGrid}
        showClearSpace={showClearSpace}
        className="shrink-0"
      />
      <div className="min-w-0 text-right">
        <div className="flex items-baseline gap-1.5">
          <span
            className="truncate text-sm font-bold leading-tight"
            style={{ color: pal.wordmark }}
          >
            استوديو QED
          </span>
        </div>
        <div className="truncate text-[10.5px] leading-tight" style={{ color: pal.subtext }}>
          المنهاج الجزائري 1AP–3AS
        </div>
      </div>
    </div>
  );
};

/**
 * Generates clean, production-ready standalone SVG markup for direct download.
 */
export function buildQEDLogoSvgString(
  variant: 'symbol' | 'app-icon' | 'horizontal' | 'vertical' | 'monogram',
  tone: BrandLogoTone = 'full'
): string {
  const pal = PALETTES[tone];
  const tileBg = pal.tileBg ?? (tone === 'full-dark' ? '#171D2E' : '#6C22A6');

  if (variant === 'symbol') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" fill="none">
  <title>QED Brand Symbol</title>
  <path d="M16 16H48V38H40V24H24V40H32V48H16Z" fill="${pal.frame}"/>
  <rect x="36" y="36" width="12" height="12" fill="${pal.halmos}"/>
</svg>`;
  }

  if (variant === 'app-icon') {
    const f = tone === 'accent-tile' ? '#FAF8F3' : pal.frame;
    const h = tone === 'accent-tile' ? '#FAF8F3' : pal.halmos;
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512" fill="none">
  <title>QED App Icon</title>
  <rect width="64" height="64" rx="10" fill="${tileBg}"/>
  <path d="M16 16H48V38H40V24H24V40H32V48H16Z" fill="${f}"/>
  <rect x="36" y="36" width="12" height="12" fill="${h}"/>
</svg>`;
  }

  if (variant === 'monogram') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40" width="240" height="80" fill="none">
  <title>QED Monogram</title>
  <text x="12" y="29" font-family="IBM Plex Mono, monospace" font-size="26" font-weight="700" fill="${pal.wordmark}" letter-spacing="2">QED</text>
  <rect x="86" y="14" width="14" height="14" fill="${pal.halmos}"/>
</svg>`;
  }

  if (variant === 'vertical') {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180" width="360" height="360" fill="none">
  <title>QED Vertical Lockup</title>
  <g transform="translate(58 18)">
    <rect width="64" height="64" rx="10" fill="${tone === 'full-dark' ? '#171D2E' : '#6C22A6'}"/>
    <path d="M16 16H48V38H40V24H24V40H32V48H16Z" fill="#FAF8F3"/>
    <rect x="36" y="36" width="12" height="12" fill="#FAF8F3"/>
  </g>
  <text x="90" y="112" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="22" font-weight="700" letter-spacing="4" fill="${pal.wordmark}">QED</text>
  <line x1="65" y1="124" x2="115" y2="124" stroke="${pal.rule}" stroke-width="1"/>
  <text x="90" y="146" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-size="14" font-weight="700" fill="${pal.wordmark}">استوديو الرياضيات</text>
  <text x="90" y="164" text-anchor="middle" font-family="IBM Plex Sans Arabic, sans-serif" font-size="10" fill="${pal.subtext}">المنهاج الجزائري 1AP–3AS</text>
</svg>`;
  }

  // Horizontal lockup
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 280 72" width="560" height="144" fill="none">
  <title>QED Horizontal Lockup</title>
  <g transform="translate(204 4)">
    <rect width="64" height="64" rx="10" fill="${tileBg}"/>
    <path d="M16 16H48V38H40V24H24V40H32V48H16Z" fill="#FAF8F3"/>
    <rect x="36" y="36" width="12" height="12" fill="#FAF8F3"/>
  </g>
  <text x="190" y="34" text-anchor="end" font-family="IBM Plex Sans Arabic, sans-serif" font-size="22" font-weight="700" fill="${pal.wordmark}">استوديو QED</text>
  <text x="190" y="54" text-anchor="end" font-family="IBM Plex Sans Arabic, sans-serif" font-size="12" fill="${pal.subtext}">المنهاج الجزائري للرياضيات · 1AP–3AS</text>
</svg>`;
}
