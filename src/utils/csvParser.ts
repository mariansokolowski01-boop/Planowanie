import type { ProductionOrder } from '../types/schedule';
import { parseActualShippingDateCell, parseDateCell } from './dateUtils';

// Exact 0-based CSV column indices from PLAN PRODUKCJI layout:
// C = 2 (Nazwa firmy), D = 3 (Opis), E = 4 (Nr. Zlecenia ST),
// G = 6 (Data wydania dokumentacji), H = 7 (Data Zakończenia),
// L = 11 (masa kg), O = 14 (status),
// R = 17 (wysyłka planowana), S = 18 (wysyłka zrealizowana)
const COL_CLIENT = 2;
const COL_DESCRIPTION = 3;
const COL_ORDER_NO = 4;
const COL_START_DATE = 6;
const COL_END_DATE = 7;
const COL_WEIGHT_KG = 11;
const COL_STATUS = 14;
const COL_SHIPPING_DATE = 17;
const COL_ACTUAL_SHIPPING = 18;

/**
 * RFC 4180 compliant CSV parser supporting multi-line quoted cells and escaped quotes.
 */
export function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const input = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (char === '"') {
        if (next === '"') {
          currentField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (char === '\r') {
      if (next === '\n') i++;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (char === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows;
}

export function normalizeGoogleSheetsUrlClient(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }

  if (parsed.pathname.includes('/spreadsheets/d/e/')) {
    const pubPath = parsed.pathname.replace(/\/pubhtml$/, '/pub');
    const outUrl = new URL(`${parsed.origin}${pubPath}`);
    parsed.searchParams.forEach((value, key) => outUrl.searchParams.set(key, value));
    outUrl.searchParams.set('output', 'csv');
    return outUrl.toString();
  }

  const idMatch = parsed.pathname.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (idMatch && idMatch[1] && idMatch[1] !== 'e') {
    const sheetId = idMatch[1];
    let gid = parsed.searchParams.get('gid');
    if (!gid && parsed.hash) {
      const hashMatch = parsed.hash.match(/gid=([0-9]+)/);
      if (hashMatch && hashMatch[1]) {
        gid = hashMatch[1];
      }
    }

    if (parsed.pathname.endsWith('/pub')) {
      const outUrl = new URL(`${parsed.origin}${parsed.pathname}`);
      parsed.searchParams.forEach((value, key) => outUrl.searchParams.set(key, value));
      outUrl.searchParams.set('output', 'csv');
      if (gid) outUrl.searchParams.set('gid', gid);
      return outUrl.toString();
    }

    const exportUrl = new URL(`https://docs.google.com/spreadsheets/d/${sheetId}/export`);
    exportUrl.searchParams.set('format', 'csv');
    if (gid) exportUrl.searchParams.set('gid', gid);
    return exportUrl.toString();
  }

  return trimmed;
}

function parseWeightKg(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Remove spaces/non-breaking spaces and unit suffixes like "kg", convert comma to dot
  const cleaned = trimmed
    .replace(/\u00a0/g, '')
    .replace(/\s+/g, '')
    .replace(/kg$/i, '')
    .replace(',', '.');

  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return null;
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export function formatWeightKgPL(weightKg: number | null, rawWeight?: string): string {
  if (weightKg === null) {
    return rawWeight && rawWeight.trim() ? rawWeight.trim() : '—';
  }
  const hasDecimals = Math.abs(weightKg - Math.round(weightKg)) > 0.001;
  return `${weightKg.toLocaleString('pl-PL', {
    minimumFractionDigits: hasDecimals ? 1 : 0,
    maximumFractionDigits: 1,
  })} kg`;
}

export function parseProductionOrdersFromCsv(
  csvText: string,
  sourceLabel: 'current' | 'previous',
): ProductionOrder[] {
  const rows = parseCsvRows(csvText);
  const orders: ProductionOrder[] = [];

  for (const row of rows) {
    const orderNo = (row[COL_ORDER_NO] ?? '').trim();
    if (!orderNo) continue;

    // Skip spreadsheet header rows
    const lowerOrderNo = orderNo.toLowerCase();
    const firstCol = (row[0] ?? '').trim().toLowerCase();
    if (
      lowerOrderNo.includes('zlecenia') ||
      lowerOrderNo === 'nr. zlecenia st' ||
      firstCol === 'lp.'
    ) {
      continue;
    }

    const rawStatus = (row[COL_STATUS] ?? '').trim();
    const rawActualShipping = (row[COL_ACTUAL_SHIPPING] ?? '').trim();
    const actualShippingDate = parseActualShippingDateCell(rawActualShipping);
    const hasActualShippingMarker = rawActualShipping.length > 0;

    const lowerStatus = rawStatus.toLowerCase();

    // Keep orders that are active in production, finished (e.g. awaiting shipment), or have col S shipping info
    if (
      lowerStatus !== 'produkcja' &&
      lowerStatus !== 'zakończone' &&
      lowerStatus !== 'zakonczone' &&
      !hasActualShippingMarker
    ) {
      continue;
    }

    const client = (row[COL_CLIENT] ?? '').trim() || '—';
    const description = (row[COL_DESCRIPTION] ?? '').trim();
    const rawStartDate = (row[COL_START_DATE] ?? '').trim();
    const rawEndDate = (row[COL_END_DATE] ?? '').trim();
    const rawWeight = (row[COL_WEIGHT_KG] ?? '').trim();
    const rawShippingDate = (row[COL_SHIPPING_DATE] ?? '').trim();

    orders.push({
      sheetIndex: orders.length,
      orderNo,
      client,
      description,
      startDate: parseDateCell(rawStartDate, 'first'),
      rawStartDate,
      endDate: parseDateCell(rawEndDate, 'last'),
      rawEndDate,
      weightKg: parseWeightKg(rawWeight),
      rawWeight,
      status: rawStatus,
      shippingDate: parseDateCell(rawShippingDate, 'last'),
      rawShippingDate,
      actualShippingDate,
      rawActualShipping,
      hasActualShippingMarker,
      sourceLabel,
    });
  }

  return orders;
}

/**
 * Merges orders from previous and current year sheets preserving sheet order.
 * Deduplicates by `Nr Zlecenia ST` (case/space normalized); current sheet wins on conflict.
 */
export function mergeProductionOrders(
  previousOrders: ProductionOrder[],
  currentOrders: ProductionOrder[],
): ProductionOrder[] {
  const byKey = new Map<string, number>();
  const merged: ProductionOrder[] = [];

  const normalizeKey = (orderNo: string) => orderNo.trim().toLowerCase();

  for (const order of previousOrders) {
    const key = normalizeKey(order.orderNo);
    if (!byKey.has(key)) {
      byKey.set(key, merged.length);
      merged.push(order);
    } else {
      const idx = byKey.get(key)!;
      merged[idx] = order;
    }
  }

  for (const order of currentOrders) {
    const key = normalizeKey(order.orderNo);
    if (!byKey.has(key)) {
      byKey.set(key, merged.length);
      merged.push(order);
    } else {
      const idx = byKey.get(key)!;
      merged[idx] = order;
    }
  }

  // Group split parts (e.g. 268/26 cz.2 right after 268/26) while preserving sheet order
  const getBaseOrderKey = (orderNo: string) =>
    orderNo
      .trim()
      .toLowerCase()
      .replace(/\s*cz\.?\s*\d+.*$/i, '')
      .trim();

  const getPartNumber = (orderNo: string) => {
    const m = orderNo.match(/cz\.?\s*(\d+)/i);
    return m ? Number(m[1]) : 0;
  };

  const firstBaseIndex = new Map<string, number>();
  merged.forEach((order, idx) => {
    const base = getBaseOrderKey(order.orderNo);
    if (!firstBaseIndex.has(base)) {
      firstBaseIndex.set(base, idx);
    }
  });

  const indexed = merged.map((order, idx) => ({ order, idx }));
  indexed.sort((a, b) => {
    const baseA = firstBaseIndex.get(getBaseOrderKey(a.order.orderNo)) ?? a.idx;
    const baseB = firstBaseIndex.get(getBaseOrderKey(b.order.orderNo)) ?? b.idx;
    if (baseA !== baseB) return baseA - baseB;

    const partA = getPartNumber(a.order.orderNo);
    const partB = getPartNumber(b.order.orderNo);
    if (partA !== partB) return partA - partB;

    return a.idx - b.idx;
  });

  return indexed.map((item, idx) => ({ ...item.order, sheetIndex: idx }));
}

/**
 * Natural order-number comparator: year (older first), then main number, then part (cz.X).
 * Example: 100/24 cz.12 < 120/26 cz.1 < 120/26 cz.10 < 202/26 < 001/27
 */
export function compareOrderNo(a: string, b: string): number {
  const parseParts = (val: string) => {
    const trimmed = val.trim();
    const mainMatch = trimmed.match(/^(\d+)\s*\/\s*(\d+)/);
    const num = mainMatch ? Number(mainMatch[1]) : Number.MAX_SAFE_INTEGER;
    let year = mainMatch ? Number(mainMatch[2]) : Number.MAX_SAFE_INTEGER;
    if (year < 100) year += 2000;

    const partMatch = trimmed.match(/cz\.?\s*(\d+)/i);
    const part = partMatch ? Number(partMatch[1]) : 0;

    return { year, num, part, raw: trimmed };
  };

  const pa = parseParts(a);
  const pb = parseParts(b);

  if (pa.year !== pb.year) return pa.year - pb.year;
  if (pa.num !== pb.num) return pa.num - pb.num;
  if (pa.part !== pb.part) return pa.part - pb.part;
  return pa.raw.localeCompare(pb.raw, 'pl', { numeric: true, sensitivity: 'base' });
}

/**
 * Fetches CSV via local Express proxy (/api/csv) to prevent browser CORS issues,
 * with direct browser fetch fallback if proxy is unavailable.
 */
export async function fetchSheetCsv(url: string): Promise<string> {
  const cacheBust = Date.now();
  const proxyEndpoint = `/api/csv?url=${encodeURIComponent(url)}&_t=${cacheBust}`;
  try {
    const proxyRes = await fetch(proxyEndpoint, {
      cache: 'no-store',
      headers: {
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
      },
    });
    if (proxyRes.ok) {
      return await proxyRes.text();
    }
    const contentType = proxyRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await proxyRes.json()) as { error?: string };
      throw new Error(payload.error || `Błąd pobierania danych (HTTP ${proxyRes.status}).`);
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err;
    }
  }

  const directUrl = new URL(normalizeGoogleSheetsUrlClient(url));
  directUrl.searchParams.set('_cb', String(cacheBust));
  const directRes = await fetch(directUrl.toString(), { cache: 'no-store' });
  if (!directRes.ok) {
    throw new Error(`Nie udało się pobrać arkusza CSV (HTTP ${directRes.status}).`);
  }
  return await directRes.text();
}
