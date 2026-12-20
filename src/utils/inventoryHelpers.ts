/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  InventoryItem,
  InventoryVatCondition,
  JournalEntry,
  JournalLine,
  InvoiceCatalogLine,
  FiscalInvoice,
} from '../types/accounting';
import { BcvRateService } from '../services/BcvRateService';

export const VAT_CONDITION_META: Record<
  InventoryVatCondition,
  { label: string; shortLabel: string; rate: number; badgeClass: string }
> = {
  exento: {
    label: 'Exento (0% - Art. 18 LIVA)',
    shortLabel: 'Exento 0%',
    rate: 0,
    badgeClass: 'bg-blue-950 text-blue-300 border border-blue-800',
  },
  general_16: {
    label: 'Alícuota General (16%)',
    shortLabel: 'IVA 16%',
    rate: 16,
    badgeClass: 'bg-amber-950/60 text-amber-300 border border-amber-800/50',
  },
  reducida_8: {
    label: 'Alícuota Reducida (8%)',
    shortLabel: 'Reducida 8%',
    rate: 8,
    badgeClass: 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/50',
  },
  adicional_31: {
    label: 'Alícuota Adicional / Lujo (31%)',
    shortLabel: 'Lujo 31%',
    rate: 31,
    badgeClass: 'bg-purple-950/60 text-purple-300 border border-purple-800/50',
  },
};

export function resolveItemVatCondition(item: Pick<InventoryItem, 'vatCondition' | 'isVatExempt'>): InventoryVatCondition {
  if (item.vatCondition && VAT_CONDITION_META[item.vatCondition]) {
    return item.vatCondition;
  }
  return item.isVatExempt ? 'exento' : 'general_16';
}

export function getVatRateForCondition(condition: InventoryVatCondition): number {
  return VAT_CONDITION_META[condition]?.rate ?? 16;
}

export function parseVatConditionInput(raw: string): InventoryVatCondition {
  const s = (raw || '').toLowerCase().trim();
  if (!s) return 'general_16';
  if (s.includes('exent') || s === '0' || s === '0%' || s === 'no' || s === 'e') return 'exento';
  if (s.includes('8') || s.includes('reduc')) return 'reducida_8';
  if (s.includes('31') || s.includes('lujo') || s.includes('adic')) return 'adicional_31';
  return 'general_16';
}

/**
 * Computes new Weighted Average Cost (CPP) under VEN-NIF PYME Sección 13
 */
export function computeWeightedAverageCost(
  currentStock: number,
  currentCppVES: number,
  incomingQty: number,
  incomingUnitCostVES: number
): { newStock: number; newCppVES: number } {
  const safeCurStock = Math.max(0, Number(currentStock) || 0);
  const safeCurCpp = Math.max(0, Number(currentCppVES) || 0);
  const safeInQty = Math.max(0, Number(incomingQty) || 0);
  const safeInCost = Math.max(0, Number(incomingUnitCostVES) || 0);

  const newStock = +(safeCurStock + safeInQty).toFixed(4);
  if (newStock <= 0) {
    return { newStock: 0, newCppVES: +safeInCost.toFixed(2) };
  }
  const totalOld = safeCurStock * safeCurCpp;
  const totalNew = safeInQty * safeInCost;
  const newCppVES = +((totalOld + totalNew) / newStock).toFixed(2);
  return { newStock, newCppVES };
}

/**
 * Applies a purchase (incoming stock) to an existing or new InventoryItem
 */
