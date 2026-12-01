import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type {
  ProductionOrder,
  SheetSourcesConfig,
  SyncStatus,
  TimeScaleMode,
} from './types/schedule';
import { getSampleOrders } from './data/sampleData';
import {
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
} as const;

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

function loadInitialConfig(): {
  config: SheetSourcesConfig;
  shouldPromptNewYear: boolean;
  currentYear: number;
  previousSavedYear: number;
} {
  const currentYear = new Date().getFullYear();
  const currentUrl = localStorage.getItem(STORAGE_KEYS.CURRENT_URL) || '';
  const previousUrl = localStorage.getItem(STORAGE_KEYS.PREVIOUS_URL) || '';
  const rawSavedYear = localStorage.getItem(STORAGE_KEYS.SAVED_YEAR);
  const rawUpdatedFor = localStorage.getItem(STORAGE_KEYS.YEAR_UPDATED_FOR);

  const savedYear = rawSavedYear ? Number(rawSavedYear) : null;
  const yearUpdatedFor = rawUpdatedFor ? Number(rawUpdatedFor) : null;

  // Detect calendar year rollover:
  // If user previously ran the app in an earlier year and hasn't added the new year's link yet, prompt!
  const isNewCalendarYear =
    savedYear !== null &&
    !Number.isNaN(savedYear) &&
    currentYear > savedYear &&
    yearUpdatedFor !== currentYear;

  if (savedYear === null) {
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
  }

  return {
    config: {
      currentUrl,
      previousUrl,
      savedYear: savedYear ?? currentYear,
      yearUpdatedFor,
    },
    shouldPromptNewYear: isNewCalendarYear,
    currentYear,
    previousSavedYear: savedYear ?? currentYear,
  };
}

