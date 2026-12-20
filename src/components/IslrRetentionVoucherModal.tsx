/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Printer, FileText, X } from 'lucide-react';
import { Company, IslrRetentionRecord } from '../types/accounting';
import { ISLR_SUBJECT_TYPE_LABELS } from '../utils/islrDecreto1808';
import { formatMoneyUSD, formatMoneyVES } from './ReceiptLetterhead';
import { BrandLogo, getAbsoluteLogoUrl } from './BrandLogo';

interface Props {
  isOpen: boolean;
  company: Company;
  record: IslrRetentionRecord | null;
  bcvRate: number;
  onClose: () => void;
}

const escapeHtml = (str: string): string =>
  (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function exportIslrVoucherToWordDoc(
  company: Company,
  record: IslrRetentionRecord,
  bcvRate: number
): void {
  const subjectInfo = ISLR_SUBJECT_TYPE_LABELS[record.subjectType];
  const effectiveRate = record.bcvRate && record.bcvRate > 0 ? record.bcvRate : bcvRate;
  const usdRetained = formatMoneyUSD(record.retainedAmountVES, effectiveRate);

  const resolvedLogoUrl = getAbsoluteLogoUrl(company.logoUrl);

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="es">
<head>
<meta charset="utf-8" />
<title>Comprobante Retención ISLR ${escapeHtml(record.voucherNumber)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 10.5pt; margin: 22px; }
  h1 { margin: 0 0 4px 0; font-size: 13pt; text-transform: uppercase; }
  .muted { color: #475569; font-size: 9pt; }
  .box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9.5pt; }
  th { background: #f1f5f9; text-align: left; padding: 6px 7px; border: 1px solid #cbd5e1; font-size: 8.5pt; text-transform: uppercase; }
  td { padding: 6px 7px; border: 1px solid #cbd5e1; }
  .num { text-align: right; font-family: Consolas, monospace; }
  .total-box { background: #fefce8; border: 1.5px solid #ca8a04; padding: 10px; margin-top: 8px; }
</style>
</head>
<body>
  <table style="border:none;margin-bottom:8px;border-bottom:2px solid #0f172a;">
    <tr>
      <td style="border:none;width:58px;padding:0 10px 8px 0;vertical-align:top;">
        <div style="background:#0d0e11;border:1.5px solid #d4af37;border-radius:9999px;padding:2px;width:46px;height:46px;text-align:center;overflow:hidden;">
          <img src="${escapeHtml(resolvedLogoUrl)}" width="42" height="42" alt="Logotipo de ${escapeHtml(company.name)}" style="display:block;border-radius:9999px;object-fit:contain;" />
        </div>
      </td>
      <td style="border:none;padding:0 0 8px 0;vertical-align:top;">
        <div class="muted" style="font-weight:bold;text-transform:uppercase;">Agente de Retención</div>
        <h1>${escapeHtml(company.name)}</h1>
        <div class="muted"><strong>RIF:</strong> ${escapeHtml(company.rif)} &bull; <strong>Régimen:</strong> ${company.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario'}</div>
        <div class="muted"><strong>Dirección Fiscal:</strong> ${escapeHtml(company.address || 'Domicilio fiscal registrado ante el SENIAT')}</div>
      </td>
      <td style="border:none;padding:0 0 8px 0;text-align:right;vertical-align:top;">
        <div style="background:#0f172a;color:#ffffff;padding:5px 10px;font-weight:bold;font-size:9.5pt;display:inline-block;">COMPROBANTE DE RETENCIÓN ISLR</div>
        <div class="muted" style="margin-top:4px;"><strong>N° Comprobante:</strong> ${escapeHtml(record.voucherNumber)}</div>
        <div class="muted"><strong>Fecha de Emisión:</strong> ${escapeHtml(record.issueDate)} &bull; <strong>Período:</strong> ${escapeHtml(record.fiscalPeriod)}</div>
        <div class="muted">Decreto N° 1.808 (Art. 24)</div>
      </td>
    </tr>
  </table>

  <div class="box">
    <strong>Sujeto Retenido / Beneficiario del Pago:</strong><br/>
    <strong>Nombre o Razón Social:</strong> ${escapeHtml(record.beneficiaryName)} &nbsp;&bull;&nbsp;
    <strong>RIF / C.I.:</strong> ${escapeHtml(record.beneficiaryRif)}<br/>
    <strong>Clasificación Decreto 1.808:</strong> ${escapeHtml(subjectInfo.label)} (${escapeHtml(record.subjectType)})
    ${record.beneficiaryAddress ? `<br/><strong>Dirección:</strong> ${escapeHtml(record.beneficiaryAddress)}` : ''}
  </div>

  <table>
    <tr>
      <th>Fecha Fact.</th>
      <th>N° Factura</th>
      <th>N° Control</th>
      <th>Cód. / Concepto</th>
      <th class="num">Total Doc.</th>
      <th class="num">IVA Sep.</th>
      <th class="num">Base Imponible</th>
      <th class="num">% Ret.</th>
      <th class="num">Sustraendo</th>
      <th class="num">ISLR Retenido</th>
    </tr>
    <tr>
      <td>${escapeHtml(record.invoiceDate)}</td>
      <td>${escapeHtml(record.invoiceNumber)}</td>
      <td>${escapeHtml(record.invoiceControlNumber || 'S/N')}</td>
      <td><strong>${escapeHtml(record.conceptCode)}</strong> - ${escapeHtml(record.conceptDescription)}</td>
      <td class="num">Bs. ${formatMoneyVES(record.totalDocumentVES)}</td>
      <td class="num">Bs. ${formatMoneyVES(record.vatSeparatedVES)}</td>
      <td class="num">Bs. ${formatMoneyVES(record.taxableBaseVES)}</td>
      <td class="num">${record.retentionRate.toFixed(2)}%</td>
      <td class="num">Bs. ${formatMoneyVES(record.sustraendoVES)}</td>
      <td class="num"><strong>Bs. ${formatMoneyVES(record.retainedAmountVES)}</strong></td>
    </tr>
  </table>

  <div class="total-box">
    <table style="border:none;margin:0;">
      <tr>
        <td style="border:none;padding:0;">
          <strong>Resumen de Liquidación al Beneficiario:</strong>
          <div class="muted">Valor U.T. aplicada: Bs. ${formatMoneyVES(record.utValueVES)} | Umbral Exento PNR: Bs. ${formatMoneyVES(record.exemptThresholdVES)}</div>
          <div class="muted">Neto Pagado al Beneficiario: <strong>Bs. ${formatMoneyVES(record.netPayableVES)}</strong></div>
        </td>
        <td style="border:none;padding:0;text-align:right;">
          <div style="font-size:13pt;font-weight:bold;font-family:Consolas,monospace;">ISLR Retenido: Bs. ${formatMoneyVES(record.retainedAmountVES)}</div>
          <div class="muted" style="font-family:Consolas,monospace;">${
            usdRetained
              ? `Equivalente: $${usdRetained} USD (Tasa BCV: Bs. ${formatMoneyVES(effectiveRate)})`
              : 'Sin tasa BCV registrada para equivalente USD'
          }</div>
        </td>
      </tr>
    </table>
  </div>

  <p class="muted" style="margin-top:12px;font-style:italic;">
    Comprobante emitido en cumplimiento del Artículo 24 del Reglamento Parcial de la Ley de Impuesto Sobre la Renta en Materia de Retenciones (Decreto N° 1.808).
  </p>

  <table style="border:none;margin-top:34px;">
    <tr>
      <td style="border:none;width:36%;text-align:center;vertical-align:bottom;">
        <div style="border-top:1px solid #334155;padding-top:4px;font-size:9pt;">
          <strong>Agente de Retención</strong><br/>${escapeHtml(company.name)}<br/>RIF: ${escapeHtml(company.rif)}
        </div>
      </td>
      <td style="border:1px dashed #64748b;width:16%;height:68px;text-align:center;vertical-align:middle;font-size:8pt;color:#64748b;padding:4px;">
        Sello Agente de Retención
      </td>
      <td style="border:none;width:48%;text-align:center;vertical-align:bottom;padding-left:16px;">
        <div style="border-top:1px solid #334155;padding-top:4px;font-size:9pt;">
          <strong>Recibido Conforme (Sujeto Retenido)</strong><br/>${escapeHtml(record.beneficiaryName)}<br/>RIF / C.I.: ${escapeHtml(record.beneficiaryRif)}
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Comprobante_ISLR_${record.voucherNumber}_${record.beneficiaryRif}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const IslrRetentionVoucherModal: React.FC<Props> = ({
  isOpen,
  company,
  record,
  bcvRate,
  onClose,
}) => {
  if (!isOpen || !record) return null;

  const subjectInfo = ISLR_SUBJECT_TYPE_LABELS[record.subjectType];
  const effectiveRate = record.bcvRate && record.bcvRate > 0 ? record.bcvRate : bcvRate;
  const usdRetained = formatMoneyUSD(record.retainedAmountVES, effectiveRate);
  const usdNet = formatMoneyUSD(record.netPayableVES, effectiveRate);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-md animate-fade-in print-document-modal-backdrop">
      <div className="bg-white text-gray-900 rounded-2xl w-full max-w-3xl p-4 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto print-document-sheet print-paper-report">
        {/* Top Action Bar (hidden on print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-200 no-print">
          <div className="text-xs font-bold uppercase tracking-wider text-gray-600">
            Vista Oficial • Comprobante Decreto 1.808
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportIslrVoucherToWordDoc(company, record, bcvRate)}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Descargar Word (.doc)</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 min-h-[40px] rounded-xl bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-h-[40px] min-w-[40px] rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center cursor-pointer"
              aria-label="Cerrar comprobante"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Corporate & Voucher Header */}
        <div className="border-b-2 border-gray-900 pb-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <BrandLogo
                logoUrl={company.logoUrl}
                size="lg"
                alt={company.name || 'Contabilidad Fácil'}
                className="mt-0.5"
              />
              <div className="space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-widest text-gray-500">
                  Agente de Retención (Patrono / Pagador)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-black text-base sm:text-lg text-gray-950 uppercase tracking-tight">
                    {company.name}
                  </h2>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border bg-amber-100 text-amber-900 border-amber-400">
                    {company.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario'}
                  </span>
                </div>
                <div className="text-xs text-gray-700 font-mono flex flex-wrap items-center gap-x-3 gap-y-0.5">
                  <span>
                    <strong>RIF:</strong> {company.rif}
                  </span>
                  {company.phone && (
                    <span>
                      <strong>Teléf.:</strong> {company.phone}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-gray-600 leading-snug">
                  <strong>Dirección Fiscal:</strong>{' '}
                  {company.address && company.address.trim() !== ''
                    ? company.address
                    : 'Domicilio fiscal registrado ante el SENIAT'}
                </p>
              </div>
            </div>

            <div className="sm:text-right shrink-0 space-y-1">
              <div className="inline-block px-2.5 py-1 rounded bg-gray-900 text-white font-bold text-[11px] uppercase tracking-wide">
                Comprobante de Retención de ISLR
              </div>
              <div className="text-xs font-mono font-bold text-gray-950">
                N° {record.voucherNumber}
              </div>
              <div className="text-[10px] text-gray-600 font-mono">
                Emisión: {record.issueDate} • Período: {record.fiscalPeriod}
              </div>
              <div>
                <span
                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                    record.status === 'enterada'
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                      : 'bg-amber-50 text-amber-900 border-amber-300'
                  }`}
                >
                  {record.status === 'enterada'
                    ? `Enterada (${record.remittedDate || 'SENIAT'})`
                    : 'Pendiente por Enterar al SENIAT'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sujeto Retenido */}
        <div className="bg-gray-50 border border-gray-300 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="sm:col-span-2">
            <span className="text-[10px] text-gray-500 uppercase block">
              Beneficiario / Sujeto Retenido
            </span>
            <strong className="text-gray-950 text-sm">{record.beneficiaryName}</strong>
            {record.beneficiaryAddress && (
              <div className="text-[11px] text-gray-600 mt-0.5">{record.beneficiaryAddress}</div>
            )}
          </div>
          <div>
            <span className="text-[10px] text-gray-500 uppercase block">RIF / Cédula</span>
            <strong className="text-gray-950 font-mono">{record.beneficiaryRif}</strong>
            <div className="text-[10px] text-gray-600 mt-0.5 font-semibold">
              {subjectInfo.label} ({record.subjectType})
            </div>
          </div>
        </div>

        {/* Breakdown Table */}
        <div className="overflow-x-auto border border-gray-300 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-gray-100 text-gray-700 text-[10px] uppercase">
              <tr>
                <th className="py-2 px-2.5 border-b border-gray-300">Fecha Fact.</th>
                <th className="py-2 px-2.5 border-b border-gray-300">Factura / Control</th>
                <th className="py-2 px-2.5 border-b border-gray-300">Cód. Concepto (Dec. 1.808)</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-right">Total Doc.</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-right">IVA Sep.</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-right">Base Imponible</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-center">% Ret.</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-right">Sustraendo</th>
                <th className="py-2 px-2.5 border-b border-gray-300 text-right">ISLR Retenido</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              <tr>
                <td className="py-2.5 px-2.5 whitespace-nowrap">{record.invoiceDate}</td>
                <td className="py-2.5 px-2.5 whitespace-nowrap">
                  <div className="font-bold text-gray-950">{record.invoiceNumber}</div>
                  <div className="text-[10px] text-gray-500">
                    Ctrl: {record.invoiceControlNumber || 'S/N'}
                  </div>
                </td>
                <td className="py-2.5 px-2.5 font-sans">
                  <span className="font-mono font-bold text-gray-900">[{record.conceptCode}]</span>{' '}
                  <span className="text-gray-800">{record.conceptDescription}</span>
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                  Bs. {formatMoneyVES(record.totalDocumentVES)}
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap text-gray-600">
                  Bs. {formatMoneyVES(record.vatSeparatedVES)}
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap font-semibold">
                  Bs. {formatMoneyVES(record.taxableBaseVES)}
                </td>
                <td className="py-2.5 px-2.5 text-center font-bold">
                  {record.retentionRate.toFixed(2)}%
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap text-gray-700">
                  Bs. {formatMoneyVES(record.sustraendoVES)}
                </td>
                <td className="py-2.5 px-2.5 text-right whitespace-nowrap font-black text-gray-950">
                  Bs. {formatMoneyVES(record.retainedAmountVES)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Summary & Formula Box */}
        <div className="bg-amber-50/80 border border-amber-400 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="font-bold text-gray-900">
              Parámetros del Cálculo (U.T. Bs. {formatMoneyVES(record.utValueVES)})
            </div>
            <div className="text-[11px] text-gray-700">
              {record.subjectType === 'PNR' ? (
                record.isBelowExemptThreshold ? (
                  <>
                    Base imponible no supera el umbral mínimo exento de Bs.{' '}
                    {formatMoneyVES(record.exemptThresholdVES)} (83,3334 U.T.). Retención aplicada: Bs. 0,00.
                  </>
                ) : (
                  <>
                    Sustraendo PNR = Bs. {formatMoneyVES(record.utValueVES)} × {record.retentionRate}% ×
                    83,3334 = <strong>Bs. {formatMoneyVES(record.sustraendoVES)}</strong> (Umbral exento:
                    Bs. {formatMoneyVES(record.exemptThresholdVES)}).
                  </>
                )
              ) : (
                <>Sujeto sin sustraendo ni umbral exento según Decreto 1.808.</>
              )}
            </div>
            <div className="text-[11px] text-gray-800">
              Neto a Pagar al Beneficiario:{' '}
              <strong className="font-mono">Bs. {formatMoneyVES(record.netPayableVES)}</strong>
              {usdNet && (
                <span className="text-gray-600 font-mono"> (${usdNet} USD)</span>
              )}
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="text-[10px] uppercase font-bold text-amber-900">
              Total Impuesto Retenido
            </div>
            <div className="text-xl font-black font-mono text-gray-950">
              Bs. {formatMoneyVES(record.retainedAmountVES)}
            </div>
            <div className="text-[11px] text-gray-600 font-mono">
              {usdRetained
                ? `Equiv. $${usdRetained} USD (Tasa BCV: Bs. ${formatMoneyVES(effectiveRate)})`
                : 'Sin tasa BCV registrada para equivalente USD'}
            </div>
          </div>
        </div>

        {/* Legal Basis & Dual Signatures */}
        <div className="pt-2 space-y-4">
          <p className="text-[10px] text-gray-600 italic leading-snug border-t border-gray-200 pt-2">
            Comprobante expedido en cumplimiento del Artículo 24 del Reglamento Parcial de la Ley de
            Impuesto Sobre la Renta en Materia de Retenciones (Decreto N° 1.808). Conserve este
            documento para la declaración definitiva anual de rentas del beneficiario.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 text-xs text-gray-700">
            <div className="flex items-end justify-between gap-3">
              <div className="flex-1 text-center pt-10">
                <div className="border-t border-gray-500 pt-1">
                  <div className="font-bold text-gray-900 text-[11px]">Agente de Retención</div>
                  <div className="text-[10px] text-gray-600 truncate">{company.name}</div>
                  <div className="text-[10px] text-gray-500 font-mono">{company.rif}</div>
                </div>
              </div>
              <div className="w-24 h-24 border border-dashed border-gray-400 rounded-lg flex flex-col items-center justify-center p-1.5 bg-gray-50/70 shrink-0">
                <span className="text-[9px] text-gray-500 text-center leading-tight uppercase font-semibold">
                  Sello de la Empresa
                </span>
              </div>
            </div>

            <div className="flex items-end justify-between gap-3">
              <div className="flex-1 text-center pt-10">
                <div className="border-t border-gray-500 pt-1">
                  <div className="font-bold text-gray-900 text-[11px]">
                    Recibido Conforme (Beneficiario)
                  </div>
                  <div className="text-[10px] text-gray-600 truncate">
                    {record.beneficiaryName}
                  </div>
                  <div className="text-[10px] text-gray-500 font-mono">
                    {record.beneficiaryRif}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