export function applyPurchaseToInventoryItem(params: {
  existingItem?: InventoryItem;
  companyId: string;
  sku?: string;
  name?: string;
  category?: string;
  unit?: string;
  quantity: number;
  unitCostVES: number;
  bcvRate: number;
  vatCondition?: InventoryVatCondition;
  salePriceVES?: number;
  minStockAlert?: number;
}): InventoryItem {
  const {
    existingItem,
    companyId,
    sku,
    name,
    category,
    unit,
    quantity,
    unitCostVES,
    bcvRate,
    vatCondition,
    salePriceVES,
    minStockAlert,
  } = params;

  const rate = bcvRate > 0 ? bcvRate : 1;

  if (existingItem) {
    const { newStock, newCppVES } = computeWeightedAverageCost(
      existingItem.currentStock,
      existingItem.weightedAverageCostVES,
      quantity,
      unitCostVES
    );
    const resolvedCond = vatCondition || resolveItemVatCondition(existingItem);
    return {
      ...existingItem,
      currentStock: newStock,
      weightedAverageCostVES: newCppVES,
      costUSD: +(newCppVES / rate).toFixed(2),
      lastPurchasePriceUSD: +(unitCostVES / rate).toFixed(2),
      vatCondition: resolvedCond,
      isVatExempt: resolvedCond === 'exento',
      salePriceVES: salePriceVES && salePriceVES > 0 ? +salePriceVES.toFixed(2) : existingItem.salePriceVES,
      salePriceUSD:
        salePriceVES && salePriceVES > 0
          ? +(salePriceVES / rate).toFixed(2)
          : existingItem.salePriceUSD ?? +(existingItem.salePriceVES / rate).toFixed(2),
    };
  }

  const resolvedCond = vatCondition || 'general_16';
  const cleanCost = +Math.max(0, unitCostVES).toFixed(2);
  const defaultSale = salePriceVES && salePriceVES > 0 ? +salePriceVES.toFixed(2) : +(cleanCost * 1.35).toFixed(2);

  return {
    id: 'inv-item-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
    companyId,
    sku: (sku || `SKU-${Math.floor(100 + Math.random() * 900)}`).toUpperCase().trim(),
    name: (name || 'Producto Nuevo').trim(),
    category: (category || 'General').trim(),
    unit: (unit || 'unidades').trim(),
    currentStock: +Math.max(0, quantity).toFixed(4),
    weightedAverageCostVES: cleanCost,
    costUSD: +(cleanCost / rate).toFixed(2),
    lastPurchasePriceUSD: +(cleanCost / rate).toFixed(2),
    salePriceVES: defaultSale,
    salePriceUSD: +(defaultSale / rate).toFixed(2),
    isVatExempt: resolvedCond === 'exento',
    vatCondition: resolvedCond,
    minStockAlert: minStockAlert ?? 5,
    isSampleData: false,
  };
}

/**
 * Generates a balanced Purchase + IVA Crédito Fiscal Journal Entry
 */
