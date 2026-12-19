/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Landmark,
  Printer,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  BankStatementItem,
  CashBox,
  CashCountRecord,
  CashMovement,
  Company,
  JournalEntry,
} from '../types/accounting';
import {
  CashFlowActivitySection,
  CashFlowPeriodPreset,
  CashFlowStatementResult,
  computeCashFlowStatement,
  resolveCashFlowPeriodRange,
} from '../utils/cashFlowEngine';
import { buildCashFlowReportRows, exportCashFlowToExcel } from '../utils/excelExport';
import { GoogleDriveService } from '../services/GoogleDriveService';
import { BrandLogo } from './BrandLogo';
import { StorageService } from '../services/storageService';

interface Props {
  activeCompany: Company;
  journalEntries: JournalEntry[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  cashCounts?: CashCountRecord[];
  bankStatements?: BankStatementItem[];
  bcvRate: number;
  isGoogleConnected?: boolean;
  onOpenGoogleSheets?: () => void;
  onNavigateToModule?: (
    mod: 'caja' | 'conciliacion' | 'diario_mayor' | 'auditoria'
  ) => void;
  onToast?: (msg: string) => void;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

export const CashFlowStatement: React.FC<Props> = ({
  activeCompany,
  journalEntries,
  cashBoxes = [],
  cashMovements = [],
  bankStatements = [],
  bcvRate,
  isGoogleConnected = false,
  onOpenGoogleSheets,
  onNavigateToModule,
  onToast,
}) => {
  const [initialYear, initialMonth] = useMemo(() => {
    const parts = (activeCompany.fiscalPeriod || '').split('-');
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const now = new Date();
    return [
      !isNaN(y) && y > 2000 ? y : now.getFullYear(),
      !isNaN(m) && m >= 1 && m <= 12 ? m : now.getMonth() + 1,
    ];
  }, [activeCompany.fiscalPeriod]);

  const [preset, setPreset] = useState<CashFlowPeriodPreset>('mensual');
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(
    (Math.floor((initialMonth - 1) / 3) + 1) as 1 | 2 | 3 | 4
  );
  const [selectedSemester, setSelectedSemester] = useState<1 | 2>(
    initialMonth <= 6 ? 1 : 2
  );
  const [customStart, setCustomStart] = useState<string>(
    `${initialYear}-${String(initialMonth).padStart(2, '0')}-01`
  );
  const [customEnd, setCustomEnd] = useState<string>(
    new Date(initialYear, initialMonth, 0).toISOString().split('T')[0]
  );
  const [currencyMode, setCurrencyMode] = useState<'VES' | 'USD'>('VES');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    operacion_cobros: true,
    operacion_proveedores_gastos: true,
    operacion_nomina: true,
    operacion_fiscal: true,
    inversion_activos: true,
    financiacion_capital_deuda: true,
  });
  const [isExportingGoogle, setIsExportingGoogle] = useState(false);
  const [googleSheetUrl, setGoogleSheetUrl] = useState<string | null>(null);

  const periodRange = useMemo(
    () =>
      resolveCashFlowPeriodRange({
        preset,
        year: selectedYear,
        month: selectedMonth,
        quarter: selectedQuarter,
        semester: selectedSemester,
        customStart,
        customEnd,
      }),
    [preset, selectedYear, selectedMonth, selectedQuarter, selectedSemester, customStart, customEnd]
  );

