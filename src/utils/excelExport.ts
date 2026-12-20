/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import {
  Company,
  FiscalInvoice,
  JournalEntry,
  InventoryItem,
} from '../types/accounting';
import { standardChartOfAccounts } from '../data/chartOfAccounts';
import { CashFlowStatementResult } from './cashFlowEngine';
import { SmartAuditReport } from './auditEngine';
import { getMonthEndDateStr, round2Safe, safeFiscalPeriod } from './safeMath';

// Helper to save workbook file in browser
export function downloadWorkbook(wb: XLSX.WorkBook, fileName: string) {
  XLSX.writeFile(wb, fileName);
}

// 1. Export Libro de Ventas o Compras in official SENIAT Providencia 0071 format
export function exportFiscalBookToExcel(
  company: Company,
  invoices: FiscalInvoice[],
  bookType: 'VENTAS' | 'COMPRAS',
  bcvRate: number
) {
  const isVentas = bookType === 'VENTAS';
  const partyHeader = isVentas ? 'Nombre o Razón Social del Comprador' : 'Nombre o Razón Social del Proveedor';
  const rifHeader = isVentas ? 'RIF del Comprador' : 'RIF del Proveedor';
  const title = `LIBRO DE ${isVentas ? 'VENTAS' : 'COMPRAS'} FISCAL - PROVIDENCIA 0071`;

  // Header rows
  const aoaData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  PERÍODO FISCAL: ${company.fiscalPeriod}`],
    [title],
    [`Tasa Oficial BCV de Referencia: Bs. ${bcvRate.toFixed(2)}/USD  |  Moneda Legal: Bolívares (Bs.)`],
    [], // Blank line
    [
      'N° Op.',
      'Fecha',
      rifHeader,
      partyHeader,
      'N° Factura',
      'N° Control',
      'Serie',
      'Tipo Doc.',
      'Total Factura con IVA (Bs.)',
      'Ventas/Compras Exentas (Bs.)',
      'Base Imponible 16% (Bs.)',
      'Impuesto IVA 16% (Bs.)',
      'Base Imponible 8% (Bs.)',
      'Impuesto IVA 8% (Bs.)',
      'Base Imponible 31% (Bs.)',
      'Impuesto IVA 31% (Bs.)',
      'IVA Retenido (Bs.)',
      'N° Comprobante Retención',
      'Ref. USD (@BCV)',
    ],
  ];

  let totWithVat = 0;
  let totExempt = 0;
  let totBase16 = 0;
  let totVat16 = 0;
  let totBase8 = 0;
  let totVat8 = 0;
  let totBase31 = 0;
  let totVat31 = 0;
  let totRet = 0;
  let totUsd = 0;

  invoices.forEach((inv, idx) => {
    totWithVat += inv.totalWithVat || 0;
    totExempt += inv.exemptAmount || 0;
    totBase16 += inv.baseGeneral || 0;
    totVat16 += inv.vatGeneral || 0;
    totBase8 += inv.baseReduced || 0;
    totVat8 += inv.vatReduced || 0;
    totBase31 += inv.baseAdditional || 0;
    totVat31 += inv.vatAdditional || 0;
    totRet += inv.vatRetained || 0;
    totUsd += inv.usdReferenceAmount || 0;

    aoaData.push([
      idx + 1,
      inv.operationDate,
      inv.partyRif,
      inv.partyName,
      inv.invoiceNumber,
      inv.controlNumber,
      inv.series || 'A',
      inv.documentType || 'Factura',
      inv.totalWithVat,
      inv.exemptAmount,
      inv.baseGeneral,
      inv.vatGeneral,
      inv.baseReduced,
      inv.vatReduced,
      inv.baseAdditional,
      inv.vatAdditional,
      inv.vatRetained || 0,
      inv.retentionVoucherNumber || '',
      inv.usdReferenceAmount || 0,
    ]);
  });

  // Summary Row
  aoaData.push([
    'TOTALES:',
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    totWithVat,
    totExempt,
    totBase16,
    totVat16,
    totBase8,
    totVat8,
    totBase31,
    totVat31,
    totRet,
    '',
    totUsd,
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoaData);

  // Set column widths
  ws['!cols'] = [
    { wch: 8 },  // Op
    { wch: 12 }, // Fecha
    { wch: 15 }, // RIF
    { wch: 32 }, // Nombre
    { wch: 16 }, // Factura
    { wch: 16 }, // Control
    { wch: 8 },  // Serie
    { wch: 12 }, // Tipo
    { wch: 18 }, // Total con IVA
    { wch: 16 }, // Exento
    { wch: 16 }, // Base 16
    { wch: 16 }, // IVA 16
    { wch: 14 }, // Base 8
    { wch: 14 }, // IVA 8
    { wch: 14 }, // Base 31
    { wch: 14 }, // IVA 31
    { wch: 16 }, // Retenido
    { wch: 20 }, // Comprobante
    { wch: 14 }, // Ref USD
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, `Libro_${isVentas ? 'Ventas' : 'Compras'}`);

  const fileName = `Libro_${isVentas ? 'Ventas' : 'Compras'}_${company.rif}_${company.fiscalPeriod}.xlsx`;
  downloadWorkbook(wb, fileName);
}

// 2. Export Libro Diario to Excel
export function exportJournalToExcel(
  company: Company,
  entries: JournalEntry[],
  bcvRate: number
) {
  const aoaData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  PERÍODO: ${company.fiscalPeriod}`],
    ['LIBRO DIARIO GENERAL - CONTABILIDAD FÁCIL'],
    [`Moneda Legal: Bolívares (Bs.)  |  Tasa BCV: Bs. ${bcvRate.toFixed(2)}/USD`],
    [],
    [
      'Asiento N°',
      'Fecha',
      'Documento Ref.',
      'Descripción / Concepto',
      'Código Cuenta',
      'Nombre de la Cuenta Contable',
      'Debe (Bs.)',
      'Haber (Bs.)',
      'Memo / Explicación',
    ],
  ];

  let totalDebe = 0;
  let totalHaber = 0;

  entries.forEach((e) => {
    e.lines.forEach((l) => {
      totalDebe += l.debit || 0;
      totalHaber += l.credit || 0;
      aoaData.push([
        e.entryNumber,
        e.date,
        e.referenceDoc,
        e.description,
        l.accountCode,
        l.accountName,
        l.debit > 0 ? l.debit : 0,
        l.credit > 0 ? l.credit : 0,
        l.memo || '',
      ]);
    });
  });

  aoaData.push([
    'TOTALES:',
    '',
    '',
    '',
    '',
    '',
    totalDebe,
    totalHaber,
    Math.abs(totalDebe - totalHaber) < 0.05 ? 'CUADRADO' : 'DESCUADRE',
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoaData);
  ws['!cols'] = [
    { wch: 12 }, // Asiento
    { wch: 12 }, // Fecha
    { wch: 18 }, // Doc Ref
    { wch: 35 }, // Descripcion
    { wch: 14 }, // Codigo
    { wch: 38 }, // Nombre Cuenta
    { wch: 16 }, // Debe
    { wch: 16 }, // Haber
    { wch: 30 }, // Memo
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Libro_Diario');

  downloadWorkbook(wb, `Libro_Diario_${company.rif}_${company.fiscalPeriod}.xlsx`);
}

// 3. Export Balance de Comprobación to Excel
export function exportTrialBalanceToExcel(
  company: Company,
  journalEntries: JournalEntry[],
  inventoryItems: InventoryItem[]
) {
  // Aggregate accounts
  const map = new Map<string, { code: string; name: string; debit: number; credit: number }>();
  standardChartOfAccounts.forEach((acc) => {
    map.set(acc.code, { code: acc.code, name: acc.name, debit: 0, credit: 0 });
  });

  journalEntries.forEach((entry) => {
    entry.lines.forEach((line) => {
      const existing = map.get(line.accountCode);
      if (existing) {
        existing.debit += line.debit;
        existing.credit += line.credit;
      } else {
        map.set(line.accountCode, {
          code: line.accountCode,
          name: line.accountName,
          debit: line.debit,
          credit: line.credit,
        });
      }
    });
  });

  // Preserve exact double-entry integrity from journal entries (do not inject one-sided Kardex overrides)
  const list = Array.from(map.values())
    .map((a) => ({
      ...a,
      debit: round2Safe(a.debit),
      credit: round2Safe(a.credit),
    }))
    .filter((a) => a.debit > 0 || a.credit > 0)
    .sort((a, b) => a.code.localeCompare(b.code));

  const aoaData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  PERÍODO: ${company.fiscalPeriod}`],
    ['BALANCE DE COMPROBACIÓN DE SUMAS Y SALDOS'],
    ['Normas VEN-NIF PYME  |  Moneda: Bolívares (Bs.)'],
    [],
    [
      'Código de Cuenta',
      'Nombre de la Cuenta Contable',
      'Suma Debe (Bs.)',
      'Suma Haber (Bs.)',
      'Saldo Deudor (Bs.)',
      'Saldo Acreedor (Bs.)',
    ],
  ];

  let sumD = 0;
  let sumH = 0;
  let sumDeudor = 0;
  let sumAcreedor = 0;

  list.forEach((acc) => {
    const net = acc.debit - acc.credit;
    const deudor = net > 0 ? net : 0;
    const acreedor = net < 0 ? Math.abs(net) : 0;

    sumD += acc.debit;
    sumH += acc.credit;
    sumDeudor += deudor;
    sumAcreedor += acreedor;

    aoaData.push([
      acc.code,
      acc.name,
      acc.debit,
      acc.credit,
      deudor,
      acreedor,
    ]);
  });

  aoaData.push([
    'TOTALES:',
    '',
    sumD,
    sumH,
    sumDeudor,
    sumAcreedor,
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoaData);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 45 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Balance_Comprobacion');

  downloadWorkbook(wb, `Balance_Comprobacion_${company.rif}_${company.fiscalPeriod}.xlsx`);
}

// 4. Export Estados Financieros (Balance General & Resultados) to Excel
export function exportFinancialStatementsToExcel(
  company: Company,
  journalEntries: JournalEntry[],
  inventoryItems: InventoryItem[],
  bcvRate: number
) {
  const companyEntries = (journalEntries || []).filter((e) => e && e.companyId === company.id);
  const map = new Map<string, { code: string; name: string; debit: number; credit: number }>();
  companyEntries.forEach((entry) => {
    (entry.lines || []).forEach((line) => {
      const existing = map.get(line.accountCode) || {
        code: line.accountCode,
        name: line.accountName,
        debit: 0,
        credit: 0,
      };
      existing.debit += Number(line.debit) || 0;
      existing.credit += Number(line.credit) || 0;
      map.set(line.accountCode, existing);
    });
  });

  const safeBcv = bcvRate > 0 && Number.isFinite(bcvRate) ? bcvRate : 0;
  const toUsd = (ves: number) => (safeBcv > 0 ? +(ves / safeBcv).toFixed(2) : 0);
  const parsedPeriod = safeFiscalPeriod(company.fiscalPeriod);
  const periodEndIso = getMonthEndDateStr(parsedPeriod.year, parsedPeriod.month);

  const activeAccounts = Array.from(map.values()).map((a) => {
    const debit = round2Safe(a.debit);
    const credit = round2Safe(a.credit);
    const net = round2Safe(debit - credit);
    return {
      ...a,
      debit,
      credit,
      deudor: net > 0 ? net : 0,
      acreedor: net < 0 ? Math.abs(net) : 0,
    };
  });

  // Ganancias y Perdidas
  const sales = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('4.1'))
      .reduce((s, a) => s + (a.credit - a.debit), 0)
  );
  const otherInc = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('4.2'))
      .reduce((s, a) => s + (a.credit - a.debit), 0)
  );
  const totalInc = round2Safe(sales + otherInc);

  const costSales = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('5'))
      .reduce((s, a) => s + (a.debit - a.credit), 0)
  );
  const grossProfit = round2Safe(totalInc - costSales);

  const operExp = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('6'))
      .reduce((s, a) => s + (a.debit - a.credit), 0)
  );
  const netIncome = round2Safe(grossProfit - operExp);

  // Sheet 1: Estado de Resultados
  const resData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  PERÍODO: ${company.fiscalPeriod}`],
    ['ESTADO DE RESULTADOS (GANANCIAS Y PÉRDIDAS)'],
    [
      safeBcv > 0
        ? `Moneda: Bolívares (Bs.)  |  Tasa BCV: Bs. ${safeBcv.toFixed(2)}/USD`
        : 'Moneda: Bolívares (Bs.)  |  Sin tasa BCV configurada',
    ],
    [],
    ['Rubro / Concepto', 'Monto en Bolívares (Bs.)', 'Equivalente USD'],
    ['INGRESOS POR VENTAS NETAS', totalInc, toUsd(totalInc)],
    ['  - Ventas de Mercancías Gravadas (16%)', sales, toUsd(sales)],
    ['  - Otros Ingresos / Ganancia Cambiaria', otherInc, toUsd(otherInc)],
    ['(-) COSTO DE VENTAS (MERCANCÍA VENDIDA)', costSales, toUsd(costSales)],
    ['(=) UTILIDAD BRUTA EN VENTAS', grossProfit, toUsd(grossProfit)],
    ['(-) GASTOS DE ADMINISTRACIÓN Y OPERACIÓN', operExp, toUsd(operExp)],
  ];

  activeAccounts
    .filter((a) => a.code.startsWith('6') && a.deudor > 0)
    .forEach((a) => {
      resData.push([`  - ${a.name}`, a.deudor, toUsd(a.deudor)]);
    });

  resData.push(
    [],
    ['(=) UTILIDAD NETA DEL EJERCICIO', netIncome, toUsd(netIncome)]
  );

  // Sheet 2: Balance General
  const currentAssets = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('1.1'))
      .reduce((s, a) => s + (a.debit - a.credit), 0)
  );
  const nonCurrentAssets = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('1.2'))
      .reduce((s, a) => s + (a.debit - a.credit), 0)
  );
  const totalAssets = round2Safe(currentAssets + nonCurrentAssets);

  const currentLiabilities = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('2.1'))
      .reduce((s, a) => s + (a.credit - a.debit), 0)
  );
  const nonCurrentLiabilities = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('2.2'))
      .reduce((s, a) => s + (a.credit - a.debit), 0)
  );
  const totalLiabilities = round2Safe(currentLiabilities + nonCurrentLiabilities);

  const equityRows = activeAccounts.filter((a) => a.code.startsWith('3') && (a.acreedor > 0 || a.deudor > 0));
  const baseEquity = round2Safe(
    activeAccounts
      .filter((a) => a.code.startsWith('3'))
      .reduce((s, a) => s + (a.credit - a.debit), 0)
  );
  const totalEquity = round2Safe(baseEquity + netIncome);
  const totalLiabEquity = round2Safe(totalLiabilities + totalEquity);

  const balData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  AL: ${periodEndIso}`],
    ['BALANCE GENERAL (ESTADO DE SITUACIÓN FINANCIERA)'],
    [
      safeBcv > 0
        ? `Moneda: Bolívares (Bs.)  |  Tasa BCV: Bs. ${safeBcv.toFixed(2)}/USD`
        : 'Moneda: Bolívares (Bs.)  |  Sin tasa BCV configurada',
    ],
    [],
    ['Estructura Financiera', 'Monto en Bolívares (Bs.)', 'Equivalente USD'],
    ['1. ACTIVO', '', ''],
    ['1.1 ACTIVO CORRIENTE', currentAssets, toUsd(currentAssets)],
  ];

  activeAccounts
    .filter((a) => a.code.startsWith('1.1') && (a.deudor > 0 || a.acreedor > 0))
    .forEach((a) => {
      const signed = round2Safe(a.debit - a.credit);
      balData.push([`  - ${a.name}`, signed, toUsd(signed)]);
    });

  balData.push(
    ['1.2 ACTIVO NO CORRIENTE', nonCurrentAssets, toUsd(nonCurrentAssets)],
    ['TOTAL ACTIVO', totalAssets, toUsd(totalAssets)],
    [],
    ['2. PASIVO', '', ''],
    ['2.1 PASIVO CORRIENTE (SENIAT, COMERCIALES)', currentLiabilities, toUsd(currentLiabilities)]
  );

  activeAccounts
    .filter((a) => a.code.startsWith('2.1') && (a.acreedor > 0 || a.deudor > 0))
    .forEach((a) => {
      const signed = round2Safe(a.credit - a.debit);
      balData.push([`  - ${a.name}`, signed, toUsd(signed)]);
    });

  if (nonCurrentLiabilities !== 0) {
    balData.push(['2.2 PASIVO NO CORRIENTE', nonCurrentLiabilities, toUsd(nonCurrentLiabilities)]);
    activeAccounts
      .filter((a) => a.code.startsWith('2.2') && (a.acreedor > 0 || a.deudor > 0))
      .forEach((a) => {
        const signed = round2Safe(a.credit - a.debit);
        balData.push([`  - ${a.name}`, signed, toUsd(signed)]);
      });
  }

  balData.push(
    ['TOTAL PASIVO', totalLiabilities, toUsd(totalLiabilities)],
    [],
    ['3. PATRIMONIO NETO', '', '']
  );

  if (equityRows.length > 0) {
    equityRows.forEach((a) => {
      const signed = round2Safe(a.credit - a.debit);
      balData.push([`  - ${a.name}`, signed, toUsd(signed)]);
    });
  } else {
    balData.push(['  - Capital Social Suscrito y Pagado', baseEquity, toUsd(baseEquity)]);
  }

  balData.push(
    ['  - Utilidad Neta del Ejercicio en Curso', netIncome, toUsd(netIncome)],
    ['TOTAL PATRIMONIO', totalEquity, toUsd(totalEquity)],
    [],
    ['TOTAL PASIVO + PATRIMONIO', totalLiabEquity, toUsd(totalLiabEquity)]
  );

  const wb = XLSX.utils.book_new();

  const wsBal = XLSX.utils.aoa_to_sheet(balData);
  wsBal['!cols'] = [{ wch: 45 }, { wch: 22 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsBal, 'Balance_General');

  const wsRes = XLSX.utils.aoa_to_sheet(resData);
  wsRes['!cols'] = [{ wch: 45 }, { wch: 22 }, { wch: 18 }];
  XLSX.utils.book_append_sheet(wb, wsRes, 'Ganancias_y_Perdidas');

  downloadWorkbook(wb, `Estados_Financieros_${company.rif}_${company.fiscalPeriod}.xlsx`);
}

// 5. Export Inventarios to Excel
export function exportInventoryToExcel(
  company: Company,
  items: InventoryItem[],
  bcvRate: number
) {
  const aoaData: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  INVENTARIO VALORIZADO AL COSTO PROMEDIO (CPP)`],
    [`Tasa BCV: Bs. ${bcvRate.toFixed(2)}/USD  |  Moneda: Bolívares (Bs.)`],
    [],
    [
      'SKU / Código',
      'Descripción del Producto',
      'Categoría',
      'Unidad',
      'Stock Actual',
      'Costo Promedio CPP (Bs.)',
      'Valor Total Existencias (Bs.)',
      'Precio Venta (Bs.)',
      'Tratamiento IVA',
      'Equiv. Stock en USD (@BCV)',
    ],
  ];

  let totalValVES = 0;
  items.forEach((item) => {
    const totalLine = item.currentStock * item.weightedAverageCostVES;
    totalValVES += totalLine;
    aoaData.push([
      item.sku,
      item.name,
      item.category,
      item.unit,
      item.currentStock,
      item.weightedAverageCostVES,
      totalLine,
      item.salePriceVES,
      item.isVatExempt ? 'Exento 0%' : 'Gravado 16%',
      bcvRate > 0 ? +(totalLine / bcvRate).toFixed(2) : 0,
    ]);
  });

  aoaData.push([
    'TOTAL INVENTARIO VALORIZADO:',
    '',
    '',
    '',
    '',
    '',
    totalValVES,
    '',
    '',
    bcvRate > 0 ? +(totalValVES / bcvRate).toFixed(2) : 0,
  ]);

  const ws = XLSX.utils.aoa_to_sheet(aoaData);
  ws['!cols'] = [
    { wch: 15 },
    { wch: 35 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Inventario_Kardex');

  downloadWorkbook(wb, `Inventarios_${company.rif}_${company.fiscalPeriod}.xlsx`);
}

// 6. Complete Fiscal Dossier in a multi-sheet Excel Workbook
export function exportCompleteDossierToExcel(
  company: Company,
  invoices: FiscalInvoice[],
  journalEntries: JournalEntry[],
  inventoryItems: InventoryItem[],
  bcvRate: number
) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ventas
  const salesInvs = invoices.filter((i) => i.companyId === company.id && i.book === 'VENTAS');
  const salesAoa: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  LIBRO DE VENTAS FISCAL SENIAT`],
    [],
    [
      'N° Op',
      'Fecha',
      'RIF Cliente',
      'Razón Social',
      'Factura N°',
      'Control N°',
      'Serie',
      'Total con IVA (Bs.)',
      'Exento (Bs.)',
      'Base 16% (Bs.)',
      'IVA 16% (Bs.)',
      'IVA Retenido (Bs.)',
      'Comprobante Retención',
    ],
  ];
  salesInvs.forEach((inv, i) => {
    salesAoa.push([
      i + 1,
      inv.operationDate,
      inv.partyRif,
      inv.partyName,
      inv.invoiceNumber,
      inv.controlNumber,
      inv.series,
      inv.totalWithVat,
      inv.exemptAmount,
      inv.baseGeneral,
      inv.vatGeneral,
      inv.vatRetained || 0,
      inv.retentionVoucherNumber || '',
    ]);
  });
  const wsSales = XLSX.utils.aoa_to_sheet(salesAoa);
  XLSX.utils.book_append_sheet(wb, wsSales, 'Libro_Ventas');

  // Sheet 2: Compras
  const purchaseInvs = invoices.filter((i) => i.companyId === company.id && i.book === 'COMPRAS');
  const purchaseAoa: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  LIBRO DE COMPRAS FISCAL SENIAT`],
    [],
    [
      'N° Op',
      'Fecha',
      'RIF Proveedor',
      'Razón Social',
      'Factura N°',
      'Control N°',
      'Serie',
      'Total con IVA (Bs.)',
      'Exento (Bs.)',
      'Base 16% (Bs.)',
      'IVA 16% (Bs.)',
      'IVA Retenido (Bs.)',
      'Comprobante Retención',
    ],
  ];
  purchaseInvs.forEach((inv, i) => {
    purchaseAoa.push([
      i + 1,
      inv.operationDate,
      inv.partyRif,
      inv.partyName,
      inv.invoiceNumber,
      inv.controlNumber,
      inv.series,
      inv.totalWithVat,
      inv.exemptAmount,
      inv.baseGeneral,
      inv.vatGeneral,
      inv.vatRetained || 0,
      inv.retentionVoucherNumber || '',
    ]);
  });
  const wsPurchases = XLSX.utils.aoa_to_sheet(purchaseAoa);
  XLSX.utils.book_append_sheet(wb, wsPurchases, 'Libro_Compras');

  // Sheet 3: Diario
  const journalAoa: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  LIBRO DIARIO`],
    [],
    ['Asiento N°', 'Fecha', 'Ref', 'Descripción', 'Código Cuenta', 'Nombre Cuenta', 'Debe (Bs.)', 'Haber (Bs.)'],
  ];
  journalEntries.forEach((e) => {
    e.lines.forEach((l) => {
      journalAoa.push([e.entryNumber, e.date, e.referenceDoc, e.description, l.accountCode, l.accountName, l.debit, l.credit]);
    });
  });
  const wsJournal = XLSX.utils.aoa_to_sheet(journalAoa);
  XLSX.utils.book_append_sheet(wb, wsJournal, 'Libro_Diario');

  // Sheet 4: Inventario
  const invAoa: any[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  INVENTARIO VALORIZADO CPP`],
    [],
    ['SKU', 'Descripción', 'Categoría', 'Unidad', 'Stock Actual', 'Costo Promedio (Bs.)', 'Valor Total (Bs.)'],
  ];
  inventoryItems.forEach((item) => {
    invAoa.push([item.sku, item.name, item.category, item.unit, item.currentStock, item.weightedAverageCostVES, item.currentStock * item.weightedAverageCostVES]);
  });
  const wsInv = XLSX.utils.aoa_to_sheet(invAoa);
  XLSX.utils.book_append_sheet(wb, wsInv, 'Inventarios');

  downloadWorkbook(wb, `Dossier_Contable_Completo_${company.rif}_${company.fiscalPeriod}.xlsx`);
}

