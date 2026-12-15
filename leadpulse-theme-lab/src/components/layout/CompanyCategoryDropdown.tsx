'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { apiClient } from '../../lib/api';
import { BusinessUnitCode, CompanyCode } from '../../data/types';
import {
  Building2,
  Check,
  ChevronsUpDown,
  ChevronRight,
  Layers,
  LogOut,
  Sparkles,
} from 'lucide-react';

interface CategoryMeta {
  code: BusinessUnitCode;
  label: string;
  hasLive: boolean;
  countHint: string;
}

interface CompanyMeta {
  code: CompanyCode;
  name: string;
  shortName: string;
  isCombined?: boolean;
  categories: CategoryMeta[];
}

const WORKSPACE_CATALOG: CompanyMeta[] = [
  {
    code: 'GLOBALINCH',
    name: 'GlobalInch Technologies',
    shortName: 'GlobalInch',
    categories: [
      { code: 'VASTU_REPORT', label: 'Vastu Wheel Report', hasLive: true, countHint: 'Live' },
      { code: 'PALMISTRY', label: 'Palmistry & AI', hasLive: true, countHint: 'Live' },
    ],
  },
  {
    code: 'VASTU_SHIKHAR',
    name: 'Vastu Shikhar',
    shortName: 'Vastu Shikhar',
    categories: [
      { code: 'ASTROLOGY', label: 'Astrology', hasLive: true, countHint: 'Live' },
      { code: 'VASTU', label: 'Vastu Architecture', hasLive: true, countHint: 'Live' },
      { code: 'CONSULTANCY', label: 'Consultancy', hasLive: true, countHint: 'Live' },
    ],
  },
  {
    code: 'MANGO_TREE',
    name: 'Mango Tree Tech',
    shortName: 'Mango Tree',
    categories: [
      { code: 'ASTROSHI', label: 'Astroshi Spiritual', hasLive: true, countHint: 'Live' },
    ],
  },
  {
    code: 'ALL',
    name: 'All Companies Combined',
    shortName: 'All Companies',
    isCombined: true,
    categories: [],
  },
];

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  ALL: 'All Categories',
  VASTU_REPORT: 'Vastu Wheel',
  PALMISTRY: 'Palmistry',
  ASTROLOGY: 'Astrology',
  VASTU: 'Vastu',
  CONSULTANCY: 'Consultancy',
  ASTROSHI: 'Astroshi',
};