export function buildInventoryPurchaseJournalEntry(params: {
  companyId: string;
  entryNumber: number;
  date: string;
  productName: string;
  quantity: number;
  unit: string;
  baseCostVES: number;
  vatCondition: InventoryVatCondition;
  bcvRate: number;
  invoiceRef?: string;
  supplierName?: string;
  paymentAccountCode?: string;
  paymentAccountName?: string;
}): JournalEntry {
  const {
    companyId,
    entryNumber,
    date,
    productName,
    quantity,
    unit,
    baseCostVES,
    vatCondition,
    bcvRate,
    invoiceRef,
    supplierName,
    paymentAccountCode = '2.1.01.01',
    paymentAccountName = '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
  } = params;

  const rateLookup = BcvRateService.getRateForDate(date);
  const effectiveRate = rateLookup.rate > 0 ? rateLookup.rate : bcvRate;
  const vatRate = getVatRateForCondition(vatCondition);
  const vatAmountVES = +(baseCostVES * (vatRate / 100)).toFixed(2);
  const totalVES = +(baseCostVES + vatAmountVES).toFixed(2);
  const entryId = 'je-inv-in-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

  const lines: JournalLine[] = [
    {
      id: `jl-${entryId}-1`,
      accountCode: '1.1.03.01',
      accountName: '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)',
      debit: +baseCostVES.toFixed(2),
      credit: 0,
      memo: `Compra ${quantity} ${unit} de ${productName}`,
    },
  ];

  if (vatAmountVES > 0) {
    const vatAccCode =
      vatRate === 8 ? '1.1.04.02' : vatRate === 31 ? '1.1.04.03' : '1.1.04.01';
    const vatAccName =
      vatRate === 8
        ? '1.1.04.02 - Crédito Fiscal IVA (8% Reducida)'
        : vatRate === 31
        ? '1.1.04.03 - Crédito Fiscal IVA (31% Adicional)'
        : '1.1.04.01 - Crédito Fiscal IVA (16% General)';

    lines.push({
      id: `jl-${entryId}-2`,
      accountCode: vatAccCode,
      accountName: vatAccName,
      debit: vatAmountVES,
      credit: 0,
      memo: `IVA ${vatRate}% Crédito Fiscal compra inventario`,
    });
  }

  lines.push({
    id: `jl-${entryId}-3`,
    accountCode: paymentAccountCode,
    accountName: paymentAccountName,
    debit: 0,
    credit: totalVES,
    memo: supplierName ? `Pago/CxP a ${supplierName}` : 'Contrapartida compra de inventario',
  });

  return {
    id: entryId,
    companyId,
    entryNumber,
    date,
    description: `Compra inventario (${quantity} ${unit} ${productName})${supplierName ? ` - ${supplierName}` : ''}`,
    referenceDoc: invoiceRef?.trim() || `COMP-INV-${date}`,
    lines,
    currencyOrigin: 'VES',
    amountVES: totalVES,
    amountUSD: effectiveRate > 0 ? +(totalVES / effectiveRate).toFixed(2) : 0,
    bcvRate: effectiveRate,
    bcvRateDate: date,
    bcvRateSource: rateLookup.source,
    bcvRateNotes: rateLookup.notes,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Generates Cost of Sales (Costo de Ventas VEN-NIF CPP: 5.1.01.01 vs 1.1.03.01) entry for a sale
 */
export function buildCostOfSalesJournalEntry(params: {
  companyId: string;
  entryNumber: number;
  date: string;
  invoiceNumber: string;
  partyName: string;
  lineItems: InvoiceCatalogLine[];
  inventoryItems: InventoryItem[];
  bcvRate: number;
  linkedInvoiceId?: string;
}): JournalEntry | null {
  const {
    companyId,
    entryNumber,
    date,
    invoiceNumber,
    partyName,
    lineItems,
    inventoryItems,
    bcvRate,
    linkedInvoiceId,
  } = params;

  let totalCostVES = 0;
  const itemSummaries: string[] = [];

  lineItems.forEach((line) => {
    const matched = line.itemId
      ? inventoryItems.find((i) => i.id === line.itemId)
      : undefined;
    const unitCpp =
      line.unitCostCPP_VES !== undefined && line.unitCostCPP_VES > 0
        ? line.unitCostCPP_VES
        : matched?.weightedAverageCostVES || 0;
    if (unitCpp > 0 && line.quantity > 0) {
      totalCostVES += line.quantity * unitCpp;
      itemSummaries.push(`${line.quantity}x ${line.name}`);
    }
  });

  totalCostVES = +totalCostVES.toFixed(2);
  if (totalCostVES <= 0) return null;

  const rateLookup = BcvRateService.getRateForDate(date);
  const effectiveRate = rateLookup.rate > 0 ? rateLookup.rate : bcvRate;
  const entryId = 'je-cos-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

  return {
    id: entryId,
    companyId,
    entryNumber,
    date,
    description: `Costo de Ventas (CPP) s/f ${invoiceNumber} - ${partyName}`,
    referenceDoc: `Factura ${invoiceNumber}`,
    currencyOrigin: 'VES',
    amountVES: totalCostVES,
    amountUSD: effectiveRate > 0 ? +(totalCostVES / effectiveRate).toFixed(2) : 0,
    bcvRate: effectiveRate,
    bcvRateDate: date,
    bcvRateSource: rateLookup.source,
    bcvRateNotes: rateLookup.notes,
    linkedInvoiceId,
    paymentType: 'costo_ventas', // keeps FiscalBooks bidirectional sync & payment summary from treating COS as a collection
    createdAt: new Date().toISOString(),
    lines: [
      {
        id: `jl-${entryId}-1`,
        accountCode: '5.1.01.01',
        accountName: '5.1.01.01 - Costo de Mercancía Vendida',
        debit: totalCostVES,
        credit: 0,
        memo: `Salida CPP: ${itemSummaries.slice(0, 3).join(', ')}`,
      },
      {
        id: `jl-${entryId}-2`,
        accountCode: '1.1.03.01',
        accountName: '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)',
        debit: 0,
        credit: totalCostVES,
        memo: `Descargo de inventario factura ${invoiceNumber}`,
      },
    ],
  };
}

/**
 * Generates a balanced Sales Invoice Journal Entry (with Exempt vs Taxed + IGTF 3%)
 */
export function buildSalesInvoiceJournalEntry(params: {
  invoice: FiscalInvoice;
  entryNumber: number;
  bcvRate: number;
}): JournalEntry {
  const { invoice, entryNumber, bcvRate } = params;
  const rateLookup = BcvRateService.getRateForDate(invoice.operationDate);
  const rate = invoice.bcvRate > 0 ? invoice.bcvRate : rateLookup.rate > 0 ? rateLookup.rate : bcvRate;
  const entryId = 'je-vta-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

  const retainedVat = invoice.vatRetained || 0;
  const netReceivable = +(invoice.totalWithVat - retainedVat).toFixed(2);
  const taxedBase = +((invoice.baseGeneral || 0) + (invoice.baseReduced || 0) + (invoice.baseAdditional || 0)).toFixed(2);
  const exemptBase = +(invoice.exemptAmount || 0).toFixed(2);
  const vat16 = +(invoice.vatGeneral || 0).toFixed(2);
  const vat8 = +(invoice.vatReduced || 0).toFixed(2);
  const vat31 = +(invoice.vatAdditional || 0).toFixed(2);
  const igtf = +(invoice.igtfAmount || 0).toFixed(2);

  const debitAccCode =
    invoice.paymentCurrency === 'USD'
      ? '1.1.01.07'
      : invoice.paymentCurrency === 'VES'
      ? '1.1.01.03'
      : '1.1.02.01';
  const debitAccName =
    invoice.paymentCurrency === 'USD'
      ? '1.1.01.07 - Caja en Divisas (USD / Efectivo)'
      : invoice.paymentCurrency === 'VES'
      ? '1.1.01.03 - Banco Banesco Cuenta Corriente'
      : '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)';

  const lines: JournalLine[] = [
    {
      id: `jl-${entryId}-1`,
      accountCode: debitAccCode,
      accountName: debitAccName,
      debit: netReceivable,
      credit: 0,
      memo: `Neto s/f ${invoice.invoiceNumber} - ${invoice.partyName}`,
    },
  ];

  if (retainedVat > 0) {
    lines.push({
      id: `jl-${entryId}-2`,
      accountCode: '1.1.04.04',
      accountName: '1.1.04.04 - Retención de IVA Soportada (Comprobantes Recibidos)',
      debit: retainedVat,
      credit: 0,
      memo: `Retención IVA s/c ${invoice.retentionVoucherNumber || 's/n'}`,
    });
  }

  if (taxedBase > 0) {
    lines.push({
      id: `jl-${entryId}-3`,
      accountCode: '4.1.01.01',
      accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
      debit: 0,
      credit: taxedBase,
      memo: `Ventas gravadas factura ${invoice.invoiceNumber}`,
    });
  }

  if (exemptBase > 0) {
    lines.push({
      id: `jl-${entryId}-4`,
      accountCode: '4.1.01.02',
      accountName: '4.1.01.02 - Ventas de Mercancías Exentas / Exoneradas',
      debit: 0,
      credit: exemptBase,
      memo: `Ventas exentas factura ${invoice.invoiceNumber}`,
    });
  }

  if (vat16 > 0) {
    lines.push({
      id: `jl-${entryId}-5`,
      accountCode: '2.1.03.01',
      accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
      debit: 0,
      credit: vat16,
      memo: `Débito Fiscal IVA 16% s/f ${invoice.invoiceNumber}`,
    });
  }
  if (vat8 > 0) {
    lines.push({
      id: `jl-${entryId}-6`,
      accountCode: '2.1.03.02',
      accountName: '2.1.03.02 - Débito Fiscal IVA (8% Reducida)',
      debit: 0,
      credit: vat8,
      memo: `Débito Fiscal IVA 8% s/f ${invoice.invoiceNumber}`,
    });
  }
  if (vat31 > 0) {
    lines.push({
      id: `jl-${entryId}-7`,
      accountCode: '2.1.03.03',
      accountName: '2.1.03.03 - Débito Fiscal IVA (31% Adicional)',
      debit: 0,
      credit: vat31,
      memo: `Débito Fiscal IVA 31% s/f ${invoice.invoiceNumber}`,
    });
  }
  if (igtf > 0) {
    lines.push({
      id: `jl-${entryId}-8`,
      accountCode: '2.1.03.06',
      accountName: '2.1.03.06 - IGTF por Enterar (3% Divisas)',
      debit: 0,
      credit: igtf,
      memo: `Percepción IGTF 3% pago en divisas`,
    });
  }

  // Ensure exact cent-level double-entry balance (Debe === Haber) if individual components round differently
  const sumCredits = +(lines.reduce((s, l) => s + l.credit, 0)).toFixed(2);
  const sumOtherDebits = +(lines.slice(1).reduce((s, l) => s + l.debit, 0)).toFixed(2);
  const balancedDebit0 = +(Math.max(0, sumCredits - sumOtherDebits)).toFixed(2);
  if (Math.abs(balancedDebit0 - lines[0].debit) <= 0.05) {
    lines[0].debit = balancedDebit0;
  }

  return {
    id: entryId,
    companyId: invoice.companyId,
    entryNumber,
    date: invoice.operationDate,
    description: `Venta s/f ${invoice.invoiceNumber} a ${invoice.partyName}`,
    referenceDoc: `Factura ${invoice.invoiceNumber}`,
    currencyOrigin: invoice.paymentCurrency === 'USD' ? 'USD' : 'VES',
    amountVES: invoice.totalWithVat,
    amountUSD: rate > 0 ? +(invoice.totalWithVat / rate).toFixed(2) : 0,
    bcvRate: rate,
    bcvRateDate: invoice.operationDate,
    bcvRateSource: rateLookup.source,
    bcvRateNotes: rateLookup.notes,
    linkedInvoiceId: invoice.id,
    createdAt: new Date().toISOString(),
    lines,
  };
}

/**
 * Parses bulk product lines pasted from CSV / Google Sheets / WhatsApp list
 * Supported columns: SKU | Nombre | Categoría | Unidad | Stock | Costo | Precio Venta | Condición IVA (0/8/16/31/Exento)
 */
export function parseBulkInventoryText(params: {
  rawText: string;
  currencyMode: 'USD' | 'VES';
  bcvRate: number;
  companyId: string;
  existingCount: number;
}): { items: InventoryItem[]; skippedLines: number } {
  const { rawText, currencyMode, bcvRate, companyId, existingCount } = params;
  const rate = bcvRate > 0 ? bcvRate : 1;
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: InventoryItem[] = [];
  let skippedLines = 0;

  const parseNum = (val: string | undefined): number => {
    if (!val) return 0;
    let clean = val.replace(/[^\d.,-]/g, '').trim();
    if (!clean) return 0;
    // Handle VE format 1.250,50 vs US 1,250.50
    if (clean.includes(',') && clean.includes('.')) {
      if (clean.lastIndexOf(',') > clean.lastIndexOf('.')) {
        clean = clean.replace(/\./g, '').replace(',', '.');
      } else {
        clean = clean.replace(/,/g, '');
      }
    } else if (clean.includes(',')) {
      clean = clean.replace(',', '.');
    }
    const n = parseFloat(clean);
    return isNaN(n) ? 0 : n;
  };

  lines.forEach((line, idx) => {
    // Skip header row if detected
    if (
      idx === 0 &&
      /nombre|producto|descripcion|sku/i.test(line) &&
      /costo|precio|stock|existencia/i.test(line)
    ) {
      return;
    }

    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : line.includes('|') ? '|' : ',';
    const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));

    if (cols.length < 2) {
      skippedLines++;
      return;
    }

    // Flexible mapping:
    // If 8 cols: SKU, Name, Category, Unit, Stock, Cost, SalePrice, VAT
    // If 6 cols: SKU, Name, Stock, Cost, SalePrice, VAT
    // If 4-5 cols: Name, Stock, Cost, SalePrice, [VAT]
    let sku = '';
    let name = '';
    let category = 'General';
    let unit = 'unidades';
    let stock = 0;
    let rawCost = 0;
    let rawSale = 0;
    let vatRaw = '16';

    if (cols.length >= 7) {
      sku = cols[0] || `SKU-${(existingCount + items.length + 1).toString().padStart(3, '0')}`;
      name = cols[1];
      category = cols[2] || 'General';
      unit = cols[3] || 'unidades';
      stock = parseNum(cols[4]);
      rawCost = parseNum(cols[5]);
      rawSale = parseNum(cols[6]);
      vatRaw = cols[7] || '16';
    } else if (cols.length >= 5) {
      sku = cols[0] || `SKU-${(existingCount + items.length + 1).toString().padStart(3, '0')}`;
      name = cols[1];
      stock = parseNum(cols[2]);
      rawCost = parseNum(cols[3]);
      rawSale = parseNum(cols[4]);
      vatRaw = cols[5] || '16';
    } else {
      sku = `SKU-${(existingCount + items.length + 1).toString().padStart(3, '0')}`;
      name = cols[0];
      stock = parseNum(cols[1]);
      rawCost = parseNum(cols[2]);
      rawSale = cols[3] ? parseNum(cols[3]) : +(rawCost * 1.35).toFixed(2);
    }

    if (!name) {
      skippedLines++;
      return;
    }

    const vatCondition = parseVatConditionInput(vatRaw);
    const costVES = currencyMode === 'USD' ? +(rawCost * rate).toFixed(2) : +rawCost.toFixed(2);
    const costUSD = currencyMode === 'USD' ? +rawCost.toFixed(2) : +(rawCost / rate).toFixed(2);
    const saleVES =
      rawSale > 0
        ? currencyMode === 'USD'
          ? +(rawSale * rate).toFixed(2)
          : +rawSale.toFixed(2)
        : +(costVES * 1.35).toFixed(2);
    const saleUSD = +(saleVES / rate).toFixed(2);

    items.push({
      id: `inv-item-${Date.now()}-${idx}`,
      companyId,
      sku: sku.toUpperCase(),
      name,
      category,
      unit,
      currentStock: Math.max(0, stock),
      weightedAverageCostVES: costVES,
      costUSD,
      lastPurchasePriceUSD: costUSD,
      salePriceVES: saleVES,
      salePriceUSD: saleUSD,
      isVatExempt: vatCondition === 'exento',
      vatCondition,
      minStockAlert: 5,
      isSampleData: false,
    });
  });

  return { items, skippedLines };
}