  const { cashFlow, cfError } = useMemo<{ cashFlow: CashFlowStatementResult; cfError: string | null }>(() => {
    try {
      const computed = computeCashFlowStatement({
        company: activeCompany,
        journalEntries,
        cashBoxes,
        cashMovements,
        bankStatements,
        bcvRate,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        periodLabel: periodRange.periodLabel,
        preset,
      });
      return { cashFlow: computed, cfError: null };
    } catch {
      const emptySection = (
        activity: 'operacion' | 'inversion' | 'financiacion',
        title: string,
        normativeRef: string
      ): CashFlowActivitySection => ({
        activity,
        title,
        normativeRef,
        categories: [],
        inflowsVES: 0,
        outflowsVES: 0,
        netVES: 0,
        netUSD: 0,
      });
      return {
        cashFlow: {
          companyId: activeCompany.id,
          companyName: activeCompany.name,
          companyRif: activeCompany.rif,
          periodLabel: periodRange.periodLabel,
          startDate: periodRange.startDate,
          endDate: periodRange.endDate,
          preset,
          bcvRateReference: bcvRate > 0 ? bcvRate : 0,
          beginningCashVES: 0,
          beginningCashUSD: 0,
          operating: emptySection('operacion', 'A. Actividades de Operación', 'VEN-NIF PYME Sección 7'),
          investing: emptySection('inversion', 'B. Actividades de Inversión', 'VEN-NIF PYME Sección 7'),
          financing: emptySection('financiacion', 'C. Actividades de Financiación', 'VEN-NIF PYME Sección 7'),
          netCashVariationVES: 0,
          netCashVariationUSD: 0,
          endingCashVES: 0,
          endingCashUSD: 0,
          accountSnapshots: [],
          liquidityAlerts: [],
          internalTransfersCount: 0,
          internalTransfersVolumeVES: 0,
          unreconciledBankCount: 0,
          unreconciledBankVolumeVES: 0,
          unpostedCashMovementsCount: 0,
          allItems: [],
        },
        cfError: 'No se pudieron calcular todos los movimientos del flujo de efectivo; verifique fechas y montos del período.',
      };
    }
  }, [
    activeCompany,
    journalEntries,
    cashBoxes,
    cashMovements,
    bankStatements,
    bcvRate,
    periodRange,
    preset,
  ]);