export const CompanyCategoryDropdown: React.FC<{ dark?: boolean }> = ({ dark = false }) => {
  const {
    selectedCompany,
    selectedVertical,
    selectedCategories,
    setWorkspaceSelection,
    enterCategoryWorkflow,
    setAppStage,
    canAccessCompany,
    canAccessCategory,
    logout,
  } = useApp();

  const visibleCatalog = WORKSPACE_CATALOG.filter((c) => canAccessCompany(c.code)).map((c) => ({
    ...c,
    categories: c.categories.filter((cat) => canAccessCategory(c.code, cat.code)),
  }));

  const [open, setOpen] = useState(false);
  const [hoveredCompany, setHoveredCompany] = useState<CompanyCode>(selectedCompany);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHoveredCompany(selectedCompany);
  }, [selectedCompany, open]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  apiClient.setWorkspaceScope(selectedCompany, selectedVertical, selectedCategories);
  const hasLiveTelemetry = apiClient.isWorkspaceActiveWithData();

  const activeCompanyMeta =
    visibleCatalog.find((c) => c.code === selectedCompany) || visibleCatalog[0] || WORKSPACE_CATALOG[0];
  const inspectedCompanyMeta =
    visibleCatalog.find((c) => c.code === hoveredCompany) || activeCompanyMeta;

  // Compact trigger text: "GlobalInch · Vastu Wheel" or "GlobalInch · 2 Selected"
  const compShort = activeCompanyMeta.shortName;
  let catShort = 'All Categories';
  if (selectedCompany === 'ALL') {
    catShort = 'Combined';
  } else if (selectedCategories.length === 1) {
    catShort = SHORT_CATEGORY_LABELS[selectedCategories[0]] || selectedCategories[0];
  } else if (selectedCategories.length > 1) {
    catShort =
      selectedCategories.length === activeCompanyMeta.categories.length
        ? 'All Categories'
        : `${selectedCategories.length} Selected`;
  } else if (selectedVertical !== 'ALL') {
    catShort = SHORT_CATEGORY_LABELS[selectedVertical] || selectedVertical;
  }

  const handleToggleCategory = (compCode: CompanyCode, catCode: BusinessUnitCode) => {
    const compMeta = visibleCatalog.find((c) => c.code === compCode);
    if (!compMeta || !canAccessCategory(compCode, catCode)) return;

    // Switching to another company starts with that category ticked
    if (selectedCompany !== compCode) {
      setWorkspaceSelection(compCode, [catCode]);
      return;
    }

    const exists = selectedCategories.includes(catCode);
    let next: BusinessUnitCode[];
    if (exists) {
      next = selectedCategories.filter((c) => c !== catCode);
      if (next.length === 0) {
        next = [catCode];
      }
    } else {
      next = [...selectedCategories, catCode];
    }
    setWorkspaceSelection(compCode, next);
  };

  const handleSelectAllForCompany = (compCode: CompanyCode) => {
    const compMeta = visibleCatalog.find((c) => c.code === compCode);
    if (!compMeta) return;
    if (compCode === 'ALL') {
      if (!canAccessCompany('ALL')) return;
      setWorkspaceSelection('ALL', []);
      setOpen(false);
      return;
    }
    const allCodes = compMeta.categories.map((c) => c.code);
    if (allCodes.length > 0) setWorkspaceSelection(compCode, allCodes);
  };

  const isAllInInspectedSelected =
    inspectedCompanyMeta.code === 'ALL'
      ? selectedCompany === 'ALL'
      : selectedCompany === inspectedCompanyMeta.code &&
        inspectedCompanyMeta.categories.length > 0 &&
        inspectedCompanyMeta.categories.every((c) => selectedCategories.includes(c.code));

  const compInitial = compShort.charAt(0).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      {/* Executive Enterprise Workspace Selector */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`h-[36px] flex items-center gap-2 px-2.5 rounded-xl border transition-all select-none cursor-pointer ${
          dark
            ? 'bg-white/[0.06] border-white/[0.12] hover:bg-white/[0.11] hover:border-white/25 text-white'
            : 'bg-white border-[#e2e8f0] hover:border-violet-300 shadow-xs text-[#0f172a]'
        } ${open ? (dark ? 'ring-2 ring-violet-400/35 border-violet-400/70 bg-white/[0.11]' : 'ring-2 ring-violet-200') : ''}`}
      >
        <span
          className={`w-5 h-5 rounded-md flex items-center justify-center text-[10.5px] font-bold shrink-0 ${
            dark
              ? 'bg-gradient-to-br from-violet-500 to-indigo-600 text-white ring-1 ring-white/20'
              : 'bg-[#6d28d9] text-white'
          }`}
        >
          {compInitial}
        </span>
        <span className={`text-[12.5px] font-semibold whitespace-nowrap tracking-[-0.01em] ${dark ? 'text-white' : 'text-[#0f172a]'}`}>
          {compShort}
          <span className={`mx-1.5 font-normal ${dark ? 'text-slate-500' : 'text-slate-300'}`}>/</span>
          <span className={`font-medium ${dark ? 'text-slate-300' : 'text-[#475569]'}`}>{catShort}</span>
        </span>
        {hasLiveTelemetry && <span className="sr-only">Live telemetry connected</span>}
        <ChevronsUpDown
          className={`w-3.5 h-3.5 shrink-0 ml-0.5 transition-colors ${
            dark ? 'text-slate-400' : 'text-slate-400'
          }`}
        />
      </button>

      {/* Rich Two-Column Interactive Multi-Select Popover */}
      {open && (
        <div className="absolute left-0 top-11 z-50 w-[500px] max-w-[94vw] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-[#0f172a]">
          {/* Popover Header */}
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#6d28d9]" />
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#334155]">
                Workspace &amp; Category Filter
              </span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                hasLiveTelemetry
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-[#64748b] border-slate-200'
              }`}
            >
              {hasLiveTelemetry ? 'LIVE DATA ACTIVE' : '0 RECORDS'}
            </span>
          </div>

          {/* Two-Column Body: Companies Left | Multi-Select Categories Right */}
          <div className="grid grid-cols-12 min-h-[245px]">
            {/* LEFT 5 COLS: COMPANIES */}
            <div className="col-span-5 border-r border-slate-100 bg-slate-50/50 p-2 space-y-1">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#64748b]">
                Companies ({visibleCatalog.filter((c) => !c.isCombined).length})
              </div>
              {visibleCatalog.map((comp) => {
                const isInspected = hoveredCompany === comp.code;
                const isSelected = selectedCompany === comp.code;
                const anyLive = comp.isCombined || comp.categories.some((c) => c.hasLive);

                return (
                  <button
                    key={comp.code}
                    type="button"
                    onMouseEnter={() => setHoveredCompany(comp.code)}
                    onClick={() => {
                      setHoveredCompany(comp.code);
                      if (comp.isCombined) {
                        handleSelectAllForCompany('ALL');
                      } else if (selectedCompany !== comp.code) {
                        const defaultCat = comp.categories[0]?.code;
                        if (defaultCat) setWorkspaceSelection(comp.code, [defaultCat]);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-xs transition-all ${
                      isInspected
                        ? 'bg-[#ede9fe] text-[#5b21b6] font-bold'
                        : isSelected
                        ? 'bg-white border border-violet-200 text-[#0f172a] font-semibold'
                        : 'text-[#334155] hover:bg-white font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          anyLive ? 'bg-emerald-500' : 'bg-slate-300'
                        }`}
                      />
                      <span className="truncate">{comp.shortName}</span>
                    </div>
                    <ChevronRight
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isInspected ? 'text-[#6d28d9]' : 'text-slate-300'
                      }`}
                    />
                  </button>
                );
              })}
            </div>

            {/* RIGHT 7 COLS: CATEGORIES WITH CHECKBOXES / TICKMARKS */}
            <div className="col-span-7 p-3 flex flex-col justify-between bg-white">
              {inspectedCompanyMeta.isCombined ? (
                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#0f172a]">
                    Unified Cross-Company Hub
                  </div>
                  <p className="text-[11.5px] text-[#64748b] leading-relaxed">
                    Consolidates telemetry across all connected companies &amp; categories into one Master Dashboard.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSelectAllForCompany('ALL')}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors ${
                      selectedCompany === 'ALL'
                        ? 'bg-[#ede9fe] border-[#7c3aed] text-[#5b21b6]'
                        : 'bg-slate-50 border-slate-200 text-[#0f172a] hover:border-violet-300'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-[#6d28d9]" />
                      View All Companies Combined
                    </span>
                    {selectedCompany === 'ALL' && <Check className="w-4 h-4 text-[#6d28d9]" />}
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                    <span className="text-[11px] font-bold text-[#0f172a] truncate">
                      {inspectedCompanyMeta.shortName} Categories
                    </span>
                    {inspectedCompanyMeta.categories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleSelectAllForCompany(inspectedCompanyMeta.code)}
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-md border transition-colors ${
                        isAllInInspectedSelected
                          ? 'bg-[#6d28d9] text-white border-[#6d28d9]'
                          : 'bg-violet-50 text-[#6d28d9] border-violet-200 hover:bg-violet-100'
                      }`}
                    >
                      {isAllInInspectedSelected ? '✓ Combined Active' : 'Select All Combined'}
                    </button>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {inspectedCompanyMeta.categories.map((cat) => {
                      const isChecked =
                        selectedCompany === inspectedCompanyMeta.code &&
                        selectedCategories.includes(cat.code);

                      return (
                        <button
                          key={cat.code}
                          type="button"
                          onClick={() => handleToggleCategory(inspectedCompanyMeta.code, cat.code)}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                            isChecked
                              ? 'bg-[#f5f3ff] border-[#7c3aed]/60 text-[#0f172a]'
                              : 'bg-white border-slate-200 text-[#334155] hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {/* Multi-select Checkbox */}
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border transition-colors shrink-0 ${
                                isChecked
                                  ? 'bg-[#6d28d9] border-[#6d28d9] text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {isChecked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="text-xs font-semibold truncate">{cat.label}</span>
                          </div>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                              cat.hasLive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-[#64748b]'
                            }`}
                          >
                            {cat.countHint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2.5 mt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[#64748b] truncate">
                  Tick multiple categories to combine
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-3 py-1 rounded-lg bg-[#0f172a] hover:bg-slate-800 text-white font-bold text-[11px] shrink-0"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {/* Popover Footer Actions */}
          <div className="px-4 py-2 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setAppStage('COMPANY_SELECT');
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#475569] hover:text-[#6d28d9]"
            >
              <Building2 className="w-3.5 h-3.5" />
              Full Company Portal
            </button>

            <div className="flex items-center gap-3">
              {!hasLiveTelemetry && canAccessCategory('GLOBALINCH', 'VASTU_REPORT') && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    enterCategoryWorkflow('GLOBALINCH', 'VASTU_REPORT');
                  }}
                  className="font-bold text-emerald-700 hover:underline"
                >
                  Reset to GlobalInch Live
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  void logout();
                }}
                className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700"
              >
                <LogOut className="w-3 h-3" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
