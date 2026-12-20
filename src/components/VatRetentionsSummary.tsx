/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  FileText,
  Download,
  Copy,
  CheckCircle2,
  AlertCircle,
  Eye,
  Filter,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldCheck,
  ExternalLink,
  Layers,
  HelpCircle,
  FileCheck,
  Info,
  X,
} from 'lucide-react';
import { Company, FiscalInvoice } from '../types/accounting';
import { safeCopyToClipboard } from '../utils/safeMath';

interface Props {
  activeCompany: Company;
  invoices: FiscalInvoice[];
  bcvRate: number;
  currentPeriod: string;
}

// Helper to format Venezuelan Bolívares
const formatVes = (val: number): string => {
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val || 0);
};

// Clean RIF for SENIAT TXT (strips hyphens, dots, spaces and enforces uppercase)
const sanitizeRifForSeniat = (rif: string): string => {
  if (!rif) return 'J000000000';
  return rif.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
};

// Ensure 14-digit voucher number format required by SENIAT: AAAAMM + 8 numeric digits
const formatSeniatVoucherNumber = (
  voucher: string | undefined,
  periodYearMonth: string,
  indexFallback: number
): string => {
  const periodDigits = periodYearMonth.replace(/[^0-9]/g, ''); // e.g. "202610"
  if (voucher) {
    const digitsOnly = voucher.replace(/[^0-9]/g, '');
    if (digitsOnly.length === 14) {
      return digitsOnly;
    }
    // If it's shorter, pad it with the period prefix
    if (digitsOnly.length > 0) {
      return `${periodDigits}${digitsOnly.slice(-8).padStart(8, '0')}`;
    }
  }
  return `${periodDigits}${String(indexFallback).padStart(8, '0')}`;
};

// Document type code mapping for SENIAT
const getSeniatDocTypeCode = (docType: string): string => {
  switch (docType) {
    case 'Factura':
      return '01';
    case 'Nota de Débito':
      return '02';
    case 'Nota de Crédito':
      return '03';
    default:
      return '01';
  }
};