// 7. Build structured rows for Estado de Flujos de Efectivo (VEN-NIF PYME Sección 7)
export function buildCashFlowReportRows(
  company: Company,
  cf: CashFlowStatementResult,
  bcvRate: number
): {
  summaryRows: (string | number)[][];
  detailRows: (string | number)[][];
  accountsRows: (string | number)[][];
} {
  const rate = bcvRate > 0 ? bcvRate : cf.bcvRateReference || 0;
  const toUsd = (ves: number) => (rate > 0 ? Number((ves / rate).toFixed(2)) : 0);

  const summaryRows: (string | number)[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  DIRECCIÓN: ${company.address || 'N/D'}`],
    ['ESTADO DE FLUJOS DE EFECTIVO (MÉTODO DIRECTO - VEN-NIF PYME SECCIÓN 7)'],
    [
      `Período: ${cf.periodLabel} (${cf.startDate} al ${cf.endDate})  |  Tasa BCV Ref.: ${
        rate > 0 ? `Bs. ${rate.toFixed(2)}/USD` : 'Sin tasa'
      }`,
    ],
    [],
    ['Concepto / Actividad VEN-NIF PYME', 'Monto (Bs. VES)', 'Equivalente (USD @BCV)'],
  ];

  const pushActivity = (section: CashFlowStatementResult['operating']) => {
    summaryRows.push([section.title.toUpperCase(), '', '']);
    if (section.categories.length === 0) {
      summaryRows.push(['  Sin movimientos en este período', 0, 0]);
    } else {
      section.categories.forEach((cat) => {
        summaryRows.push([`  ${cat.subGroupLabel}`, cat.netVES, toUsd(cat.netVES)]);
        cat.items.forEach((item) => {
          summaryRows.push([
            `    • ${item.date} | ${item.referenceDoc} — ${item.description}`,
            item.amountVES,
            item.amountUSD || toUsd(item.amountVES),
          ]);
        });
      });
    }
    summaryRows.push([
      `EFECTIVO NETO PROVENIENTE DE (USADO EN) ${section.title.replace(/^[A-C]\.\s*/, '').toUpperCase()}`,
      section.netVES,
      toUsd(section.netVES),
    ]);
    summaryRows.push([]);
  };

  pushActivity(cf.operating);
  pushActivity(cf.investing);
  pushActivity(cf.financing);

  summaryRows.push(
    ['RESUMEN DE VARIACIÓN Y DISPONIBILIDAD DE EFECTIVO', '', ''],
    ['(=) Variación Neta de Efectivo y Equivalentes del Período', cf.netCashVariationVES, toUsd(cf.netCashVariationVES)],
    ['(+) Saldo Inicial de Efectivo y Equivalentes (Caja + Bancos)', cf.beginningCashVES, toUsd(cf.beginningCashVES)],
    ['(=) SALDO FINAL DE EFECTIVO Y EQUIVALENTES AL CIERRE', cf.endingCashVES, toUsd(cf.endingCashVES)]
  );

  const detailRows: (string | number)[][] = [
    [company.name.toUpperCase()],
    [`DETALLE ANALÍTICO DE FLUJOS DE EFECTIVO (${cf.startDate} al ${cf.endDate})`],
    [],
    [
      'Fecha',
      'Actividad',
      'Rubro VEN-NIF',
      'Cuenta Caja / Banco',
      'Contrapartida',
      'Documento Ref.',
      'Descripción',
      'Origen',
      'Flujo (Bs. VES)',
      'Equiv. (USD)',
      'Tasa BCV',
    ],
    ...cf.allItems.map((item) => [
      item.date,
      item.activity.toUpperCase(),
      item.subGroupLabel,
      item.cashAccountLabel,
      `${item.counterpartCode} - ${item.counterpartName}`,
      item.referenceDoc,
      item.description,
      item.source === 'diario' ? `Asiento #${item.entryNumber || ''}` : 'Caja (Sin asentar)',
      item.amountVES,
      item.amountUSD,
      item.bcvRateUsed,
    ]),
  ];

  const accountsRows: (string | number)[][] = [
    [company.name.toUpperCase()],
    [`COMPOSICIÓN DE EFECTIVO Y EQUIVALENTES AL ${cf.endDate}`],
    [],
    ['Código', 'Cuenta Caja / Banco', 'Tipo', 'Saldo Inicial (Bs.)', 'Entradas (Bs.)', 'Salidas (Bs.)', 'Saldo Final (Bs.)', 'Equiv. Final (USD)'],
    ...cf.accountSnapshots.map((acc) => [
      acc.code,
      acc.name,
      acc.kind.toUpperCase(),
      acc.initialVES,
      acc.inflowsVES,
      acc.outflowsVES,
      acc.endingVES,
      acc.endingUSD,
    ]),
  ];

  return { summaryRows, detailRows, accountsRows };
}

