/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Wallet,
  FileSpreadsheet,
  Scale,
  Receipt,
  Landmark,
  Calendar,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  BarChart3,
  PieChart as PieChartIcon,
  Percent,
  ShieldCheck,
  Eye,
  RefreshCw,
  SlidersHorizontal,
  Layers,
  ExternalLink,
  Building2,
  Clock,
  Info,
  HelpCircle,
  Package,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  Line,
  ComposedChart,
} from 'recharts';
import {
  Company,
  FiscalInvoice,
  JournalEntry,
  BankStatementItem,
  InventoryItem,
  ObligationItem,
  CashBox,
  CashMovement,
} from '../types/accounting';
import { BcvRateService } from '../services/BcvRateService';
import { StorageService } from '../services/storageService';
import { safeDivide, safeFiscalPeriod, safeNumber } from '../utils/safeMath';

interface Props {
  activeCompany: Company;
  invoices: FiscalInvoice[];
  journalEntries: JournalEntry[];
  bankStatements: BankStatementItem[];
  inventoryItems: InventoryItem[];
  obligations?: ObligationItem[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  bcvRate: number;
  onNavigate: (
    module:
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
      | 'prorrateo'
      | 'produccion'
      | 'guia_contable'
  ) => void;
  onOpenCalculator?: () => void;
  onOpenBcvHistory?: () => void;
  onOpenNotificationSettings?: () => void;
}

export const FinancialDashboard: React.FC<Props> = ({
  activeCompany,
  invoices,
  journalEntries,
  bankStatements,
  inventoryItems,
  obligations = [],
  cashBoxes = [],
  cashMovements = [],
  bcvRate,
  onNavigate,
  onOpenCalculator,
  onOpenBcvHistory,
  onOpenNotificationSettings,
}) => {
  // View options
  const [currencyMode, setCurrencyMode] = useState<'VES' | 'USD'>('VES');
  const [periodFilter, setPeriodFilter] = useState<'current' | 'quarter' | 'year' | 'all'>('current');
  const [activeChartTab, setActiveChartTab] = useState<'comparison' | 'vat_relation' | 'cash_trend' | 'expenses_pie'>('comparison');
  const [showBankDetailsModal, setShowBankDetailsModal] = useState(false);

  // Calendario de Obligaciones (Laborales, Parafiscales, Municipales, SENIAT)
  const currentLaborParams = activeCompany.laborMunicipalParams;
  const advanceThresholdDays = currentLaborParams?.advanceReminderDays || 5;
  const todayStr = new Date().toISOString().split('T')[0];

  const activeCompanyObligations = useMemo(() => {
    return obligations.filter((o) => {
      if (o.companyId !== activeCompany.id) return false;
      // If company has no employees, exclude labor obligations
      if (currentLaborParams?.hasEmployees === false && o.isLaborObligation) {
        return false;
      }
      return true;
    });
  }, [obligations, activeCompany.id, currentLaborParams?.hasEmployees]);

  const overdueObligations = useMemo(() => {
    return activeCompanyObligations.filter((o) => o.status === 'vencida');
  }, [activeCompanyObligations]);

  const upcomingObligations = useMemo(() => {
    const todayTs = new Date(todayStr).getTime();
    if (!Number.isFinite(todayTs)) return [];
    return activeCompanyObligations.filter((o) => {
      if (o.status !== 'pendiente' || !o.dueDate) return false;
      const dueTs = new Date(o.dueDate).getTime();
      if (!Number.isFinite(dueTs)) return false;
      const diffDays = Math.ceil((dueTs - todayTs) / (1000 * 60 * 60 * 24));
      return diffDays >= 0 && diffDays <= advanceThresholdDays;
    });
  }, [activeCompanyObligations, todayStr, advanceThresholdDays]);

  const totalUrgentObligationsCount = overdueObligations.length + upcomingObligations.length;

  // Filter company-specific data
  const companyInvoices = useMemo(
    () => (invoices || []).filter((i) => i && i.companyId === activeCompany.id),
    [invoices, activeCompany.id]
  );

  const companyEntries = useMemo(
    () => (journalEntries || []).filter((e) => e && e.companyId === activeCompany.id),
    [journalEntries, activeCompany.id]
  );

  const companyBank = useMemo(
    () => (bankStatements || []).filter((b) => b && b.companyId === activeCompany.id),
    [bankStatements, activeCompany.id]
  );

  const currentPeriod = safeFiscalPeriod(activeCompany.fiscalPeriod);
  const safeRate = Number.isFinite(bcvRate) && bcvRate > 0 ? bcvRate : 0;

  // Unified date filter helper for invoices & journal entries
  const isDateInPeriod = (dateStr: string): boolean => {
    if (periodFilter === 'all') return true;
    const clean = (dateStr || '').slice(0, 10);
    if (clean.length < 7) return false;
    const currentYear = currentPeriod.year;
    const currentMonth = currentPeriod.month;
    const [opYearStr, opMonthStr] = clean.split('-');
    const opYear = parseInt(opYearStr, 10);
    const opMonth = parseInt(opMonthStr, 10);
    if (isNaN(currentYear) || isNaN(currentMonth) || isNaN(opYear) || isNaN(opMonth)) {
      return false;
    }

    if (periodFilter === 'current') {
      return clean.startsWith(currentPeriod.periodStr);
    }
    if (periodFilter === 'quarter') {
      const diffMonths = (currentYear - opYear) * 12 + (currentMonth - opMonth);
      return diffMonths >= 0 && diffMonths < 3;
    }
    if (periodFilter === 'year') {
      return opYear === currentYear;
    }
    return true;
  };

  // Helper date-range filtering
  const filteredInvoices = useMemo(() => {
    return companyInvoices.filter((inv) => isDateInPeriod(inv.operationDate || ''));
  }, [companyInvoices, periodFilter, currentPeriod]);

  // Currency helper formatting
  const formatAmount = (amountVES: number, options?: { showUnit?: boolean }) => {
    const showUnit = options?.showUnit ?? true;
    const safeVes = safeNumber(amountVES, 0);
    if (currencyMode === 'USD') {
      const usdVal = safeRate > 0 ? safeDivide(safeVes, safeRate, 0) : 0;
      return `${showUnit ? '$ ' : ''}${usdVal.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}${showUnit ? ' USD' : ''}`;
    }
    return `${showUnit ? 'Bs. ' : ''}${safeVes.toLocaleString('es-VE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const toDisplayValue = (amountVES: number) => {
    const safeVes = safeNumber(amountVES, 0);
    if (currencyMode === 'USD') {
      return safeRate > 0 ? Number(safeDivide(safeVes, safeRate, 0).toFixed(2)) : 0;
    }
    return Number(safeVes.toFixed(2));
  };

  // --- CORE FINANCIAL CALCULATIONS FOR SELECTED PERIOD ---
  const salesInvoices = useMemo(
    () => filteredInvoices.filter((i) => i.book === 'VENTAS'),
    [filteredInvoices]
  );
  const purchaseInvoices = useMemo(
    () => filteredInvoices.filter((i) => i.book === 'COMPRAS'),
    [filteredInvoices]
  );

  // 1. Ingresos
  const totalSalesGross = useMemo(
    () => salesInvoices.reduce((sum, inv) => sum + (inv.totalWithVat || 0), 0),
    [salesInvoices]
  );
  const totalSalesBase = useMemo(
    () =>
      salesInvoices.reduce(
        (sum, inv) =>
          sum + (inv.baseGeneral || 0) + (inv.baseReduced || 0) + (inv.baseAdditional || 0),
        0
      ),
    [salesInvoices]
  );
  const totalSalesExempt = useMemo(
    () => salesInvoices.reduce((sum, inv) => sum + (inv.exemptAmount || 0), 0),
    [salesInvoices]
  );

  // 2. Egresos & Compras
  const totalPurchasesGross = useMemo(
    () => purchaseInvoices.reduce((sum, inv) => sum + (inv.totalWithVat || 0), 0),
    [purchaseInvoices]
  );
  const totalPurchasesBase = useMemo(
    () =>
      purchaseInvoices.reduce(
        (sum, inv) =>
          sum + (inv.baseGeneral || 0) + (inv.baseReduced || 0) + (inv.baseAdditional || 0),
        0
      ),
    [purchaseInvoices]
  );
  const totalPurchasesExempt = useMemo(
    () => purchaseInvoices.reduce((sum, inv) => sum + (inv.exemptAmount || 0), 0),
    [purchaseInvoices]
  );

  // Gastos operativos adicionales registrados en libro diario (cuentas clase 6)
  const additionalExpensesFromJournal = useMemo(() => {
    let sum = 0;
    companyEntries.forEach((entry) => {
      if (isDateInPeriod(entry.date || '')) {
        (entry.lines || []).forEach((line) => {
          if ((line.accountCode || '').startsWith('6.') && safeNumber(line.debit) > 0) {
            // Check if not already in purchases book to avoid double counting
            if (!entry.linkedInvoiceId) {
              sum += safeNumber(line.debit);
            }
          }
        });
      }
    });
    return sum;
  }, [companyEntries, periodFilter, currentPeriod]);

  const totalExpensesGross = totalPurchasesGross + additionalExpensesFromJournal;

  // 3. IVA Relation (SENIAT - Forma 30)
  const totalDebitFiscal = useMemo(
    () =>
      salesInvoices.reduce(
        (sum, inv) =>
          sum + (inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0),
        0
      ),
    [salesInvoices]
  );

  const totalCreditFiscal = useMemo(
    () =>
      purchaseInvoices.reduce(
        (sum, inv) =>
          sum + (inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0),
        0
      ),
    [purchaseInvoices]
  );

  // Retenciones de IVA soportadas (recibidas de clientes Contribuyentes Especiales)
  const totalVatRetainedReceived = useMemo(
    () => salesInvoices.reduce((sum, inv) => sum + (inv.vatRetained || 0), 0),
    [salesInvoices]
  );

  // Retenciones practicadas a proveedores (por enterar si somos Contribuyente Especial)
  const totalVatRetainedPracticed = useMemo(
    () => purchaseInvoices.reduce((sum, inv) => sum + (inv.vatRetained || 0), 0),
    [purchaseInvoices]
  );

  // IGTF 3% percibido
  const totalIgtfAmount = useMemo(
    () =>
      salesInvoices.reduce((sum, inv) => sum + (inv.igtfAmount || 0), 0) +
      purchaseInvoices.reduce((sum, inv) => sum + (inv.igtfAmount || 0), 0),
    [salesInvoices, purchaseInvoices]
  );

  // SENIAT Net Balance Formula
  // Diferencia de Impuesto: Débito Fiscal - Crédito Fiscal
  const preliminaryTaxDiff = totalDebitFiscal - totalCreditFiscal;
  // Deducción de retenciones soportadas
  let estimatedVatToPay = 0;
  let estimatedVatCreditCarryover = 0;

  if (preliminaryTaxDiff > 0) {
    if (preliminaryTaxDiff >= totalVatRetainedReceived) {
      estimatedVatToPay = preliminaryTaxDiff - totalVatRetainedReceived;
      estimatedVatCreditCarryover = 0;
    } else {
      estimatedVatToPay = 0;
      estimatedVatCreditCarryover = totalVatRetainedReceived - preliminaryTaxDiff;
    }
  } else {
    estimatedVatToPay = 0;
    estimatedVatCreditCarryover = Math.abs(preliminaryTaxDiff) + totalVatRetainedReceived;
  }

  // 4. Cuentas Bancarias del Libro Mayor (1.1.01.* excluyendo Cajas 1.1.01.01, 1.1.01.02, 1.1.01.07)
  const CASH_LEDGER_CODES = new Set(['1.1.01.01', '1.1.01.02', '1.1.01.07']);
  const bankLedgerAccounts = useMemo(() => {
    const map = new Map<string, { code: string; name: string; debit: number; credit: number; balance: number }>();

    companyEntries.forEach((entry) => {
      (entry.lines || []).forEach((line) => {
        const code = line.accountCode || '';
        if (
          code.startsWith('1.1.01') &&
          !CASH_LEDGER_CODES.has(code) &&
          !/^caja\b/i.test(line.accountName || '')
        ) {
          if (!map.has(code)) {
            map.set(code, {
              code,
              name: line.accountName || code,
              debit: 0,
              credit: 0,
              balance: 0,
            });
          }
          const item = map.get(code)!;
          item.debit += safeNumber(line.debit);
          item.credit += safeNumber(line.credit);
          item.balance = item.debit - item.credit;
        }
      });
    });

    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }, [companyEntries]);

  // Suma total de saldos bancarios en el Libro Mayor (Contabilidad)
  const totalBankLedgerBalance = useMemo(() => {
    return bankLedgerAccounts.reduce((sum, acc) => sum + acc.balance, 0);
  }, [bankLedgerAccounts]);

  // Saldo consolidado en Cajas (Caja Principal, Caja Chica, Caja en Divisas)
  const cashBoxesSummary = useMemo(() => {
    const compBoxes = cashBoxes.filter((cb) => cb.companyId === activeCompany.id && cb.isActive);
    const compMovs = cashMovements.filter((cm) => cm.companyId === activeCompany.id);
    if (compBoxes.length > 0) {
      let totalVES = 0;
      let totalUSD = 0;
      compBoxes.forEach((box) => {
        const bal = StorageService.computeCashBoxBalance(box, compMovs);
        if (box.currency === 'USD') {
          totalUSD += bal;
          totalVES += bal * (bcvRate > 0 ? bcvRate : 0);
        } else {
          totalVES += bal;
        }
      });
      return {
        count: compBoxes.length,
        totalVES: Math.round((totalVES + Number.EPSILON) * 100) / 100,
        divisasUSD: Math.round((totalUSD + Number.EPSILON) * 100) / 100,
      };
    }
    // Fallback from ledger if no CashBox objects exist
    let ledgerCash = 0;
    companyEntries.forEach((entry) => {
      entry.lines.forEach((line) => {
        if (CASH_LEDGER_CODES.has(line.accountCode)) {
          ledgerCash += (line.debit || 0) - (line.credit || 0);
        }
      });
    });
    return { count: 0, totalVES: Math.round((ledgerCash + Number.EPSILON) * 100) / 100, divisasUSD: 0 };
  }, [cashBoxes, cashMovements, activeCompany.id, bcvRate, companyEntries]);

  // 5. Flujo de Caja Monetario (exclusivamente desde los movimientos reales de Caja y Bancos 1.1.01 en el Libro Diario)
  const journalCashInflows = useMemo(() => {
    let sum = 0;
    companyEntries.forEach((entry) => {
      if (isDateInPeriod(entry.date || '')) {
        (entry.lines || []).forEach((line) => {
          if ((line.accountCode || '').startsWith('1.1.01')) {
            sum += safeNumber(line.debit);
          }
        });
      }
    });
    return sum;
  }, [companyEntries, periodFilter, currentPeriod]);

  const journalCashOutflows = useMemo(() => {
    let sum = 0;
    companyEntries.forEach((entry) => {
      if (isDateInPeriod(entry.date || '')) {
        (entry.lines || []).forEach((line) => {
          if ((line.accountCode || '').startsWith('1.1.01')) {
            sum += safeNumber(line.credit);
          }
        });
      }
    });
    return sum;
  }, [companyEntries, periodFilter, currentPeriod]);

  const cashInflows = journalCashInflows;
  const cashOutflows = journalCashOutflows;
  const netCashFlow = cashInflows - cashOutflows;
  const cashCoverageRatio = cashOutflows > 0 ? cashInflows / cashOutflows : cashInflows > 0 ? 1 : 0;
  const hasNegativeBankAccount =
    totalBankLedgerBalance < 0 || bankLedgerAccounts.some((acc) => acc.balance < 0);

  // 6. Conciliación Bancaria y Verificación Automática con Libro Mayor
  const bankReconciledAmount = useMemo(() => {
    return companyBank.filter((b) => b.isReconciled).reduce((s, b) => s + b.amount, 0);
  }, [companyBank]);

  const bankPendingAmount = useMemo(() => {
    return companyBank.filter((b) => !b.isReconciled).reduce((s, b) => s + b.amount, 0);
  }, [companyBank]);

  // Verificación automática entre saldo de Mayor y extracto bancario conciliado
  const bankBalanceDifference = useMemo(() => {
    if (bankLedgerAccounts.length === 0 && companyBank.length === 0) return 0;
    return totalBankLedgerBalance - bankReconciledAmount;
  }, [totalBankLedgerBalance, bankReconciledAmount, bankLedgerAccounts.length, companyBank.length]);

  const isBankConsistent = Math.abs(bankBalanceDifference) < 0.05;

  // 7. Total Inventory Valuation (CPP)
  const totalInventoryValuation = useMemo(() => {
    return inventoryItems
      .filter((item) => item.companyId === activeCompany.id)
      .reduce((sum, item) => sum + item.currentStock * item.weightedAverageCostVES, 0);
  }, [inventoryItems, activeCompany.id]);

  const inventoryLowStockCount = useMemo(() => {
    return inventoryItems.filter(
      (item) => item.companyId === activeCompany.id && item.currentStock <= item.minStockAlert
    ).length;
  }, [inventoryItems, activeCompany.id]);

  // Dynamic SENIAT deadline based on RIF last digit and current system date
  const seniatDeadlineInfo = useMemo(() => {
    const rifDigits = activeCompany.rif.replace(/\D/g, '');
    const lastDigit = rifDigits ? rifDigits[rifDigits.length - 1] : '0';
    // Approximation for Venezuelan calendar (día hábil referencial según terminal de RIF)
    const day = 10 + (parseInt(lastDigit, 10) % 6) * 2;
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let targetMonth = now.getMonth();
    if (now.getDate() > day) {
      targetMonth += 1;
    }
    const baseTargetMonth = new Date(now.getFullYear(), targetMonth, 1);
    const maxDayInMonth = new Date(
      baseTargetMonth.getFullYear(),
      baseTargetMonth.getMonth() + 1,
      0
    ).getDate();
    const nextDate = new Date(
      baseTargetMonth.getFullYear(),
      baseTargetMonth.getMonth(),
      Math.min(day, maxDayInMonth)
    );
    const daysRemaining = Math.max(
      0,
      Math.round((nextDate.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24))
    );
    const nextDueDateFormatted = nextDate.toLocaleDateString('es-VE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
    const countdownText =
      daysRemaining === 0
        ? 'Vence hoy'
        : daysRemaining === 1
        ? 'En 1 día'
        : `En ${daysRemaining} días`;

    return {
      lastDigit,
      estimatedDay: day,
      daysRemaining,
      countdownText,
      nextDueDateFormatted,
      formattedText: `Día ${day} (${nextDueDateFormatted} • ${countdownText} • Terminal RIF: ${lastDigit})`,
      isSpecial: activeCompany.isSpecialTaxpayer,
    };
  }, [activeCompany.rif, activeCompany.isSpecialTaxpayer]);

  // --- MONTHLY COMPARATIVE TIME SERIES FOR RECHARTS (REAL OPERATIONS + PERIOD-SPECIFIC BCV RATES) ---
  const monthlyData = useMemo(() => {
    interface MonthBucket {
      monthKey: string;
      label: string;
      ingresosVES: number;
      egresosVES: number;
      debitoVES: number;
      creditoVES: number;
      retencionesVES: number;
      flujoNetoVES: number;
      ingresosUSD: number;
      egresosUSD: number;
      debitoUSD: number;
      creditoUSD: number;
      retencionesUSD: number;
      totalOpsVESForRate: number;
      totalOpsUSDForRate: number;
      allOpsHaveRate: boolean;
      hasOps: boolean;
      opDatesUsed: Set<string>;
      opRatesUsed: Set<number>;
      anyFallbackOpRate: boolean;
    }

    const monthKeysMap = new Map<string, MonthBucket>();
    const monthNames: Record<string, string> = {
      '01': 'Ene',
      '02': 'Feb',
      '03': 'Mar',
      '04': 'Abr',
      '05': 'May',
      '06': 'Jun',
      '07': 'Jul',
      '08': 'Ago',
      '09': 'Sep',
      '10': 'Oct',
      '11': 'Nov',
      '12': 'Dic',
    };

    const getOrCreateBucket = (key: string): MonthBucket => {
      if (!monthKeysMap.has(key)) {
        const [y, mm] = key.split('-');
        monthKeysMap.set(key, {
          monthKey: key,
          label: `${monthNames[mm] || mm} ${y.slice(2)}`,
          ingresosVES: 0,
          egresosVES: 0,
          debitoVES: 0,
          creditoVES: 0,
          retencionesVES: 0,
          flujoNetoVES: 0,
          ingresosUSD: 0,
          egresosUSD: 0,
          debitoUSD: 0,
          creditoUSD: 0,
          retencionesUSD: 0,
          totalOpsVESForRate: 0,
          totalOpsUSDForRate: 0,
          allOpsHaveRate: true,
          hasOps: false,
          opDatesUsed: new Set<string>(),
          opRatesUsed: new Set<number>(),
          anyFallbackOpRate: false,
        });
      }
      return monthKeysMap.get(key)!;
    };

    // 1. Real company invoices
    companyInvoices.forEach((inv) => {
      const date = inv.operationDate || '';
      if (date.length < 7) return;
      const key = date.slice(0, 7);
      const bucket = getOrCreateBucket(key);
      bucket.hasOps = true;

      const lookup = BcvRateService.getRateForDate(date);
      const opRate = inv.bcvRate && inv.bcvRate > 0 ? inv.bcvRate : lookup.hasRate ? lookup.rate : 0;
      const opRateDate = lookup.hasRate && lookup.date ? lookup.date : date;
      if (lookup.isFallbackPreviousPublished && (!inv.bcvRate || inv.bcvRate === lookup.rate)) {
        bucket.anyFallbackOpRate = true;
      }

      if (opRate > 0) {
        bucket.opDatesUsed.add(opRateDate);
        bucket.opRatesUsed.add(Number(opRate.toFixed(4)));
      } else {
        bucket.allOpsHaveRate = false;
      }

      const totalVES = inv.totalWithVat || 0;
      const vatVES = (inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0);
      const retVES = inv.vatRetained || 0;

      if (inv.book === 'VENTAS') {
        bucket.ingresosVES += totalVES;
        bucket.debitoVES += vatVES;
        bucket.retencionesVES += retVES;
        if (opRate > 0) {
          bucket.ingresosUSD += totalVES / opRate;
          bucket.debitoUSD += vatVES / opRate;
          bucket.retencionesUSD += retVES / opRate;
          bucket.totalOpsVESForRate += totalVES;
          bucket.totalOpsUSDForRate += totalVES / opRate;
        }
      } else {
        bucket.egresosVES += totalVES;
        bucket.creditoVES += vatVES;
        if (opRate > 0) {
          bucket.egresosUSD += totalVES / opRate;
          bucket.creditoUSD += vatVES / opRate;
          bucket.totalOpsVESForRate += totalVES;
          bucket.totalOpsUSDForRate += totalVES / opRate;
        }
      }
    });

    // 2. Non-invoice journal entries with expenses (clase 6) or direct revenue (clase 4)
    companyEntries.forEach((entry) => {
      if (entry.linkedInvoiceId || entry.paymentType) return;
      const date = entry.date || '';
      if (date.length < 7) return;

      let expenseVES = 0;
      let revenueVES = 0;
      entry.lines.forEach((l) => {
        if (l.accountCode.startsWith('6.') && l.debit > 0) expenseVES += l.debit;
        if (l.accountCode.startsWith('4.') && l.credit > 0) revenueVES += l.credit;
      });
      if (expenseVES <= 0 && revenueVES <= 0) return;

      const key = date.slice(0, 7);
      const bucket = getOrCreateBucket(key);
      bucket.hasOps = true;

      const lookup = BcvRateService.getRateForDate(date);
      const opRate =
        entry.bcvRate && entry.bcvRate > 0 ? entry.bcvRate : lookup.hasRate ? lookup.rate : 0;
      const opRateDate =
        entry.bcvRateDate || (lookup.hasRate && lookup.date ? lookup.date : date);
      if (
        (entry.bcvRateNotes || '').toLowerCase().includes('publicada') ||
        (entry.bcvRateNotes || '').toLowerCase().includes('anterior') ||
        (lookup.isFallbackPreviousPublished && (!entry.bcvRate || entry.bcvRate === lookup.rate))
      ) {
        bucket.anyFallbackOpRate = true;
      }

      if (opRate > 0) {
        bucket.opDatesUsed.add(opRateDate);
        bucket.opRatesUsed.add(Number(opRate.toFixed(4)));
      } else {
        bucket.allOpsHaveRate = false;
      }

      if (revenueVES > 0) {
        bucket.ingresosVES += revenueVES;
        if (opRate > 0) {
          bucket.ingresosUSD += revenueVES / opRate;
          bucket.totalOpsVESForRate += revenueVES;
          bucket.totalOpsUSDForRate += revenueVES / opRate;
        }
      }
      if (expenseVES > 0) {
        bucket.egresosVES += expenseVES;
        if (opRate > 0) {
          bucket.egresosUSD += expenseVES / opRate;
          bucket.totalOpsVESForRate += expenseVES;
          bucket.totalOpsUSDForRate += expenseVES / opRate;
        }
      }
    });

    const sortedBuckets = Array.from(monthKeysMap.values()).sort((a, b) =>
      a.monthKey.localeCompare(b.monthKey)
    );

    return sortedBuckets.map((r) => {
      r.flujoNetoVES = r.ingresosVES - r.egresosVES;
      const netVatDiffVES = r.debitoVES - r.creditoVES - r.retencionesVES;

      // Determine period conversion strategy without EVER falling back to today's global bcvRate
      let hasRate = false;
      let rateUsed = 0;
      let rateDateUsed = '';
      let rateCriterion = 'Sin tasa disponible para el período';
      let isFallbackRate = false;

      let ingresosUSD: number | null = null;
      let egresosUSD: number | null = null;
      let flujoNetoUSD: number | null = null;
      let debitoUSD: number | null = null;
      let creditoUSD: number | null = null;
      let retencionesUSD: number | null = null;
      let ivaAPagarUSD: number | null = null;
      let saldoAFavorUSD: number | null = null;

      if (r.hasOps && r.allOpsHaveRate && r.opRatesUsed.size > 0) {
        // Strategy A: Every operation converted at its own operation-date BCV rate
        hasRate = true;
        rateCriterion = 'Tasa por operación en su fecha';
        isFallbackRate = r.anyFallbackOpRate;
        const uniqueRates = Array.from(r.opRatesUsed);
        const uniqueDates = Array.from(r.opDatesUsed).sort();
        if (uniqueRates.length === 1) {
          rateUsed = uniqueRates[0];
          rateDateUsed = uniqueDates[0] || r.monthKey;
        } else {
          rateUsed =
            r.totalOpsUSDForRate > 0
              ? Number((r.totalOpsVESForRate / r.totalOpsUSDForRate).toFixed(4))
              : uniqueRates[uniqueRates.length - 1];
          rateDateUsed = `${uniqueDates[0]} a ${uniqueDates[uniqueDates.length - 1]}`;
        }

        ingresosUSD = Number(r.ingresosUSD.toFixed(2));
        egresosUSD = Number(r.egresosUSD.toFixed(2));
        flujoNetoUSD = Number((r.ingresosUSD - r.egresosUSD).toFixed(2));
        debitoUSD = Number(r.debitoUSD.toFixed(2));
        creditoUSD = Number(r.creditoUSD.toFixed(2));
        retencionesUSD = Number(r.retencionesUSD.toFixed(2));
        const netVatDiffUSD = r.debitoUSD - r.creditoUSD - r.retencionesUSD;
        ivaAPagarUSD = netVatDiffUSD > 0 ? Number(netVatDiffUSD.toFixed(2)) : 0;
        saldoAFavorUSD = netVatDiffUSD < 0 ? Number(Math.abs(netVatDiffUSD).toFixed(2)) : 0;
      } else {
        // Strategy B: Last business day rate of that month (never today's rate)
        const monthEnd = BcvRateService.getRateForMonthEnd(r.monthKey);
        if (monthEnd.hasRate && monthEnd.rate > 0) {
          hasRate = true;
          rateUsed = monthEnd.rate;
          rateDateUsed = monthEnd.date;
          rateCriterion = 'Tasa último día hábil del mes';
          isFallbackRate = Boolean(monthEnd.isFallbackPreviousPublished);

          ingresosUSD = Number((r.ingresosVES / rateUsed).toFixed(2));
          egresosUSD = Number((r.egresosVES / rateUsed).toFixed(2));
          flujoNetoUSD = Number((r.flujoNetoVES / rateUsed).toFixed(2));
          debitoUSD = Number((r.debitoVES / rateUsed).toFixed(2));
          creditoUSD = Number((r.creditoVES / rateUsed).toFixed(2));
          retencionesUSD = Number((r.retencionesVES / rateUsed).toFixed(2));
          ivaAPagarUSD =
            netVatDiffVES > 0 ? Number((netVatDiffVES / rateUsed).toFixed(2)) : 0;
          saldoAFavorUSD =
            netVatDiffVES < 0 ? Number((Math.abs(netVatDiffVES) / rateUsed).toFixed(2)) : 0;
        }
      }

      if (currencyMode === 'USD') {
        return {
          monthKey: r.monthKey,
          mes: r.label,
          Ingresos: ingresosUSD,
          Egresos: egresosUSD,
          FlujoNeto: flujoNetoUSD,
          DebitoFiscal: debitoUSD,
          CreditoFiscal: creditoUSD,
          RetencionesSoportadas: retencionesUSD,
          IvaAPagar: ivaAPagarUSD,
          SaldoAFavor: saldoAFavorUSD,
          rawIngresosVES: r.ingresosVES,
          rawEgresosVES: r.egresosVES,
          rawFlujoNetoVES: r.flujoNetoVES,
          flujoNetoUSD,
          hasRate,
          rateUsed,
          rateDateUsed,
          rateCriterion,
          isFallbackRate,
        };
      }

      return {
        monthKey: r.monthKey,
        mes: r.label,
        Ingresos: Number(r.ingresosVES.toFixed(2)),
        Egresos: Number(r.egresosVES.toFixed(2)),
        FlujoNeto: Number(r.flujoNetoVES.toFixed(2)),
        DebitoFiscal: Number(r.debitoVES.toFixed(2)),
        CreditoFiscal: Number(r.creditoVES.toFixed(2)),
        RetencionesSoportadas: Number(r.retencionesVES.toFixed(2)),
        IvaAPagar: netVatDiffVES > 0 ? Number(netVatDiffVES.toFixed(2)) : 0,
        SaldoAFavor: netVatDiffVES < 0 ? Number(Math.abs(netVatDiffVES).toFixed(2)) : 0,
        rawIngresosVES: r.ingresosVES,
        rawEgresosVES: r.egresosVES,
        rawFlujoNetoVES: r.flujoNetoVES,
        flujoNetoUSD,
        hasRate,
        rateUsed,
        rateDateUsed,
        rateCriterion,
        isFallbackRate,
      };
    });
  }, [companyInvoices, companyEntries, currencyMode]);

  // Pie chart data for expense structure
  const expensePieData = useMemo(() => {
    const divisor = currencyMode === 'USD' ? (bcvRate > 0 ? bcvRate : 0) : 1;
    if (divisor <= 0) return [];
    const baseCompras = totalPurchasesBase / divisor;
    const exentoCompras = totalPurchasesExempt / divisor;
    const ivaCredito = totalCreditFiscal / divisor;
    const gastosOperativos = additionalExpensesFromJournal / divisor;
    const retencionesPracticadas = totalVatRetainedPracticed / divisor;

    const items = [
      { name: 'Compras Gravadas (16%)', value: Number(baseCompras.toFixed(2)), color: '#3b82f6' },
      { name: 'Compras Exentas / Exoneradas', value: Number(exentoCompras.toFixed(2)), color: '#10b981' },
      { name: 'Crédito Fiscal IVA Soportado', value: Number(ivaCredito.toFixed(2)), color: '#d4af37' },
      { name: 'Gastos de Administración', value: Number(gastosOperativos.toFixed(2)), color: '#8b5cf6' },
    ];

    if (retencionesPracticadas > 0) {
      items.push({
        name: 'Retenciones por Enterar',
        value: Number(retencionesPracticadas.toFixed(2)),
        color: '#f59e0b',
      });
    }

    return items.filter((i) => i.value > 0);
  }, [
    currencyMode,
    bcvRate,
    totalPurchasesBase,
    totalPurchasesExempt,
    totalCreditFiscal,
    additionalExpensesFromJournal,
    totalVatRetainedPracticed,
  ]);

  // Cumulative cash flow data
  const cumulativeCashData = useMemo(() => {
    let runningTotal = 0;
    let allHaveValue = true;
    return monthlyData.map((m) => {
      if (m.FlujoNeto === null) {
        allHaveValue = false;
        return {
          ...m,
          FlujoMensual: null as number | null,
          LiquidezAcumulada: null as number | null,
        };
      }
      runningTotal += m.FlujoNeto;
      return {
        ...m,
        FlujoMensual: m.FlujoNeto,
        LiquidezAcumulada: allHaveValue ? Number(runningTotal.toFixed(2)) : Number(runningTotal.toFixed(2)),
      };
    });
  }, [monthlyData]);

  // Custom tooltips for Recharts
  const CustomComparisonTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      const unit = currencyMode === 'USD' ? 'USD' : 'Bs.';
      const rateInfo = dataPoint.hasRate
        ? `Tasa BCV: Bs. ${dataPoint.rateUsed.toFixed(2)} (${dataPoint.rateDateUsed})`
        : 'Sin tasa';

      return (
        <div className="bg-[#14131d] border border-[#d4af37]/60 p-3.5 rounded-xl shadow-2xl text-xs space-y-2 backdrop-blur-md min-w-[235px]">
          <div className="border-b border-[#2d2b3d] pb-1.5 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#f5de8f] text-sm flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
                {label}
              </span>
              <span className="text-[10px] text-amber-300 font-mono-numbers">{rateInfo}</span>
            </div>
            <div className="text-[10px] text-gray-400">
              Criterio: <strong className="text-gray-300">{dataPoint.rateCriterion}</strong>
              {dataPoint.isFallbackRate && (
                <span className="ml-1 text-blue-300">(tasa vigente última publicada)</span>
              )}
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center text-emerald-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Ingresos Totales:
              </span>
              <span className="font-mono-numbers font-semibold">
                {dataPoint.Ingresos !== null
                  ? `${unit} ${dataPoint.Ingresos.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                  : 'Sin tasa'}
              </span>
            </div>

            <div className="flex justify-between items-center text-amber-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Egresos Totales:
              </span>
              <span className="font-mono-numbers font-semibold">
                {dataPoint.Egresos !== null
                  ? `${unit} ${dataPoint.Egresos.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                  : 'Sin tasa'}
              </span>
            </div>

            <div className="flex justify-between items-center pt-1 border-t border-[#2d2b3d] text-white font-bold">
              <span className="flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    (dataPoint.FlujoNeto ?? 0) >= 0 ? 'bg-emerald-400' : 'bg-red-400'
                  }`}
                ></span>
                Flujo Neto:
              </span>
              <span
                className={`font-mono-numbers ${
                  dataPoint.FlujoNeto === null
                    ? 'text-amber-300'
                    : dataPoint.FlujoNeto >= 0
                    ? 'text-emerald-300'
                    : 'text-red-300'
                }`}
              >
                {dataPoint.FlujoNeto !== null
                  ? `${unit} ${dataPoint.FlujoNeto.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                  : 'Sin tasa'}
              </span>
            </div>
          </div>

          {currencyMode === 'VES' && (
            <div className="text-[10px] text-gray-400 pt-1 border-t border-[#242333] text-right font-mono-numbers">
              {dataPoint.hasRate && dataPoint.flujoNetoUSD !== null
                ? `Equiv. Margen: $${dataPoint.flujoNetoUSD.toFixed(2)} USD`
                : 'Equiv. Margen: Sin tasa'}
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  const CustomVatTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      const unit = currencyMode === 'USD' ? 'USD' : 'Bs.';
      const fmtVal = (v: number | null) =>
        v !== null ? `${unit} ${v.toLocaleString('es-VE', { minimumFractionDigits: 2 })}` : 'Sin tasa';

      return (
        <div className="bg-[#14131d] border border-[#3b82f6]/60 p-3 rounded-xl shadow-2xl text-xs space-y-1.5 min-w-[235px]">
          <div className="border-b border-[#2d2b3d] pb-1 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#93c5fd]">IVA SENIAT - {label}</span>
              <span className="text-[10px] text-amber-300 font-mono-numbers">
                {dataPoint.hasRate ? `Bs. ${dataPoint.rateUsed.toFixed(2)} (${dataPoint.rateDateUsed})` : 'Sin tasa'}
              </span>
            </div>
            <div className="text-[10px] text-gray-400">{dataPoint.rateCriterion}</div>
          </div>
          <div className="flex justify-between text-indigo-300">
            <span>Débito Fiscal (Ventas):</span>
            <span className="font-mono-numbers font-semibold">{fmtVal(dataPoint.DebitoFiscal)}</span>
          </div>
          <div className="flex justify-between text-emerald-300">
            <span>Crédito Fiscal (Compras):</span>
            <span className="font-mono-numbers font-semibold">{fmtVal(dataPoint.CreditoFiscal)}</span>
          </div>
          <div className="flex justify-between text-amber-300">
            <span>Retenciones Soportadas:</span>
            <span className="font-mono-numbers font-semibold">{fmtVal(dataPoint.RetencionesSoportadas)}</span>
          </div>
          <div className="pt-1 border-t border-[#2d2b3d] flex justify-between font-bold">
            {dataPoint.IvaAPagar === null ? (
              <>
                <span className="text-gray-400">Resultado USD:</span>
                <span className="font-mono-numbers text-amber-300">Sin tasa</span>
              </>
            ) : dataPoint.IvaAPagar > 0 ? (
              <>
                <span className="text-red-400">Impuesto a Pagar:</span>
                <span className="font-mono-numbers text-red-300">{fmtVal(dataPoint.IvaAPagar)}</span>
              </>
            ) : (
              <>
                <span className="text-emerald-400">Saldo a Favor:</span>
                <span className="font-mono-numbers text-emerald-300">{fmtVal(dataPoint.SaldoAFavor)}</span>
              </>
            )}
          </div>
        </div>
      );
    }
    return null;
  };

  const CustomCashTrendTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const dataPoint = payload[0].payload;
      const unit = currencyMode === 'USD' ? '$' : 'Bs.';
      return (
        <div className="bg-[#14131d] border border-[#d4af37]/70 p-3 rounded-xl shadow-2xl text-xs space-y-1.5 min-w-[230px]">
          <div className="flex items-center justify-between gap-2 border-b border-[#2d2b3d] pb-1">
            <span className="font-bold text-[#f5de8f]">{label}</span>
            <span className="text-[10px] text-amber-300 font-mono-numbers">
              {dataPoint.hasRate ? `Bs. ${dataPoint.rateUsed.toFixed(2)} (${dataPoint.rateDateUsed})` : 'Sin tasa'}
            </span>
          </div>
          <div className="text-[10px] text-gray-400">{dataPoint.rateCriterion}</div>
          <div className="flex justify-between items-center text-white font-bold pt-1">
            <span>Liquidez Acumulada:</span>
            <span className="font-mono-numbers text-[#f5de8f]">
              {dataPoint.LiquidezAcumulada !== null
                ? `${unit} ${Number(dataPoint.LiquidezAcumulada).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                : 'Sin tasa'}
            </span>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* EXECUTIVE HEADER */}
      <div className="bg-gradient-to-r from-[#171624] via-[#12111d] to-[#1c1a2c] border border-[#2e2c40] rounded-2xl p-5 shadow-xl relative overflow-hidden">
        {/* Subtle decorative glow */}
        <div className="absolute top-0 right-0 w-80 h-40 bg-[#d4af37]/5 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 relative z-10">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#d4af37]/20 border border-[#d4af37]/50 text-[#f5de8f] flex items-center gap-1.5">
                <Sparkles className="w-3 h-3 text-[#d4af37]" />
                Panel Ejecutivo
              </span>
              <span className="text-xs text-gray-400">
                {activeCompany.name} • <strong className="text-gray-300 font-mono-numbers">{activeCompany.rif}</strong>
              </span>
              {activeCompany.isSampleData && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/50 uppercase">
                  DATOS DE EJEMPLO
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                  activeCompany.isSpecialTaxpayer
                    ? 'bg-purple-950/60 border-purple-500/50 text-purple-300'
                    : 'bg-blue-950/60 border-blue-500/50 text-blue-300'
                }`}
              >
                {activeCompany.isSpecialTaxpayer
                  ? 'Contribuyente Especial (Ret. 75%/100%)'
                  : 'Contribuyente Ordinario'}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              Salud Financiera & Control Fiscal
            </h1>
            <p className="text-xs text-gray-400 max-w-2xl">
              Monitoreo en tiempo real de liquidez, cumplimiento con la Forma 30 de IVA del SENIAT, margen operativo y flujo monetario dual (VES/USD).
            </p>
          </div>

          {/* Action & Filter Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Period Filter Buttons */}
            <div className="bg-[#0c0b12] border border-[#292839] p-1 rounded-xl flex items-center text-xs">
              <button
                onClick={() => setPeriodFilter('current')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  periodFilter === 'current'
                    ? 'bg-[#d4af37] text-black font-bold shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Filtrar por mes fiscal activo"
              >
                Mes Actual
              </button>
              <button
                onClick={() => setPeriodFilter('quarter')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  periodFilter === 'quarter'
                    ? 'bg-[#d4af37] text-black font-bold shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Últimos 3 meses"
              >
                Trimestre
              </button>
              <button
                onClick={() => setPeriodFilter('year')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  periodFilter === 'year'
                    ? 'bg-[#d4af37] text-black font-bold shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Año fiscal en curso"
              >
                Año
              </button>
              <button
                onClick={() => setPeriodFilter('all')}
                className={`px-2.5 py-1 rounded-lg transition-all ${
                  periodFilter === 'all'
                    ? 'bg-[#d4af37] text-black font-bold shadow'
                    : 'text-gray-400 hover:text-white'
                }`}
                title="Todo el historial registrado"
              >
                Todo
              </button>
            </div>

            {/* Currency Mode Switcher */}
            <div className="bg-[#0c0b12] border border-[#292839] p-1 rounded-xl flex items-center text-xs">
              <button
                onClick={() => setCurrencyMode('VES')}
                className={`px-3 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                  currencyMode === 'VES'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <span>Bs. VES</span>
              </button>
              <button
                onClick={() => setCurrencyMode('USD')}
                className={`px-3 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                  currencyMode === 'USD'
                    ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md'
                    : 'text-gray-400 hover:text-white'
                }`}
                title={`Conversión calculada a tasa oficial BCV: Bs. ${bcvRate.toFixed(2)}`}
              >
                <span>$ USD</span>
              </button>
            </div>

            {/* BCV Rate Indicator */}
            {onOpenBcvHistory && (
              <button
                onClick={onOpenBcvHistory}
                className="bg-[#1c1a2a] hover:bg-[#252338] border border-[#37354d] px-3 py-1.5 rounded-xl text-xs text-gray-300 flex items-center gap-1.5 transition-all shadow-sm group"
                title="Ver historial y fijar tasa oficial del BCV"
              >
                <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono-numbers text-[#f5de8f] font-semibold">
                  BCV: Bs. {bcvRate.toFixed(2)}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* EXECUTIVE CALENDAR OF OBLIGATIONS ALERT STRIP */}
      {totalUrgentObligationsCount > 0 ? (
        <div className="bg-gradient-to-r from-[#1c1214] via-[#1a141c] to-[#161424] border border-red-500/40 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3.5 relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#2d2230] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-red-950/80 border border-red-600/50 text-red-400 shrink-0 animate-pulse">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-white text-sm sm:text-base">
                    Calendario de Obligaciones: Alertas de Vencimiento
                  </h3>
                  {overdueObligations.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-red-900/80 text-red-200 border border-red-600">
                      {overdueObligations.length} Vencida{overdueObligations.length > 1 ? 's' : ''}
                    </span>
                  )}
                  {upcomingObligations.length > 0 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-900/80 text-amber-200 border border-amber-600">
                      {upcomingObligations.length} Por Vencer (próx. {advanceThresholdDays}d)
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  Atención prioritaria para evitar multas, cierres temporales del SENIAT o mora en IVSS/FAOV/Alcaldía.
                </p>
              </div>
            </div>

            <button
              onClick={() => onNavigate('obligaciones')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] hover:brightness-110 text-black text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md shrink-0 self-start sm:self-auto"
            >
              <Calendar className="w-4 h-4" />
              <span>Abrir Calendario & Gestionar</span>
            </button>
          </div>

          {/* Urgent Items List */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {[...overdueObligations, ...upcomingObligations].slice(0, 3).map((ob) => {
              const isOverdue = ob.status === 'vencida';
              const diffDays = Math.ceil(
                (new Date(ob.dueDate).getTime() - new Date(todayStr).getTime()) / 86400000
              );

              return (
                <div
                  key={ob.id}
                  className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 ${
                    isOverdue
                      ? 'bg-[#201014] border-red-800/60'
                      : 'bg-[#1e1710] border-amber-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-white font-mono">
                      {ob.entity}
                    </span>
                    <span
                      className={`text-[11px] font-mono-numbers font-bold ${
                        isOverdue ? 'text-red-400' : 'text-amber-400'
                      }`}
                    >
                      {isOverdue ? `Venció: ${ob.dueDate}` : `Vence en ${diffDays} día(s)`}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-white leading-snug break-words" title={ob.name}>
                      {ob.name}
                    </h4>
                    <div className="flex items-baseline justify-between gap-2 mt-1 text-xs">
                      <span className="text-[11px] text-gray-400">Estimado:</span>
                      <strong className="text-white font-mono-numbers">
                        Bs.{' '}
                        {ob.estimatedAmountVES.toLocaleString('es-VE', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </strong>
                    </div>
                  </div>

                  <div className="pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[9px] text-amber-300/80 italic leading-tight">
                      Valor de referencia: confirmar con el organismo
                    </span>
                    <button
                      onClick={() => onNavigate('obligaciones')}
                      className="text-[11px] text-[#f5de8f] hover:text-white font-bold flex items-center gap-1 shrink-0"
                    >
                      <span>Pagar</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="text-[10px] text-gray-400 flex flex-col sm:flex-row sm:items-center justify-between gap-1 pt-1 border-t border-[#251f2b]">
            <span className="italic">
              Valor de referencia: confirmar con el organismo o con su contador
            </span>
            <span className="text-gray-400">
              {activeCompany.laborMunicipalParams?.hasEmployees === false
                ? 'Empresa sin nómina: obligaciones laborales parafiscales desactivadas'
                : `Empresa con nómina de ${activeCompany.laborMunicipalParams?.employeesCount || 1} trabajador(es)`}
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-[#12111b] border border-[#262438] hover:border-[#38374d] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-white flex items-center gap-2">
                <span>Calendario de Obligaciones al Día</span>
                <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.2 rounded border border-emerald-800">
                  Sin vencimientos inmediatos
                </span>
              </div>
              <p className="text-[11px] text-gray-400 mt-0.5">
                No hay obligaciones fiscales, laborales o municipales vencidas ni en rango de alerta próxima ({advanceThresholdDays} días).
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('obligaciones')}
            className="px-3.5 py-1.5 rounded-xl bg-[#1a1926] hover:bg-[#252438] border border-[#333148] text-gray-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors self-start sm:self-auto"
          >
            <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Ver Calendario Completo</span>
          </button>
        </div>
      )}

      {/* TOP-LEVEL EXECUTIVE KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Flujo de Caja Mensual */}
        <div className="bg-[#12111b] border border-[#262438] hover:border-[#d4af37]/50 rounded-2xl p-4 shadow-lg transition-all relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Flujo de Caja Neto
            </span>
            <div
              className={`p-2 rounded-xl ${
                netCashFlow >= 0
                  ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30'
                  : 'bg-red-950/60 text-red-400 border border-red-500/30'
              }`}
            >
              <Wallet className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2">
            <div
              className={`text-2xl font-black font-mono-numbers tracking-tight ${
                netCashFlow >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatAmount(netCashFlow)}
            </div>
            <div className="text-[11px] text-gray-400 mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>
                Entradas: <strong className="text-gray-200">{formatAmount(cashInflows, { showUnit: false })}</strong>
              </span>
              <span>
                Salidas: <strong className="text-gray-200">{formatAmount(cashOutflows, { showUnit: false })}</strong>
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#1f1d2e] flex items-center justify-between text-[11px]">
            <span className="text-gray-400">Cobertura de caja:</span>
            <span
              className={`font-semibold font-mono-numbers ${
                cashCoverageRatio >= 1.2
                  ? 'text-emerald-400'
                  : cashCoverageRatio >= 1
                  ? 'text-yellow-400'
                  : 'text-red-400'
              }`}
            >
              {cashCoverageRatio.toFixed(2)}x {cashCoverageRatio >= 1 ? 'Superávit' : 'Déficit'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('flujo_efectivo')}
            className="mt-2.5 w-full py-1.5 px-2.5 rounded-lg bg-[#191826] hover:bg-[#242337] border border-[#2d2b40] hover:border-[#d4af37]/50 text-[11px] font-semibold text-[#f5de8f] flex items-center justify-between transition-all"
          >
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-[#d4af37]" />
              Estado Flujo de Efectivo (Secc. 7)
            </span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* KPI 2: Relación de IVA a Pagar (SENIAT Forma 30) */}
        <div className="bg-[#12111b] border border-[#262438] hover:border-[#3b82f6]/50 rounded-2xl p-4 shadow-lg transition-all relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex items-center gap-1">
              Relación IVA a Pagar
              <span className="text-[9px] bg-blue-950 text-blue-300 px-1 py-0.2 rounded border border-blue-800">
                Forma 30
              </span>
            </span>
            <div
              className={`p-2 rounded-xl ${
                estimatedVatToPay > 0
                  ? 'bg-amber-950/60 text-amber-400 border border-amber-500/30'
                  : 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              <Scale className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2">
            {estimatedVatToPay > 0 ? (
              <>
                <div className="text-2xl font-black font-mono-numbers text-amber-300 tracking-tight">
                  {formatAmount(estimatedVatToPay)}
                </div>
                <div className="text-[11px] text-amber-400/90 mt-1 font-medium flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Impuesto neto a pagar al SENIAT
                </div>
              </>
            ) : (
              <>
                <div className="text-2xl font-black font-mono-numbers text-emerald-400 tracking-tight">
                  {formatAmount(estimatedVatCreditCarryover)}
                </div>
                <div className="text-[11px] text-emerald-400 mt-1 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Saldo a favor (Crédito trasladable)
                </div>
              </>
            )}
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#1f1d2e] flex items-center justify-between text-[11px]">
            <span className="text-gray-400">Débito / Crédito:</span>
            <span className="text-gray-200 font-mono-numbers text-[10px]">
              DF {formatAmount(totalDebitFiscal, { showUnit: false })} | CF {formatAmount(totalCreditFiscal, { showUnit: false })}
            </span>
          </div>
        </div>

        {/* KPI 3: Ingresos Totales de Facturación */}
        <div className="bg-[#12111b] border border-[#262438] hover:border-emerald-500/50 rounded-2xl p-4 shadow-lg transition-all relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Ingresos Facturados
            </span>
            <div className="p-2 rounded-xl bg-emerald-950/60 text-emerald-400 border border-emerald-500/30">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2">
            <div className="text-2xl font-black font-mono-numbers text-white tracking-tight">
              {formatAmount(totalSalesGross)}
            </div>
            <div className="text-[11px] text-gray-400 mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>
                Base 16%: <strong className="text-gray-300">{formatAmount(totalSalesBase, { showUnit: false })}</strong>
              </span>
              <span>
                Exento: <strong className="text-gray-300">{formatAmount(totalSalesExempt, { showUnit: false })}</strong>
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#1f1d2e] flex items-center justify-between text-[11px]">
            <span className="text-gray-400">Total Facturas Ventas:</span>
            <span className="text-[#f5de8f] font-semibold font-mono-numbers">
              {salesInvoices.length} docs
            </span>
          </div>
        </div>

        {/* KPI 4: Egresos y Compras Operativas */}
        <div className="bg-[#12111b] border border-[#262438] hover:border-red-500/50 rounded-2xl p-4 shadow-lg transition-all relative overflow-hidden group">
          <div className="flex items-start justify-between">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider">
              Egresos & Compras
            </span>
            <div className="p-2 rounded-xl bg-red-950/60 text-red-400 border border-red-500/30">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>

          <div className="mt-2">
            <div className="text-2xl font-black font-mono-numbers text-gray-200 tracking-tight">
              {formatAmount(totalExpensesGross)}
            </div>
            <div className="text-[11px] text-gray-400 mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span>
                Compras: <strong className="text-gray-300">{formatAmount(totalPurchasesGross, { showUnit: false })}</strong>
              </span>
              <span>
                Gastos: <strong className="text-gray-300">{formatAmount(additionalExpensesFromJournal, { showUnit: false })}</strong>
              </span>
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-[#1f1d2e] flex items-center justify-between text-[11px]">
            <span className="text-gray-400">Margen Operativo Bruto:</span>
            <span
              className={`font-semibold font-mono-numbers ${
                totalSalesGross - totalExpensesGross >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {totalSalesGross > 0
                ? `${(((totalSalesGross - totalExpensesGross) / totalSalesGross) * 100).toFixed(1)}%`
                : '0%'}
            </span>
          </div>
        </div>
      </div>

      {/* SECONDARY METRICS STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 bg-[#0d0c14] border border-[#201f2d] p-3 rounded-2xl text-xs">
        <div
          onClick={() => setShowBankDetailsModal(!showBankDetailsModal)}
          className="flex items-start gap-3 p-3 bg-[#12111c]/80 border border-[#222033] hover:border-[#3b3754] cursor-pointer hover:bg-[#151422] rounded-xl transition-colors"
          title="Clic para ver detalle de cuentas bancarias y conciliación con el Libro Mayor"
        >
          <div
            className={`p-2 rounded-lg border shrink-0 mt-0.5 ${
              isBankConsistent
                ? 'bg-blue-950/50 text-blue-400 border-blue-900/40'
                : 'bg-amber-950/60 text-amber-400 border-amber-500/50 animate-pulse'
            }`}
          >
            <Landmark className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] text-gray-400 uppercase flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>Saldo en Bancos</span>
              {hasNegativeBankAccount ? (
                <span className="text-[9px] text-red-400 font-semibold">⚠ Negativo</span>
              ) : isBankConsistent ? (
                <span className="text-[9px] text-emerald-400 font-semibold">✓ Cuadrado</span>
              ) : (
                <span className="text-[9px] text-amber-400 font-semibold">⚠ Revisar</span>
              )}
            </div>
            <div
              className={`font-bold font-mono-numbers text-sm ${
                totalBankLedgerBalance < 0 ? 'text-red-400' : 'text-gray-200'
              }`}
            >
              {formatAmount(totalBankLedgerBalance)}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug break-words">
              {hasNegativeBankAccount
                ? 'Puede faltar registrar cobros o depósitos'
                : isBankConsistent
                ? 'Libro Mayor = Extracto bancario'
                : `Mayor: ${formatAmount(totalBankLedgerBalance, { showUnit: false })} | Ext: ${formatAmount(bankReconciledAmount, { showUnit: false })}`}
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate('caja')}
          className="flex items-start gap-3 p-3 bg-[#12111c]/80 border border-[#222033] hover:border-[#d4af37]/50 cursor-pointer hover:bg-[#151422] rounded-xl transition-colors"
          title="Ir al módulo de Caja (General, Caja Chica y Divisas)"
        >
          <div className="p-2 rounded-lg bg-emerald-950/50 text-emerald-400 border border-emerald-900/40 shrink-0 mt-0.5">
            <Wallet className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] text-gray-400 uppercase flex items-center justify-between gap-1">
              <span>Saldo en Cajas</span>
              <span className="text-[9px] text-[#f5de8f] font-semibold">Abrir &rarr;</span>
            </div>
            <div className="font-bold text-emerald-300 font-mono-numbers text-sm">
              {formatAmount(cashBoxesSummary.totalVES)}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug break-words font-mono-numbers">
              {cashBoxesSummary.count > 0
                ? `${cashBoxesSummary.count} caja(s)${cashBoxesSummary.divisasUSD > 0 ? ` • Divisas: $${cashBoxesSummary.divisasUSD.toFixed(2)}` : ''}`
                : 'General, Chica & Divisas'}
            </div>
          </div>
        </div>

        <div
          onClick={() => onNavigate('inventarios')}
          className="flex items-start gap-3 p-3 bg-[#12111c]/80 border border-[#222033] hover:border-[#d4af37]/50 cursor-pointer hover:bg-[#151422] rounded-xl transition-colors"
          title="Ir al módulo de Inventarios y Productos (CPP)"
        >
          <div className="p-2 rounded-lg bg-purple-950/50 text-purple-400 border border-purple-900/40 shrink-0 mt-0.5">
            <Package className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] text-gray-400 uppercase leading-snug flex items-center justify-between gap-1">
              <span>Valor Inventario (CPP)</span>
              <span className="text-[9px] text-[#f5de8f] font-semibold shrink-0">Abrir &rarr;</span>
            </div>
            <div className="font-bold text-gray-200 font-mono-numbers text-sm">
              {formatAmount(totalInventoryValuation)}
            </div>
            {inventoryLowStockCount > 0 ? (
              <div className="text-[10px] text-amber-300 leading-snug">
                {inventoryLowStockCount} artículo(s) bajo stock mínimo
              </div>
            ) : (
              <div className="text-[10px] text-gray-400 leading-snug">
                Catálogo y carga CPP
              </div>
            )}
          </div>
        </div>

        <div className="flex items-start gap-3 p-3 bg-[#12111c]/80 border border-[#222033] rounded-xl">
          <div className="p-2 rounded-lg bg-amber-950/50 text-amber-400 border border-amber-900/40 shrink-0 mt-0.5">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] text-gray-400 uppercase leading-snug">
              Retenciones de IVA Recibidas
            </div>
            <div className="font-bold text-[#f5de8f] font-mono-numbers text-sm">
              {formatAmount(totalVatRetainedReceived)}
            </div>
          </div>
        </div>

        <div className="flex items-start gap-3 p-3 bg-[#12111c]/80 border border-[#222033] rounded-xl">
          <div className="p-2 rounded-lg bg-emerald-950/50 text-emerald-400 border border-emerald-900/40 shrink-0 mt-0.5">
            <Clock className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[10px] text-gray-400 uppercase leading-snug">
              Vencimiento SENIAT
            </div>
            <div className="font-bold text-emerald-300 font-mono-numbers text-xs leading-snug">
              Día {seniatDeadlineInfo.estimatedDay} • {seniatDeadlineInfo.countdownText}
            </div>
            <div className="text-[10px] text-gray-400 font-mono-numbers leading-snug break-words">
              Próx.: {seniatDeadlineInfo.nextDueDateFormatted} (Terminal RIF: {seniatDeadlineInfo.lastDigit})
            </div>
          </div>
        </div>
      </div>

      {/* NEGATIVE BANK BALANCE WARNING */}
      {hasNegativeBankAccount && (
        <div className="bg-red-950/40 border border-red-500/60 rounded-2xl p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-red-200 min-w-0 flex-1">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className="font-bold text-red-300 leading-snug">
                Saldo negativo: puede faltar registrar cobros o depósitos
              </div>
              <p className="text-[11px] text-red-200/80 mt-0.5 leading-relaxed break-words">
                Una o más cuentas bancarias (1.1.01.*) presentan saldo acreedor en el Libro Mayor (Total: Bs. {totalBankLedgerBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}). Registre los cobros de facturas pendientes en Libros Compras & Ventas.
              </p>
            </div>
          </div>
          <button
            onClick={() => onNavigate('libros_iva')}
            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shrink-0 self-start sm:self-auto"
          >
            Ir a Cobros de Facturas
          </button>
        </div>
      )}

      {/* AUTOMATED BANK AUDIT & RECONCILIATION VERIFICATION */}
      {!isBankConsistent ? (
        <div className="bg-gradient-to-r from-[#20140e] via-[#1a1510] to-[#171422] border border-amber-500/50 rounded-2xl p-4 sm:p-5 shadow-xl space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#302518] pb-3">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="p-2.5 rounded-xl bg-amber-950/80 border border-amber-500/60 text-amber-400 shrink-0 mt-0.5">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold text-white text-sm sm:text-base flex flex-wrap items-center gap-2 leading-snug">
                  <span className="break-words">
                    Aviso de Conciliación: Diferencia entre Libro Mayor y Extracto Bancario
                  </span>
                  <span className="text-[10px] bg-amber-950 text-amber-300 border border-amber-600 px-2 py-0.5 rounded-md font-mono-numbers font-bold whitespace-nowrap">
                    Diferencia: Bs. {Math.abs(bankBalanceDifference).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </h3>
                <p className="text-xs text-gray-300 mt-1 leading-relaxed break-words">
                  Extracto bancario: <strong className="text-white font-mono-numbers">Bs. {bankReconciledAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong> vs. Contabilidad (Libro Mayor 1.1.01): <strong className="text-[#f5de8f] font-mono-numbers">Bs. {totalBankLedgerBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong>. Diferencia en partidas conciliatorias o en tránsito.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                onClick={() => onNavigate('conciliacion')}
                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black text-xs font-bold shadow hover:brightness-110 flex items-center gap-1.5 transition-all whitespace-nowrap"
              >
                <Landmark className="w-3.5 h-3.5 shrink-0" />
                <span>Conciliar Bancos</span>
              </button>
              <button
                onClick={() => onNavigate('diario_mayor')}
                className="px-3 py-1.5 rounded-xl bg-[#221f2d] hover:bg-[#2e2a3c] border border-[#3c374d] text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap"
              >
                <Receipt className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                <span>Libro Mayor</span>
              </button>
            </div>
          </div>

          {/* Breakdown of each bank account in General Ledger */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
              Detalle de Cuentas Bancarias en el Libro Mayor (Cuentas 1.1.01.*):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {bankLedgerAccounts.map((acc) => (
                <div key={acc.code} className="bg-[#12111c] border border-[#2b2738] p-2.5 rounded-xl text-xs space-y-1">
                  <div className="font-bold text-white leading-snug break-words" title={acc.name}>
                    {acc.code} - {acc.name}
                  </div>
                  <div className="flex flex-wrap justify-between gap-x-2 text-[11px] text-gray-400 font-mono-numbers">
                    <span>Debe: <strong className="text-emerald-300">Bs. {acc.debit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong></span>
                    <span>Haber: <strong className="text-amber-300">Bs. {acc.credit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong></span>
                  </div>
                  <div className="pt-1 border-t border-[#1e1d2c] flex justify-between items-center text-xs">
                    <span className="text-gray-400">Saldo Mayor:</span>
                    <strong className={`font-mono-numbers ${acc.balance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                      Bs. {acc.balance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Reassuring consistent status with detail toggle */
        <div className="bg-[#0f0e17] border border-emerald-900/40 rounded-2xl p-3 px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-gray-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Consistencia Contable Verificada:</strong> El saldo en bancos del panel (<span className="text-emerald-300 font-mono-numbers font-semibold">Bs. {totalBankLedgerBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>) coincide exactamente con la suma de las cuentas bancarias en el Libro Mayor (1.1.01) y con el extracto bancario conciliado.
            </span>
          </div>
          <button
            onClick={() => setShowBankDetailsModal(!showBankDetailsModal)}
            className="text-[11px] text-[#f5de8f] hover:underline font-semibold shrink-0 self-start sm:self-auto flex items-center gap-1"
          >
            <span>{showBankDetailsModal ? 'Ocultar desglose' : 'Ver desglose por cuenta'}</span>
          </button>
        </div>
      )}

      {/* Expandable Bank Breakdown */}
      {showBankDetailsModal && (
        <div className="bg-[#12111b] border border-[#d4af37]/40 rounded-2xl p-4 shadow-xl space-y-3 animate-fade-in text-xs">
          <div className="flex items-center justify-between border-b border-[#242335] pb-2">
            <h4 className="font-bold text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-[#d4af37]" />
              <span>Desglose de Cuentas Bancarias & Conciliación (Normativa VEN-NIF / SENIAT)</span>
            </h4>
            <button
              onClick={() => setShowBankDetailsModal(false)}
              className="text-gray-400 hover:text-white text-xs px-2 py-0.5 rounded bg-[#1e1c2a]"
            >
              Cerrar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {bankLedgerAccounts.map((acc) => (
              <div key={acc.code} className="bg-[#161522] border border-[#2b2738] p-3 rounded-xl space-y-1.5">
                <div className="font-bold text-white text-xs leading-snug break-words" title={acc.name}>
                  {acc.code} - {acc.name}
                </div>
                <div className="space-y-0.5 text-[11px] font-mono-numbers">
                  <div className="flex justify-between text-gray-400">
                    <span>Total Cargos (Debe):</span>
                    <span className="text-emerald-300">Bs. {acc.debit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between text-gray-400">
                    <span>Total Abonos (Haber):</span>
                    <span className="text-amber-300">Bs. {acc.credit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
                  </div>
                </div>
                <div className="pt-1.5 border-t border-[#232133] flex justify-between items-center font-bold text-xs">
                  <span className="text-gray-300">Saldo según Mayor:</span>
                  <span className={`font-mono-numbers ${acc.balance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    Bs. {acc.balance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-[#171622] border border-[#242335] p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-300">
            <div>
              Total Contabilidad (Libro Mayor 1.1.01):{' '}
              <strong className="text-emerald-300 font-mono-numbers">
                Bs. {totalBankLedgerBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              Extracto Bancario Conciliado:{' '}
              <strong className="text-[#f5de8f] font-mono-numbers">
                Bs. {bankReconciledAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
            <div>
              Diferencia Conciliatoria:{' '}
              <strong
                className={`font-mono-numbers ${
                  isBankConsistent ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                Bs. {Math.abs(bankBalanceDifference).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* MAIN VISUAL CHARTS SECTION */}
      <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-5 shadow-xl space-y-4">
        {/* Chart Header & Navigation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#212030] pb-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#d4af37]" />
              Evolución Financiera & Gráficos Comparativos
            </h2>
            <p className="text-xs text-gray-400">
              Datos consolidados en {currencyMode === 'USD' ? 'Dólares (USD al cambio oficial)' : 'Bolívares (VES)'} con desglose mes a mes.
            </p>
          </div>

          {/* Chart Tab Switcher */}
          <div className="flex items-center gap-1.5 bg-[#0b0a11] border border-[#222131] p-1 rounded-xl text-xs font-semibold overflow-x-auto">
            <button
              onClick={() => setActiveChartTab('comparison')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeChartTab === 'comparison'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Ingresos vs. Egresos</span>
            </button>

            <button
              onClick={() => setActiveChartTab('vat_relation')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeChartTab === 'vat_relation'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Relación IVA (SENIAT)</span>
            </button>

            <button
              onClick={() => setActiveChartTab('cash_trend')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeChartTab === 'cash_trend'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Flujo Acumulado</span>
            </button>

            <button
              onClick={() => setActiveChartTab('expenses_pie')}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 ${
                activeChartTab === 'expenses_pie'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold shadow'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <PieChartIcon className="w-3.5 h-3.5" />
              <span>Estructura de Gastos</span>
            </button>
          </div>
        </div>

        {/* CHART 1: COMPARATIVO INGRESOS VS EGRESOS */}
        {activeChartTab === 'comparison' && (
          <div className="space-y-4">
            {monthlyData.length === 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center bg-[#0f0e17] border border-[#242336] rounded-xl p-6 text-xs text-gray-400 space-y-2">
                <BarChart3 className="w-8 h-8 text-gray-600" />
                <p className="font-semibold text-gray-300">Sin operaciones registradas para graficar</p>
                <p className="max-w-md text-[11px]">
                  Registre o importe facturas en Libros Compras & Ventas o cree asientos en el Libro Diario para visualizar la evolución financiera mes a mes.
                </p>
              </div>
            ) : (
            <div className="h-[320px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyData} margin={{ top: 20, right: 20, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="ingresosGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#059669" stopOpacity={0.6} />
                    </linearGradient>
                    <linearGradient id="egresosGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#d97706" stopOpacity={0.6} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252436" vertical={false} />
                  <XAxis
                    dataKey="mes"
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                  />
                  <YAxis
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                    tickFormatter={(val) => {
                      if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
                      if (val >= 1000) return `${(val / 1000).toFixed(0)}k`;
                      return val;
                    }}
                  />
                  <Tooltip content={<CustomComparisonTooltip />} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                  />
                  <Bar
                    dataKey="Ingresos"
                    name="Ingresos (Ventas)"
                    fill="url(#ingresosGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <Bar
                    dataKey="Egresos"
                    name="Egresos (Compras y Gastos)"
                    fill="url(#egresosGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                  />
                  <Line
                    type="monotone"
                    dataKey="FlujoNeto"
                    name="Margen Neto Mensual"
                    stroke="#d4af37"
                    strokeWidth={2.5}
                    dot={{ fill: '#d4af37', r: 4 }}
                    activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 text-xs">
              {(() => {
                const unratedCount = monthlyData.filter((m) => !m.hasRate).length;
                const ratedMonths = monthlyData.filter((m) => m.hasRate);
                const sumUsdIngresos = ratedMonths.reduce((s, m) => s + (m.Ingresos || 0), 0);
                const sumUsdEgresos = ratedMonths.reduce((s, m) => s + (m.Egresos || 0), 0);
                const sumUsdNeto = ratedMonths.reduce((s, m) => s + (m.FlujoNeto || 0), 0);
                const sumVesIngresos = monthlyData.reduce((s, m) => s + m.rawIngresosVES, 0);
                const sumVesEgresos = monthlyData.reduce((s, m) => s + m.rawEgresosVES, 0);
                const sumVesNeto = monthlyData.reduce((s, m) => s + m.rawFlujoNetoVES, 0);

                const renderHist = (vesTotal: number, usdTotal: number) => {
                  if (currencyMode === 'VES') {
                    return `Bs. ${vesTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                  }
                  if (monthlyData.length > 0 && ratedMonths.length === 0) return 'Sin tasa';
                  const usdText = `$ ${usdTotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
                  return unratedCount > 0 ? `${usdText} (${unratedCount} mes sin tasa)` : usdText;
                };

                return (
                  <>
                    <div className="bg-[#171622] border border-[#272638] p-3 rounded-xl flex items-center justify-between">
                      <div>
                        <div className="text-gray-400">Total Ingresos Histórico:</div>
                        <div className="text-sm font-bold text-emerald-400 font-mono-numbers">
                          {renderHist(sumVesIngresos, sumUsdIngresos)}
                        </div>
                      </div>
                      <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                    </div>

                    <div className="bg-[#171622] border border-[#272638] p-3 rounded-xl flex items-center justify-between">
                      <div>
                        <div className="text-gray-400">Total Egresos Histórico:</div>
                        <div className="text-sm font-bold text-amber-400 font-mono-numbers">
                          {renderHist(sumVesEgresos, sumUsdEgresos)}
                        </div>
                      </div>
                      <ArrowDownRight className="w-5 h-5 text-amber-400" />
                    </div>

                    <div className="bg-[#171622] border border-[#272638] p-3 rounded-xl flex items-center justify-between">
                      <div>
                        <div className="text-gray-400">Flujo Neto Acumulado:</div>
                        <div className="text-sm font-bold text-[#f5de8f] font-mono-numbers">
                          {renderHist(sumVesNeto, sumUsdNeto)}
                        </div>
                      </div>
                      <Wallet className="w-5 h-5 text-[#d4af37]" />
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}

        {/* CHART 2: RELACIÓN IVA SENIAT (DÉBITO VS CRÉDITO VS RETENCIONES) */}
        {activeChartTab === 'vat_relation' && (
          <div className="space-y-4">
            {monthlyData.length === 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center bg-[#0f0e17] border border-[#242336] rounded-xl p-6 text-xs text-gray-400 space-y-2">
                <Scale className="w-8 h-8 text-gray-600" />
                <p className="font-semibold text-gray-300">Sin facturas registradas para la relación de IVA</p>
              </div>
            ) : (
            <div className="h-[320px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData} margin={{ top: 20, right: 20, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="debitoGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#4338ca" stopOpacity={0.6} />
                    </linearGradient>
                    <linearGradient id="creditoGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#047857" stopOpacity={0.6} />
                    </linearGradient>
                    <linearGradient id="retGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#f59e0b" stopOpacity={0.9} />
                      <stop offset="100%" stopColor="#b45309" stopOpacity={0.6} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252436" vertical={false} />
                  <XAxis
                    dataKey="mes"
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                  />
                  <YAxis
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                    tickFormatter={(val) => `${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                  />
                  <Tooltip content={<CustomVatTooltip />} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                  />
                  <Bar
                    dataKey="DebitoFiscal"
                    name="Débito Fiscal (IVA Ventas)"
                    fill="url(#debitoGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="CreditoFiscal"
                    name="Crédito Fiscal (IVA Compras)"
                    fill="url(#creditoGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="RetencionesSoportadas"
                    name="Retenciones IVA Soportadas"
                    fill="url(#retGrad)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            )}

            <div className="bg-[#171622] border border-[#2a293c] p-4 rounded-xl text-xs space-y-2">
              <div className="flex items-center justify-between font-bold text-[#f5de8f]">
                <span className="flex items-center gap-1.5">
                  <Info className="w-4 h-4 text-[#d4af37]" />
                  Explicación Práctica de la Relación de IVA
                </span>
                <span className="text-gray-400 text-[11px]">Artículo 32-34 Ley del IVA</span>
              </div>
              <p className="text-gray-300 leading-relaxed">
                El Débito Fiscal surge de las ventas gravadas. El Crédito Fiscal proviene de las compras operativas. Las retenciones soportadas por contribuyentes especiales (75% o 100%) se descuentan de la cuota tributaria. Si el Crédito Fiscal y las Retenciones superan al Débito, se genera un <strong>Saldo a Favor trasladable</strong> sin vencimiento.
              </p>
            </div>
          </div>
        )}

        {/* CHART 3: TENDENCIA DE FLUJO ACUMULADO */}
        {activeChartTab === 'cash_trend' && (
          <div className="space-y-4">
            {cumulativeCashData.length === 0 ? (
              <div className="h-[240px] flex flex-col items-center justify-center text-center bg-[#0f0e17] border border-[#242336] rounded-xl p-6 text-xs text-gray-400 space-y-2">
                <TrendingUp className="w-8 h-8 text-gray-600" />
                <p className="font-semibold text-gray-300">Sin operaciones registradas para calcular flujo acumulado</p>
              </div>
            ) : (
            <div className="h-[320px] w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cumulativeCashData} margin={{ top: 20, right: 20, left: 10, bottom: 5 }}>
                  <defs>
                    <linearGradient id="areaCashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d4af37" stopOpacity={0.6} />
                      <stop offset="100%" stopColor="#d4af37" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#252436" vertical={false} />
                  <XAxis
                    dataKey="mes"
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                  />
                  <YAxis
                    stroke="#8b899e"
                    fontSize={11}
                    tickLine={false}
                    axisLine={{ stroke: '#2e2c40' }}
                    tickFormatter={(val) => `${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`}
                  />
                  <Tooltip content={<CustomCashTrendTooltip />} />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    wrapperStyle={{ paddingBottom: '12px', fontSize: '11px' }}
                  />
                  <Area
                    type="monotone"
                    dataKey="LiquidezAcumulada"
                    name="Liquidez Neta Acumulada"
                    stroke="#d4af37"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#areaCashGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            )}
            <div className="text-xs text-gray-400 italic text-center">
              Curva de acumulación monetaria basada en operaciones reales registradas en el período y tasas BCV vigentes por fecha.
            </div>
          </div>
        )}

        {/* CHART 4: ESTRUCTURA DE EGRESOS & COMPRAS */}
        {activeChartTab === 'expenses_pie' && (
          expensePieData.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center text-center bg-[#0f0e17] border border-[#242336] rounded-xl p-6 text-xs text-gray-400 space-y-2">
              <PieChartIcon className="w-8 h-8 text-gray-600" />
              <p className="font-semibold text-gray-300">
                {currencyMode === 'USD' && bcvRate <= 0
                  ? 'Sin tasa BCV disponible para expresar egresos en USD'
                  : 'Sin egresos ni compras registradas en este período'}
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center py-2">
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={expensePieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={65}
                    outerRadius={105}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {expensePieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: any, name: any) => [
                      `${currencyMode === 'USD' ? '$' : 'Bs.'} ${Number(value).toLocaleString('es-VE', {
                        minimumFractionDigits: 2,
                      })}`,
                      name,
                    ]}
                    contentStyle={{
                      backgroundColor: '#14131d',
                      borderColor: '#3b82f6',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold text-gray-300 uppercase tracking-wider mb-2">
                Desglose de Egresos Operativos
              </h3>
              <div className="space-y-2 text-xs">
                {expensePieData.map((item, idx) => {
                  const total = expensePieData.reduce((s, i) => s + i.value, 0);
                  const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0';
                  return (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[#171622] border border-[#272638]"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="w-3 h-3 rounded-full flex-shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="text-gray-300 font-medium">{item.name}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-white font-mono-numbers">
                          {currencyMode === 'USD' ? '$' : 'Bs.'}{' '}
                          {item.value.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                        <span className="text-[10px] text-gray-400 ml-2">({pct}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          )
        )}
      </div>

      {/* LOWER SECTION: SENIAT OBLIGATIONS & QUICK ACTION HUBS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: Calendario & Alertas SENIAT */}
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-[#d4af37]" />
              Calendario Fiscal SENIAT
            </h3>
            <span className="text-[10px] text-gray-400 font-mono-numbers">
              RIF: {activeCompany.rif}
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            {/* Obligation 1: IVA */}
            <div className="p-3 rounded-xl bg-[#171624] border border-[#2d2b40] flex items-start gap-3">
              <div className="p-2 rounded-lg bg-blue-950/60 text-blue-400 border border-blue-900/40 mt-0.5">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div className="flex-1 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-gray-200">Declaración Forma 30 IVA</span>
                  <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800">
                    {estimatedVatToPay > 0 ? 'A Pagar' : 'Saldo a Favor'}
                  </span>
                </div>
                <p className="text-[11px] text-gray-400">
                  Vencimiento estimado: {seniatDeadlineInfo.formattedText}.
                </p>
                <div className="font-mono-numbers text-xs text-[#f5de8f] font-semibold">
                  Monto: {formatAmount(estimatedVatToPay > 0 ? estimatedVatToPay : estimatedVatCreditCarryover)}
                </div>
              </div>
            </div>

            {/* Obligation 2: Retenciones de IVA */}
            {activeCompany.isSpecialTaxpayer && (
              <div className="p-3 rounded-xl bg-[#171624] border border-[#2d2b40] flex items-start gap-3">
                <div className="p-2 rounded-lg bg-amber-950/60 text-amber-400 border border-amber-900/40 mt-0.5">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-200">Enterar Retenciones IVA</span>
                    <span className="text-[10px] font-bold text-amber-400 bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-800">
                      Quincenal
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400">
                    Retenciones practicadas a proveedores comerciales por enterar al Fisco.
                  </p>
                  <div className="font-mono-numbers text-xs text-amber-300 font-semibold">
                    Acumulado: {formatAmount(totalVatRetainedPracticed)}
                  </div>
                </div>
              </div>
            )}

            {/* Obligation 3: IGTF */}
            {totalIgtfAmount > 0 && (
              <div className="p-3 rounded-xl bg-[#171624] border border-[#2d2b40] flex items-start gap-3">
                <div className="p-2 rounded-lg bg-emerald-950/60 text-emerald-400 border border-emerald-900/40 mt-0.5">
                  <DollarSign className="w-4 h-4" />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-gray-200">IGTF 3% en Divisas</span>
                    <span className="text-[10px] font-bold text-purple-400 bg-purple-950/60 px-2 py-0.5 rounded-full border border-purple-800">
                      Percibido
                    </span>
                  </div>
                  <div className="font-mono-numbers text-xs text-emerald-300 font-semibold">
                    Total: {formatAmount(totalIgtfAmount)}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="space-y-2 mt-2">
            <div className="flex gap-2">
              <button
                onClick={() => onNavigate('declaracion_iva')}
                className="flex-1 py-2 px-2.5 bg-[#1d1c2c] hover:bg-[#28263c] border border-[#37354d] rounded-xl text-xs font-semibold text-[#f5de8f] flex items-center justify-center gap-1.5 transition-all"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Cierre Forma 30</span>
              </button>
              {onOpenNotificationSettings && (
                <button
                  onClick={onOpenNotificationSettings}
                  className="py-2 px-3 bg-[#1e1c28] hover:bg-[#2a2638] border border-[#d4af37]/40 rounded-xl text-xs font-semibold text-[#f5de8f] flex items-center justify-center gap-1.5 transition-all shadow-sm"
                  title="Configurar umbrales de saldo mínimo, días de anticipación de IVA y canales de recepción"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Umbrales</span>
                </button>
              )}
            </div>

            <button
              onClick={() => onNavigate('obligaciones')}
              className="w-full py-2 px-3 bg-[#241f12] hover:bg-[#382f18] border border-[#d4af37]/60 rounded-xl text-xs font-bold text-[#f5de8f] flex items-center justify-center gap-1.5 transition-all shadow-md"
            >
              <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Ver Calendario de Obligaciones (Laboral, Alcaldía & SENIAT)</span>
            </button>
          </div>
        </div>

        {/* Card 2: Top Clientes & Proveedores */}
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-400" />
              Principales Terceros
            </h3>
            <span className="text-[10px] text-gray-400">Por facturación</span>
          </div>

          <div className="space-y-2 text-xs">
            {salesInvoices.slice(0, 3).map((inv, idx) => (
              <div
                key={`client-${idx}`}
                className="p-2.5 rounded-xl bg-[#171624] border border-[#272638] flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0 flex-1 pr-2">
                  <div className="font-bold text-gray-200 leading-snug break-words">{inv.partyName}</div>
                  <div className="text-[10px] text-gray-400 font-mono-numbers">
                    {inv.partyRif} • Cliente
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-bold text-emerald-400 font-mono-numbers">
                    {formatAmount(inv.totalWithVat)}
                  </div>
                  <div className="text-[10px] text-gray-400 font-mono-numbers">
                    {inv.operationDate}
                  </div>
                </div>
              </div>
            ))}

            {purchaseInvoices.slice(0, 2).map((inv, idx) => (
              <div
                key={`supp-${idx}`}
                className="p-2.5 rounded-xl bg-[#171624] border border-[#272638] flex items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0 flex-1 pr-2">
                  <div className="font-bold text-gray-200 leading-snug break-words">{inv.partyName}</div>
                  <div className="text-[10px] text-gray-400 font-mono-numbers">
                    {inv.partyRif} • Proveedor
                  </div>
                </div>
                <div className="text-right flex-shrink-0">
                  <div className="font-bold text-amber-400 font-mono-numbers">
                    {formatAmount(inv.totalWithVat)}
                  </div>
                  <div className="text-[10px] text-gray-400 font-mono-numbers">
                    {inv.operationDate}
                  </div>
                </div>
              </div>
            ))}

            {salesInvoices.length === 0 && purchaseInvoices.length === 0 && (
              <div className="text-center py-6 text-gray-400 text-xs italic">
                No hay facturas registradas en este período.
              </div>
            )}
          </div>

          <button
            onClick={() => onNavigate('libros_iva')}
            className="w-full mt-2 py-2 px-3 bg-[#1d1c2c] hover:bg-[#28263c] border border-[#37354d] rounded-xl text-xs font-semibold text-gray-300 flex items-center justify-center gap-1.5 transition-all"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Ver Libros de Compras y Ventas</span>
          </button>
        </div>

        {/* Card 3: Accesos Rápidos Contables */}
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-5 shadow-lg space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-purple-400" />
              Acciones & Accesos Rápidos
            </h3>
            <span className="text-[10px] text-gray-400">1-Clic</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <button
              onClick={() => onNavigate('conversational')}
              className="p-3 bg-[#171624] hover:bg-[#222033] border border-[#2d2b40] hover:border-[#d4af37]/50 rounded-xl text-left transition-all space-y-1 group"
            >
              <div className="p-1.5 w-fit rounded-lg bg-[#d4af37]/15 text-[#f5de8f]">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="font-bold text-white text-[11px] group-hover:text-[#f5de8f]">
                Registro Rápido
              </div>
              <div className="text-[10px] text-gray-400">Asistente contable</div>
            </button>

            <button
              onClick={() => onNavigate('diario_mayor')}
              className="p-3 bg-[#171624] hover:bg-[#222033] border border-[#2d2b40] hover:border-[#d4af37]/50 rounded-xl text-left transition-all space-y-1 group"
            >
              <div className="p-1.5 w-fit rounded-lg bg-blue-950 text-blue-400">
                <Receipt className="w-4 h-4" />
              </div>
              <div className="font-bold text-white text-[11px] group-hover:text-[#f5de8f]">
                Diario & Mayor
              </div>
              <div className="text-[10px] text-gray-400">Partida doble</div>
            </button>

            <button
              onClick={() => onNavigate('conciliacion')}
              className="p-3 bg-[#171624] hover:bg-[#222033] border border-[#2d2b40] hover:border-[#d4af37]/50 rounded-xl text-left transition-all space-y-1 group"
            >
              <div className="p-1.5 w-fit rounded-lg bg-emerald-950 text-emerald-400">
                <Landmark className="w-4 h-4" />
              </div>
              <div className="font-bold text-white text-[11px] group-hover:text-[#f5de8f]">
                Conciliación
              </div>
              <div className="text-[10px] text-gray-400">Extractos bancarios</div>
            </button>

            <button
              onClick={() => onNavigate('estados_financieros')}
              className="p-3 bg-[#171624] hover:bg-[#222033] border border-[#2d2b40] hover:border-[#d4af37]/50 rounded-xl text-left transition-all space-y-1 group"
            >
              <div className="p-1.5 w-fit rounded-lg bg-purple-950 text-purple-400">
                <Scale className="w-4 h-4" />
              </div>
              <div className="font-bold text-white text-[11px] group-hover:text-[#f5de8f]">
                Balance & EERR
              </div>
              <div className="text-[10px] text-gray-400">VEN-NIF PYME</div>
            </button>
          </div>

          <div className="pt-2 border-t border-[#201f2e] space-y-2 text-xs">
            <button
              onClick={() => onNavigate('flujo_efectivo')}
              className="w-full py-2 px-3 bg-[#15241c] hover:bg-[#1c3328] border border-emerald-500/40 rounded-xl text-xs font-bold text-emerald-300 flex items-center justify-center gap-1.5 transition-all"
            >
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Flujo de Efectivo (VEN-NIF Sección 7)</span>
            </button>
            <button
              onClick={() => onNavigate('auditoria')}
              className="w-full py-2 px-3 bg-[#241f12] hover:bg-[#382f18] border border-[#d4af37]/60 rounded-xl text-xs font-bold text-[#f5de8f] flex items-center justify-center gap-1.5 transition-all shadow-md"
            >
              <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
              <span>Auditor Contable & Fiscal por Lapso</span>
            </button>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('produccion')}
                className="py-1.5 px-2 bg-[#191826] hover:bg-[#242337] border border-[#302e44] text-[#f5de8f] rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer"
              >
                <span>Producción</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('prorrateo')}
                className="py-1.5 px-2 bg-[#191826] hover:bg-[#242337] border border-[#302e44] text-amber-200 rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer"
              >
                <span>Prorrateo</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('guia_contable')}
                className="py-1.5 px-2 bg-[#191826] hover:bg-[#242337] border border-[#302e44] text-emerald-300 rounded-lg font-semibold flex items-center justify-center gap-1 transition-all text-[11px] cursor-pointer"
              >
                <span>Guía y SENIAT</span>
              </button>
            </div>
            <div className="flex items-center justify-between">
              {onOpenCalculator && (
                <button
                  onClick={onOpenCalculator}
                  className="py-1.5 px-3 bg-[#191826] hover:bg-[#242337] border border-[#302e44] text-[#f5de8f] rounded-lg font-semibold flex items-center gap-1.5 transition-all text-[11px]"
                >
                  <span>Calculadora CPA</span>
                </button>
              )}
              <button
                onClick={() => onNavigate('seniat_ref')}
                className="py-1.5 px-3 bg-[#191826] hover:bg-[#242337] border border-[#302e44] text-gray-300 rounded-lg font-semibold flex items-center gap-1.5 transition-all text-[11px]"
              >
                <span>Normativa SENIAT</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
