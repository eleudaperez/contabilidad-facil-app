/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Safely parses any value into a finite number, preventing NaN or Infinity propagation.
 */
export function safeNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

/**
 * Safely parses a number and clamps it to >= 0.
 */
export function safePositive(value: unknown, fallback = 0): number {
  const num = safeNumber(value, fallback);
  return num >= 0 ? num : fallback;
}

/**
 * Performs safe division returning fallback when denominator is 0, NaN, or non-finite.
 */
export function safeDivide(numerator: unknown, denominator: unknown, fallback = 0): number {
  const num = safeNumber(numerator, 0);
  const den = safeNumber(denominator, 0);
  if (den === 0 || !Number.isFinite(den)) return fallback;
  const result = num / den;
  return Number.isFinite(result) ? result : fallback;
}

/**
 * Rounds a number cleanly to 2 decimals with finite guard.
 */
export function round2Safe(value: unknown): number {
  const num = safeNumber(value, 0);
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  return Number.isFinite(rounded) ? rounded : 0;
}

/**
 * Validates and normalizes an ISO date string (YYYY-MM-DD), falling back safely without throwing RangeError.
 */
export function safeDateStr(raw?: string | Date | null, fallbackToToday = true): string {
  const todayIso = new Date().toISOString().split('T')[0];
  if (!raw) return fallbackToToday ? todayIso : '';
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? (fallbackToToday ? todayIso : '') : raw.toISOString().split('T')[0];
  }
  const str = String(raw).trim();
  if (!str) return fallbackToToday ? todayIso : '';
  // Fast path for valid YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = new Date(`${str}T12:00:00Z`);
    if (!Number.isNaN(d.getTime())) return str;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().split('T')[0];
  }
  return fallbackToToday ? todayIso : '';
}

/**
 * Safely parses a fiscal period string ("YYYY-MM") and returns normalized year, month (1..12), and periodStr.
 */
export function safeFiscalPeriod(period?: string | null): {
  year: number;
  month: number;
  periodStr: string;
} {
  const now = new Date();
  const fallbackYear = now.getFullYear();
  const fallbackMonth = now.getMonth() + 1;

  if (period && typeof period === 'string') {
    const parts = period.trim().split('-');
    const y = parseInt(parts[0] || '', 10);
    const m = parseInt(parts[1] || '', 10);
    if (Number.isFinite(y) && y >= 2000 && y <= 2100 && Number.isFinite(m) && m >= 1 && m <= 12) {
      return {
        year: y,
        month: m,
        periodStr: `${y}-${String(m).padStart(2, '0')}`,
      };
    }
  }

  return {
    year: fallbackYear,
    month: fallbackMonth,
    periodStr: `${fallbackYear}-${String(fallbackMonth).padStart(2, '0')}`,
  };
}

/**
 * Computes the true last calendar day of a given year & month (1..12) safely as YYYY-MM-DD.
 */
export function getMonthEndDateStr(year: number, month: number): string {
  const safeY = Number.isFinite(year) && year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
  const safeM = Number.isFinite(month) && month >= 1 && month <= 12 ? month : new Date().getMonth() + 1;
  const lastDay = new Date(safeY, safeM, 0).getDate();
  return `${safeY}-${String(safeM).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

/**
 * Safely copies text to the clipboard with fallback for restricted iFrame or HTTP environments.
 */
export async function safeCopyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (typeof navigator !== 'undefined' && navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    }
  } catch {
    return false;
  }
  return false;
}
