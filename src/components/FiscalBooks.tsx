/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  FileCheck2,
  Printer,
  Download,
  Scale,
  TrendingUp,
  PieChart,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import {
  BankStatementItem,
  CashBox,
  CashCountRecord,
  CashMovement,
  Company,
  JournalEntry,
  InventoryItem,
} from '../types/accounting';
import { standardChartOfAccounts } from '../data/chartOfAccounts';
import { StorageService } from '../services/storageService';
import {
  exportTrialBalanceToExcel,
  exportFinancialStatementsToExcel,
} from '../utils/excelExport';
import { CashFlowStatement } from './CashFlowStatement';
import { getMonthEndDateStr, round2Safe, safeFiscalPeriod, safeNumber } from '../utils/safeMath';
import { BrandLogo } from './BrandLogo';

export type FinancialStatementReportTab =
  | 'comprobacion'
  | 'balance_general'
  | 'resultados'
  | 'flujo_efectivo';

interface Props {
  activeCompany: Company;
  journalEntries: JournalEntry[];
  inventoryItems: InventoryItem[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  cashCounts?: CashCountRecord[];
  bankStatements?: BankStatementItem[];
  bcvRate: number;
  initialReport?: FinancialStatementReportTab;
  isGoogleConnected?: boolean;
  onOpenGoogleSheets?: () => void;
  onNavigateToModule?: (
    mod: 'caja' | 'conciliacion' | 'diario_mayor' | 'auditoria'
  ) => void;
  onToast?: (msg: string) => void;
}

export const FinancialStatements: React.FC<Props> = ({
  activeCompany,
  journalEntries,
  inventoryItems,
  cashBoxes = [],
  cashMovements = [],
  cashCounts = [],
  bankStatements = [],
  bcvRate,
  initialReport,
  isGoogleConnected = false,
  onOpenGoogleSheets,
  onNavigateToModule,
  onToast,
}) => {
  const [activeReport, setActiveReport] = useState<FinancialStatementReportTab>(
    initialReport || 'comprobacion'
  );

  useEffect(() => {
    if (initialReport) {
      setActiveReport(initialReport);
    }
  }, [initialReport]);

  const companyEntries = journalEntries.filter((e) => e.companyId === activeCompany.id);

  // 1. Compute trial balance (Balance de Comprobación)
  const accountTotalsMap = new Map<string, { code: string; name: string; debitSum: number; creditSum: number }>();

  // Initialize with all accounts from company chart of accounts
  const companyAccounts = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);
  companyAccounts.forEach((acc) => {
    accountTotalsMap.set(acc.code, {
      code: acc.code,
      name: acc.name,
      debitSum: 0,
      creditSum: 0,
    });
  });

  // Accumulate debits and credits from journal
  companyEntries.forEach((entry) => {
    (entry.lines || []).forEach((line) => {
      const code = line.accountCode || '0.0.00.00';
      const debit = safeNumber(line.debit);
      const credit = safeNumber(line.credit);
      const existing = accountTotalsMap.get(code);
      if (existing) {
        existing.debitSum += debit;
        existing.creditSum += credit;
      } else {
        accountTotalsMap.set(code, {
          code,
          name: line.accountName || code,
          debitSum: debit,
          creditSum: credit,
        });
      }
    });
  });

  // Calculate inventory total value from kardex (filtered strictly by active company)
  const companyInventoryItems = (inventoryItems || []).filter(
    (i) => i && i.companyId === activeCompany.id
  );
  const totalInventoryValue = round2Safe(
    companyInventoryItems.reduce(
      (s, item) => s + safeNumber(item.currentStock) * safeNumber(item.weightedAverageCostVES),
      0
    )
  );

  // Compare Kardex valuation vs Ledger inventory account (1.1.03.01) without breaking double-entry
  const invAccount = accountTotalsMap.get('1.1.03.01');
  const ledgerInventoryValue = invAccount
    ? round2Safe(invAccount.debitSum - invAccount.creditSum)
    : 0;
  const inventoryLedgerGap = round2Safe(totalInventoryValue - ledgerInventoryValue);
  const hasInventorySyncGap = Math.abs(inventoryLedgerGap) > 0.05;