export function exportCashFlowToExcel(
  company: Company,
  cf: CashFlowStatementResult,
  bcvRate: number
) {
  const { summaryRows, detailRows, accountsRows } = buildCashFlowReportRows(company, cf, bcvRate);

  const wb = XLSX.utils.book_new();

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 68 }, { wch: 22 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Flujo_Efectivo_Secc7');

  const wsAccounts = XLSX.utils.aoa_to_sheet(accountsRows);
  wsAccounts['!cols'] = [
    { wch: 14 },
    { wch: 36 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAccounts, 'Saldos_Caja_Bancos');

  const wsDetail = XLSX.utils.aoa_to_sheet(detailRows);
  wsDetail['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 34 },
    { wch: 28 },
    { wch: 30 },
    { wch: 20 },
    { wch: 42 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detalle_Movimientos');

  downloadWorkbook(
    wb,
    `Flujo_de_Efectivo_${company.rif}_${cf.startDate}_al_${cf.endDate}.xlsx`
  );
}

// 8. Export Smart Audit Report (including Auditoría de Cuentas) to Excel (.xlsx)
export function buildSmartAuditAccountRows(report: SmartAuditReport): (string | number)[][] {
  const rows: (string | number)[][] = [
    [report.companyName.toUpperCase()],
    [`RIF: ${report.companyRif}  |  AUDITORÍA POR CUENTA (PLAN DE CUENTAS Y LIBRO MAYOR)`],
    [`Lapso Evaluado: ${report.periodLabel} (${report.startDate} al ${report.endDate})`],
    [
      `Resumen: ${report.accountAudit.totalEvaluated} evaluadas | OK: ${report.accountAudit.okCount} | Advertencia: ${report.accountAudit.warningCount} | Crítico: ${report.accountAudit.criticalCount}`,
    ],
    [],
    [
      'Código',
      'Nombre de Cuenta',
      'Tipo',
      'Naturaleza',
      'Saldo Inicial (Bs.)',
      'Débitos Lapso (Bs.)',
      'Créditos Lapso (Bs.)',
      'Saldo Final (Bs.)',
      'Severidad',
      'Diagnóstico',
      'Posible Motivo',
      'Recomendación',
      'Cruce Auxiliar',
    ],
  ];

  report.accountAudit.accounts.forEach((acc) => {
    rows.push([
      acc.code,
      acc.name,
      acc.accountType,
      acc.isContraAccount ? `${acc.nature} (Correctora)` : acc.nature,
      Number(acc.initialBalanceVES.toFixed(2)),
      Number(acc.periodDebitVES.toFixed(2)),
      Number(acc.periodCreditVES.toFixed(2)),
      Number(acc.endingBalanceVES.toFixed(2)),
      acc.status,
      acc.findingTitle,
      acc.possibleReason,
      acc.recommendation,
      acc.auxiliaryComparison || '-',
    ]);
  });

  return rows;
}

export function exportSmartAuditToExcel(company: Company, report: SmartAuditReport) {
  const wb = XLSX.utils.book_new();

  const summaryRows: (string | number)[][] = [
    [company.name.toUpperCase()],
    [`RIF: ${company.rif}  |  REGIMEN: ${report.isSpecialTaxpayer ? 'CONTRIBUYENTE ESPECIAL' : 'ORDINARIO'}`],
    ['INFORME DE AUDITORÍA CONTABLE, TRIBUTARIA, LABORAL Y PLAN DE CUENTAS'],
    [`Lapso Auditado: ${report.periodLabel} (${report.startDate} al ${report.endDate})`],
    ['Dictamen General', report.overallStatus],
    [],
    ['RESUMEN DE CONTROLES GENERALES', 'Cantidad'],
    ['Controles OK', report.totals.ok],
    ['Advertencias', report.totals.warning],
    ['Hallazgos Críticos', report.totals.critical],
    [],
    ['RESUMEN AUDITORÍA POR CUENTA', 'Cantidad'],
    ['Cuentas Evaluadas', report.accountAudit.totalEvaluated],
    ['Cuentas OK', report.accountAudit.okCount],
    ['Cuentas con Advertencia', report.accountAudit.warningCount],
    ['Cuentas Críticas', report.accountAudit.criticalCount],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 52 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen_Auditoria');

  const findingsRows: (string | number)[][] = [
    ['Área', 'ID', 'Control / Prueba', 'Semáforo', 'Resumen', 'Base Legal', 'Recomendación'],
  ];
  report.areas.forEach((area) => {
    area.findings.forEach((f) => {
      findingsRows.push([
        area.title,
        f.id,
        f.title,
        f.status,
        f.summary,
        f.legalBasis,
        f.recommendation,
      ]);
    });
  });
  const wsFindings = XLSX.utils.aoa_to_sheet(findingsRows);
  wsFindings['!cols'] = [
    { wch: 28 },
    { wch: 22 },
    { wch: 36 },
    { wch: 14 },
    { wch: 56 },
    { wch: 36 },
    { wch: 50 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFindings, 'Hallazgos_Generales');

  const accountRows = buildSmartAuditAccountRows(report);
  const wsAccounts = XLSX.utils.aoa_to_sheet(accountRows);
  wsAccounts['!cols'] = [
    { wch: 14 },
    { wch: 38 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 36 },
    { wch: 48 },
    { wch: 44 },
    { wch: 36 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAccounts, 'Auditoria_Cuentas');

  downloadWorkbook(
    wb,
    `Auditoria_Contable_${company.rif}_${report.startDate}_al_${report.endDate}.xlsx`
  );
}

