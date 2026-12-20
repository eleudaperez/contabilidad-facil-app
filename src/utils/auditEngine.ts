/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AccountCatalogItem,
  BankStatementItem,
  BenefitAdvance,
  CashBox,
  CashCountRecord,
  CashMovement,
  Company,
  DEFAULT_LABOR_MUNICIPAL_PARAMS,
  Employee,
  FiscalInvoice,
  IslrRetentionRecord,
  JournalEntry,
  ObligationItem,
  PayrollPeriod,
  SettlementRecord,
} from '../types/accounting';
import { calculateDualSeverance } from './lotttCalculations';
import { StorageService } from '../services/storageService';
import { computeCashFlowStatement } from './cashFlowEngine';

export type AuditPreset =
  | 'quincenal'
  | 'mensual'
  | 'trimestral'
  | 'semestral'
  | 'anual'
  | 'personalizado';

export type AuditSeverity = 'OK' | 'ADVERTENCIA' | 'CRITICO';

export type AuditAreaId = 'contable' | 'tributaria' | 'laboral';

export interface AuditFinding {
  id: string;
  area: AuditAreaId;
  areaLabel: string;
  title: string;
  status: AuditSeverity;
  summary: string;
  legalBasis: string;
  recommendation: string;
  details: string[];
  affectedDocs: string[];
  targetModule?:
    | 'diario_mayor'
    | 'libros_iva'
    | 'conciliacion'
    | 'declaracion_iva'
    | 'retenciones_islr'
    | 'obligaciones'
    | 'nomina'
    | 'plan_cuentas'
    | 'caja'
    | 'flujo_efectivo';
}

export type AccountAuditCategory =
  | 'ACTIVO'
  | 'PASIVO'
  | 'PATRIMONIO'
  | 'INGRESOS'
  | 'COSTOS'
  | 'GASTOS';

export type AccountNormalNature = 'DEUDORA' | 'ACREEDORA';

export interface AccountAuditItem {
  code: string;
  name: string;
  accountType: AccountAuditCategory;
  nature: AccountNormalNature;
  isContraAccount: boolean;
  isRegisteredInCatalog: boolean;
  initialBalanceVES: number;
  periodDebitVES: number;
  periodCreditVES: number;
  endingBalanceVES: number;
  rawNetDebitMinusCreditVES: number;
  movementsCount: number;
  status: AuditSeverity;
  findingTitle: string;
  possibleReason: string;
  recommendation: string;
  auxiliaryComparison?: string;
  affectedEntries: string[];
}

export interface AccountAuditSummary {
  totalEvaluated: number;
  okCount: number;
  warningCount: number;
  criticalCount: number;
  byType: Record<AccountAuditCategory, number>;
  accounts: AccountAuditItem[];
}

export interface AuditAreaSummary {
  area: AuditAreaId;
  title: string;
  subtitle: string;
  status: AuditSeverity;
  okCount: number;
  warningCount: number;
  criticalCount: number;
  findings: AuditFinding[];
}

export interface SmartAuditMetrics {
  entriesCount: number;
  totalDebitVES: number;
  totalCreditVES: number;
  unbalancedEntriesCount: number;
  negativeAssetAccountsCount: number;
  unreconciledBankCount: number;
  unpostedInvoicesCount: number;
  salesInvoicesCount: number;
  purchaseInvoicesCount: number;
  debitFiscalBooksVES: number;
  creditFiscalBooksVES: number;
  debitFiscalLedgerVES: number;
  creditFiscalLedgerVES: number;
  vatRetainedPracticedVES: number;
  vatRetainedReceivedVES: number;
  islrRetainedLedgerVES: number;
  igtfBooksVES: number;
  igtfLedgerVES: number;
  activeEmployeesCount: number;
  payrollPeriodsInRange: number;
  overdueParafiscalesCount: number;
  pendingParafiscalesCount: number;
  dualSeveranceReserveVES: number;
  recordedSeveranceLiabilityVES: number;
}

export interface SmartAuditReport {
  generatedAt: string;
  companyId: string;
  companyName: string;
  companyRif: string;
  isSpecialTaxpayer: boolean;
  preset: AuditPreset;
  periodLabel: string;
  startDate: string;
  endDate: string;
  overallStatus: AuditSeverity;
  totals: {
    ok: number;
    warning: number;
    critical: number;
    totalChecks: number;
  };
  metrics: SmartAuditMetrics;
  areas: AuditAreaSummary[];
  findings: AuditFinding[];
  accountAudit: AccountAuditSummary;
}

export interface AuditInputData {
  company: Company;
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
  bcvRate?: number;
  startDate: string;
  endDate: string;
  periodLabel: string;
  preset: AuditPreset;
}

