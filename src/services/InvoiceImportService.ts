/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { FiscalInvoice, InvoiceImportBatch } from '../types/accounting';
import { BcvRateService } from './BcvRateService';
import { NEW_INVOICING_REGIME_EFFECTIVE_DATE } from '../utils/seniatNorms';

export interface RawParsedInvoiceRow {
  rowIndex: number;
  operationDate: string;
  book: 'VENTAS' | 'COMPRAS';
  series: string;
  invoiceNumber: string;
  controlNumber: string;
  partyRif: string;
  partyName: string;
  baseGeneral: number;
  vatRate: number; // 16, 8, etc.
  exemptAmount: number;
  vatGeneral: number;
  vatRetained: number;
  currency: 'VES' | 'USD';
  exchangeRateProvided?: number;
  invoicingMethodUsed: string;
  totalWithVat: number;

  // Rate & foreign currency conversion tracking
  rateUsed: number;
  rateSourceUsed: 'AUTO' | 'MANUAL';
  rateDateUsed: string;
  isCustomRateFromFile: boolean;
  convertedTotalVES: number;
  originalAmountUSD?: number;
  
  // Validation flags & errors
  hasErrors: boolean;
  errorMessages: string[];
  hasWarnings: boolean;
  warningMessages: string[];
  isDuplicate: boolean;
  duplicateAction: 'skip' | 'replace';
  existingInvoiceId?: string;
}

export interface ImportValidationSummary {
  totalRows: number;
  validRows: number;
  errorRows: number;
  warningRows: number;
  duplicateRows: number;
  totalBaseVES: number;
  totalVatVES: number;
  totalWithVatVES: number;
}

const STORAGE_MAP_PREFIX = 'contabilidad_facil_colmap_';

/**
 * Fecha límite de entrada en vigencia del nuevo régimen de facturación (Providencia SNAT/2026/00093, Gaceta 43.484).
 * 180 días de vacatio legis a partir del 21 de octubre de 2026 = 19 de abril de 2027.
 * Facturas fechadas a partir del 19 de abril de 2027 con "Forma Libre / papel" son no vigentes.
 */
export const DIGITAL_INVOICING_ENFORCEMENT_DATE = NEW_INVOICING_REGIME_EFFECTIVE_DATE;

