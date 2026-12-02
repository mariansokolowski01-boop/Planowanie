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

const holidayCache = new Map<number, Map<string, string>>();

function getEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

function getPolishHolidayMap(year: number): Map<string, string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const map = new Map<string, string>();
  const put = (month: number, day: number, name: string) => {
    map.set(getLocalDateKey(new Date(year, month - 1, day)), name);
  };

  // Święta stałe (Ustawa o dniach wolnych od pracy)
  put(1, 1, 'Nowy Rok');
  put(1, 6, 'Święto Trzech Króli');
  put(5, 1, 'Święto Pracy');
  put(5, 3, 'Święto Konstytucji 3 Maja');
  put(8, 15, 'Wniebowzięcie NMP');
  put(11, 1, 'Wszystkich Świętych');
  put(11, 11, 'Narodowe Święto Niepodległości');
  if (year >= 2025) {
    put(12, 24, 'Wigilia Bożego Narodzenia');
  }
  put(12, 25, 'Boże Narodzenie (1. dzień)');
  put(12, 26, 'Boże Narodzenie (2. dzień)');

  // Święta ruchome zależne od Wielkanocy
  const easter = getEasterSunday(year);
  map.set(getLocalDateKey(easter), 'Wielkanoc');
  map.set(getLocalDateKey(addDays(easter, 1)), 'Poniedziałek Wielkanocny');
  map.set(getLocalDateKey(addDays(easter, 49)), 'Zielone Świątki');
  map.set(getLocalDateKey(addDays(easter, 60)), 'Boże Ciało');

  holidayCache.set(year, map);
  return map;
}

export function getPolishHolidayName(date: Date): string | null {
  return getPolishHolidayMap(date.getFullYear()).get(getLocalDateKey(date)) ?? null;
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

/**
 * Parses messy column S ("wysyłka zrealizowana") entries such as:
 * - "26.11.14" / "26.04.23" / "26.10.7" (YY.MM.DD / YY.MM.D)
 * - "2026.02.06" (YYYY.MM.DD)
 * - "28.10.2026" / "26.08.2026" (DD.MM.YYYY)
 * - "15.10.26" (DD.MM.YY)
 * Returns null for text-only values like "Zakończone" or "wysłane".
 */
export function parseActualShippingDateCell(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const matches = trimmed.match(/\d{1,4}[.\-/]\d{1,2}[.\-/]\d{1,4}/g);
  if (!matches || matches.length === 0) return null;

  const lastToken = matches[matches.length - 1].trim();
  const parts = lastToken.split(/[.\-/]/);
  if (parts.length !== 3) return null;

  const [p1Str, p2Str, p3Str] = parts;
  const p1 = Number(p1Str);
  const p2 = Number(p2Str);
  const p3 = Number(p3Str);

  if ([p1, p2, p3].some((n) => Number.isNaN(n))) return null;

  // YYYY.MM.DD
  if (p1Str.length === 4) {
    return buildValidDate(p1, p2, p3);
  }

  // DD.MM.YYYY
  if (p3Str.length === 4) {
    return buildValidDate(p3, p2, p1);
  }

  // 2-digit year formats: distinguish YY.MM.DD (dominant in col S, e.g. 26.10.7, 26.04.23)
  // vs DD.MM.YY (e.g. 15.10.26)
  if (p1 >= 24 && p1 <= 39 && p2 >= 1 && p2 <= 12 && p3 >= 1 && p3 <= 31) {
    return buildValidDate(2000 + p1, p2, p3);
  }

  if (p3 >= 24 && p3 <= 39 && p2 >= 1 && p2 <= 12 && p1 >= 1 && p1 <= 31) {
    return buildValidDate(2000 + p3, p2, p1);
  }

  // Fallback YY.MM.DD if p1 >= 20
  if (p1 >= 20 && p2 >= 1 && p2 <= 12 && p3 >= 1 && p3 <= 31) {
    return buildValidDate(2000 + p1, p2, p3);
  }

  return buildValidDate(2000 + p3, p2, p1);
}