const formatBs = (val: number): string =>
  `Bs. ${(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function resolveAuditPeriodRange(opts: {
  preset: AuditPreset;
  year: number;
  month: number; // 1..12
  fortnight: 1 | 2;
  quarter: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  customStart: string;
  customEnd: string;
}): { startDate: string; endDate: string; periodLabel: string } {
  const { preset, fortnight, semester, customStart, customEnd } = opts;
  const year = Math.min(2100, Math.max(2000, Math.trunc(Number(opts.year) || new Date().getFullYear())));
  const month = Math.min(12, Math.max(1, Math.trunc(Number(opts.month) || 1)));
  const quarter = Math.min(4, Math.max(1, Math.trunc(Number(opts.quarter) || 1))) as 1 | 2 | 3 | 4;
  const pad = (n: number) => String(n).padStart(2, '0');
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

  if (preset === 'quincenal') {
    const lastDay = new Date(year, month, 0).getDate();
    if (fortnight === 1) {
      return {
        startDate: `${year}-${pad(month)}-01`,
        endDate: `${year}-${pad(month)}-15`,
        periodLabel: `1ra Quincena ${monthNames[month - 1]} ${year} (01 al 15)`,
      };
    }
    return {
      startDate: `${year}-${pad(month)}-16`,
      endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
      periodLabel: `2da Quincena ${monthNames[month - 1]} ${year} (16 al ${lastDay})`,
    };
  }

  if (preset === 'mensual') {
    const lastDay = new Date(year, month, 0).getDate();
    return {
      startDate: `${year}-${pad(month)}-01`,
      endDate: `${year}-${pad(month)}-${pad(lastDay)}`,
      periodLabel: `Mes de ${monthNames[month - 1]} ${year}`,
    };
  }

  if (preset === 'trimestral') {
    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    const lastDay = new Date(year, endMonth, 0).getDate();
    const roman = ['I', 'II', 'III', 'IV'][quarter - 1];
    return {
      startDate: `${year}-${pad(startMonth)}-01`,
      endDate: `${year}-${pad(endMonth)}-${pad(lastDay)}`,
      periodLabel: `${roman} Trimestre ${year} (${monthNames[startMonth - 1]}–${monthNames[endMonth - 1]})`,
    };
  }

  if (preset === 'semestral') {
    if (semester === 1) {
      return {
        startDate: `${year}-01-01`,
        endDate: `${year}-06-30`,
        periodLabel: `I Semestre ${year} (Enero–Junio)`,
      };
    }
    return {
      startDate: `${year}-07-01`,
      endDate: `${year}-12-31`,
      periodLabel: `II Semestre ${year} (Julio–Diciembre)`,
    };
  }

  if (preset === 'anual') {
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      periodLabel: `Ejercicio Anual Completo ${year}`,
    };
  }

  const safeStart = customStart || `${year}-01-01`;
  const safeEnd = customEnd && customEnd >= safeStart ? customEnd : safeStart;
  return {
    startDate: safeStart,
    endDate: safeEnd,
    periodLabel: `Rango Personalizado (${safeStart} al ${safeEnd})`,
  };
}

function rollupStatus(findings: AuditFinding[]): AuditSeverity {
  if (findings.some((f) => f.status === 'CRITICO')) return 'CRITICO';
  if (findings.some((f) => f.status === 'ADVERTENCIA')) return 'ADVERTENCIA';
  return 'OK';
}

export function runSmartAudit(input: AuditInputData): SmartAuditReport {
  const {
    company,
    journalEntries = [],
    invoices = [],
    bankStatements = [],
    obligations = [],
    employees = [],
    payrollPeriods = [],
    benefitAdvances = [],
    settlements = [],
    chartOfAccounts = [],
    islrRetentions = [],
    cashBoxes = [],
    cashMovements = [],
    cashCounts = [],
    bcvRate = 0,
    startDate,
    endDate,
    periodLabel,
    preset,
  } = input;

  const todayStr = new Date().toISOString().split('T')[0];

  // Scope all records to active company
  const compEntries = (journalEntries || []).filter((e) => e && e.companyId === company.id);
  const compInvoices = (invoices || []).filter((i) => i && i.companyId === company.id);
  const compBanks = (bankStatements || []).filter((b) => b && b.companyId === company.id);
  const compObligations = (obligations || []).filter((o) => o && o.companyId === company.id);
  const compEmployees = (employees || []).filter((e) => e && e.companyId === company.id);
  const compPayrolls = (payrollPeriods || []).filter((p) => p && p.companyId === company.id);
  const compAdvances = (benefitAdvances || []).filter((a) => a && a.companyId === company.id);
  const compSettlements = (settlements || []).filter((s) => s && s.companyId === company.id);
  const compIslr = (islrRetentions || []).filter((r) => r && r.companyId === company.id);

  // Scope records to selected period [startDate .. endDate]
  const periodEntries = compEntries.filter((e) => (e.date || '') >= startDate && (e.date || '') <= endDate);
  const cumulativeEntriesToEnd = compEntries.filter((e) => (e.date || '') <= endDate);
  const periodInvoices = compInvoices.filter(
    (i) => (i.operationDate || '') >= startDate && (i.operationDate || '') <= endDate
  );
  const periodBankItems = compBanks.filter((b) => (b.date || '') >= startDate && (b.date || '') <= endDate);
  const periodIslr = compIslr.filter((r) => (r.issueDate || '') >= startDate && (r.issueDate || '') <= endDate);
  const compCashBoxes = (cashBoxes || []).filter((cb) => cb && cb.companyId === company.id);
  const compCashMovements = (cashMovements || []).filter((cm) => cm && cm.companyId === company.id);
  const periodCashMovements = compCashMovements.filter(
    (cm) => (cm.date || '') >= startDate && (cm.date || '') <= endDate
  );
  const periodCashCounts = (cashCounts || []).filter(
    (cc) => cc && cc.companyId === company.id && (cc.date || '') >= startDate && (cc.date || '') <= endDate
  );

  const findings: AuditFinding[] = [];

  // =========================================================================
  // ÁREA 1: AUDITORÍA CONTABLE (VEN-NIF PYME)
  // =========================================================================

  // A1. Cuadre de Partida Doble (Debe = Haber)
  let totalDebitVES = 0;
  let totalCreditVES = 0;
  const unbalancedList: string[] = [];

  periodEntries.forEach((entry) => {
    const lines = Array.isArray(entry.lines) ? entry.lines : [];
    const d = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const c = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    totalDebitVES += d;
    totalCreditVES += c;
    if (Math.abs(d - c) > 0.05) {
      unbalancedList.push(
        `Asiento #${entry.entryNumber} (${entry.date}): Debe ${formatBs(d)} vs Haber ${formatBs(c)} (Dif. ${formatBs(Math.abs(d - c))})`
      );
    }
  });

  const periodDiff = Math.abs(totalDebitVES - totalCreditVES);
  let a1Status: AuditSeverity = 'OK';
  let a1Summary = '';
  if (periodEntries.length === 0) {
    a1Status = 'ADVERTENCIA';
    a1Summary = `No existen asientos contables registrados en el Libro Diario durante el lapso (${startDate} al ${endDate}).`;
  } else if (unbalancedList.length > 0 || periodDiff > 0.05) {
    a1Status = 'CRITICO';
    a1Summary = `Se detectaron ${unbalancedList.length} asiento(s) descuadrados en partida doble. Diferencia acumulada: ${formatBs(periodDiff)}.`;
  } else {
    a1Status = 'OK';
    a1Summary = `${periodEntries.length} asiento(s) verificados con cuadre exacto de partida doble: Debe ${formatBs(totalDebitVES)} = Haber ${formatBs(totalCreditVES)}.`;
  }

  findings.push({
    id: 'A1-PARTIDA-DOBLE',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Cuadre de Partida Doble (Debe = Haber)',
    status: a1Status,
    summary: a1Summary,
    legalBasis: 'Código de Comercio Art. 32–34 • VEN-NIF PYME Sección 3',
    recommendation:
      a1Status === 'CRITICO'
        ? 'Corrija las líneas de los asientos descuadrados en el Libro Diario antes de emitir Estados Financieros.'
        : a1Status === 'ADVERTENCIA'
        ? 'Registre o importe los comprobantes del lapso si hubo operaciones económicas en la entidad.'
        : 'Mantenga la verificación automática de balance al cierre de cada mes.',
    details:
      unbalancedList.length > 0
        ? unbalancedList
        : [
            `Total Cargos (Debe) del lapso: ${formatBs(totalDebitVES)}`,
            `Total Abonos (Haber) del lapso: ${formatBs(totalCreditVES)}`,
          ],
    affectedDocs: unbalancedList,
    targetModule: 'diario_mayor',
  });

  // A2. Saldos Negativos (Acreedores) en Cuentas de Activo/Bancos y Conciliación
  const accountBalances = new Map<string, { code: string; name: string; debit: number; credit: number }>();
  cumulativeEntriesToEnd.forEach((entry) => {
    (entry.lines || []).forEach((line) => {
      const code = line.accountCode || '0.0.00.00';
      const prev = accountBalances.get(code) || {
        code,
        name: line.accountName || code,
        debit: 0,
        credit: 0,
      };
      prev.debit += Number(line.debit) || 0;
      prev.credit += Number(line.credit) || 0;
      accountBalances.set(code, prev);
    });
  });

  const negativeAssets: string[] = [];
  accountBalances.forEach((acc) => {
    if (!acc.code.startsWith('1.')) return;
    // Exclude contra-asset valuation accounts (depreciation / allowance)
    const isContraAsset =
      acc.code.endsWith('.99') ||
      /depreciaci[oó]n acumulada|amortizaci[oó]n acumulada|provisi[oó]n/i.test(acc.name);
    if (isContraAsset) return;

    const netBalance = acc.debit - acc.credit;
    if (netBalance < -0.01) {
      negativeAssets.push(
        `${acc.code} (${acc.name}): Saldo acreedor/rojo de ${formatBs(netBalance)}`
      );
    }
  });

  const unreconciledBankItems = periodBankItems.filter((b) => !b.isReconciled);
  let a2Status: AuditSeverity = 'OK';
  let a2Summary = '';

  if (negativeAssets.length > 0) {
    a2Status = 'CRITICO';
    a2Summary = `Se detectaron ${negativeAssets.length} cuenta(s) de Activo o Bancos con saldo negativo (acreedor) al cierre del lapso (${endDate}).`;
  } else if (unreconciledBankItems.length > 0) {
    a2Status = 'ADVERTENCIA';
    a2Summary = `Los saldos de Activo y Bancos son positivos, pero hay ${unreconciledBankItems.length} movimiento(s) bancario(s) sin conciliar en el período.`;
  } else {
    a2Status = 'OK';
    a2Summary = `Todas las cuentas de Activo, Caja y Bancos mantienen saldo deudor normal hasta ${endDate} y sin partidas bancarias pendientes en el período.`;
  }

  findings.push({
    id: 'A2-ACTIVOS-BANCOS',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Saldos Rojos en Activos, Bancos y Conciliación',
    status: a2Status,
    summary: a2Summary,
    legalBasis: 'VEN-NIF PYME Sección 4 (Estado de Situación Financiera) y Sección 7',
    recommendation:
      negativeAssets.length > 0
        ? 'Verifique pagos registrados sin ingreso previo, cobros pendientes de facturas de venta o reclasifique sobregiros bancarios reales a Pasivo Corriente (2.1.01).'
        : unreconciledBankItems.length > 0
        ? 'Complete el cruce en el módulo Conciliación Bancaria para validar la disponibilidad real.'
        : 'Disponibilidad bancaria consistente con el Mayor Analítico.',
    details: [
      ...negativeAssets,
      ...(unreconciledBankItems.length > 0
        ? [
            `Partidas bancarias por conciliar en el período: ${unreconciledBankItems.length} (${formatBs(
              unreconciledBankItems.reduce((s, b) => s + Math.abs(b.amount), 0)
            )} en volumen)`,
          ]
        : []),
    ],
    affectedDocs: [
      ...negativeAssets,
      ...unreconciledBankItems.slice(0, 5).map((b) => `${b.bankName} Ref ${b.reference}: ${formatBs(b.amount)}`),
    ],
    targetModule: negativeAssets.length > 0 ? 'diario_mayor' : 'conciliacion',
  });

  // A3. Comprobantes sin Soporte, Tasa BCV o Facturas sin Asiento
  const missingSupportDocs: string[] = [];
  const missingBcvEntries: string[] = [];
  periodEntries.forEach((entry) => {
    if (!entry.referenceDoc || entry.referenceDoc.trim().length < 2 || entry.referenceDoc.trim() === '-') {
      missingSupportDocs.push(`Asiento #${entry.entryNumber} (${entry.date}): sin documento de soporte`);
    }
    if (!entry.bcvRate || entry.bcvRate <= 0) {
      missingBcvEntries.push(`Asiento #${entry.entryNumber} (${entry.date}): sin tasa BCV asignada`);
    }
  });

  const linkedInvoiceIdsInLedger = new Set(
    compEntries.map((e) => e.linkedInvoiceId).filter(Boolean) as string[]
  );
  const unpostedInvoices = periodInvoices.filter(
    (inv) => !inv.journalEntryId && !linkedInvoiceIdsInLedger.has(inv.id)
  );
  const missingBcvInvoices = periodInvoices.filter((inv) => !inv.bcvRate || inv.bcvRate <= 0);

  let a3Status: AuditSeverity = 'OK';
  if (unpostedInvoices.length >= 3 || missingSupportDocs.length >= 3) {
    a3Status = 'CRITICO';
  } else if (
    unpostedInvoices.length > 0 ||
    missingSupportDocs.length > 0 ||
    missingBcvEntries.length > 0 ||
    missingBcvInvoices.length > 0
  ) {
    a3Status = 'ADVERTENCIA';
  }

  const a3Summary =
    a3Status === 'OK'
      ? `Todos los asientos (${periodEntries.length}) y facturas (${periodInvoices.length}) del lapso poseen documento de soporte, tasa BCV válida y contabilización en Diario.`
      : `Hallazgos documentales: ${unpostedInvoices.length} factura(s) sin asiento contable, ${missingSupportDocs.length} asiento(s) sin referencia de soporte y ${missingBcvEntries.length + missingBcvInvoices.length} registro(s) sin tasa BCV.`;

  findings.push({
    id: 'A3-SOPORTES-BCV',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Soportes Documentales, Tasas BCV e Integración Libros–Diario',
    status: a3Status,
    summary: a3Summary,
    legalBasis: 'Providencia SNAT/2011/00071 • VEN-NIF PYME Sección 30 (Conversión Moneda)',
    recommendation:
      unpostedInvoices.length > 0
        ? 'Genere los asientos faltantes desde "Libros Compras & Ventas" para garantizar que el Libro Mayor refleje el 100% de las facturas del período.'
        : missingBcvEntries.length + missingBcvInvoices.length > 0
        ? 'Actualice la tasa BCV oficial de la fecha en los documentos pendientes para el correcto cálculo en divisas.'
        : 'Trazabilidad documental completa entre Libros Auxiliares y Libro Diario.',
    details: [
      ...unpostedInvoices.slice(0, 6).map(
        (inv) =>
          `Factura ${inv.book} #${inv.invoiceNumber} (${inv.operationDate}, ${inv.partyName}): sin asiento en Diario`
      ),
      ...missingSupportDocs.slice(0, 5),
      ...missingBcvEntries.slice(0, 5),
      ...missingBcvInvoices.slice(0, 5).map(
        (inv) => `Factura ${inv.book} #${inv.invoiceNumber} (${inv.operationDate}): sin tasa BCV`
      ),
    ],
    affectedDocs: unpostedInvoices.map((inv) => `${inv.book} #${inv.invoiceNumber}`),
    targetModule: unpostedInvoices.length > 0 ? 'libros_iva' : 'diario_mayor',
  });

  // A4. Control de Cajas (General, Chica, Divisas) y Arqueos de Caja
  const cashAccountCodes = new Set(['1.1.01.01', '1.1.01.02', '1.1.01.07']);
  const negativeCashDetails: string[] = [];

  accountBalances.forEach((acc) => {
    if (cashAccountCodes.has(acc.code) && acc.debit - acc.credit < -0.01) {
      negativeCashDetails.push(
        `Mayor ${acc.code} (${acc.name}): saldo acreedor negativo de ${formatBs(acc.debit - acc.credit)}`
      );
    }
  });

  const lowPettyCashDetails: string[] = [];
  compCashBoxes.forEach((box) => {
    const bal = StorageService.computeCashBoxBalance(box, compCashMovements);
    if (bal < -0.01) {
      negativeCashDetails.push(
        `Caja "${box.name}" (${box.currency}): saldo negativo de ${bal.toFixed(2)}`
      );
    }
    if (
      box.type === 'caja_chica' &&
      box.assignedFundVES &&
      box.assignedFundVES > 0
    ) {
      const pct = (bal / box.assignedFundVES) * 100;
      const threshold = box.replenishThresholdPct ?? 30;
      if (pct <= threshold) {
        lowPettyCashDetails.push(
          `Caja Chica "${box.name}" al ${Math.max(0, Math.round(pct))}% de su fondo fijo (${formatBs(bal)} / ${formatBs(box.assignedFundVES)})`
        );
      }
    }
  });

  const unpostedCashMovements = periodCashMovements.filter((m) => !m.journalEntryId);
  const unadjustedCashCounts = periodCashCounts.filter(
    (cc) => cc.status !== 'cuadrado' && !cc.adjustmentJournalEntryId
  );

  let a4Status: AuditSeverity = 'OK';
  if (negativeCashDetails.length > 0 || unadjustedCashCounts.some((c) => c.status === 'faltante')) {
    a4Status = 'CRITICO';
  } else if (
    unadjustedCashCounts.length > 0 ||
    unpostedCashMovements.length > 0 ||
    lowPettyCashDetails.length > 0
  ) {
    a4Status = 'ADVERTENCIA';
  }

  const a4Summary =
    a4Status === 'OK'
      ? `Control de Cajas conforme (${compCashBoxes.length} caja(s) activa(s)): sin saldos negativos, movimientos contabilizados (${periodCashMovements.length}) y arqueos cuadrados (${periodCashCounts.length}).`
      : `Hallazgos en Caja: ${negativeCashDetails.length} saldo(s) negativo(s), ${unadjustedCashCounts.length} arqueo(s) con diferencia sin ajustar, ${unpostedCashMovements.length} movimiento(s) sin asiento y ${lowPettyCashDetails.length} alerta(s) de reposición.`;

  findings.push({
    id: 'A4-CAJA-ARQUEOS',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Control de Cajas (General, Chica, Divisas) y Arqueos',
    status: a4Status,
    summary: a4Summary,
    legalBasis: 'VEN-NIF PYME Sección 7 (Efectivo) • Normas de Control Interno de Efectivo',
    recommendation:
      negativeCashDetails.length > 0
        ? 'Revise los cobros o reposiciones omitidos en Caja para corregir los saldos acreedores negativos.'
        : unadjustedCashCounts.length > 0
        ? 'Contabilice el asiento de ajuste por sobrante (4.2.01.02) o faltante (6.1.01.22) desde el módulo Caja.'
        : unpostedCashMovements.length > 0
        ? 'Contabilice los movimientos de caja pendientes en el Libro Diario.'
        : lowPettyCashDetails.length > 0
        ? 'Emita la reposición de Caja Chica para restituir el fondo fijo asignado.'
        : 'Disponibilidad en efectivo y arqueos conciliados conforme.',
    details: [
      ...negativeCashDetails,
      ...unadjustedCashCounts.map(
        (c) =>
          `Arqueo ${c.date} (${c.cashBoxName}): ${c.status.toUpperCase()} de ${c.difference.toFixed(2)} ${c.currency} sin asiento de ajuste`
      ),
      ...unpostedCashMovements.slice(0, 5).map(
        (m) => `Movimiento de caja ${m.date} ("${m.concept}"): sin asiento contable vinculado`
      ),
      ...lowPettyCashDetails,
    ],
    affectedDocs: [
      ...unadjustedCashCounts.map((c) => `Arqueo ${c.date} ${c.cashBoxName}`),
      ...unpostedCashMovements.slice(0, 5).map((m) => `Mov. Caja ${m.date}`),
    ],
    targetModule: 'caja',
  });

  // A5. Liquidez y Estado de Flujos de Efectivo (VEN-NIF PYME Sección 7)
  const cfReport = computeCashFlowStatement({
    company,
    journalEntries,
    cashBoxes,
    cashMovements,
    bankStatements,
    bcvRate,
    startDate,
    endDate,
    periodLabel,
    preset: preset === 'quincenal' ? 'personalizado' : preset,
  });

  const criticalCfAlerts = cfReport.liquidityAlerts.filter((a) => a.severity === 'CRITICO');
  const warningCfAlerts = cfReport.liquidityAlerts.filter((a) => a.severity === 'ADVERTENCIA');

  let a5Status: AuditSeverity = 'OK';
  if (criticalCfAlerts.length > 0 || cfReport.endingCashVES < -0.01) {
    a5Status = 'CRITICO';
  } else if (warningCfAlerts.length > 0 || cfReport.operating.netVES < -0.01) {
    a5Status = 'ADVERTENCIA';
  }

  const a5Summary =
    a5Status === 'OK'
      ? `Flujo de Efectivo saludable según VEN-NIF Sección 7: Operación ${formatBs(
          cfReport.operating.netVES
        )}, Variación Neta ${formatBs(cfReport.netCashVariationVES)} y Saldo Final Disponible (Caja + Bancos) de ${formatBs(
          cfReport.endingCashVES
        )}.`
      : `Alertas de liquidez en Flujo de Efectivo: Saldo Final ${formatBs(
          cfReport.endingCashVES
        )} | Flujo Operativo ${formatBs(cfReport.operating.netVES)} (${
          criticalCfAlerts.length
        } crítica(s), ${warningCfAlerts.length} advertencia(s)).`;

  findings.push({
    id: 'A5-FLUJO-EFECTIVO-LIQUIDEZ',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Estado de Flujo de Efectivo y Alertas de Liquidez (Sección 7)',
    status: a5Status,
    summary: a5Summary,
    legalBasis: 'VEN-NIF PYME Sección 7 (Estado de Flujos de Efectivo — Método Directo)',
    recommendation:
      criticalCfAlerts.length > 0 || cfReport.endingCashVES < -0.01
        ? 'Atienda de inmediato la liquidez negativa: registre cobros pendientes, reclasifique sobregiros bancarios o aporte capital operativo antes del cierre.'
        : warningCfAlerts.length > 0 || cfReport.operating.netVES < -0.01
        ? 'Revise el flujo operativo negativo, las partidas bancarias sin conciliar o los movimientos de caja sin asiento contable en el módulo Flujo de Efectivo.'
        : 'Generación de efectivo operativo y cobertura de liquidez conformes.',
    details: [
      `Saldo Inicial de Efectivo y Equivalentes: ${formatBs(cfReport.beginningCashVES)}`,
      `Flujo Neto Actividades de Operación: ${formatBs(cfReport.operating.netVES)}`,
      `Flujo Neto Actividades de Inversión: ${formatBs(cfReport.investing.netVES)}`,
      `Flujo Neto Actividades de Financiación: ${formatBs(cfReport.financing.netVES)}`,
      `Variación Neta del Período: ${formatBs(cfReport.netCashVariationVES)} | Saldo Final: ${formatBs(cfReport.endingCashVES)}`,
      ...cfReport.liquidityAlerts.map((al) => `[${al.severity}] ${al.title}: ${al.detail}`),
    ],
    affectedDocs: cfReport.liquidityAlerts.map((al) => al.title),
    targetModule: 'flujo_efectivo',
  });

  // =========================================================================
  // AUDITORÍA DETALLADA POR CUENTA (PLAN DE CUENTAS Y LIBRO MAYOR)
  // =========================================================================
  const normalizeCategory = (rawType: string | undefined, code: string): AccountAuditCategory => {
    const upper = (rawType || '').toUpperCase();
    if (upper === 'ACTIVO' || code.startsWith('1.')) return 'ACTIVO';
    if (upper === 'PASIVO' || code.startsWith('2.')) return 'PASIVO';
    if (upper === 'PATRIMONIO' || code.startsWith('3.')) return 'PATRIMONIO';
    if (upper === 'INGRESOS' || code.startsWith('4.')) return 'INGRESOS';
    if (upper === 'COSTOS' || code.startsWith('5.')) return 'COSTOS';
    if (upper === 'GASTOS' || code.startsWith('6.')) return 'GASTOS';
    return 'ACTIVO';
  };

  const catalogByCode = new Map<string, AccountCatalogItem>();
  chartOfAccounts.forEach((acc) => {
    if (acc.code) catalogByCode.set(acc.code, acc);
  });

  interface AccAccumulator {
    code: string;
    name: string;
    preDebit: number;
    preCredit: number;
    periodDebit: number;
    periodCredit: number;
    movementsCount: number;
    affectedEntries: string[];
  }

  const accMap = new Map<string, AccAccumulator>();
  const ensureAcc = (code: string, fallbackName: string): AccAccumulator => {
    const existing = accMap.get(code);
    if (existing) return existing;
    const catItem = catalogByCode.get(code);
    const cleanName = catItem?.name || fallbackName.replace(new RegExp(`^${code}\\s*-\\s*`), '') || code;
    const created: AccAccumulator = {
      code,
      name: cleanName,
      preDebit: 0,
      preCredit: 0,
      periodDebit: 0,
      periodCredit: 0,
      movementsCount: 0,
      affectedEntries: [],
    };
    accMap.set(code, created);
    return created;
  };

  // Seed active cash boxes so cash accounts without journal entries still appear if they have opening balance
  compCashBoxes.forEach((box) => {
    if (box.isActive && box.accountCode) {
      ensureAcc(box.accountCode, box.accountName || box.name);
    }
  });

  // Accumulate all entries up to endDate
  cumulativeEntriesToEnd.forEach((entry) => {
    const entryDate = entry.date || '';
    const isInPeriod = entryDate >= startDate && entryDate <= endDate;
    (entry.lines || []).forEach((line) => {
      const code = (line.accountCode || '').trim();
      if (!code) return;
      const acc = ensureAcc(code, line.accountName || code);
      const d = Number(line.debit) || 0;
      const c = Number(line.credit) || 0;
      if (entry.date < startDate) {
        acc.preDebit += d;
        acc.preCredit += c;
      } else if (isInPeriod) {
        acc.periodDebit += d;
        acc.periodCredit += c;
        acc.movementsCount += 1;
        const ref = `Asiento #${entry.entryNumber} (${entry.date})`;
        if (!acc.affectedEntries.includes(ref) && acc.affectedEntries.length < 8) {
          acc.affectedEntries.push(ref);
        }
      }
    });
  });

  // Precompute auxiliary metrics for cross-checking individual accounts
  const salesInvForAccounts = periodInvoices.filter((i) => i.book === 'VENTAS');
  const purchaseInvForAccounts = periodInvoices.filter((i) => i.book === 'COMPRAS');
  const booksDebit16 = salesInvForAccounts.reduce((s, i) => s + (i.vatGeneral || 0), 0);
  const booksDebit8 = salesInvForAccounts.reduce((s, i) => s + (i.vatReduced || 0), 0);
  const booksDebit31 = salesInvForAccounts.reduce((s, i) => s + (i.vatAdditional || 0), 0);
  const booksCredit16 = purchaseInvForAccounts.reduce((s, i) => s + (i.vatGeneral || 0), 0);
  const booksCredit8 = purchaseInvForAccounts.reduce((s, i) => s + (i.vatReduced || 0), 0);
  const booksCredit31 = purchaseInvForAccounts.reduce((s, i) => s + (i.vatAdditional || 0), 0);
  const booksVatRetainedPracticed = purchaseInvForAccounts.reduce((s, i) => s + (i.vatRetained || 0), 0);
  const booksIgtf = periodInvoices.reduce((s, i) => s + (i.igtfAmount || 0), 0);
  const booksIslr = periodIslr.reduce((s, r) => s + (r.retainedAmountVES || 0), 0);
  const booksSalesNet = salesInvForAccounts.reduce(
    (s, i) => s + (i.baseGeneral || 0) + (i.baseReduced || 0) + (i.baseAdditional || 0) + (i.exemptAmount || 0),
    0
  );

  // Total operating income recorded in 4.1.01.* during period
  let ledgerSalesIncomePeriod = 0;
  accMap.forEach((a) => {
    if (a.code.startsWith('4.1.01') && a.code !== '4.1.01.04') {
      ledgerSalesIncomePeriod += a.periodCredit - a.periodDebit;
    }
  });

  // Precompute Dual LOTTT for 2.1.02.02 comparison
  const laborParamsPre = company.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS;
  const activeEmpsPre = compEmployees.filter((e) => e.status === 'activo');
  let dualReservePre = 0;
  let fideicomisoPre = 0;
  activeEmpsPre.forEach((emp) => {
    const empAdvs = compAdvances
      .filter((a) => a.employeeId === emp.id && a.type === 'prestaciones')
      .reduce((s, a) => s + a.amountVES, 0);
    dualReservePre += calculateDualSeverance(emp, endDate, laborParamsPre, empAdvs).netSeverancePayableVES;
    fideicomisoPre += emp.fideicomisoAccountBalanceVES || 0;
  });

  const accountAuditItems: AccountAuditItem[] = [];

  accMap.forEach((acc) => {
    const catEntry = catalogByCode.get(acc.code);
    const isRegisteredInCatalog = Boolean(catEntry);
    const accountType = normalizeCategory(catEntry?.type, acc.code);
    const isContraAccount =
      acc.code.endsWith('.99') ||
      acc.code === '4.1.01.04' ||
      /depreciaci[oó]n acumulada|amortizaci[oó]n acumulada|provisi[oó]n|descuentos y devoluciones/i.test(
        acc.name
      );

    const normalByGroup: AccountNormalNature =
      accountType === 'ACTIVO' || accountType === 'COSTOS' || accountType === 'GASTOS'
        ? 'DEUDORA'
        : 'ACREEDORA';
    const nature: AccountNormalNature = isContraAccount
      ? normalByGroup === 'DEUDORA'
        ? 'ACREEDORA'
        : 'DEUDORA'
      : normalByGroup;

    const initialRaw = acc.preDebit - acc.preCredit;
    const endRaw = initialRaw + acc.periodDebit - acc.periodCredit;

    const initialBalanceVES = nature === 'DEUDORA' ? initialRaw : -initialRaw;
    const endingBalanceVES = nature === 'DEUDORA' ? endRaw : -endRaw;

    // Only include accounts with activity or non-zero balance in the audited period
    const hasActivityOrBalance =
      acc.movementsCount > 0 ||
      Math.abs(initialBalanceVES) > 0.01 ||
      Math.abs(endingBalanceVES) > 0.01;
    if (!hasActivityOrBalance) return;

    let status: AuditSeverity = 'OK';
    let findingTitle = 'Saldo y movimientos conformes a su naturaleza';
    let possibleReason = `La cuenta mantiene su saldo natural ${nature.toLowerCase()} al cierre del período (${endDate}).`;
    let recommendation = 'No requiere ajustes contables.';
    let auxiliaryComparison: string | undefined;

    // 1. Check inverted balance (contrary to accounting nature)
    if (endingBalanceVES < -0.01) {
      if (accountType === 'ACTIVO') {
        status = 'CRITICO';
        findingTitle = 'Saldo acreedor (negativo) contrario a naturaleza de Activo';
        if (acc.code === '1.1.01.01' || acc.code === '1.1.01.02' || acc.code === '1.1.01.07') {
          possibleReason =
            'Se registraron egresos en efectivo o reposiciones por encima del saldo disponible en caja, o faltó contabilizar un ingreso/apertura previo.';
          recommendation =
            'Verifique en "15. Caja" y en el Libro Diario los ingresos o reposiciones omitidos antes de la fecha del egreso.';
        } else if (acc.code.startsWith('1.1.01')) {
          possibleReason =
            'Se contabilizaron transferencias o pagos bancarios sin haber registrado el depósito/cobro previo, o existe un sobregiro bancario no reclasificado.';
          recommendation =
            'Concilie los cobros pendientes o reclasifique el sobregiro bancario real a Pasivo Corriente (2.1.01).';
        } else if (acc.code.startsWith('1.1.02')) {
          possibleReason =
            'Se registró un cobro superior al monto facturado por cobrar, o se imputó un anticipo de cliente en Cuentas por Cobrar en lugar de 2.1.01.02.';
          recommendation =
            'Revise los recibos de cobro aplicados al cliente o reclasifique el excedente a Anticipos Recibidos de Clientes (2.1.01.02).';
        } else if (acc.code.startsWith('1.1.03')) {
          possibleReason =
            'El costo de venta o salida de inventario superó el saldo registrado por compras o inventario inicial en el Mayor.';
          recommendation =
            'Contabilice las facturas de compra de inventario faltantes o ajuste el asiento de inventario inicial.';
        } else if (acc.code.startsWith('1.1.04')) {
          possibleReason =
            'Se descargó o compensó mayor Crédito Fiscal / retención soportada que el acumulado en facturas de compra registradas.';
          recommendation =
            'Verifique el saldo de excedente de crédito fiscal de períodos anteriores y los asientos de cierre Forma 30.';
        } else {
          possibleReason =
            'Los abonos (Haber) acumulados superan a los cargos (Debe), generando un saldo acreedor atípico en cuenta de Activo.';
          recommendation =
            'Audite los movimientos del período en el Libro Mayor y corrija posibles imputaciones invertidas.';
        }
      } else if (accountType === 'PASIVO') {
        status = 'CRITICO';
        findingTitle = 'Saldo deudor (negativo) contrario a naturaleza de Pasivo';
        if (acc.code.startsWith('2.1.01')) {
          possibleReason =
            'Se contabilizó un pago a proveedor superior a la deuda registrada o sin haber asentado previamente la factura de compra.';
          recommendation =
            'Registre la factura de compra pendiente en Diario o reclasifique pagos adelantados a Anticipos a Proveedores (1.1.02.02).';
        } else if (acc.code.startsWith('2.1.02')) {
          possibleReason =
            'Se pagó nómina, prestaciones o aportes patronales sin haber causado previamente el pasivo laboral correspondiente.';
          recommendation =
            'Genere el asiento de nómina o provisión de prestaciones sociales antes de registrar el desembolso.';
        } else if (acc.code.startsWith('2.1.03')) {
          possibleReason =
            'El enteramiento o compensación ante el SENIAT supera el débito fiscal o las retenciones practicadas contabilizadas.';
          recommendation =
            'Verifique que todas las facturas de venta y retenciones practicadas del lapso estén contabilizadas en el Mayor.';
        } else {
          possibleReason =
            'Los débitos (pagos/ajustes) superan el saldo acreedor de la obligación, dejando el pasivo en negativo.';
          recommendation =
            'Revise la causación del pasivo en el Libro Diario y reclasifique el excedente si corresponde a un anticipo.';
        }
      } else if (accountType === 'GASTOS' || accountType === 'COSTOS') {
        status = 'ADVERTENCIA';
        findingTitle = `Saldo acreedor contrario a naturaleza de ${accountType === 'COSTOS' ? 'Costos' : 'Gastos'}`;
        possibleReason =
          'Los créditos superan a los débitos acumulados; suele ocurrir por un reintegro, nota de crédito mal imputada o un ingreso registrado en cuenta de egreso.';
        recommendation =
          'Verifique las notas de crédito o reintegros aplicados y asegúrese de que ningún ingreso esté contabilizado en esta cuenta.';
      } else if (accountType === 'INGRESOS') {
        status = 'ADVERTENCIA';
        findingTitle = 'Saldo deudor contrario a naturaleza de Ingresos';
        possibleReason =
          'Las anulaciones, devoluciones o cargos superan los ingresos registrados, o se imputó un gasto en una cuenta de ingresos.';
        recommendation =
          'Verifique las notas de crédito emitidas y utilice la cuenta 4.1.01.04 para descuentos y devoluciones en ventas.';
      } else {
        status = 'ADVERTENCIA';
        findingTitle = 'Saldo deudor en cuenta de Patrimonio';
        possibleReason =
          'Los cargos patrimoniales superan los aportes y reservas registrados (retiros de socios o pérdidas acumuladas no compensadas).';
        recommendation =
          'Valide los asientos de cierre del ejercicio o aportes de capital pendientes de registro.';
      }
    }

    // 2. Auxiliary cross-checks (run even if balance sign is positive, and attach auxiliaryComparison)
    const cashBoxesForCode = compCashBoxes.filter((b) => b.accountCode === acc.code);
    if (cashBoxesForCode.length > 0) {
      let auxCashVES = 0;
      cashBoxesForCode.forEach((box) => {
        let boxNative = box.openingBalance || 0;
        compCashMovements
          .filter((m) => m.cashBoxId === box.id && m.date <= endDate)
          .forEach((m) => {
            if (m.type === 'ingreso' || m.type === 'reposicion') boxNative += m.amount;
            else boxNative -= m.amount;
          });
        if (box.currency === 'USD') {
          const movVesSum = compCashMovements
            .filter((m) => m.cashBoxId === box.id && m.date <= endDate)
            .reduce(
              (s, m) => s + (m.type === 'ingreso' || m.type === 'reposicion' ? m.amountVES : -m.amountVES),
              0
            );
          const openRate = bcvRate > 0 ? bcvRate : 885.5;
          auxCashVES += (box.openingBalance || 0) * openRate + movVesSum;
        } else {
          auxCashVES += boxNative;
        }
      });

      auxiliaryComparison = `Módulo Caja (${cashBoxesForCode.length} caja/s): ${formatBs(auxCashVES)} vs Mayor: ${formatBs(endingBalanceVES)}`;
      if (status === 'OK' && Math.abs(auxCashVES - endingBalanceVES) > 10) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia entre Libro Mayor y Auxiliar de Caja';
        possibleReason =
          'Existen movimientos o saldos iniciales en el módulo "15. Caja" sin asiento contable vinculado en el Libro Diario dentro del lapso.';
        recommendation =
          'Contabilice los movimientos pendientes desde "15. Caja" para sincronizar el Mayor.';
      }
    } else if (
      acc.code === '1.1.01.03' ||
      acc.code === '1.1.01.04' ||
      acc.code === '1.1.01.05' ||
      acc.code === '1.1.01.06'
    ) {
      const bankKey = acc.name.toLowerCase().includes('banesco')
        ? 'banesco'
        : acc.name.toLowerCase().includes('venezuela')
        ? 'venezuela'
        : acc.name.toLowerCase().includes('mercantil')
        ? 'mercantil'
        : '';
      if (bankKey) {
        const bankItemsMatch = compBanks.filter(
          (b) => b.bankName.toLowerCase().includes(bankKey) && b.date <= endDate
        );
        if (bankItemsMatch.length > 0) {
          const reconciledSum = bankItemsMatch
            .filter((b) => b.isReconciled)
            .reduce((s, b) => s + b.amount, 0);
          const pendingInPeriod = bankItemsMatch.filter(
            (b) => !b.isReconciled && b.date >= startDate && b.date <= endDate
          );
          auxiliaryComparison = `Extracto conciliado: ${formatBs(reconciledSum)} (${pendingInPeriod.length} partida/s en tránsito)`;
          if (status === 'OK' && Math.abs(reconciledSum - endingBalanceVES) > 5) {
            status = 'ADVERTENCIA';
            findingTitle = 'Diferencia entre saldo bancario en Mayor y Extracto Conciliado';
            possibleReason =
              'Hay movimientos registrados en Diario sin conciliar en extracto bancario o viceversa.';
            recommendation =
              'Verifique el cruce de partidas en el módulo de Conciliación Bancaria.';
          } else if (status === 'OK' && pendingInPeriod.length > 0) {
            status = 'ADVERTENCIA';
            findingTitle = `${pendingInPeriod.length} partida(s) bancaria(s) en tránsito sin conciliar`;
            possibleReason =
              'El saldo en Mayor coincide con las partidas conciliadas, pero existen cargos o abonos en el extracto del período pendientes por contabilizar.';
            recommendation =
              'Registre los asientos de comisiones o partidas en tránsito desde Conciliación Bancaria.';
          }
        }
      }
    } else if (acc.code === '2.1.03.01') {
      const periodNet = acc.periodCredit - acc.periodDebit;
      auxiliaryComparison = `Libro de Ventas IVA 16%: ${formatBs(booksDebit16)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksDebit16 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Débito Fiscal 16% vs Libro de Ventas';
        possibleReason =
          'El IVA débito del Libro de Ventas en el lapso no coincide con los créditos contabilizados en la cuenta 2.1.03.01.';
        recommendation =
          'Genere los asientos faltantes desde Libros Compras & Ventas o verifique ajustes de IVA.';
      }
    } else if (acc.code === '2.1.03.02') {
      const periodNet = acc.periodCredit - acc.periodDebit;
      auxiliaryComparison = `Libro de Ventas IVA 8%: ${formatBs(booksDebit8)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksDebit8 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Débito Fiscal 8% vs Libro de Ventas';
        possibleReason = 'Discrepancia entre el IVA reducido facturado y el Mayor contable.';
        recommendation = 'Contabilice las facturas pendientes o revise la alícuota aplicada.';
      }
    } else if (acc.code === '2.1.03.03') {
      const periodNet = acc.periodCredit - acc.periodDebit;
      auxiliaryComparison = `Libro de Ventas IVA 31%: ${formatBs(booksDebit31)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksDebit31 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Débito Fiscal 31% vs Libro de Ventas';
        possibleReason = 'Discrepancia entre el IVA adicional facturado y el Mayor contable.';
        recommendation = 'Contabilice las facturas pendientes o revise la alícuota aplicada.';
      }
    } else if (acc.code === '1.1.04.01') {
      const periodNet = acc.periodDebit - acc.periodCredit;
      auxiliaryComparison = `Libro de Compras IVA 16%: ${formatBs(booksCredit16)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksCredit16 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Crédito Fiscal 16% vs Libro de Compras';
        possibleReason =
          'El IVA crédito fiscal de compras del período difiere del movimiento registrado en 1.1.04.01.';
        recommendation = 'Asiente las facturas de compra pendientes desde Libros IVA.';
      }
    } else if (acc.code === '1.1.04.02') {
      const periodNet = acc.periodDebit - acc.periodCredit;
      auxiliaryComparison = `Libro de Compras IVA 8%: ${formatBs(booksCredit8)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksCredit8 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Crédito Fiscal 8% vs Libro de Compras';
        possibleReason = 'Discrepancia entre el Crédito Fiscal 8% del Libro de Compras y el Mayor.';
        recommendation = 'Revise las facturas de compra registradas en el período.';
      }
    } else if (acc.code === '1.1.04.03') {
      const periodNet = acc.periodDebit - acc.periodCredit;
      auxiliaryComparison = `Libro de Compras IVA 31%: ${formatBs(booksCredit31)} vs Mayor (lapso): ${formatBs(periodNet)}`;
      if (status === 'OK' && Math.abs(booksCredit31 - periodNet) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia Crédito Fiscal 31% vs Libro de Compras';
        possibleReason = 'Discrepancia entre el Crédito Fiscal 31% del Libro de Compras y el Mayor.';
        recommendation = 'Revise las facturas de compra registradas en el período.';
      }
    } else if (acc.code === '2.1.03.04') {
      auxiliaryComparison = `Retenciones IVA Compras: ${formatBs(booksVatRetainedPracticed)} vs Créditos Mayor (lapso): ${formatBs(acc.periodCredit)}`;
      if (status === 'OK' && Math.abs(booksVatRetainedPracticed - acc.periodCredit) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia en Retenciones de IVA practicadas vs Libro de Compras';
        possibleReason =
          'Las retenciones de IVA acreditadas en la cuenta 2.1.03.04 durante el lapso no coinciden con las reflejadas en el Libro de Compras.';
        recommendation =
          'Verifique que todas las facturas con retención practicada estén contabilizadas.';
      }
    } else if (acc.code === '2.1.03.05') {
      auxiliaryComparison = `Comprobantes ISLR (Decreto 1.808): ${formatBs(booksIslr)} vs Créditos Mayor (lapso): ${formatBs(acc.periodCredit)}`;
      if (status === 'OK' && Math.abs(booksIslr - acc.periodCredit) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia entre Retenciones de ISLR emitidas y Mayor';
        possibleReason =
          'Existen comprobantes de retención de ISLR en "14. Retenciones ISLR" sin asiento contable vinculado o con monto distinto.';
        recommendation =
          'Contabilice las retenciones de ISLR pendientes desde el módulo Retenciones ISLR.';
      }
    } else if (acc.code === '2.1.03.06') {
      auxiliaryComparison = `IGTF 3% en Libros: ${formatBs(booksIgtf)} vs Créditos Mayor (lapso): ${formatBs(acc.periodCredit)}`;
      if (status === 'OK' && Math.abs(booksIgtf - acc.periodCredit) > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Diferencia entre IGTF 3% en Libros y Mayor';
        possibleReason =
          'El IGTF percibido en facturas o cobros en divisas difiere del saldo acreditado en 2.1.03.06.';
        recommendation = 'Concilie las percepciones de IGTF del período.';
      }
    } else if (acc.code.startsWith('4.1.01') && acc.code !== '4.1.01.04') {
      auxiliaryComparison = `Subtotal Ventas Libros IVA: ${formatBs(booksSalesNet)} | Total Ingresos 4.1.01 Mayor: ${formatBs(ledgerSalesIncomePeriod)}`;
      if (status === 'OK' && booksSalesNet - ledgerSalesIncomePeriod > 5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Ingresos en Mayor inferiores al Libro de Ventas';
        possibleReason =
          'Existen facturas en el Libro de Ventas del período que aún no han generado asiento contable de ingreso en Diario.';
        recommendation =
          'Contabilice las facturas pendientes desde "Libros Compras & Ventas".';
      }
    } else if (acc.code === '2.1.02.02' && activeEmpsPre.length > 0 && dualReservePre > 0) {
      auxiliaryComparison = `Reserva Dual LOTTT: ${formatBs(dualReservePre)} vs Pasivo + Fideicomiso: ${formatBs(endingBalanceVES + fideicomisoPre)}`;
      if (status === 'OK' && endingBalanceVES + fideicomisoPre < dualReservePre * 0.5) {
        status = 'ADVERTENCIA';
        findingTitle = 'Provisión de Prestaciones Sociales inferior al cálculo Dual LOTTT';
        possibleReason =
          'El pasivo acumulado en 2.1.02.02 más fideicomiso cubre menos del 50% de la garantía calculada según Art. 142 LOTTT.';
        recommendation =
          'Registre la provisión trimestral de Prestaciones Sociales desde "13. Nómina & Prestaciones".';
      }
    }

    // 3. Unregistered account code warning
    if (status === 'OK' && !isRegisteredInCatalog) {
      status = 'ADVERTENCIA';
      findingTitle = 'Cuenta contable no registrada en el Plan de Cuentas';
      possibleReason =
        'Se contabilizaron movimientos en el Libro Diario usando un código que no figura en el catálogo activo de cuentas de la entidad.';
      recommendation =
        'Agregue esta cuenta en "Plan de Cuentas" o reclasifique los asientos a una cuenta oficial.';
    }

    accountAuditItems.push({
      code: acc.code,
      name: acc.name,
      accountType,
      nature,
      isContraAccount,
      isRegisteredInCatalog,
      initialBalanceVES,
      periodDebitVES: acc.periodDebit,
      periodCreditVES: acc.periodCredit,
      endingBalanceVES,
      rawNetDebitMinusCreditVES: endRaw,
      movementsCount: acc.movementsCount,
      status,
      findingTitle,
      possibleReason,
      recommendation,
      auxiliaryComparison,
      affectedEntries: acc.affectedEntries,
    });
  });

  const severityOrder: Record<AuditSeverity, number> = {
    CRITICO: 0,
    ADVERTENCIA: 1,
    OK: 2,
  };

  accountAuditItems.sort(
    (a, b) => severityOrder[a.status] - severityOrder[b.status] || a.code.localeCompare(b.code)
  );

  const accountByType: Record<AccountAuditCategory, number> = {
    ACTIVO: 0,
    PASIVO: 0,
    PATRIMONIO: 0,
    INGRESOS: 0,
    COSTOS: 0,
    GASTOS: 0,
  };
  accountAuditItems.forEach((item) => {
    accountByType[item.accountType] += 1;
  });

  const accountAudit: AccountAuditSummary = {
    totalEvaluated: accountAuditItems.length,
    okCount: accountAuditItems.filter((a) => a.status === 'OK').length,
    warningCount: accountAuditItems.filter((a) => a.status === 'ADVERTENCIA').length,
    criticalCount: accountAuditItems.filter((a) => a.status === 'CRITICO').length,
    byType: accountByType,
    accounts: accountAuditItems,
  };

  // A6. Integridad del Plan de Cuentas y Naturaleza de Saldos del Mayor
  const criticalAccounts = accountAuditItems.filter((a) => a.status === 'CRITICO');
  const warningAccounts = accountAuditItems.filter((a) => a.status === 'ADVERTENCIA');
  let a6Status: AuditSeverity = 'OK';
  if (criticalAccounts.length > 0) a6Status = 'CRITICO';
  else if (warningAccounts.length > 0) a6Status = 'ADVERTENCIA';

  findings.push({
    id: 'A6-CUENTAS-MAYOR',
    area: 'contable',
    areaLabel: 'Auditoría Contable (VEN-NIF)',
    title: 'Auditoría por Cuenta (Plan de Cuentas y Naturaleza de Saldos)',
    status: a6Status,
    summary:
      a6Status === 'OK'
        ? `Se evaluaron ${accountAudit.totalEvaluated} cuenta(s) activa(s) del Plan de Cuentas y Libro Mayor al ${endDate}: todas mantienen su naturaleza contable y cuadre auxiliar.`
        : `Se evaluaron ${accountAudit.totalEvaluated} cuenta(s) activa(s): ${accountAudit.criticalCount} con saldo contrario crítico, ${accountAudit.warningCount} con advertencia o diferencia auxiliar y ${accountAudit.okCount} conforme(s).`,
    legalBasis: 'VEN-NIF PYME Sección 3 & 4 • Código de Comercio Art. 35 (Libro Mayor)',
    recommendation:
      criticalAccounts.length > 0
        ? 'Revise la pestaña "Auditoría de Cuentas" para inspeccionar cada cuenta con saldo invertido y corregir o reclasificar los asientos.'
        : warningAccounts.length > 0
        ? 'Inspeccione las cuentas observadas en la pestaña "Auditoría de Cuentas" para conciliar diferencias auxiliares o partidas pendientes.'
        : 'Todas las cuentas activas del período presentan saldos consistentes con su naturaleza contable.',
    details: [
      `Cuentas evaluadas en el lapso: ${accountAudit.totalEvaluated} (OK: ${accountAudit.okCount} | Adv.: ${accountAudit.warningCount} | Crítico: ${accountAudit.criticalCount})`,
      ...criticalAccounts
        .slice(0, 5)
        .map((a) => `[CRÍTICO] ${a.code} ${a.name}: Saldo ${formatBs(a.endingBalanceVES)} — ${a.findingTitle}`),
      ...warningAccounts
        .slice(0, 5)
        .map((a) => `[ADVERTENCIA] ${a.code} ${a.name}: Saldo ${formatBs(a.endingBalanceVES)} — ${a.findingTitle}`),
    ],
    affectedDocs: [...criticalAccounts, ...warningAccounts]
      .slice(0, 8)
      .map((a) => `${a.code} ${a.name}`),
    targetModule: 'plan_cuentas',
  });

  // =========================================================================
  // ÁREA 2: AUDITORÍA TRIBUTARIA (SENIAT)
  // =========================================================================

  // T1. Cruce Libros Compras/Ventas vs Forma 30 IVA y Libro Mayor
  const salesInv = periodInvoices.filter((i) => i.book === 'VENTAS');
  const purchaseInv = periodInvoices.filter((i) => i.book === 'COMPRAS');

  const debitFiscalBooksVES = salesInv.reduce(
    (s, i) => s + (i.vatGeneral || 0) + (i.vatReduced || 0) + (i.vatAdditional || 0),
    0
  );
  const creditFiscalBooksVES = purchaseInv.reduce(
    (s, i) => s + (i.vatGeneral || 0) + (i.vatReduced || 0) + (i.vatAdditional || 0),
    0
  );

  // Ledger IVA movements in period
  let debitFiscalLedgerVES = 0;
  let creditFiscalLedgerVES = 0;
  periodEntries.forEach((entry) => {
    entry.lines.forEach((line) => {
      if (
        line.accountCode === '2.1.03.01' ||
        line.accountCode === '2.1.03.02' ||
        line.accountCode === '2.1.03.03'
      ) {
        debitFiscalLedgerVES += (Number(line.credit) || 0) - (Number(line.debit) || 0);
      }
      if (
        line.accountCode === '1.1.04.01' ||
        line.accountCode === '1.1.04.02' ||
        line.accountCode === '1.1.04.03'
      ) {
        creditFiscalLedgerVES += (Number(line.debit) || 0) - (Number(line.credit) || 0);
      }
    });
  });

  // Invoice arithmetic VAT check (16%, 8%, 31%)
  const arithmeticVatIssues: string[] = [];
  periodInvoices.forEach((inv) => {
    const exp16 = (inv.baseGeneral || 0) * ((company.fiscalParams?.vatGeneral || 16) / 100);
    const exp8 = (inv.baseReduced || 0) * ((company.fiscalParams?.vatReduced || 8) / 100);
    const exp31 = (inv.baseAdditional || 0) * ((company.fiscalParams?.vatAdditional || 31) / 100);
    if (
      Math.abs(exp16 - (inv.vatGeneral || 0)) > 1.5 ||
      Math.abs(exp8 - (inv.vatReduced || 0)) > 1.5 ||
      Math.abs(exp31 - (inv.vatAdditional || 0)) > 1.5
    ) {
      arithmeticVatIssues.push(
        `Factura ${inv.book} #${inv.invoiceNumber}: alícuota de IVA no coincide con base imponible`
      );
    }
  });

  const debitGap = Math.abs(debitFiscalBooksVES - debitFiscalLedgerVES);
  const creditGap = Math.abs(creditFiscalBooksVES - creditFiscalLedgerVES);

  const overdueIvaObligations = compObligations.filter(
    (o) => o.entity === 'SENIAT' && /forma 30|iva/i.test(o.name) && o.status === 'vencida'
  );

  let t1Status: AuditSeverity = 'OK';
  if (overdueIvaObligations.length > 0 || debitGap > 5 || creditGap > 5 || arithmeticVatIssues.length > 0) {
    t1Status =
      overdueIvaObligations.length > 0 || debitGap > 50 || creditGap > 50
        ? 'CRITICO'
        : 'ADVERTENCIA';
  }

  const t1Summary =
    t1Status === 'OK'
      ? `Cruce exacto entre Libros IVA, Forma 30 y Mayor Contable: Débito ${formatBs(debitFiscalBooksVES)} | Crédito ${formatBs(creditFiscalBooksVES)}.`
      : `Diferencias detectadas en cruce IVA: Libros (Déb. ${formatBs(debitFiscalBooksVES)} / Créd. ${formatBs(creditFiscalBooksVES)}) vs Mayor (Déb. ${formatBs(debitFiscalLedgerVES)} / Créd. ${formatBs(creditFiscalLedgerVES)})${arithmeticVatIssues.length > 0 ? ` + ${arithmeticVatIssues.length} error(es) de alícuota` : ''}${overdueIvaObligations.length > 0 ? ` + ${overdueIvaObligations.length} Forma 30 vencida` : ''}.`;

  findings.push({
    id: 'T1-CRUCE-IVA-FORMA30',
    area: 'tributaria',
    areaLabel: 'Auditoría Tributaria (SENIAT)',
    title: 'Cruce Libros de Compras/Ventas vs. Forma 30 y Mayor',
    status: t1Status,
    summary: t1Summary,
    legalBasis: 'Ley del IVA Art. 56 • Reglamento General LIVA Art. 70–77 • Forma 30 SENIAT',
    recommendation:
      debitGap > 5 || creditGap > 5
        ? 'Contabilice las facturas pendientes del Libro de Ventas/Compras o concilie ajustes en las cuentas 2.1.03.01 (Débito Fiscal) y 1.1.04.01 (Crédito Fiscal).'
        : arithmeticVatIssues.length > 0
        ? 'Revise las alícuotas (16%, 8%, 31%) en las facturas señaladas en Libros IVA.'
        : 'Libros Fiscales y Forma 30 alineados con la contabilidad.',
    details: [
      `Débito Fiscal Libros (Ventas): ${formatBs(debitFiscalBooksVES)} vs Mayor (2.1.03.01): ${formatBs(debitFiscalLedgerVES)}`,
      `Crédito Fiscal Libros (Compras): ${formatBs(creditFiscalBooksVES)} vs Mayor (1.1.04.01): ${formatBs(creditFiscalLedgerVES)}`,
      ...arithmeticVatIssues,
      ...overdueIvaObligations.map((o) => `Obligación vencida: ${o.name} (Venció ${o.dueDate})`),
    ],
    affectedDocs: arithmeticVatIssues,
    targetModule: 'declaracion_iva',
  });

  // T2. Retenciones de IVA e ISLR Aplicadas vs Enteradas
  const vatRetainedPracticedVES = purchaseInv.reduce((s, i) => s + (i.vatRetained || 0), 0);
  const vatRetainedReceivedVES = salesInv.reduce((s, i) => s + (i.vatRetained || 0), 0);
  const missingRetentionVouchers = periodInvoices.filter(
    (i) => (i.vatRetained || 0) > 0 && (!i.retentionVoucherNumber || i.retentionVoucherNumber.trim() === '')
  );

  let vatRetainedCreditedLedger = 0;
  let vatRetainedRemittedLedger = 0;
  let islrRetainedLedgerVES = 0;
  let islrRemittedLedger = 0;

  periodEntries.forEach((entry) => {
    entry.lines.forEach((line) => {
      if (line.accountCode === '2.1.03.04') {
        vatRetainedCreditedLedger += Number(line.credit) || 0;
        vatRetainedRemittedLedger += Number(line.debit) || 0;
      }
      if (line.accountCode === '2.1.03.05') {
        islrRetainedLedgerVES += Number(line.credit) || 0;
        islrRemittedLedger += Number(line.debit) || 0;
      }
    });
  });

  const islrRegisteredVES = periodIslr.reduce((s, r) => s + (r.retainedAmountVES || 0), 0);
  const islrPendingEnterarVES = periodIslr
    .filter((r) => r.status === 'pendiente_enterar')
    .reduce((s, r) => s + (r.retainedAmountVES || 0), 0);
  const islrUnposted = periodIslr.filter((r) => r.retainedAmountVES > 0 && !r.journalEntryId);

  const retentionObligationsOverdue = compObligations.filter(
    (o) =>
      o.entity === 'SENIAT' &&
      /retenci/i.test(o.name) &&
      (o.status === 'vencida' || (o.status === 'pendiente' && o.dueDate < todayStr))
  );
  const pendingRetentionEnterar = Math.max(0, vatRetainedPracticedVES - vatRetainedRemittedLedger);

  let t2Status: AuditSeverity = 'OK';
  if (retentionObligationsOverdue.length > 0) {
    t2Status = 'CRITICO';
  } else if (
    missingRetentionVouchers.length > 0 ||
    islrUnposted.length > 0 ||
    Math.abs(islrRegisteredVES - islrRetainedLedgerVES) > 5 ||
    (company.isSpecialTaxpayer && pendingRetentionEnterar > 0 && endDate < todayStr) ||
    Math.abs(vatRetainedPracticedVES - vatRetainedCreditedLedger) > 5
  ) {
    t2Status = 'ADVERTENCIA';
  }

  const t2Summary =
    t2Status === 'OK'
      ? `Retenciones de IVA practicadas (${formatBs(vatRetainedPracticedVES)}), soportadas (${formatBs(vatRetainedReceivedVES)}) e ISLR (${formatBs(Math.max(islrRegisteredVES, islrRetainedLedgerVES))}) con comprobantes y enteramiento al día.`
      : `Atención en retenciones: ${missingRetentionVouchers.length} factura(s) IVA sin comprobante, ${islrUnposted.length} retención(es) ISLR sin asiento contable, ${formatBs(pendingRetentionEnterar)} IVA / ${formatBs(islrPendingEnterarVES)} ISLR por enterar y ${retentionObligationsOverdue.length} obligación(es) vencida(s).`;

  findings.push({
    id: 'T2-RETENCIONES-IVA-ISLR',
    area: 'tributaria',
    areaLabel: 'Auditoría Tributaria (SENIAT)',
    title: 'Retenciones de IVA e ISLR Aplicadas vs. Enteradas',
    status: t2Status,
    summary: t2Summary,
    legalBasis: 'Providencia SNAT/2015/0049 (Retenciones IVA) • Decreto 1.808 (Retenciones ISLR)',
    recommendation:
      retentionObligationsOverdue.length > 0
        ? 'Entere de inmediato las retenciones vencidas ante el portal SENIAT y registre el pago en Calendario de Obligaciones.'
        : islrUnposted.length > 0
        ? 'Contabilice las retenciones de ISLR pendientes desde "14. Retenciones ISLR" para reflejar el pasivo 2.1.03.05 en Diario.'
        : missingRetentionVouchers.length > 0
        ? 'Cargue el número de comprobante y fecha de retención en todas las facturas con retención para poder descontarlas en Forma 30 / TXT.'
        : 'Control quincenal y mensual de retenciones conforme.',
    details: [
      `Retenciones IVA Practicadas (Compras): ${formatBs(vatRetainedPracticedVES)} | Enteradas en Diario (2.1.03.04): ${formatBs(vatRetainedRemittedLedger)}`,
      `Retenciones IVA Soportadas (Ventas): ${formatBs(vatRetainedReceivedVES)}`,
      `Retenciones ISLR Decreto 1.808 (Comprobantes): ${formatBs(islrRegisteredVES)} | Por Enterar: ${formatBs(islrPendingEnterarVES)}`,
      `Retenciones ISLR Contabilizadas (2.1.03.05): ${formatBs(islrRetainedLedgerVES)} | Enteradas: ${formatBs(islrRemittedLedger)}`,
      ...islrUnposted.map(
        (r) => `Comprobante ISLR ${r.voucherNumber} (${r.beneficiaryName}): sin asiento en Diario`
      ),
      ...missingRetentionVouchers.map(
        (inv) => `Falta N° comprobante retención en ${inv.book} #${inv.invoiceNumber} (${inv.partyName})`
      ),
    ],
    affectedDocs: [
      ...missingRetentionVouchers.map((i) => `${i.book} #${i.invoiceNumber}`),
      ...islrUnposted.map((r) => `ISLR ${r.voucherNumber}`),
    ],
    targetModule: islrUnposted.length > 0 || islrPendingEnterarVES > 0 ? 'retenciones_islr' : 'declaracion_iva',
  });

  // T3. Validación IGTF 3% en Operaciones en Divisas
  const igtfBooksVES = periodInvoices.reduce((s, i) => s + (i.igtfAmount || 0), 0);
  let igtfLedgerVES = 0;
  let usdCashEntriesWithoutIgtf = 0;
  const usdCashWarnings: string[] = [];

  periodEntries.forEach((entry) => {
    let usesCajaDivisas = false;
    entry.lines.forEach((line) => {
      if (line.accountCode === '2.1.03.06') {
        igtfLedgerVES += Number(line.credit) || 0;
      }
      if (line.accountCode === '1.1.01.07' || /caja.*divisas|efectivo usd/i.test(line.accountName)) {
        usesCajaDivisas = true;
      }
    });
    const hasIgtfLine = entry.lines.some((l) => l.accountCode === '2.1.03.06' || /igtf/i.test(l.accountName));
    const isThirdPartyOp = entry.lines.some(
      (l) =>
        l.accountCode.startsWith('4.') ||
        l.accountCode.startsWith('1.1.02') ||
        l.accountCode.startsWith('2.1.01') ||
        l.accountCode.startsWith('6.')
    );
    if (usesCajaDivisas && isThirdPartyOp && !hasIgtfLine && company.isSpecialTaxpayer) {
      usdCashEntriesWithoutIgtf += 1;
      usdCashWarnings.push(`Asiento #${entry.entryNumber} (${entry.date}): movimiento comercial en Caja Divisas sin registro de IGTF 3%`);
    }
  });

  let t3Status: AuditSeverity = 'OK';
  if (Math.abs(igtfBooksVES - igtfLedgerVES) > 5 || usdCashEntriesWithoutIgtf > 0) {
    t3Status = 'ADVERTENCIA';
  }
  const overdueIgtfObligation = compObligations.some(
    (o) => o.entity === 'SENIAT' && /igtf/i.test(o.name) && o.status === 'vencida'
  );
  if (overdueIgtfObligation) t3Status = 'CRITICO';

  findings.push({
    id: 'T3-IGTF-DIVISAS',
    area: 'tributaria',
    areaLabel: 'Auditoría Tributaria (SENIAT)',
    title: 'Validación de IGTF (3%) en Operaciones en Divisas',
    status: t3Status,
    summary:
      t3Status === 'OK'
        ? `IGTF 3% consistente entre Libros (${formatBs(igtfBooksVES)}) y Contabilidad (${formatBs(igtfLedgerVES)}).`
        : `Discrepancia u omisión potencial de IGTF 3%: Libros ${formatBs(igtfBooksVES)} vs Mayor ${formatBs(igtfLedgerVES)}${usdCashEntriesWithoutIgtf > 0 ? ` (${usdCashEntriesWithoutIgtf} asiento(s) en efectivo USD sin línea IGTF)` : ''}.`,
    legalBasis: 'Ley de IGTF (G.O. Ext. 6.687) • Alícuota 3% Sujetos Pasivos Especiales',
    recommendation:
      t3Status !== 'OK'
        ? 'Verifique que todo pago recibido en divisas en efectivo o criptoactivos distintos al Bolívar genere la percepción de IGTF 3% en la cuenta 2.1.03.06.'
        : 'Percepción y registro contable del IGTF conforme.',
    details: [
      `IGTF 3% en Facturas del lapso: ${formatBs(igtfBooksVES)}`,
      `IGTF 3% en Libro Diario (2.1.03.06): ${formatBs(igtfLedgerVES)}`,
      ...usdCashWarnings,
    ],
    affectedDocs: usdCashWarnings,
    targetModule: 'libros_iva',
  });

  // =========================================================================
  // ÁREA 3: AUDITORÍA LABORAL Y PARAFISCAL (LOTTT)
  // =========================================================================
  const laborParams = company.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS;
  const activeEmployees = compEmployees.filter((e) => e.status === 'activo');
  const hasEmployees = laborParams.hasEmployees !== false || activeEmployees.length > 0;

  // L1. Aportes Parafiscales (IVSS, Banavih/FAOV, INCES, ISSO, MPPT) & Solvencia RNET
  const laborEntities = new Set(['IVSS', 'BANAVIH', 'INCES', 'ISSO', 'MINPPTRASS']);
  const laborObligations = compObligations.filter((o) => laborEntities.has(o.entity) || o.isLaborObligation);
  const overdueParafiscales = laborObligations.filter((o) => o.status === 'vencida');
  const pendingParafiscalesInLap = laborObligations.filter(
    (o) => o.status === 'pendiente' && o.dueDate >= startDate && o.dueDate <= endDate
  );

  const payrollsInRange = compPayrolls.filter(
    (p) =>
      (p.periodStartDate >= startDate && p.periodStartDate <= endDate) ||
      (p.periodEndDate >= startDate && p.periodEndDate <= endDate) ||
      (p.paymentDate >= startDate && p.paymentDate <= endDate)
  );
  const rnetExpired =
    !!laborParams.rnetSolvencyExpirationDate && laborParams.rnetSolvencyExpirationDate < endDate;

  let l1Status: AuditSeverity = 'OK';
  if (!hasEmployees) {
    l1Status = 'OK';
  } else if (overdueParafiscales.length > 0 || rnetExpired) {
    l1Status = 'CRITICO';
  } else if (pendingParafiscalesInLap.length > 0 || (activeEmployees.length > 0 && payrollsInRange.length === 0)) {
    l1Status = 'ADVERTENCIA';
  }

  const l1Summary = !hasEmployees
    ? 'Entidad configurada sin trabajadores en nómina; no aplican aportes parafiscales laborales.'
    : l1Status === 'OK'
    ? `Solvencia parafiscal (IVSS, Banavih/FAOV, INCES, ISSO, MPPT/RNET) vigente al ${endDate} con ${payrollsInRange.length} período(s) de nómina procesados.`
    : `Hallazgos parafiscales: ${overdueParafiscales.length} obligación(es) vencida(s), ${pendingParafiscalesInLap.length} pendiente(s) en el lapso${rnetExpired ? ', Solvencia RNET/MPPT vencida' : ''}${activeEmployees.length > 0 && payrollsInRange.length === 0 ? ', sin corridas de nómina guardadas en el lapso' : ''}.`;

  findings.push({
    id: 'L1-PARAFISCALES-NOMINA',
    area: 'laboral',
    areaLabel: 'Auditoría Laboral y Parafiscal (LOTTT)',
    title: 'Aportes Parafiscales (IVSS, FAOV, INCES, ISSO, MPPT) y Nómina',
    status: l1Status,
    summary: l1Summary,
    legalBasis: 'LOTTT • Ley del Seguro Social • Ley FAOV (Banavih) • Ley INCES • LOPCYMAT',
    recommendation:
      overdueParafiscales.length > 0 || rnetExpired
        ? 'Regularice de inmediato las planillas vencidas en el Calendario de Obligaciones y renueve la solvencia laboral RNET (MINPPTRASS).'
        : payrollsInRange.length === 0 && activeEmployees.length > 0
        ? 'Confirme y guarde las corridas de nómina del lapso en "Nómina & Prestaciones" y genere su asiento contable.'
        : 'Cumplimiento parafiscal oportuno.',
    details: [
      `Trabajadores activos: ${activeEmployees.length} | Corridas de nómina registradas en el lapso: ${payrollsInRange.length}`,
      `Solvencia RNET / MINPPTRASS vigente hasta: ${laborParams.rnetSolvencyExpirationDate || 'Sin configurar'}`,
      ...overdueParafiscales.map((o) => `VENCIDA (${o.entity}): ${o.name} — Venció ${o.dueDate}`),
      ...pendingParafiscalesInLap.map((o) => `PENDIENTE (${o.entity}): ${o.name} — Vence ${o.dueDate}`),
    ],
    affectedDocs: overdueParafiscales.map((o) => `${o.entity}: ${o.name}`),
    targetModule: overdueParafiscales.length > 0 ? 'obligaciones' : 'nomina',
  });

  // L2. Garantía de Prestaciones Sociales, Fideicomiso e Intereses (Art. 142-143 LOTTT)
  let dualSeveranceReserveVES = 0;
  let totalFideicomisoBalanceVES = 0;
  activeEmployees.forEach((emp) => {
    const empAdvances = compAdvances
      .filter((a) => a.employeeId === emp.id && a.type === 'prestaciones')
      .reduce((s, a) => s + a.amountVES, 0);
    const dual = calculateDualSeverance(emp, endDate, laborParams, empAdvances);
    dualSeveranceReserveVES += dual.netSeverancePayableVES;
    totalFideicomisoBalanceVES += emp.fideicomisoAccountBalanceVES || 0;
  });

  const accPrestaciones = accountBalances.get('2.1.02.02');
  const recordedSeveranceLiabilityVES = accPrestaciones
    ? Math.max(0, accPrestaciones.credit - accPrestaciones.debit)
    : 0;

  const overdueSettlements = compSettlements.filter(
    (s) => s.status === 'borrador' && s.paymentDeadlineDate < todayStr
  );

  let l2Status: AuditSeverity = 'OK';
  if (overdueSettlements.length > 0) {
    l2Status = 'CRITICO';
  } else if (
    hasEmployees &&
    activeEmployees.length > 0 &&
    dualSeveranceReserveVES > 0 &&
    recordedSeveranceLiabilityVES + totalFideicomisoBalanceVES < dualSeveranceReserveVES * 0.5
  ) {
    l2Status = 'ADVERTENCIA';
  }

  findings.push({
    id: 'L2-PRESTACIONES-FIDEICOMISO',
    area: 'laboral',
    areaLabel: 'Auditoría Laboral y Parafiscal (LOTTT)',
    title: 'Garantía de Prestaciones Sociales, Fideicomiso y Liquidaciones',
    status: l2Status,
    summary: !hasEmployees
      ? 'No existen pasivos laborales por prestaciones sociales activos.'
      : l2Status === 'OK'
      ? `Pasivo de prestaciones sociales (${formatBs(dualSeveranceReserveVES)}) y plazos de liquidación bajo control conforme a los Art. 142–143 LOTTT.`
      : overdueSettlements.length > 0
      ? `¡Alerta crítica! ${overdueSettlements.length} liquidación(es) en borrador superaron el plazo legal de 5 días continuos (Art. 142 LOTTT).`
      : `Brecha de provisión: el cálculo Dual LOTTT asciende a ${formatBs(dualSeveranceReserveVES)}, mientras que la provisión contable/fideicomiso registrada suma ${formatBs(recordedSeveranceLiabilityVES + totalFideicomisoBalanceVES)}.`,
    legalBasis: 'LOTTT Art. 141, 142 (Sistema Dual), 143 (Fideicomiso / Garantía) y 144',
    recommendation:
      overdueSettlements.length > 0
        ? 'Pague y asiente inmediatamente las liquidaciones vencidas para evitar intereses moratorios.'
        : l2Status === 'ADVERTENCIA'
        ? 'Registre el asiento trimestral de provisión de Garantía de Prestaciones Sociales (15 días/trimestre + intereses BCV) en la cuenta 2.1.02.02 o actualice el saldo del Fideicomiso.'
        : 'Reservas laborales debidamente conciliadas.',
    details: [
      `Reserva Dual LOTTT calculada al ${endDate}: ${formatBs(dualSeveranceReserveVES)}`,
      `Saldo contable en 2.1.02.02 (Prestaciones por Pagar): ${formatBs(recordedSeveranceLiabilityVES)}`,
      `Saldo en cuentas de Fideicomiso Bancario: ${formatBs(totalFideicomisoBalanceVES)}`,
      `Tasa activa BCV aplicada a prestaciones: ${laborParams.bcvInterestRateSeveranceAnnual || 52.5}% anual`,
      ...overdueSettlements.map(
        (s) => `Liquidación vencida: ${s.employeeName} — Plazo límite era ${s.paymentDeadlineDate}`
      ),
    ],
    affectedDocs: overdueSettlements.map((s) => `${s.employeeName} (${s.terminationDate})`),
    targetModule: 'nomina',
  });

  // Group into 3 clean areas
  const buildAreaSummary = (
    area: AuditAreaId,
    title: string,
    subtitle: string
  ): AuditAreaSummary => {
    const areaFindings = findings.filter((f) => f.area === area);
    return {
      area,
      title,
      subtitle,
      status: rollupStatus(areaFindings),
      okCount: areaFindings.filter((f) => f.status === 'OK').length,
      warningCount: areaFindings.filter((f) => f.status === 'ADVERTENCIA').length,
      criticalCount: areaFindings.filter((f) => f.status === 'CRITICO').length,
      findings: areaFindings,
    };
  };

  const areas: AuditAreaSummary[] = [
    buildAreaSummary(
      'contable',
      '1. Auditoría Contable (VEN-NIF PYME)',
      'Partida doble, saldos rojos en activos/bancos, conciliación y trazabilidad de soportes'
    ),
    buildAreaSummary(
      'tributaria',
      '2. Auditoría Tributaria (SENIAT)',
      'Cruce Libros IVA vs Forma 30, retenciones IVA/ISLR aplicadas vs enteradas e IGTF 3%'
    ),
    buildAreaSummary(
      'laboral',
      '3. Auditoría Laboral y Parafiscal (LOTTT)',
      'Solvencia IVSS, Banavih/FAOV, INCES, ISSO, MPPT/RNET y Garantía de Prestaciones'
    ),
  ];

  return {
    generatedAt: new Date().toISOString(),
    companyId: company.id,
    companyName: company.name,
    companyRif: company.rif,
    isSpecialTaxpayer: company.isSpecialTaxpayer,
    preset,
    periodLabel,
    startDate,
    endDate,
    overallStatus: rollupStatus(findings),
    totals: {
      ok: findings.filter((f) => f.status === 'OK').length,
      warning: findings.filter((f) => f.status === 'ADVERTENCIA').length,
      critical: findings.filter((f) => f.status === 'CRITICO').length,
      totalChecks: findings.length,
    },
    metrics: {
      entriesCount: periodEntries.length,
      totalDebitVES,
      totalCreditVES,
      unbalancedEntriesCount: unbalancedList.length,
      negativeAssetAccountsCount: negativeAssets.length,
      unreconciledBankCount: unreconciledBankItems.length,
      unpostedInvoicesCount: unpostedInvoices.length,
      salesInvoicesCount: salesInv.length,
      purchaseInvoicesCount: purchaseInv.length,
      debitFiscalBooksVES,
      creditFiscalBooksVES,
      debitFiscalLedgerVES,
      creditFiscalLedgerVES,
      vatRetainedPracticedVES,
      vatRetainedReceivedVES,
      islrRetainedLedgerVES,
      igtfBooksVES,
      igtfLedgerVES,
      activeEmployeesCount: activeEmployees.length,
      payrollPeriodsInRange: payrollsInRange.length,
      overdueParafiscalesCount: overdueParafiscales.length,
      pendingParafiscalesCount: pendingParafiscalesInLap.length,
      dualSeveranceReserveVES,
      recordedSeveranceLiabilityVES,
    },
    areas,
    findings,
    accountAudit,
  };
}
