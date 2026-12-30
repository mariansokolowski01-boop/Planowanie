import { useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Database,
  Eye,
  EyeOff,
  Minus,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { SortState, SyncStatus, TimeScaleMode } from '../types/schedule';
import { SCALE_PRESETS } from '../types/schedule';
import { formatTimePL } from '../utils/dateUtils';

interface ToolbarProps {
  timeMode: TimeScaleMode;
  onTimeModeChange: (mode: TimeScaleMode) => void;
  viewScale: number;
  onViewScaleChange: (scale: number) => void;
  onScrollToToday: () => void;
  onRefresh: () => void;
  onOpenSources: () => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  transportEnabled: boolean;
  onToggleTransport: () => void;
  onlyOverdue: boolean;
  onToggleOnlyOverdue: () => void;
  showWeightSummary: boolean;
  onToggleShowWeightSummary: () => void;
  sortState: SortState;
  onSortChange: (next: SortState) => void;
  totalOrders: number;
  overdueCount: number;
  hiddenCount: number;
  showHidden: boolean;
  onToggleShowHidden: () => void;
  syncStatus: SyncStatus;
}

export function Toolbar({
  timeMode,
  onTimeModeChange,
  viewScale,
  onViewScaleChange,
  onScrollToToday,
  onRefresh,
  onOpenSources,
  searchQuery,
  onSearchChange,
  transportEnabled,
  onToggleTransport,
  onlyOverdue,
  onToggleOnlyOverdue,
  showWeightSummary,
  onToggleShowWeightSummary,
  sortState,
  onSortChange,
  totalOrders,
  overdueCount,
  hiddenCount,
  showHidden,
  onToggleShowHidden,
  syncStatus,
}: ToolbarProps) {
  const [sortMenuPos, setSortMenuPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    if (!sortMenuPos) return;
    const close = () => setSortMenuPos(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortMenuPos(null);
    };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [sortMenuPos]);

  const openDeadlineSortMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (sortMenuPos) {
      setSortMenuPos(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuW = 240;
    const left = Math.min(
      Math.max(8, rect.left),
      (typeof window !== 'undefined' ? window.innerWidth : 1200) - menuW - 8,
    );
    setSortMenuPos({ left, top: rect.bottom + 4 });
  };

  const deadlineSortLabel =
    sortState.field === 'endDate'
      ? `Koniec (H) ${sortState.direction === 'asc' ? '↑' : '↓'}`
      : sortState.field === 'shippingDate'
        ? `Wysyłka (R) ${sortState.direction === 'asc' ? '↑' : '↓'}`
        : 'Sortuj termin';

  const isDeadlineSortActive =
    sortState.field === 'endDate' || sortState.field === 'shippingDate';
  const stepScale = (delta: number) => {
    const next = Math.min(1.4, Math.max(0.65, Number((viewScale + delta).toFixed(2))));
    onViewScaleChange(next);
  };

  return (
    <header className="h-10 min-h-10 max-h-10 bg-white border-b border-slate-300 px-2.5 flex items-center justify-between gap-2 shrink-0 select-none overflow-x-auto overflow-y-hidden">
      {/* Left: Brand, counts, search & Transport filter */}
      <div className="flex items-center gap-2 shrink-0">
        <h1 className="text-[13px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
          Harmonogram Produkcji
        </h1>

        <span className="text-slate-300" aria-hidden="true">|</span>

        <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular whitespace-nowrap text-slate-600">
          <span>
            <strong className="font-semibold text-slate-900">{totalOrders}</strong> zleceń
          </span>
          {sortState.field !== 'sheet' &&
            sortState.field !== 'endDate' &&
            sortState.field !== 'shippingDate' && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <label
                title="Pokaż lub ukryj podsumowanie wagi (razem na dole lub osobno dla każdego klienta przy sortowaniu wg Nazwy firmy)"
                className={`flex items-center gap-1 h-6 px-1.5 rounded border font-sans font-semibold transition-colors cursor-pointer ${
                  showWeightSummary
                    ? 'bg-blue-50 border-blue-300 text-blue-950'
                    : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  checked={showWeightSummary}
                  onChange={onToggleShowWeightSummary}
                  className="w-3 h-3 rounded-xs accent-blue-700 cursor-pointer"
                />
                <span>Waga</span>
              </label>
            </>
          )}
          {(overdueCount > 0 || onlyOverdue) && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={onToggleOnlyOverdue}
                title={
                  onlyOverdue
                    ? 'Kliknij, aby pokazać wszystkie zlecenia'
                    : 'Kliknij, aby odfiltrować tylko zlecenia po terminie'
                }
                className={`h-6 px-1.5 rounded border font-semibold transition-colors cursor-pointer ${
                  onlyOverdue
                    ? 'bg-red-600 border-red-700 text-white hover:bg-red-700'
                    : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                }`}
              >
                {overdueCount} po terminie
              </button>
            </>
          )}
        </div>

        <div className="relative flex items-center ml-0.5">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Szukaj ST / klienta..."
            aria-label="Szukaj zlecenia ST lub klienta"
            className="h-7 w-36 lg:w-44 pl-7 pr-6 text-xs bg-slate-50 border border-slate-300 rounded text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-500 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Wyczyść wyszukiwanie"
              className="absolute right-1.5 text-slate-400 hover:text-slate-700 p-0.5 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Transport checkbox */}
        <label
          title="Pokaż zlecenia w produkcji i zakończone, które nie mają jeszcze wpisu w kolumnie S (do wysłania)"
          className={`flex items-center gap-1.5 h-7 px-2 rounded border transition-colors whitespace-nowrap text-[11px] font-semibold cursor-pointer ${
            transportEnabled
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <input
            type="checkbox"
            checked={transportEnabled}
            onChange={onToggleTransport}
            className="w-3.5 h-3.5 rounded-xs accent-emerald-700 cursor-pointer"
          />
          <span>Transport</span>
        </label>

        {/* Deadline sorting menu (col. H / col. R) */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={openDeadlineSortMenu}
          title="Sortuj po terminie zakończenia (kol. H) lub wysyłki (kol. R)"
          className={`h-7 px-2 flex items-center gap-1 text-[11px] font-semibold border rounded transition-colors whitespace-nowrap cursor-pointer ${
            isDeadlineSortActive
              ? 'bg-blue-50 border-blue-300 text-blue-900'
              : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
          }`}
        >
          <ArrowUpDown className={`w-3.5 h-3.5 ${isDeadlineSortActive ? 'text-blue-700' : 'text-slate-500'}`} />
          <span>{deadlineSortLabel}</span>
        </button>

        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={onToggleShowHidden}
            title={
              showHidden
                ? 'Ukryj z powrotem odznaczone zlecenia'
                : 'Pokaż ukryte zlecenia, aby móc je odznaczyć'
            }
            className={`h-7 px-2 flex items-center gap-1 text-[11px] font-semibold border rounded transition-colors whitespace-nowrap cursor-pointer ${
              showHidden
                ? 'bg-amber-100 border-amber-400 text-amber-900'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700'
            }`}
          >
            {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Ukryte ({hiddenCount})</span>
          </button>
        )}
      </div>

      {/* Right: Scale, Time mode, Today, Sources, Refresh */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Time axis mode */}
        <div
          className="flex items-center bg-slate-100 border border-slate-300 rounded p-0.5 h-7"
          role="group"
          aria-label="Skala czasu"
        >
          <button
            type="button"
            onClick={() => onTimeModeChange('days')}
            className={`px-2 h-full text-[11px] font-semibold rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
              timeMode === 'days'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dni
          </button>
          <button
            type="button"
            onClick={() => onTimeModeChange('weeks')}
            className={`px-2 h-full text-[11px] font-semibold rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
              timeMode === 'weeks'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tygodnie
          </button>
        </div>

        {/* Today jump button */}
        <button
          type="button"
          onClick={onScrollToToday}
          className="h-7 px-2 flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded transition-colors whitespace-nowrap cursor-pointer"
          title="Przewiń wykres do dzisiejszej daty"
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Dziś</span>
        </button>

        {/* View scale controller */}
        <div
          className="flex items-center bg-slate-100 border border-slate-300 rounded p-0.5 h-7"
          role="group"
          aria-label="Skala widoku"
        >
          <button
            type="button"
            onClick={() => stepScale(-0.05)}
            title="Zmniejsz skalę"
            aria-label="Zmniejsz skalę widoku"
            className="w-6 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded-xs transition-colors cursor-pointer"
          >
            <Minus className="w-3 h-3" />
          </button>
          {SCALE_PRESETS.map((preset) => {
            const active = Math.abs(viewScale - preset) < 0.01;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onViewScaleChange(preset)}
                className={`px-1.5 h-full text-[11px] font-mono-tabular font-medium rounded-xs transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {Math.round(preset * 100)}%
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => stepScale(0.05)}
            title="Zwiększ skalę"
            aria-label="Zwiększ skalę widoku"
            className="w-6 h-full flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white rounded-xs transition-colors cursor-pointer"
          >
            <Plus className="w-3 h-3" />
          </button>
        </div>

        {/* Data sources button */}
        <button
          type="button"
          onClick={onOpenSources}
          className="h-7 px-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded transition-colors whitespace-nowrap cursor-pointer"
        >
          <Database className="w-3.5 h-3.5 text-slate-500" />
          <span>Źródła danych</span>
        </button>

        {/* Refresh button & last sync time */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={syncStatus.isSyncing}
            className="h-7 px-2 flex items-center gap-1 text-[11px] font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncStatus.isSyncing ? 'animate-spin' : ''}`} />
            <span>{syncStatus.isSyncing ? 'Pobieranie...' : 'Aktualizuj'}</span>
          </button>
          <span
            className="text-[11px] font-mono-tabular text-slate-500 whitespace-nowrap"
            title={syncStatus.lastSyncAt ? `Ostatnia synchronizacja: ${formatTimePL(syncStatus.lastSyncAt)}` : 'Synchronizacja'}
          >
            {syncStatus.lastSyncAt ? formatTimePL(syncStatus.lastSyncAt) : '—'}
          </span>
        </div>
      </div>

      {sortMenuPos && (
        <div
          className="fixed z-50 bg-white border border-slate-300 rounded shadow-lg py-1.5 px-2 w-60 text-xs text-slate-800 space-y-1"
          style={{ left: sortMenuPos.left, top: sortMenuPos.top }}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {(
            [
              { label: 'Wg kolejności w arkuszu', field: 'sheet', direction: 'asc' },
              { label: 'Zakończenie (H): najpilniejsze', field: 'endDate', direction: 'asc' },
              { label: 'Zakończenie (H): najpóźniejsze', field: 'endDate', direction: 'desc' },
              { label: 'Wysyłka (R): najpilniejsze', field: 'shippingDate', direction: 'asc' },
              { label: 'Wysyłka (R): najpóźniejsze', field: 'shippingDate', direction: 'desc' },
            ] as const
          ).map((opt) => {
            const checked =
              opt.field === 'sheet'
                ? sortState.field === 'sheet'
                : sortState.field === opt.field && sortState.direction === opt.direction;
            return (
              <label
                key={`${opt.field}-${opt.direction}`}
                className="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-100 cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    onSortChange({ field: opt.field, direction: opt.direction });
                    setSortMenuPos(null);
                  }}
                  className="w-3.5 h-3.5 rounded-xs accent-slate-900 cursor-pointer"
                />
                <span className={checked ? 'font-semibold text-slate-950' : 'text-slate-700'}>
                  {opt.label}
                </span>
              </label>
            );
          })}
        </div>
      )}
    </header>
  );
}
