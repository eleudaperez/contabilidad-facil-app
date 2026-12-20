/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Printer,
  FileSpreadsheet,
  Play,
  Calendar,
  Scale,
  Landmark,
  Users,
  ArrowRight,
  Info,
  ExternalLink,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
  Download,
  FolderTree,
  Building2,
  Lock,
} from 'lucide-react';
import {
  AccountCatalogItem,
  BankStatementItem,
  BenefitAdvance,
  CashBox,
  CashCountRecord,
  CashMovement,
  Company,
  Employee,
  FiscalInvoice,
  IslrRetentionRecord,
  JournalEntry,
  ObligationItem,
  PayrollPeriod,
  SettlementRecord,
  SubscriptionPlanId,
  UserAccount,
} from '../types/accounting';
import { BrandLogo } from './BrandLogo';
import {
  AccountAuditCategory,
  AuditAreaId,
  AuditPreset,
  AuditSeverity,
  SmartAuditReport,
  resolveAuditPeriodRange,
  runSmartAudit,
} from '../utils/auditEngine';
import { GoogleDriveService } from '../services/GoogleDriveService';
import {
  buildSmartAuditAccountRows,
  exportSmartAuditToExcel,
} from '../utils/excelExport';
import { StorageService } from '../services/storageService';
import { FeatureKey, hasPlanFeature } from '../config/plansConfig';

