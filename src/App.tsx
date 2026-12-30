import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import {
  DEFAULT_SHEET_URL,
  type ProductionOrder,
  type SheetSourcesConfig,
  type SortState,
  type SyncStatus,
  type TimeScaleMode,
} from './types/schedule';
import {
  compareOrderNo,
  fetchSheetCsv,
  mergeProductionOrders,
  parseProductionOrdersFromCsv,
} from './utils/csvParser';
import { diffDays, getLocalDateKey, getTodayMidnight } from './utils/dateUtils';
import { Toolbar } from './components/Toolbar';
import { GanttChart } from './components/GanttChart';
import type { GanttChartHandle } from './components/GanttChart';
import { SourcesModal } from './components/SourcesModal';
import { NewYearModal } from './components/NewYearModal';

const STORAGE_KEYS = {
  CURRENT_URL: 'st_gantt_current_sheet_url',
  PREVIOUS_URL: 'st_gantt_previous_sheet_url',
  SAVED_YEAR: 'st_gantt_saved_year',
  YEAR_UPDATED_FOR: 'st_gantt_year_updated_for',
  VIEW_SCALE: 'st_gantt_view_scale',
  TIME_MODE: 'st_gantt_time_mode',
  HIDDEN_ORDERS: 'st_gantt_hidden_orders',
  SORT_STATE: 'st_gantt_sort_state',
  SHOW_WEIGHT_SUMMARY: 'st_gantt_show_weight_summary',
} as const;

const AUTO_SYNC_INTERVAL_MS = 5 * 60_000;

function loadHiddenOrders(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HIDDEN_ORDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function loadSortState(): SortState {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SORT_STATE);
    if (!raw) return { field: 'sheet', direction: 'asc' };
    const parsed = JSON.parse(raw) as Partial<SortState>;
    if (
      (parsed.field === 'sheet' ||
        parsed.field === 'orderNo' ||
        parsed.field === 'client' ||
        parsed.field === 'weight' ||
        parsed.field === 'endDate' ||
        parsed.field === 'shippingDate') &&
      (parsed.direction === 'asc' || parsed.direction === 'desc')
    ) {
      return { field: parsed.field, direction: parsed.direction };
    }
  } catch {
    // ignore invalid JSON
  }
  return { field: 'sheet', direction: 'asc' };
}

function loadInitialConfig(): {
  config: SheetSourcesConfig;
  shouldPromptNewYear: boolean;
  currentYear: number;
} {
  const currentYear = new Date().getFullYear();
  const storedCurrent = localStorage.getItem(STORAGE_KEYS.CURRENT_URL);
  const storedPrevious = localStorage.getItem(STORAGE_KEYS.PREVIOUS_URL);
  const rawSavedYear = localStorage.getItem(STORAGE_KEYS.SAVED_YEAR);
  const rawUpdatedFor = localStorage.getItem(STORAGE_KEYS.YEAR_UPDATED_FOR);

  const savedYear = rawSavedYear ? Number(rawSavedYear) : null;
  let yearUpdatedFor = rawUpdatedFor ? Number(rawUpdatedFor) : null;

  if (storedCurrent === null && storedPrevious === null) {
    localStorage.setItem(STORAGE_KEYS.CURRENT_URL, DEFAULT_SHEET_URL);
    localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, '');
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
    localStorage.setItem(STORAGE_KEYS.YEAR_UPDATED_FOR, String(currentYear));

    return {
      config: {
        currentUrl: DEFAULT_SHEET_URL,
        previousUrl: '',
        savedYear: currentYear,
        yearUpdatedFor: currentYear,
      },
      shouldPromptNewYear: false,
      currentYear,
    };
  }

  let currentUrl = storedCurrent ?? '';
  let previousUrl = storedPrevious ?? '';

  if (savedYear !== null && !Number.isNaN(savedYear) && currentYear > savedYear) {
    if (currentUrl) {
      previousUrl = currentUrl;
      currentUrl = '';
      localStorage.setItem(STORAGE_KEYS.CURRENT_URL, '');
      localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, previousUrl);
    }
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
  } else if (savedYear === null) {
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
  }

  if (yearUpdatedFor !== null && Number.isNaN(yearUpdatedFor)) {
    yearUpdatedFor = null;
  }

  const shouldPromptNewYear = yearUpdatedFor !== currentYear && !currentUrl;

  return {
    config: {
      currentUrl,
      previousUrl,
      savedYear: currentYear,
      yearUpdatedFor,
    },
    shouldPromptNewYear,
    currentYear,
  };
}

