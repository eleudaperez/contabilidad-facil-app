/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';

export type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface BrandLogoProps {
  logoUrl?: string | null;
  size?: BrandLogoSize;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, string> = {
  xs: 'w-7 h-7',
  sm: 'w-9 h-9',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

/**
 * Emblema oficial centralizado de CONTABILIDAD FACIL (SVG vectorial puro ASCII).
 * - Badge circular oscuro (#0d0e11) con borde en degradado dorado (#f7da7c -> #d4af37 -> #9c7216)
 * - Balanza superior con simbolo "$" de alta legibilidad
 * - Monograma central "CF" en degradado dorado
 * - Libro abierto en la esquina inferior derecha
 */
export const OFFICIAL_BRAND_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img" aria-label="Logotipo Contabilidad Facil">
  <defs>
    <linearGradient id="cfGold" x1="12%" y1="8%" x2="88%" y2="92%">
      <stop offset="0%" stop-color="#f7da7c"/>
      <stop offset="50%" stop-color="#d4af37"/>
      <stop offset="100%" stop-color="#9c7216"/>
    </linearGradient>
    <linearGradient id="cfGoldBright" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fbe7a2"/>
      <stop offset="55%" stop-color="#e2bd4b"/>
      <stop offset="100%" stop-color="#a87c1a"/>
    </linearGradient>
    <radialGradient id="cfDarkBg" cx="50%" cy="38%" r="65%">
      <stop offset="0%" stop-color="#181a21"/>
      <stop offset="70%" stop-color="#0d0e11"/>
      <stop offset="100%" stop-color="#08090b"/>
    </radialGradient>
  </defs>

  <!-- Circular Dark Badge (#0d0e11) with Gold Rim -->
  <circle cx="64" cy="64" r="61" fill="url(#cfDarkBg)" stroke="url(#cfGold)" stroke-width="4"/>
  <circle cx="64" cy="64" r="55" fill="none" stroke="url(#cfGold)" stroke-width="1.1" stroke-opacity="0.38"/>

  <!-- Top Scale (Balanza) + "$" Crest -->
  <g fill="none" stroke="url(#cfGoldBright)" stroke-linecap="round" stroke-linejoin="round">
    <!-- Top Crown & Pillar -->
    <circle cx="64" cy="18.5" r="9.5" fill="#0d0e11" stroke="url(#cfGoldBright)" stroke-width="2.1"/>
    <text x="64" y="22.8" text-anchor="middle" fill="url(#cfGoldBright)" stroke="none" font-family="Georgia, 'Times New Roman', serif" font-size="13.5" font-weight="900">$</text>
    <line x1="64" y1="28" x2="64" y2="41" stroke-width="2.4"/>
    <path d="M57 41.5 L71 41.5" stroke-width="2.4"/>

    <!-- Scale Beam -->
    <path d="M40 31.5 Q64 28.5 88 31.5" stroke-width="2.3"/>

    <!-- Left Pan -->
    <line x1="41" y1="31.5" x2="35.5" y2="41" stroke-width="1.6"/>
    <line x1="41" y1="31.5" x2="46.5" y2="41" stroke-width="1.6"/>
    <path d="M34 41 Q41 46 48 41 Z" fill="url(#cfGold)" stroke="url(#cfGoldBright)" stroke-width="1.4"/>

    <!-- Right Pan -->
    <line x1="87" y1="31.5" x2="81.5" y2="41" stroke-width="1.6"/>
    <line x1="87" y1="31.5" x2="92.5" y2="41" stroke-width="1.6"/>
    <path d="M80 41 Q87 46 94 41 Z" fill="url(#cfGold)" stroke="url(#cfGoldBright)" stroke-width="1.4"/>
  </g>

  <!-- Central Monogram "CF" in Gold Gradient -->
  <text x="58" y="88" text-anchor="middle" fill="url(#cfGold)" stroke="#f7da7c" stroke-width="0.45" font-family="Cinzel, Georgia, 'Times New Roman', serif" font-size="47" font-weight="800" letter-spacing="-1.5">CF</text>

  <!-- Bottom-Right Open Book (Libro Abierto) -->
  <g transform="translate(74, 78)">
    <!-- Subtle Dark Halo so book stays crisp next to "F" -->
    <path d="M2 8 Q10 2 18 7 Q26 2 34 8 L34 25 Q26 21 18 26 Q10 21 2 25 Z" fill="#0d0e11" stroke="#0d0e11" stroke-width="3.2" stroke-linejoin="round"/>
    <!-- Left & Right Pages -->
    <path d="M3 8.5 Q10.5 3.5 18 8 L18 23.5 Q10.5 19.5 3 23.5 Z" fill="#13151b" stroke="url(#cfGoldBright)" stroke-width="2" stroke-linejoin="round"/>
    <path d="M18 8 Q25.5 3.5 33 8.5 L33 23.5 Q25.5 19.5 18 23.5 Z" fill="#13151b" stroke="url(#cfGoldBright)" stroke-width="2" stroke-linejoin="round"/>
    <!-- Page Lines & Spine -->
    <path d="M6.5 12.5 Q10.5 10.5 14.5 12.2" fill="none" stroke="#f7da7c" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M6.5 16.8 Q10.5 14.8 14.5 16.5" fill="none" stroke="#d4af37" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M21.5 12.2 Q25.5 10.5 29.5 12.5" fill="none" stroke="#f7da7c" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M21.5 16.5 Q25.5 14.8 29.5 16.8" fill="none" stroke="#d4af37" stroke-width="1.3" stroke-linecap="round"/>
    <path d="M1 24.5 Q18 29 35 24.5" fill="none" stroke="url(#cfGold)" stroke-width="2" stroke-linecap="round"/>
  </g>
</svg>`;

const encodeSvgDataUri = (svg: string): string => {
  try {
    if (typeof btoa === 'function') {
      return `data:image/svg+xml;base64,${btoa(svg)}`;
    }
  } catch {
    // Fallback to URL-encoded SVG data URI
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

export const OFFICIAL_BRAND_LOGO_DATA_URI = encodeSvgDataUri(OFFICIAL_BRAND_LOGO_SVG);

export function resolveBrandLogoSrc(company?: { logoUrl?: string } | null): string {
  const custom = company?.logoUrl?.trim();
  return custom ? custom : OFFICIAL_BRAND_LOGO_DATA_URI;
}

export function getAbsoluteLogoUrl(logoUrl?: string | null): string {
  const custom = logoUrl?.trim();
  if (custom) return custom;
  return OFFICIAL_BRAND_LOGO_DATA_URI;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl,
  size = 'md',
  alt = 'Logotipo oficial de Contabilidad Fácil',
  className = '',
}) => {
  const customSrc = logoUrl && logoUrl.trim() ? logoUrl.trim() : '';
  const [customLoadFailed, setCustomLoadFailed] = useState(false);

  useEffect(() => {
    setCustomLoadFailed(false);
  }, [customSrc]);

  const effectiveSrc =
    customSrc && !customLoadFailed ? customSrc : OFFICIAL_BRAND_LOGO_DATA_URI;
  const dims = SIZE_CLASSES[size];

  return (
    <div
      className={`${dims} aspect-square rounded-full bg-[#0d0e11] border border-[#d4af37]/70 shadow-lg shadow-[#d4af37]/15 overflow-hidden flex items-center justify-center shrink-0 ${className}`}
    >
      <img
        src={effectiveSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => {
          if (customSrc && !customLoadFailed) {
            setCustomLoadFailed(true);
          }
        }}
        className={`w-full h-full rounded-full block ${
          customSrc && !customLoadFailed ? 'object-cover' : 'object-contain'
        }`}
      />
    </div>
  );
};
