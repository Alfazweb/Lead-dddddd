'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { DateRangeOption, CustomDateRange } from '../../data/types';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  Check,
  RotateCcw
} from 'lucide-react';

interface EnterpriseDateRangePickerProps {
  className?: string;
  align?: 'left' | 'right';
  compact?: boolean;
  dark?: boolean;
  renderTrigger?: (opts: { isOpen: boolean; toggle: () => void; label: string }) => React.ReactNode;
}

export const EnterpriseDateRangePicker: React.FC<EnterpriseDateRangePickerProps> = ({
  className = '',
  align = 'right',
  compact = false,
  dark = false,
  renderTrigger,
}) => {
  const { dateRange, setDateRange, customDateRange, setCustomDateRange } = useApp();

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const now = new Date();
  const cYear = now.getFullYear();
  const cMonth = now.getMonth();
  const cDate = now.getDate();

  const [viewYear, setViewYear] = useState(2026);
  const [viewMonth, setViewMonth] = useState(10); // Nov 2026

  const initialStart = useMemo(() => {
    if (customDateRange?.startDate) return new Date(`${customDateRange.startDate}T00:00:00`);
    return new Date(cYear, cMonth, cDate);
  }, [customDateRange, cYear, cMonth, cDate]);

  const initialEnd = useMemo(() => {
    if (customDateRange?.endDate) return new Date(`${customDateRange.endDate}T00:00:00`);
    return new Date(cYear, cMonth, cDate);
  }, [customDateRange, cYear, cMonth, cDate]);

  const [selectedStart, setSelectedStart] = useState<Date | null>(initialStart);
  const [selectedEnd, setSelectedEnd] = useState<Date | null>(initialEnd);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [activePreset, setActivePreset] = useState<DateRangeOption>(dateRange);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    setActivePreset(dateRange);
    const today = new Date(cYear, cMonth, cDate);
    if (customDateRange?.startDate) {
      setSelectedStart(new Date(`${customDateRange.startDate}T00:00:00`));
    } else if (dateRange === 'TODAY') {
      setSelectedStart(today);
    } else if (dateRange === 'YESTERDAY') {
      setSelectedStart(new Date(cYear, cMonth, cDate - 1));
    } else if (dateRange === 'ALL_TIME') {
      setSelectedStart(new Date(2026, 8, 1));
    }
    if (customDateRange?.endDate) {
      setSelectedEnd(new Date(`${customDateRange.endDate}T00:00:00`));
    } else if (dateRange === 'TODAY') {
      setSelectedEnd(today);
    } else if (dateRange === 'YESTERDAY') {
      setSelectedEnd(new Date(cYear, cMonth, cDate - 1));
    } else if (dateRange === 'ALL_TIME') {
      setSelectedEnd(today);
    }
  }, [dateRange, customDateRange, cYear, cMonth, cDate]);

  const presets: { id: DateRangeOption; label: string; getRange: () => { start: Date; end: Date } }[] = [
    {
      id: 'TODAY',
      label: 'Today',
      getRange: () => {
        const today = new Date(cYear, cMonth, cDate);
        return { start: today, end: today };
      }
    },
    {
      id: 'YESTERDAY',
      label: 'Yesterday',
      getRange: () => {
        const y = new Date(cYear, cMonth, cDate - 1);
        return { start: y, end: y };
      }
    },
    {
      id: 'LAST_7_DAYS',
      label: 'Last 7d',
      getRange: () => {
        const s = new Date(cYear, cMonth, cDate - 6);
        const e = new Date(cYear, cMonth, cDate);
        return { start: s, end: e };
      }
    },
    {
      id: 'LAST_30_DAYS',
      label: 'Last 30d',
      getRange: () => {
        const s = new Date(cYear, cMonth, cDate - 29);
        const e = new Date(cYear, cMonth, cDate);
        return { start: s, end: e };
      }
    },
    {
      id: 'THIS_MONTH',
      label: 'Nov – Dec',
      getRange: () => ({ start: new Date(2026, 10, 1), end: new Date(2026, 11, 15) })
    },
    {
      id: 'LAST_MONTH',
      label: 'Sep – Oct',
      getRange: () => ({ start: new Date(2026, 8, 1), end: new Date(2026, 9, 31) })
    },
    {
      id: 'ALL_TIME',
      label: 'All Time',
      getRange: () => ({ start: new Date(2026, 8, 1), end: new Date(cYear, cMonth, cDate) })
    }
  ];

  const formatDateStr = (d: Date) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const formatDisplay = (d: Date) => {
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  const formatShortRange = (start: Date, end: Date) => {
    const sDay = String(start.getDate()).padStart(2, '0');
    const eDay = String(end.getDate()).padStart(2, '0');
    const sMon = start.toLocaleDateString('en-GB', { month: 'short' });
    const eMon = end.toLocaleDateString('en-GB', { month: 'short' });
    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
      if (start.getDate() === end.getDate()) return `${sDay} ${sMon}`;
      return `${sDay}–${eDay} ${sMon}`;
    }
    return `${sDay} ${sMon} – ${eDay} ${eMon}`;
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(prev => prev - 1);
    } else {
      setViewMonth(prev => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(prev => prev + 1);
    } else {
      setViewMonth(prev => prev + 1);
    }
  };

  const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
  const nextMonthIndex = viewMonth === 11 ? 0 : viewMonth + 1;

  const generateMonthDays = (year: number, month: number) => {
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push({ day: null, date: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      days.push({ day: d, date: new Date(year, month, d) });
    }
    return days;
  };

  const month1Days = useMemo(() => generateMonthDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const month2Days = useMemo(() => generateMonthDays(nextMonthYear, nextMonthIndex), [nextMonthYear, nextMonthIndex]);

  const isSameDay = (d1: Date | null, d2: Date | null) => {
    if (!d1 || !d2) return false;
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  };

  const isBetween = (d: Date, start: Date | null, end: Date | null) => {
    if (!start || !end) return false;
    const t = d.getTime();
    const s = Math.min(start.getTime(), end.getTime());
    const e = Math.max(start.getTime(), end.getTime());
    return t > s && t < e;
  };

  const handleDayClick = (date: Date) => {
    if (!selectedStart || (selectedStart && selectedEnd)) {
      setSelectedStart(date);
      setSelectedEnd(null);
      setActivePreset('CUSTOM');
    } else {
      if (date.getTime() < selectedStart.getTime()) {
        setSelectedEnd(selectedStart);
        setSelectedStart(date);
      } else {
        setSelectedEnd(date);
      }
      setActivePreset('CUSTOM');
    }
  };

  const handlePresetSelect = (preset: typeof presets[0]) => {
    setActivePreset(preset.id);
    const range = preset.getRange();
    setSelectedStart(range.start);
    setSelectedEnd(range.end);
    setViewYear(range.start.getFullYear());
    setViewMonth(range.start.getMonth());
    setDateRange(preset.id);
    const label =
      preset.id === 'TODAY'
        ? 'Today'
        : preset.id === 'YESTERDAY'
          ? 'Yesterday'
          : preset.id === 'ALL_TIME'
            ? 'All Time'
            : formatShortRange(range.start, range.end);
    if (preset.id === 'ALL_TIME') {
      setCustomDateRange(null);
    } else {
      setCustomDateRange({
        startDate: formatDateStr(range.start),
        endDate: formatDateStr(range.end),
        label
      });
    }
    setIsOpen(false);
  };

  const handleApply = () => {
    setDateRange(activePreset);
    if (selectedStart && selectedEnd) {
      setCustomDateRange({
        startDate: formatDateStr(selectedStart),
        endDate: formatDateStr(selectedEnd),
        label: formatShortRange(selectedStart, selectedEnd)
      });
    } else if (selectedStart) {
      setCustomDateRange({
        startDate: formatDateStr(selectedStart),
        endDate: formatDateStr(selectedStart),
        label: formatDisplay(selectedStart)
      });
    }
    setIsOpen(false);
  };

  const handleReset = () => {
    const allTimePreset = presets.find(p => p.id === 'ALL_TIME') || presets[presets.length - 1];
    handlePresetSelect(allTimePreset);
  };

  const getTriggerLabel = () => {
    if (dateRange === 'ALL_TIME') return 'All Time';
    if (dateRange === 'CUSTOM' && customDateRange?.label) {
      return customDateRange.label;
    }
    const found = presets.find(p => p.id === dateRange);
    if (found) {
      if (dateRange === 'TODAY') return 'Today';
      if (dateRange === 'YESTERDAY') return 'Yesterday';
      return found.label;
    }
    if (customDateRange?.label) return customDateRange.label;
    return 'All Time';
  };

  const renderCalendarMonth = (
    title: string,
    days: Array<{ day: number | null; date: Date | null }>,
    showPrevArrow: boolean,
    showNextArrow: boolean
  ) => {
    return (
      <div className="w-[230px] p-2 shrink-0">
        {/* Month Header */}
        <div className="flex items-center justify-between mb-3 px-1">
          {showPrevArrow ? (
            <button
              onClick={handlePrevMonth}
              className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#eef0f6] bg-white text-[#64748b] hover:bg-slate-50 hover:text-[#111827] transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="w-6" />
          )}

          <span className="text-xs font-bold text-[#111827]">
            {title}
          </span>

          {showNextArrow ? (
            <button
              onClick={handleNextMonth}
              className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#eef0f6] bg-white text-[#64748b] hover:bg-slate-50 hover:text-[#111827] transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <div className="w-6" />
          )}
        </div>

        {/* Days of week header */}
        <div className="grid grid-cols-7 gap-0.5 text-center text-[10px] font-bold text-[#334155] font-black mb-1.5 uppercase">
          <span>Su</span>
          <span>Mo</span>
          <span>Tu</span>
          <span>We</span>
          <span>Th</span>
          <span>Fr</span>
          <span>Sa</span>
        </div>

        {/* Days Grid */}
        <div className="grid grid-cols-7 gap-y-1 gap-x-0.5 text-center text-xs">
          {days.map((item, idx) => {
            if (!item.date || item.day === null) {
              return <div key={`empty-${idx}`} className="h-7 w-7" />;
            }

            const isStart = isSameDay(item.date, selectedStart);
            const isEnd = isSameDay(item.date, selectedEnd);
            const inRange = isBetween(item.date, selectedStart, selectedEnd || hoverDate);

            return (
              <div
                key={item.date.toISOString()}
                className={`relative flex h-7 w-7 items-center justify-center ${inRange ? 'bg-purple-50 text-[#7c3aed]' : ''
                  } ${isStart && selectedEnd ? 'rounded-l-full' : ''} ${isEnd ? 'rounded-r-full' : ''
                  }`}
              >
                <button
                  onClick={() => handleDayClick(item.date!)}
                  onMouseEnter={() => setHoverDate(item.date)}
                  onMouseLeave={() => setHoverDate(null)}
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition-all ${isStart || isEnd
                    ? 'bg-[#7c3aed] text-white font-bold shadow-sm'
                    : inRange
                      ? 'text-[#7c3aed] font-bold'
                      : 'text-[#1e293b] hover:bg-purple-100/70 hover:text-[#7c3aed]'
                    }`}
                >
                  {item.day}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className={`relative inline-block text-left select-none ${className}`} ref={containerRef}>
      {/* TRIGGER BUTTON */}
      {renderTrigger ? (
        renderTrigger({
          isOpen,
          toggle: () => setIsOpen((v) => !v),
          label: getTriggerLabel(),
        })
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className={`h-[36px] flex items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all whitespace-nowrap ${dark
            ? 'border-white/20 bg-white/[0.10] text-white hover:bg-white/[0.16] hover:border-violet-400/60'
            : 'border-[#eef0f6] bg-white text-[#1e293b] hover:border-purple-300 hover:bg-slate-50 shadow-sm'
            } ${isOpen
              ? dark
                ? 'ring-2 ring-violet-400/35 border-violet-400'
                : 'ring-2 ring-purple-200 border-purple-400'
              : ''
            }`}
        >
          <CalendarIcon className={`w-3.5 h-3.5 shrink-0 ${dark ? 'text-violet-300' : 'text-[#7c3aed]'}`} />
          <span className={`font-bold ${dark ? 'text-white' : 'text-[#111827]'}`}>{getTriggerLabel()}</span>
          <ChevronDown
            className={`w-3 h-3 transition-transform duration-200 ml-0.5 ${dark ? 'text-slate-300' : 'text-[#64748b]'
              } ${isOpen ? (dark ? 'rotate-180 text-violet-300' : 'rotate-180 text-[#7c3aed]') : ''
              }`}
          />
        </button>
      )}

      {/* DUAL MONTH POPOVER */}
      {isOpen && (
        <div
          className={`absolute ${align === 'right' ? 'right-0' : 'left-0'} top-full mt-2 z-[100] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#eef0f6] bg-white shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150 overflow-hidden text-[#1e293b]`}
          style={{ width: '660px' }}
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#f8fafc] border-b border-[#eef0f6]">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#0f172a] flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-[#7c3aed]" />
              Enterprise Date Range Selector
            </span>
            {selectedStart && (
              <span className="text-[11px] font-bold text-[#7c3aed] bg-purple-50 px-2.5 py-0.5 rounded-full">
                {formatDisplay(selectedStart)} {selectedEnd ? `— ${formatDisplay(selectedEnd)}` : ''}
              </span>
            )}
          </div>

          {/* Main 2-Month + Presets Container */}
          <div className="flex divide-x divide-[#eef0f6]">
            {/* Left Presets Column */}
            <div className="w-[180px] p-2 bg-[#f8fafc] shrink-0 space-y-1">
              <span className="block px-2 py-1 text-[10px] font-black uppercase tracking-wider text-[#334155]">
                Presets
              </span>
              {presets.map(p => {
                const isSelected = activePreset === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => handlePresetSelect(p)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-left transition-all ${isSelected
                      ? 'bg-[#ede9fe] text-[#7c3aed] font-bold'
                      : 'text-[#0f172a] font-bold hover:bg-purple-50 hover:text-[#7c3aed]'
                      }`}
                  >
                    <span>{p.label}</span>
                    {isSelected && <Check className="w-3 h-3 text-[#7c3aed]" />}
                  </button>
                );
              })}
            </div>

            {/* Right: 2 Calendar Months */}
            <div className="flex-1 p-2 flex divide-x divide-[#eef0f6] justify-center bg-white">
              {renderCalendarMonth(
                `${monthNames[viewMonth]} ${viewYear}`,
                month1Days,
                true,
                false
              )}
              {renderCalendarMonth(
                `${monthNames[nextMonthIndex]} ${nextMonthYear}`,
                month2Days,
                false,
                true
              )}
            </div>
          </div>

          {/* Bottom Actions Bar */}
          <div className="flex items-center justify-between px-4 py-2.5 bg-[#f8fafc] border-t border-[#eef0f6]">
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 text-xs font-semibold text-[#0f172a] font-bold hover:text-[#7c3aed] transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setIsOpen(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#0f172a] font-bold hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleApply}
                className="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#7c3aed] hover:bg-[#6d28d9] text-white shadow-sm transition-all"
              >
                Apply Range
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
