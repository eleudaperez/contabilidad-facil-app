/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Company } from '../types/accounting';
import { BrandLogo, getAbsoluteLogoUrl } from './BrandLogo';

export interface ReceiptHeaderProps {
  company: Company;
  documentTitle: string;
  legalBasis?: string;
  periodLabel: string;
  issueDate?: string;
  badgeText?: string;
  badgeVariant?: 'neutral' | 'warning' | 'danger' | 'success';
}

export const formatMoneyVES = (value: number): string =>
  (value || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const formatMoneyUSD = (valueVES: number, bcvRate: number): string | null => {
  if (!bcvRate || bcvRate <= 0) return null;
  return (valueVES / bcvRate).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
};

export const ReceiptCorporateHeader: React.FC<ReceiptHeaderProps> = ({
  company,
  documentTitle,
  legalBasis = 'Art. 106 LOTTT',
  periodLabel,
  issueDate,
  badgeText,
  badgeVariant = 'neutral',
}) => {
  const taxpayerLabel = company.isSpecialTaxpayer
    ? 'Contribuyente Especial'
    : 'Contribuyente Ordinario';

  const badgeColors: Record<NonNullable<ReceiptHeaderProps['badgeVariant']>, string> = {
    neutral: 'bg-gray-100 text-gray-800 border-gray-300',
    warning: 'bg-amber-50 text-amber-900 border-amber-300',
    danger: 'bg-red-50 text-red-800 border-red-300',
    success: 'bg-emerald-50 text-emerald-900 border-emerald-300',
  };

  return (
    <div className="border-b-2 border-gray-800 pb-3.5 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <BrandLogo
            logoUrl={company.logoUrl}
            size="lg"
            alt={company.name || 'Contabilidad Fácil'}
            className="mt-0.5"
          />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-black text-base sm:text-lg text-gray-950 uppercase tracking-tight">
                {company.name}
              </h2>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                company.isSpecialTaxpayer
                  ? 'bg-amber-100 text-amber-900 border-amber-400'
                  : 'bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {taxpayerLabel}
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
            {company.email && (
              <span>
                <strong>Correo:</strong> {company.email}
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
            {documentTitle}
          </div>
          <div className="text-[10px] text-gray-500 font-mono">
            Base Legal: {legalBasis}
          </div>
          {badgeText && (
            <div>
              <span
                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${badgeColors[badgeVariant]}`}
              >
                {badgeText}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Period Banner */}
      <div className="bg-gray-100 border border-gray-300 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-800">
        <span>
          <strong>Período de Pago:</strong> {periodLabel}
        </span>
        <span className="font-mono">
          <strong>Fecha de Emisión:</strong>{' '}
          {issueDate || new Date().toLocaleDateString('es-VE')}
        </span>
      </div>
    </div>
  );
};

export interface ReceiptWorkerInfoProps {
  employeeName: string;
  employeeIdNumber: string;
  position: string;
  hireDate?: string;
  monthlySalaryVES: number;
  extraItems?: Array<{ label: string; value: string }>;
}

export const ReceiptWorkerInfoGrid: React.FC<ReceiptWorkerInfoProps> = ({
  employeeName,
  employeeIdNumber,
  position,
  hireDate,
  monthlySalaryVES,
  extraItems = [],
}) => {
  return (
    <div className="bg-gray-50 border border-gray-300 rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
      <div>
        <span className="text-[10px] text-gray-500 uppercase block">Nombre Completo</span>
        <strong className="text-gray-950">{employeeName}</strong>
      </div>
      <div>
        <span className="text-[10px] text-gray-500 uppercase block">Cédula de Identidad</span>
        <strong className="text-gray-950 font-mono">{employeeIdNumber}</strong>
      </div>
      <div>
        <span className="text-[10px] text-gray-500 uppercase block">Cargo</span>
        <span className="font-medium text-gray-900">{position}</span>
      </div>
      <div>
        <span className="text-[10px] text-gray-500 uppercase block">Fecha de Ingreso</span>
        <span className="font-mono font-medium text-gray-900">
          {hireDate && hireDate.trim() !== '' ? hireDate : 'No registrada'}
        </span>
      </div>
      <div>
        <span className="text-[10px] text-gray-500 uppercase block">Salario Base Mensual</span>
        <span className="font-mono font-bold text-gray-950">
          Bs. {formatMoneyVES(monthlySalaryVES)}
        </span>
      </div>
      {extraItems.map((item, idx) => (
        <div key={idx}>
          <span className="text-[10px] text-gray-500 uppercase block">{item.label}</span>
          <span className="font-mono font-medium text-gray-900">{item.value}</span>
        </div>
      ))}
    </div>
  );
};

export interface ReceiptSignatureFooterProps {
  employeeName: string;
  employeeIdNumber: string;
  companyName: string;
  conformityNote?: string;
}

export const ReceiptSignatureFooter: React.FC<ReceiptSignatureFooterProps> = ({
  employeeName,
  employeeIdNumber,
  companyName,
  conformityNote = 'Recibí conforme la cantidad neta indicada en el presente comprobante, de conformidad con lo establecido en el artículo 106 de la LOTTT.',
}) => {
  return (
    <div className="pt-3 space-y-4">
      <p className="text-[10px] text-gray-600 italic leading-snug border-t border-gray-200 pt-2">
        {conformityNote}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-3 text-xs text-gray-700">
        {/* Trabajador: Firma + Huella */}
        <div className="flex items-end justify-between gap-3">
          <div className="flex-1 text-center pt-10">
            <div className="border-t border-gray-500 pt-1">
              <div className="font-bold text-gray-900 text-[11px]">Firma del Trabajador</div>
              <div className="text-[10px] text-gray-600 truncate">{employeeName}</div>
              <div className="text-[10px] text-gray-500 font-mono">C.I. {employeeIdNumber}</div>
            </div>
          </div>
          <div className="w-20 h-24 border border-dashed border-gray-400 rounded-lg flex flex-col items-center justify-end p-1.5 bg-gray-50/70 shrink-0">
            <span className="text-[9px] text-gray-500 text-center leading-tight uppercase font-semibold">
              Huella Dactilar
            </span>
          </div>
        </div>

        {/* Patrono: Firma + Sello */}
        <div className="flex items-end justify-between gap-3">
          <div className="flex-1 text-center pt-10">
            <div className="border-t border-gray-500 pt-1">
              <div className="font-bold text-gray-900 text-[11px]">Por la Empresa / Patrono</div>
              <div className="text-[10px] text-gray-600 truncate">{companyName}</div>
              <div className="text-[10px] text-gray-500">Firma Autorizada</div>
            </div>
          </div>
          <div className="w-24 h-24 border border-dashed border-gray-400 rounded-lg flex flex-col items-center justify-center p-1.5 bg-gray-50/70 shrink-0">
            <span className="text-[9px] text-gray-500 text-center leading-tight uppercase font-semibold">
              Sello de la Empresa
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface WordReceiptLineItem {
  label: string;
  amountVES: number;
}

export interface WordReceiptPayload {
  fileName: string;
  company: Company;
  documentTitle: string;
  legalBasis: string;
  periodLabel: string;
  issueDate: string;
  employeeName: string;
  employeeIdNumber: string;
  position: string;
  hireDate?: string;
  monthlySalaryVES: number;
  earnings: WordReceiptLineItem[];
  deductions: WordReceiptLineItem[];
  totalEarningsVES: number;
  totalDeductionsVES: number;
  netPayVES: number;
  bcvRate: number;
  notes?: string;
}

const escapeHtml = (str: string): string =>
  (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function exportReceiptToWordDoc(payload: WordReceiptPayload): void {
  const {
    fileName,
    company,
    documentTitle,
    legalBasis,
    periodLabel,
    issueDate,
    employeeName,
    employeeIdNumber,
    position,
    hireDate,
    monthlySalaryVES,
    earnings,
    deductions,
    totalEarningsVES,
    totalDeductionsVES,
    netPayVES,
    bcvRate,
    notes,
  } = payload;

  const taxpayerLabel = company.isSpecialTaxpayer
    ? 'Contribuyente Especial'
    : 'Contribuyente Ordinario';
  const usdEq = formatMoneyUSD(netPayVES, bcvRate);

  const earningsRows = earnings
    .map(
      (item) =>
        `<tr><td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(
          item.label
        )}</td><td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:Consolas,monospace;">Bs. ${formatMoneyVES(
          item.amountVES
        )}</td></tr>`
    )
    .join('');

  const deductionRows =
    deductions.length > 0
      ? deductions
          .map(
            (item) =>
              `<tr><td style="padding:6px 8px;border:1px solid #cbd5e1;">${escapeHtml(
                item.label
              )}</td><td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;color:#b91c1c;font-family:Consolas,monospace;">-Bs. ${formatMoneyVES(
                item.amountVES
              )}</td></tr>`
          )
          .join('')
      : `<tr><td style="padding:6px 8px;border:1px solid #cbd5e1;color:#64748b;">Sin deducciones en este período</td><td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:Consolas,monospace;">Bs. 0,00</td></tr>`;

  const resolvedLogoUrl = getAbsoluteLogoUrl(company.logoUrl);

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" lang="es">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(documentTitle)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; font-size: 11pt; margin: 24px; }
  h1 { margin: 0 0 4px 0; font-size: 14pt; text-transform: uppercase; }
  .muted { color: #475569; font-size: 9.5pt; }
  .box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 10px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10pt; }
  th { background: #f1f5f9; text-align: left; padding: 6px 8px; border: 1px solid #cbd5e1; font-size: 9.5pt; text-transform: uppercase; }
  .net-box { background: #ecfdf5; border: 1.5px solid #059669; padding: 12px; margin-top: 10px; }
</style>
</head>
<body>
  <table style="border:none;margin-bottom:10px;border-bottom:2px solid #0f172a;">
    <tr>
      <td style="border:none;width:58px;padding:0 10px 8px 0;vertical-align:top;">
        <div style="background:#0d0e11;border:1.5px solid #d4af37;border-radius:9999px;padding:2px;width:46px;height:46px;text-align:center;overflow:hidden;">
          <img src="${escapeHtml(resolvedLogoUrl)}" width="42" height="42" alt="Logotipo de ${escapeHtml(company.name)}" style="display:block;border-radius:9999px;object-fit:contain;" />
        </div>
      </td>
      <td style="border:none;padding:0 0 8px 0;vertical-align:top;">
        <h1>${escapeHtml(company.name)}</h1>
        <div class="muted"><strong>RIF:</strong> ${escapeHtml(company.rif)} &bull; <strong>Régimen:</strong> ${escapeHtml(taxpayerLabel)}</div>
        <div class="muted"><strong>Dirección Fiscal:</strong> ${escapeHtml(company.address || 'Domicilio fiscal registrado')}</div>
        ${company.phone || company.email ? `<div class="muted">${company.phone ? `Teléf.: ${escapeHtml(company.phone)} ` : ''}${company.email ? `Correo: ${escapeHtml(company.email)}` : ''}</div>` : ''}
      </td>
      <td style="border:none;padding:0 0 8px 0;text-align:right;vertical-align:top;">
        <div style="background:#0f172a;color:#ffffff;padding:5px 10px;font-weight:bold;font-size:10pt;display:inline-block;">${escapeHtml(documentTitle)}</div>
        <div class="muted" style="margin-top:4px;">Base Legal: ${escapeHtml(legalBasis)}</div>
        <div class="muted">Emisión: ${escapeHtml(issueDate)}</div>
      </td>
    </tr>
  </table>

  <div class="box">
    <strong>Período de Pago:</strong> ${escapeHtml(periodLabel)}
  </div>

  <table>
    <tr>
      <th colspan="3">Datos del Trabajador</th>
    </tr>
    <tr>
      <td style="padding:6px 8px;border:1px solid #cbd5e1;"><strong>Trabajador:</strong><br/>${escapeHtml(employeeName)}</td>
      <td style="padding:6px 8px;border:1px solid #cbd5e1;"><strong>Cédula de Identidad:</strong><br/>${escapeHtml(employeeIdNumber)}</td>
      <td style="padding:6px 8px;border:1px solid #cbd5e1;"><strong>Cargo:</strong><br/>${escapeHtml(position)}</td>
    </tr>
    <tr>
      <td style="padding:6px 8px;border:1px solid #cbd5e1;"><strong>Fecha de Ingreso:</strong><br/>${escapeHtml(hireDate || 'No registrada')}</td>
      <td style="padding:6px 8px;border:1px solid #cbd5e1;" colspan="2"><strong>Salario Base Mensual (Normal):</strong><br/>Bs. ${formatMoneyVES(monthlySalaryVES)}</td>
    </tr>
  </table>

  <table>
    <tr>
      <td style="width:50%;vertical-align:top;border:none;padding:0 6px 0 0;">
        <table>
          <tr><th colspan="2" style="color:#065f46;">Asignaciones</th></tr>
          ${earningsRows}
          <tr>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;font-weight:bold;background:#f8fafc;">Total Asignaciones</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-weight:bold;background:#f8fafc;font-family:Consolas,monospace;">Bs. ${formatMoneyVES(totalEarningsVES)}</td>
          </tr>
        </table>
      </td>
      <td style="width:50%;vertical-align:top;border:none;padding:0 0 0 6px;">
        <table>
          <tr><th colspan="2" style="color:#991b1b;">Deducciones Legales</th></tr>
          ${deductionRows}
          <tr>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;font-weight:bold;background:#f8fafc;">Total Deducciones</td>
            <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-weight:bold;color:#b91c1c;background:#f8fafc;font-family:Consolas,monospace;">-Bs. ${formatMoneyVES(totalDeductionsVES)}</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  <div class="net-box">
    <table style="border:none;margin:0;">
      <tr>
        <td style="border:none;padding:0;">
          <strong style="color:#065f46;font-size:11pt;text-transform:uppercase;">Neto a Pagar</strong>
          ${notes ? `<div class="muted">${escapeHtml(notes)}</div>` : ''}
        </td>
        <td style="border:none;padding:0;text-align:right;">
          <div style="font-size:15pt;font-weight:bold;color:#065f46;font-family:Consolas,monospace;">Bs. ${formatMoneyVES(netPayVES)}</div>
          <div class="muted" style="font-family:Consolas,monospace;">${
            usdEq
              ? `Equivalente: $${usdEq} USD (Tasa BCV: Bs. ${formatMoneyVES(bcvRate)})`
              : 'Sin tasa BCV registrada para equivalente USD'
          }</div>
        </td>
      </tr>
    </table>
  </div>

  <p class="muted" style="margin-top:14px;font-style:italic;">
    Recibí conforme la cantidad neta indicada en el presente comprobante, de conformidad con lo establecido en el Art. 106 de la LOTTT.
  </p>

  <table style="border:none;margin-top:36px;">
    <tr>
      <td style="border:none;width:36%;text-align:center;vertical-align:bottom;">
        <div style="border-top:1px solid #334155;padding-top:4px;font-size:9.5pt;">
          <strong>Firma del Trabajador</strong><br/>${escapeHtml(employeeName)}<br/>C.I. ${escapeHtml(employeeIdNumber)}
        </div>
      </td>
      <td style="border:1px dashed #64748b;width:14%;height:70px;text-align:center;vertical-align:bottom;font-size:8pt;color:#64748b;padding:4px;">
        Huella Dactilar
      </td>
      <td style="border:none;width:34%;text-align:center;vertical-align:bottom;padding-left:14px;">
        <div style="border-top:1px solid #334155;padding-top:4px;font-size:9.5pt;">
          <strong>Por la Empresa / Patrono</strong><br/>${escapeHtml(company.name)}<br/>Firma Autorizada
        </div>
      </td>
      <td style="border:1px dashed #64748b;width:16%;height:70px;text-align:center;vertical-align:middle;font-size:8pt;color:#64748b;padding:4px;">
        Sello de la Empresa
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob(['\ufeff' + html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName.endsWith('.doc') ? fileName : `${fileName}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
