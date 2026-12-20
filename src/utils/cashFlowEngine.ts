/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BankStatementItem,
  CashBox,
  CashMovement,
  Company,
  JournalEntry,
} from '../types/accounting';
import { BcvRateService } from '../services/BcvRateService';

export type CashFlowPeriodPreset =
  | 'mensual'
  | 'trimestral'
  | 'semestral'
  | 'anual'
  | 'personalizado';

export type CashFlowActivityType = 'operacion' | 'inversion' | 'financiacion';

export type CashFlowSubGroupKey =
  | 'operacion_cobros'
  | 'operacion_proveedores_gastos'
  | 'operacion_nomina'
  | 'operacion_fiscal'
  | 'operacion_otros'
  | 'inversion_activos'
  | 'financiacion_capital_deuda';

export interface CashFlowLineItem {
  id: string;
  activity: CashFlowActivityType;
  subGroupKey: CashFlowSubGroupKey;
  subGroupLabel: string;
  date: string;
  referenceDoc: string;
  description: string;
  source: 'diario' | 'caja_pendiente';
  cashAccountCode: string;
  cashAccountLabel: string;
  counterpartCode: string;
  counterpartName: string;
  amountVES: number; // + inflow, - outflow
  amountUSD: number; // + inflow, - outflow
  bcvRateUsed: number;
  entryNumber?: number;
}

export interface CashFlowCategorySummary {
  subGroupKey: CashFlowSubGroupKey;
  subGroupLabel: string;
  inflowsVES: number;
  outflowsVES: number;
  netVES: number;
  netUSD: number;
  items: CashFlowLineItem[];
}

export interface CashFlowActivitySection {
  activity: CashFlowActivityType;
  title: string;
  normativeRef: string;
  categories: CashFlowCategorySummary[];
  inflowsVES: number;
  outflowsVES: number;
  netVES: number;
  netUSD: number;
}

export interface CashAccountSnapshot {
  code: string;
  name: string;
  kind: 'caja_general' | 'caja_chica' | 'caja_divisas' | 'banco';
  initialVES: number;
  inflowsVES: number;
  outflowsVES: number;
  endingVES: number;
  endingUSD: number;
  isNativeUSD: boolean;
  nativeUSDAmount?: number;
}

export interface CashFlowLiquidityAlert {
  id: string;
  severity: 'CRITICO' | 'ADVERTENCIA';
  title: string;
  detail: string;
}

export interface CashFlowStatementResult {
  companyId: string;
  companyName: string;
  companyRif: string;
  startDate: string;
  endDate: string;
  periodLabel: string;
  preset: CashFlowPeriodPreset;
  bcvRateReference: number;
  operating: CashFlowActivitySection;
  investing: CashFlowActivitySection;
  financing: CashFlowActivitySection;
  netCashVariationVES: number;
  netCashVariationUSD: number;
  beginningCashVES: number;
  beginningCashUSD: number;
  endingCashVES: number;
  endingCashUSD: number;
  internalTransfersCount: number;
  internalTransfersVolumeVES: number;
  unpostedCashMovementsCount: number;
  unreconciledBankCount: number;
  unreconciledBankVolumeVES: number;
  accountSnapshots: CashAccountSnapshot[];
  liquidityAlerts: CashFlowLiquidityAlert[];
  allItems: CashFlowLineItem[];
}

const CASH_AND_BANK_PREFIX = '1.1.01';
const CASH_BOX_CODES = new Set(['1.1.01.01', '1.1.01.02', '1.1.01.07']);

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;

const SUBGROUP_LABELS: Record<CashFlowSubGroupKey, string> = {
  operacion_cobros: 'Cobros procedentes de ventas y clientes',
  operacion_proveedores_gastos: 'Pagos a proveedores, compras y gastos operativos',
  operacion_nomina: 'Pagos a trabajadores, nómina y aportes parafiscales',
  operacion_fiscal: 'Pagos de impuestos, retenciones SENIAT y tributos municipales',
  operacion_otros: 'Otros cobros y pagos de actividades de operación',
  inversion_activos: 'Adquisición y disposición de propiedad, planta y equipos',
  financiacion_capital_deuda: 'Aportes de capital, préstamos y dividendos',
};

