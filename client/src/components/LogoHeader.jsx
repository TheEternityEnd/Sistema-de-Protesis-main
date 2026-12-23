import React from 'react';
import { useTranslation } from 'react-i18next';

/**
 * LogoHeader – a small reusable component that displays the company logo.
 * It adapts its size based on the supplied `size` prop ("small" for sidebar
 * collapsed view, "large" for full‑width headers). The logo lives in the public
 * folder (`/logo_empresa.jpg`).
 */
export default function LogoHeader({ size = 'large', className = '' }) {
  const { t } = useTranslation();
  const isLarge = size === 'large';
  
  return (
    <div className={`flex items-center justify-center transition-transform hover:scale-105 duration-300 ${className}`}>
      <img
        src="/protesis/CC-Palabras-de-Esperanza-Logo-removebg-preview.png"
        alt={t('branding.logo_alt')}
        className={`
          ${isLarge ? 'h-16 w-auto' : 'h-12 w-12 object-cover rounded-xl shadow-sm'}
          object-contain
        `}
      />
    </div>
  );
}