export class InvoiceImportService {
  /**
   * Genera y descarga la plantilla oficial de importación en formato .xlsx o .csv
   */
  static downloadTemplate(format: 'xlsx' | 'csv' = 'xlsx') {
    const headers = [
      'fecha',
      'tipo',
      'serie',
      'numero_factura',
      'numero_control',
      'rif_tercero',
      'nombre_tercero',
      'base_imponible',
      'alicuota',
      'exento',
      'iva',
      'retencion_iva',
      'moneda',
      'tasa_cambio',
      'medio_emision',
    ];

    const sampleRows = [
      {
        fecha: '2026-10-05',
        tipo: 'venta',
        serie: 'A',
        numero_factura: 'FAC-000101',
        numero_control: '00-000501',
        rif_tercero: 'J-31456789-0',
        nombre_tercero: 'Distribuidora Los Andes, C.A.',
        base_imponible: '1.500,00',
        alicuota: '16%',
        exento: '0,00',
        iva: '240,00',
        retencion_iva: '180,00',
        moneda: 'VES',
        tasa_cambio: '',
        medio_emision: 'proveedor_tecnologico',
      },
      {
        fecha: '2026-10-12',
        tipo: 'venta',
        serie: 'B',
        numero_factura: 'FAC-000102',
        numero_control: '00-000502',
        rif_tercero: 'V-18492011-5',
        nombre_tercero: 'Carlos Eduardo Pérez',
        base_imponible: '50,00',
        alicuota: '16%',
        exento: '0,00',
        iva: '8,00',
        retencion_iva: '0,00',
        moneda: 'USD',
        tasa_cambio: '866,50',
        medio_emision: 'portal_app_seniat',
      },
      {
        fecha: '2026-10-18',
        tipo: 'compra',
        serie: '01',
        numero_factura: '004921',
        numero_control: '00-009842',
        rif_tercero: 'J-40918234-7',
        nombre_tercero: 'Papelería y Suministros Capital, S.A.',
        base_imponible: '850,00',
        alicuota: '16%',
        exento: '50,00',
        iva: '136,00',
        retencion_iva: '102,00',
        moneda: 'VES',
        tasa_cambio: '',
        medio_emision: 'maquina_fiscal',
      },
    ];

    if (format === 'csv') {
      const csvLines = [
        headers.join(';'),
        ...sampleRows.map((r) =>
          [
            r.fecha,
            r.tipo,
            r.serie,
            r.numero_factura,
            r.numero_control,
            r.rif_tercero,
            `"${r.nombre_tercero}"`,
            r.base_imponible,
            r.alicuota,
            r.exento,
            r.iva,
            r.retencion_iva,
            r.moneda,
            r.tasa_cambio,
            r.medio_emision,
          ].join(';')
        ),
      ];

      const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + csvLines.join('\n');
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement('a');
      link.setAttribute('href', encodedUri);
      link.setAttribute('download', 'Plantilla_Importar_Facturas_Contabilidad_Facil.csv');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } else {
      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(sampleRows, { header: headers });

      // Column widths
      ws['!cols'] = [
        { wch: 12 }, // fecha
        { wch: 8 },  // tipo
        { wch: 8 },  // serie
        { wch: 16 }, // numero_factura
        { wch: 16 }, // numero_control
        { wch: 16 }, // rif_tercero
        { wch: 35 }, // nombre_tercero
        { wch: 15 }, // base_imponible
        { wch: 10 }, // alicuota
        { wch: 12 }, // exento
        { wch: 12 }, // iva
        { wch: 14 }, // retencion_iva
        { wch: 10 }, // moneda
        { wch: 14 }, // tasa_cambio
        { wch: 22 }, // medio_emision
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Facturas');
      XLSX.writeFile(wb, 'Plantilla_Importar_Facturas_Contabilidad_Facil.xlsx');
    }
  }

  /**
   * REGLA DE LECTURA 2.a:
   * El formato venezolano usa punto para miles y coma para decimales (ej. 1.250,75).
   * Interpreta montos y detecta celdas ambiguas.
   */
  static parseVenezuelanAmount(val: any): { amount: number; isAmbiguous: boolean; warning?: string } {
    if (typeof val === 'number') {
      if (isNaN(val)) return { amount: 0, isAmbiguous: false };
      return { amount: Math.round(val * 100) / 100, isAmbiguous: false };
    }

    if (!val) return { amount: 0, isAmbiguous: false };

    let str = String(val).replace(/Bs\.?|\$|VES|USD|€|EUR/gi, '').trim();
    if (!str) return { amount: 0, isAmbiguous: false };

    let isAmbiguous = false;
    let warning: string | undefined;

    // Both dots and commas present
    if (str.includes('.') && str.includes(',')) {
      const dotIdx = str.lastIndexOf('.');
      const commaIdx = str.lastIndexOf(',');
      if (dotIdx < commaIdx) {
        // Standard Venezuelan: 1.500,50 -> remove dots, replace comma with dot
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        // American style: 1,500.50 -> remove commas
        str = str.replace(/,/g, '');
        isAmbiguous = true;
        warning = 'Monto en formato internacional (1,500.00) adaptado.';
      }
    } else if (str.includes(',')) {
      // Only commas: 1500,50 or 1,500,000 (multiple commas)
      const parts = str.split(',');
      if (parts.length > 2) {
        // Multiple commas: 1,500,000
        str = str.replace(/,/g, '');
        isAmbiguous = true;
        warning = 'Múltiples comas interpretadas como separadores de miles.';
      } else {
        // Standard Venezuelan comma decimal: 1500,50
        str = str.replace(',', '.');
      }
    } else if (str.includes('.')) {
      // Only dots: could be 1.500 (thousands) or 1500.50 (decimal)
      const parts = str.split('.');
      if (parts.length > 2) {
        // Multiple dots: 1.500.000 -> thousands
        str = str.replace(/\./g, '');
      } else if (parts.length === 2) {
        const decimalsOrThousands = parts[1];
        if (decimalsOrThousands.length === 3) {
          // Exactly 3 digits after single dot (e.g. 1.500 or 10.000) -> In VE usually 1500 Bs.
          str = str.replace('.', '');
          isAmbiguous = true;
          warning = `Monto con punto seguido de 3 dígitos (${val}) interpretado como separador de miles.`;
        } else {
          // 2 digits or 1 digit: 1500.50 -> standard float
        }
      }
    }

    const num = parseFloat(str);
    if (isNaN(num)) {
      return { amount: 0, isAmbiguous: true, warning: `No se pudo convertir "${val}" a un monto válido.` };
    }

    return {
      amount: Math.round(num * 100) / 100,
      isAmbiguous,
      warning,
    };
  }

  /**
   * REGLA DE LECTURA 2.b:
   * NUNCA tomar un RIF, una cédula, un número de factura o un número de control como si fuera un monto.
   * Limpia y estandariza los identificadores como strings alfanuméricos estrictos.
   */
  static cleanIdentifier(val: any): string {
    if (val === undefined || val === null) return '';
    const str = String(val).trim();
    // Do NOT parse as float or strip leading zeroes from invoice/control numbers!
    return str;
  }

  /**
   * Normaliza y valida formato de RIF venezolano:
   * J-12345678-9, V-12345678-9, E-12345678-9, G-12345678-9, P-12345678-9
   */
  static normalizeRif(val: any): { rif: string; isValid: boolean } {
    const raw = String(val || '').trim().toUpperCase().replace(/[\s\.]/g, '');
    if (!raw) return { rif: '', isValid: false };

    // Format like V123456789 or J-12345678-9
    const match = raw.match(/^([VJEGP])[-]?(\d{6,9})[-]?(\d{1})?$/i);
    if (match) {
      const type = match[1].toUpperCase();
      const num = match[2];
      const digit = match[3] || '0';
      return { rif: `${type}-${num}-${digit}`, isValid: true };
    }

    // Bare numbers with at least 6 digits without prefix
    if (/^\d{6,10}$/.test(raw)) {
      return { rif: `J-${raw}-0`, isValid: false };
    }

    return { rif: raw, isValid: false };
  }

  /**
   * Normaliza fecha a YYYY-MM-DD y valida si es una fecha realista
   */
  static parseAndValidateDate(val: any): { date: string; isValid: boolean } {
    if (!val) {
      return { date: new Date().toISOString().split('T')[0], isValid: false };
    }

    // Excel serial number
    if (typeof val === 'number') {
      const d = new Date((val - (25567 + 2)) * 86400 * 1000);
      if (!isNaN(d.getTime())) {
        const y = d.getUTCFullYear();
        const m = String(d.getUTCMonth() + 1).padStart(2, '0');
        const day = String(d.getUTCDate()).padStart(2, '0');
        const isValid = y >= 2000 && y <= 2099;
        return { date: `${y}-${m}-${day}`, isValid };
      }
    }

    const str = String(val).trim();

    // Check DD/MM/YYYY or DD-MM-YYYY
    const dmy = str.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (dmy) {
      const day = parseInt(dmy[1], 10);
      const month = parseInt(dmy[2], 10);
      const year = parseInt(dmy[3], 10);
      const isValid =
        year >= 2000 &&
        year <= 2099 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31;
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        isValid,
      };
    }

    // Check YYYY-MM-DD
    const ymd = str.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})$/);
    if (ymd) {
      const year = parseInt(ymd[1], 10);
      const month = parseInt(ymd[2], 10);
      const day = parseInt(ymd[3], 10);
      const isValid =
        year >= 2000 &&
        year <= 2099 &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31;
      return {
        date: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
        isValid,
      };
    }

    const parsed = Date.parse(str);
    if (!isNaN(parsed)) {
      const d = new Date(parsed);
      const y = d.getFullYear();
      const isValid = y >= 2000 && y <= 2099;
      return { date: d.toISOString().split('T')[0], isValid };
    }

    return { date: str, isValid: false };
  }

  /**
   * Normaliza medio de emisión a estándar venezolano
   */
  static normalizeInvoicingMethod(val: any, defaultMethod: string = 'portal_app_seniat'): string {
    const s = String(val || '').toLowerCase().trim();
    if (s.includes('app') || s.includes('portal') || s.includes('seniat')) {
      return 'portal_app_seniat';
    }
    if (s.includes('digital') || s.includes('proveedor') || s.includes('tecnologico') || s.includes('imprenta')) {
      return 'proveedor_tecnologico';
    }
    if (s.includes('maquina') || s.includes('fiscal') || s.includes('impresora')) {
      return 'maquina_fiscal';
    }
    if (s.includes('libre') || s.includes('manual') || s.includes('papel') || s.includes('forma')) {
      return 'forma_libre';
    }
    return defaultMethod || 'portal_app_seniat';
  }

  /**
   * REGLA 3.c:
   * Verifica vigencia del medio de emisión según fecha de la operación
   */
  static checkEmissionMethodCompliance(date: string, method: string): { compliant: boolean; warning?: string } {
    if (date >= DIGITAL_INVOICING_ENFORCEMENT_DATE && method === 'forma_libre') {
      return {
        compliant: false,
        warning: `Medio no vigente: A partir del 19 de abril de 2027 (entrada en vigencia de la Providencia SNAT/2026/00093, Gaceta 43.484), las "Formas Libres" en papel no están autorizadas. Los medios autorizados son: App o Portal SENIAT, Proveedor Tecnológico o Máquina Fiscal.`,
      };
    }
    return { compliant: true };
  }

  /**
   * Valida una fila completa y detecta problemas marcados en rojo
   */
  static validateAndEnrichRow(
    raw: {
      rowIndex: number;
      fecha: any;
      tipo: any;
      serie: any;
      factura: any;
      control: any;
      rif: any;
      nombre: any;
      base: any;
      alicuota: any;
      exento: any;
      iva: any;
      retencion: any;
      moneda: any;
      tasa_cambio: any;
      medio: any;
      total?: any;
    },
    defaultBook: 'VENTAS' | 'COMPRAS',
    existingInvoices: FiscalInvoice[],
    defaultMethod: string = 'portal_app_seniat'
  ): RawParsedInvoiceRow {
    const errorMessages: string[] = [];
    const warningMessages: string[] = [];

    // 1. Date
    const { date, isValid: isDateValid } = this.parseAndValidateDate(raw.fecha);
    if (!isDateValid) {
      errorMessages.push(`Fecha imposible o inválida ("${raw.fecha}"). Debe ser formato AAAA-MM-DD o DD/MM/AAAA.`);
    }

    // 2. Book type
    let book: 'VENTAS' | 'COMPRAS' = defaultBook;
    const rawType = String(raw.tipo || '').toLowerCase();
    if (rawType.includes('compra')) {
      book = 'COMPRAS';
    } else if (rawType.includes('venta')) {
      book = 'VENTAS';
    }

    // 3. Identifiers
    const series = this.cleanIdentifier(raw.serie || 'A').toUpperCase() || 'A';
    const invoiceNumber = this.cleanIdentifier(raw.factura || '');
    const controlNumber = this.cleanIdentifier(raw.control || '');
    if (!invoiceNumber) {
      errorMessages.push('Falta el número de factura.');
    }

    // 4. RIF y Nombre
    const { rif, isValid: isRifValid } = this.normalizeRif(raw.rif);
    if (!isRifValid) {
      errorMessages.push(`RIF con formato inválido ("${raw.rif}"). Debe iniciar con V, J, E, G o P seguido de números.`);
    }

    const partyName = String(raw.nombre || '').trim() || (isRifValid ? `Contribuyente ${rif}` : 'Sin Nombre');

    // 5. Currency & Rates
    const rawCurr = String(raw.moneda || 'VES').toUpperCase().trim();
    const isUSD = rawCurr.includes('USD') || rawCurr.includes('$') || rawCurr.includes('DOL');
    const currency: 'VES' | 'USD' = isUSD ? 'USD' : 'VES';

    const { amount: rateProvided, isAmbiguous: rateAmbiguous } = this.parseVenezuelanAmount(raw.tasa_cambio);
    if (rateAmbiguous) {
      warningMessages.push('Tasa de cambio con formato ambiguo.');
    }

    // 6. Tax Amounts
    const { amount: parsedBase, warning: wBase } = this.parseVenezuelanAmount(raw.base);
    const { amount: parsedExempt, warning: wExempt } = this.parseVenezuelanAmount(raw.exento);
    const { amount: parsedVat, warning: wVat } = this.parseVenezuelanAmount(raw.iva);
    const { amount: parsedRet, warning: wRet } = this.parseVenezuelanAmount(raw.retencion);
    const { amount: parsedTotal, warning: wTotal } = this.parseVenezuelanAmount(raw.total);

    if (wBase) warningMessages.push(`Base: ${wBase}`);
    if (wExempt) warningMessages.push(`Exento: ${wExempt}`);
    if (wVat) warningMessages.push(`IVA: ${wVat}`);
    if (wRet) warningMessages.push(`Retención: ${wRet}`);
    if (wTotal) warningMessages.push(`Total: ${wTotal}`);

    // Compute expected total and reconcile
    let finalBase = parsedBase;
    let finalExempt = parsedExempt;
    let finalVat = parsedVat;
    let finalTotal = parsedTotal;

    // If total provided but base & iva are zero, derive 16% VAT
    if (finalTotal > 0 && finalBase === 0 && finalVat === 0) {
      const netTaxable = Math.max(0, finalTotal - finalExempt);
      finalBase = Math.round((netTaxable / 1.16) * 100) / 100;
      finalVat = Math.round((netTaxable - finalBase) * 100) / 100;
    } else if (finalTotal === 0 && (finalBase > 0 || finalExempt > 0)) {
      finalTotal = Math.round((finalBase + finalVat + finalExempt) * 100) / 100;
    }

    // Check for zero amount
    if (finalTotal <= 0 && finalBase <= 0 && finalExempt <= 0) {
      errorMessages.push('Monto total en cero o vacío.');
    }

    // Check balance: total vs base + vat + exempt
    const expectedTotal = Math.round((finalBase + finalVat + finalExempt) * 100) / 100;
    const diff = Math.abs(finalTotal - expectedTotal);
    if (diff > 0.10 && finalTotal > 0) {
      errorMessages.push(
        `Total (Bs. ${finalTotal.toFixed(2)}) no cuadra con Base + IVA + Exento (Bs. ${expectedTotal.toFixed(2)}). Diferencia: Bs. ${diff.toFixed(2)}`
      );
    }

    // Invoicing method
    const invoicingMethodUsed = this.normalizeInvoicingMethod(raw.medio, defaultMethod);
    const compliance = this.checkEmissionMethodCompliance(date, invoicingMethodUsed);
    if (!compliance.compliant && compliance.warning) {
      warningMessages.push(compliance.warning);
    }

    // Duplicate detection: same series, invoice number, and party RIF
    const isDuplicate = existingInvoices.some(
      (ex) =>
        ex.book === book &&
        ex.series.toUpperCase() === series.toUpperCase() &&
        ex.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase() &&
        ex.partyRif.replace(/[\-\.]/g, '').toUpperCase() === rif.replace(/[\-\.]/g, '').toUpperCase()
    );

    let existingInvoiceId: string | undefined;
    if (isDuplicate) {
      const matched = existingInvoices.find(
        (ex) =>
          ex.book === book &&
          ex.series.toUpperCase() === series.toUpperCase() &&
          ex.invoiceNumber.toLowerCase() === invoiceNumber.toLowerCase() &&
          ex.partyRif.replace(/[\-\.]/g, '').toUpperCase() === rif.replace(/[\-\.]/g, '').toUpperCase()
      );
      existingInvoiceId = matched?.id;
    }

    // 7. Rate & Currency Conversion
    let rateUsed = 1;
    let rateSourceUsed: 'AUTO' | 'MANUAL' = 'AUTO';
    let rateDateUsed = date;
    let isCustomRateFromFile = false;

    if (rateProvided > 0) {
      rateUsed = rateProvided;
      rateSourceUsed = 'MANUAL';
      isCustomRateFromFile = true;
    } else {
      const lookup = BcvRateService.getRateForDate(date);
      rateUsed = lookup.rate;
      rateSourceUsed = lookup.source;
      rateDateUsed = lookup.date;
      isCustomRateFromFile = false;
      if (!lookup.hasRate) {
        warningMessages.push(`Sin tasa BCV registrada para la fecha ${date}. Se requiere tasa manual.`);
      }
    }

    let convertedTotalVES = finalTotal;
    let originalAmountUSD: number | undefined;

    if (currency === 'USD') {
      originalAmountUSD = finalTotal;
      convertedTotalVES = Math.round(finalTotal * rateUsed * 100) / 100;
    } else {
      convertedTotalVES = finalTotal;
      originalAmountUSD = rateUsed > 0 ? Math.round((finalTotal / rateUsed) * 100) / 100 : undefined;
    }

    return {
      rowIndex: raw.rowIndex,
      operationDate: date,
      book,
      series,
      invoiceNumber,
      controlNumber: controlNumber || '00-000000',
      partyRif: rif,
      partyName,
      baseGeneral: finalBase,
      vatRate: 16,
      exemptAmount: finalExempt,
      vatGeneral: finalVat,
      vatRetained: parsedRet,
      currency,
      exchangeRateProvided: rateProvided > 0 ? rateProvided : undefined,
      invoicingMethodUsed,
      totalWithVat: finalTotal,
      rateUsed,
      rateSourceUsed,
      rateDateUsed,
      isCustomRateFromFile,
      convertedTotalVES,
      originalAmountUSD,
      hasErrors: errorMessages.length > 0,
      errorMessages,
      hasWarnings: warningMessages.length > 0,
      warningMessages,
      isDuplicate,
      duplicateAction: 'skip',
      existingInvoiceId,
    };
  }

  /**
   * Convierte la fila procesada a una FiscalInvoice lista para guardar
   */
  static convertRowToFiscalInvoice(
    row: RawParsedInvoiceRow,
    companyId: string,
    batchId: string,
    operationNumber: number
  ): FiscalInvoice {
    // Determine BCV rate
    let finalRate = 1;
    let rateDate = row.operationDate;
    let rateSource: 'AUTO' | 'MANUAL' = 'AUTO';
    let rateNotes = 'Tasa oficial BCV de la fecha de la operación';

    if (row.exchangeRateProvided && row.exchangeRateProvided > 0) {
      finalRate = row.exchangeRateProvided;
      rateSource = 'MANUAL';
      rateNotes = 'Tasa manual indicada en el archivo importado';
    } else {
      const lookup = BcvRateService.getRateForDate(row.operationDate);
      finalRate = lookup.rate;
      rateDate = lookup.date;
      rateSource = lookup.source;
      rateNotes = lookup.notes || 'Tasa oficial BCV de la fecha de la operación';
    }

    let totalVES = row.totalWithVat;
    let baseVES = row.baseGeneral;
    let exemptVES = row.exemptAmount;
    let vatVES = row.vatGeneral;
    let retVES = row.vatRetained;
    let usdReference = 0;

    if (row.currency === 'USD') {
      // Input was in USD -> convert to VES
      const factor = finalRate;
      usdReference = row.totalWithVat;
      totalVES = Math.round(row.totalWithVat * factor * 100) / 100;
      baseVES = Math.round(row.baseGeneral * factor * 100) / 100;
      exemptVES = Math.round(row.exemptAmount * factor * 100) / 100;
      vatVES = Math.round(row.vatGeneral * factor * 100) / 100;
      retVES = Math.round(row.vatRetained * factor * 100) / 100;
    } else {
      // Input was in VES -> compute USD reference
      usdReference = finalRate > 0 ? Math.round((totalVES / finalRate) * 100) / 100 : 0;
    }

    return {
      id: row.existingInvoiceId && row.duplicateAction === 'replace'
        ? row.existingInvoiceId
        : `inv-imp-${Date.now().toString(36)}-${Math.random().toString(36).substr(2, 5)}`,
      companyId,
      book: row.book,
      operationNumber,
      operationDate: row.operationDate,
      invoiceNumber: row.invoiceNumber,
      controlNumber: row.controlNumber,
      series: row.series,
      documentType: 'Factura',
      partyRif: row.partyRif,
      partyName: row.partyName,
      partyType: 'Contribuyente',
      invoicingMethodUsed: row.invoicingMethodUsed,
      totalWithVat: totalVES,
      exemptAmount: exemptVES,
      baseGeneral: baseVES,
      vatGeneral: vatVES,
      baseReduced: 0,
      vatReduced: 0,
      baseAdditional: 0,
      vatAdditional: 0,
      igtfAmount: 0,
      vatRetained: retVES,
      retentionVoucherNumber: retVES > 0 ? `RET-${row.invoiceNumber}` : '',
      usdReferenceAmount: usdReference,
      bcvRate: finalRate,
      bcvRateDate: rateDate,
      bcvRateSource: rateSource,
      bcvRateNotes: rateNotes,
      importBatchId: batchId,
      notes:
        row.currency === 'USD'
          ? rateSource === 'MANUAL'
            ? `Importada desde archivo el ${new Date().toLocaleDateString('es-VE')} • Operación en USD con tasa manual del archivo (Bs. ${finalRate.toFixed(2)})`
            : `Importada desde archivo el ${new Date().toLocaleDateString('es-VE')} • Operación en USD convertida a tasa oficial BCV (${rateDate}: Bs. ${finalRate.toFixed(4)})`
          : rateSource === 'MANUAL'
          ? `Importada desde archivo el ${new Date().toLocaleDateString('es-VE')} • Tasa manual de archivo (Bs. ${finalRate.toFixed(2)})`
          : `Importada desde archivo el ${new Date().toLocaleDateString('es-VE')}`,
    };
  }

  /**
   * Persistencia del mapeo de columnas del usuario en localStorage
   */
  static saveSavedMapping(target: string, mapping: Record<string, string>) {
    try {
      localStorage.setItem(`${STORAGE_MAP_PREFIX}${target}`, JSON.stringify(mapping));
    } catch (e) {
      console.warn('Could not save column mapping to localStorage', e);
    }
  }

  static getSavedMapping(target: string): Record<string, string> | null {
    try {
      const data = localStorage.getItem(`${STORAGE_MAP_PREFIX}${target}`);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  }
}