  const formatMoney = (ves: number, usd?: number): string => {
    if (currencyMode === 'USD') {
      const val = usd !== undefined ? usd : bcvRate > 0 ? ves / bcvRate : 0;
      const sign = val < 0 ? '-' : '';
      return bcvRate > 0 || usd !== undefined
        ? `${sign}$${Math.abs(val).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })}`
        : 'Sin tasa';
    }
    const sign = ves < 0 ? '-' : '';
    return `${sign}Bs. ${Math.abs(ves).toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const formatSecondaryMoney = (ves: number, usd?: number): string => {
    if (currencyMode === 'USD') {
      const sign = ves < 0 ? '-' : '';
      return `${sign}Bs. ${Math.abs(ves).toLocaleString('es-VE', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    }
    const val = usd !== undefined ? usd : bcvRate > 0 ? ves / bcvRate : 0;
    const sign = val < 0 ? '-' : '';
    return bcvRate > 0
      ? `${sign}$${Math.abs(val).toLocaleString('en-US', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} USD`
      : 'Sin tasa BCV';
  };

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleExportGoogleSheets = async () => {
    if (!isGoogleConnected && !GoogleDriveService.isConnected()) {
      if (onOpenGoogleSheets) {
        onOpenGoogleSheets();
      } else {
        onToast?.('Conecta tu cuenta de Google Workspace para exportar a Google Sheets.');
      }
      return;
    }

    setIsExportingGoogle(true);
    try {
      const { summaryRows, accountsRows, detailRows } = buildCashFlowReportRows(
        activeCompany,
        cashFlow,
        bcvRate
      );
      const res = await GoogleDriveService.exportReportToGoogleSheet(
        `Flujo de Efectivo VEN-NIF (${cashFlow.periodLabel})`,
        [
          { title: 'Flujo Efectivo Secc 7', rows: summaryRows },
          { title: 'Saldos Caja y Bancos', rows: accountsRows },
          { title: 'Detalle Movimientos', rows: detailRows },
        ],
        activeCompany.name
      );
      setGoogleSheetUrl(res.spreadsheetUrl);
      onToast?.('¡Estado de Flujos de Efectivo exportado a Google Sheets y Drive!');
    } catch (err: any) {
      console.error('Error exporting Cash Flow to Google Sheets:', err);
      onToast?.(err?.message || 'Error al exportar Flujo de Efectivo a Google Sheets.');
    } finally {
      setIsExportingGoogle(false);
    }
  };

  const availableYears = useMemo(() => {
    const years = new Set<number>([initialYear, new Date().getFullYear()]);
    journalEntries
      .filter((e) => e.companyId === activeCompany.id && e.date?.length >= 4)
      .forEach((e) => {
        const y = parseInt(e.date.slice(0, 4), 10);
        if (!isNaN(y) && y > 2000) years.add(y);
      });
    return Array.from(years).sort((a, b) => b - a);
  }, [journalEntries, activeCompany.id, initialYear]);

  const currentUser = StorageService.getUser();

  const renderActivityBlock = (
    section: CashFlowActivitySection,
    accentClass: string,
    badgeClass: string
  ) => (
    <div
      key={section.activity}
      className="bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-xl print-card"
    >
      {/* Activity Header */}
      <div className="bg-[#161524] border-b border-[#262538] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className={`font-serif-cpa text-sm sm:text-base font-bold ${accentClass}`}>
              {section.title}
            </h3>
            <span className={`text-[10px] px-2 py-0.5 rounded-md border font-semibold ${badgeClass}`}>
              {section.normativeRef}
            </span>
          </div>
        </div>
        <div className="text-left sm:text-right font-mono-numbers">
          <div
            className={`text-sm sm:text-base font-extrabold ${
              section.netVES >= 0 ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {formatMoney(section.netVES, section.netUSD)}
          </div>
          <div className="text-[10px] text-gray-400">
            {formatSecondaryMoney(section.netVES, section.netUSD)}
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="divide-y divide-[#1e1d2e]">
        {section.categories.length === 0 ? (
          <div className="px-5 py-5 text-xs text-gray-500 italic">
            Sin flujos monetarios clasificados en esta actividad durante el lapso seleccionado.
          </div>
        ) : (
          section.categories.map((cat) => {
            const isOpen = !!expandedGroups[cat.subGroupKey];
            return (
              <div key={cat.subGroupKey} className="bg-[#12121a]">
                <button
                  type="button"
                  onClick={() => toggleGroup(cat.subGroupKey)}
                  className="w-full px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#171625] transition-colors min-h-[44px]"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-[#d4af37] shrink-0 no-print" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-gray-400 shrink-0 no-print" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-white leading-snug break-words">
                        {cat.subGroupLabel}
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono-numbers">
                        {cat.items.length} movimiento(s)
                        {cat.inflowsVES > 0 && ` • Entradas: Bs. ${cat.inflowsVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`}
                        {cat.outflowsVES > 0 && ` • Salidas: Bs. ${cat.outflowsVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono-numbers shrink-0">
                    <div
                      className={`text-xs sm:text-sm font-bold ${
                        cat.netVES >= 0 ? 'text-emerald-300' : 'text-red-300'
                      }`}
                    >
                      {formatMoney(cat.netVES, cat.netUSD)}
                    </div>
                    <div className="text-[10px] text-gray-400">
                      {formatSecondaryMoney(cat.netVES, cat.netUSD)}
                    </div>
                  </div>
                </button>

                {isOpen && (
                  <div className="bg-[#0e0e16] border-t border-[#1e1d2c] px-4 sm:px-8 py-2.5 space-y-2">
                    {cat.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-[#191826] last:border-b-0 text-xs"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono-numbers text-[11px] text-amber-300 font-semibold">
                              {item.date}
                            </span>
                            <span className="text-gray-600">•</span>
                            <span className="text-[11px] text-gray-300 font-medium break-words">
                              {item.description}
                            </span>
                            {item.source === 'caja_pendiente' && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-700/50 font-semibold">
                                Caja sin asentar
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-gray-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>Ref: {item.referenceDoc}</span>
                            <span>• Cuenta: {item.cashAccountLabel}</span>
                            <span>• Contrapartida: {item.counterpartCode}</span>
                          </div>
                        </div>

                        <div className="text-left sm:text-right font-mono-numbers shrink-0">
                          <div
                            className={`font-semibold flex items-center sm:justify-end gap-1 ${
                              item.amountVES >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {item.amountVES >= 0 ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{formatMoney(item.amountVES, item.amountUSD)}</span>
                          </div>
                          <div className="text-[10px] text-gray-500">
                            {item.bcvRateUsed > 0
                              ? `BCV: Bs. ${item.bcvRateUsed.toFixed(2)}`
                              : 'Sin tasa BCV'}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Activity Footer Total */}
      <div className="bg-[#171626] border-t border-[#2d2b40] px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-xs font-bold">
        <span className="text-gray-200 uppercase tracking-wide">
          Efectivo neto {section.netVES >= 0 ? 'generado en' : 'utilizado en'}{' '}
          {section.title.replace(/^[A-C]\.\s*/, '')}:
        </span>
        <span
          className={`font-mono-numbers text-sm sm:text-base ${
            section.netVES >= 0 ? 'text-emerald-300' : 'text-red-300'
          }`}
        >
          {formatMoney(section.netVES, section.netUSD)}
        </span>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* OFFICIAL HEADER & CONTROLS */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4 print-card">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={activeCompany.name || 'Contabilidad Fácil'}
              className="mt-0.5"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="text-[11px] uppercase tracking-widest text-[#d4af37] font-bold flex items-center gap-1.5 flex-wrap">
                <Activity className="w-3.5 h-3.5 shrink-0" />
                <span>VEN-NIF PYME Sección 7 • Estado de Flujos de Efectivo (Método Directo)</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-bold text-white font-serif-cpa">
                Estado de Flujo de Efectivo
              </h2>
              <div className="text-xs text-gray-300 space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-bold text-white">{activeCompany.name}</span>
                  <span>•</span>
                  <span className="font-mono-numbers text-[#f5de8f]">RIF: {activeCompany.rif}</span>
                  <span>•</span>
                  <span>
                    Contribuyente {activeCompany.isSpecialTaxpayer ? 'Especial' : 'Ordinario'}
                  </span>
                </div>
                {activeCompany.address && (
                  <div className="text-[11px] text-gray-400">
                    Domicilio Fiscal: {activeCompany.address}
                  </div>
                )}
                <div className="text-[11px] text-gray-400 font-mono-numbers">
                  Período: <strong className="text-gray-200">{cashFlow.periodLabel}</strong> ({cashFlow.startDate} al {cashFlow.endDate}) • Moneda de Presentación:{' '}
                  <strong className="text-gray-200">
                    {currencyMode === 'VES' ? 'Bolívares (Bs.)' : 'Dólares Ref. (USD @BCV)'}
                  </strong>{' '}
                  • Tasa BCV: {bcvRate > 0 ? `Bs. ${bcvRate.toFixed(2)}` : 'Sin tasa'}
                </div>
              </div>
            </div>
          </div>

          {/* Export / Print Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
            <button
              type="button"
              onClick={() => {
                try {
                  exportCashFlowToExcel(activeCompany, cashFlow, bcvRate);
                  onToast?.('Estado de Flujo de Efectivo exportado a Excel (.xlsx).');
                } catch {
                  onToast?.('No se pudo exportar el Estado de Flujo de Efectivo.');
                }
              }}
              className="min-h-[44px] py-2 px-3.5 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Excel (.xlsx)</span>
            </button>

            <button
              type="button"
              onClick={handleExportGoogleSheets}
              disabled={isExportingGoogle}
              className="min-h-[44px] py-2 px-3.5 rounded-xl bg-[#182233] hover:bg-[#223047] border border-blue-500/50 text-blue-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-60"
            >
              {isExportingGoogle ? (
                <RefreshCw className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
              ) : (
                <FileSpreadsheet className="w-4 h-4 text-blue-400 shrink-0" />
              )}
              <span>{isExportingGoogle ? 'Exportando...' : 'Google Sheets'}</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-[44px] py-2 px-3.5 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Imprimir / PDF</span>
            </button>
          </div>
        </div>

        {cfError && (
          <div className="bg-amber-950/40 border border-amber-600/50 rounded-xl p-3 flex items-center gap-2 text-xs text-amber-200 no-print">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{cfError}</span>
          </div>
        )}

        {googleSheetUrl && (
          <div className="bg-blue-950/30 border border-blue-500/40 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs no-print">
            <span className="text-blue-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Hoja de cálculo de Flujo de Efectivo generada en Google Drive.</span>
            </span>
            <a
              href={googleSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-300 hover:text-white font-bold flex items-center gap-1 underline"
            >
              <span>Abrir Google Sheet</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* PERIOD & CURRENCY CONTROLS */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 no-print">
          {/* Lapso Preset Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="bg-[#0c0b12] border border-[#2a293c] p-1 rounded-xl flex flex-wrap items-center gap-1 text-xs">
              {(
                [
                  { id: 'mensual', label: 'Mensual' },
                  { id: 'trimestral', label: 'Trimestral' },
                  { id: 'semestral', label: 'Semestral' },
                  { id: 'anual', label: 'Anual' },
                  { id: 'personalizado', label: 'Rango Fechas' },
                ] as Array<{ id: CashFlowPeriodPreset; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPreset(opt.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    preset === opt.id
                      ? 'bg-[#d4af37] text-black font-bold shadow'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Dynamic sub-selectors */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {preset !== 'personalizado' && (
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  aria-label="Año del período"
                  className="min-h-[40px] bg-[#191826] border border-[#2f2d45] rounded-xl px-3 py-1.5 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}

              {preset === 'mensual' && (
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  aria-label="Mes del período"
                  className="min-h-[40px] bg-[#191826] border border-[#2f2d45] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  {MONTH_OPTIONS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}

              {preset === 'trimestral' && (
                <select
                  value={selectedQuarter}
                  onChange={(e) => setSelectedQuarter(Number(e.target.value) as 1 | 2 | 3 | 4)}
                  aria-label="Trimestre"
                  className="min-h-[40px] bg-[#191826] border border-[#2f2d45] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value={1}>I Trimestre (Ene–Mar)</option>
                  <option value={2}>II Trimestre (Abr–Jun)</option>
                  <option value={3}>III Trimestre (Jul–Sep)</option>
                  <option value={4}>IV Trimestre (Oct–Dic)</option>
                </select>
              )}

              {preset === 'semestral' && (
                <select
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(Number(e.target.value) as 1 | 2)}
                  aria-label="Semestre"
                  className="min-h-[40px] bg-[#191826] border border-[#2f2d45] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value={1}>I Semestre (Ene–Jun)</option>
                  <option value={2}>II Semestre (Jul–Dic)</option>
                </select>
              )}

              {preset === 'personalizado' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 bg-[#191826] border border-[#2f2d45] rounded-xl px-2.5 py-1">
                    <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
                    <input
                      type="date"
                      value={customStart}
                      onChange={(e) => setCustomStart(e.target.value)}
                      className="bg-transparent text-white font-mono-numbers text-xs focus:outline-none min-h-[32px]"
                    />
                  </div>
                  <span className="text-gray-500">al</span>
                  <div className="flex items-center gap-1.5 bg-[#191826] border border-[#2f2d45] rounded-xl px-2.5 py-1">
                    <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
                    <input
                      type="date"
                      value={customEnd}
                      onChange={(e) => setCustomEnd(e.target.value)}
                      className="bg-transparent text-white font-mono-numbers text-xs focus:outline-none min-h-[32px]"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Currency Switcher */}
          <div className="flex items-center gap-2 self-start xl:self-auto">
            <div className="bg-[#0c0b12] border border-[#292839] p-1 rounded-xl flex items-center text-xs">
              <button
                type="button"
                onClick={() => setCurrencyMode('VES')}
                className={`min-h-[38px] px-3 py-1 rounded-lg font-bold transition-all ${
                  currencyMode === 'VES'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                Bs. VES
              </button>
              <button
                type="button"
                onClick={() => setCurrencyMode('USD')}
                className={`min-h-[38px] px-3 py-1 rounded-lg font-bold transition-all ${
                  currencyMode === 'USD'
                    ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                $ USD (BCV)
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* LIQUIDITY ALERTS CONNECTED TO AUDIT */}
      {cashFlow.liquidityAlerts.length > 0 && (
        <div
          className={`rounded-2xl p-4 border space-y-2.5 shadow-lg ${
            cashFlow.liquidityAlerts.some((a) => a.severity === 'CRITICO')
              ? 'bg-red-950/30 border-red-500/50'
              : 'bg-amber-950/25 border-amber-500/50'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-white">
              {cashFlow.liquidityAlerts.some((a) => a.severity === 'CRITICO') ? (
                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
              )}
              <span>Alertas de Liquidez & Auditoría VEN-NIF Sección 7</span>
            </div>
            {onNavigateToModule && (
              <button
                type="button"
                onClick={() => onNavigateToModule('auditoria')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#241f12] hover:bg-[#362e1a] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center gap-1.5 self-start sm:self-auto no-print"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Ver en Auditoría Inteligente</span>
              </button>
            )}
          </div>
          <div className="space-y-1.5 text-xs">
            {cashFlow.liquidityAlerts.map((al) => (
              <div
                key={al.id}
                className="bg-black/30 border border-white/10 rounded-xl px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div>
                  <span
                    className={`font-bold ${
                      al.severity === 'CRITICO' ? 'text-red-300' : 'text-amber-300'
                    }`}
                  >
                    [{al.severity}] {al.title}:{' '}
                  </span>
                  <span className="text-gray-300">{al.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4 EXECUTIVE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 shadow-lg space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
            <span>Saldo Inicial (Caja + Bancos)</span>
            <Wallet className="w-4 h-4 text-gray-400" />
          </div>
          <div className="text-lg sm:text-xl font-extrabold text-white font-mono-numbers">
            {formatMoney(cashFlow.beginningCashVES, cashFlow.beginningCashUSD)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            {formatSecondaryMoney(cashFlow.beginningCashVES, cashFlow.beginningCashUSD)} • Antes del {cashFlow.startDate}
          </div>
        </div>

        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 shadow-lg space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
            <span>Flujo Neto Operación</span>
            {cashFlow.operating.netVES >= 0 ? (
              <TrendingUp className="w-4 h-4 text-emerald-400" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-400" />
            )}
          </div>
          <div
            className={`text-lg sm:text-xl font-extrabold font-mono-numbers ${
              cashFlow.operating.netVES >= 0 ? 'text-emerald-300' : 'text-red-300'
            }`}
          >
            {formatMoney(cashFlow.operating.netVES, cashFlow.operating.netUSD)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            {formatSecondaryMoney(cashFlow.operating.netVES, cashFlow.operating.netUSD)}
          </div>
        </div>

        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 shadow-lg space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
            <span>Variación Neta Período</span>
            <Activity className="w-4 h-4 text-[#d4af37]" />
          </div>
          <div
            className={`text-lg sm:text-xl font-extrabold font-mono-numbers ${
              cashFlow.netCashVariationVES >= 0 ? 'text-[#f5de8f]' : 'text-red-300'
            }`}
          >
            {formatMoney(cashFlow.netCashVariationVES, cashFlow.netCashVariationUSD)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            Inv: {formatMoney(cashFlow.investing.netVES, cashFlow.investing.netUSD)} | Fin:{' '}
            {formatMoney(cashFlow.financing.netVES, cashFlow.financing.netUSD)}
          </div>
        </div>

        <div className="bg-gradient-to-br from-[#171624] to-[#1e1b2c] border border-[#d4af37]/50 rounded-2xl p-4 shadow-lg space-y-1">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#f5de8f] uppercase tracking-wider">
            <span>Saldo Final de Efectivo</span>
            <Landmark className="w-4 h-4 text-[#d4af37]" />
          </div>
          <div
            className={`text-lg sm:text-xl font-extrabold font-mono-numbers ${
              cashFlow.endingCashVES >= 0 ? 'text-emerald-300' : 'text-red-400'
            }`}
          >
            {formatMoney(cashFlow.endingCashVES, cashFlow.endingCashUSD)}
          </div>
          <div className="text-[11px] text-gray-300 font-mono-numbers">
            {formatSecondaryMoney(cashFlow.endingCashVES, cashFlow.endingCashUSD)} • Al {cashFlow.endDate}
          </div>
        </div>
      </div>

      {/* THREE NORMATIVE SECTIONS (VEN-NIF PYME SECTION 7) */}
      <div className="space-y-4">
        {renderActivityBlock(
          cashFlow.operating,
          'text-emerald-300',
          'bg-emerald-950/60 border-emerald-700/50 text-emerald-300'
        )}
        {renderActivityBlock(
          cashFlow.investing,
          'text-blue-300',
          'bg-blue-950/60 border-blue-700/50 text-blue-300'
        )}
        {renderActivityBlock(
          cashFlow.financing,
          'text-purple-300',
          'bg-purple-950/60 border-purple-700/50 text-purple-300'
        )}
      </div>

      {/* CONSOLIDATION SUMMARY BLOCK */}
      <div className="bg-[#12121a] border-2 border-[#d4af37]/50 rounded-2xl p-5 shadow-2xl space-y-3 print-card">
        <div className="flex items-center justify-between border-b border-[#252538] pb-2">
          <h3 className="font-serif-cpa text-base font-bold text-[#f5de8f]">
            Conciliación del Efectivo y Equivalentes de Efectivo
          </h3>
          <span className="text-[11px] text-gray-400 font-mono-numbers">
            Sección 7 VEN-NIF PYME
          </span>
        </div>

        <div className="space-y-2 text-xs sm:text-sm">
          <div className="flex justify-between items-center py-1 text-gray-300">
            <span>Efectivo neto de Actividades de Operación (A):</span>
            <span className="font-mono-numbers font-semibold text-white">
              {formatMoney(cashFlow.operating.netVES, cashFlow.operating.netUSD)}
            </span>
          </div>
          <div className="flex justify-between items-center py-1 text-gray-300">
            <span>Efectivo neto de Actividades de Inversión (B):</span>
            <span className="font-mono-numbers font-semibold text-white">
              {formatMoney(cashFlow.investing.netVES, cashFlow.investing.netUSD)}
            </span>
          </div>
          <div className="flex justify-between items-center py-1 text-gray-300">
            <span>Efectivo neto de Actividades de Financiación (C):</span>
            <span className="font-mono-numbers font-semibold text-white">
              {formatMoney(cashFlow.financing.netVES, cashFlow.financing.netUSD)}
            </span>
          </div>

          <div className="border-t border-[#28273a] pt-2 flex justify-between items-center font-bold text-[#f5de8f]">
            <span>(=) Variación Neta en Efectivo y Equivalentes (A + B + C):</span>
            <span className="font-mono-numbers">
              {formatMoney(cashFlow.netCashVariationVES, cashFlow.netCashVariationUSD)}
            </span>
          </div>
          <div className="flex justify-between items-center py-1 text-gray-300">
            <span>(+) Saldo Inicial de Efectivo y Equivalentes (Caja + Bancos):</span>
            <span className="font-mono-numbers font-semibold text-white">
              {formatMoney(cashFlow.beginningCashVES, cashFlow.beginningCashUSD)}
            </span>
          </div>
          <div className="bg-[#171626] border border-[#d4af37]/50 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 font-extrabold text-base">
            <span className="text-white">
              (=) SALDO FINAL DE EFECTIVO Y EQUIVALENTES AL {cashFlow.endDate}:
            </span>
            <div className="text-left sm:text-right font-mono-numbers">
              <div className={cashFlow.endingCashVES >= 0 ? 'text-emerald-300' : 'text-red-400'}>
                {formatMoney(cashFlow.endingCashVES, cashFlow.endingCashUSD)}
              </div>
              <div className="text-[11px] font-normal text-gray-400">
                {formatSecondaryMoney(cashFlow.endingCashVES, cashFlow.endingCashUSD)}
              </div>
            </div>
          </div>
        </div>

        {(cashFlow.internalTransfersCount > 0 || cashFlow.unreconciledBankCount > 0) && (
          <div className="pt-2 border-t border-[#222134] text-[11px] text-gray-400 space-y-1">
            {cashFlow.internalTransfersCount > 0 && (
              <div>
                • <strong className="text-gray-300">Nota sobre traspasos internos:</strong> Se excluyeron{' '}
                {cashFlow.internalTransfersCount} movimiento(s) de traslado entre cuentas propias de Caja/Bancos (volumen:{' '}
                <span className="font-mono-numbers text-gray-300">
                  Bs. {cashFlow.internalTransfersVolumeVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
                ), ya que representan cambios en la composición interna del efectivo sin efecto neto (Bs. 0,00).
              </div>
            )}
            {cashFlow.unreconciledBankCount > 0 && (
              <div>
                • <strong className="text-amber-300">Partidas bancarias en tránsito:</strong> Existen{' '}
                {cashFlow.unreconciledBankCount} partida(s) en extracto bancario sin asentar por{' '}
                <span className="font-mono-numbers text-amber-200">
                  Bs. {cashFlow.unreconciledBankVolumeVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>{' '}
                en Conciliación Bancaria.
              </div>
            )}
          </div>
        )}
      </div>

      {/* BREAKDOWN OF CASH BOXES & BANK ACCOUNTS */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-4 sm:p-5 shadow-xl space-y-4 print-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#252538] pb-3">
          <div>
            <h3 className="font-serif-cpa text-base font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#d4af37]" />
              <span>Composición de Efectivo y Equivalentes (Cajas y Bancos)</span>
            </h3>
            <p className="text-xs text-gray-400">
              Conciliación por cada Caja (General, Chica, Divisas) y Cuenta Bancaria al {cashFlow.endDate}.
            </p>
          </div>
          {onNavigateToModule && (
            <div className="flex flex-wrap gap-2 no-print">
              <button
                type="button"
                onClick={() => onNavigateToModule('caja')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1b1a28] hover:bg-[#252438] border border-[#34324a] text-xs font-semibold text-[#f5de8f] flex items-center gap-1.5"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Gestionar Cajas</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateToModule('conciliacion')}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1b1a28] hover:bg-[#252438] border border-[#34324a] text-xs font-semibold text-emerald-300 flex items-center gap-1.5"
              >
                <Landmark className="w-3.5 h-3.5" />
                <span>Conciliación Bancaria</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs min-w-[640px]">
            <thead>
              <tr className="bg-[#161524] text-gray-400 border-b border-[#252438]">
                <th className="py-2.5 px-3 text-left">Código</th>
                <th className="py-2.5 px-3 text-left">Caja / Cuenta Bancaria</th>
                <th className="py-2.5 px-3 text-right">Saldo Inicial</th>
                <th className="py-2.5 px-3 text-right text-emerald-300">Entradas</th>
                <th className="py-2.5 px-3 text-right text-amber-300">Salidas</th>
                <th className="py-2.5 px-3 text-right text-white">Saldo Final</th>
                <th className="py-2.5 px-3 text-right text-[#f5de8f]">Equiv. USD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2e] font-mono-numbers">
              {cashFlow.accountSnapshots.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-gray-500 font-sans">
                    No existen movimientos registrados en cuentas de Caja o Bancos (1.1.01.*).
                  </td>
                </tr>
              ) : (
                cashFlow.accountSnapshots.map((acc) => (
                  <tr key={acc.code} className="hover:bg-[#171625] transition-colors">
                    <td className="py-2.5 px-3 text-gray-400">{acc.code}</td>
                    <td className="py-2.5 px-3 font-sans text-white font-medium">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span>{acc.name}</span>
                        {acc.kind === 'caja_divisas' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-950 text-emerald-300 border border-emerald-700/50 font-semibold">
                            USD Efectivo
                          </span>
                        )}
                        {acc.kind === 'caja_chica' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-950 text-amber-300 border border-amber-700/50 font-semibold">
                            Fondo Fijo
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-gray-300">
                      Bs. {acc.initialVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-300">
                      Bs. {acc.inflowsVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right text-amber-300">
                      Bs. {acc.outflowsVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-bold ${
                        acc.endingVES >= 0 ? 'text-white' : 'text-red-400'
                      }`}
                    >
                      Bs. {acc.endingVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#f5de8f]">
                      ${acc.endingUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {cashFlow.accountSnapshots.length > 0 && (
              <tfoot>
                <tr className="bg-[#171626] border-t-2 border-[#3b3855] font-bold font-mono-numbers">
                  <td colSpan={2} className="py-3 px-3 text-right font-sans text-gray-200 uppercase">
                    TOTAL EFECTIVO Y EQUIVALENTES:
                  </td>
                  <td className="py-3 px-3 text-right text-gray-200">
                    Bs. {cashFlow.beginningCashVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right text-emerald-300">
                    Bs.{' '}
                    {cashFlow.accountSnapshots
                      .reduce((s, a) => s + a.inflowsVES, 0)
                      .toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right text-amber-300">
                    Bs.{' '}
                    {cashFlow.accountSnapshots
                      .reduce((s, a) => s + a.outflowsVES, 0)
                      .toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td
                    className={`py-3 px-3 text-right ${
                      cashFlow.endingCashVES >= 0 ? 'text-emerald-300' : 'text-red-400'
                    }`}
                  >
                    Bs. {cashFlow.endingCashVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right text-[#f5de8f]">
                    ${cashFlow.endingCashUSD.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* CPC Signature when configured */}
      {currentUser?.name && currentUser.name.trim().length > 0 && (
        <div className="pt-6 pb-2 flex flex-col items-center justify-center text-center space-y-1 text-xs print-card">
          <div className="w-64 border-t border-gray-400 mb-2"></div>
          <div className="font-bold text-white uppercase tracking-wider">{currentUser.name}</div>
          <div className="text-amber-300 font-mono-numbers">
            {currentUser.cpcNumber
              ? `Contador Público Colegiado - CPC N° ${currentUser.cpcNumber}`
              : 'Contador Público'}
          </div>
          {currentUser.rif && <div className="text-gray-400 font-mono-numbers">RIF: {currentUser.rif}</div>}
        </div>
      )}
    </div>
  );
};
