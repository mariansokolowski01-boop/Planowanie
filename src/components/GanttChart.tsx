import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useCallback,
  useEffect,
} from 'react';
import { X } from 'lucide-react';
import type { ProductionOrder, TimeScaleMode } from '../types/schedule';
import {
  addDays,
  diffDays,
  formatDatePL,
  formatShortDatePL,
  getISOWeek,
  getMonthYearLabelPL,
  getPolishHolidayName,
  getStartOfISOWeek,
  getWeekdayShortPL,
  isWeekend,
} from '../utils/dateUtils';

export interface GanttChartHandle {
  scrollToToday: () => void;
}

interface GanttChartProps {
  orders: ProductionOrder[];
  today: Date;
  timeMode: TimeScaleMode;
  viewScale: number;
  searchQuery: string;
  isSyncing: boolean;
  hiddenOrderSet: Set<string>;
  onToggleHideOrder: (orderNo: string) => void;
  onClearSearch: () => void;
  onOpenSources: () => void;
}

interface HoveredState {
  order: ProductionOrder;
  x: number;
  y: number;
}

interface MonthSpan {
  key: string;
  label: string;
  daysCount: number;
}

interface WeekSpan {
  key: string;
  isoWeek: number;
  daysCount: number;
  startDate: Date;
  endDate: Date;
}