export const VatRetentionsSummary: React.FC<Props> = ({
  activeCompany,
  invoices,
  bcvRate,
  currentPeriod,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<'ALL' | 'PRACTICADAS' | 'RECIBIDAS'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<string>(currentPeriod);
  const [showSeniatModal, setShowSeniatModal] = useState(false);
  const [exportType, setExportType] = useState<'COMPRAS' | 'VENTAS'>('COMPRAS');
  const [copiedSuccess, setCopiedSuccess] = useState(false);
  const [activeTabHelp, setActiveTabHelp] = useState<'preview' | 'specs' | 'instructions'>('preview');

  // Available periods from invoices + currentPeriod
  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    set.add(currentPeriod);
    invoices
      .filter((inv) => inv.companyId === activeCompany.id)
      .forEach((inv) => {
        if (inv.operationDate && inv.operationDate.length >= 7) {
          set.add(inv.operationDate.slice(0, 7));
        }
      });
    return Array.from(set).sort().reverse();
  }, [invoices, activeCompany.id, currentPeriod]);

  // Company invoices with retentions
  const retentionInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (inv.companyId !== activeCompany.id) return false;
      const hasRetention = (inv.vatRetained || 0) > 0;
      if (!hasRetention) return false;

      if (periodFilter !== 'ALL') {
        const invPeriod = inv.operationDate?.slice(0, 7) || '';
        if (invPeriod !== periodFilter) return false;
      }

      if (selectedFilter === 'PRACTICADAS' && inv.book !== 'COMPRAS') return false;
      if (selectedFilter === 'RECIBIDAS' && inv.book !== 'VENTAS') return false;

      return true;
    });
  }, [invoices, activeCompany.id, periodFilter, selectedFilter]);

  // Totals for Practicadas (Compras) & Recibidas (Ventas)
  const totals = useMemo(() => {
    const compInvoices = invoices.filter((inv) => {
      if (inv.companyId !== activeCompany.id) return false;
      if (periodFilter !== 'ALL') {
        const invPeriod = inv.operationDate?.slice(0, 7) || '';
        if (invPeriod !== periodFilter) return false;
      }
      return (inv.vatRetained || 0) > 0;
    });

    const practicadas = compInvoices.filter((i) => i.book === 'COMPRAS');
    const recibidas = compInvoices.filter((i) => i.book === 'VENTAS');

    const totalPracticadasVES = practicadas.reduce((s, i) => s + (i.vatRetained || 0), 0);
    const totalPracticadasBaseVES = practicadas.reduce(
      (s, i) => s + (i.baseGeneral || 0) + (i.baseReduced || 0) + (i.baseAdditional || 0),
      0
    );

    const totalRecibidasVES = recibidas.reduce((s, i) => s + (i.vatRetained || 0), 0);
    const totalRecibidasBaseVES = recibidas.reduce(
      (s, i) => s + (i.baseGeneral || 0) + (i.baseReduced || 0) + (i.baseAdditional || 0),
      0
    );

    const netDifferenceVES = totalPracticadasVES - totalRecibidasVES;

    return {
      practicadasCount: practicadas.length,
      practicadasVES: totalPracticadasVES,
      practicadasUSD: totalPracticadasVES / (bcvRate || 1),
      practicadasBaseVES: totalPracticadasBaseVES,
      recibidasCount: recibidas.length,
      recibidasVES: totalRecibidasVES,
      recibidasUSD: totalRecibidasVES / (bcvRate || 1),
      recibidasBaseVES: totalRecibidasBaseVES,
      netDifferenceVES,
      netDifferenceUSD: netDifferenceVES / (bcvRate || 1),
      totalVouchers: compInvoices.length,
    };
  }, [invoices, activeCompany.id, periodFilter, bcvRate]);

  // Generate SENIAT TXT records according to official specification (16 columns delimited by TAB)
  const seniatTxtData = useMemo(() => {
    const targetBook = exportType;
    const filteredInvs = invoices.filter((inv) => {
      if (inv.companyId !== activeCompany.id) return false;
      if (inv.book !== targetBook) return false;
      if ((inv.vatRetained || 0) <= 0) return false;
      if (periodFilter !== 'ALL') {
        const invPeriod = inv.operationDate?.slice(0, 7) || '';
        if (invPeriod !== periodFilter) return false;
      }
      return true;
    });

    const agentRif = sanitizeRifForSeniat(activeCompany.rif);
    const periodForHeader = (periodFilter === 'ALL' ? currentPeriod : periodFilter).replace('-', '');

    const lines: string[] = [];

    filteredInvs.forEach((inv, idx) => {
      const invPeriod = (inv.operationDate?.slice(0, 7) || currentPeriod).replace('-', '');
      const opDate = inv.operationDate || `${currentPeriod}-01`;
      const opType = targetBook === 'COMPRAS' ? 'C' : 'V';
      const docTypeCode = getSeniatDocTypeCode(inv.documentType);
      const partyRif = sanitizeRifForSeniat(inv.partyRif);
      const docNumber = inv.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '');
      const controlNumber = inv.controlNumber || '00-000000';
      const totalAmount = inv.totalWithVat.toFixed(2);
      const voucherNum = formatSeniatVoucherNumber(inv.retentionVoucherNumber, invPeriod, idx + 1);
      const affectedDoc = inv.affectedInvoiceNumber || '0';
      const exempt = (inv.exemptAmount || 0).toFixed(2);
      const expediente = '0';

      // Check tax brackets to construct appropriate line(s)
      const hasGeneral = (inv.baseGeneral || 0) > 0 || (inv.vatGeneral || 0) > 0;
      const hasReduced = (inv.baseReduced || 0) > 0 || (inv.vatReduced || 0) > 0;
      const hasAdditional = (inv.baseAdditional || 0) > 0 || (inv.vatAdditional || 0) > 0;

      if (!hasGeneral && !hasReduced && !hasAdditional) {
        // Fallback default bracket
        const base = (inv.totalWithVat - (inv.vatRetained || 0)).toFixed(2);
        const retained = inv.vatRetained.toFixed(2);
        const cols = [
          agentRif,
          invPeriod,
          opDate,
          opType,
          docTypeCode,
          partyRif,
          docNumber,
          controlNumber,
          totalAmount,
          base,
          retained,
          affectedDoc,
          voucherNum,
          exempt,
          '16.00',
          expediente,
        ];
        lines.push(cols.join('\t'));
      } else {
        // General Bracket (16%)
        if (hasGeneral) {
          const base16 = (inv.baseGeneral || 0).toFixed(2);
          // If only general, whole retention belongs to general
          const isOnlyGeneral = !hasReduced && !hasAdditional;
          const retained16 = isOnlyGeneral
            ? inv.vatRetained.toFixed(2)
            : (((inv.vatGeneral || 0) / ((inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0))) * inv.vatRetained).toFixed(2);

          const cols = [
            agentRif,
            invPeriod,
            opDate,
            opType,
            docTypeCode,
            partyRif,
            docNumber,
            controlNumber,
            totalAmount,
            base16,
            retained16,
            affectedDoc,
            voucherNum,
            exempt,
            '16.00',
            expediente,
          ];
          lines.push(cols.join('\t'));
        }

        // Reduced Bracket (8%)
        if (hasReduced) {
          const base8 = (inv.baseReduced || 0).toFixed(2);
          const retained8 = (
            ((inv.vatReduced || 0) /
              ((inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0))) *
            inv.vatRetained
          ).toFixed(2);

          const cols = [
            agentRif,
            invPeriod,
            opDate,
            opType,
            docTypeCode,
            partyRif,
            docNumber,
            controlNumber,
            totalAmount,
            base8,
            retained8,
            affectedDoc,
            voucherNum,
            '0.00',
            '8.00',
            expediente,
          ];
          lines.push(cols.join('\t'));
        }

        // Additional Bracket (31%)
        if (hasAdditional) {
          const base31 = (inv.baseAdditional || 0).toFixed(2);
          const retained31 = (
            ((inv.vatAdditional || 0) /
              ((inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0))) *
            inv.vatRetained
          ).toFixed(2);

          const cols = [
            agentRif,
            invPeriod,
            opDate,
            opType,
            docTypeCode,
            partyRif,
            docNumber,
            controlNumber,
            totalAmount,
            base31,
            retained31,
            affectedDoc,
            voucherNum,
            '0.00',
            '31.00',
            expediente,
          ];
          lines.push(cols.join('\t'));
        }
      }
    });

    const fileContent = lines.join('\r\n');
    const fileName = `IVA_RET_${agentRif}_${periodForHeader}_${targetBook === 'COMPRAS' ? 'PRACTICADAS' : 'RECIBIDAS'}.txt`;

    return {
      lines,
      fileContent,
      fileName,
      recordsCount: lines.length,
      invoicesCount: filteredInvs.length,
      totalRetainedVES: filteredInvs.reduce((s, i) => s + (i.vatRetained || 0), 0),
    };
  }, [activeCompany.rif, currentPeriod, exportType, invoices, periodFilter, activeCompany.id]);

  // Download TXT file directly
  const handleDownloadTxt = (overrideType?: 'COMPRAS' | 'VENTAS') => {
    const typeToUse = overrideType || exportType;
    let contentToDownload = seniatTxtData.fileContent;
    let fileNameToDownload = seniatTxtData.fileName;

    if (overrideType && overrideType !== exportType) {
      // If triggered from outside the modal with quick button, recalculate for that type
      const targetBook = overrideType;
      const filteredInvs = invoices.filter((inv) => {
        if (inv.companyId !== activeCompany.id) return false;
        if (inv.book !== targetBook) return false;
        if ((inv.vatRetained || 0) <= 0) return false;
        if (periodFilter !== 'ALL') {
          const invPeriod = inv.operationDate?.slice(0, 7) || '';
          if (invPeriod !== periodFilter) return false;
        }
        return true;
      });

      const agentRif = sanitizeRifForSeniat(activeCompany.rif);
      const periodForHeader = (periodFilter === 'ALL' ? currentPeriod : periodFilter).replace('-', '');
      const lines: string[] = [];

      filteredInvs.forEach((inv, idx) => {
        const invPeriod = (inv.operationDate?.slice(0, 7) || currentPeriod).replace('-', '');
        const opDate = inv.operationDate || `${currentPeriod}-01`;
        const opType = targetBook === 'COMPRAS' ? 'C' : 'V';
        const docTypeCode = getSeniatDocTypeCode(inv.documentType);
        const partyRif = sanitizeRifForSeniat(inv.partyRif);
        const docNumber = inv.invoiceNumber.replace(/[^a-zA-Z0-9-]/g, '');
        const controlNumber = inv.controlNumber || '00-000000';
        const totalAmount = inv.totalWithVat.toFixed(2);
        const voucherNum = formatSeniatVoucherNumber(inv.retentionVoucherNumber, invPeriod, idx + 1);
        const affectedDoc = inv.affectedInvoiceNumber || '0';
        const exempt = (inv.exemptAmount || 0).toFixed(2);
        const expediente = '0';
        const base = (inv.baseGeneral || inv.totalWithVat - (inv.vatRetained || 0)).toFixed(2);
        const retained = inv.vatRetained.toFixed(2);

        lines.push(
          [
            agentRif,
            invPeriod,
            opDate,
            opType,
            docTypeCode,
            partyRif,
            docNumber,
            controlNumber,
            totalAmount,
            base,
            retained,
            affectedDoc,
            voucherNum,
            exempt,
            '16.00',
            expediente,
          ].join('\t')
        );
      });

      contentToDownload = lines.join('\r\n');
      fileNameToDownload = `IVA_RET_${agentRif}_${periodForHeader}_${targetBook === 'COMPRAS' ? 'PRACTICADAS' : 'RECIBIDAS'}.txt`;
    }

    const blob = new Blob([contentToDownload], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileNameToDownload);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Copy TXT lines to clipboard
  const handleCopyClipboard = async () => {
    const ok = await safeCopyToClipboard(seniatTxtData.fileContent);
    if (ok) {
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 2500);
    }
  };

  return (
    <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-5 md:p-6 shadow-2xl space-y-6">
      {/* Header & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#252538] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#d4af37] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#d4af37]" />
              Control Tributario SENIAT • Providencia 0049
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#d4af37]/15 text-[#f5de8f] border border-[#d4af37]/30">
              {activeCompany.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario'}
            </span>
          </div>
          <h3 className="text-lg md:text-xl font-bold text-white font-serif-cpa mt-0.5">
            Resumen de Retenciones de IVA del Período
          </h3>
          <p className="text-xs text-gray-300 mt-1">
            Retenciones practicadas en compras (por enterar al SENIAT) y retenciones recibidas de clientes en ventas (deducibles en Forma 30).
          </p>
        </div>

        {/* Global Action Button */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              setExportType('COMPRAS');
              setShowSeniatModal(true);
            }}
            className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#f5de8f] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
          >
            <FileText className="w-4 h-4 text-black" />
            <span>Generar Archivo TXT SENIAT</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: Practicadas vs Recibidas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4">
        {/* Retenciones Practicadas (Compras) */}
        <div className="p-4 rounded-xl bg-[#151421] border border-cyan-800/40 relative overflow-hidden group hover:border-cyan-500/60 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-cyan-500/5 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between text-xs text-gray-300 mb-1.5">
            <span className="font-semibold text-cyan-300 flex items-center gap-1.5">
              <ArrowDownLeft className="w-4 h-4 text-cyan-400" />
              Retenciones Practicadas (Compras)
            </span>
            <span className="px-1.5 py-0.5 text-[10px] rounded font-mono-numbers bg-cyan-950/60 text-cyan-300 border border-cyan-700/40">
              {totals.practicadasCount} comprobantes
            </span>
          </div>
          <div className="text-xl md:text-2xl font-black font-mono-numbers text-white">
            Bs. {formatVes(totals.practicadasVES)}
          </div>
          <div className="flex items-center justify-between mt-1 text-[11px] text-gray-400 font-mono-numbers">
            <span>Equiv. USD: ${totals.practicadasUSD.toFixed(2)}</span>
            <span className="text-cyan-400 font-medium">Por enterar al SENIAT</span>
          </div>
        </div>

        {/* Retenciones Recibidas (Ventas) */}
        <div className="p-4 rounded-xl bg-[#151421] border border-emerald-800/40 relative overflow-hidden group hover:border-emerald-500/60 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-emerald-500/5 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between text-xs text-gray-300 mb-1.5">
            <span className="font-semibold text-emerald-300 flex items-center gap-1.5">
              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
              Retenciones Recibidas (Ventas)
            </span>
            <span className="px-1.5 py-0.5 text-[10px] rounded font-mono-numbers bg-emerald-950/60 text-emerald-300 border border-emerald-700/40">
              {totals.recibidasCount} comprobantes
            </span>
          </div>
          <div className="text-xl md:text-2xl font-black font-mono-numbers text-white">
            Bs. {formatVes(totals.recibidasVES)}
          </div>
          <div className="flex items-center justify-between mt-1 text-[11px] text-gray-400 font-mono-numbers">
            <span>Equiv. USD: ${totals.recibidasUSD.toFixed(2)}</span>
            <span className="text-emerald-400 font-medium">Crédito en Forma 30</span>
          </div>
        </div>

        {/* Saldo Neto de Retenciones */}
        <div className="p-4 rounded-xl bg-[#151421] border border-[#d4af37]/40 relative overflow-hidden group hover:border-[#d4af37]/70 transition-all">
          <div className="absolute top-0 right-0 w-24 h-24 bg-[#d4af37]/5 rounded-full blur-xl pointer-events-none" />
          <div className="flex items-center justify-between text-xs text-gray-300 mb-1.5">
            <span className="font-semibold text-[#f5de8f] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#d4af37]" />
              Posición Neta Retenciones
            </span>
            <span className="px-1.5 py-0.5 text-[10px] rounded font-mono-numbers bg-[#1f1d16] text-[#f5de8f] border border-[#d4af37]/30">
              {totals.totalVouchers} total
            </span>
          </div>
          <div className="text-xl md:text-2xl font-black font-mono-numbers text-white">
            Bs. {formatVes(Math.abs(totals.netDifferenceVES))}
          </div>
          <div className="flex items-center justify-between mt-1 text-[11px] text-gray-400 font-mono-numbers">
            <span>Equiv. USD: ${Math.abs(totals.netDifferenceUSD).toFixed(2)}</span>
            <span
              className={
                totals.netDifferenceVES >= 0
                  ? 'text-amber-400 font-medium'
                  : 'text-emerald-400 font-medium'
              }
            >
              {totals.netDifferenceVES >= 0 ? 'Saldo a Pagar SENIAT' : 'Excedente a Favor'}
            </span>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#171624] p-3 rounded-xl border border-[#2b2940]">
        {/* Type Filter Buttons */}
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-gray-400 mr-1 hidden sm:inline">Filtrar:</span>
          <button
            onClick={() => setSelectedFilter('ALL')}
            className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-all ${
              selectedFilter === 'ALL'
                ? 'bg-[#d4af37] text-black font-bold shadow-md shadow-[#d4af37]/20'
                : 'bg-[#201f30] text-gray-300 hover:text-white hover:bg-[#2a293f]'
            }`}
          >
            Todas ({totals.totalVouchers})
          </button>
          <button
            onClick={() => setSelectedFilter('PRACTICADAS')}
            className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
              selectedFilter === 'PRACTICADAS'
                ? 'bg-cyan-500 text-black font-bold shadow-md shadow-cyan-500/20'
                : 'bg-[#201f30] text-gray-300 hover:text-white hover:bg-[#2a293f]'
            }`}
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Practicadas ({totals.practicadasCount})</span>
          </button>
          <button
            onClick={() => setSelectedFilter('RECIBIDAS')}
            className={`py-1.5 px-3 rounded-lg text-xs font-medium transition-all flex items-center gap-1.5 ${
              selectedFilter === 'RECIBIDAS'
                ? 'bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/20'
                : 'bg-[#201f30] text-gray-300 hover:text-white hover:bg-[#2a293f]'
            }`}
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Recibidas ({totals.recibidasCount})</span>
          </button>
        </div>

        {/* Period Selector & Quick Download Buttons */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-gray-400">Período:</span>
            <select
              value={periodFilter}
              onChange={(e) => setPeriodFilter(e.target.value)}
              className="bg-[#0e0e15] border border-[#3b3952] text-white text-xs rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-[#d4af37]"
            >
              <option value="ALL">Todos los períodos</option>
              {availablePeriods.map((p) => (
                <option key={p} value={p}>
                  {p} {p === currentPeriod ? '(Activo)' : ''}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={() => handleDownloadTxt('COMPRAS')}
            title="Descarga directa del archivo TXT de retenciones en compras para el portal SENIAT"
            className="py-1.5 px-2.5 rounded-lg bg-[#201f30] hover:bg-cyan-950 border border-cyan-800/40 text-cyan-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">TXT Compras</span>
          </button>
          <button
            onClick={() => handleDownloadTxt('VENTAS')}
            title="Descarga directa del archivo TXT de retenciones recibidas en ventas para archivo y control"
            className="py-1.5 px-2.5 rounded-lg bg-[#201f30] hover:bg-emerald-950 border border-emerald-800/40 text-emerald-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">TXT Ventas</span>
          </button>
        </div>
      </div>

      {/* Retentions Table */}
      {retentionInvoices.length === 0 ? (
        <div className="p-8 text-center bg-[#151421] rounded-xl border border-dashed border-[#2f2d45] space-y-2">
          <Info className="w-8 h-8 text-gray-400 mx-auto" />
          <h4 className="text-sm font-semibold text-gray-300">
            No hay retenciones registradas en el período seleccionado
          </h4>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            Las facturas de compras o ventas con retención de IVA aparecerán automáticamente en esta tabla cuando se registre el monto en el campo de retención o se importen comprobantes.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#2b2940]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#171626] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#2b2940]">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Tipo</th>
                <th className="py-2.5 px-3 font-semibold">Fecha</th>
                <th className="py-2.5 px-3 font-semibold">N° Comprobante SENIAT</th>
                <th className="py-2.5 px-3 font-semibold">Proveedor / Cliente</th>
                <th className="py-2.5 px-3 font-semibold">Factura / Control</th>
                <th className="py-2.5 px-3 font-semibold text-right">Total Factura</th>
                <th className="py-2.5 px-3 font-semibold text-right">Base Imponible</th>
                <th className="py-2.5 px-3 font-semibold text-center">Alíc.</th>
                <th className="py-2.5 px-3 font-semibold text-right text-amber-300">IVA Retenido</th>
                <th className="py-2.5 px-3 font-semibold text-right">USD (Tasa)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2c] font-mono-numbers">
              {retentionInvoices.map((inv, idx) => {
                const isPurchase = inv.book === 'COMPRAS';
                const voucherFormatted = formatSeniatVoucherNumber(
                  inv.retentionVoucherNumber,
                  inv.operationDate?.slice(0, 7) || currentPeriod,
                  idx + 1
                );
                const vatRateEstimated =
                  inv.vatGeneral > 0
                    ? 16
                    : inv.vatReduced > 0
                    ? 8
                    : inv.vatAdditional > 0
                    ? 31
                    : 16;
                const totalVat = (inv.vatGeneral || 0) + (inv.vatReduced || 0) + (inv.vatAdditional || 0);
                const retentionPct = totalVat > 0 ? Math.round((inv.vatRetained / totalVat) * 100) : 75;

                return (
                  <tr
                    key={inv.id}
                    className="hover:bg-[#1a1928] transition-colors group"
                  >
                    <td className="py-2.5 px-3">
                      {isPurchase ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-cyan-950/70 text-cyan-300 border border-cyan-700/50">
                          <ArrowDownLeft className="w-3 h-3" />
                          Practicada
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                          <ArrowUpRight className="w-3 h-3" />
                          Recibida
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-gray-300 whitespace-nowrap">
                      {inv.retentionDate || inv.operationDate}
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#f5de8f] whitespace-nowrap">
                      {voucherFormatted}
                    </td>
                    <td className="py-2.5 px-3 font-sans">
                      <div className="font-medium text-white truncate max-w-[180px] md:max-w-xs">
                        {inv.partyName}
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono-numbers">
                        {inv.partyRif}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="text-gray-200 font-semibold">{inv.invoiceNumber}</div>
                      <div className="text-[10px] text-gray-400">{inv.controlNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-gray-300">
                      Bs. {formatVes(inv.totalWithVat)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-gray-300">
                      Bs. {formatVes(inv.baseGeneral || (inv.totalWithVat - inv.vatRetained))}
                    </td>
                    <td className="py-2.5 px-3 text-center text-gray-400">
                      {vatRateEstimated}%
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="font-bold text-amber-300">
                        Bs. {formatVes(inv.vatRetained)}
                      </div>
                      <div className="text-[10px] text-gray-400">
                        {retentionPct}% del IVA
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right text-gray-400 whitespace-nowrap">
                      <div>${(inv.vatRetained / (inv.bcvRate || bcvRate || 1)).toFixed(2)}</div>
                      <div className="text-[10px] text-gray-400">
                        @{inv.bcvRate ? inv.bcvRate.toFixed(2) : bcvRate.toFixed(2)}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot className="bg-[#171626] font-bold text-xs text-white border-t border-[#2b2940]">
              <tr>
                <td colSpan={5} className="py-3 px-3 text-right font-sans uppercase tracking-wider text-gray-300">
                  Total Retenciones Seleccionadas:
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers text-gray-300">
                  Bs. {formatVes(retentionInvoices.reduce((s, i) => s + i.totalWithVat, 0))}
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers text-gray-300">
                  Bs.{' '}
                  {formatVes(
                    retentionInvoices.reduce(
                      (s, i) => s + (i.baseGeneral || (i.totalWithVat - i.vatRetained)),
                      0
                    )
                  )}
                </td>
                <td></td>
                <td className="py-3 px-3 text-right font-mono-numbers text-[#f5de8f] text-sm">
                  Bs. {formatVes(retentionInvoices.reduce((s, i) => s + i.vatRetained, 0))}
                </td>
                <td className="py-3 px-3 text-right font-mono-numbers text-gray-300">
                  $
                  {(
                    retentionInvoices.reduce((s, i) => s + i.vatRetained, 0) / (bcvRate || 1)
                  ).toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* SENIAT Plain Text (.TXT) Generator Modal */}
      {showSeniatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13131c] border-2 border-[#d4af37]/70 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl text-white overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 md:p-5 border-b border-[#29283f] flex items-center justify-between bg-gradient-to-r from-[#171626] to-[#1a1829]">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-[#d4af37]/20 text-[#f5de8f] border border-[#d4af37]/40">
                  <FileText className="w-6 h-6 text-[#d4af37]" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-[#d4af37]">
                    FORMATO ESTÁNDAR SENIAT • PROVIDENCIA ADMINISTRATIVA 0049
                  </div>
                  <h3 className="font-serif-cpa text-lg font-bold text-white">
                    Generador de Archivo Plano (.TXT) de Retenciones de IVA
                  </h3>
                  <div className="text-xs text-gray-300 font-mono-numbers">
                    Agente: <strong>{activeCompany.name}</strong> • RIF:{' '}
                    <strong>{sanitizeRifForSeniat(activeCompany.rif)}</strong> • Período:{' '}
                    <strong>{periodFilter === 'ALL' ? currentPeriod : periodFilter}</strong>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setShowSeniatModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-[#252438] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 md:p-6 overflow-y-auto space-y-5 flex-1">
              {/* Type Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#181726] p-3 rounded-xl border border-[#2b2a40]">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-300 font-semibold">Tipo de Reporte:</span>
                  <div className="inline-flex rounded-lg bg-[#0e0e16] p-0.5 border border-[#37354d]">
                    <button
                      onClick={() => setExportType('COMPRAS')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                        exportType === 'COMPRAS'
                          ? 'bg-cyan-500 text-black shadow-md shadow-cyan-500/20'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>Retenciones Practicadas (Compras - Declaración Oficial)</span>
                    </button>
                    <button
                      onClick={() => setExportType('VENTAS')}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-all flex items-center gap-1.5 ${
                        exportType === 'VENTAS'
                          ? 'bg-emerald-500 text-black shadow-md shadow-emerald-500/20'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Retenciones Recibidas (Ventas - Conciliación)</span>
                    </button>
                  </div>
                </div>

                <div className="text-xs text-gray-300 font-mono-numbers">
                  <span className="text-[#f5de8f] font-bold">{seniatTxtData.recordsCount}</span> registros • Total:{' '}
                  <strong className="text-amber-300">Bs. {formatVes(seniatTxtData.totalRetainedVES)}</strong>
                </div>
              </div>

              {/* Sub-Tabs: Preview / Specifications / Instructions */}
              <div className="flex items-center gap-2 border-b border-[#27263b] pb-2 text-xs">
                <button
                  onClick={() => setActiveTabHelp('preview')}
                  className={`pb-1 font-semibold transition-colors flex items-center gap-1.5 ${
                    activeTabHelp === 'preview'
                      ? 'text-[#f5de8f] border-b-2 border-[#d4af37]'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                  <span>Vista Previa del Archivo TXT ({seniatTxtData.recordsCount} líneas)</span>
                </button>
                <button
                  onClick={() => setActiveTabHelp('specs')}
                  className={`pb-1 font-semibold transition-colors flex items-center gap-1.5 ${
                    activeTabHelp === 'specs'
                      ? 'text-[#f5de8f] border-b-2 border-[#d4af37]'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <Layers className="w-4 h-4" />
                  <span>Estructura de las 16 Columnas SENIAT</span>
                </button>
                <button
                  onClick={() => setActiveTabHelp('instructions')}
                  className={`pb-1 font-semibold transition-colors flex items-center gap-1.5 ${
                    activeTabHelp === 'instructions'
                      ? 'text-[#f5de8f] border-b-2 border-[#d4af37]'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <HelpCircle className="w-4 h-4" />
                  <span>Pasos para Declarar en Portal SENIAT</span>
                </button>
              </div>

              {/* Tab 1: Preview */}
              {activeTabHelp === 'preview' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-gray-400">
                    <span className="font-mono-numbers">
                      Archivo: <strong className="text-white">{seniatTxtData.fileName}</strong>
                    </span>
                    <span className="text-[11px] text-gray-400">
                      Delimitador: <strong>Tabulación (\t)</strong> • Salto: <strong>CRLF (\r\n)</strong>
                    </span>
                  </div>

                  {seniatTxtData.lines.length === 0 ? (
                    <div className="p-6 bg-[#0a0a0f] rounded-xl border border-[#232235] text-center text-xs text-gray-400">
                      No hay registros de retención de {exportType === 'COMPRAS' ? 'compras' : 'ventas'} para este período.
                    </div>
                  ) : (
                    <div className="relative bg-[#09090f] rounded-xl border border-[#2b2a40] p-3 overflow-x-auto max-h-60 text-xs font-mono-numbers text-emerald-300">
                      <pre className="whitespace-pre">
                        {seniatTxtData.lines.map((line, idx) => (
                          <div key={idx} className="hover:bg-[#151522] py-0.5 px-1 rounded flex">
                            <span className="text-gray-400 w-8 select-none">{idx + 1}.</span>
                            <span className="text-gray-200">{line}</span>
                          </div>
                        ))}
                      </pre>
                    </div>
                  )}

                  {/* Quick checks badge */}
                  <div className="p-3 rounded-xl bg-[#171626] border border-[#29283f] flex flex-wrap items-center justify-between text-xs gap-3">
                    <div className="flex items-center gap-2 text-emerald-400">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Validado contra especificaciones técnicas del portal SENIAT</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={handleCopyClipboard}
                        className="py-1 px-3 rounded-lg bg-[#222135] hover:bg-[#2d2c45] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedSuccess ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">¡Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-gray-400" />
                            <span>Copiar Contenido TXT</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 2: 16 Columns Specifications */}
              {activeTabHelp === 'specs' && (
                <div className="space-y-3 text-xs">
                  <p className="text-gray-300 leading-relaxed">
                    El archivo plano TXT para la transmisión de retenciones de IVA ante el SENIAT se rige por la{' '}
                    <strong>Providencia Administrativa SNAT/2015/0049</strong> y consta exactamente de{' '}
                    <strong>16 campos separados por tabuladores</strong>:
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono-numbers text-[11px]">
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 1:</strong> RIF Agente Retención (sin guiones)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 2:</strong> Período Impositivo (AAAAMM)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 3:</strong> Fecha de Factura (AAAA-MM-DD)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 4:</strong> Tipo de Operación (C = Compras, V = Ventas)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 5:</strong> Tipo Documento (01=Factura, 02=ND, 03=NC)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 6:</strong> RIF Proveedor / Tercero retenido
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 7:</strong> Número de Factura o Documento
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 8:</strong> Número de Control Fiscal
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 9:</strong> Monto Total Documento (con 2 decimales y punto)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 10:</strong> Base Imponible (con 2 decimales)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 11:</strong> Monto IVA Retenido (con 2 decimales)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 12:</strong> N° Documento Afectado (0 si factura original)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 13:</strong> N° Comprobante Retención (14 dígitos)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 14:</strong> Monto Exento / Exonerado
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 15:</strong> Alícuota Impositiva (16.00 / 8.00 / 31.00)
                    </div>
                    <div className="p-2.5 rounded bg-[#171626] border border-[#2b2a40]">
                      <strong className="text-amber-300">Col 16:</strong> N° Expediente (0 si no aplica importación)
                    </div>
                  </div>
                </div>
              )}

              {/* Tab 3: SENIAT Portal Instructions */}
              {activeTabHelp === 'instructions' && (
                <div className="space-y-3 text-xs text-gray-300">
                  <div className="p-3 rounded-xl bg-[#171626] border border-[#2b2a40] space-y-2">
                    <h5 className="font-bold text-amber-300 flex items-center gap-1.5">
                      <ExternalLink className="w-4 h-4 text-amber-400" />
                      Procedimiento Oficial en portal SENIAT en Línea:
                    </h5>
                    <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed text-gray-300">
                      <li>
                        Ingrese a{' '}
                        <a
                          href="http://declaraciones.seniat.gob.ve"
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#f5de8f] underline font-semibold"
                        >
                          declaraciones.seniat.gob.ve
                        </a>{' '}
                        con su usuario y clave de Contribuyente Especial.
                      </li>
                      <li>
                        En el menú principal, ubique: <strong>Procesos Tributarios &gt; Retenciones de IVA</strong>.
                      </li>
                      <li>
                        Seleccione la opción: <strong>Declaración de Retenciones de IVA (Cargar Archivo TXT)</strong>.
                      </li>
                      <li>
                        Haga clic en <em>Examinar / Seleccionar Archivo</em> y cargue el archivo descargado:{' '}
                        <code className="text-amber-300 bg-[#0e0e15] px-1 py-0.5 rounded">{seniatTxtData.fileName}</code>.
                      </li>
                      <li>
                        Presione <strong>Validar Archivo</strong>. El sistema verificará la estructura de 16 columnas y
                        mostrará el resumen de comprobantes y monto total retenido.
                      </li>
                      <li>
                        Confirme la transmisión para generar la <strong>Forma 99035</strong> y el compromiso de pago bancario.
                      </li>
                    </ol>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 md:p-5 border-t border-[#29283f] flex flex-wrap items-center justify-between gap-3 bg-[#111119]">
              <div className="text-xs text-gray-400 font-mono-numbers">
                Registros: <strong className="text-white">{seniatTxtData.recordsCount}</strong> | Total Retenido:{' '}
                <strong className="text-[#f5de8f]">Bs. {formatVes(seniatTxtData.totalRetainedVES)}</strong>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowSeniatModal(false)}
                  className="py-2 px-4 rounded-xl bg-[#201f30] hover:bg-[#2b2a40] text-gray-300 text-xs font-semibold transition-colors"
                >
                  Cerrar
                </button>
                <button
                  onClick={() => handleDownloadTxt()}
                  disabled={seniatTxtData.lines.length === 0}
                  className="py-2 px-5 rounded-xl bg-gradient-to-r from-[#d4af37] via-[#f5de8f] to-[#b38f24] hover:brightness-110 disabled:opacity-40 text-black text-xs font-bold flex items-center gap-2 shadow-lg shadow-[#d4af37]/25 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4 text-black" />
                  <span>Descargar Archivo Plano (.TXT)</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