export default function App() {
  const initialRef = useRef(loadInitialConfig());
  const ganttRef = useRef<GanttChartHandle>(null);

  const [config, setConfig] = useState<SheetSourcesConfig>(initialRef.current.config);
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [today, setToday] = useState<Date>(() => getTodayMidnight());
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenOrderNos, setHiddenOrderNos] = useState<string[]>(() => loadHiddenOrders());
  const [showHidden, setShowHidden] = useState(false);

  const [transportEnabled, setTransportEnabled] = useState(false);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [showWeightSummary, setShowWeightSummary] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_KEYS.SHOW_WEIGHT_SUMMARY) === 'true';
  });

  const [sortState, setSortState] = useState<SortState>(() => loadSortState());

  const [timeMode, setTimeMode] = useState<TimeScaleMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.TIME_MODE);
    return saved === 'weeks' ? 'weeks' : 'days';
  });

  const [viewScale, setViewScale] = useState<number>(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEYS.VIEW_SCALE));
    return !Number.isNaN(saved) && saved >= 0.65 && saved <= 1.4 ? saved : 1.0;
  });

  const [showSourcesModal, setShowSourcesModal] = useState(false);
  const [showNewYearModal, setShowNewYearModal] = useState(
    initialRef.current.shouldPromptNewYear,
  );
  const [newYearPromptYear, setNewYearPromptYear] = useState(
    initialRef.current.currentYear,
  );

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    isSyncing: Boolean(
      initialRef.current.config.currentUrl || initialRef.current.config.previousUrl,
    ),
    lastSyncAt: null,
    error: null,
    counts: {
      current: 0,
      previous: 0,
      total: 0,
    },
  });

  const lastDateKeyRef = useRef<string>(getLocalDateKey(today));
  const lastSyncTimestampRef = useRef<number>(0);
  const isSyncingRef = useRef<boolean>(false);

  const handleTimeModeChange = (mode: TimeScaleMode) => {
    setTimeMode(mode);
    localStorage.setItem(STORAGE_KEYS.TIME_MODE, mode);
  };

  const handleViewScaleChange = (scale: number) => {
    setViewScale(scale);
    localStorage.setItem(STORAGE_KEYS.VIEW_SCALE, String(scale));
  };

  const handleSortChange = (next: SortState) => {
    setSortState(next);
    localStorage.setItem(STORAGE_KEYS.SORT_STATE, JSON.stringify(next));
  };

  const syncFromSheets = useCallback(async (targetConfig: SheetSourcesConfig) => {
    if (isSyncingRef.current) return;

    const hasCurrent = targetConfig.currentUrl.trim().length > 0;
    const hasPrevious = targetConfig.previousUrl.trim().length > 0;

    if (!hasCurrent && !hasPrevious) {
      setOrders([]);
      setSyncStatus({
        isSyncing: false,
        lastSyncAt: null,
        error: 'Brak skonfigurowanego linku do arkusza Google Sheets.',
        counts: { current: 0, previous: 0, total: 0 },
      });
      return;
    }

    isSyncingRef.current = true;
    lastSyncTimestampRef.current = Date.now();
    setSyncStatus((prev) => ({ ...prev, isSyncing: true, error: null }));

    try {
      const [prevCsv, currCsv] = await Promise.all([
        hasPrevious ? fetchSheetCsv(targetConfig.previousUrl) : Promise.resolve(''),
        hasCurrent ? fetchSheetCsv(targetConfig.currentUrl) : Promise.resolve(''),
      ]);

      const prevOrders = prevCsv ? parseProductionOrdersFromCsv(prevCsv, 'previous') : [];
      const currOrders = currCsv ? parseProductionOrdersFromCsv(currCsv, 'current') : [];
      const merged = mergeProductionOrders(prevOrders, currOrders);

      lastSyncTimestampRef.current = Date.now();
      setOrders(merged);
      setSyncStatus({
        isSyncing: false,
        lastSyncAt: new Date(),
        error: null,
        counts: {
          current: currOrders.length,
          previous: prevOrders.length,
          total: merged.length,
        },
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Nie udało się pobrać danych z arkusza.';
      setSyncStatus((prev) => ({
        ...prev,
        isSyncing: false,
        error: message,
      }));
    } finally {
      isSyncingRef.current = false;
    }
  }, []);

  useEffect(() => {
    syncFromSheets(config);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const checkDateAndWakeUp = (reason: 'interval' | 'wake') => {
      const nowMidnight = getTodayMidnight();
      const nowKey = getLocalDateKey(nowMidnight);
      const dayChanged = nowKey !== lastDateKeyRef.current;

      if (dayChanged) {
        const prevYear = Number(lastDateKeyRef.current.slice(0, 4));
        const nextYear = nowMidnight.getFullYear();
        lastDateKeyRef.current = nowKey;
        setToday(nowMidnight);

        let effectiveConfig = config;

        if (nextYear > prevYear) {
          const rotatedPrevious = config.currentUrl || config.previousUrl;
          const clearedCurrent = config.currentUrl ? '' : config.currentUrl;

          if (config.currentUrl) {
            localStorage.setItem(STORAGE_KEYS.CURRENT_URL, '');
            localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, rotatedPrevious);
          }
          localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(nextYear));

          effectiveConfig = {
            currentUrl: clearedCurrent,
            previousUrl: rotatedPrevious,
            savedYear: nextYear,
            yearUpdatedFor: config.yearUpdatedFor,
          };
          setConfig(effectiveConfig);

          if (config.yearUpdatedFor !== nextYear) {
            setNewYearPromptYear(nextYear);
            setShowNewYearModal(true);
          }
        }

        if (effectiveConfig.currentUrl || effectiveConfig.previousUrl) {
          syncFromSheets(effectiveConfig);
        }
        return;
      }

      const hasSources = Boolean(config.currentUrl || config.previousUrl);
      const elapsed = Date.now() - lastSyncTimestampRef.current;

      if (reason === 'wake' && hasSources && elapsed > 60_000) {
        syncFromSheets(config);
      } else if (reason === 'interval' && hasSources && elapsed >= AUTO_SYNC_INTERVAL_MS) {
        syncFromSheets(config);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDateAndWakeUp('wake');
      }
    };

    const handleFocus = () => {
      checkDateAndWakeUp('wake');
    };

    const intervalId = window.setInterval(() => {
      checkDateAndWakeUp('interval');
    }, 60_000);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [config, syncFromSheets]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSourcesModal(false);
        setShowNewYearModal(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSaveSources = (nextCurrentUrl: string, nextPreviousUrl: string) => {
    const currentYear = new Date().getFullYear();
    localStorage.setItem(STORAGE_KEYS.CURRENT_URL, nextCurrentUrl);
    localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, nextPreviousUrl);
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
    if (nextCurrentUrl) {
      localStorage.setItem(STORAGE_KEYS.YEAR_UPDATED_FOR, String(currentYear));
    }

    const nextConfig: SheetSourcesConfig = {
      currentUrl: nextCurrentUrl,
      previousUrl: nextPreviousUrl,
      savedYear: currentYear,
      yearUpdatedFor: nextCurrentUrl ? currentYear : config.yearUpdatedFor,
    };

    setConfig(nextConfig);
    setShowSourcesModal(false);
    syncFromSheets(nextConfig);
  };

  const handleConfirmNewYearUrl = (newCurrentUrl: string) => {
    const currentYear = new Date().getFullYear();
    const keptPreviousUrl = config.previousUrl || config.currentUrl;

    localStorage.setItem(STORAGE_KEYS.CURRENT_URL, newCurrentUrl);
    localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, keptPreviousUrl);
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
    localStorage.setItem(STORAGE_KEYS.YEAR_UPDATED_FOR, String(currentYear));

    const nextConfig: SheetSourcesConfig = {
      currentUrl: newCurrentUrl,
      previousUrl: keptPreviousUrl,
      savedYear: currentYear,
      yearUpdatedFor: currentYear,
    };

    setConfig(nextConfig);
    setShowNewYearModal(false);
    syncFromSheets(nextConfig);
  };

  const handleNewYearLater = () => {
    setShowNewYearModal(false);
  };

  const hiddenOrderSet = useMemo(() => new Set(hiddenOrderNos), [hiddenOrderNos]);

  const handleToggleHideOrder = useCallback((orderNo: string) => {
    setHiddenOrderNos((prev) => {
      const next = prev.includes(orderNo)
        ? prev.filter((id) => id !== orderNo)
        : [...prev, orderNo];
      localStorage.setItem(STORAGE_KEYS.HIDDEN_ORDERS, JSON.stringify(next));
      if (next.length === 0) {
        setShowHidden(false);
      }
      return next;
    });
  }, []);

  // Orders eligible for current mode:
  // - Classic view (Transport OFF): active "produkcja" orders
  // - Transport view (Transport ON): orders with NO shipping info in col S (active production or finished awaiting shipment)
  const modeOrders = useMemo(() => {
    return orders.filter((o) => {
      const statusLower = o.status.trim().toLowerCase();
      const isProd = statusLower === 'produkcja';
      if (!transportEnabled) {
        return isProd;
      }

      if (o.hasActualShippingMarker) {
        return false;
      }

      return isProd || statusLower === 'zakończone' || statusLower === 'zakonczone';
    });
  }, [orders, transportEnabled]);

  const activeHiddenCount = useMemo(() => {
    return modeOrders.filter((o) => hiddenOrderSet.has(o.orderNo)).length;
  }, [modeOrders, hiddenOrderSet]);

  const baseFilteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modeOrders.filter((o) => {
      if (!showHidden && hiddenOrderSet.has(o.orderNo)) {
        return false;
      }
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        o.client.toLowerCase().includes(q) ||
        o.description.toLowerCase().includes(q)
      );
    });
  }, [modeOrders, searchQuery, showHidden, hiddenOrderSet]);

  const overdueCount = useMemo(() => {
    return baseFilteredOrders.filter(
      (o) =>
        o.status.trim().toLowerCase() === 'produkcja' &&
        o.endDate !== null &&
        diffDays(o.endDate, today) > 0,
    ).length;
  }, [baseFilteredOrders, today]);

  const filteredAndSortedOrders = useMemo(() => {
    const filtered = onlyOverdue
      ? baseFilteredOrders.filter(
          (o) =>
            o.status.trim().toLowerCase() === 'produkcja' &&
            o.endDate !== null &&
            diffDays(o.endDate, today) > 0,
        )
      : baseFilteredOrders;

    if (sortState.field === 'sheet') {
      return filtered;
    }

    const dir = sortState.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortState.field === 'orderNo') {
        return compareOrderNo(a.orderNo, b.orderNo) * dir;
      }
      if (sortState.field === 'client') {
        const cmp = a.client.localeCompare(b.client, 'pl', { sensitivity: 'base' });
        if (cmp !== 0) return cmp * dir;
        return compareOrderNo(a.orderNo, b.orderNo);
      }
      if (sortState.field === 'weight') {
        const wa = a.weightKg;
        const wb = b.weightKg;
        if (wa === null && wb === null) return a.sheetIndex - b.sheetIndex;
        if (wa === null) return 1; // keep missing weights at bottom
        if (wb === null) return -1;
        if (wa !== wb) return (wa - wb) * dir;
        return a.sheetIndex - b.sheetIndex;
      }
      if (sortState.field === 'endDate' || sortState.field === 'shippingDate') {
        const da = sortState.field === 'endDate' ? a.endDate : a.shippingDate;
        const db = sortState.field === 'endDate' ? b.endDate : b.shippingDate;
        if (da === null && db === null) return a.sheetIndex - b.sheetIndex;
        if (da === null) return 1; // keep missing dates at bottom
        if (db === null) return -1;
        const cmp = diffDays(db, da);
        if (cmp !== 0) return cmp * dir;
        return a.sheetIndex - b.sheetIndex;
      }
      return a.sheetIndex - b.sheetIndex;
    });
  }, [baseFilteredOrders, onlyOverdue, today, sortState]);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 text-slate-900">
      <Toolbar
        timeMode={timeMode}
        onTimeModeChange={handleTimeModeChange}
        viewScale={viewScale}
        onViewScaleChange={handleViewScaleChange}
        onScrollToToday={() => ganttRef.current?.scrollToToday()}
        onRefresh={() => syncFromSheets(config)}
        onOpenSources={() => setShowSourcesModal(true)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        transportEnabled={transportEnabled}
        onToggleTransport={() => setTransportEnabled((v) => !v)}
        onlyOverdue={onlyOverdue}
        onToggleOnlyOverdue={() => setOnlyOverdue((v) => !v)}
        showWeightSummary={showWeightSummary}
        onToggleShowWeightSummary={() =>
          setShowWeightSummary((prev) => {
            const next = !prev;
            localStorage.setItem(STORAGE_KEYS.SHOW_WEIGHT_SUMMARY, String(next));
            return next;
          })
        }
        sortState={sortState}
        onSortChange={handleSortChange}
        totalOrders={filteredAndSortedOrders.length}
        overdueCount={overdueCount}
        hiddenCount={activeHiddenCount}
        showHidden={showHidden}
        onToggleShowHidden={() => setShowHidden((v) => !v)}
        syncStatus={syncStatus}
      />

      {syncStatus.error && (
        <div className="bg-red-50 border-b border-red-200 px-3 py-1.5 flex items-center justify-between gap-2 text-xs text-red-800 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
            <span className="truncate font-medium">{syncStatus.error}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowSourcesModal(true)}
              className="underline font-semibold hover:text-red-950 cursor-pointer"
            >
              Sprawdź linki
            </button>
            <button
              type="button"
              onClick={() => setSyncStatus((prev) => ({ ...prev, error: null }))}
              aria-label="Zamknij komunikat błędu"
              className="text-red-600 hover:text-red-900 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <GanttChart
        ref={ganttRef}
        orders={filteredAndSortedOrders}
        today={today}
        timeMode={timeMode}
        viewScale={viewScale}
        searchQuery={searchQuery}
        transportEnabled={transportEnabled}
        onlyOverdue={onlyOverdue}
        showWeightSummary={showWeightSummary}
        sortState={sortState}
        onSortChange={handleSortChange}
        isSyncing={syncStatus.isSyncing}
        hiddenOrderSet={hiddenOrderSet}
        onToggleHideOrder={handleToggleHideOrder}
        onClearSearch={() => setSearchQuery('')}
        onClearOverdue={() => setOnlyOverdue(false)}
        onOpenSources={() => setShowSourcesModal(true)}
      />

      {showSourcesModal && (
        <SourcesModal
          config={config}
          onSave={handleSaveSources}
          onClose={() => setShowSourcesModal(false)}
        />
      )}

      {showNewYearModal && (
        <NewYearModal
          currentYear={newYearPromptYear}
          onConfirmNewYearUrl={handleConfirmNewYearUrl}
          onLater={handleNewYearLater}
        />
      )}
    </div>
  );
}
