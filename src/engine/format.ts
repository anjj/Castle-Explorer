/**
 * Pure formatting utilities for compact mobile RPG UI (English).
 */

export function formatNumber(value: number, decimals?: number): string {
  if (!Number.isFinite(value)) return '0';
  const negative = value < 0;
  const abs = Math.abs(value);
  const sign = negative ? '-' : '';

  if (abs < 1_000) {
    if (decimals !== undefined) {
      return `${sign}${abs.toFixed(decimals)}`;
    }
    return `${sign}${Math.round(abs)}`;
  }

  if (abs >= 1e36) {
    return `${sign}${abs.toExponential(2).replace('+', '')}`;
  }

  const units: readonly { threshold: number; suffix: string }[] = [
    { threshold: 1e33, suffix: 'Dc' },
    { threshold: 1e30, suffix: 'No' },
    { threshold: 1e27, suffix: 'Oc' },
    { threshold: 1e24, suffix: 'Sp' },
    { threshold: 1e21, suffix: 'Sx' },
    { threshold: 1e18, suffix: 'Qi' },
    { threshold: 1e15, suffix: 'Qa' },
    { threshold: 1e12, suffix: 'T' },
    { threshold: 1e9, suffix: 'B' },
    { threshold: 1e6, suffix: 'M' },
    { threshold: 1e3, suffix: 'K' },
  ];

  for (const unit of units) {
    if (abs >= unit.threshold) {
      const scaled = abs / unit.threshold;
      const d =
        decimals !== undefined ? decimals : scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
      const formatted = scaled.toFixed(d).replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
      return `${sign}${formatted}${unit.suffix}`;
    }
  }

  return `${sign}${Math.round(abs)}`;
}

/**
 * Formats seconds as MM:SS (e.g. 102 -> "01:42", 180 -> "03:00").
 */
export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats durations compactly for Idle/Offline UI (e.g. "45s", "2m 15s", "4h 12m").
 */
export function formatDurationShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  if (safe < 60) return `${safe}s`;
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
  }
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

/**
 * Formats a decimal fraction as a percentage string (e.g. 0.15 -> "15%").
 */
export function formatPercent(decimalFraction: number, decimals = 0): string {
  if (!Number.isFinite(decimalFraction)) return '0%';
  const pct = decimalFraction * 100;
  const fixed = pct.toFixed(decimals);
  const cleaned = decimals > 0 ? fixed.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1') : fixed;
  return `${cleaned}%`;
}

export function formatSignedDelta(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${formatNumber(rounded)}`;
  if (rounded < 0) return `-${formatNumber(Math.abs(rounded))}`;
  return '0';
}

export function formatMultiplier(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '×1';
  if (value >= 1_000) return `×${formatNumber(value)}`;
  const d = value >= 100 ? 0 : 1;
  const formatted = value.toFixed(d).replace(/\.0+$/, '');
  return `×${formatted}`;
}