const SUBGROUP_ACTIVITY: Record<CashFlowSubGroupKey, CashFlowActivityType> = {
  operacion_cobros: 'operacion',
  operacion_proveedores_gastos: 'operacion',
  operacion_nomina: 'operacion',
  operacion_fiscal: 'operacion',
  operacion_otros: 'operacion',
  inversion_activos: 'inversion',
  financiacion_capital_deuda: 'financiacion',
};

export function resolveCashFlowPeriodRange(opts: {
  preset: CashFlowPeriodPreset;
  year: number;
  month: number;
  quarter: 1 | 2 | 3 | 4;
  semester: 1 | 2;
  customStart: string;
  customEnd: string;
}): { startDate: string; endDate: string; periodLabel: string } {
  const { preset, semester, customStart, customEnd } = opts;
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
      periodLabel: `Ejercicio Anual ${year} (Enero–Diciembre)`,
    };
  }

  const safeStart = customStart || `${year}-01-01`;
  const safeEnd = customEnd && customEnd >= safeStart ? customEnd : safeStart;
  return {
    startDate: safeStart,
    endDate: safeEnd,
    periodLabel: `Del ${safeStart} al ${safeEnd}`,
  };
}

function isCashOrBankAccount(code: string): boolean {
  return (code || '').startsWith(CASH_AND_BANK_PREFIX);
}

function classifyCounterpart(
  accountCode: string,
  accountName: string,
  entryDescription: string,
  isInflow: boolean,
  paymentType?: JournalEntry['paymentType']
): CashFlowSubGroupKey {
  const code = (accountCode || '').trim();
  const text = `${accountName || ''} ${entryDescription || ''}`.toLowerCase();

  // 1. Actividades de Inversión (Activos No Corrientes 1.2.*)
  if (code.startsWith('1.2')) {
    return 'inversion_activos';
  }

  // 2. Actividades de Financiación (Patrimonio 3.*, Pasivo No Corriente / Préstamos 2.2.*)
  if (code.startsWith('3.') || code.startsWith('2.2')) {
    return 'financiacion_capital_deuda';
  }
  if (/pr[eé]stamo|financiamiento|pagar[eé]|dividendo|aporte.*socio|capital social/i.test(text)) {
    return 'financiacion_capital_deuda';
  }

  // 3. Actividades de Operación
  // 3a. Nómina y Parafiscales
  if (
    code.startsWith('2.1.02') ||
    code === '6.1.01.01' ||
    /n[oó]mina|sueldo|salario|prestaciones|fideicomiso|finiquito|liquidaci[oó]n|ivss|faov|banavih|inces|parafiscal/i.test(
      text
    )
  ) {
    return 'operacion_nomina';
  }

  // 3b. Pagos fiscales y tributos
  if (
    code.startsWith('2.1.03') ||
    code === '1.1.04.06' ||
    code === '6.1.01.07' ||
    /seniat|enteramiento|retenci[oó]n.*iva|retenci[oó]n.*islr|igtf|impuesto municipal|alcald[ií]a|forma 30|tribut/i.test(
      text
    )
  ) {
    return 'operacion_fiscal';
  }

  // 3c. Cobros de ventas y clientes
  if (
    isInflow &&
    (paymentType === 'cobro_venta' ||
      code.startsWith('4.1') ||
      code === '1.1.02.01' ||
      code === '2.1.01.02' ||
      /venta|cobro|cliente|factura.*venta|mostrador/i.test(text))
  ) {
    return 'operacion_cobros';
  }

  // 3d. Pagos a proveedores y gastos operativos
  if (
    !isInflow &&
    (paymentType === 'pago_compra' ||
      code.startsWith('2.1.01') ||
      code.startsWith('1.1.03') ||
      code.startsWith('1.1.02.02') ||
      code.startsWith('5.') ||
      code.startsWith('6.'))
  ) {
    return 'operacion_proveedores_gastos';
  }

  if (code.startsWith('2.1.01') || code.startsWith('5.') || code.startsWith('6.')) {
    return 'operacion_proveedores_gastos';
  }

  return 'operacion_otros';
}

function getEffectiveRateForDate(
  dateStr: string,
  explicitRate: number | undefined,
  fallbackRate: number
): number {
  if (explicitRate && explicitRate > 0) return explicitRate;
  const lookup = BcvRateService.getRateForDate(dateStr);
  if (lookup.hasRate && lookup.rate > 0) return lookup.rate;
  return fallbackRate > 0 ? fallbackRate : 0;
}

