export type TimeScaleMode = 'days' | 'weeks';

export const SCALE_PRESETS = [0.75, 0.85, 1.0, 1.15] as const;

export const DEFAULT_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1f2-asu4IPQRaHsTB0vTff14_i2pHWK8Z/edit?gid=2039171628#gid=2039171628';

export interface ProductionOrder {
  /** Unikalny identyfikator wiersza (Nr Zlecenia ST) */
  orderNo: string;
  /** Kolumna C: Nazwa firmy */
  client: string;
  /** Kolumna D: Opis */
  description: string;
  /** Kolumna G: Data wydania dokumentacji */
  startDate: Date | null;
  rawStartDate: string;
  /** Kolumna H: Data zakończenia */
  endDate: Date | null;
  rawEndDate: string;
  /** Kolumna O: Status */
  status: string;
  /** Kolumna R: Wysyłka planowana */
  shippingDate: Date | null;
  rawShippingDate: string;
  /** Pochodzenie arkusza (bieżący / poprzedni) */
  sourceLabel: 'current' | 'previous';
}

export interface SheetSourcesConfig {
  currentUrl: string;
  previousUrl: string;
  /** Rok kalendarzowy, dla którego użytkownik ostatnio widział aplikację */
  savedYear: number | null;
  /** Czy w bieżącym nowym roku użytkownik podał już nowy link */
  yearUpdatedFor: number | null;
}

export interface SyncStatus {
  isSyncing: boolean;
  lastSyncAt: Date | null;
  error: string | null;
  counts: {
    current: number;
    previous: number;
    total: number;
  };
}
