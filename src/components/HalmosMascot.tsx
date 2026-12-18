import React from 'react';

/**
 * Authentic Wooden QED Rubber-Stamp Halmos icon (cedar handle, hand-inked cahier body,
 * terracotta rubber-stamp sole, round wire spectacles) — matches the live map companion 1:1.
 */
export const HalmosMascotSvg: React.FC<{
  size?: number;
  withLabel?: boolean;
  className?: string;
}> = ({ size = 44, withLabel = false, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="20 -18 160 206"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {withLabel && (
      <text
        x="100"
        y="-4"
        textAnchor="middle"
        fontSize="24"
        fontWeight="800"
        fill="#B83B28"
        fontFamily="JetBrains Mono, IBM Plex Mono, monospace"
      >
        QED
      </text>
    )}
    {/* Tucked yellow school pencil */}
    <g transform="translate(152 46) rotate(28)">
      <rect x="-5" y="-44" width="10" height="54" rx="1.5" fill="#E8C252" stroke="#231F1B" strokeWidth="3.2" />
      <rect x="-5" y="-54" width="10" height="11" rx="2" fill="#D98B80" stroke="#231F1B" strokeWidth="3" />
      <polygon points="-5,10 5,10 0,22" fill="#F2DEC0" stroke="#231F1B" strokeWidth="3" />
      <polygon points="-2,17 2,17 0,22" fill="#231F1B" />
    </g>
    {/* Carved cedar-wood stamp handle */}
    <path
      d="M84 44 C82 22 72 18 76 10 C82 2 118 2 124 10 C128 18 118 22 116 44 Z"
      fill="#C78A52"
      stroke="#231F1B"
      strokeWidth="6"
      strokeLinejoin="round"
    />
    <path d="M86 12 Q100 7 114 12" fill="none" stroke="#ECC396" strokeWidth="3.5" strokeLinecap="round" />
    {/* Hand-inked square cahier body */}
    <path
      d="M40 50 C44 43 156 42 161 50 C166 64 165 138 159 152 C152 157 48 158 41 151 C35 136 35 64 40 50 Z"
      fill="#FCF9F0"
      stroke="#231F1B"
      strokeWidth="6.5"
      strokeLinejoin="round"
    />
    {/* Terracotta rubber-stamp sole */}
    <path
      d="M36 151 L164 151 L167 171 C167 177 161 179 154 179 L46 179 C39 179 33 177 33 171 Z"
      fill="#B83B28"
      stroke="#231F1B"
      strokeWidth="6"
      strokeLinejoin="round"
    />
    <line x1="44" y1="165" x2="156" y2="165" stroke="#FCF9F0" strokeOpacity="0.38" strokeWidth="3" strokeLinecap="round" />
    {/* Round wire spectacles */}
    <circle cx="77" cy="95" r="20" fill="#FFFFFF" stroke="#231F1B" strokeWidth="5.5" />
    <circle cx="123" cy="95" r="20" fill="#FFFFFF" stroke="#231F1B" strokeWidth="5.5" />
    <path d="M97 95 Q100 90 103 95" fill="none" stroke="#231F1B" strokeWidth="4.8" strokeLinecap="round" />
    {/* Ink pupils */}
    <circle cx="78" cy="95" r="6.8" fill="#231F1B" />
    <circle cx="124" cy="95" r="6.8" fill="#231F1B" />
    {/* Friendly smile */}
    <path d="M84 128 Q100 140 116 128" fill="none" stroke="#231F1B" strokeWidth="5" strokeLinecap="round" />
  </svg>
);
