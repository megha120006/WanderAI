/**
 * Integer-only monetary utilities (1 Rupee = 100 Paise).
 * Zero floating-point arithmetic is used in financial conversions or calculations.
 */

export function parseRupeesStringToPaise(input: string): number | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [rupeePart, paisePart = ''] = trimmed.split('.');
  const rupeesInt = Number.parseInt(rupeePart, 10);
  const paisePadded = paisePart.padEnd(2, '0');
  const paiseInt = Number.parseInt(paisePadded, 10);

  if (!Number.isSafeInteger(rupeesInt) || !Number.isSafeInteger(paiseInt)) {
    return null;
  }
  const total = rupeesInt * 100 + paiseInt;
  return Number.isSafeInteger(total) && total >= 0 ? total : null;
}

export function paiseToRupeesInputString(paise: number): string {
  const safe = Math.max(0, Math.trunc(paise));
  const whole = Math.floor(safe / 100);
  const rem = safe % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, '0')}`;
}

export function formatPaiseToINR(paise: number): string {
  const safe = Math.trunc(paise);
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / 100);
  const rem = abs % 100;
  const formattedWhole = whole.toLocaleString('en-IN');
  const formattedRem = String(rem).padStart(2, '0');
  return `${isNeg ? '-' : ''}₹${formattedWhole}.${formattedRem}`;
}

export function formatPaiseExact(paise: number): string {
  return `${Math.trunc(paise).toLocaleString('en-IN')} paise`;
}

export function formatMinutes(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0 min';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins} min`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!match) return null;
  const hours = Number.parseInt(match[1], 10);
  const mins = Number.parseInt(match[2], 10);
  return hours * 60 + mins;
}

export function minutesToTimeString(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.trunc(totalMinutes)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function countDaysInclusive(startDate: string, endDate: string): number {
  if (!startDate || !endDate || endDate < startDate) return 0;
  const start = new Date(`${startDate}T00:00:00Z`).getTime();
  const end = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 0;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function getDateForTripDay(startDate: string, day: number): string {
  const base = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return startDate;
  base.setUTCDate(base.getUTCDate() + (day - 1));
  return base.toISOString().slice(0, 10);
}

export function formatDisplayDate(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function slugifyOwnerId(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'student-traveler';
}
