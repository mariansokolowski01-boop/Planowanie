import type { ProductionOrder } from '../types/schedule';
import { parseDateCell } from './dateUtils';

// Exact 0-based CSV column indices from PLAN PRODUKCJI layout:
// C = 2 (Nazwa firmy), D = 3 (Opis), E = 4 (Nr. Zlecenia ST),
// G = 6 (Data wydania dokumentacji), H = 7 (Data Zakończenia),
// O = 14 (status), R = 17 (wysyłka planowana)
const COL_CLIENT = 2;
const COL_DESCRIPTION = 3;
const COL_ORDER_NO = 4;
const COL_START_DATE = 6;
const COL_END_DATE = 7;
const COL_STATUS = 14;
const COL_SHIPPING_DATE = 17;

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

export function parseProductionOrdersFromCsv(
  csvText: string,
  sourceLabel: 'current' | 'previous',
): ProductionOrder[] {
  const rows = parseCsvRows(csvText);
  const orders: ProductionOrder[] = [];

  for (const row of rows) {
    const rawStatus = (row[COL_STATUS] ?? '').trim();
    if (rawStatus.toLowerCase() !== 'produkcja') {
      continue;
    }

    const orderNo = (row[COL_ORDER_NO] ?? '').trim();
    if (!orderNo) {
      continue;
    }

    const client = (row[COL_CLIENT] ?? '').trim() || '—';
    const description = (row[COL_DESCRIPTION] ?? '').trim();
    const rawStartDate = (row[COL_START_DATE] ?? '').trim();
    const rawEndDate = (row[COL_END_DATE] ?? '').trim();
    const rawShippingDate = (row[COL_SHIPPING_DATE] ?? '').trim();

    orders.push({
      orderNo,
      client,
      description,
      startDate: parseDateCell(rawStartDate, 'first'),
      rawStartDate,
      endDate: parseDateCell(rawEndDate, 'last'),
      rawEndDate,
      status: rawStatus,
      shippingDate: parseDateCell(rawShippingDate, 'last'),
      rawShippingDate,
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

  return merged;
}

/**
 * Fetches CSV via local Express proxy (/api/csv) to prevent browser CORS issues,
 * with direct browser fetch fallback if proxy is unavailable.
 */
export async function fetchSheetCsv(url: string): Promise<string> {
  const proxyEndpoint = `/api/csv?url=${encodeURIComponent(url)}`;
  try {
    const proxyRes = await fetch(proxyEndpoint, { cache: 'no-store' });
    if (proxyRes.ok) {
      return await proxyRes.text();
    }
    const contentType = proxyRes.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const payload = (await proxyRes.json()) as { error?: string };
      throw new Error(payload.error || `Błąd pobierania danych (HTTP ${proxyRes.status}).`);
    }
  } catch (err) {
    // Re-throw explicit proxy error messages; only fallback to direct fetch on network/404
    if (err instanceof Error && !err.message.includes('Failed to fetch')) {
      throw err;
    }
  }

  const directUrl = normalizeGoogleSheetsUrlClient(url);
  const directRes = await fetch(directUrl, { cache: 'no-store' });
  if (!directRes.ok) {
    throw new Error(`Nie udało się pobrać arkusza CSV (HTTP ${directRes.status}).`);
  }
  return await directRes.text();
}
