/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  ShieldAlert,
  CheckCircle2,
  Lock,
  ArrowRight,
  Info,
  Calendar,
  AlertTriangle,
} from 'lucide-react';
import { Company, FiscalInvoice } from '../types/accounting';
import { VatTrendChart } from './VatTrendChart';
import { VatRetentionsSummary } from './VatRetentionsSummary';
import { safeFiscalPeriod, safeNumber } from '../utils/safeMath';
import { BrandLogo } from './BrandLogo';

interface Props {
  activeCompany: Company;
  invoices: FiscalInvoice[];
  bcvRate: number;
  onAdvanceFiscalPeriod: (nextPeriod: string) => void;
}

export const VatDeclarationClosure: React.FC<Props> = ({
  activeCompany,
  invoices,
  bcvRate,
  onAdvanceFiscalPeriod,
}) => {
  const [previousExcessCredit, setPreviousExcessCredit] = useState<number>(0);
  const [showConfirmCloseModal, setShowConfirmCloseModal] = useState(false);
  const [closedSuccess, setClosedSuccess] = useState(false);

  // Invoices for this company and period
  const companyInvoices = (invoices || []).filter((i) => i && i.companyId === activeCompany.id);
  const salesInvoices = companyInvoices.filter((i) => i.book === 'VENTAS');
  const purchaseInvoices = companyInvoices.filter((i) => i.book === 'COMPRAS');

  // Sales totals
  const totalSalesGross = salesInvoices.reduce((s, i) => s + safeNumber(i.totalWithVat), 0);
  const totalSalesExempt = salesInvoices.reduce((s, i) => s + safeNumber(i.exemptAmount), 0);
  const baseSales16 = salesInvoices.reduce((s, i) => s + safeNumber(i.baseGeneral), 0);
  const debitVat16 = salesInvoices.reduce((s, i) => s + safeNumber(i.vatGeneral), 0);
  const baseSales8 = salesInvoices.reduce((s, i) => s + safeNumber(i.baseReduced), 0);
  const debitVat8 = salesInvoices.reduce((s, i) => s + safeNumber(i.vatReduced), 0);
  const baseSales31 = salesInvoices.reduce((s, i) => s + safeNumber(i.baseAdditional), 0);
  const debitVat31 = salesInvoices.reduce((s, i) => s + safeNumber(i.vatAdditional), 0);
  const totalDebitFiscal = debitVat16 + debitVat8 + debitVat31;

  // Purchases totals
  const totalPurchasesGross = purchaseInvoices.reduce((s, i) => s + safeNumber(i.totalWithVat), 0);
  const totalPurchasesExempt = purchaseInvoices.reduce((s, i) => s + safeNumber(i.exemptAmount), 0);
  const basePurchases16 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.baseGeneral), 0);
  const creditVat16 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.vatGeneral), 0);
  const basePurchases8 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.baseReduced), 0);
  const creditVat8 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.vatReduced), 0);
  const basePurchases31 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.baseAdditional), 0);
  const creditVat31 = purchaseInvoices.reduce((s, i) => s + safeNumber(i.vatAdditional), 0);
  const totalCreditFiscal = creditVat16 + creditVat8 + creditVat31;

  // Retentions received by us (soportadas) on sales from Special Taxpayers
  const totalVatRetainedReceived = salesInvoices.reduce((s, i) => s + safeNumber(i.vatRetained), 0);

  const round2 = (v: number) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;

  // Preliminary Tax Difference
  const netTaxDiff = round2(totalDebitFiscal - totalCreditFiscal);

  // Subtract previous excess credit (always >= 0)
  const safePrevExcess = round2(Math.max(0, safeNumber(previousExcessCredit)));
  const taxAfterPreviousCredit = round2(netTaxDiff - safePrevExcess);

  // Subtract retentions
  let totalToPay = 0;
  let excessToNextMonth = 0;

  if (taxAfterPreviousCredit > 0) {
    if (taxAfterPreviousCredit >= totalVatRetainedReceived) {
      totalToPay = round2(taxAfterPreviousCredit - totalVatRetainedReceived);
      excessToNextMonth = 0;
    } else {
      totalToPay = 0;
      excessToNextMonth = round2(totalVatRetainedReceived - taxAfterPreviousCredit);
    }
  } else {
    totalToPay = 0;
    excessToNextMonth = round2(Math.abs(taxAfterPreviousCredit) + totalVatRetainedReceived);
  }

  const handleConfirmClose = () => {
    const { year, month } = safeFiscalPeriod(activeCompany.fiscalPeriod);

    let nextYear = year;
    let nextMonth = month + 1;
    if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    const nextPeriodStr = `${nextYear}-${String(nextMonth).padStart(2, '0')}`;

    onAdvanceFiscalPeriod(nextPeriodStr);
    setShowConfirmCloseModal(false);
    setClosedSuccess(true);
    setTimeout(() => setClosedSuccess(false), 4000);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Disclaimer Banner */}
      <div className="bg-[#1b1710] border-2 border-[#d4af37]/60 rounded-2xl p-5 shadow-xl flex items-start gap-4">
        <div className="p-2.5 rounded-xl bg-[#d4af37]/20 text-[#f5de8f] shrink-0">
          <ShieldAlert className="w-6 h-6 text-[#d4af37]" />
        </div>
        <div className="space-y-1 text-xs text-gray-200">
          <h3 className="font-serif-cpa text-base font-bold text-[#f5de8f]">
            Borrador de Apoyo Contable • Forma 30 SENIAT
          </h3>
          <p className="leading-relaxed">
            Este informe es un <strong>borrador técnico de liquidación</strong> elaborado conforme al
            Reglamento de la Ley del IVA. <strong>No constituye una declaración formal presentada ante el SENIAT</strong>.
            Cualquier exención, alícuota o beneficio fiscal puede depender de la situación particular del contribuyente.
            Se recomienda encarecidamente la validación y firma de su <strong>Contador Público Colegiado (CPC)</strong>{' '}
            antes de transmitir la declaración a través del portal SENIAT en Línea.
          </p>
        </div>
      </div>

      {/* Visual Evolution of Débito & Crédito Fiscal (Recharts) */}
      <VatTrendChart
        activeCompany={activeCompany}
        invoices={invoices}
        bcvRate={bcvRate}
        currentPeriod={activeCompany.fiscalPeriod}
      />

      {/* Main Forma 30 Sheet */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-6 shadow-2xl space-y-6 print-card">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={`Logotipo de ${activeCompany.name}`}
              className="mt-0.5"
            />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#d4af37]">
                SERVICIO NACIONAL INTEGRADO DE ADMINISTRACIÓN ADUANERA Y TRIBUTARIA (SENIAT)
              </div>
              <h2 className="text-xl font-bold text-white font-serif-cpa">
                Declaración del Impuesto al Valor Agregado (IVA) - Forma 30
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers mt-1">
                <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                {activeCompany.rif} • <strong>Período Fiscal:</strong> {activeCompany.fiscalPeriod}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            <button
              onClick={() => window.print()}
              className="py-2 px-3.5 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Imprimir Borrador</span>
            </button>
            <button
              onClick={() => setShowConfirmCloseModal(true)}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Cerrar Período {activeCompany.fiscalPeriod}</span>
            </button>
          </div>
        </div>

        {/* Section 1: Débitos Fiscales (Ventas) */}
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs font-bold text-[#f5de8f] uppercase tracking-wider border-b border-[#2d2b40] pb-1.5">
            <span>I. Determinación de los Débitos Fiscales (Ventas del Mes)</span>
            <span className="text-gray-400 font-mono-numbers">{salesInvoices.length} Facturas emitidas</span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-[#1b1a29]">
              <span className="text-gray-300">Ventas Internas No Gravadas y Exentas / Exoneradas:</span>
              <span className="font-mono-numbers text-gray-400">
                Bs. {totalSalesExempt.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#1b1a29]">
              <span className="text-gray-300">Ventas Internas Gravadas por Alícuota General (16%):</span>
              <div className="flex gap-6 font-mono-numbers">
                <span className="text-gray-400">Base: Bs. {baseSales16.toFixed(2)}</span>
                <span className="text-amber-300 font-semibold">IVA: Bs. {debitVat16.toFixed(2)}</span>
              </div>
            </div>
            {baseSales8 > 0 && (
              <div className="flex justify-between py-1 border-b border-[#1b1a29]">
                <span className="text-gray-300">Ventas Internas Gravadas por Alícuota Reducida (8%):</span>
                <div className="flex gap-6 font-mono-numbers">
                  <span className="text-gray-400">Base: Bs. {baseSales8.toFixed(2)}</span>
                  <span className="text-amber-300 font-semibold">IVA: Bs. {debitVat8.toFixed(2)}</span>
                </div>
              </div>
            )}
            {baseSales31 > 0 && (
              <div className="flex justify-between py-1 border-b border-[#1b1a29]">
                <span className="text-gray-300">Ventas Internas Gravadas por Alícuota Adicional (31%):</span>
                <div className="flex gap-6 font-mono-numbers">
                  <span className="text-gray-400">Base: Bs. {baseSales31.toFixed(2)}</span>
                  <span className="text-amber-300 font-semibold">IVA: Bs. {debitVat31.toFixed(2)}</span>
                </div>
              </div>
            )}
            <div className="flex justify-between pt-1 font-bold text-xs bg-[#171626] p-2.5 rounded-lg border border-[#312f45] text-amber-200">
              <span>TOTAL DÉBITOS FISCALES GENERADOS:</span>
              <span className="font-mono-numbers text-sm text-[#f5de8f]">
                Bs. {totalDebitFiscal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Section 2: Créditos Fiscales (Compras) */}
        <div className="space-y-3">
          <div className="flex justify-between items-center text-xs font-bold text-[#f5de8f] uppercase tracking-wider border-b border-[#2d2b40] pb-1.5">
            <span>II. Determinación de los Créditos Fiscales (Compras y Gastos del Mes)</span>
            <span className="text-gray-400 font-mono-numbers">{purchaseInvoices.length} Facturas recibidas</span>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between py-1 border-b border-[#1b1a29]">
              <span className="text-gray-300">Compras Nacionales No Gravadas y Exentas / Exoneradas:</span>
              <span className="font-mono-numbers text-gray-400">
                Bs. {totalPurchasesExempt.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-[#1b1a29]">
              <span className="text-gray-300">Compras Nacionales Gravadas por Alícuota General (16%):</span>
              <div className="flex gap-6 font-mono-numbers">
                <span className="text-gray-400">Base: Bs. {basePurchases16.toFixed(2)}</span>
                <span className="text-emerald-300 font-semibold">IVA: Bs. {creditVat16.toFixed(2)}</span>
              </div>
            </div>
            {basePurchases8 > 0 && (
              <div className="flex justify-between py-1 border-b border-[#1b1a29]">
                <span className="text-gray-300">Compras Nacionales Gravadas por Alícuota Reducida (8%):</span>
                <div className="flex gap-6 font-mono-numbers">
                  <span className="text-gray-400">Base: Bs. {basePurchases8.toFixed(2)}</span>
                  <span className="text-emerald-300 font-semibold">IVA: Bs. {creditVat8.toFixed(2)}</span>
                </div>
              </div>
            )}
            <div className="flex justify-between pt-1 font-bold text-xs bg-[#171626] p-2.5 rounded-lg border border-[#312f45] text-emerald-200">
              <span>TOTAL CRÉDITOS FISCALES DEL PERÍODO:</span>
              <span className="font-mono-numbers text-sm text-emerald-300">
                Bs. {totalCreditFiscal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>
        </div>

        {/* Section 3: Liquidación, Retenciones y Cuota Tributaria */}
        <div className="space-y-3 bg-[#151421] p-4 rounded-xl border border-[#2d2b40]">
          <span className="text-xs font-bold text-white uppercase tracking-wider block border-b border-[#2d2b40] pb-1.5">
            III. Autoliquidación, Retenciones Recibidas y Saldo Final
          </span>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 text-gray-300">
              <span>Total Débitos Fiscales del Período:</span>
              <span className="font-mono-numbers font-semibold text-white">
                Bs. {totalDebitFiscal.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between py-1 text-gray-300">
              <span>(-) Total Créditos Fiscales Deducibles:</span>
              <span className="font-mono-numbers font-semibold text-white">
                Bs. {totalCreditFiscal.toFixed(2)}
              </span>
            </div>
            <div className="flex justify-between py-1 text-gray-300 border-t border-[#252438] pt-1">
              <span>Subtotal Cuota Tributaria / (Excedente Período):</span>
              <span className="font-mono-numbers font-semibold text-amber-200">
                Bs. {netTaxDiff.toFixed(2)}
              </span>
            </div>

            {/* Previous Excess */}
            <div className="flex justify-between items-center py-1 text-gray-300">
              <span>(-) Excedente de Crédito Fiscal de Meses Anteriores:</span>
              <div className="flex items-center gap-1">
                <span className="font-mono-numbers text-xs text-gray-400">Bs.</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={previousExcessCredit}
                  onChange={(e) => setPreviousExcessCredit(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-24 bg-[#0a0a0f] border border-[#37354d] rounded px-2 py-0.5 text-right font-mono-numbers text-emerald-300"
                />
              </div>
            </div>

            {/* Retentions */}
            <div className="flex justify-between py-1 text-gray-300">
              <span>(-) Retenciones de IVA Soportadas en el Mes (Comprobantes de Clientes):</span>
              <span className="font-mono-numbers font-semibold text-emerald-400">
                Bs. {totalVatRetainedReceived.toFixed(2)}
              </span>
            </div>

            {/* Final Outcome */}
            <div
              className={`p-4 rounded-xl border-2 flex flex-wrap items-center justify-between gap-4 mt-3 ${
                totalToPay > 0
                  ? 'bg-amber-950/40 border-amber-500/60 text-amber-200'
                  : 'bg-emerald-950/40 border-emerald-500/60 text-emerald-200'
              }`}
            >
              <div>
                <span className="text-xs uppercase font-bold tracking-wider block">
                  {totalToPay > 0 ? 'TOTAL IMPUESTO A PAGAR AL SENIAT:' : 'EXCEDENTE DE CRÉDITO FISCAL TRASLADABLE:'}
                </span>
                <span className="text-[11px] text-gray-300 block">
                  {totalToPay > 0
                    ? 'Enterar mediante compromiso de pago bancario en bancos autorizados'
                    : 'Saldo a favor que se deducirá en la declaración del siguiente mes'}
                </span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-mono-numbers font-black">
                  Bs. {(totalToPay > 0 ? totalToPay : excessToNextMonth).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
                <span className="text-xs text-gray-400 font-mono-numbers block">
                  {bcvRate > 0
                    ? `Equiv. USD: $${((totalToPay > 0 ? totalToPay : excessToNextMonth) / bcvRate).toFixed(2)}`
                    : 'Equiv. USD: Sin tasa'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Table of Retentions Practicadas & Recibidas + SENIAT TXT Generator */}
      <VatRetentionsSummary
        activeCompany={activeCompany}
        invoices={invoices}
        bcvRate={bcvRate}
        currentPeriod={activeCompany.fiscalPeriod}
      />

      {/* Success alert */}
      {closedSuccess && (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600/50 text-emerald-200 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span className="text-sm font-medium">
            ¡Período cerrado con éxito! Se ha habilitado el nuevo período fiscal para la empresa.
          </span>
        </div>
      )}

      {/* Confirmation Modal to Close Period */}
      {showConfirmCloseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-[#d4af37]/60 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <Lock className="w-6 h-6 text-amber-400" />
              <h3 className="font-serif-cpa text-lg font-bold text-amber-200">
                Confirmar Cierre de Período Fiscal
              </h3>
            </div>
            <p className="text-sm text-gray-300 leading-relaxed">
              ¿Desea cerrar el período <strong className="text-white">{activeCompany.fiscalPeriod}</strong> para{' '}
              <strong className="text-amber-300">{activeCompany.name}</strong>?
            </p>
            <div className="p-3 bg-[#1c1a29] rounded-xl border border-[#33304a] text-xs text-gray-300 space-y-1">
              <p className="text-amber-300 font-semibold">Consecuencias del Cierre:</p>
              <p>• Los libros de compras y ventas de este mes quedarán consolidados.</p>
              <p>
                • Si queda excedente de retenciones o crédito fiscal (Bs.{' '}
                {excessToNextMonth.toFixed(2)}), se trasladará como saldo inicial del mes siguiente.
              </p>
              <p>• La aplicación avanzará el período activo al mes siguiente.</p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setShowConfirmCloseModal(false)}
                className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmClose}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30"
              >
                Sí, Cerrar y Avanzar Mes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