export const GanttChart = forwardRef<GanttChartHandle, GanttChartProps>(
  function GanttChart(
    {
      orders,
      today,
      timeMode,
      viewScale,
      searchQuery,
      isSyncing,
      hiddenOrderSet,
      onToggleHideOrder,
      onClearSearch,
      onOpenSources,
    },
    ref,
  ) {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const [hovered, setHovered] = useState<HoveredState | null>(null);
    const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
    const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
      typeof window !== 'undefined' ? window.innerWidth < 640 : false,
    );
    const hasAutoCenteredRef = useRef(false);

    useEffect(() => {
      const onResize = () => {
        setIsCompactViewport(window.innerWidth < 640);
      };
      window.addEventListener('resize', onResize);
      return () => window.removeEventListener('resize', onResize);
    }, []);

    // Persistent resizable base column widths (at 100% scale)
    const [stBaseW, setStBaseW] = useState<number>(() => {
      const saved = Number(localStorage.getItem('st_gantt_col_st_width'));
      return !Number.isNaN(saved) && saved >= 65 && saved <= 260 ? saved : 98;
    });
    const [clientBaseW, setClientBaseW] = useState<number>(() => {
      const saved = Number(localStorage.getItem('st_gantt_col_client_width'));
      return !Number.isNaN(saved) && saved >= 90 && saved <= 420 ? saved : 176;
    });
    const [resizingCol, setResizingCol] = useState<'st' | 'client' | null>(null);

    const startColumnResize = (col: 'st' | 'client', e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startBaseW = col === 'st' ? stBaseW : clientBaseW;
      const minW = col === 'st' ? 65 : 90;
      const maxW = col === 'st' ? 260 : 420;
      setResizingCol(col);

      const onPointerMove = (moveEvent: PointerEvent) => {
        const deltaBase = (moveEvent.clientX - startX) / viewScale;
        const nextBase = Math.round(Math.min(maxW, Math.max(minW, startBaseW + deltaBase)));
        if (col === 'st') {
          setStBaseW(nextBase);
        } else {
          setClientBaseW(nextBase);
        }
      };

      const onPointerUp = (upEvent: PointerEvent) => {
        const deltaBase = (upEvent.clientX - startX) / viewScale;
        const finalBase = Math.round(Math.min(maxW, Math.max(minW, startBaseW + deltaBase)));
        localStorage.setItem(
          col === 'st' ? 'st_gantt_col_st_width' : 'st_gantt_col_client_width',
          String(finalBase),
        );
        setResizingCol(null);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      };

      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
    };

    const resetColumnWidth = (col: 'st' | 'client') => {
      if (col === 'st') {
        setStBaseW(98);
        localStorage.setItem('st_gantt_col_st_width', '98');
      } else {
        setClientBaseW(176);
        localStorage.setItem('st_gantt_col_client_width', '176');
      }
    };

    // Scaled geometry metrics (base row height = 27px at 100%)
    const rowHeight = Math.max(18, Math.round(27 * viewScale));
    const fontSize = Math.max(9.5, Number((12 * viewScale).toFixed(1)));
    const smallFontSize = Math.max(8.5, Number((10.5 * viewScale).toFixed(1)));
    const headerRow1H = Math.max(18, Math.round(21 * viewScale));
    const headerRow2H = Math.max(20, Math.round(25 * viewScale));
    const headerTotalH = headerRow1H + headerRow2H;

    // Left sticky column widths (compact automatically on narrow phone screens < 640px)
    const colStW = isCompactViewport
      ? Math.round(Math.min(stBaseW, 74) * viewScale)
      : Math.round(stBaseW * viewScale);
    const colClientW = isCompactViewport
      ? Math.round(Math.min(clientBaseW, 78) * viewScale)
      : Math.round(clientBaseW * viewScale);
    const colHideW = isCompactViewport
      ? Math.round(34 * viewScale)
      : Math.round(46 * viewScale);
    const leftPaneWidth = colStW + colClientW + colHideW;

    // Timeline pixels per calendar day
    const dayPx =
      timeMode === 'days'
        ? Math.max(16, Math.round(28 * viewScale))
        : Math.max(5, Math.round(56 * viewScale) / 7);

    // Compute timeline date boundaries strictly from currently visible orders + today
    const { rangeStart, totalDays, daysList, monthSpans, weekSpans } = useMemo(() => {
      let minDate = addDays(today, -3);
      let maxDate = addDays(today, 14);

      for (const order of orders) {
        const candidates = [order.startDate, order.endDate, order.shippingDate];
        for (const d of candidates) {
          if (!d) continue;
          if (diffDays(minDate, d) < 0) minDate = d;
          if (diffDays(maxDate, d) > 0) maxDate = d;
        }
      }

      let start = addDays(minDate, -2);
      let end = addDays(maxDate, 7);

      if (timeMode === 'weeks') {
        start = getStartOfISOWeek(start);
        const endWeekStart = getStartOfISOWeek(end);
        end = addDays(endWeekStart, 6);
      }

      const count = Math.max(14, diffDays(start, end) + 1);
      const days: Date[] = [];
      for (let i = 0; i < count; i++) {
        days.push(addDays(start, i));
      }

      // Group into month spans for header row 1
      const months: MonthSpan[] = [];
      for (const d of days) {
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const last = months[months.length - 1];
        if (last && last.key === key) {
          last.daysCount += 1;
        } else {
          months.push({
            key,
            label: getMonthYearLabelPL(d.getFullYear(), d.getMonth()),
            daysCount: 1,
          });
        }
      }

      // Group into ISO weeks for week header mode
      const weeks: WeekSpan[] = [];
      for (const d of days) {
        const weekStart = getStartOfISOWeek(d);
        const key = `${weekStart.getFullYear()}-${weekStart.getMonth()}-${weekStart.getDate()}`;
        const last = weeks[weeks.length - 1];
        if (last && last.key === key) {
          last.daysCount += 1;
          last.endDate = d;
        } else {
          weeks.push({
            key,
            isoWeek: getISOWeek(d),
            daysCount: 1,
            startDate: d,
            endDate: d,
          });
        }
      }

      return {
        rangeStart: start,
        totalDays: count,
        daysList: days,
        monthSpans: months,
        weekSpans: weeks,
      };
    }, [orders, today, timeMode]);

    const timelineWidth = totalDays * dayPx;
    const todayDayIndex = diffDays(rangeStart, today);
    // Center of today's column so `today === endDate` stays inside `[start, end+1]` and `today > endDate` crosses past right edge
    const todayLineX = (todayDayIndex + 0.5) * dayPx;

    const scrollToToday = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const visibleTimelineWidth = Math.max(200, el.clientWidth - leftPaneWidth);
      const targetLeft = Math.max(0, todayLineX - visibleTimelineWidth * 0.35);
      el.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }, [leftPaneWidth, todayLineX]);

    useImperativeHandle(ref, () => ({ scrollToToday }), [scrollToToday]);

    // Auto-center near today on initial mount and whenever switching Days / Weeks
    useEffect(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      const visibleTimelineWidth = Math.max(200, el.clientWidth - leftPaneWidth);
      const targetLeft = Math.max(0, todayLineX - visibleTimelineWidth * 0.35);
      el.scrollLeft = targetLeft;
      hasAutoCenteredRef.current = true;
    }, [timeMode]);

    // Ensure initial load centers even if data loads asynchronously right after mount
    useEffect(() => {
      if (!hasAutoCenteredRef.current || orders.length === 0) return;
      const el = scrollContainerRef.current;
      if (!el) return;
      const visibleTimelineWidth = Math.max(200, el.clientWidth - leftPaneWidth);
      const targetLeft = Math.max(0, todayLineX - visibleTimelineWidth * 0.35);
      el.scrollLeft = targetLeft;
      hasAutoCenteredRef.current = false;
    }, [orders.length, leftPaneWidth, todayLineX]);

    const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);

    const handlePointerMove = (order: ProductionOrder, e: React.PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      setHovered({
        order,
        x: e.clientX,
        y: e.clientY,
      });
    };

    const handleRowPointerDown = (e: React.PointerEvent) => {
      pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    };

    const handleRowTap = (order: ProductionOrder, e: React.PointerEvent) => {
      const start = pointerDownPosRef.current;
      pointerDownPosRef.current = null;
      if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 8) {
        return;
      }
      if (e.pointerType === 'touch' || isCompactViewport) {
        setHovered(null);
        setSelectedOrder(order);
      }
    };

    const barHeight = Math.max(12, Math.round(rowHeight * 0.64));
    const diamondSize = Math.max(7, Math.round(9 * viewScale));

    return (
      <div className="relative flex-1 min-h-0 flex flex-col bg-white">
        <div
          ref={scrollContainerRef}
          className="flex-1 min-h-0 overflow-auto gantt-scroll relative"
        >
          <div
            className="relative"
            style={{
              width: leftPaneWidth + timelineWidth,
              minWidth: '100%',
            }}
          >
            {/* STICKY HEADER */}
            <div
              className="sticky top-0 z-30 flex bg-slate-100 border-b border-slate-300 select-none"
              style={{ height: headerTotalH }}
            >
              {/* TOP-LEFT CORNER (sticky both top & left) */}
              <div
                className="sticky left-0 z-40 flex items-stretch shrink-0 bg-slate-100 border-r-2 border-slate-300 font-semibold text-slate-700"
                style={{ width: leftPaneWidth, fontSize: smallFontSize }}
              >
                <div
                  className="relative px-2 flex items-center border-r border-slate-300"
                  style={{ width: colStW }}
                >
                  <span className="truncate">Nr Zlecenia ST</span>
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Zmień szerokość kolumny Nr Zlecenia ST"
                    title="Przeciągnij, aby zmienić szerokość (podwójne kliknięcie resetuje)"
                    onPointerDown={(e) => startColumnResize('st', e)}
                    onDoubleClick={() => resetColumnWidth('st')}
                    className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize translate-x-1/2 z-10 transition-colors ${
                      resizingCol === 'st' ? 'bg-blue-500/70' : 'hover:bg-blue-400/50'
                    }`}
                  />
                </div>
                <div
                  className="relative px-2 flex items-center border-r border-slate-300"
                  style={{ width: colClientW }}
                >
                  <span className="truncate">Nazwa firmy</span>
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Zmień szerokość kolumny Nazwa firmy"
                    title="Przeciągnij, aby zmienić szerokość (podwójne kliknięcie resetuje)"
                    onPointerDown={(e) => startColumnResize('client', e)}
                    onDoubleClick={() => resetColumnWidth('client')}
                    className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize translate-x-1/2 z-10 transition-colors ${
                      resizingCol === 'client' ? 'bg-blue-500/70' : 'hover:bg-blue-400/50'
                    }`}
                  />
                </div>
                <div
                  className="px-1 flex items-center justify-center truncate"
                  style={{ width: colHideW }}
                  title="Zaznacz, aby ukryć zlecenie na wykresie"
                >
                  Ukryj
                </div>
              </div>

              {/* TIMELINE HEADER */}
              <div
                className="relative shrink-0 bg-slate-100"
                style={{ width: timelineWidth, height: headerTotalH }}
              >
                {/* Row 1: Month + Year */}
                <div
                  className="flex border-b border-slate-300"
                  style={{ height: headerRow1H }}
                >
                  {monthSpans.map((m) => (
                    <div
                      key={m.key}
                      className="border-r border-slate-300 px-2 flex items-center font-semibold text-slate-800 whitespace-nowrap overflow-hidden"
                      style={{ width: m.daysCount * dayPx, fontSize: smallFontSize }}
                    >
                      <span className="truncate">{m.label}</span>
                    </div>
                  ))}
                </div>

                {/* Row 2: Days or ISO Weeks */}
                <div className="flex" style={{ height: headerRow2H }}>
                  {timeMode === 'days'
                    ? daysList.map((d, idx) => {
                        const holidayName = getPolishHolidayName(d);
                        const nonWorking = isWeekend(d) || holidayName !== null;
                        const isToday = idx === todayDayIndex;
                        return (
                          <div
                            key={d.getTime()}
                            title={
                              holidayName
                                ? isToday
                                  ? `Dziś · ${holidayName}`
                                  : holidayName
                                : undefined
                            }
                            className={`border-r border-slate-200 flex flex-col items-center justify-center leading-none font-mono-tabular shrink-0 ${
                              isToday
                                ? 'bg-red-100 text-red-800 font-bold'
                                : nonWorking
                                  ? 'bg-slate-200/80 text-slate-500'
                                  : 'bg-slate-50 text-slate-700'
                            }`}
                            style={{ width: dayPx, fontSize: Math.max(8, smallFontSize - 1) }}
                          >
                            <span>{d.getDate()}</span>
                            <span className="opacity-80" style={{ fontSize: Math.max(7.5, smallFontSize - 2) }}>
                              {getWeekdayShortPL(d)}
                            </span>
                          </div>
                        );
                      })
                    : weekSpans.map((w) => {
                        const containsToday =
                          diffDays(w.startDate, today) >= 0 &&
                          diffDays(today, w.endDate) >= 0;
                        return (
                          <div
                            key={w.key}
                            title={`Tydzień ${w.isoWeek}: ${formatShortDatePL(w.startDate)} – ${formatShortDatePL(w.endDate)}`}
                            className={`border-r border-slate-300 flex items-center justify-center font-mono-tabular font-semibold shrink-0 ${
                              containsToday
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-50 text-slate-700'
                            }`}
                            style={{ width: w.daysCount * dayPx, fontSize: smallFontSize }}
                          >
                            W{String(w.isoWeek).padStart(2, '0')}
                          </div>
                        );
                      })}
                </div>

                {/* DZIŚ label on timeline header */}
                {todayDayIndex >= 0 && todayDayIndex < totalDays && (
                  <div
                    className="absolute top-0.5 z-40 pointer-events-none -translate-x-1/2"
                    style={{ left: todayLineX }}
                  >
                    <div className="bg-red-600 text-white font-mono-tabular font-bold px-1.5 py-0.5 rounded-xs shadow-xs whitespace-nowrap leading-none text-[10px]">
                      DZIŚ: {formatDatePL(today)}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* BODY: ROWS + BACKGROUND GRID + TODAY VERTICAL LINE */}
            <div className="relative">
              {/* Background vertical grid, weekend shading, and red TODAY line */}
              <div
                className="absolute top-0 bottom-0 pointer-events-none"
                style={{ left: leftPaneWidth, width: timelineWidth }}
              >
                {timeMode === 'days'
                  ? daysList.map((d, idx) => {
                      const nonWorking = isWeekend(d) || getPolishHolidayName(d) !== null;
                      const isToday = idx === todayDayIndex;
                      return (
                        <div
                          key={d.getTime()}
                          className={`absolute top-0 bottom-0 border-r ${
                            isToday
                              ? 'bg-red-50/45 border-red-200/70'
                              : nonWorking
                                ? 'bg-slate-100/85 border-slate-200/80'
                                : 'border-slate-200/60'
                          }`}
                          style={{ left: idx * dayPx, width: dayPx }}
                        />
                      );
                    })
                  : weekSpans.map((w, idx) => {
                      const offsetDays = diffDays(rangeStart, w.startDate);
                      return (
                        <div
                          key={w.key}
                          className={`absolute top-0 bottom-0 border-r border-slate-200 ${
                            idx % 2 === 1 ? 'bg-slate-50/50' : ''
                          }`}
                          style={{
                            left: offsetDays * dayPx,
                            width: w.daysCount * dayPx,
                          }}
                        />
                      );
                    })}

                {/* Full-height RED vertical line DZIŚ */}
                {todayDayIndex >= 0 && todayDayIndex < totalDays && (
                  <div
                    className="absolute top-0 bottom-0 w-[2px] bg-red-600/90 z-[15]"
                    style={{ left: todayLineX - 1 }}
                  />
                )}
              </div>

              {/* Loading or Empty state */}
              {orders.length === 0 ? (
                isSyncing ? (
                  <div className="py-12 px-6 flex items-center justify-start">
                    <div className="sticky left-6 bg-white border border-slate-200 rounded p-4 text-xs text-slate-600">
                      Pobieranie harmonogramu z Google Sheets...
                    </div>
                  </div>
                ) : (
                  <div className="py-12 px-6 flex items-center justify-start">
                    <div className="sticky left-6 bg-white border border-slate-200 rounded p-4 max-w-md text-xs text-slate-600 space-y-2">
                      <p className="font-semibold text-slate-900">
                        {searchQuery
                          ? `Brak zleceń pasujących do „${searchQuery}”`
                          : 'Brak aktywnych zleceń ze statusem „produkcja”'}
                      </p>
                      <p>
                        {searchQuery
                          ? 'Zmień frazę wyszukiwania lub wyczyść filtr, aby zobaczyć wszystkie zlecenia.'
                          : 'Sprawdź skonfigurowane linki do arkuszy Google Sheets.'}
                      </p>
                      <div className="pt-1 flex gap-2">
                        {searchQuery ? (
                          <button
                            type="button"
                            onClick={onClearSearch}
                            className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded cursor-pointer"
                          >
                            Wyczyść filtr
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={onOpenSources}
                            className="px-3 py-1.5 bg-slate-900 text-white font-semibold rounded cursor-pointer"
                          >
                            Źródła danych
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              ) : (
                orders.map((order, rowIdx) => {
                  const isEven = rowIdx % 2 === 0;
                  const rowBgClass = isEven ? 'bg-white' : 'bg-slate-50';
                  const isHidden = hiddenOrderSet.has(order.orderNo);

                  const hasDates = order.startDate !== null && order.endDate !== null;
                  const isInverted =
                    hasDates && diffDays(order.startDate!, order.endDate!) < 0;

                  const barStart = hasDates
                    ? isInverted
                      ? order.endDate!
                      : order.startDate!
                    : null;
                  const barEnd = hasDates
                    ? isInverted
                      ? order.startDate!
                      : order.endDate!
                    : null;

                  // Deadline color strictly compares today against Data Zakończenia (col. H)
                  const isOverdue =
                    order.endDate !== null && diffDays(order.endDate, today) > 0;

                  const barLeftPx = barStart
                    ? diffDays(rangeStart, barStart) * dayPx
                    : 0;
                  const barWidthPx =
                    barStart && barEnd
                      ? Math.max(dayPx, (diffDays(barStart, barEnd) + 1) * dayPx)
                      : 0;

                  const shippingX = order.shippingDate
                    ? (diffDays(rangeStart, order.shippingDate) + 0.5) * dayPx
                    : null;

                  return (
                    <div
                      key={`${order.sourceLabel}-${order.orderNo}-${rowIdx}`}
                      onPointerDown={handleRowPointerDown}
                      onPointerMove={(e) => handlePointerMove(order, e)}
                      onPointerLeave={() => setHovered(null)}
                      onPointerUp={(e) => handleRowTap(order, e)}
                      className={`group flex items-stretch border-b border-slate-200/90 hover:bg-blue-50/50 transition-colors ${
                        isHidden ? 'opacity-55' : ''
                      }`}
                      style={{ height: rowHeight }}
                    >
                      {/* LEFT STICKY COLUMNS */}
                      <div
                        className={`sticky left-0 z-20 flex items-stretch shrink-0 border-r-2 border-slate-300 ${rowBgClass} group-hover:bg-blue-50 transition-colors`}
                        style={{ width: leftPaneWidth, fontSize }}
                      >
                        {/* Nr Zlecenia ST */}
                        <div
                          className="px-1.5 sm:px-2 flex items-center border-r border-slate-200 font-mono-tabular font-bold text-slate-900 truncate"
                          style={{ width: colStW }}
                        >
                          <span className="truncate">{order.orderNo}</span>
                        </div>

                        {/* Nazwa firmy */}
                        <div
                          className="px-1.5 sm:px-2 flex items-center border-r border-slate-200 text-slate-700 truncate"
                          style={{ width: colClientW }}
                        >
                          <span className="truncate">{order.client}</span>
                        </div>

                        {/* Ukryj zlecenie (checkbox) */}
                        <div
                          className="flex items-center justify-center shrink-0"
                          style={{ width: colHideW }}
                          onPointerMove={(e) => e.stopPropagation()}
                          onPointerUp={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isHidden}
                            onChange={() => onToggleHideOrder(order.orderNo)}
                            aria-label={
                              isHidden
                                ? `Przywróć zlecenie ${order.orderNo}`
                                : `Ukryj zlecenie ${order.orderNo}`
                            }
                            title={
                              isHidden
                                ? 'Odznacz, aby przywrócić zlecenie na wykres'
                                : 'Zaznacz, aby ukryć zlecenie na wykresie'
                            }
                            className="w-3.5 h-3.5 rounded-xs border-slate-400 accent-slate-800 cursor-pointer"
                          />
                        </div>
                      </div>

                      {/* TIMELINE CANVAS FOR THIS ROW */}
                      <div
                        className="relative shrink-0"
                        style={{ width: timelineWidth, height: rowHeight }}
                      >
                        {/* Missing dates badge */}
                        {!hasDates && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 bg-amber-50 border border-amber-300 text-amber-900 rounded-xs font-medium whitespace-nowrap z-10"
                            style={{
                              left: Math.max(8, todayLineX - 80),
                              fontSize: smallFontSize,
                            }}
                          >
                            <span>Brak daty</span>
                            <span className="text-amber-700/80 font-mono-tabular">
                              ({!order.startDate ? 'brak kol. G' : 'brak kol. H'})
                            </span>
                          </div>
                        )}

                        {/* Gantt bar */}
                        {hasDates && (
                          <div
                            className={`absolute top-1/2 -translate-y-1/2 rounded-[2px] border flex items-center px-1.5 overflow-hidden select-none z-10 shadow-2xs ${
                              isOverdue
                                ? 'bg-red-600 border-red-800 text-white'
                                : 'bg-emerald-600 border-emerald-800 text-white'
                            } ${isInverted ? 'bar-inverted-hatch' : ''}`}
                            style={{
                              left: barLeftPx,
                              width: barWidthPx,
                              height: barHeight,
                              fontSize: smallFontSize,
                            }}
                          >
                            <span className="truncate font-semibold leading-none tracking-tight">
                              {isInverted ? '(!) ' : ''}
                              {order.orderNo}
                              {barWidthPx > 140 ? ` · ${order.client}` : ''}
                            </span>
                          </div>
                        )}

                        {/* Planned shipping diamond + inline label on timeline */}
                        {shippingX !== null && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 flex items-center z-[12] pointer-events-none"
                            style={{ left: shippingX - diamondSize / 2 }}
                          >
                            <div
                              className="rotate-45 bg-amber-400 border border-amber-900 shrink-0"
                              style={{
                                width: diamondSize,
                                height: diamondSize,
                              }}
                            />
                            <span
                              className="ml-1.5 font-mono-tabular font-semibold text-amber-950 bg-amber-50/90 border border-amber-300/80 px-1 rounded-xs leading-tight whitespace-nowrap"
                              style={{ fontSize: Math.max(8, smallFontSize - 1) }}
                            >
                              Wysyłka: {formatShortDatePL(order.shippingDate)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* FLOATING VIEWPORT-SAFE TOOLTIP (desktop mouse hover) */}
        {hovered && <OrderTooltip hovered={hovered} today={today} />}

        {/* TOUCH / MOBILE DETAIL SHEET */}
        {selectedOrder && (
          <OrderDetailSheet
            order={selectedOrder}
            today={today}
            isHidden={hiddenOrderSet.has(selectedOrder.orderNo)}
            onToggleHide={() => {
              onToggleHideOrder(selectedOrder.orderNo);
              setSelectedOrder(null);
            }}
            onClose={() => setSelectedOrder(null)}
          />
        )}
      </div>
    );
  },
);

function OrderTooltip({ hovered, today }: { hovered: HoveredState; today: Date }) {
  const { order, x, y } = hovered;

  const tooltipW = 330;
  const tooltipH = 195;
  const margin = 14;

  const left =
    typeof window !== 'undefined' && x + tooltipW + margin > window.innerWidth
      ? Math.max(8, x - tooltipW - margin)
      : x + margin;
  const top =
    typeof window !== 'undefined' && y + tooltipH + margin > window.innerHeight
      ? Math.max(8, y - tooltipH - margin)
      : y + margin;

  let timelinessText = 'Brak daty zakończenia';
  let timelinessClass = 'text-amber-700 font-semibold';

  if (order.endDate) {
    const delta = diffDays(today, order.endDate); // positive => days remaining, negative => overdue
    if (delta > 0) {
      timelinessText = `W terminie — zostało ${delta} ${delta === 1 ? 'dzień' : 'dni'}`;
      timelinessClass = 'text-emerald-700 font-semibold';
    } else if (delta === 0) {
      timelinessText = 'Termin zakończenia mija dzisiaj';
      timelinessClass = 'text-emerald-700 font-semibold';
    } else {
      const lateDays = Math.abs(delta);
      timelinessText = `Po terminie: ${lateDays} ${lateDays === 1 ? 'dzień' : 'dni'}`;
      timelinessClass = 'text-red-700 font-bold';
    }
  }

  const isInverted =
    order.startDate && order.endDate && diffDays(order.startDate, order.endDate) < 0;

  return (
    <div
      className="fixed z-50 pointer-events-none bg-white border border-slate-300 rounded shadow-lg p-3 text-xs text-slate-800 w-[330px]"
      style={{ left, top }}
    >
      <div className="flex items-baseline justify-between gap-2 pb-1.5 mb-2 border-b border-slate-200">
        <span className="font-mono-tabular font-bold text-sm text-slate-900">
          {order.orderNo}
        </span>
        <span className="text-slate-600 font-medium truncate">{order.client}</span>
      </div>

      {order.description && (
        <p className="text-[11px] text-slate-700 mb-2 leading-snug line-clamp-3">
          {order.description}
        </p>
      )}

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] font-mono-tabular">
        <div className="text-slate-500">Wydanie dok. (G):</div>
        <div className="text-right text-slate-900 font-medium">
          {order.startDate ? formatDatePL(order.startDate) : 'Brak daty'}
        </div>

        <div className="text-slate-500">Zakończenie (H):</div>
        <div className="text-right text-slate-900 font-medium">
          {order.endDate ? formatDatePL(order.endDate) : 'Brak daty'}
        </div>

        <div className="text-slate-500">Wysyłka plan. (R):</div>
        <div className="text-right text-amber-800 font-semibold">
          {order.shippingDate
            ? formatDatePL(order.shippingDate)
            : order.rawShippingDate || 'Brak'}
        </div>
      </div>

      <div className="mt-2 pt-1.5 border-t border-slate-200 flex items-center justify-between text-[11px]">
        <span className="text-slate-500">Terminowość:</span>
        <span className={timelinessClass}>{timelinessText}</span>
      </div>

      {isInverted && (
        <p className="mt-1.5 text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-1.5 py-1">
          Uwaga: Data wydania dokumentacji (G) jest późniejsza niż data zakończenia (H).
        </p>
      )}
    </div>
  );
}

function OrderDetailSheet({
  order,
  today,
  isHidden,
  onToggleHide,
  onClose,
}: {
  order: ProductionOrder;
  today: Date;
  isHidden: boolean;
  onToggleHide: () => void;
  onClose: () => void;
}) {
  let timelinessText = 'Brak daty zakończenia';
  let timelinessClass = 'text-amber-700 font-semibold';

  if (order.endDate) {
    const delta = diffDays(today, order.endDate);
    if (delta > 0) {
      timelinessText = `W terminie — zostało ${delta} ${delta === 1 ? 'dzień' : 'dni'}`;
      timelinessClass = 'text-emerald-700 font-semibold';
    } else if (delta === 0) {
      timelinessText = 'Termin zakończenia mija dzisiaj';
      timelinessClass = 'text-emerald-700 font-semibold';
    } else {
      const lateDays = Math.abs(delta);
      timelinessText = `Po terminie: ${lateDays} ${lateDays === 1 ? 'dzień' : 'dni'}`;
      timelinessClass = 'text-red-700 font-bold';
    }
  }

  const isInverted =
    order.startDate && order.endDate && diffDays(order.startDate, order.endDate) < 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 flex items-end sm:items-center justify-center p-3"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-300 rounded-md shadow-xl w-full max-w-md p-4 text-xs text-slate-800 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
          <div className="min-w-0">
            <div className="font-mono-tabular font-bold text-base text-slate-900">
              {order.orderNo}
            </div>
            <div className="text-slate-600 font-medium truncate">{order.client}</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij szczegóły zlecenia"
            className="text-slate-400 hover:text-slate-700 p-1 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {order.description && (
          <p className="text-xs text-slate-700 leading-relaxed">{order.description}</p>
        )}

        <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs font-mono-tabular">
          <div className="text-slate-500">Wydanie dok. (G):</div>
          <div className="text-right text-slate-900 font-medium">
            {order.startDate ? formatDatePL(order.startDate) : 'Brak daty'}
          </div>

          <div className="text-slate-500">Zakończenie (H):</div>
          <div className="text-right text-slate-900 font-medium">
            {order.endDate ? formatDatePL(order.endDate) : 'Brak daty'}
          </div>

          <div className="text-slate-500">Wysyłka plan. (R):</div>
          <div className="text-right text-amber-800 font-semibold">
            {order.shippingDate
              ? formatDatePL(order.shippingDate)
              : order.rawShippingDate || 'Brak'}
          </div>
        </div>

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-500">Terminowość:</span>
          <span className={timelinessClass}>{timelinessText}</span>
        </div>

        {isInverted && (
          <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
            Uwaga: Data wydania dokumentacji (G) jest późniejsza niż data zakończenia (H).
          </p>
        )}

        <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleHide}
            className="h-8 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded cursor-pointer"
          >
            {isHidden ? 'Przywróć na wykres' : 'Ukryj zlecenie'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded cursor-pointer"
          >
            Zamknij
          </button>
        </div>
      </div>
    </div>
  );
}