interface Props {
  activeCompany: Company;
  user: UserAccount;
  bcvRate: number;
  journalEntries: JournalEntry[];
  invoices: FiscalInvoice[];
  bankStatements: BankStatementItem[];
  obligations: ObligationItem[];
  employees: Employee[];
  payrollPeriods: PayrollPeriod[];
  benefitAdvances: BenefitAdvance[];
  settlements: SettlementRecord[];
  chartOfAccounts: AccountCatalogItem[];
  islrRetentions?: IslrRetentionRecord[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  cashCounts?: CashCountRecord[];
  isGoogleConnected: boolean;
  allCompanies?: Company[];
  activePlanId?: SubscriptionPlanId;
  isDemoMode?: boolean;
  onRequirePlanFeature?: (feature: FeatureKey, onAllowed?: () => void) => boolean;
  onSelectCompany?: (companyId: string) => void;
  onOpenGoogleWorkspaceModal: () => void;
  onNavigate: (
    module:
      | 'dashboard'
      | 'conversational'
      | 'diario_mayor'
      | 'libros_iva'
      | 'conciliacion'
      | 'caja'
      | 'estados_financieros'
      | 'inventarios'
      | 'declaracion_iva'
      | 'retenciones_islr'
      | 'seniat_ref'
      | 'obligaciones'
      | 'plan_cuentas'
      | 'nomina'
      | 'auditoria'
      | 'flujo_efectivo'
  ) => void;
  onToast?: (msg: string) => void;
}

const formatBs = (val: number): string =>
  `Bs. ${(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const SmartAuditModule: React.FC<Props> = ({
  activeCompany,
  user,
  bcvRate,
  journalEntries,
  invoices,
  bankStatements,
  obligations,
  employees,
  payrollPeriods,
  benefitAdvances,
  settlements,
  chartOfAccounts,
  islrRetentions = [],
  cashBoxes = [],
  cashMovements = [],
  cashCounts = [],
  isGoogleConnected,
  allCompanies = [],
  activePlanId = 'firma_contable',
  isDemoMode = false,
  onRequirePlanFeature,
  onSelectCompany,
  onOpenGoogleWorkspaceModal,
  onNavigate,
  onToast,
}) => {
  // Initialize defaults from activeCompany.fiscalPeriod (e.g., "2026-10")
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

  const [preset, setPreset] = useState<AuditPreset>('mensual');
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth);
  const [selectedFortnight, setSelectedFortnight] = useState<1 | 2>(1);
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

  const [areaFilter, setAreaFilter] = useState<'all' | AuditAreaId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AuditSeverity>('all');
  const [activeAuditTab, setActiveAuditTab] = useState<'resumen' | 'cuentas' | 'multi_entidad'>('resumen');
  const canUseMultiEntityAudit = isDemoMode || hasPlanFeature(activePlanId, 'multi_entity_audit');
  const canExportOfficeAndPrint = isDemoMode || hasPlanFeature(activePlanId, 'office_and_print');
  const [accountTypeFilter, setAccountTypeFilter] = useState<'all' | AccountAuditCategory>('all');
  const [accountStatusFilter, setAccountStatusFilter] = useState<'all' | AuditSeverity>('all');
  const [accountSearch, setAccountSearch] = useState<string>('');
  const [expandedAccountCode, setExpandedAccountCode] = useState<string | null>(null);
  const [auditRunNonce, setAuditRunNonce] = useState<number>(1);
  const [isExportingSheets, setIsExportingSheets] = useState<boolean>(false);
  const [sheetExportResult, setSheetExportResult] = useState<{
    url?: string;
    error?: string;
  } | null>(null);

  const periodRange = useMemo(
    () =>
      resolveAuditPeriodRange({
        preset,
        year: selectedYear,
        month: selectedMonth,
        fortnight: selectedFortnight,
        quarter: selectedQuarter,
        semester: selectedSemester,
        customStart,
        customEnd,
      }),
    [
      preset,
      selectedYear,
      selectedMonth,
      selectedFortnight,
      selectedQuarter,
      selectedSemester,
      customStart,
      customEnd,
    ]
  );

  const { report, auditError } = useMemo<{ report: SmartAuditReport; auditError: string | null }>(() => {
    void auditRunNonce;
    try {
      const computed = runSmartAudit({
        company: activeCompany,
        journalEntries,
        invoices,
        bankStatements,
        obligations,
        employees,
        payrollPeriods,
        benefitAdvances,
        settlements,
        chartOfAccounts,
        islrRetentions,
        cashBoxes,
        cashMovements,
        cashCounts,
        bcvRate,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        periodLabel: periodRange.periodLabel,
        preset,
      });
      return { report: computed, auditError: null };
    } catch {
      const emptyFallback: SmartAuditReport = {
        generatedAt: new Date().toISOString(),
        companyId: activeCompany.id,
        companyName: activeCompany.name,
        companyRif: activeCompany.rif,
        isSpecialTaxpayer: activeCompany.isSpecialTaxpayer,
        preset,
        periodLabel: periodRange.periodLabel,
        startDate: periodRange.startDate,
        endDate: periodRange.endDate,
        overallStatus: 'ADVERTENCIA',
        totals: { ok: 0, warning: 1, critical: 0, totalChecks: 0 },
        metrics: {
          entriesCount: 0,
          totalDebitVES: 0,
          totalCreditVES: 0,
          unbalancedEntriesCount: 0,
          negativeAssetAccountsCount: 0,
          unreconciledBankCount: 0,
          unpostedInvoicesCount: 0,
          salesInvoicesCount: 0,
          purchaseInvoicesCount: 0,
          debitFiscalBooksVES: 0,
          creditFiscalBooksVES: 0,
          debitFiscalLedgerVES: 0,
          creditFiscalLedgerVES: 0,
          vatRetainedPracticedVES: 0,
          vatRetainedReceivedVES: 0,
          islrRetainedLedgerVES: 0,
          igtfBooksVES: 0,
          igtfLedgerVES: 0,
          activeEmployeesCount: 0,
          payrollPeriodsInRange: 0,
          overdueParafiscalesCount: 0,
          pendingParafiscalesCount: 0,
          dualSeveranceReserveVES: 0,
          recordedSeveranceLiabilityVES: 0,
        },
        areas: [],
        findings: [],
        accountAudit: {
          totalEvaluated: 0,
          okCount: 0,
          warningCount: 0,
          criticalCount: 0,
          byType: {
            ACTIVO: 0,
            PASIVO: 0,
            PATRIMONIO: 0,
            INGRESOS: 0,
            COSTOS: 0,
            GASTOS: 0,
          },
          accounts: [],
        },
      };
      return {
        report: emptyFallback,
        auditError: 'Algunos registros del período presentaron formato incompleto; se muestra un resumen seguro. Verifique fechas o montos faltantes.',
      };
    }
  }, [
    auditRunNonce,
    activeCompany,
    bcvRate,
    journalEntries,
    invoices,
    bankStatements,
    obligations,
    employees,
    payrollPeriods,
    benefitAdvances,
    settlements,
    chartOfAccounts,
    islrRetentions,
    cashBoxes,
    cashMovements,
    cashCounts,
    periodRange,
    preset,
  ]);

  const filteredAreas = useMemo(() => {
    return report.areas
      .filter((a) => areaFilter === 'all' || a.area === areaFilter)
      .map((a) => ({
        ...a,
        findings: a.findings.filter(
          (f) => statusFilter === 'all' || f.status === statusFilter
        ),
      }))
      .filter((a) => a.findings.length > 0);
  }, [report.areas, areaFilter, statusFilter]);

  const filteredAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return report.accountAudit.accounts.filter((acc) => {
      if (accountTypeFilter !== 'all' && acc.accountType !== accountTypeFilter) return false;
      if (accountStatusFilter !== 'all' && acc.status !== accountStatusFilter) return false;
      if (q) {
        const hitCode = acc.code.toLowerCase().includes(q);
        const hitName = acc.name.toLowerCase().includes(q);
        const hitDiag = acc.findingTitle.toLowerCase().includes(q);
        if (!hitCode && !hitName && !hitDiag) return false;
      }
      return true;
    });
  }, [report.accountAudit.accounts, accountTypeFilter, accountStatusFilter, accountSearch]);

  const handleRunAudit = () => {
    setAuditRunNonce((n) => n + 1);
    onToast?.(`Auditoría ejecutada para: ${periodRange.periodLabel}`);
  };

  const handleExportToGoogleSheets = async () => {
    setSheetExportResult(null);
    if (!isGoogleConnected && !GoogleDriveService.isConnected()) {
      onToast?.('Conecte su cuenta de Google Workspace para exportar el Informe a Google Sheets.');
      onOpenGoogleWorkspaceModal();
      return;
    }

    setIsExportingSheets(true);
    try {
      const sheetsData: Array<{ title: string; rows: any[][] }> = [
        {
          title: 'Resumen Ejecutivo',
          rows: [
            ['INFORME DE AUDITORÍA CONTABLE, TRIBUTARIA Y LABORAL'],
            ['Razón Social', report.companyName],
            ['RIF', report.companyRif],
            [
              'Régimen Tributario',
              report.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario',
            ],
            ['Lapso Auditado', report.periodLabel],
            ['Fecha Inicio', report.startDate],
            ['Fecha Fin', report.endDate],
            ['Dictamen General', report.overallStatus],
            ['Checks OK', report.totals.ok],
            ['Advertencias', report.totals.warning],
            ['Hallazgos Críticos', report.totals.critical],
            [''],
            ['Indicador Cuantitativo', 'Valor (Bs.)'],
            ['Asientos en Diario del Lapso', report.metrics.entriesCount],
            ['Total Debe (Lapso)', Number(report.metrics.totalDebitVES.toFixed(2))],
            ['Total Haber (Lapso)', Number(report.metrics.totalCreditVES.toFixed(2))],
            ['Débito Fiscal IVA Libros', Number(report.metrics.debitFiscalBooksVES.toFixed(2))],
            ['Débito Fiscal IVA Mayor', Number(report.metrics.debitFiscalLedgerVES.toFixed(2))],
            ['Crédito Fiscal IVA Libros', Number(report.metrics.creditFiscalBooksVES.toFixed(2))],
            ['Crédito Fiscal IVA Mayor', Number(report.metrics.creditFiscalLedgerVES.toFixed(2))],
            ['Retenciones IVA Practicadas', Number(report.metrics.vatRetainedPracticedVES.toFixed(2))],
            ['Retenciones IVA Soportadas', Number(report.metrics.vatRetainedReceivedVES.toFixed(2))],
            ['Retenciones ISLR Mayor', Number(report.metrics.islrRetainedLedgerVES.toFixed(2))],
            ['IGTF 3% Libros', Number(report.metrics.igtfBooksVES.toFixed(2))],
            ['Reserva Dual LOTTT (Prestaciones)', Number(report.metrics.dualSeveranceReserveVES.toFixed(2))],
            [''],
            ['Auditoría por Cuenta (Plan de Cuentas y Mayor)', 'Cantidad'],
            ['Cuentas Evaluadas', report.accountAudit.totalEvaluated],
            ['Cuentas OK', report.accountAudit.okCount],
            ['Cuentas Advertencia', report.accountAudit.warningCount],
            ['Cuentas Críticas', report.accountAudit.criticalCount],
          ],
        },
      ];

      const areaSheetTitles: Record<AuditAreaId, string> = {
        contable: 'Auditoría Contable',
        tributaria: 'Auditoría Tributaria',
        laboral: 'Auditoría Laboral LOTTT',
      };

      report.areas.forEach((area) => {
        const rows: any[][] = [
          ['ID', 'Prueba / Control', 'Semáforo', 'Resumen del Hallazgo', 'Base Legal', 'Recomendación', 'Detalles'],
        ];
        area.findings.forEach((f) => {
          rows.push([
            f.id,
            f.title,
            f.status,
            f.summary,
            f.legalBasis,
            f.recommendation,
            f.details.join(' | '),
          ]);
        });
        sheetsData.push({ title: areaSheetTitles[area.area], rows });
      });

      sheetsData.push({
        title: 'Auditoría de Cuentas',
        rows: buildSmartAuditAccountRows(report),
      });

      const title = `Auditoria_${activeCompany.rif}_${report.startDate}_${report.endDate}`;
      const res = await GoogleDriveService.exportReportToGoogleSheet(
        title,
        sheetsData,
        activeCompany.name
      );
      setSheetExportResult({ url: res.spreadsheetUrl });
      onToast?.('¡Informe de Auditoría exportado a Google Sheets exitosamente!');
    } catch (err: any) {
      console.error(err);
      setSheetExportResult({
        error: err?.message || 'Error al exportar a Google Sheets. Verifique su sesión de Google.',
      });
    } finally {
      setIsExportingSheets(false);
    }
  };

  const renderStatusBadge = (status: AuditSeverity, large = false) => {
    const sizeCls = large ? 'px-3 py-1 text-xs' : 'px-2.5 py-0.5 text-[11px]';
    if (status === 'OK') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full font-bold border bg-emerald-950/70 text-emerald-300 border-emerald-700/60 print:bg-emerald-50 print:text-emerald-800 print:border-emerald-400 ${sizeCls}`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>OK</span>
        </span>
      );
    }
    if (status === 'ADVERTENCIA') {
      return (
        <span
          className={`inline-flex items-center gap-1.5 rounded-full font-bold border bg-amber-950/70 text-amber-300 border-amber-700/60 print:bg-amber-50 print:text-amber-800 print:border-amber-400 ${sizeCls}`}
        >
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>Advertencia</span>
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full font-bold border bg-red-950/70 text-red-300 border-red-700/60 print:bg-red-50 print:text-red-800 print:border-red-400 ${sizeCls}`}
      >
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Crítico</span>
      </span>
    );
  };

  const presetOptions: Array<{ id: AuditPreset; label: string }> = [
    { id: 'quincenal', label: 'Quincenal' },
    { id: 'mensual', label: 'Mensual' },
    { id: 'trimestral', label: 'Trimestral' },
    { id: 'semestral', label: 'Semestral' },
    { id: 'anual', label: 'Ejercicio Anual' },
    { id: 'personalizado', label: 'Personalizado' },
  ];

  const monthNames = [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ];

  const years = [initialYear - 2, initialYear - 1, initialYear, initialYear + 1];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* ============================================================== */}
      {/* TOP CONTROL & CONFIGURABLE PERIOD SELECTOR (NO-PRINT)          */}
      {/* ============================================================== */}
      <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#242136] pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#262015] border border-[#d4af37]/40 text-[#f5de8f]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Auditoría Inteligente VEN-NIF • SENIAT • LOTTT</span>
              </span>
              <span className="text-xs text-gray-400 font-mono-numbers">
                {activeCompany.name} • {activeCompany.rif}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              Auditor Contable & Fiscal por Lapso
            </h1>
            <p className="text-xs text-gray-400 max-w-3xl leading-relaxed">
              Evaluación automatizada por período configurable sobre partida doble, saldos de activos/bancos,
              cruce Libros IVA vs. Forma 30, retenciones IVA/ISLR, IGTF 3% y cumplimiento parafiscal LOTTT.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRunAudit}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Ejecutar Auditoría</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const runExport = () => {
                  try {
                    exportSmartAuditToExcel(activeCompany, report);
                    onToast?.('Informe de Auditoría (incluyendo Cuentas) exportado a Excel.');
                  } catch {
                    onToast?.('No se pudo generar el archivo Excel de auditoría.');
                  }
                };
                if (onRequirePlanFeature) {
                  onRequirePlanFeature('office_and_print', runExport);
                  return;
                }
                runExport();
              }}
              className="px-3.5 py-2.5 rounded-xl bg-[#1b1a28] hover:bg-[#262438] border border-[#36334f] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Exportar Excel</span>
              {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (onRequirePlanFeature) {
                  onRequirePlanFeature('office_and_print', () => window.print());
                  return;
                }
                window.print();
              }}
              className="px-3.5 py-2.5 rounded-xl bg-[#1b1a28] hover:bg-[#262438] border border-[#36334f] text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 text-[#d4af37]" />
              <span>Exportar PDF / Imprimir</span>
              {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
            </button>

            <button
              type="button"
              disabled={isExportingSheets}
              onClick={handleExportToGoogleSheets}
              className="px-3.5 py-2.5 rounded-xl bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              <span>{isExportingSheets ? 'Exportando...' : 'Exportar Google Sheets'}</span>
            </button>
          </div>
        </div>

        {auditError && (
          <div className="p-3 rounded-xl border bg-amber-950/50 border-amber-600/60 text-amber-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{auditError}</span>
          </div>
        )}

        {/* Google Sheets Export Feedback */}
        {sheetExportResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              sheetExportResult.error
                ? 'bg-red-950/50 border-red-700/60 text-red-200'
                : 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
            }`}
          >
            <span>
              {sheetExportResult.error
                ? sheetExportResult.error
                : 'Informe de Auditoría guardado exitosamente en Google Sheets (carpeta Libros y Reportes).'}
            </span>
            {sheetExportResult.url && (
              <a
                href={sheetExportResult.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-bold text-emerald-300 underline hover:text-white"
              >
                <span>Abrir en Google Sheets</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}

        {/* Period Selector Grid */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-300">
            <Calendar className="w-4 h-4 text-[#d4af37]" />
            <span>Selector de Lapso Configurable:</span>
          </div>

          {/* Preset Pills */}
          <div className="flex flex-wrap gap-1.5">
            {presetOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPreset(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap ${
                  preset === opt.id
                    ? 'bg-[#d4af37] text-black border-[#d4af37] font-bold shadow'
                    : 'bg-[#171625] text-gray-300 border-[#2c2940] hover:border-[#d4af37]/50 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Contextual Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-1">
            {preset !== 'personalizado' && (
              <div>
                <label className="block text-gray-400 mb-1">Año Fiscal:</label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                >
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {(preset === 'quincenal' || preset === 'mensual') && (
              <div>
                <label className="block text-gray-400 mb-1">Mes:</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                >
                  {monthNames.map((name, idx) => (
                    <option key={name} value={idx + 1}>
                      {String(idx + 1).padStart(2, '0')} - {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {preset === 'quincenal' && (
              <div>
                <label className="block text-gray-400 mb-1">Quincena:</label>
                <select
                  value={selectedFortnight}
                  onChange={(e) => setSelectedFortnight(parseInt(e.target.value, 10) as 1 | 2)}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                >
                  <option value={1}>1ra Quincena (01 al 15)</option>
                  <option value={2}>2da Quincena (16 al cierre)</option>
                </select>
              </div>
            )}

            {preset === 'trimestral' && (
              <div>
                <label className="block text-gray-400 mb-1">Trimestre:</label>
                <select
                  value={selectedQuarter}
                  onChange={(e) =>
                    setSelectedQuarter(parseInt(e.target.value, 10) as 1 | 2 | 3 | 4)
                  }
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                >
                  <option value={1}>I Trimestre (Ene–Mar)</option>
                  <option value={2}>II Trimestre (Abr–Jun)</option>
                  <option value={3}>III Trimestre (Jul–Sep)</option>
                  <option value={4}>IV Trimestre (Oct–Dic)</option>
                </select>
              </div>
            )}

            {preset === 'semestral' && (
              <div>
                <label className="block text-gray-400 mb-1">Semestre:</label>
                <select
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(parseInt(e.target.value, 10) as 1 | 2)}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                >
                  <option value={1}>I Semestre (Enero–Junio)</option>
                  <option value={2}>II Semestre (Julio–Diciembre)</option>
                </select>
              </div>
            )}

            {preset === 'personalizado' && (
              <>
                <div>
                  <label className="block text-gray-400 mb-1">Fecha Inicio:</label>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) => setCustomStart(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Fecha Fin:</label>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) => setCustomEnd(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                </div>
              </>
            )}

            <div className="bg-[#171625] border border-[#2d2a42] rounded-xl px-3.5 py-2 flex flex-col justify-center">
              <span className="text-[10px] text-gray-400 uppercase">Rango Efectivo Evaluado</span>
              <span className="font-mono-numbers font-bold text-[#f5de8f] text-xs">
                {periodRange.startDate} → {periodRange.endDate}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================== */}
      {/* INFORME DE AUDITORÍA DEL LAPSO (PRINTABLE PAPER CONTAINER)     */}
      {/* ============================================================== */}
      <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 sm:p-6 shadow-2xl space-y-6 print-paper-report">
        {/* Formal Report Letterhead */}
        <div className="border-b border-[#27243a] pb-4 flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={activeCompany.name || 'Contabilidad Fácil'}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#d4af37]">
                INFORME DE AUDITORÍA CONTABLE, FISCAL Y LABORAL DEL LAPSO
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white uppercase">
                {activeCompany.name}
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers flex flex-wrap gap-x-3 gap-y-0.5">
                <span>
                  <strong>RIF:</strong> {activeCompany.rif}
                </span>
                <span>
                  <strong>Régimen:</strong>{' '}
                  {activeCompany.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario'}
                </span>
                <span>
                  <strong>Tasa BCV Ref.:</strong>{' '}
                  {bcvRate > 0 ? `Bs. ${bcvRate.toFixed(2)}` : 'Sin tasa'}
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                <strong>Dirección Fiscal:</strong> {activeCompany.address || 'Domicilio fiscal registrado'}
              </p>
            </div>
          </div>

          <div className="md:text-right space-y-1.5 shrink-0">
            <div>{renderStatusBadge(report.overallStatus, true)}</div>
            <div className="text-xs font-semibold text-white">{report.periodLabel}</div>
            <div className="text-[11px] text-gray-400 font-mono-numbers">
              Período: {report.startDate} al {report.endDate}
            </div>
            <div className="text-[10px] text-gray-500 font-mono-numbers">
              Emitido: {new Date(report.generatedAt).toLocaleString('es-VE')}
            </div>
          </div>
        </div>

        {/* 3 Area Traffic-Light Overview Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {report.areas.map((area) => {
            const Icon =
              area.area === 'contable' ? Scale : area.area === 'tributaria' ? Landmark : Users;
            const isSelected = areaFilter === area.area;
            return (
              <button
                key={area.area}
                type="button"
                onClick={() => setAreaFilter(isSelected ? 'all' : area.area)}
                className={`text-left rounded-2xl p-4 border transition-all space-y-2.5 ${
                  isSelected
                    ? 'bg-[#1a1828] border-[#d4af37] ring-1 ring-[#d4af37]/40'
                    : 'bg-[#161522] border-[#2c2940] hover:border-[#413c5e]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="p-2 rounded-xl bg-[#201d32] text-[#d4af37] shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-xs sm:text-sm leading-snug">
                        {area.title}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">{renderStatusBadge(area.status)}</div>
                </div>

                <p className="text-[11px] text-gray-400 leading-snug">{area.subtitle}</p>

                <div className="flex items-center gap-3 pt-1 border-t border-[#242136] text-[11px] font-mono-numbers">
                  <span className="text-emerald-400 font-semibold">{area.okCount} OK</span>
                  <span className="text-amber-400 font-semibold">{area.warningCount} Adv.</span>
                  <span className="text-red-400 font-semibold">{area.criticalCount} Crít.</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quantitative Cross-Check Strip */}
        <div className="bg-[#161522] border border-[#2a273d] rounded-xl p-4">
          <div className="text-xs font-bold text-white mb-3 flex items-center gap-2">
            <Info className="w-4 h-4 text-[#d4af37]" />
            <span>Cuadro Comparativo de Cifras Auditadas ({report.periodLabel})</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs font-mono-numbers">
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">Diario Debe / Haber</span>
              <strong className="text-white block">{formatBs(report.metrics.totalDebitVES)}</strong>
              <span className="text-[10px] text-gray-400">
                {report.metrics.entriesCount} asiento(s)
              </span>
            </div>
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">Débito Fiscal (Libros / Mayor)</span>
              <strong className="text-emerald-400 block">
                {formatBs(report.metrics.debitFiscalBooksVES)}
              </strong>
              <span className="text-[10px] text-gray-400">
                Mayor: {formatBs(report.metrics.debitFiscalLedgerVES)}
              </span>
            </div>
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">Crédito Fiscal (Libros / Mayor)</span>
              <strong className="text-amber-300 block">
                {formatBs(report.metrics.creditFiscalBooksVES)}
              </strong>
              <span className="text-[10px] text-gray-400">
                Mayor: {formatBs(report.metrics.creditFiscalLedgerVES)}
              </span>
            </div>
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">Retenciones IVA / ISLR</span>
              <strong className="text-white block">
                {formatBs(report.metrics.vatRetainedPracticedVES)}
              </strong>
              <span className="text-[10px] text-gray-400">
                ISLR: {formatBs(report.metrics.islrRetainedLedgerVES)}
              </span>
            </div>
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">IGTF 3% (Libros / Mayor)</span>
              <strong className="text-purple-300 block">{formatBs(report.metrics.igtfBooksVES)}</strong>
              <span className="text-[10px] text-gray-400">
                Mayor: {formatBs(report.metrics.igtfLedgerVES)}
              </span>
            </div>
            <div className="bg-[#100f18] border border-[#252236] rounded-lg p-2.5">
              <span className="text-[10px] text-gray-400 block font-sans">Reserva Dual LOTTT</span>
              <strong className="text-blue-300 block">
                {formatBs(report.metrics.dualSeveranceReserveVES)}
              </strong>
              <span className="text-[10px] text-gray-400">
                {report.metrics.activeEmployeesCount} trabajador(es)
              </span>
            </div>
          </div>
        </div>

        {/* Audit View Switcher Tabs (NO-PRINT) */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#27243a] pb-3 no-print">
          <button
            type="button"
            onClick={() => setActiveAuditTab('resumen')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all whitespace-nowrap ${
              activeAuditTab === 'resumen'
                ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black border-[#d4af37] shadow'
                : 'bg-[#171625] text-gray-300 border-[#2d2a42] hover:text-white hover:border-[#d4af37]/50'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>1. Controles Generales (Áreas)</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-numbers ${
                activeAuditTab === 'resumen' ? 'bg-black/20 text-black' : 'bg-[#252338] text-gray-300'
              }`}
            >
              {report.totals.totalChecks}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveAuditTab('cuentas')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all whitespace-nowrap ${
              activeAuditTab === 'cuentas'
                ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black border-[#d4af37] shadow'
                : 'bg-[#171625] text-gray-300 border-[#2d2a42] hover:text-white hover:border-[#d4af37]/50'
            }`}
          >
            <FolderTree className="w-4 h-4" />
            <span>2. Auditoría de Cuentas (Plan de Cuentas y Mayor)</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-numbers ${
                report.accountAudit.criticalCount > 0
                  ? 'bg-red-600 text-white'
                  : report.accountAudit.warningCount > 0
                  ? 'bg-amber-500 text-black'
                  : activeAuditTab === 'cuentas'
                  ? 'bg-black/20 text-black'
                  : 'bg-emerald-900/70 text-emerald-300'
              }`}
            >
              {report.accountAudit.totalEvaluated}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!canUseMultiEntityAudit && onRequirePlanFeature) {
                onRequirePlanFeature('multi_entity_audit', () =>
                  setActiveAuditTab('multi_entidad')
                );
                return;
              }
              setActiveAuditTab('multi_entidad');
            }}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 border transition-all whitespace-nowrap cursor-pointer ${
              activeAuditTab === 'multi_entidad'
                ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black border-[#d4af37] shadow'
                : 'bg-[#171625] text-gray-300 border-[#2d2a42] hover:text-white hover:border-[#d4af37]/50'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>3. Auditoría Multi-Entidad (Consolidado)</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-numbers ${
                activeAuditTab === 'multi_entidad'
                  ? 'bg-black/20 text-black'
                  : 'bg-emerald-950/80 text-emerald-300'
              }`}
            >
              {allCompanies.length > 0 ? allCompanies.length : 1}
            </span>
            {!canUseMultiEntityAudit && <Lock className="w-3.5 h-3.5 text-amber-400" />}
          </button>
        </div>

        {/* ============================================================== */}
        {/* TAB 1: CONTROLES GENERALES (ÁREAS)                            */}
        {/* ============================================================== */}
        {activeAuditTab === 'resumen' && (
          <>
            {/* Filter Bar (NO-PRINT) */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-y border-[#232034] py-2.5 text-xs no-print">
              <div className="flex flex-wrap items-center gap-1.5">
                <Filter className="w-3.5 h-3.5 text-gray-400 mr-1" />
                <span className="text-gray-400">Área:</span>
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'contable', label: 'Contable' },
                    { id: 'tributaria', label: 'Tributaria' },
                    { id: 'laboral', label: 'Laboral' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAreaFilter(item.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                      areaFilter === item.id
                        ? 'bg-[#2a2515] border-[#d4af37] text-[#f5de8f]'
                        : 'bg-[#171624] border-[#2d2a3f] text-gray-400 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-gray-400">Semáforo:</span>
                {(
                  [
                    { id: 'all', label: `Todos (${report.totals.totalChecks})` },
                    { id: 'CRITICO', label: `Crítico (${report.totals.critical})` },
                    { id: 'ADVERTENCIA', label: `Advertencia (${report.totals.warning})` },
                    { id: 'OK', label: `OK (${report.totals.ok})` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStatusFilter(s.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                      statusFilter === s.id
                        ? 'bg-[#2a2515] border-[#d4af37] text-[#f5de8f]'
                        : 'bg-[#171624] border-[#2d2a3f] text-gray-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Findings per Area */}
            <div className="space-y-5">
              {filteredAreas.length === 0 ? (
                <div className="p-6 text-center text-xs text-gray-400 border border-[#27243a] rounded-xl">
                  No hay hallazgos con el filtro de semáforo seleccionado.
                </div>
              ) : (
                filteredAreas.map((area) => (
                  <div key={area.area} className="space-y-3">
                    <div className="flex items-center justify-between border-b border-[#27243a] pb-1.5">
                      <h3 className="text-sm font-bold text-[#f5de8f]">{area.title}</h3>
                      {renderStatusBadge(area.status)}
                    </div>

                    <div className="space-y-3">
                      {area.findings.map((finding) => (
                        <div
                          key={finding.id}
                          className="bg-[#161522] border border-[#2c2940] rounded-xl p-4 space-y-2.5"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-0.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[10px] text-gray-400 bg-[#100f18] px-2 py-0.5 rounded border border-[#282538]">
                                  {finding.id}
                                </span>
                                <h4 className="font-bold text-white text-sm">{finding.title}</h4>
                              </div>
                              <div className="text-[11px] text-gray-400">
                                <strong>Base Normativa:</strong> {finding.legalBasis}
                              </div>
                            </div>
                            <div className="shrink-0">{renderStatusBadge(finding.status)}</div>
                          </div>

                          <p className="text-xs text-gray-200 leading-relaxed">{finding.summary}</p>

                          {finding.details.length > 0 && (
                            <ul className="bg-[#100f18] border border-[#232034] rounded-lg p-3 space-y-1 text-[11px] text-gray-300 font-mono-numbers">
                              {finding.details.map((line, i) => (
                                <li key={i} className="flex items-start gap-2">
                                  <span className="text-[#d4af37] select-none">&bull;</span>
                                  <span className="break-words">{line}</span>
                                </li>
                              ))}
                            </ul>
                          )}

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1 text-xs">
                            <div className="text-[11px] text-amber-200/90">
                              <strong>Acción Sugerida:</strong> {finding.recommendation}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto no-print">
                              {finding.id === 'A6-CUENTAS-MAYOR' && (
                                <button
                                  type="button"
                                  onClick={() => setActiveAuditTab('cuentas')}
                                  className="px-3 py-1.5 rounded-lg bg-[#2a2312] hover:bg-[#3a3018] border border-[#d4af37]/60 text-[#f5de8f] text-[11px] font-bold inline-flex items-center gap-1.5"
                                >
                                  <FolderTree className="w-3.5 h-3.5" />
                                  <span>Ver detalle por cuenta</span>
                                </button>
                              )}
                              {finding.targetModule && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate(finding.targetModule!)}
                                  className="px-3 py-1.5 rounded-lg bg-[#201e30] hover:bg-[#2d2942] border border-[#3a3654] text-[#f5de8f] text-[11px] font-semibold inline-flex items-center gap-1.5"
                                >
                                  <span>Revisar módulo</span>
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        {/* ============================================================== */}
        {/* TAB 2: AUDITORÍA DE CUENTAS (PLAN DE CUENTAS Y LIBRO MAYOR)    */}
        {/* ============================================================== */}
        <div className={activeAuditTab === 'cuentas' ? 'space-y-4' : 'hidden print:block print:space-y-4'}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#27243a] pb-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#f5de8f] flex items-center gap-2">
                <FolderTree className="w-4 h-4 text-[#d4af37]" />
                <span>Auditoría por Cuenta (Plan de Cuentas y Libro Mayor)</span>
              </h3>
              <p className="text-[11px] text-gray-400">
                Evaluación de saldos iniciales, movimientos del lapso, naturaleza contable (Deudora/Acreedora) y cruces auxiliares.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => onNavigate('plan_cuentas')}
                className="px-3 py-1.5 rounded-lg bg-[#1d1c2b] hover:bg-[#2a283e] border border-[#383450] text-gray-200 text-[11px] font-semibold inline-flex items-center gap-1.5"
              >
                <span>Plan de Cuentas</span>
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('diario_mayor')}
                className="px-3 py-1.5 rounded-lg bg-[#1d1c2b] hover:bg-[#2a283e] border border-[#383450] text-[#f5de8f] text-[11px] font-semibold inline-flex items-center gap-1.5"
              >
                <span>Libro Diario & Mayor</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3">
              <span className="text-[10px] text-gray-400 uppercase block">Cuentas Evaluadas</span>
              <strong className="text-lg font-black text-white font-mono-numbers">
                {report.accountAudit.totalEvaluated}
              </strong>
            </div>
            <div className="bg-[#161522] border border-emerald-700/40 rounded-xl p-3">
              <span className="text-[10px] text-emerald-300 uppercase block">Conformes (OK)</span>
              <strong className="text-lg font-black text-emerald-400 font-mono-numbers">
                {report.accountAudit.okCount}
              </strong>
            </div>
            <div className="bg-[#161522] border border-amber-700/40 rounded-xl p-3">
              <span className="text-[10px] text-amber-300 uppercase block">Advertencias</span>
              <strong className="text-lg font-black text-amber-400 font-mono-numbers">
                {report.accountAudit.warningCount}
              </strong>
            </div>
            <div className="bg-[#161522] border border-red-700/40 rounded-xl p-3">
              <span className="text-[10px] text-red-300 uppercase block">Saldos Críticos</span>
              <strong className="text-lg font-black text-red-400 font-mono-numbers">
                {report.accountAudit.criticalCount}
              </strong>
            </div>
          </div>

          {/* Search & Filters (NO-PRINT) */}
          <div className="bg-[#161522] border border-[#2a273d] rounded-xl p-3.5 space-y-3 text-xs no-print">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={accountSearch}
                  onChange={(e) => setAccountSearch(e.target.value)}
                  placeholder="Buscar por código (ej. 1.1.01) o nombre de cuenta..."
                  className="w-full bg-[#0e0e15] border border-[#312e46] focus:border-[#d4af37] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-gray-400 text-[11px] mr-1">Severidad:</span>
                {(
                  [
                    { id: 'all', label: `Todas (${report.accountAudit.totalEvaluated})` },
                    { id: 'CRITICO', label: `Crítico (${report.accountAudit.criticalCount})` },
                    { id: 'ADVERTENCIA', label: `Advertencia (${report.accountAudit.warningCount})` },
                    { id: 'OK', label: `OK (${report.accountAudit.okCount})` },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setAccountStatusFilter(s.id)}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium ${
                      accountStatusFilter === s.id
                        ? 'bg-[#2a2515] border-[#d4af37] text-[#f5de8f]'
                        : 'bg-[#100f18] border-[#2d2a3f] text-gray-400 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#242136]">
              <span className="text-gray-400 text-[11px] mr-1">Tipo de Cuenta:</span>
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'ACTIVO', label: `Activo (${report.accountAudit.byType.ACTIVO})` },
                  { id: 'PASIVO', label: `Pasivo (${report.accountAudit.byType.PASIVO})` },
                  { id: 'PATRIMONIO', label: `Patrimonio (${report.accountAudit.byType.PATRIMONIO})` },
                  { id: 'INGRESOS', label: `Ingresos (${report.accountAudit.byType.INGRESOS})` },
                  { id: 'COSTOS', label: `Costos (${report.accountAudit.byType.COSTOS})` },
                  { id: 'GASTOS', label: `Gastos (${report.accountAudit.byType.GASTOS})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAccountTypeFilter(t.id)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                    accountTypeFilter === t.id
                      ? 'bg-[#2a2515] border-[#d4af37] text-[#f5de8f]'
                      : 'bg-[#100f18] border-[#2d2a3f] text-gray-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Accounts Audit List (Expandable Cards + Desktop Table-aligned Columns) */}
          {filteredAccounts.length === 0 ? (
            <div className="p-6 text-center text-xs text-gray-400 border border-[#27243a] rounded-xl">
              No se encontraron cuentas activas con los filtros seleccionados en el lapso {report.startDate} al {report.endDate}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredAccounts.map((acc) => {
                const isExpanded = expandedAccountCode === acc.code;
                const borderCls =
                  acc.status === 'CRITICO'
                    ? 'border-red-600/60 bg-red-950/15'
                    : acc.status === 'ADVERTENCIA'
                    ? 'border-amber-600/50 bg-amber-950/10'
                    : 'border-[#2c2940] bg-[#161522]';
                return (
                  <div
                    key={acc.code}
                    className={`rounded-xl border transition-all overflow-hidden ${borderCls}`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedAccountCode(isExpanded ? null : acc.code)
                      }
                      className="w-full text-left p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#f5de8f] bg-[#100f18] px-2 py-0.5 rounded border border-[#312d45]">
                            {acc.code}
                          </span>
                          <span className="font-bold text-white text-xs sm:text-sm break-words">
                            {acc.name}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#1d1b2d] text-gray-300 border border-[#322f4a] font-semibold">
                            {acc.accountType}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-[#141320] text-gray-400 border border-[#28253a]">
                            Nat. {acc.nature}
                            {acc.isContraAccount ? ' (Correctora)' : ''}
                          </span>
                          {!acc.isRegisteredInCatalog && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950/70 text-amber-300 border border-amber-700/50">
                              Fuera de catálogo
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-gray-300">
                          {acc.findingTitle}
                        </div>
                      </div>

                      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-3 sm:gap-5 shrink-0">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-right font-mono-numbers text-[11px]">
                          <div>
                            <span className="text-[9px] text-gray-400 block font-sans">Inicial</span>
                            <span className="text-gray-300">{formatBs(acc.initialBalanceVES)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-400 block font-sans">Debe (Lapso)</span>
                            <span className="text-gray-200">{formatBs(acc.periodDebitVES)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-400 block font-sans">Haber (Lapso)</span>
                            <span className="text-gray-200">{formatBs(acc.periodCreditVES)}</span>
                          </div>
                          <div>
                            <span className="text-[9px] text-gray-400 block font-sans">Saldo Final</span>
                            <strong
                              className={
                                acc.endingBalanceVES < -0.01
                                  ? 'text-red-400'
                                  : acc.status === 'ADVERTENCIA'
                                  ? 'text-amber-300'
                                  : 'text-emerald-400'
                              }
                            >
                              {formatBs(acc.endingBalanceVES)}
                            </strong>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {renderStatusBadge(acc.status)}
                          <span className="text-gray-400 no-print">
                            {isExpanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </span>
                        </div>
                      </div>
                    </button>

                    {(isExpanded || acc.status !== 'OK') && (
                      <div
                        className={`px-4 pb-4 pt-2 border-t border-[#262338] bg-[#100f18]/80 space-y-2 text-xs ${
                          isExpanded ? 'block' : 'hidden print:block'
                        }`}
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                          <div className="space-y-1">
                            <div className="text-gray-400 font-semibold">
                              Posible motivo de la observación:
                            </div>
                            <p className="text-gray-200 leading-relaxed">{acc.possibleReason}</p>
                          </div>
                          <div className="space-y-1">
                            <div className="text-amber-300 font-semibold">
                              Acción sugerida para el Contador:
                            </div>
                            <p className="text-amber-100/90 leading-relaxed">{acc.recommendation}</p>
                          </div>
                        </div>

                        {acc.auxiliaryComparison && (
                          <div className="text-[11px] bg-[#171625] border border-[#2d2a42] rounded-lg px-3 py-1.5 text-cyan-200 font-mono-numbers">
                            <strong>Cruce Auxiliar:</strong> {acc.auxiliaryComparison}
                          </div>
                        )}

                        {acc.affectedEntries.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-gray-400">
                            <span>Movimientos en el lapso ({acc.movementsCount}):</span>
                            {acc.affectedEntries.map((ref) => (
                              <span
                                key={ref}
                                className="px-2 py-0.5 rounded bg-[#181726] border border-[#2b2940] text-gray-300 font-mono-numbers"
                              >
                                {ref}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ============================================================== */}
        {/* TAB 3: AUDITORÍA MULTI-ENTIDAD (FIRMA CONTABLE)               */}
        {/* ============================================================== */}
        {activeAuditTab === 'multi_entidad' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#27243a] pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-[#f5de8f] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#d4af37]" />
                  <span>Consolidado Multi-Entidad · Cartera de Clientes</span>
                </h3>
                <p className="text-[11px] text-gray-400">
                  Comparativa rápida de cumplimiento contable, tributario y parafiscal por cada empresa registrada en la firma.
                </p>
              </div>
              <span className="text-[11px] px-2.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 font-bold self-start sm:self-auto">
                Exclusivo Plan Firma Contable
              </span>
            </div>

            {(() => {
              const targetCompanies = allCompanies.length > 0 ? allCompanies : [activeCompany];
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {targetCompanies.map((comp) => {
                    const isCurrent = comp.id === activeCompany.id;
                    const compEntries = isCurrent
                      ? journalEntries
                      : StorageService.getJournalEntries(comp.id);
                    const compInvoices = isCurrent
                      ? invoices
                      : StorageService.getInvoices(comp.id);
                    const compObligations = isCurrent
                      ? obligations
                      : StorageService.getObligations(comp.id);
                    const compEmployees = isCurrent
                      ? employees
                      : StorageService.getEmployees(comp.id);
                    const compBoxes = isCurrent
                      ? cashBoxes
                      : StorageService.getCashBoxes(comp.id);
                    const compMovs = isCurrent
                      ? cashMovements
                      : StorageService.getCashMovements(comp.id);

                    const overdueObs = compObligations.filter((o) => o.status === 'vencida').length;
                    const cashBalanceVES = compBoxes.reduce((sum, box) => {
                      const movNet = compMovs
                        .filter((m) => m.cashBoxId === box.id)
                        .reduce((acc, m) => acc + (m.type === 'egreso' ? -m.amount : m.amount), 0);
                      const rawBal = (box.openingBalance || 0) + movNet;
                      return sum + (box.currency === 'USD' ? rawBal * (bcvRate || 1) : rawBal);
                    }, 0);

                    const statusBadge: AuditSeverity =
                      overdueObs > 0 ? 'CRITICO' : compEntries.length === 0 ? 'ADVERTENCIA' : 'OK';

                    return (
                      <div
                        key={comp.id}
                        className={`rounded-xl p-4 border space-y-3 ${
                          isCurrent
                            ? 'bg-[#1a1826] border-[#d4af37]/70'
                            : 'bg-[#161522] border-[#2c2940]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-white text-sm truncate">{comp.name}</h4>
                              {isCurrent && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-[#d4af37]/20 text-[#f5de8f] border border-[#d4af37]/40 font-bold">
                                  Activa
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-gray-400 font-mono-numbers mt-0.5">
                              {comp.rif} · {comp.isSpecialTaxpayer ? 'Especial' : 'Ordinario'} · Período {comp.fiscalPeriod}
                            </div>
                          </div>
                          {renderStatusBadge(statusBadge)}
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-numbers">
                          <div className="bg-[#100f18] border border-[#242136] rounded-lg p-2">
                            <span className="text-[9px] text-gray-400 block font-sans">Asientos</span>
                            <strong className="text-white">{compEntries.length}</strong>
                          </div>
                          <div className="bg-[#100f18] border border-[#242136] rounded-lg p-2">
                            <span className="text-[9px] text-gray-400 block font-sans">Facturas IVA</span>
                            <strong className="text-white">{compInvoices.length}</strong>
                          </div>
                          <div className="bg-[#100f18] border border-[#242136] rounded-lg p-2">
                            <span className="text-[9px] text-gray-400 block font-sans">Oblig. Vencidas</span>
                            <strong className={overdueObs > 0 ? 'text-red-400' : 'text-emerald-400'}>
                              {overdueObs}
                            </strong>
                          </div>
                          <div className="bg-[#100f18] border border-[#242136] rounded-lg p-2">
                            <span className="text-[9px] text-gray-400 block font-sans">Trabajadores</span>
                            <strong className="text-white">{compEmployees.length}</strong>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2 border-t border-[#242136] text-xs">
                          <div className="font-mono-numbers text-gray-300">
                            <span className="text-gray-400 font-sans">Caja consolidada: </span>
                            <strong className="text-[#f5de8f]">{formatBs(cashBalanceVES)}</strong>
                          </div>
                          {!isCurrent && onSelectCompany && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectCompany(comp.id);
                                setActiveAuditTab('resumen');
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#252236] hover:bg-[#34304c] border border-[#d4af37]/50 text-[#f5de8f] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <span>Auditar / Abrir</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>
        )}

        {/* CPA Signature & Legal Footer */}
        <div className="pt-4 border-t border-[#29263c] flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-xs">
          <div className="text-[11px] text-gray-400 max-w-xl leading-relaxed">
            <strong>Alcance Técnico:</strong> Este Informe de Auditoría del Lapso se genera de forma
            determinística a partir de los libros contables, fiscales, conciliaciones bancarias y nómina
            registrados en la plataforma. Debe ser revisado y refrendado por el Contador Público Colegiado
            responsable de la entidad.
          </div>

          <div className="sm:text-right shrink-0 min-w-[240px] pt-6 sm:pt-0">
            <div className="border-t border-gray-500 pt-2">
              <div className="font-bold text-white">
                {user.name && user.name.trim() !== ''
                  ? user.name
                  : 'Contador Público Colegiado (Por configurar en Perfil)'}
              </div>
              <div className="text-[11px] text-gray-400 font-mono-numbers">
                {user.cpcNumber ? `CPC N° ${user.cpcNumber}` : 'CPC N° pendiente'}
                {user.rif ? ` • RIF: ${user.rif}` : ''}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
