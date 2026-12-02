import { useEffect, useState } from 'react';
import { Calendar, Database, Eye, EyeOff, Minus, Plus, RefreshCw, Search, X } from 'lucide-react';
import type { SyncStatus, TimeScaleMode, TransportRangeMode } from '../types/schedule';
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
  transportRangeMode: TransportRangeMode;
  onTransportRangeModeChange: (mode: TransportRangeMode) => void;
  transportDaysBack: number;
  onTransportDaysBackChange: (days: number) => void;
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
  transportRangeMode,
  onTransportRangeModeChange,
  transportDaysBack,
  onTransportDaysBackChange,
  totalOrders,
  overdueCount,
  hiddenCount,
  showHidden,
  onToggleShowHidden,
  syncStatus,
}: ToolbarProps) {
  const [daysInputValue, setDaysInputValue] = useState<string>(() => String(transportDaysBack));

  useEffect(() => {
    setDaysInputValue(String(transportDaysBack));
  }, [transportDaysBack]);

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
          {overdueCount > 0 && (
            <>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-red-700 font-semibold">
                {overdueCount} po terminie
              </span>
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

        {/* Transport checkbox & contextual sub-filters */}
        <div
          className={`flex items-center gap-2 h-7 px-2 rounded border transition-colors whitespace-nowrap ${
            transportEnabled
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <label className="flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={transportEnabled}
              onChange={onToggleTransport}
              className="w-3.5 h-3.5 rounded-xs accent-emerald-700 cursor-pointer"
            />
            <span>Transport</span>
          </label>

          {transportEnabled && (
            <>
              <span className="text-emerald-300" aria-hidden="true">|</span>

              <label className="flex items-center gap-1 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={transportRangeMode === 'all'}
                  onChange={() => onTransportRangeModeChange('all')}
                  className="w-3 h-3 rounded-xs accent-emerald-700 cursor-pointer"
                />
                <span>Pokaż wszystko</span>
              </label>

              <div className="flex items-center gap-1 text-[11px] font-medium">
                <label className="flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={transportRangeMode === 'days'}
                    onChange={() => onTransportRangeModeChange('days')}
                    className="w-3 h-3 rounded-xs accent-emerald-700 cursor-pointer"
                  />
                  <span>Pokaż z</span>
                </label>
                <input
                  type="number"
                  min={1}
                  max={999}
                  value={daysInputValue}
                  onFocus={() => onTransportRangeModeChange('days')}
                  onChange={(e) => {
                    const val = e.target.value;
                    setDaysInputValue(val);
                    onTransportRangeModeChange('days');
                    const trimmed = val.trim();
                    if (trimmed !== '') {
                      const parsed = Number(trimmed);
                      if (!Number.isNaN(parsed) && parsed >= 1) {
                        onTransportDaysBackChange(Math.min(999, Math.floor(parsed)));
                      }
                    }
                  }}
                  onBlur={() => {
                    const trimmed = daysInputValue.trim();
                    const parsed = Number(trimmed);
                    if (trimmed === '' || Number.isNaN(parsed) || parsed < 1) {
                      setDaysInputValue(String(transportDaysBack));
                    } else {
                      const clamped = Math.min(999, Math.floor(parsed));
                      setDaysInputValue(String(clamped));
                      onTransportDaysBackChange(clamped);
                    }
                  }}
                  aria-label="Liczba dni wstecz dla widoku Transport"
                  className="w-11 h-5 px-1 text-center text-[11px] font-mono-tabular font-semibold bg-white border border-emerald-400 rounded-xs text-slate-900 focus:outline-none focus:border-emerald-700"
                />
                <span>dni</span>
              </div>
            </>
          )}
        </div>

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
    </header>
  );
}