export default function App() {
  const initialRef = useRef(loadInitialConfig());
  const ganttRef = useRef<GanttChartHandle>(null);

  const [config, setConfig] = useState<SheetSourcesConfig>(initialRef.current.config);
  const [orders, setOrders] = useState<ProductionOrder[]>(() => getSampleOrders());
  const [today, setToday] = useState<Date>(() => getTodayMidnight());
  const [searchQuery, setSearchQuery] = useState('');
  const [hiddenOrderNos, setHiddenOrderNos] = useState<string[]>(() => loadHiddenOrders());
  const [showHidden, setShowHidden] = useState(false);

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
  const [newYearPromptMeta, setNewYearPromptMeta] = useState({
    currentYear: initialRef.current.currentYear,
    previousSavedYear: initialRef.current.previousSavedYear,
  });

  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    isSyncing: false,
    lastSyncAt: null,
    error: null,
    isDemoMode: !initialRef.current.config.currentUrl && !initialRef.current.config.previousUrl,
    counts: {
      current: 0,
      previous: 0,
      total: orders.length,
    },
  });

  const lastDateKeyRef = useRef<string>(getLocalDateKey(today));
  const lastSyncTimestampRef = useRef<number>(0);

  const handleTimeModeChange = (mode: TimeScaleMode) => {
    setTimeMode(mode);
    localStorage.setItem(STORAGE_KEYS.TIME_MODE, mode);
  };

  const handleViewScaleChange = (scale: number) => {
    setViewScale(scale);
    localStorage.setItem(STORAGE_KEYS.VIEW_SCALE, String(scale));
  };

  const syncFromSheets = useCallback(
    async (targetConfig: SheetSourcesConfig) => {
      const hasCurrent = targetConfig.currentUrl.trim().length > 0;
      const hasPrevious = targetConfig.previousUrl.trim().length > 0;

      if (!hasCurrent && !hasPrevious) {
        const sample = getSampleOrders();
        setOrders(sample);
        setSyncStatus({
          isSyncing: false,
          lastSyncAt: null,
          error: null,
          isDemoMode: true,
          counts: { current: 0, previous: 0, total: sample.length },
        });
        return;
      }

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
          isDemoMode: false,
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
      }
    },
    [],
  );

  // Initial fetch on mount if URLs exist in localStorage
  useEffect(() => {
    if (config.currentUrl || config.previousUrl) {
      syncFromSheets(config);
    }
    // Only run on mount; subsequent config updates call syncFromSheets directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Check for date rollover, computer wake-up (visibilitychange / focus), and 60s interval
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

        // Also detect calendar year rollover if app stayed open overnight into Jan 1
        if (nextYear > prevYear && config.yearUpdatedFor !== nextYear) {
          setNewYearPromptMeta({
            currentYear: nextYear,
            previousSavedYear: prevYear,
          });
          setShowNewYearModal(true);
        }

        // Day changed (e.g. slept overnight & woke next morning) -> force fresh fetch immediately
        if (config.currentUrl || config.previousUrl) {
          syncFromSheets(config);
        }
        return;
      }

      // On tab focus / wake-up during the same day, refresh if > 60s since last sync
      if (reason === 'wake' && (config.currentUrl || config.previousUrl)) {
        const elapsed = Date.now() - lastSyncTimestampRef.current;
        if (elapsed > 60_000) {
          syncFromSheets(config);
        }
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

  // Close modals on Escape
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

  const handleUseDemoData = () => {
    const currentYear = new Date().getFullYear();
    localStorage.removeItem(STORAGE_KEYS.CURRENT_URL);
    localStorage.removeItem(STORAGE_KEYS.PREVIOUS_URL);
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));

    const nextConfig: SheetSourcesConfig = {
      currentUrl: '',
      previousUrl: '',
      savedYear: currentYear,
      yearUpdatedFor: null,
    };
    setConfig(nextConfig);
    setShowSourcesModal(false);
    syncFromSheets(nextConfig);
  };

  const handleConfirmNewYearUrl = (newCurrentUrl: string) => {
    const currentYear = new Date().getFullYear();
    // Move existing current sheet to previousUrl so year-end orders remain visible
    const rotatedPreviousUrl = config.currentUrl || config.previousUrl;

    localStorage.setItem(STORAGE_KEYS.CURRENT_URL, newCurrentUrl);
    localStorage.setItem(STORAGE_KEYS.PREVIOUS_URL, rotatedPreviousUrl);
    localStorage.setItem(STORAGE_KEYS.SAVED_YEAR, String(currentYear));
    localStorage.setItem(STORAGE_KEYS.YEAR_UPDATED_FOR, String(currentYear));

    const nextConfig: SheetSourcesConfig = {
      currentUrl: newCurrentUrl,
      previousUrl: rotatedPreviousUrl,
      savedYear: currentYear,
      yearUpdatedFor: currentYear,
    };

    setConfig(nextConfig);
    setShowNewYearModal(false);
    syncFromSheets(nextConfig);
  };

  const handleNewYearLater = () => {
    // Keep working on existing sheet; do not mark yearUpdatedFor so next launch reminds again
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

  const activeHiddenCount = useMemo(() => {
    return orders.filter((o) => hiddenOrderSet.has(o.orderNo)).length;
  }, [orders, hiddenOrderSet]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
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
  }, [orders, searchQuery, showHidden, hiddenOrderSet]);

  const overdueCount = useMemo(() => {
    return filteredOrders.filter((o) => o.endDate !== null && diffDays(o.endDate, today) > 0)
      .length;
  }, [filteredOrders, today]);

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
        totalOrders={filteredOrders.length}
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
        orders={filteredOrders}
        today={today}
        timeMode={timeMode}
        viewScale={viewScale}
        searchQuery={searchQuery}
        hiddenOrderSet={hiddenOrderSet}
        onToggleHideOrder={handleToggleHideOrder}
        onClearSearch={() => setSearchQuery('')}
        onOpenSources={() => setShowSourcesModal(true)}
      />

      {showSourcesModal && (
        <SourcesModal
          config={config}
          onSave={handleSaveSources}
          onUseDemoData={handleUseDemoData}
          onClose={() => setShowSourcesModal(false)}
        />
      )}

      {showNewYearModal && (
        <NewYearModal
          currentYear={newYearPromptMeta.currentYear}
          previousSavedYear={newYearPromptMeta.previousSavedYear}
          existingCurrentUrl={config.currentUrl}
          onConfirmNewYearUrl={handleConfirmNewYearUrl}
          onLater={handleNewYearLater}
        />
      )}
    </div>
  );
}
