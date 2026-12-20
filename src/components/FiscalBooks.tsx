/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  FileText,
  Printer,
  Download,
  Plus,
  Edit2,
  Trash2,
  Search,
  Filter,
  AlertTriangle,
  Building,
  CheckCircle2,
  Sliders,
  FileSpreadsheet,
  Camera,
  Cloud,
  RotateCcw,
  Wallet,
  Package,
  Eye,
  Receipt,
} from 'lucide-react';
import {
  Company,
  FiscalInvoice,
  InventoryItem,
  InvoiceCatalogLine,
  JournalEntry,
} from '../types/accounting';
import { exportFiscalBookToExcel } from '../utils/excelExport';
import { BcvRateService } from '../services/BcvRateService';
import { StorageService } from '../services/storageService';
import { NEW_INVOICING_REGIME_EFFECTIVE_DATE } from '../utils/seniatNorms';
import {
  applyPurchaseToInventoryItem,
  buildCostOfSalesJournalEntry,
  buildSalesInvoiceJournalEntry,
  getVatRateForCondition,
  resolveItemVatCondition,
} from '../utils/inventoryHelpers';
import { BrandLogo } from './BrandLogo';

interface InvoicePaymentPayload {
  invoice: FiscalInvoice;
  date: string;
  amountVES: number;
  bankAccountCode: string;
  bankAccountName: string;
  retentionAmountVES?: number;
  retentionVoucherNumber?: string;
  reference?: string;
  notes?: string;
}

interface Props {
  activeCompany: Company;
  invoices: FiscalInvoice[];
  journalEntries?: JournalEntry[];
  inventoryItems?: InventoryItem[];
  bcvRate: number;
  onSaveInvoice: (inv: FiscalInvoice) => Promise<void> | void;
  onDeleteInvoice: (id: string) => void;
  onSaveInventoryItem?: (item: InventoryItem) => Promise<void> | void;
  onSaveJournalEntry?: (entry: JournalEntry, linkedInvoice?: FiscalInvoice) => Promise<void> | void;
  onOpenImportModal: (target: 'VENTAS' | 'COMPRAS') => void;
  onOpenPhotoCapture?: (book: 'COMPRAS' | 'VENTAS') => void;
  onOpenGoogleSheets?: () => void;
  onGenerateJournalEntry?: (invoiceId: string) => void;
  onUndoBatch?: (batchId?: string) => void;
  onRegisterInvoicePayment?: (payload: InvoicePaymentPayload) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

export const FiscalBooks: React.FC<Props> = ({
  activeCompany,
  invoices,
  journalEntries = [],
  inventoryItems = [],
  bcvRate,
  onSaveInvoice,
  onDeleteInvoice,
  onSaveInventoryItem,
  onSaveJournalEntry,
  onOpenImportModal,
  onOpenPhotoCapture,
  onOpenGoogleSheets,
  onGenerateJournalEntry,
  onUndoBatch,
  onRegisterInvoicePayment,
  onToast,
}) => {
  const [activeBook, setActiveBook] = useState<'VENTAS' | 'COMPRAS'>('VENTAS');
  const [selectedSeries, setSelectedSeries] = useState<string>('TODAS');
  const [selectedMethod, setSelectedMethod] = useState<string>('TODOS');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingInvoice, setEditingInvoice] = useState<FiscalInvoice | null>(null);
  const [invoiceToDelete, setInvoiceToDelete] = useState<FiscalInvoice | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<FiscalInvoice | null>(null);
  const [showUndoBatchConfirm, setShowUndoBatchConfirm] = useState(false);

  // Catalog Line Item Builder state inside modal
  const companyInventory = inventoryItems.filter((i) => i.companyId === activeCompany.id);
  const [selectedCatalogItemId, setSelectedCatalogItemId] = useState<string>(
    companyInventory[0]?.id || ''
  );
  const [lineQty, setLineQty] = useState<number>(1);
  const [lineUnitPriceVES, setLineUnitPriceVES] = useState<number>(0);
  const [autoSyncInvAndJournal, setAutoSyncInvAndJournal] = useState<boolean>(true);
  const [openReceiptOnSave, setOpenReceiptOnSave] = useState<boolean>(false);