  // Active accounts with movement
  const activeAccountsList = Array.from(accountTotalsMap.values())
    .filter((a) => a.debitSum > 0 || a.creditSum > 0)
    .map((a) => {
      const debitSum = round2Safe(a.debitSum);
      const creditSum = round2Safe(a.creditSum);
      const net = round2Safe(debitSum - creditSum);
      return {
        ...a,
        debitSum,
        creditSum,
        deudor: net > 0 ? net : 0,
        acreedor: net < 0 ? Math.abs(net) : 0,
      };
    })
    .sort((a, b) => a.code.localeCompare(b.code));

  // Trial Balance totals
  const totalDebits = round2Safe(activeAccountsList.reduce((s, a) => s + a.debitSum, 0));
  const totalCredits = round2Safe(activeAccountsList.reduce((s, a) => s + a.creditSum, 0));
  const totalDeudor = round2Safe(activeAccountsList.reduce((s, a) => s + a.deudor, 0));
  const totalAcreedor = round2Safe(activeAccountsList.reduce((s, a) => s + a.acreedor, 0));
  const isTrialBalanced =
    Math.abs(totalDeudor - totalAcreedor) < 0.05 && Math.abs(totalDebits - totalCredits) < 0.05;

  // 2. Compute Estado de Resultados (Ganancias y Pérdidas)
  // Ingresos: codes starting with 4
  const sales4 = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('4.1'))
      .reduce((s, a) => s + (a.creditSum - a.debitSum), 0)
  );
  const otherIncome42 = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('4.2'))
      .reduce((s, a) => s + (a.creditSum - a.debitSum), 0)
  );
  const totalIncome = round2Safe(sales4 + otherIncome42);

  // Costo de Ventas: codes starting with 5
  const costOfSales5 = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('5'))
      .reduce((s, a) => s + (a.debitSum - a.creditSum), 0)
  );
  const grossProfit = round2Safe(totalIncome - costOfSales5);

  // Gastos Operativos: codes starting with 6
  const operationalExpenses6 = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('6'))
      .reduce((s, a) => s + (a.debitSum - a.creditSum), 0)
  );
  const netIncome = round2Safe(grossProfit - operationalExpenses6);

  // 3. Compute Balance General (Estado de Situación Financiera)
  // Activos (1)
  const currentAssets = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('1.1'))
      .reduce((s, a) => s + (a.debitSum - a.creditSum), 0)
  );
  const nonCurrentAssets = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('1.2'))
      .reduce((s, a) => s + (a.debitSum - a.creditSum), 0)
  );
  const totalAssets = round2Safe(currentAssets + nonCurrentAssets);

  // Pasivos (2)
  const currentLiabilities = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('2.1'))
      .reduce((s, a) => s + (a.creditSum - a.debitSum), 0)
  );
  const nonCurrentLiabilities = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('2.2'))
      .reduce((s, a) => s + (a.creditSum - a.debitSum), 0)
  );
  const totalLiabilities = round2Safe(currentLiabilities + nonCurrentLiabilities);

  // Patrimonio (3) + Net income of current exercise
  const equityAccounts = activeAccountsList.filter(
    (a) => a.code.startsWith('3') && (a.acreedor > 0 || a.deudor > 0)
  );
  const baseEquity = round2Safe(
    activeAccountsList
      .filter((a) => a.code.startsWith('3'))
      .reduce((s, a) => s + (a.creditSum - a.debitSum), 0)
  );
  const totalEquity = round2Safe(baseEquity + netIncome);
  const totalLiabilitiesAndEquity = round2Safe(totalLiabilities + totalEquity);
  const balanceSheetGap = Math.abs(round2Safe(totalAssets - totalLiabilitiesAndEquity));
  const isBalanceSheetSquare = balanceSheetGap < 0.05;

  const periodParsed = safeFiscalPeriod(activeCompany.fiscalPeriod);
  const periodEndIso = getMonthEndDateStr(periodParsed.year, periodParsed.month);
  const periodStartDisplay = `01/${String(periodParsed.month).padStart(2, '0')}/${periodParsed.year}`;
  const periodEndDisplay = `${periodEndIso.slice(8, 10)}/${periodEndIso.slice(5, 7)}/${periodEndIso.slice(0, 4)}`;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-4 sm:p-5 shadow-xl print-card">
        {activeReport !== 'flujo_efectivo' && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4 mb-4">
            <div className="flex items-start gap-3">
              <BrandLogo
                logoUrl={activeCompany.logoUrl}
                size="lg"
                alt={activeCompany.name || 'Contabilidad Fácil'}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <div className="text-xs uppercase tracking-widest text-[#d4af37] font-bold">
                  Normas de Información Financiera VEN-NIF PYME • SENIAT
                </div>
                <h2 className="text-xl font-bold text-white font-serif-cpa">
                  {activeReport === 'comprobacion' && 'Balance de Comprobación de Sumas y Saldos'}
                  {activeReport === 'balance_general' && 'Balance General (Estado de Situación Financiera)'}
                  {activeReport === 'resultados' && 'Estado de Ganancias y Pérdidas (Estado de Resultados)'}
                </h2>
                <div className="text-xs text-gray-300 font-mono-numbers">
                  <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                  {activeCompany.rif} • <strong>Al:</strong>{' '}
                  {(() => {
                    const p = safeFiscalPeriod(activeCompany.fiscalPeriod);
                    return getMonthEndDateStr(p.year, p.month);
                  })()}{' '}
                  • <strong>Moneda:</strong> Bolívares (Bs.)
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                onClick={() => {
                  try {
                    if (activeReport === 'comprobacion') {
                      exportTrialBalanceToExcel(activeCompany, companyEntries, companyInventoryItems);
                    } else {
                      exportFinancialStatementsToExcel(activeCompany, companyEntries, companyInventoryItems, bcvRate);
                    }
                    onToast?.('Archivo Excel exportado correctamente.');
                  } catch {
                    onToast?.('No se pudo exportar el archivo Excel. Verifique los datos del período.');
                  }
                }}
                className="py-2 px-3 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
                title="Descargar este reporte en formato Excel (.xlsx) editable"
              >
                <Download className="w-4 h-4 text-emerald-400" />
                <span>
                  {activeReport === 'comprobacion'
                    ? 'Descargar Balance Comprobación (.xlsx)'
                    : 'Descargar Estados Financieros (.xlsx)'}
                </span>
              </button>
              <button
                onClick={() => window.print()}
                className="py-2 px-3.5 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Printer className="w-4 h-4 text-amber-400" />
                <span>Imprimir / PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* Report Selector Tabs */}
        <div className="flex flex-wrap items-center gap-2 no-print overflow-x-auto">
          <div className="flex bg-[#191924] p-1 rounded-xl border border-[#2c2b3e] whitespace-nowrap">
            <button
              onClick={() => setActiveReport('comprobacion')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                activeReport === 'comprobacion'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              1. Balance de Comprobación
            </button>
            <button
              onClick={() => setActiveReport('balance_general')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                activeReport === 'balance_general'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              2. Balance General (Situación)
            </button>
            <button
              onClick={() => setActiveReport('resultados')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                activeReport === 'resultados'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              3. Ganancias y Pérdidas
            </button>
            <button
              onClick={() => setActiveReport('flujo_efectivo')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                activeReport === 'flujo_efectivo'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              4. Flujo de Efectivo (Sección 7)
            </button>
          </div>
        </div>
      </div>

      {/* REPORT 1: BALANCE DE COMPROBACIÓN */}
      {activeReport === 'comprobacion' && (
        <div className="space-y-4">
          <div className="bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-2xl print-card">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#161524] text-gray-400 border-b border-[#252438]">
                  <th className="py-2.5 px-3 text-left w-24">Código</th>
                  <th className="py-2.5 px-3 text-left">Cuenta Contable</th>
                  <th className="py-2.5 px-3 text-right w-28">Suma Debe</th>
                  <th className="py-2.5 px-3 text-right w-28">Suma Haber</th>
                  <th className="py-2.5 px-3 text-right w-32 text-emerald-300">Saldo Deudor</th>
                  <th className="py-2.5 px-3 text-right w-32 text-amber-300">Saldo Acreedor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1d2e]">
                {activeAccountsList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      No hay cuentas con saldo o movimientos registrados en el período.
                    </td>
                  </tr>
                ) : (
                  activeAccountsList.map((acc) => (
                    <tr key={acc.code} className="hover:bg-[#161625] transition-colors">
                      <td className="py-2 px-3 font-mono-numbers text-gray-400">{acc.code}</td>
                      <td className="py-2 px-3 text-white font-medium">{acc.name}</td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-gray-400">
                        {acc.debitSum > 0 ? `Bs. ${acc.debitSum.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers text-gray-400">
                        {acc.creditSum > 0 ? `Bs. ${acc.creditSum.toFixed(2)}` : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers font-semibold text-emerald-300">
                        {acc.deudor > 0
                          ? `Bs. ${acc.deudor.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-numbers font-semibold text-amber-300">
                        {acc.acreedor > 0
                          ? `Bs. ${acc.acreedor.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#171626] font-semibold text-xs border-t-2 border-[#3b3855]">
                  <td colSpan={2} className="py-3 px-3 text-right text-gray-300 font-bold uppercase">
                    TOTALES BALANCE DE COMPROBACIÓN:
                  </td>
                  <td className="py-3 px-3 text-right font-mono-numbers text-gray-300">
                    Bs. {totalDebits.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-numbers text-gray-300">
                    Bs. {totalCredits.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-numbers font-bold text-emerald-300">
                    Bs. {totalDeudor.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-numbers font-bold text-amber-300">
                    Bs. {totalAcreedor.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div
            className={`p-4 rounded-xl border flex items-center justify-between text-xs ${
              isTrialBalanced
                ? 'bg-emerald-950/25 border-emerald-600/40 text-emerald-200'
                : 'bg-red-950/25 border-red-600/40 text-red-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {isTrialBalanced ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-400" />
              )}
              <span className="font-semibold text-sm">
                {isTrialBalanced
                  ? 'Balance de Comprobación Cuadrado Rigurosamente'
                  : 'Descuadre en Sumas y Saldos'}
              </span>
            </div>
            <div className="font-mono-numbers text-sm">
              Diferencia: Bs. {Math.abs(totalDeudor - totalAcreedor).toFixed(2)}
            </div>
          </div>
        </div>
      )}

      {/* Kardex vs. Libro Mayor Inventory Sync Alert */}
      {activeReport !== 'flujo_efectivo' && hasInventorySyncGap && (
        <div className="bg-amber-950/25 border border-amber-500/40 rounded-2xl p-4 flex flex-wrap items-start justify-between gap-3 text-xs text-amber-100 no-print">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold text-amber-200">
                Aviso de Conciliación Kardex vs. Mayor Contable (Cuenta 1.1.03.01)
              </div>
              <p className="text-[11px] text-amber-100/85 leading-relaxed">
                El inventario físico valorizado en Kardex suma{' '}
                <strong className="font-mono-numbers">
                  Bs. {totalInventoryValue.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>
                , mientras que el saldo contabilizado en el Libro Mayor (1.1.03.01) es{' '}
                <strong className="font-mono-numbers">
                  Bs. {ledgerInventoryValue.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>
                . Para preservar el cuadre de partida doble, los Estados Financieros muestran el saldo real del Mayor; registre el asiento inicial o de ajuste en Diario si desea incorporar esa diferencia.
              </p>
            </div>
          </div>
          {onNavigateToModule && (
            <button
              type="button"
              onClick={() => onNavigateToModule('diario_mayor')}
              className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-semibold whitespace-nowrap cursor-pointer"
            >
              Revisar Libro Diario
            </button>
          )}
        </div>
      )}

      {/* REPORT 2: BALANCE GENERAL */}
      {activeReport === 'balance_general' && (
        <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print-card">
          {/* ACTIVO */}
          <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-5 shadow-xl space-y-4">
            <div className="border-b border-[#2d2b40] pb-2 flex justify-between items-center">
              <h3 className="font-serif-cpa text-base font-bold text-[#f5de8f]">ACTIVO</h3>
              <span className="text-xs text-gray-400 font-mono-numbers">
                {bcvRate > 0 ? `Equiv. USD: $${(totalAssets / bcvRate).toFixed(2)}` : 'Equiv. USD: Sin tasa'}
              </span>
            </div>

            {/* Activo Corriente */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                Activo Corriente
              </span>
              <div className="space-y-1.5 text-xs">
                {activeAccountsList
                  .filter((a) => a.code.startsWith('1.1') && (a.deudor > 0 || a.acreedor > 0))
                  .map((a) => {
                    const signedVal = round2Safe(a.debitSum - a.creditSum);
                    return (
                      <div key={a.code} className="flex justify-between py-1 border-b border-[#1b1a29]">
                        <span className="text-gray-300">{a.name}</span>
                        <span className={`font-mono-numbers font-medium ${signedVal >= 0 ? 'text-white' : 'text-red-300'}`}>
                          Bs. {signedVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })}
              </div>
              <div className="flex justify-between pt-1 font-semibold text-xs text-amber-200">
                <span>Subtotal Activo Corriente:</span>
                <span className="font-mono-numbers">
                  Bs. {currentAssets.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Activo No Corriente */}
            <div className="space-y-2 pt-3 border-t border-[#252438]">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                Activo No Corriente (Propiedad, Planta y Equipos)
              </span>
              <div className="space-y-1.5 text-xs">
                {activeAccountsList
                  .filter((a) => a.code.startsWith('1.2') && (a.deudor > 0 || a.acreedor > 0))
                  .map((a) => {
                    const signedVal = round2Safe(a.debitSum - a.creditSum);
                    return (
                      <div key={a.code} className="flex justify-between py-1 border-b border-[#1b1a29]">
                        <span className="text-gray-300">{a.name}</span>
                        <span className={`font-mono-numbers font-medium ${signedVal >= 0 ? 'text-white' : 'text-amber-300'}`}>
                          Bs. {signedVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })}
                {activeAccountsList.filter((a) => a.code.startsWith('1.2') && (a.deudor > 0 || a.acreedor > 0)).length === 0 && (
                  <div className="text-gray-500 italic text-[11px]">Sin activos fijos depreciables registrados</div>
                )}
              </div>
              {nonCurrentAssets !== 0 && (
                <div className="flex justify-between pt-1 font-semibold text-xs text-amber-200">
                  <span>Subtotal Activo No Corriente:</span>
                  <span className="font-mono-numbers">
                    Bs. {nonCurrentAssets.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </div>

            <div className="bg-[#171626] border-2 border-[#d4af37]/40 p-3 rounded-xl flex justify-between items-center text-xs font-bold mt-4">
              <span className="text-white uppercase tracking-wider">TOTAL ACTIVO:</span>
              <span className="font-mono-numbers text-base text-[#f5de8f]">
                Bs. {totalAssets.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* PASIVO Y PATRIMONIO */}
          <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-5 shadow-xl space-y-4">
            <div className="border-b border-[#2d2b40] pb-2 flex justify-between items-center">
              <h3 className="font-serif-cpa text-base font-bold text-[#f5de8f]">PASIVO Y PATRIMONIO</h3>
              <span className="text-xs text-gray-400 font-mono-numbers">
                {bcvRate > 0 ? `Equiv. USD: $${(totalLiabilitiesAndEquity / bcvRate).toFixed(2)}` : 'Equiv. USD: Sin tasa'}
              </span>
            </div>

            {/* Pasivo Corriente */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                Pasivo Corriente (Obligaciones SENIAT, Comerciales)
              </span>
              <div className="space-y-1.5 text-xs">
                {activeAccountsList
                  .filter((a) => a.code.startsWith('2.1') && (a.acreedor > 0 || a.deudor > 0))
                  .map((a) => {
                    const signedVal = round2Safe(a.creditSum - a.debitSum);
                    return (
                      <div key={a.code} className="flex justify-between py-1 border-b border-[#1b1a29]">
                        <span className="text-gray-300">{a.name}</span>
                        <span className={`font-mono-numbers font-medium ${signedVal >= 0 ? 'text-white' : 'text-red-300'}`}>
                          Bs. {signedVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })}
              </div>
              {activeAccountsList.some((a) => a.code.startsWith('2.2') && (a.acreedor > 0 || a.deudor > 0)) && (
                <div className="pt-2 space-y-1.5 text-xs">
                  <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                    Pasivo No Corriente (Largo Plazo)
                  </span>
                  {activeAccountsList
                    .filter((a) => a.code.startsWith('2.2') && (a.acreedor > 0 || a.deudor > 0))
                    .map((a) => {
                      const signedVal = round2Safe(a.creditSum - a.debitSum);
                      return (
                        <div key={a.code} className="flex justify-between py-1 border-b border-[#1b1a29]">
                          <span className="text-gray-300">{a.name}</span>
                          <span className="font-mono-numbers text-white font-medium">
                            Bs. {signedVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      );
                    })}
                </div>
              )}
              <div className="flex justify-between pt-1 font-semibold text-xs text-amber-200">
                <span>Subtotal Total Pasivo:</span>
                <span className="font-mono-numbers">
                  Bs. {totalLiabilities.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Patrimonio */}
            <div className="space-y-2 pt-3 border-t border-[#252438]">
              <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider block">
                Patrimonio Neto
              </span>
              <div className="space-y-1.5 text-xs">
                {equityAccounts.length > 0 ? (
                  equityAccounts.map((a) => {
                    const signedVal = round2Safe(a.creditSum - a.debitSum);
                    return (
                      <div key={a.code} className="flex justify-between py-1 border-b border-[#1b1a29]">
                        <span className="text-gray-300">{a.name}</span>
                        <span className="font-mono-numbers text-white font-medium">
                          Bs. {signedVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })
                ) : (
                  <div className="flex justify-between py-1 border-b border-[#1b1a29]">
                    <span className="text-gray-300">Capital Social Suscrito y Pagado</span>
                    <span className="font-mono-numbers text-white font-medium">
                      Bs. {baseEquity.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-[#1b1a29]">
                  <span className="text-amber-200 font-medium">Utilidad / (Pérdida) Neta del Ejercicio en Curso</span>
                  <span
                    className={`font-mono-numbers font-semibold ${
                      netIncome >= 0 ? 'text-emerald-300' : 'text-red-400'
                    }`}
                  >
                    Bs. {netIncome.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-[#171626] border-2 border-[#d4af37]/40 p-3 rounded-xl flex justify-between items-center text-xs font-bold mt-4">
              <span className="text-white uppercase tracking-wider">TOTAL PASIVO + PATRIMONIO:</span>
              <span className="font-mono-numbers text-base text-[#f5de8f]">
                Bs. {totalLiabilitiesAndEquity.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Equation Verification Banner */}
        <div
          className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
            isBalanceSheetSquare
              ? 'bg-emerald-950/25 border-emerald-600/40 text-emerald-200'
              : 'bg-red-950/25 border-red-600/40 text-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {isBalanceSheetSquare ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            )}
            <span className="font-semibold text-sm">
              {isBalanceSheetSquare
                ? 'Ecuación Patrimonial Cuadrada (Activo = Pasivo + Patrimonio)'
                : 'Descuadre en Ecuación Patrimonial'}
            </span>
          </div>
          <div className="font-mono-numbers text-sm">
            Diferencia: Bs. {balanceSheetGap.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
        </div>
        </div>
      )}

      {/* REPORT 3: ESTADO DE GANANCIAS Y PÉRDIDAS */}
      {activeReport === 'resultados' && (
        <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-6 shadow-2xl max-w-3xl mx-auto space-y-6 print-card">
          <div className="text-center border-b border-[#252438] pb-4">
            <h3 className="font-serif-cpa text-lg font-bold text-white">
              Estado de Resultados Operacionales
            </h3>
            <p className="text-xs text-gray-400 font-mono-numbers">
              Desde el {periodStartDisplay} hasta el {periodEndDisplay} (Expresado en Bolívares)
            </p>
          </div>

          <div className="space-y-4 text-xs">
            {/* Ingresos */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-white border-b border-[#2d2b40] pb-1">
                <span>INGRESOS POR VENTAS NETAS:</span>
                <span className="font-mono-numbers text-emerald-300">
                  Bs. {totalIncome.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="pl-4 space-y-1 text-gray-300">
                <div className="flex justify-between">
                  <span>Ventas de Mercancías Gravadas (16%):</span>
                  <span className="font-mono-numbers">Bs. {sales4.toFixed(2)}</span>
                </div>
                {otherIncome42 > 0 && (
                  <div className="flex justify-between">
                    <span>Otros Ingresos / Ganancia Cambiaria:</span>
                    <span className="font-mono-numbers">Bs. {otherIncome42.toFixed(2)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Costo de Ventas */}
            <div className="space-y-1">
              <div className="flex justify-between font-bold text-gray-200 border-b border-[#2d2b40] pb-1">
                <span>(-) COSTO DE VENTAS:</span>
                <span className="font-mono-numbers text-red-300">
                  Bs. {costOfSales5.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Utilidad Bruta */}
            <div className="flex justify-between font-bold text-sm bg-[#171626] p-2.5 rounded-lg border border-[#312f45] text-[#f5de8f]">
              <span>(=) UTILIDAD BRUTA EN VENTAS:</span>
              <span className="font-mono-numbers">
                Bs. {grossProfit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>

            {/* Gastos Operativos */}
            <div className="space-y-1.5 pt-2">
              <div className="flex justify-between font-bold text-white border-b border-[#2d2b40] pb-1">
                <span>(-) GASTOS DE ADMINISTRACIÓN Y OPERACIÓN:</span>
                <span className="font-mono-numbers text-red-300">
                  Bs. {operationalExpenses6.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="pl-4 space-y-1 text-gray-300">
                {activeAccountsList
                  .filter((a) => a.code.startsWith('6') && a.deudor > 0)
                  .map((a) => (
                    <div key={a.code} className="flex justify-between">
                      <span>{a.name}:</span>
                      <span className="font-mono-numbers">Bs. {a.deudor.toFixed(2)}</span>
                    </div>
                  ))}
              </div>
            </div>

            {/* Utilidad Neta */}
            <div
              className={`flex justify-between font-bold text-base p-4 rounded-xl border-2 ${
                netIncome >= 0
                  ? 'bg-emerald-950/30 border-emerald-500/50 text-emerald-300'
                  : 'bg-red-950/30 border-red-500/50 text-red-300'
              }`}
            >
              <span>(=) UTILIDAD NETA DEL EJERCICIO:</span>
              <span className="font-mono-numbers">
                Bs. {netIncome.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="text-[11px] text-gray-400 text-center italic pt-2">
              {bcvRate > 0
                ? `Equivalente de referencia al cambio oficial BCV (Bs. ${bcvRate.toFixed(2)}): $${(netIncome / bcvRate).toFixed(2)} USD`
                : 'Sin tasa BCV registrada para calcular equivalente en USD.'}
            </div>
          </div>
        </div>
      )}

      {/* REPORT 4: ESTADO DE FLUJO DE EFECTIVO (VEN-NIF PYME SECCIÓN 7) */}
      {activeReport === 'flujo_efectivo' && (
        <CashFlowStatement
          activeCompany={activeCompany}
          journalEntries={journalEntries}
          cashBoxes={cashBoxes}
          cashMovements={cashMovements}
          cashCounts={cashCounts}
          bankStatements={bankStatements}
          bcvRate={bcvRate}
          isGoogleConnected={isGoogleConnected}
          onOpenGoogleSheets={onOpenGoogleSheets}
          onNavigateToModule={onNavigateToModule}
          onToast={onToast}
        />
      )}

      {/* Firma del Contador Colegiado (Solo si fue configurada expresamente por el usuario) */}
      {activeReport !== 'flujo_efectivo' && (() => {
        const u = StorageService.getUser();
        if (!u?.name || u.name.trim().length === 0) return null;
        return (
          <div className="pt-8 pb-4 flex flex-col items-center justify-center text-center space-y-1 text-xs print-card">
            <div className="w-64 border-t border-gray-400 mb-2"></div>
            <div className="font-bold text-white uppercase tracking-wider">{u.name}</div>
            <div className="text-amber-300 font-mono-numbers">
              {u.cpcNumber ? `Contador Público Colegiado - CPC N° ${u.cpcNumber}` : 'Contador Público'}
            </div>
            {u.rif && <div className="text-gray-400 font-mono-numbers">RIF: {u.rif}</div>}
          </div>
        );
      })()}
    </div>
  );
};
