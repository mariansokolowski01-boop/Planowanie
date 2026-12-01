const MS_PER_DAY = 86_400_000;

export function getTodayMidnight(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

export function getLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** DST-safe difference in calendar days (target - base) */
export function diffDays(base: Date, target: Date): number {
  const utcBase = Date.UTC(base.getFullYear(), base.getMonth(), base.getDate());
  const utcTarget = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  return Math.round((utcTarget - utcBase) / MS_PER_DAY);
}

export function formatDatePL(date: Date | null): string {
  if (!date) return '—';
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const y = date.getFullYear();
  return `${d}.${m}.${y}`;
}

export function formatShortDatePL(date: Date | null): string {
  if (!date) return '—';
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${d}.${m}`;
}

export function formatTimePL(date: Date | null): string {
  if (!date) return '--:--';
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

const WEEKDAY_SHORT_PL = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'] as const;

export function getWeekdayShortPL(date: Date): string {
  return WEEKDAY_SHORT_PL[date.getDay()];
}

export function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

const MONTHS_PL = [
  'Styczeń',
  'Luty',
  'Marzec',
  'Kwiecień',
  'Maj',
  'Czerwiec',
  'Lipiec',
  'Sierpień',
  'Wrzesień',
  'Październik',
  'Listopad',
  'Grudzień',
] as const;

export function getMonthYearLabelPL(year: number, monthIndex: number): string {
  return `${MONTHS_PL[monthIndex]} ${year}`;
}

/** Returns ISO 8601 week number (1..53) */
export function getISOWeek(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil(((utc.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
}

/** Returns Monday of the ISO week containing `date` */
export function getStartOfISOWeek(date: Date): Date {
  const day = date.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDays(date, diffToMonday);
}

function buildValidDate(year: number, month: number, day: number): Date | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
    return null;
  }
  return d;
}

export function parseSingleDate(token: string): Date | null {
  const clean = token.trim();
  if (!clean) return null;

  // DD.MM.YYYY or DD-MM-YYYY or DD/MM/YYYY
  let m = clean.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/);
  if (m) {
    return buildValidDate(Number(m[3]), Number(m[2]), Number(m[1]));
  }

  // YYYY-MM-DD or YYYY.MM.DD or YYYY/MM/DD
  m = clean.match(/^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})$/);
  if (m) {
    return buildValidDate(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // DD.MM.YY or DD-MM-YY
  m = clean.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2})$/);
  if (m) {
    return buildValidDate(2000 + Number(m[3]), Number(m[2]), Number(m[1]));
  }

  return null;
}

/**
 * Parses cell content that may contain one or multiple dates (e.g. "21.01.2026\n10.02.2026").
 * `pick`: 'first' for start date (G), 'last' for end/shipping dates (H, R).
 */
export function parseDateCell(raw: string, pick: 'first' | 'last' = 'last'): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const direct = parseSingleDate(trimmed);
  if (direct) return direct;

  // Extract date-like substrings across lines or spaces
  const matches = trimmed.match(/\d{1,4}[.\-/]\d{1,2}[.\-/]\d{2,4}/g);
  if (!matches || matches.length === 0) return null;

  const validDates: Date[] = [];
  for (const token of matches) {
    const parsed = parseSingleDate(token);
    if (parsed) validDates.push(parsed);
  }

  if (validDates.length === 0) return null;
  return pick === 'first' ? validDates[0] : validDates[validDates.length - 1];
}