function detectCashAccountKind(code: string, name: string): CashAccountSnapshot['kind'] {
  if (code === '1.1.01.02' || /caja\s*chica/i.test(name)) return 'caja_chica';
  if (code === '1.1.01.07' || /divisa|usd|efectivo usd/i.test(name)) return 'caja_divisas';
  if (code === '1.1.01.01' || /^caja/i.test(name)) return 'caja_general';
  return 'banco';
}

export function computeCashFlowStatement(params: {
  company: Company;
  journalEntries: JournalEntry[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  bankStatements?: BankStatementItem[];
  bcvRate: number;
  startDate: string;
  endDate: string;
  periodLabel: string;
  preset: CashFlowPeriodPreset;
}): CashFlowStatementResult {
  const {
    company,
    journalEntries = [],
    cashBoxes = [],
    cashMovements = [],
    bankStatements = [],
    bcvRate: rawBcvRate,
    startDate,
    endDate,
    periodLabel,
    preset,
  } = params;

  const bcvRate = Number.isFinite(rawBcvRate) && rawBcvRate > 0 ? rawBcvRate : 0;

  const compEntries = (journalEntries || [])
    .filter((e) => e && e.companyId === company?.id)
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.entryNumber || 0) - (b.entryNumber || 0));
  const compBoxes = (cashBoxes || []).filter((b) => b && b.companyId === company?.id && b.isActive);
  const compMovs = (cashMovements || []).filter((m) => m && m.companyId === company?.id);
  const compBanks = (bankStatements || []).filter((b) => b && b.companyId === company?.id);

  // Build snapshot map for all Cash & Bank accounts (1.1.01.*)
  const accountMap = new Map<string, CashAccountSnapshot>();
  const ensureSnapshot = (code: string, name: string, isNativeUSD = false): CashAccountSnapshot => {
    const existing = accountMap.get(code);
    if (existing) return existing;
    const snap: CashAccountSnapshot = {
      code,
      name: name || code,
      kind: detectCashAccountKind(code, name),
      initialVES: 0,
      inflowsVES: 0,
      outflowsVES: 0,
      endingVES: 0,
      endingUSD: 0,
      isNativeUSD: isNativeUSD || code === '1.1.01.07' || code === '1.1.01.06',
      nativeUSDAmount: 0,
    };
    accountMap.set(code, snap);
    return snap;
  };

  // Pre-seed active CashBoxes (for naming and any openingBalance not in Diario)
  compBoxes.forEach((box) => {
    const snap = ensureSnapshot(box.accountCode, box.accountName || box.name, box.currency === 'USD');
    if (box.openingBalance && Math.abs(box.openingBalance) > 0.001) {
      const openingVES =
        box.currency === 'USD'
          ? round2(box.openingBalance * (bcvRate > 0 ? bcvRate : 0))
          : round2(box.openingBalance);
      snap.initialVES = round2(snap.initialVES + openingVES);
      if (box.currency === 'USD') {
        snap.nativeUSDAmount = round2((snap.nativeUSDAmount || 0) + box.openingBalance);
      }
    }
  });

  // Track line items & internal transfers
  const lineItems: CashFlowLineItem[] = [];
  let internalTransfersCount = 0;
  let internalTransfersVolumeVES = 0;

  // 1. Process Journal Entries touching 1.1.01.*
  compEntries.forEach((entry) => {
    const entryDate = (entry.date || '').slice(0, 10);
    if (!entryDate || entryDate > endDate) return;

    const lines = Array.isArray(entry.lines) ? entry.lines : [];
    const cashLines = lines.filter((l) => isCashOrBankAccount(l.accountCode));
    if (cashLines.length === 0) return;

    const nonCashLines = lines.filter((l) => !isCashOrBankAccount(l.accountCode));
    const cashNet = round2(
      cashLines.reduce((sum, l) => sum + ((Number(l.debit) || 0) - (Number(l.credit) || 0)), 0)
    );

    // Update individual cash/bank account snapshots
    cashLines.forEach((l) => {
      const safeAccName = l.accountName || l.accountCode || 'Cuenta Efectivo';
      const cleanName = safeAccName.includes(' - ')
        ? safeAccName.split(' - ').slice(1).join(' - ')
        : safeAccName;
      const snap = ensureSnapshot(l.accountCode || '1.1.01.01', cleanName);
      const debit = Number(l.debit) || 0;
      const credit = Number(l.credit) || 0;
      const delta = round2(debit - credit);

      if (entryDate < startDate) {
        snap.initialVES = round2(snap.initialVES + delta);
      } else {
        snap.inflowsVES = round2(snap.inflowsVES + debit);
        snap.outflowsVES = round2(snap.outflowsVES + credit);
      }

      // Track USD native amount if entry is USD on Caja Divisas / Custodia
      if (snap.isNativeUSD && entry.currencyOrigin === 'USD' && entry.bcvRate > 0) {
        const lineUsd = round2(delta / entry.bcvRate);
        snap.nativeUSDAmount = round2((snap.nativeUSDAmount || 0) + lineUsd);
      }
    });

    // Only entries inside [startDate .. endDate] generate period cash flow lines
    if (entryDate < startDate) return;

    // Pure internal transfer between cash/bank accounts (e.g. Caja Principal -> Caja Chica, Cash -> Bank)
    if (nonCashLines.length === 0 || Math.abs(cashNet) < 0.01) {
      internalTransfersCount += 1;
      const transferVol = cashLines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
      internalTransfersVolumeVES = round2(internalTransfersVolumeVES + transferVol);
      return;
    }

    const rateUsed = getEffectiveRateForDate(entryDate, entry.bcvRate, bcvRate);
    const isInflow = cashNet > 0;
    const primaryCashLine =
      cashLines.find((l) => (isInflow ? l.debit > 0 : l.credit > 0)) || cashLines[0];
    const cashAccountLabel = primaryCashLine.accountName || primaryCashLine.accountCode;

    // Group or allocate across non-cash counterpart lines proportionally so sum === cashNet
    // Wait: for clean presentation, if non-cash lines map to the same subGroup, combine or allocate cleanly.
    const counterpartWeights = nonCashLines.map((l) => {
      // Opposite side of cash flow:
      // If cash increased (inflow, debit to 1.1.01), sources are credits on non-cash (credit - debit).
      // If cash decreased (outflow, credit to 1.1.01), uses are debits on non-cash (debit - credit).
      const signedWeight = isInflow
        ? (Number(l.credit) || 0) - (Number(l.debit) || 0)
        : (Number(l.debit) || 0) - (Number(l.credit) || 0);
      return {
        line: l,
        weight: signedWeight,
      };
    });

    const totalWeight = counterpartWeights.reduce((s, w) => s + w.weight, 0);

    if (Math.abs(totalWeight) > 0.01 && counterpartWeights.length > 1) {
      // Allocate by subgroup so e.g. Base + IVA Crédito Fiscal stay unified or split accurately
      const subGroupBuckets = new Map<
        CashFlowSubGroupKey,
        { weight: number; mainLine: JournalEntry['lines'][number] }
      >();

      counterpartWeights.forEach(({ line, weight }) => {
        if (Math.abs(weight) < 0.005) return;
        // Skip VAT credit/debit split lines if there's an operational base line — Wait!
        // In VEN-NIF PYME Direct Method, IVA paid to supplier or collected from client IS part of the cash flow with supplier/customer!
        // Wait: if someone pays rent + IVA 16% - Retención 75%, lines are:
        //   6.1.01.02 (+20.000), 1.1.04.01 (+3.200), 2.1.03.04 (-2.400) => net 20.800 cash!
        //   If we classified 2.1.03.04 as fiscal (-2.400) when it's actually a withholding retained on the supplier invoice,
        //   it would split 20.800 into +23.200 (proveedores) and -2.400 (fiscal positive!).
        // Instead, when an entry is a single supplier/customer invoice payment or expense (linkedInvoiceId or single dominant account),
        // the net cash paid to the supplier is ONE coherent cash flow item!
        const subKey = classifyCounterpart(
          line.accountCode,
          line.accountName,
          entry.description,
          isInflow,
          entry.paymentType
        );
        const prev = subGroupBuckets.get(subKey);
        if (prev) {
          prev.weight = round2(prev.weight + weight);
        } else {
          subGroupBuckets.set(subKey, { weight, mainLine: line });
        }
      });

      // Check if this is an invoice/operational payment where VAT/withholding lines belong to the main expense/sale
      const hasMixedVatWithholding =
        subGroupBuckets.size > 1 &&
        subGroupBuckets.has('operacion_fiscal') &&
        (subGroupBuckets.has('operacion_proveedores_gastos') ||
          subGroupBuckets.has('operacion_cobros'));

      const shouldKeepSinglePrimary =
        hasMixedVatWithholding ||
        Boolean(entry.linkedInvoiceId) ||
        subGroupBuckets.size <= 1;

      if (shouldKeepSinglePrimary) {
        // Choose the dominant non-VAT / non-tax counterpart line as primary classifier
        const dominantNonTax =
          nonCashLines.find(
            (l) =>
              !l.accountCode.startsWith('1.1.04') &&
              !l.accountCode.startsWith('2.1.03.01') &&
              !l.accountCode.startsWith('2.1.03.02') &&
              !l.accountCode.startsWith('2.1.03.03') &&
              !l.accountCode.startsWith('2.1.03.04')
          ) || nonCashLines[0];

        const subKey = classifyCounterpart(
          dominantNonTax.accountCode,
          dominantNonTax.accountName,
          entry.description,
          isInflow,
          entry.paymentType
        );

        const entryUsd = entry.amountUSD ?? 0;
        const amountUSD =
          entry.currencyOrigin === 'USD' && entryUsd > 0 && Math.abs(cashNet) === entry.amountVES
            ? isInflow
              ? Math.abs(entryUsd)
              : -Math.abs(entryUsd)
            : rateUsed > 0
            ? round2(cashNet / rateUsed)
            : 0;

        lineItems.push({
          id: `cf-je-${entry.id}`,
          activity: SUBGROUP_ACTIVITY[subKey],
          subGroupKey: subKey,
          subGroupLabel: SUBGROUP_LABELS[subKey],
          date: entryDate,
          referenceDoc: entry.referenceDoc || `Asiento #${entry.entryNumber}`,
          description: entry.description,
          source: 'diario',
          cashAccountCode: primaryCashLine.accountCode,
          cashAccountLabel,
          counterpartCode: dominantNonTax.accountCode,
          counterpartName: dominantNonTax.accountName,
          amountVES: cashNet,
          amountUSD,
          bcvRateUsed: rateUsed,
          entryNumber: entry.entryNumber,
        });
      } else {
        // Distinct economic activities in the same compound entry -> emit one item per bucket summing to cashNet
        let allocatedSum = 0;
        const bucketArr = Array.from(subGroupBuckets.entries());
        bucketArr.forEach(([subKey, info], idx) => {
          const isLast = idx === bucketArr.length - 1;
          const portionVES = isLast
            ? round2(cashNet - allocatedSum)
            : round2((cashNet * info.weight) / totalWeight);
          allocatedSum = round2(allocatedSum + portionVES);
          if (Math.abs(portionVES) < 0.01) return;

          lineItems.push({
            id: `cf-je-${entry.id}-${idx}`,
            activity: SUBGROUP_ACTIVITY[subKey],
            subGroupKey: subKey,
            subGroupLabel: SUBGROUP_LABELS[subKey],
            date: entryDate,
            referenceDoc: entry.referenceDoc || `Asiento #${entry.entryNumber}`,
            description: `${entry.description} (${info.mainLine.accountName})`,
            source: 'diario',
            cashAccountCode: primaryCashLine.accountCode,
            cashAccountLabel,
            counterpartCode: info.mainLine.accountCode,
            counterpartName: info.mainLine.accountName,
            amountVES: portionVES,
            amountUSD: rateUsed > 0 ? round2(portionVES / rateUsed) : 0,
            bcvRateUsed: rateUsed,
            entryNumber: entry.entryNumber,
          });
        });
      }
    } else {
      const mainLine = nonCashLines[0];
      const subKey = classifyCounterpart(
        mainLine.accountCode,
        mainLine.accountName,
        entry.description,
        isInflow,
        entry.paymentType
      );
      const entryUsd = entry.amountUSD ?? 0;
      const amountUSD =
        entry.currencyOrigin === 'USD' && entryUsd > 0 && Math.abs(Math.abs(cashNet) - entry.amountVES) < 0.5
          ? isInflow
            ? Math.abs(entryUsd)
            : -Math.abs(entryUsd)
          : rateUsed > 0
          ? round2(cashNet / rateUsed)
          : 0;

      lineItems.push({
        id: `cf-je-${entry.id}`,
        activity: SUBGROUP_ACTIVITY[subKey],
        subGroupKey: subKey,
        subGroupLabel: SUBGROUP_LABELS[subKey],
        date: entryDate,
        referenceDoc: entry.referenceDoc || `Asiento #${entry.entryNumber}`,
        description: entry.description,
        source: 'diario',
        cashAccountCode: primaryCashLine.accountCode,
        cashAccountLabel,
        counterpartCode: mainLine.accountCode,
        counterpartName: mainLine.accountName,
        amountVES: cashNet,
        amountUSD,
        bcvRateUsed: rateUsed,
        entryNumber: entry.entryNumber,
      });
    }
  });

  // 2. Include unposted CashMovements (movements in Caja NOT yet linked to a JournalEntry)
  const unpostedMovs = compMovs.filter((m) => !m.journalEntryId && (m.date || '') <= endDate);
  let unpostedCashMovementsCount = 0;

  unpostedMovs.forEach((mov) => {
    const movDate = (mov.date || '').slice(0, 10);
    if (!movDate) return;
    const box = compBoxes.find((b) => b.id === mov.cashBoxId);
    const accCode = box?.accountCode || '1.1.01.01';
    const accName = box?.accountName || box?.name || 'Caja';
    const snap = ensureSnapshot(accCode, accName, box?.currency === 'USD');

    const rateUsed = getEffectiveRateForDate(movDate, mov.bcvRateUsed, bcvRate);
    const absVES = round2(
      mov.amountVES || (mov.currency === 'USD' ? mov.amount * rateUsed : mov.amount)
    );
    const isOutflow =
      mov.type === 'egreso' || (mov.type === 'ajuste_arqueo' && (mov.amountVES < 0 || mov.amount < 0));
    const signedVES = isOutflow ? -Math.abs(absVES) : Math.abs(absVES);
    const absUSD =
      mov.amountUSD !== undefined
        ? Math.abs(mov.amountUSD)
        : rateUsed > 0
        ? round2(Math.abs(absVES) / rateUsed)
        : 0;
    const signedUSD = isOutflow ? -absUSD : absUSD;

    if (movDate < startDate) {
      snap.initialVES = round2(snap.initialVES + signedVES);
      if (snap.isNativeUSD && mov.currency === 'USD') {
        snap.nativeUSDAmount = round2((snap.nativeUSDAmount || 0) + (isOutflow ? -mov.amount : mov.amount));
      }
      return;
    }

    unpostedCashMovementsCount += 1;
    if (isOutflow) {
      snap.outflowsVES = round2(snap.outflowsVES + Math.abs(absVES));
    } else {
      snap.inflowsVES = round2(snap.inflowsVES + Math.abs(absVES));
    }
    if (snap.isNativeUSD && mov.currency === 'USD') {
      snap.nativeUSDAmount = round2((snap.nativeUSDAmount || 0) + (isOutflow ? -mov.amount : mov.amount));
    }

    // If reposicion without journal entry from internal cash/bank, still check counterpart
    if (mov.type === 'reposicion' && isCashOrBankAccount(mov.counterpartAccountCode || '')) {
      internalTransfersCount += 1;
      internalTransfersVolumeVES = round2(internalTransfersVolumeVES + Math.abs(absVES));
      return;
    }

    const counterCode = mov.counterpartAccountCode || (isOutflow ? '6.1.01.05' : '4.1.01.01');
    const counterName = mov.counterpartAccountName || (isOutflow ? 'Gastos de Caja' : 'Ingresos en Caja');
    const subKey = classifyCounterpart(counterCode, counterName, mov.concept, !isOutflow);

    lineItems.push({
      id: `cf-cm-${mov.id}`,
      activity: SUBGROUP_ACTIVITY[subKey],
      subGroupKey: subKey,
      subGroupLabel: SUBGROUP_LABELS[subKey],
      date: movDate,
      referenceDoc: mov.supportReference || (mov.supportType || 'otro').toUpperCase(),
      description: `${mov.concept} (Pendiente por asentar en Diario)`,
      source: 'caja_pendiente',
      cashAccountCode: accCode,
      cashAccountLabel: `${accCode} - ${accName}`,
      counterpartCode: counterCode,
      counterpartName: counterName,
      amountVES: signedVES,
      amountUSD: signedUSD,
      bcvRateUsed: rateUsed,
    });
  });

  // Finalize snapshots
  const accountSnapshots: CashAccountSnapshot[] = Array.from(accountMap.values())
    .map((s) => {
      const endingVES = round2(s.initialVES + s.inflowsVES - s.outflowsVES);
      const endingUSD =
        s.isNativeUSD && s.nativeUSDAmount !== undefined && Math.abs(s.nativeUSDAmount) > 0.001
          ? round2(s.nativeUSDAmount)
          : bcvRate > 0
          ? round2(endingVES / bcvRate)
          : 0;
      return {
        ...s,
        endingVES,
        endingUSD,
      };
    })
    .filter(
      (s) =>
        Math.abs(s.initialVES) > 0.005 ||
        Math.abs(s.inflowsVES) > 0.005 ||
        Math.abs(s.outflowsVES) > 0.005 ||
        Math.abs(s.endingVES) > 0.005 ||
        CASH_BOX_CODES.has(s.code)
    )
    .sort((a, b) => a.code.localeCompare(b.code));

  // Build activity sections
  const buildSection = (
    activity: CashFlowActivityType,
    title: string,
    normativeRef: string,
    orderedKeys: CashFlowSubGroupKey[]
  ): CashFlowActivitySection => {
    const actItems = lineItems.filter((i) => i.activity === activity);
    const categories: CashFlowCategorySummary[] = orderedKeys
      .map((key) => {
        const items = actItems
          .filter((i) => i.subGroupKey === key)
          .sort((a, b) => a.date.localeCompare(b.date));
        const inflowsVES = round2(
          items.filter((i) => i.amountVES > 0).reduce((s, i) => s + i.amountVES, 0)
        );
        const outflowsVES = round2(
          items.filter((i) => i.amountVES < 0).reduce((s, i) => s + Math.abs(i.amountVES), 0)
        );
        const netVES = round2(items.reduce((s, i) => s + i.amountVES, 0));
        const netUSD = round2(items.reduce((s, i) => s + i.amountUSD, 0));
        return {
          subGroupKey: key,
          subGroupLabel: SUBGROUP_LABELS[key],
          inflowsVES,
          outflowsVES,
          netVES,
          netUSD,
          items,
        };
      })
      .filter((c) => c.items.length > 0);

    const inflowsVES = round2(categories.reduce((s, c) => s + c.inflowsVES, 0));
    const outflowsVES = round2(categories.reduce((s, c) => s + c.outflowsVES, 0));
    const netVES = round2(categories.reduce((s, c) => s + c.netVES, 0));
    const netUSD = round2(categories.reduce((s, c) => s + c.netUSD, 0));

    return {
      activity,
      title,
      normativeRef,
      categories,
      inflowsVES,
      outflowsVES,
      netVES,
      netUSD,
    };
  };

  const operating = buildSection(
    'operacion',
    'A. Actividades de Operación',
    'VEN-NIF PYME Sección 7 (párr. 7.4 y 7.7) — Método Directo',
    [
      'operacion_cobros',
      'operacion_proveedores_gastos',
      'operacion_nomina',
      'operacion_fiscal',
      'operacion_otros',
    ]
  );

  const investing = buildSection(
    'inversion',
    'B. Actividades de Inversión',
    'VEN-NIF PYME Sección 7 (párr. 7.5)',
    ['inversion_activos']
  );

  const financing = buildSection(
    'financiacion',
    'C. Actividades de Financiación',
    'VEN-NIF PYME Sección 7 (párr. 7.6)',
    ['financiacion_capital_deuda']
  );

  const beginningCashVES = round2(accountSnapshots.reduce((s, a) => s + a.initialVES, 0));
  const netCashVariationVES = round2(operating.netVES + investing.netVES + financing.netVES);
  const endingCashVES = round2(beginningCashVES + netCashVariationVES);

  const beginningCashUSD = bcvRate > 0 ? round2(beginningCashVES / bcvRate) : 0;
  const netCashVariationUSD = round2(operating.netUSD + investing.netUSD + financing.netUSD);
  const endingCashUSD = bcvRate > 0 ? round2(endingCashVES / bcvRate) : 0;

  // Unreconciled bank items in period
  const unreconciledInPeriod = compBanks.filter(
    (b) => !b.isReconciled && b.date >= startDate && b.date <= endDate
  );
  const unreconciledBankVolumeVES = round2(
    unreconciledInPeriod.reduce((s, b) => s + (Number(b.amount) || 0), 0)
  );

  // Generate liquidity alerts (connected to Smart Audit as well)
  const liquidityAlerts: CashFlowLiquidityAlert[] = [];
  if (bcvRate <= 0) {
    liquidityAlerts.push({
      id: 'cf-alert-no-bcv',
      severity: 'ADVERTENCIA',
      title: 'Tasa BCV activa en cero o no configurada',
      detail: 'No se pudo aplicar conversión a USD por ausencia de tasa BCV activa. Configure o sincronice la tasa oficial BCV.',
    });
  }
  const negativeAccounts = accountSnapshots.filter((a) => a.endingVES < -0.01);

  if (endingCashVES < -0.01) {
    liquidityAlerts.push({
      id: 'cf-alert-ending-negative',
      severity: 'CRITICO',
      title: 'Saldo Final de Efectivo Negativo (Déficit de Liquidez)',
      detail: `El saldo consolidado de Caja y Bancos al cierre (${endDate}) es negativo: Bs. ${endingCashVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}. Revise cobros no registrados o sobregiros bancarios.`,
    });
  }

  if (negativeAccounts.length > 0) {
    liquidityAlerts.push({
      id: 'cf-alert-account-negative',
      severity: 'CRITICO',
      title: `${negativeAccounts.length} cuenta(s) de Efectivo/Bancos en saldo rojo`,
      detail: negativeAccounts
        .map(
          (a) =>
            `${a.code} (${a.name}): Bs. ${a.endingVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
        )
        .join(' | '),
    });
  }

  if (operating.netVES < -0.01) {
    liquidityAlerts.push({
      id: 'cf-alert-operating-negative',
      severity: 'ADVERTENCIA',
      title: 'Flujo Neto de Actividades de Operación Negativo',
      detail: `Las salidas operativas superaron a los cobros en Bs. ${Math.abs(operating.netVES).toLocaleString('es-VE', { minimumFractionDigits: 2 })} durante el período (${periodLabel}).`,
    });
  }

  const minThreshold = company.notificationSettings?.minCashBalanceVES || 0;
  if (minThreshold > 0 && endingCashVES < minThreshold) {
    liquidityAlerts.push({
      id: 'cf-alert-min-threshold',
      severity: 'ADVERTENCIA',
      title: 'Liquidez por debajo del umbral mínimo configurado',
      detail: `Disponibilidad final (Bs. ${endingCashVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}) inferior al mínimo definido (Bs. ${minThreshold.toLocaleString('es-VE', { minimumFractionDigits: 2 })}).`,
    });
  }

  if (unpostedCashMovementsCount > 0) {
    liquidityAlerts.push({
      id: 'cf-alert-unposted-cash',
      severity: 'ADVERTENCIA',
      title: `${unpostedCashMovementsCount} movimiento(s) de Caja sin asiento en Diario`,
      detail: `Incluidos en el flujo para reflejar liquidez real, pero requieren contabilización formal en el Libro Diario.`,
    });
  }

  return {
    companyId: company.id,
    companyName: company.name,
    companyRif: company.rif,
    startDate,
    endDate,
    periodLabel,
    preset,
    bcvRateReference: bcvRate,
    operating,
    investing,
    financing,
    netCashVariationVES,
    netCashVariationUSD,
    beginningCashVES,
    beginningCashUSD,
    endingCashVES,
    endingCashUSD,
    internalTransfersCount,
    internalTransfersVolumeVES,
    unpostedCashMovementsCount,
    unreconciledBankCount: unreconciledInPeriod.length,
    unreconciledBankVolumeVES,
    accountSnapshots,
    liquidityAlerts,
    allItems: lineItems.sort((a, b) => a.date.localeCompare(b.date)),
  };
}