  // Invoice Collection / Payment Modal State
  const [paymentTargetInvoice, setPaymentTargetInvoice] = useState<FiscalInvoice | null>(null);
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payBankCode, setPayBankCode] = useState<string>('1.1.01.03');
  const [payAmountVES, setPayAmountVES] = useState<string>('0');
  const [payRetentionVES, setPayRetentionVES] = useState<string>('0');
  const [payRetentionVoucher, setPayRetentionVoucher] = useState<string>('');
  const [payReference, setPayReference] = useState<string>('');
  const [payNotes, setPayNotes] = useState<string>('');
  const [isSubmittingPayment, setIsSubmittingPayment] = useState<boolean>(false);

  const bankAndCashAccounts = StorageService.getChartOfAccounts(
    activeCompany.id,
    activeCompany.businessType
  ).filter((a) => a.code.startsWith('1.1.01.') && a.level >= 4);

  const handleOpenPaymentModal = (inv: FiscalInvoice, pendingVES: number) => {
    const defaultBank =
      bankAndCashAccounts.find((a) => a.code === '1.1.01.03') || bankAndCashAccounts[0];
    setPaymentTargetInvoice(inv);
    setPayDate(inv.operationDate || new Date().toISOString().split('T')[0]);
    setPayBankCode(defaultBank?.code || '1.1.01.03');
    setPayAmountVES(pendingVES.toFixed(2));
    setPayRetentionVES('0');
    setPayRetentionVoucher('');
    setPayReference('');
    setPayNotes('');
  };

  const handleConfirmPayment = async () => {
    if (!paymentTargetInvoice || !onRegisterInvoicePayment) return;
    const cleanAmount = parseFloat(payAmountVES) || 0;
    const cleanRetention = parseFloat(payRetentionVES) || 0;
    if (cleanAmount <= 0 && cleanRetention <= 0) return;

    const selectedAcc = bankAndCashAccounts.find((a) => a.code === payBankCode);
    setIsSubmittingPayment(true);
    try {
      await onRegisterInvoicePayment({
        invoice: paymentTargetInvoice,
        date: payDate,
        amountVES: cleanAmount,
        bankAccountCode: payBankCode,
        bankAccountName: selectedAcc?.name || 'Banco Banesco Cuenta Corriente',
        retentionAmountVES: cleanRetention > 0 ? cleanRetention : undefined,
        retentionVoucherNumber: payRetentionVoucher.trim() || undefined,
        reference: payReference.trim() || undefined,
        notes: payNotes.trim() || undefined,
      });
      setPaymentTargetInvoice(null);
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Filter for company and book
  const bookInvoices = (invoices || []).filter(
    (i) => i.companyId === activeCompany.id && i.book === activeBook
  );

  const filteredInvoices = bookInvoices.filter((i) => {
    const matchesSeries = selectedSeries === 'TODAS' || i.series === selectedSeries;
    const matchesMethod = selectedMethod === 'TODOS' || i.invoicingMethodUsed === selectedMethod;
    const matchesSearch = `${i.invoiceNumber || ''} ${i.controlNumber || ''} ${i.partyName || ''} ${i.partyRif || ''} ${i.series || ''} ${i.invoicingMethodUsed || ''}`
      .toLowerCase()
      .includes(searchTerm.toLowerCase());
    return matchesSeries && matchesMethod && matchesSearch;
  });

  // Calculate totals
  const totalWithVat = filteredInvoices.reduce((s, i) => s + (Number(i.totalWithVat) || 0), 0);
  const totalExempt = filteredInvoices.reduce((s, i) => s + (Number(i.exemptAmount) || 0), 0);
  const totalBase16 = filteredInvoices.reduce((s, i) => s + (Number(i.baseGeneral) || 0), 0);
  const totalVat16 = filteredInvoices.reduce((s, i) => s + (Number(i.vatGeneral) || 0), 0);
  const totalBase8 = filteredInvoices.reduce((s, i) => s + (Number(i.baseReduced) || 0), 0);
  const totalVat8 = filteredInvoices.reduce((s, i) => s + (Number(i.vatReduced) || 0), 0);
  const totalBase31 = filteredInvoices.reduce((s, i) => s + (Number(i.baseAdditional) || 0), 0);
  const totalVat31 = filteredInvoices.reduce((s, i) => s + (Number(i.vatAdditional) || 0), 0);
  const totalRetained = filteredInvoices.reduce((s, i) => s + (Number(i.vatRetained) || 0), 0);
  const totalIgtf = filteredInvoices.reduce((s, i) => s + (Number(i.igtfAmount) || 0), 0);

  // RECONCILIATION CONTROL (RULE 4)
  // Cross-check Fiscal Book with General Ledger (Diario / Mayor)
  const companyEntries = (journalEntries || []).filter((e) => e.companyId === activeCompany.id);

  let ledgerTargetTotal = 0;
  let ledgerAccountLabel = '';
  let fiscalTargetTotal = 0;
  let bookTargetLabel = '';

  if (activeBook === 'VENTAS') {
    bookTargetLabel = 'Libro de Ventas (Base Gravada + Exento)';
    fiscalTargetTotal = bookInvoices.reduce(
      (s, i) =>
        s +
        (Number(i.baseGeneral) || 0) +
        (Number(i.baseReduced) || 0) +
        (Number(i.baseAdditional) || 0) +
        (Number(i.exemptAmount) || 0),
      0
    );
    ledgerAccountLabel = 'Cuentas de Ventas / Ingresos (Grupo 4.1)';
    companyEntries.forEach((entry) => {
      (entry.lines || []).forEach((l) => {
        if ((l.accountCode || '').startsWith('4.1') || (l.accountName || '').toLowerCase().includes('ventas')) {
          ledgerTargetTotal += (Number(l.credit) || 0) - (Number(l.debit) || 0);
        }
      });
    });
  } else {
    bookTargetLabel = 'Libro de Compras (Base Gravada + Exento)';
    fiscalTargetTotal = bookInvoices.reduce(
      (s, i) =>
        s +
        (Number(i.baseGeneral) || 0) +
        (Number(i.baseReduced) || 0) +
        (Number(i.baseAdditional) || 0) +
        (Number(i.exemptAmount) || 0),
      0
    );
    ledgerAccountLabel = 'Cuentas de Compras, Inventario y Gastos (1.1.03, 5.1, 6.1)';
    companyEntries.forEach((entry) => {
      (entry.lines || []).forEach((l) => {
        const code = l.accountCode || '';
        if (code.startsWith('1.1.03') || code.startsWith('5.1') || code.startsWith('6.1')) {
          ledgerTargetTotal += (Number(l.debit) || 0) - (Number(l.credit) || 0);
        }
      });
    });
  }

  const reconciliationDiff = Math.abs(fiscalTargetTotal - ledgerTargetTotal);
  const hasMismatch = reconciliationDiff > 0.05;

  // Invoices in this book without corresponding balanced entry in Libro Diario
  const unlinkedInvoices = bookInvoices.filter((inv) => {
    return !companyEntries.some(
      (e) =>
        e.id === inv.journalEntryId ||
        e.linkedInvoiceId === inv.id ||
        (e.referenceDoc &&
          inv.invoiceNumber &&
          e.referenceDoc.toLowerCase().includes(inv.invoiceNumber.toLowerCase()))
    );
  });

  // Distinct series in current book
  const availableSeries = Array.from(new Set(bookInvoices.map((i) => i.series || 'A')));

  // Excel export trigger
  const handleExportXLSX = () => {
    try {
      exportFiscalBookToExcel(activeCompany, filteredInvoices, activeBook, bcvRate > 0 ? bcvRate : 1);
    } catch (err) {
      console.error('Error exportando libro fiscal:', err);
    }
  };

  // Helper: recalculate invoice totals from lineItems + paymentCurrency
  const recalcInvoiceFromLines = (
    inv: FiscalInvoice,
    lines: InvoiceCatalogLine[],
    payCurrency?: 'VES' | 'USD' | 'MIXTO'
  ): FiscalInvoice => {
    const currency = payCurrency ?? inv.paymentCurrency ?? 'VES';
    const rate = inv.bcvRate > 0 ? inv.bcvRate : bcvRate > 0 ? bcvRate : 1;

    if (lines.length === 0) {
      const subtotalPlusVat =
        (Number(inv.exemptAmount) || 0) +
        (Number(inv.baseGeneral) || 0) +
        (Number(inv.vatGeneral) || 0) +
        (Number(inv.baseReduced) || 0) +
        (Number(inv.vatReduced) || 0) +
        (Number(inv.baseAdditional) || 0) +
        (Number(inv.vatAdditional) || 0);
      const igtf = currency === 'USD' ? +(subtotalPlusVat * 0.03).toFixed(2) : 0;
      const total = +(subtotalPlusVat + igtf).toFixed(2);
      return {
        ...inv,
        lineItems: [],
        paymentCurrency: currency,
        igtfAmount: igtf,
        totalWithVat: total,
        usdReferenceAmount: rate > 0 ? +(total / rate).toFixed(2) : 0,
      };
    }

    let exemptAmount = 0;
    let baseGeneral = 0;
    let vatGeneral = 0;
    let baseReduced = 0;
    let vatReduced = 0;
    let baseAdditional = 0;
    let vatAdditional = 0;

    lines.forEach((l) => {
      if (l.vatCondition === 'exento') {
        exemptAmount += l.subtotalVES;
      } else if (l.vatCondition === 'reducida_8') {
        baseReduced += l.subtotalVES;
        vatReduced += l.vatAmountVES;
      } else if (l.vatCondition === 'adicional_31') {
        baseAdditional += l.subtotalVES;
        vatAdditional += l.vatAmountVES;
      } else {
        baseGeneral += l.subtotalVES;
        vatGeneral += l.vatAmountVES;
      }
    });

    exemptAmount = +exemptAmount.toFixed(2);
    baseGeneral = +baseGeneral.toFixed(2);
    vatGeneral = +vatGeneral.toFixed(2);
    baseReduced = +baseReduced.toFixed(2);
    vatReduced = +vatReduced.toFixed(2);
    baseAdditional = +baseAdditional.toFixed(2);
    vatAdditional = +vatAdditional.toFixed(2);

    const subtotalPlusVat =
      exemptAmount + baseGeneral + vatGeneral + baseReduced + vatReduced + baseAdditional + vatAdditional;
    const igtfAmount = currency === 'USD' ? +(subtotalPlusVat * 0.03).toFixed(2) : 0;
    const totalWithVat = +(subtotalPlusVat + igtfAmount).toFixed(2);

    return {
      ...inv,
      lineItems: lines,
      paymentCurrency: currency,
      exemptAmount,
      baseGeneral,
      vatGeneral,
      baseReduced,
      vatReduced,
      baseAdditional,
      vatAdditional,
      igtfAmount,
      totalWithVat,
      usdReferenceAmount: +(totalWithVat / rate).toFixed(2),
    };
  };

  const handleAddCatalogLine = () => {
    if (!editingInvoice) return;
    const prod = companyInventory.find((i) => i.id === selectedCatalogItemId);
    if (!prod || lineQty <= 0) return;

    const cond = resolveItemVatCondition(prod);
    const vatRate = getVatRateForCondition(cond);
    const unitPrice =
      lineUnitPriceVES > 0
        ? lineUnitPriceVES
        : activeBook === 'VENTAS'
        ? prod.salePriceVES
        : prod.weightedAverageCostVES;
    const subtotalVES = +(lineQty * unitPrice).toFixed(2);
    const vatAmountVES = +(subtotalVES * (vatRate / 100)).toFixed(2);
    const totalLineVES = +(subtotalVES + vatAmountVES).toFixed(2);
    const rate = editingInvoice.bcvRate > 0 ? editingInvoice.bcvRate : bcvRate > 0 ? bcvRate : 1;

    const newLine: InvoiceCatalogLine = {
      id: 'line-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      itemId: prod.id,
      sku: prod.sku,
      name: prod.name,
      unit: prod.unit,
      quantity: lineQty,
      unitPriceVES: +unitPrice.toFixed(2),
      unitPriceUSD: +(unitPrice / rate).toFixed(2),
      unitCostCPP_VES: prod.weightedAverageCostVES,
      vatCondition: cond,
      vatRate,
      subtotalVES,
      vatAmountVES,
      totalLineVES,
    };

    const nextLines = [...(editingInvoice.lineItems || []), newLine];
    setEditingInvoice(recalcInvoiceFromLines(editingInvoice, nextLines));
    setLineQty(1);
  };

  const handleRemoveCatalogLine = (lineId: string) => {
    if (!editingInvoice) return;
    const nextLines = (editingInvoice.lineItems || []).filter((l) => l.id !== lineId);
    setEditingInvoice(recalcInvoiceFromLines(editingInvoice, nextLines));
  };

  // Create new manual invoice
  const handleOpenNew = () => {
    const activeSeriesObj =
      activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId) ||
      activeCompany.series[0];
    const prefix = activeSeriesObj?.prefix || 'A-';
    const nextInv = String(activeSeriesObj?.nextInvoiceNumber || 101).padStart(8, '0');
    const nextCtrl = String(activeSeriesObj?.nextControlNumber || 501).padStart(8, '0');
    const today = new Date().toISOString().split('T')[0];

    const rateLookup = BcvRateService.getRateForDate(today);
    const invoiceBcvRate = rateLookup.rate > 0 ? rateLookup.rate : bcvRate;

    const firstProd = companyInventory[0];
    if (firstProd) {
      setSelectedCatalogItemId(firstProd.id);
      setLineUnitPriceVES(
        activeBook === 'VENTAS' ? firstProd.salePriceVES : firstProd.weightedAverageCostVES
      );
    }
    setLineQty(1);
    setAutoSyncInvAndJournal(true);
    setOpenReceiptOnSave(activeBook === 'VENTAS');

    setEditingInvoice({
      id: 'inv-' + Date.now(),
      companyId: activeCompany.id,
      book: activeBook,
      operationNumber: bookInvoices.length + 1,
      operationDate: today,
      invoiceNumber: `${prefix}${nextInv}`,
      controlNumber: `00-${nextCtrl}`,
      series: activeSeriesObj?.prefix.replace('-', '') || 'A',
      documentType: 'Factura',
      partyRif: activeBook === 'VENTAS' ? 'V-00000000-0' : 'J-00000000-0',
      partyName: activeBook === 'VENTAS' ? 'Cliente General' : 'Proveedor Comercial',
      partyType: 'Contribuyente',
      invoicingMethodUsed: activeCompany.defaultInvoicingMethod,
      totalWithVat: 0,
      exemptAmount: 0,
      baseGeneral: 0,
      vatGeneral: 0,
      baseReduced: 0,
      vatReduced: 0,
      baseAdditional: 0,
      vatAdditional: 0,
      igtfAmount: 0,
      vatRetained: 0,
      lineItems: [],
      paymentCurrency: 'VES',
      isReceipt: activeBook === 'VENTAS',
      inventoryAdjusted: false,
      usdReferenceAmount: 0,
      bcvRate: invoiceBcvRate,
      notes: '',
    });
    setShowModal(true);
  };

  const handleSaveModal = async () => {
    if (!editingInvoice) return;
    let workingInvoice: FiscalInvoice = { ...editingInvoice };
    const hasCatalogLines = (workingInvoice.lineItems?.length || 0) > 0;
    const effectiveRate = workingInvoice.bcvRate > 0 ? workingInvoice.bcvRate : bcvRate;

    // Auto-process stock & journal entries when catalog items are attached and not yet adjusted
    if (autoSyncInvAndJournal && hasCatalogLines && !workingInvoice.inventoryAdjusted) {
      const lines = workingInvoice.lineItems || [];

      if (workingInvoice.book === 'VENTAS') {
        // 1. Deduct stock for each sold catalog item
        if (onSaveInventoryItem) {
          for (const line of lines) {
            if (!line.itemId) continue;
            const prod = companyInventory.find((i) => i.id === line.itemId);
            if (prod) {
              await onSaveInventoryItem({
                ...prod,
                currentStock: Math.max(0, +(prod.currentStock - line.quantity).toFixed(4)),
              });
            }
          }
        }

        // 2. Generate Sales Revenue Entry & Cost of Sales (CPP) Entry
        if (onSaveJournalEntry) {
          const baseEntryNum = companyEntries.length + 1;
          const salesEntry = buildSalesInvoiceJournalEntry({
            invoice: workingInvoice,
            entryNumber: baseEntryNum,
            bcvRate: effectiveRate,
          });
          workingInvoice.journalEntryId = salesEntry.id;

          const cosEntry = buildCostOfSalesJournalEntry({
            companyId: activeCompany.id,
            entryNumber: baseEntryNum + 1,
            date: workingInvoice.operationDate,
            invoiceNumber: workingInvoice.invoiceNumber,
            partyName: workingInvoice.partyName,
            lineItems: lines,
            inventoryItems: companyInventory,
            bcvRate: effectiveRate,
            linkedInvoiceId: workingInvoice.id,
          });
          if (cosEntry) {
            workingInvoice.costOfSalesEntryId = cosEntry.id;
          }

          workingInvoice.inventoryAdjusted = true;
          await onSaveInvoice(workingInvoice);
          await onSaveJournalEntry(salesEntry, workingInvoice);
          if (cosEntry) {
            await onSaveJournalEntry(cosEntry);
          }

          onToast?.(
            `Factura ${workingInvoice.invoiceNumber} guardada: stock descontado y Costo de Ventas (CPP) contabilizado.`
          );
          setShowModal(false);
          setEditingInvoice(null);
          if (openReceiptOnSave) {
            setPreviewInvoice(workingInvoice);
          }
          return;
        }
      } else if (workingInvoice.book === 'COMPRAS') {
        // Add stock & recalculate CPP for each purchased catalog item
        if (onSaveInventoryItem) {
          for (const line of lines) {
            if (!line.itemId) continue;
            const prod = companyInventory.find((i) => i.id === line.itemId);
            if (prod) {
              await onSaveInventoryItem(
                applyPurchaseToInventoryItem({
                  existingItem: prod,
                  companyId: activeCompany.id,
                  quantity: line.quantity,
                  unitCostVES: line.unitPriceVES,
                  bcvRate: effectiveRate,
                  vatCondition: line.vatCondition,
                })
              );
            }
          }
        }
        workingInvoice.inventoryAdjusted = true;
      }
    }

    await onSaveInvoice(workingInvoice);
    setShowModal(false);
    setEditingInvoice(null);
    if (openReceiptOnSave) {
      setPreviewInvoice(workingInvoice);
    }
  };

  const handleExportCSV = () => {
    const headers = [
      'Nro Operación',
      'Fecha',
      'RIF',
      'Nombre / Razón Social',
      'Nro Factura',
      'Nro Control',
      'Serie',
      'Tipo Doc',
      'Total con IVA (Bs.)',
      'Exento (Bs.)',
      'Base 16% (Bs.)',
      'IVA 16% (Bs.)',
      'Base 8% (Bs.)',
      'IVA 8% (Bs.)',
      'Base 31% (Bs.)',
      'IVA 31% (Bs.)',
      'IVA Retenido (Bs.)',
      'Comprobante Retención',
      'Ref USD',
    ];

    const rows = filteredInvoices.map((inv) => [
      inv.operationNumber,
      inv.operationDate,
      inv.partyRif,
      `"${inv.partyName.replace(/"/g, '""')}"`,
      inv.invoiceNumber,
      inv.controlNumber,
      inv.series,
      inv.documentType,
      inv.totalWithVat.toFixed(2),
      inv.exemptAmount.toFixed(2),
      inv.baseGeneral.toFixed(2),
      inv.vatGeneral.toFixed(2),
      inv.baseReduced.toFixed(2),
      inv.vatReduced.toFixed(2),
      inv.baseAdditional.toFixed(2),
      inv.vatAdditional.toFixed(2),
      (inv.vatRetained || 0).toFixed(2),
      inv.retentionVoucherNumber || '',
      (inv.usdReferenceAmount || 0).toFixed(2),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [headers.join(';'), ...rows.map((e) => e.join(';'))].join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `Libro_${activeBook}_${activeCompany.rif}_${activeCompany.fiscalPeriod}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Check for non-compliant invoicing methods after digital regime enforcement (REGLA 3.c)
  const nonCompliantInvoices = bookInvoices.filter(
    (i) => i.operationDate >= NEW_INVOICING_REGIME_EFFECTIVE_DATE && i.invoicingMethodUsed === 'forma_libre'
  );

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Non-compliant emission warning banner (REGLA 3.c) */}
      {nonCompliantInvoices.length > 0 && (
        <div className="bg-[#261318] border-2 border-red-500/80 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5 text-red-200 no-print animate-fade-in shadow-xl">
          <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-red-200 font-serif-cpa">
              ⚠️ Alerta de Transición Tecnológica SENIAT (Providencia SNAT/2026/00093, Gaceta Oficial 43.484)
            </h4>
            <p className="text-xs text-red-300 leading-relaxed">
              Se detectaron <strong className="text-white underline">{nonCompliantInvoices.length} factura(s)</strong> con fecha igual o posterior al <strong>19 de abril de 2027</strong> registradas con el medio 'Forma Libre' (papel).
              Bajo la Providencia SNAT/2026/00093, una vez cumplido el plazo de transición de 180 días, las formas libres preimpresas pierden vigencia jurídica, siendo obligatorio emitir comprobantes a través de la <strong>App o Portal del SENIAT</strong>, <strong>Imprenta Digital / Proveedor Tecnológico</strong> o <strong>Máquina Fiscal</strong> autorizada.
            </p>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl print-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3.5 max-w-3xl">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={activeCompany.name || 'Contabilidad Fácil'}
              className="mt-0.5"
            />
            <div className="space-y-1.5">
              <div className="text-[11px] text-[#f5de8f] font-medium leading-relaxed bg-[#1b1928] border border-[#d4af37]/40 px-3 py-1.5 rounded-xl">
                Formato de referencia según el Reglamento de la Ley del IVA y la Providencia 0071. La Providencia SNAT/2026/00093 (Gaceta Oficial 43.484) sobre facturación entra en vigencia el 19 de abril de 2027. Verifique el formato vigente con el SENIAT o con su contador.
              </div>
              <h2 className="text-xl font-bold text-white font-serif-cpa pt-0.5">
                Libro de {activeBook === 'VENTAS' ? 'Ventas' : 'Compras'} Contable y Fiscal
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers">
                <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                {activeCompany.rif} • <strong>Período:</strong> {activeCompany.fiscalPeriod} •{' '}
                <strong>Moneda Legal:</strong> Bolívares (Bs.)
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              onClick={handleExportXLSX}
              className="py-2 px-3 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              title="Descargar libro en formato Excel (.xlsx) editable"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Excel (.xlsx)</span>
            </button>
            {onOpenGoogleSheets && (
              <button
                onClick={onOpenGoogleSheets}
                className="py-2 px-3 rounded-xl bg-[#132820] hover:bg-[#1a382c] border border-emerald-500/50 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="Exportar directamente a Google Sheets y guardar en Drive"
              >
                <Cloud className="w-4 h-4 text-emerald-400" />
                <span>Google Sheets</span>
              </button>
            )}
            <button
              onClick={() => onOpenImportModal(activeBook)}
              className="py-2 px-3 rounded-xl bg-[#232014] hover:bg-[#38311a] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              title="Subir archivo Excel o CSV para cargar facturas automáticamente"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#d4af37]" />
              <span>Importar Facturas ({activeBook === 'VENTAS' ? 'Ventas' : 'Compras'})</span>
            </button>
            {StorageService.getImportBatches(activeCompany.id).length > 0 && (
              <button
                onClick={() => setShowUndoBatchConfirm(true)}
                className="py-2 px-3 rounded-xl bg-red-950/70 hover:bg-red-900 border border-red-600/50 text-red-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="Deshacer el último lote de facturas importadas"
              >
                <RotateCcw className="w-4 h-4 text-red-400" />
                <span className="hidden sm:inline">Deshacer Lote</span>
              </button>
            )}
            <button
              onClick={() => window.print()}
              className="py-2 px-3 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Imprimir</span>
            </button>
            {onOpenPhotoCapture && (
              <button
                onClick={() => onOpenPhotoCapture(activeBook)}
                className="py-2 px-3 rounded-xl bg-[#2a1e38] hover:bg-[#3b2a4f] border border-purple-500/50 text-purple-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
                title="Escanear factura física o PDF con lectura óptica para extraer datos automáticamente"
              >
                <Camera className="w-4 h-4 text-purple-400" />
                <span>Escanear Foto/PDF</span>
              </button>
            )}
            <button
              onClick={handleOpenNew}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar {activeBook === 'VENTAS' ? 'Venta' : 'Compra'}</span>
            </button>
          </div>
        </div>

        {/* Tab Switcher & Filter Tools */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex bg-[#191924] p-1 rounded-xl border border-[#2c2b3e]">
            <button
              onClick={() => setActiveBook('VENTAS')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeBook === 'VENTAS'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro de Ventas ({invoices.filter((i) => i.companyId === activeCompany.id && i.book === 'VENTAS').length})
            </button>
            <button
              onClick={() => setActiveBook('COMPRAS')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeBook === 'COMPRAS'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro de Compras ({invoices.filter((i) => i.companyId === activeCompany.id && i.book === 'COMPRAS').length})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Series Filter */}
            <div className="flex items-center gap-1.5 bg-[#171622] px-2.5 py-1 rounded-xl border border-[#2e2d42] text-xs">
              <Sliders className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="text-gray-400">Serie:</span>
              <select
                value={selectedSeries}
                onChange={(e) => setSelectedSeries(e.target.value)}
                className="bg-transparent text-amber-300 font-semibold focus:outline-none"
              >
                <option value="TODAS" className="bg-[#14141c]">Todas las series</option>
                {availableSeries.map((s) => (
                  <option key={s} value={s} className="bg-[#14141c]">
                    Serie {s}
                  </option>
                ))}
              </select>
            </div>

            {/* Medio de Emisión Filter (REGLA 3.b) */}
            <div className="flex items-center gap-1.5 bg-[#171622] px-2.5 py-1 rounded-xl border border-[#2e2d42] text-xs">
              <Filter className="w-3.5 h-3.5 text-[#d4af37]" />
              <span className="text-gray-400">Medio:</span>
              <select
                value={selectedMethod}
                onChange={(e) => setSelectedMethod(e.target.value)}
                className="bg-transparent text-amber-300 font-semibold focus:outline-none"
              >
                <option value="TODOS" className="bg-[#14141c]">Todos los medios</option>
                <option value="portal_app_seniat" className="bg-[#14141c]">App o Portal SENIAT</option>
                <option value="proveedor_tecnologico" className="bg-[#14141c]">Imprenta Digital / Prov. Tecnológico</option>
                <option value="maquina_fiscal" className="bg-[#14141c]">Máquina Fiscal</option>
                <option value="forma_libre" className="bg-[#14141c]">Forma Libre (Papel)</option>
              </select>
            </div>

            {/* Search */}
            <div className="relative w-48 sm:w-60">
              <input
                type="text"
                placeholder="Buscar RIF, factura, cliente..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-1.5 pl-8 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
              />
              <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-2.5" />
            </div>
          </div>
        </div>
      </div>

      {/* RECONCILIATION AUDIT WARNING & RESOLUTION ACTIONS */}
      {(hasMismatch || unlinkedInvoices.length > 0) && (
        <div className="bg-[#241312] border-2 border-red-500/80 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4 animate-fade-in no-print">
          <div className="flex items-start gap-3.5">
            <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-red-200">
                  ⚠️ Control de Verificación: Descuadre detectado entre {activeBook === 'VENTAS' ? 'Libro de Ventas' : 'Libro de Compras'} y Libro Diario
                </h4>
                <span className="text-xs bg-red-950 text-red-300 font-mono font-bold px-2.5 py-0.5 rounded-full border border-red-600/50">
                  Diferencia exacta: Bs. {reconciliationDiff.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                El total del {bookTargetLabel} es{' '}
                <strong className="text-white font-mono-numbers">
                  Bs. {fiscalTargetTotal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>
                , mientras que el saldo acumulado en el Libro Diario ({ledgerAccountLabel}) es{' '}
                <strong className="text-amber-300 font-mono-numbers">
                  Bs. {ledgerTargetTotal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>
                .
              </p>
            </div>
          </div>

          {/* Actionable Unlinked Invoices List */}
          {unlinkedInvoices.length > 0 && (
            <div className="bg-[#180e0e] border border-red-800/60 rounded-xl p-3 sm:p-4 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h5 className="text-xs font-bold text-amber-300 flex items-center gap-1.5 uppercase tracking-wide">
                  <span>Facturas pendientes sin asiento en Libro Diario ({unlinkedInvoices.length})</span>
                </h5>
                <span className="text-[11px] text-gray-400">
                  Seleccione la acción para cuadrar los libros:
                </span>
              </div>

              {/* Resolution Explanation Banner */}
              <div className="p-2.5 bg-black/40 rounded-lg border border-red-900/40 text-xs text-gray-300 space-y-1">
                <p className="font-semibold text-amber-200">¿Cuál de las dos opciones corrige el descuadre?</p>
                <p className="text-[11px] leading-relaxed">
                  • <strong className="text-emerald-300">Generar asiento:</strong> Úselo si la factura corresponde a una operación mercantil <strong>real</strong> que debe constar en la contabilidad general de la empresa. El sistema creará de inmediato el asiento equilibrado debitando las cuentas por cobrar/gastos y acreditando ventas/IVA.
                </p>
                <p className="text-[11px] leading-relaxed">
                  • <strong className="text-rose-300">Eliminar factura:</strong> Úselo si la factura fue cargada por <strong>error</strong>, es un borrador duplicado o una prueba de ejemplo que no debe figurar en el libro fiscal ni en el balance.
                </p>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {unlinkedInvoices.map((uInv) => (
                  <div
                    key={uInv.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 bg-[#231213] rounded-lg border border-red-700/40 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-white font-mono-numbers">
                          Factura {uInv.invoiceNumber}
                        </span>
                        <span className="text-gray-400 font-mono-numbers text-[11px]">
                          ({uInv.operationDate})
                        </span>
                        <span className="text-amber-300 font-bold font-mono-numbers">
                          Bs. {uInv.totalWithVat.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </span>
                        {uInv.isSampleData && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 py-0.2 rounded font-sans font-bold">
                            DATOS DE EJEMPLO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-gray-300 truncate">
                        {uInv.partyName} (RIF: {uInv.partyRif})
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {onGenerateJournalEntry && (
                        <button
                          onClick={() => onGenerateJournalEntry(uInv.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors flex items-center gap-1 shadow"
                          title="Crear automáticamente el asiento contable balanceado en el Libro Diario"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Generar asiento</span>
                        </button>
                      )}
                      <button
                        onClick={() => onDeleteInvoice(uInv.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-950/80 hover:bg-rose-900 border border-rose-700 text-rose-200 text-xs font-semibold transition-colors flex items-center gap-1"
                        title="Eliminar esta factura por ser inválida o duplicada"
                      >
                        <Trash2 className="w-3 h-3 text-rose-400" />
                        <span>Eliminar factura</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!hasMismatch && companyEntries.length > 0 && (
        <div className="bg-[#121c15] border border-emerald-500/40 rounded-xl p-3 flex items-center justify-between gap-3 text-xs text-emerald-300 no-print">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>Control de Verificación Conforme:</strong> El {bookTargetLabel} coincide exactamente al 100% con los asientos del Libro Diario (Bs. {fiscalTargetTotal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}).
            </span>
          </div>
          <span className="font-mono text-[11px] bg-emerald-950 px-2 py-0.5 rounded text-emerald-200">
            Diferencia: Bs. 0,00
          </span>
        </div>
      )}

      {/* Main Table in SENIAT Format */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-2xl print-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#161524] text-gray-400 border-b border-[#252438]">
                <th className="py-2.5 px-2 text-center w-12">Op.</th>
                <th className="py-2.5 px-2 text-left w-20">Fecha</th>
                <th className="py-2.5 px-2 text-left w-28">RIF</th>
                <th className="py-2.5 px-3 text-left min-w-[180px]">
                  {activeBook === 'VENTAS' ? 'Cliente / Razón Social' : 'Proveedor / Razón Social'}
                </th>
                <th className="py-2.5 px-2 text-left w-24">N° Factura</th>
                <th className="py-2.5 px-2 text-left w-24">N° Control</th>
                <th className="py-2.5 px-1.5 text-center w-12">Serie</th>
                <th className="py-2.5 px-2 text-right w-28 text-white">Total con IVA</th>
                <th className="py-2.5 px-2 text-right w-24 text-gray-400">Exento</th>
                <th className="py-2.5 px-2 text-right w-24 text-emerald-300">Base 16%</th>
                <th className="py-2.5 px-2 text-right w-24 text-amber-300">IVA 16%</th>
                <th className="py-2.5 px-2 text-right w-20 text-gray-400">Base 8%</th>
                <th className="py-2.5 px-2 text-right w-20 text-gray-400">IVA 8%</th>
                <th className="py-2.5 px-2 text-right w-24 text-emerald-400">IVA Retenido</th>
                <th className="py-2.5 px-2 text-left w-24 text-gray-400">Comprobante Ret.</th>
                <th className="py-2.5 px-2 text-right w-20 text-blue-300">Ref USD</th>
                <th className="py-2.5 px-2 text-center w-28">Medio Emisión</th>
                <th className="py-2.5 px-2 text-center min-w-[130px] no-print">
                  {activeBook === 'VENTAS' ? 'Cobro / Saldo' : 'Pago / Saldo'}
                </th>
                <th className="py-2.5 px-2 text-center w-16 no-print">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2e]">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={19} className="py-12 px-4 text-center">
                    <div className="max-w-lg mx-auto space-y-3">
                      <div className="w-12 h-12 mx-auto rounded-full bg-[#1e1c2a] border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37]">
                        <FileSpreadsheet className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <h4 className="font-bold text-sm text-white font-serif-cpa">
                          Libro de {activeBook === 'VENTAS' ? 'Ventas' : 'Compras'} sin Facturas Registradas
                        </h4>
                        <p className="text-xs text-gray-400 leading-relaxed">
                          La aplicación no emite facturas directamente: recibe las facturas que el negocio ya emite con la app o portal del SENIAT, una imprenta digital / proveedor tecnológico o una máquina fiscal, y las convierte en libros oficiales, Forma 30 IVA y asientos contables automáticos.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-2 no-print">
                        <button
                          onClick={() => onOpenImportModal(activeBook)}
                          className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Importar Facturas (.xlsx / .csv)</span>
                        </button>
                        <button
                          onClick={handleOpenNew}
                          className="px-3.5 py-1.5 rounded-lg bg-[#222131] hover:bg-[#2c2b3e] border border-[#3b3a54] text-gray-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Registrar Comprobante</span>
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv, idx) => (
                  <tr key={inv.id} className="hover:bg-[#161625] transition-colors">
                    <td className="py-2 px-2 text-center font-mono-numbers text-gray-400">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-2 font-mono-numbers text-gray-300">
                      {inv.operationDate}
                    </td>
                    <td className="py-2 px-2 font-mono-numbers text-amber-200 font-semibold">
                      {inv.partyRif}
                    </td>
                    <td className="py-2 px-3 text-white font-medium truncate max-w-[200px]" title={inv.partyName}>
                      {inv.partyName}
                    </td>
                    <td className="py-2 px-2 font-mono-numbers text-gray-200">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span>{inv.invoiceNumber}</span>
                        {inv.isSampleData && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 py-0.2 rounded font-sans font-bold">
                            DATOS DE EJEMPLO
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-2 font-mono-numbers text-gray-400">
                      {inv.controlNumber}
                    </td>
                    <td className="py-2 px-1.5 text-center font-mono-numbers font-bold text-[#d4af37]">
                      {inv.series}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers font-bold text-white">
                      Bs. {inv.totalWithVat.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-gray-400">
                      {inv.exemptAmount > 0 ? `Bs. ${inv.exemptAmount.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-emerald-300">
                      {inv.baseGeneral > 0 ? `Bs. ${inv.baseGeneral.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-amber-300 font-semibold">
                      {inv.vatGeneral > 0 ? `Bs. ${inv.vatGeneral.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-gray-400">
                      {inv.baseReduced > 0 ? `Bs. ${inv.baseReduced.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-gray-400">
                      {inv.vatReduced > 0 ? `Bs. ${inv.vatReduced.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-emerald-400 font-semibold">
                      {inv.vatRetained > 0 ? `Bs. ${inv.vatRetained.toFixed(2)}` : '-'}
                    </td>
                    <td className="py-2 px-2 font-mono-numbers text-gray-400 truncate max-w-[100px]" title={inv.retentionVoucherNumber}>
                      {inv.retentionVoucherNumber || '-'}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-numbers text-blue-300">
                      {inv.usdReferenceAmount ? `$${inv.usdReferenceAmount.toFixed(2)}` : '-'}
                    </td>

                    {/* Medio de Emisión (REGLAS 3.a, 3.b, 3.c) */}
                    <td className="py-2 px-2 text-center">
                      <div className="flex flex-col items-center gap-0.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
                            inv.invoicingMethodUsed === 'portal_app_seniat'
                              ? 'bg-rose-950/70 border-rose-500/50 text-rose-300'
                              : inv.invoicingMethodUsed === 'proveedor_tecnologico'
                              ? 'bg-blue-950/70 border-blue-500/50 text-blue-300'
                              : inv.invoicingMethodUsed === 'maquina_fiscal'
                              ? 'bg-purple-950/70 border-purple-500/50 text-purple-300'
                              : 'bg-gray-800 border-gray-600 text-gray-300'
                          }`}
                        >
                          {inv.invoicingMethodUsed === 'portal_app_seniat'
                            ? 'App SENIAT'
                            : inv.invoicingMethodUsed === 'proveedor_tecnologico'
                            ? 'Prov. Tec.'
                            : inv.invoicingMethodUsed === 'maquina_fiscal'
                            ? 'Máq. Fiscal'
                            : 'Forma Libre'}
                        </span>
                        {inv.operationDate >= NEW_INVOICING_REGIME_EFFECTIVE_DATE && inv.invoicingMethodUsed === 'forma_libre' && (
                          <span
                            className="text-[9px] bg-red-950 text-red-300 border border-red-500/60 px-1 py-0.2 rounded font-bold"
                            title="Medio no vigente a partir del 19 de abril de 2027 según Providencia SNAT/2026/00093"
                          >
                            ⚠️ No vigente
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Status & Cobro / Pago */}
                    <td className="py-2 px-2 text-center no-print">
                      {(() => {
                        const summary = StorageService.getInvoicePaymentSummary(inv, companyEntries);
                        const isSettled = summary.pendingVES <= 0.05;
                        const statusLabel =
                          summary.status === 'cobrada'
                            ? 'Cobrada'
                            : summary.status === 'pagada'
                            ? 'Pagada'
                            : summary.status === 'parcial'
                            ? 'Parcial'
                            : 'Pendiente';

                        return (
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isSettled
                                  ? 'bg-emerald-950/70 text-emerald-300 border-emerald-600/50'
                                  : summary.status === 'parcial'
                                  ? 'bg-amber-950/70 text-amber-300 border-amber-600/50'
                                  : 'bg-rose-950/70 text-rose-300 border-rose-600/50'
                              }`}
                            >
                              {statusLabel}
                            </span>
                            {!isSettled && (
                              <>
                                <span className="text-[10px] text-amber-200 font-mono-numbers">
                                  Saldo: Bs. {summary.pendingVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                                </span>
                                {onRegisterInvoicePayment && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPaymentModal(inv, summary.pendingVES)}
                                    className="px-2 py-1 rounded-lg bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/60 text-[#f5de8f] text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <Wallet className="w-3 h-3 text-[#d4af37]" />
                                    <span>{inv.book === 'VENTAS' ? 'Registrar cobro' : 'Registrar pago'}</span>
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    {/* Actions: Receipt Preview, Edit & Delete */}
                    <td className="py-2 px-2 text-center no-print">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => setPreviewInvoice(inv)}
                          className="p-1 text-gray-400 hover:text-emerald-300 hover:bg-white/5 rounded transition-colors cursor-pointer"
                          title="Ver / Imprimir Recibo o Factura"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            const firstProd = companyInventory[0];
                            if (firstProd) {
                              setSelectedCatalogItemId(firstProd.id);
                              setLineUnitPriceVES(
                                inv.book === 'VENTAS'
                                  ? firstProd.salePriceVES
                                  : firstProd.weightedAverageCostVES
                              );
                            }
                            setAutoSyncInvAndJournal(!inv.inventoryAdjusted);
                            setOpenReceiptOnSave(Boolean(inv.isReceipt));
                            setEditingInvoice(inv);
                            setShowModal(true);
                          }}
                          className="p-1 text-gray-400 hover:text-amber-300 hover:bg-white/5 rounded transition-colors cursor-pointer"
                          title="Editar factura"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setInvoiceToDelete(inv)}
                          className="p-1 text-gray-400 hover:text-red-400 hover:bg-red-950/40 rounded transition-colors cursor-pointer"
                          title="Eliminar factura"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-[#171626] font-semibold text-xs border-t-2 border-[#3b3855]">
                <td colSpan={7} className="py-3 px-3 text-right text-gray-300 font-bold uppercase">
                  TOTALES LIBRO DE {activeBook}:
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers font-bold text-white">
                  Bs. {totalWithVat.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-gray-300">
                  Bs. {totalExempt.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-emerald-300">
                  Bs. {totalBase16.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-amber-300 font-bold">
                  Bs. {totalVat16.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-gray-400">
                  Bs. {totalBase8.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-gray-400">
                  Bs. {totalVat8.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td className="py-3 px-2 text-right font-mono-numbers text-emerald-400 font-bold">
                  Bs. {totalRetained.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </td>
                <td colSpan={5}></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Delete Invoice Confirmation Modal */}
      {invoiceToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-red-600/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 text-red-400" />
              <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                Eliminar Registro de {activeBook}
              </h3>
            </div>
            <p className="text-sm text-gray-300">
              ¿Está seguro de eliminar la Factura N°{' '}
              <strong className="text-white">{invoiceToDelete.invoiceNumber}</strong> (Control:{' '}
              {invoiceToDelete.controlNumber}) emitida a{' '}
              <strong className="text-amber-300">{invoiceToDelete.partyName}</strong> por un total
              de Bs. {invoiceToDelete.totalWithVat.toLocaleString('es-VE')}?
            </p>
            <div className="p-3 bg-red-950/30 rounded-xl border border-red-900/60 text-xs text-red-200">
              Esta acción recalculará automáticamente el Débito/Crédito Fiscal del período, el
              Borrador de Declaración de IVA y los totales del Libro.
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setInvoiceToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteInvoice(invoiceToDelete.id);
                  setInvoiceToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Eliminar Registro
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual / Edit Invoice Modal */}
      {showModal && editingInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                {editingInvoice.id.startsWith('inv-') ? 'Registrar Factura' : 'Editar Factura'} - Libro de {activeBook}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Fecha Emisión:</label>
                <input
                  type="date"
                  value={editingInvoice.operationDate}
                  onChange={(e) => {
                    const newDate = e.target.value;
                    const lookup = BcvRateService.getRateForDate(newDate);
                    const newRate = lookup.rate > 0 ? lookup.rate : editingInvoice.bcvRate;
                    setEditingInvoice({
                      ...editingInvoice,
                      operationDate: newDate,
                      bcvRate: newRate,
                      usdReferenceAmount: +(editingInvoice.totalWithVat / newRate).toFixed(2),
                    });
                  }}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
                <div className="text-[10px] text-amber-300/90 font-mono-numbers mt-1 flex items-center justify-between">
                  <span>Tasa BCV fecha: Bs. {editingInvoice.bcvRate.toFixed(2)}</span>
                  <span className="text-gray-400">
                    {BcvRateService.getRateForDate(editingInvoice.operationDate).source === 'AUTO' ? 'Oficial' : 'Manual'}
                  </span>
                </div>
              </div>
              <div>
                <label className="text-gray-400 block mb-1">N° de Factura:</label>
                <input
                  type="text"
                  value={editingInvoice.invoiceNumber}
                  onChange={(e) =>
                    setEditingInvoice({ ...editingInvoice, invoiceNumber: e.target.value })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">N° de Control:</label>
                <input
                  type="text"
                  value={editingInvoice.controlNumber}
                  onChange={(e) =>
                    setEditingInvoice({ ...editingInvoice, controlNumber: e.target.value })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Serie:</label>
                <input
                  type="text"
                  value={editingInvoice.series}
                  onChange={(e) =>
                    setEditingInvoice({ ...editingInvoice, series: e.target.value.toUpperCase() })
                  }
                  placeholder="ej. A, B"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white uppercase focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">RIF {activeBook === 'VENTAS' ? 'Cliente' : 'Proveedor'}:</label>
                <input
                  type="text"
                  value={editingInvoice.partyRif}
                  onChange={(e) =>
                    setEditingInvoice({ ...editingInvoice, partyRif: e.target.value.toUpperCase() })
                  }
                  placeholder="ej. J-12345678-9"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-amber-200 font-mono-numbers uppercase focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Razón Social:</label>
                <input
                  type="text"
                  value={editingInvoice.partyName}
                  onChange={(e) =>
                    setEditingInvoice({ ...editingInvoice, partyName: e.target.value })
                  }
                  placeholder="Nombre o empresa"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            {/* Catalog Line Items Builder (Connected to Inventory CPP) */}
            <div className="bg-[#141724] border border-emerald-700/40 rounded-xl p-3.5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <Package className="w-4 h-4 text-emerald-400" />
                  Ítems desde Catálogo de Inventario (Opcional)
                </span>
                {editingInvoice.inventoryAdjusted && (
                  <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-700/50 px-2 py-0.5 rounded-full font-semibold">
                    ✓ Inventario ya procesado
                  </span>
                )}
              </div>

              {companyInventory.length === 0 ? (
                <p className="text-[11px] text-gray-400">
                  No hay productos registrados en el catálogo de esta empresa. Puede cargarlos en el módulo Inventario o ingresar los montos abajo manualmente.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-6">
                      <label className="text-[11px] text-gray-400 block mb-1">Producto:</label>
                      <select
                        value={selectedCatalogItemId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedCatalogItemId(id);
                          const found = companyInventory.find((i) => i.id === id);
                          if (found) {
                            setLineUnitPriceVES(
                              activeBook === 'VENTAS'
                                ? found.salePriceVES
                                : found.weightedAverageCostVES
                            );
                          }
                        }}
                        className="w-full bg-[#0d0d14] border border-[#343650] rounded-lg px-2.5 py-1.5 text-white"
                      >
                        {companyInventory.map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.sku} • {it.name} (Stock: {it.currentStock} {it.unit})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] text-gray-400 block mb-1">Cantidad:</label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        value={lineQty}
                        onChange={(e) => setLineQty(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#0d0d14] border border-[#343650] rounded-lg px-2 py-1.5 text-white font-mono-numbers"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="text-[11px] text-gray-400 block mb-1">P. Unit (Bs.):</label>
                      <input
                        type="number"
                        step="0.01"
                        value={lineUnitPriceVES}
                        onChange={(e) => setLineUnitPriceVES(parseFloat(e.target.value) || 0)}
                        className="w-full bg-[#0d0d14] border border-[#343650] rounded-lg px-2 py-1.5 text-amber-200 font-mono-numbers"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddCatalogLine}
                        className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar</span>
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const selectedProd = companyInventory.find((i) => i.id === selectedCatalogItemId);
                    if (selectedProd && activeBook === 'VENTAS' && lineQty > selectedProd.currentStock) {
                      return (
                        <div className="text-[11px] text-amber-300 bg-amber-950/40 border border-amber-700/50 rounded-lg px-2.5 py-1.5">
                          Aviso: La cantidad ({lineQty}) supera el stock actual ({selectedProd.currentStock}{' '}
                          {selectedProd.unit}).
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {(editingInvoice.lineItems?.length || 0) > 0 && (
                    <div className="border border-[#2b2e44] rounded-lg overflow-hidden">
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr className="bg-[#10121d] text-gray-400 border-b border-[#25283d]">
                            <th className="py-1.5 px-2 text-left">Producto</th>
                            <th className="py-1.5 px-2 text-center">Cant.</th>
                            <th className="py-1.5 px-2 text-right">P. Unit</th>
                            <th className="py-1.5 px-2 text-center">IVA</th>
                            <th className="py-1.5 px-2 text-right">Total Bs.</th>
                            <th className="py-1.5 px-2 w-8"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1f2235]">
                          {editingInvoice.lineItems!.map((line) => (
                            <tr key={line.id}>
                              <td className="py-1.5 px-2 text-white">
                                <span className="text-amber-300 font-mono-numbers mr-1">{line.sku}</span>
                                {line.name}
                              </td>
                              <td className="py-1.5 px-2 text-center font-mono-numbers">
                                {line.quantity} {line.unit || 'u'}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-numbers">
                                {line.unitPriceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-1.5 px-2 text-center">
                                {line.vatRate === 0 ? 'Exento' : `${line.vatRate}%`}
                              </td>
                              <td className="py-1.5 px-2 text-right font-mono-numbers font-semibold text-emerald-300">
                                {line.totalLineVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                              </td>
                              <td className="py-1.5 px-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCatalogLine(line.id)}
                                  className="text-red-400 hover:text-red-300 px-1"
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {/* Payment currency & IGTF 3% + Sync options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#25283d]">
                <div>
                  <label className="text-[11px] text-gray-400 block mb-1">
                    Moneda de Pago (Control IGTF 3%):
                  </label>
                  <select
                    value={editingInvoice.paymentCurrency || 'VES'}
                    onChange={(e) => {
                      const curr = e.target.value as 'VES' | 'USD' | 'MIXTO';
                      setEditingInvoice(
                        recalcInvoiceFromLines(
                          editingInvoice,
                          editingInvoice.lineItems || [],
                          curr
                        )
                      );
                    }}
                    className="w-full bg-[#0d0d14] border border-[#343650] rounded-lg px-2.5 py-1.5 text-white"
                  >
                    <option value="VES">Bolívares (VES / Pago Móvil / Transf.)</option>
                    <option value="USD">Divisas Efectivo / Zelle (Aplica IGTF 3%)</option>
                    <option value="MIXTO">Crédito / Mixto</option>
                  </select>
                </div>
                <div className="flex flex-col justify-center gap-1.5">
                  {(editingInvoice.lineItems?.length || 0) > 0 && !editingInvoice.inventoryAdjusted && (
                    <label className="flex items-center gap-2 cursor-pointer text-[11px] text-emerald-300 font-semibold">
                      <input
                        type="checkbox"
                        checked={autoSyncInvAndJournal}
                        onChange={(e) => setAutoSyncInvAndJournal(e.target.checked)}
                        className="rounded border-[#343650] text-emerald-500"
                      />
                      <span>
                        {activeBook === 'VENTAS'
                          ? 'Descontar stock + Asiento Venta & Costo CPP'
                          : 'Sumar stock y recalcular CPP en Inventario'}
                      </span>
                    </label>
                  )}
                  <label className="flex items-center gap-2 cursor-pointer text-[11px] text-amber-200 font-semibold">
                    <input
                      type="checkbox"
                      checked={openReceiptOnSave}
                      onChange={(e) => {
                        setOpenReceiptOnSave(e.target.checked);
                        setEditingInvoice({ ...editingInvoice, isReceipt: e.target.checked });
                      }}
                      className="rounded border-[#343650] text-[#d4af37]"
                    />
                    <span>Abrir Recibo / Vista Imprimible al guardar</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Tax Breakdown Fields */}
            <div className="bg-[#181726] p-4 rounded-xl border border-[#2d2b40] space-y-3 text-xs">
              <span className="font-semibold text-amber-300 block">
                Bases Imponibles e Impuestos (Bs.):
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div>
                  <label className="text-gray-400 block mb-1">Base 16%:</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingInvoice.baseGeneral}
                    onChange={(e) => {
                      const bg = parseFloat(e.target.value) || 0;
                      const vat = +(bg * 0.16).toFixed(2);
                      const sub =
                        bg +
                        vat +
                        editingInvoice.exemptAmount +
                        editingInvoice.baseReduced +
                        editingInvoice.vatReduced +
                        editingInvoice.baseAdditional +
                        editingInvoice.vatAdditional;
                      const igtf =
                        editingInvoice.paymentCurrency === 'USD' ? +(sub * 0.03).toFixed(2) : 0;
                      const total = +(sub + igtf).toFixed(2);
                      setEditingInvoice({
                        ...editingInvoice,
                        baseGeneral: bg,
                        vatGeneral: vat,
                        igtfAmount: igtf,
                        totalWithVat: total,
                        usdReferenceAmount: +(total / bcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-emerald-300 font-mono-numbers"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">IVA 16%:</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingInvoice.vatGeneral}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        vatGeneral: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-amber-300 font-mono-numbers"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Exento:</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingInvoice.exemptAmount}
                    onChange={(e) => {
                      const ex = parseFloat(e.target.value) || 0;
                      const sub =
                        editingInvoice.baseGeneral +
                        editingInvoice.vatGeneral +
                        ex +
                        editingInvoice.baseReduced +
                        editingInvoice.vatReduced +
                        editingInvoice.baseAdditional +
                        editingInvoice.vatAdditional;
                      const igtf =
                        editingInvoice.paymentCurrency === 'USD' ? +(sub * 0.03).toFixed(2) : 0;
                      const total = +(sub + igtf).toFixed(2);
                      setEditingInvoice({
                        ...editingInvoice,
                        exemptAmount: ex,
                        igtfAmount: igtf,
                        totalWithVat: total,
                        usdReferenceAmount: +(total / bcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-gray-300 font-mono-numbers"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">IGTF 3%:</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingInvoice.igtfAmount || 0}
                    onChange={(e) => {
                      const igtf = parseFloat(e.target.value) || 0;
                      const sub =
                        editingInvoice.baseGeneral +
                        editingInvoice.vatGeneral +
                        editingInvoice.exemptAmount +
                        editingInvoice.baseReduced +
                        editingInvoice.vatReduced +
                        editingInvoice.baseAdditional +
                        editingInvoice.vatAdditional;
                      const total = +(sub + igtf).toFixed(2);
                      setEditingInvoice({
                        ...editingInvoice,
                        igtfAmount: igtf,
                        totalWithVat: total,
                        usdReferenceAmount: +(total / bcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1.5 text-purple-300 font-mono-numbers"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Total (Bs.):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingInvoice.totalWithVat}
                    onChange={(e) => {
                      const tot = parseFloat(e.target.value) || 0;
                      setEditingInvoice({
                        ...editingInvoice,
                        totalWithVat: tot,
                        usdReferenceAmount: +(tot / bcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#d4af37] rounded px-2 py-1.5 text-[#f5de8f] font-mono-numbers font-bold"
                  />
                </div>
              </div>

              {/* Retentions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#2d2b40]">
                <div>
                  <label className="text-gray-400 block mb-1">Retención de IVA (Bs.):</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.01"
                      value={editingInvoice.vatRetained}
                      onChange={(e) =>
                        setEditingInvoice({
                          ...editingInvoice,
                          vatRetained: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-emerald-400 font-mono-numbers"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const ret75 = +(editingInvoice.vatGeneral * 0.75).toFixed(2);
                        setEditingInvoice({ ...editingInvoice, vatRetained: ret75 });
                      }}
                      className="px-2 py-1 bg-[#262438] hover:bg-[#32304d] rounded text-[10px] text-amber-300 shrink-0"
                    >
                      75%
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Comprobante Retención N°:</label>
                  <input
                    type="text"
                    value={editingInvoice.retentionVoucherNumber || ''}
                    onChange={(e) =>
                      setEditingInvoice({
                        ...editingInvoice,
                        retentionVoucherNumber: e.target.value,
                      })
                    }
                    placeholder="ej. 20261000000045"
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-white font-mono-numbers"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold cursor-pointer"
              >
                Guardar en Libro de {activeBook}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Registrar Cobro / Pago Modal */}
      {paymentTargetInvoice && (() => {
        const isSale = paymentTargetInvoice.book === 'VENTAS';
        const summary = StorageService.getInvoicePaymentSummary(paymentTargetInvoice, companyEntries);
        const dateRateLookup = BcvRateService.getRateForDate(payDate);
        const parsedCash = parseFloat(payAmountVES) || 0;
        const parsedRet = parseFloat(payRetentionVES) || 0;
        const totalSettling = parsedCash + parsedRet;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
            <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#252538] pb-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-[#d4af37]" />
                  <div>
                    <h3 className="font-serif-cpa text-base sm:text-lg font-bold text-[#f5de8f]">
                      {isSale ? 'Registrar Cobro de Factura' : 'Registrar Pago de Factura'}
                    </h3>
                    <p className="text-[11px] text-gray-400">
                      Factura {paymentTargetInvoice.invoiceNumber} • {paymentTargetInvoice.partyName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentTargetInvoice(null)}
                  className="text-gray-400 hover:text-white text-sm"
                >
                  ✕
                </button>
              </div>

              {/* Invoice Pending Summary */}
              <div className="grid grid-cols-3 gap-2 bg-[#181724] border border-[#2d2b40] rounded-xl p-3 text-xs">
                <div>
                  <span className="text-gray-400 block text-[10px]">Neto Factura:</span>
                  <strong className="font-mono-numbers text-white">
                    Bs. {summary.netTotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px]">Ya {isSale ? 'Cobrado' : 'Pagado'}:</span>
                  <strong className="font-mono-numbers text-emerald-300">
                    Bs. {summary.paidVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
                <div>
                  <span className="text-gray-400 block text-[10px]">Saldo Pendiente:</span>
                  <strong className="font-mono-numbers text-amber-300">
                    Bs. {summary.pendingVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">
                    Fecha del {isSale ? 'Cobro' : 'Pago'}:
                  </label>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                  <div className="text-[10px] mt-1 font-mono-numbers text-amber-300/90">
                    {dateRateLookup.hasRate
                      ? `Tasa BCV (${dateRateLookup.date}): Bs. ${dateRateLookup.rate.toFixed(2)}`
                      : 'Sin tasa BCV guardada para esta fecha'}
                  </div>
                </div>

                <div>
                  <label className="text-gray-400 block mb-1">Banco o Caja (1.1.01.*):</label>
                  <select
                    value={payBankCode}
                    onChange={(e) => setPayBankCode(e.target.value)}
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    {bankAndCashAccounts.map((acc) => (
                      <option key={acc.code} value={acc.code}>
                        {acc.code} - {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="text-gray-400 block mb-1">
                    Monto {isSale ? 'Cobrado' : 'Pagado'} en Banco/Caja (Bs.):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={payAmountVES}
                    onChange={(e) => setPayAmountVES(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#d4af37]/60 rounded-lg px-3 py-2 text-[#f5de8f] font-mono-numbers font-bold focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="text-gray-400 block mb-1">Referencia Bancaria / Recibo:</label>
                  <input
                    type="text"
                    value={payReference}
                    onChange={(e) => setPayReference(e.target.value)}
                    placeholder="ej. TRF-892104"
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              {/* Optional VAT Retention upon settlement */}
              <div className="bg-[#181724] border border-[#2d2b40] rounded-xl p-3 space-y-2.5 text-xs">
                <span className="text-[11px] font-semibold text-gray-300 block">
                  Retención de IVA aplicada en este {isSale ? 'cobro' : 'pago'} (opcional):
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-400 block mb-1 text-[11px]">
                      Monto Retención IVA (Bs.):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={payRetentionVES}
                      onChange={(e) => setPayRetentionVES(e.target.value)}
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded-lg px-2.5 py-1.5 text-emerald-300 font-mono-numbers"
                    />
                  </div>
                  <div>
                    <label className="text-gray-400 block mb-1 text-[11px]">
                      Comprobante de Retención N°:
                    </label>
                    <input
                      type="text"
                      value={payRetentionVoucher}
                      onChange={(e) => setPayRetentionVoucher(e.target.value)}
                      placeholder="ej. 20261000000099"
                      className="w-full bg-[#0d0d14] border border-[#3b3855] rounded-lg px-2.5 py-1.5 text-white font-mono-numbers"
                    />
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <label className="text-gray-400 block mb-1">Observaciones (opcional):</label>
                <input
                  type="text"
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Detalle adicional de la operación..."
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {/* Accounting Preview */}
              <div className="p-3 bg-[#101613] border border-emerald-800/50 rounded-xl text-[11px] space-y-1">
                <div className="font-bold text-emerald-300">
                  Vista previa del Asiento Contable automático:
                </div>
                {isSale ? (
                  <>
                    <div className="flex justify-between text-gray-300 font-mono-numbers">
                      <span>Debe • {payBankCode} (Banco/Caja):</span>
                      <span className="text-emerald-300">Bs. {parsedCash.toFixed(2)}</span>
                    </div>
                    {parsedRet > 0 && (
                      <div className="flex justify-between text-gray-300 font-mono-numbers">
                        <span>Debe • 1.1.04.04 (Retención IVA Soportada):</span>
                        <span className="text-emerald-300">Bs. {parsedRet.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-gray-300 font-mono-numbers">
                      <span>Haber • 1.1.02.01 (Cuentas por Cobrar):</span>
                      <span className="text-amber-300">Bs. {totalSettling.toFixed(2)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between text-gray-300 font-mono-numbers">
                      <span>Debe • 2.1.01.01 (Cuentas por Pagar):</span>
                      <span className="text-emerald-300">Bs. {totalSettling.toFixed(2)}</span>
                    </div>
                    {parsedRet > 0 && (
                      <div className="flex justify-between text-gray-300 font-mono-numbers">
                        <span>Haber • 2.1.03.04 (Retenciones IVA por Enterar):</span>
                        <span className="text-amber-300">Bs. {parsedRet.toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-gray-300 font-mono-numbers">
                      <span>Haber • {payBankCode} (Banco/Caja):</span>
                      <span className="text-amber-300">Bs. {parsedCash.toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#252538]">
                <button
                  type="button"
                  onClick={() => setPaymentTargetInvoice(null)}
                  className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={isSubmittingPayment || (parsedCash <= 0 && parsedRet <= 0)}
                  onClick={handleConfirmPayment}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black text-xs font-bold cursor-pointer"
                >
                  {isSubmittingPayment
                    ? 'Registrando...'
                    : isSale
                    ? 'Guardar Cobro y Generar Asiento'
                    : 'Guardar Pago y Generar Asiento'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Undo Import Batch Confirmation Modal */}
      {showUndoBatchConfirm && (() => {
        const batches = StorageService.getImportBatches(activeCompany.id);
        const last = batches[0];
        if (!last) return null;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
            <div className="bg-[#14141d] border border-red-600/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
              <div className="flex items-center gap-3 text-red-400">
                <RotateCcw className="w-6 h-6" />
                <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                  Deshacer Último Lote Importado
                </h3>
              </div>
              <p className="text-xs text-gray-300 leading-relaxed">
                ¿Desea revertir la importación de <strong>{last.invoicesCount} facturas</strong> del{' '}
                {new Date(last.importedAt).toLocaleDateString('es-VE')}? Se eliminarán las facturas del lote y sus asientos contables vinculados.
              </p>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowUndoBatchConfirm(false)}
                  className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const res = StorageService.undoImportBatch(last.id);
                    setShowUndoBatchConfirm(false);
                    onToast?.(
                      `Lote revertido: ${res.deletedInvoices} facturas y ${res.deletedEntries} asientos eliminados.`
                    );
                    if (onUndoBatch) {
                      onUndoBatch(last.id);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Sí, Revertir Lote
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Official Printable Invoice / Receipt Preview Modal */}
      {previewInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-white text-slate-900 rounded-2xl w-full max-w-2xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto print-card">
            {/* Company Official Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-800 pb-4">
              <div className="flex items-start gap-3">
                <BrandLogo
                  logoUrl={activeCompany.logoUrl}
                  size="lg"
                  alt={activeCompany.name || 'Contabilidad Fácil'}
                  className="mt-0.5"
                />
                <div className="space-y-0.5">
                  <h3 className="font-serif-cpa text-lg font-bold text-slate-900 uppercase">
                    {activeCompany.name}
                  </h3>
                  <div className="text-xs font-mono-numbers font-bold text-slate-700">
                    RIF: {activeCompany.rif} •{' '}
                    {activeCompany.isSpecialTaxpayer
                      ? 'Contribuyente Especial SENIAT'
                      : 'Contribuyente Ordinario'}
                  </div>
                  {activeCompany.address && (
                    <div className="text-[11px] text-slate-600">{activeCompany.address}</div>
                  )}
                  {(activeCompany.phone || activeCompany.email) && (
                    <div className="text-[11px] text-slate-600">
                      {activeCompany.phone ? `Tel: ${activeCompany.phone}` : ''}{' '}
                      {activeCompany.email ? `• ${activeCompany.email}` : ''}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-right space-y-0.5">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  {previewInvoice.isReceipt ? 'Recibo / Comprobante' : previewInvoice.documentType}
                </div>
                <div className="text-base font-mono-numbers font-bold text-slate-900">
                  N° {previewInvoice.invoiceNumber}
                </div>
                <div className="text-[11px] font-mono-numbers text-slate-600">
                  Control: {previewInvoice.controlNumber}
                </div>
                <div className="text-[11px] text-slate-600">
                  Fecha: <strong>{previewInvoice.operationDate}</strong>
                </div>
              </div>
            </div>

            {/* Client / Counterparty Info */}
            <div className="bg-slate-100 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs border border-slate-200">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">
                  {previewInvoice.book === 'VENTAS' ? 'Cliente / Razón Social' : 'Proveedor / Razón Social'}
                </span>
                <strong className="text-slate-900">{previewInvoice.partyName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase">RIF / Cédula</span>
                <strong className="font-mono-numbers text-slate-900">{previewInvoice.partyRif}</strong>
                <span className="text-[10px] text-slate-600 ml-2">
                  (Tasa BCV: Bs. {(previewInvoice.bcvRate || bcvRate).toFixed(2)}/USD)
                </span>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="border border-slate-300 rounded-xl overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="py-2 px-3 text-left">Descripción / Concepto</th>
                    <th className="py-2 px-2 text-center">Cant.</th>
                    <th className="py-2 px-2 text-right">P. Unit (Bs.)</th>
                    <th className="py-2 px-2 text-center">IVA</th>
                    <th className="py-2 px-3 text-right">Subtotal (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {(previewInvoice.lineItems?.length || 0) > 0 ? (
                    previewInvoice.lineItems!.map((line) => (
                      <tr key={line.id}>
                        <td className="py-2 px-3 font-medium">
                          {line.sku ? <span className="font-mono-numbers text-slate-500 mr-1">[{line.sku}]</span> : null}
                          {line.name}
                        </td>
                        <td className="py-2 px-2 text-center font-mono-numbers">
                          {line.quantity} {line.unit || 'u'}
                        </td>
                        <td className="py-2 px-2 text-right font-mono-numbers">
                          {line.unitPriceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-2 text-center">
                          {line.vatRate === 0 ? 'Exento' : `${line.vatRate}%`}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-numbers font-semibold">
                          {line.subtotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <>
                      {previewInvoice.baseGeneral > 0 && (
                        <tr>
                          <td className="py-2 px-3">Operación Gravada (Alícuota General 16%)</td>
                          <td className="py-2 px-2 text-center">1</td>
                          <td className="py-2 px-2 text-right font-mono-numbers">
                            {previewInvoice.baseGeneral.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-2 text-center">16%</td>
                          <td className="py-2 px-3 text-right font-mono-numbers font-semibold">
                            {previewInvoice.baseGeneral.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      )}
                      {previewInvoice.exemptAmount > 0 && (
                        <tr>
                          <td className="py-2 px-3">Operación Exenta / Exonerada (Art. 18 LIVA)</td>
                          <td className="py-2 px-2 text-center">1</td>
                          <td className="py-2 px-2 text-right font-mono-numbers">
                            {previewInvoice.exemptAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-2 text-center">0%</td>
                          <td className="py-2 px-3 text-right font-mono-numbers font-semibold">
                            {previewInvoice.exemptAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* Fiscal Totals */}
            <div className="flex flex-col sm:flex-row justify-between gap-4 pt-2">
              <div className="text-[11px] text-slate-600 space-y-1">
                <div>
                  <strong>Medio de emisión:</strong> {previewInvoice.invoicingMethodUsed}
                </div>
                {previewInvoice.paymentCurrency && (
                  <div>
                    <strong>Moneda de pago:</strong>{' '}
                    {previewInvoice.paymentCurrency === 'USD'
                      ? 'Divisas (USD - Sujeto a IGTF 3%)'
                      : previewInvoice.paymentCurrency === 'VES'
                      ? 'Bolívares (VES)'
                      : 'Mixto / Crédito'}
                  </div>
                )}
                {previewInvoice.notes && <div><strong>Notas:</strong> {previewInvoice.notes}</div>}
              </div>

              <div className="w-full sm:w-72 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">Monto Exento:</span>
                  <span className="font-mono-numbers">
                    Bs. {previewInvoice.exemptAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Base Imponible 16%:</span>
                  <span className="font-mono-numbers">
                    Bs. {previewInvoice.baseGeneral.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">IVA 16%:</span>
                  <span className="font-mono-numbers">
                    Bs. {previewInvoice.vatGeneral.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {(previewInvoice.vatReduced > 0 || previewInvoice.vatAdditional > 0) && (
                  <div className="flex justify-between">
                    <span className="text-slate-600">IVA 8% / 31%:</span>
                    <span className="font-mono-numbers">
                      Bs.{' '}
                      {(previewInvoice.vatReduced + previewInvoice.vatAdditional).toLocaleString('es-VE', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                )}
                {previewInvoice.igtfAmount > 0 && (
                  <div className="flex justify-between text-purple-700 font-semibold">
                    <span>IGTF (3% Divisas):</span>
                    <span className="font-mono-numbers">
                      Bs. {previewInvoice.igtfAmount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-1.5 text-sm font-bold text-slate-900">
                  <span>TOTAL FACTURA:</span>
                  <span className="font-mono-numbers">
                    Bs. {previewInvoice.totalWithVat.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] text-emerald-700 font-mono-numbers font-semibold">
                  <span>Ref. Divisas (BCV):</span>
                  <span>
                    $
                    {(
                      previewInvoice.usdReferenceAmount ||
                      previewInvoice.totalWithVat / (previewInvoice.bcvRate || bcvRate || 1)
                    ).toLocaleString('en-US', { minimumFractionDigits: 2 })}{' '}
                    USD
                  </span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 no-print">
              <button
                type="button"
                onClick={() => setPreviewInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir / Guardar PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
