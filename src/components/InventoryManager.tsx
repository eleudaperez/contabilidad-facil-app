/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Package,
  Plus,
  ArrowDownLeft,
  Edit2,
  Trash2,
  Search,
  AlertTriangle,
  Printer,
  Download,
  FileSpreadsheet,
  ClipboardPaste,
  Upload,
  CheckCircle2,
  ShoppingCart,
  X,
  Lock,
} from 'lucide-react';
import {
  Company,
  InventoryItem,
  InventoryVatCondition,
  JournalEntry,
} from '../types/accounting';
import { exportInventoryToExcel } from '../utils/excelExport';
import { StorageService } from '../services/storageService';
import {
  VAT_CONDITION_META,
  resolveItemVatCondition,
  computeWeightedAverageCost,
  applyPurchaseToInventoryItem,
  buildInventoryPurchaseJournalEntry,
  parseBulkInventoryText,
} from '../utils/inventoryHelpers';
import { BrandLogo } from './BrandLogo';
import { FeatureKey } from '../config/plansConfig';

interface Props {
  activeCompany: Company;
  inventoryItems: InventoryItem[];
  journalEntries?: JournalEntry[];
  bcvRate: number;
  canExportOfficeAndPrint?: boolean;
  onRequirePlanFeature?: (feature: FeatureKey, onAllowed?: () => void) => boolean;
  onSaveItem: (item: InventoryItem) => Promise<void> | void;
  onBulkSaveItems?: (items: InventoryItem[]) => Promise<void> | void;
  onDeleteItem: (id: string) => void;
  onOpenImportModal: () => void;
  onSavePurchaseEntry?: (entry: JournalEntry) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

export const InventoryManager: React.FC<Props> = ({
  activeCompany,
  inventoryItems,
  journalEntries = [],
  bcvRate,
  canExportOfficeAndPrint = true,
  onRequirePlanFeature,
  onSaveItem,
  onBulkSaveItems,
  onDeleteItem,
  onOpenImportModal,
  onSavePurchaseEntry,
  onToast,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [vatFilter, setVatFilter] = useState<'TODOS' | InventoryVatCondition>('TODOS');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isNewItemMode, setIsNewItemMode] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);
  const [showItemModal, setShowItemModal] = useState(false);

  // Quick Bulk Import Modal state
  const [showQuickImportModal, setShowQuickImportModal] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkCurrencyMode, setBulkCurrencyMode] = useState<'USD' | 'VES'>('USD');

  // Movement / Purchase Modal state
  const [showMovementModal, setShowMovementModal] = useState(false);
  const [movTargetMode, setMovTargetMode] = useState<'existing' | 'new'>('existing');
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [movType, setMovType] = useState<'ENTRADA' | 'SALIDA' | 'AJUSTE'>('ENTRADA');
  const [movDate, setMovDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [movQty, setMovQty] = useState<number>(10);
  const [movCostCurrency, setMovCostCurrency] = useState<'USD' | 'VES'>('USD');
  const [movUnitCostInput, setMovUnitCostInput] = useState<number>(0);
  const [movReason, setMovReason] = useState<string>('Compra reposición de inventario');
  const [movInvoiceRef, setMovInvoiceRef] = useState<string>('');
  const [movSupplierName, setMovSupplierName] = useState<string>('');
  const [movVatCondition, setMovVatCondition] = useState<InventoryVatCondition>('general_16');
  const [movPostToJournal, setMovPostToJournal] = useState<boolean>(true);
  const [movPaymentAccountCode, setMovPaymentAccountCode] = useState<string>('2.1.01.01');

  // Inline new product fields inside Purchase modal
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdName, setNewProdName] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('General');
  const [newProdUnit, setNewProdUnit] = useState('unidades');
  const [newProdSaleUSD, setNewProdSaleUSD] = useState<number>(0);

  const safeBcvRate = bcvRate > 0 ? bcvRate : 1;

  const companyItems = useMemo(
    () => inventoryItems.filter((i) => i.companyId === activeCompany.id),
    [inventoryItems, activeCompany.id]
  );

  const filteredItems = useMemo(() => {
    return companyItems.filter((i) => {
      const matchesSearch = `${i.sku} ${i.name} ${i.category}`
        .toLowerCase()
        .includes(searchTerm.toLowerCase());
      const cond = resolveItemVatCondition(i);
      const matchesVat = vatFilter === 'TODOS' || cond === vatFilter;
      const matchesLow = !onlyLowStock || i.currentStock <= i.minStockAlert;
      return matchesSearch && matchesVat && matchesLow;
    });
  }, [companyItems, searchTerm, vatFilter, onlyLowStock]);

  // Valuation summary
  const totalInventoryValuationVES = companyItems.reduce(
    (sum, item) => sum + item.currentStock * item.weightedAverageCostVES,
    0
  );
  const totalValuationUSD = totalInventoryValuationVES / safeBcvRate;
  const lowStockCount = companyItems.filter((i) => i.currentStock <= i.minStockAlert).length;

  const paymentAccountOptions = useMemo(() => {
    const accounts = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);
    const cashBanks = accounts.filter((a) => a.code.startsWith('1.1.01.') && a.level >= 4);
    const cxp = accounts.find((a) => a.code === '2.1.01.01') || {
      code: '2.1.01.01',
      name: 'Cuentas por Pagar Comerciales (Proveedores)',
    };
    return [
      { code: cxp.code, label: `${cxp.code} - ${cxp.name}` },
      ...cashBanks.map((a) => ({ code: a.code, label: `${a.code} - ${a.name}` })),
    ];
  }, [activeCompany.id, activeCompany.businessType]);

  const handleExportInventoryXLSX = () => {
    if (onRequirePlanFeature) {
      onRequirePlanFeature('office_and_print', () =>
        exportInventoryToExcel(activeCompany, filteredItems, bcvRate)
      );
      return;
    }
    exportInventoryToExcel(activeCompany, filteredItems, bcvRate);
  };

  // Open product editor (New)
  const handleOpenNewItem = () => {
    const nextIdx = companyItems.length + 1;
    setIsNewItemMode(true);
    setEditingItem({
      id: 'inv-item-' + Date.now(),
      companyId: activeCompany.id,
      sku: 'SKU-' + nextIdx.toString().padStart(3, '0'),
      name: '',
      category: 'General',
      unit: 'unidades',
      currentStock: 0,
      weightedAverageCostVES: 0,
      costUSD: 0,
      lastPurchasePriceUSD: 0,
      salePriceVES: 0,
      salePriceUSD: 0,
      isVatExempt: false,
      vatCondition: 'general_16',
      minStockAlert: 5,
      isSampleData: false,
    });
    setFeedbackBanner(null);
    setShowItemModal(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    const cond = resolveItemVatCondition(item);
    setIsNewItemMode(false);
    setEditingItem({
      ...item,
      vatCondition: cond,
      isVatExempt: cond === 'exento',
      costUSD: item.costUSD ?? +(item.weightedAverageCostVES / safeBcvRate).toFixed(2),
      salePriceUSD: item.salePriceUSD ?? +(item.salePriceVES / safeBcvRate).toFixed(2),
    });
    setFeedbackBanner(null);
    setShowItemModal(true);
  };

  const handleSaveItemModal = async () => {
    if (!editingItem) return;
    if (!editingItem.name.trim()) {
      setFeedbackBanner({ type: 'error', text: 'Indique el nombre o descripción del producto.' });
      return;
    }
    const cond = resolveItemVatCondition(editingItem);
    const cleanedItem: InventoryItem = {
      ...editingItem,
      sku: (editingItem.sku || 'SKU-001').toUpperCase().trim(),
      name: editingItem.name.trim(),
      category: (editingItem.category || 'General').trim(),
      unit: (editingItem.unit || 'unidades').trim(),
      vatCondition: cond,
      isVatExempt: cond === 'exento',
      costUSD: +(editingItem.weightedAverageCostVES / safeBcvRate).toFixed(2),
      lastPurchasePriceUSD:
        editingItem.lastPurchasePriceUSD && editingItem.lastPurchasePriceUSD > 0
          ? editingItem.lastPurchasePriceUSD
          : +(editingItem.weightedAverageCostVES / safeBcvRate).toFixed(2),
      salePriceUSD: +(editingItem.salePriceVES / safeBcvRate).toFixed(2),
    };
    try {
      await onSaveItem(cleanedItem);
      setShowItemModal(false);
      setEditingItem(null);
      setFeedbackBanner({ type: 'success', text: `Producto "${cleanedItem.name}" guardado en catálogo.` });
    } catch {
      setFeedbackBanner({ type: 'error', text: 'No se pudo guardar el producto. Intente nuevamente.' });
    }
  };

  // Bulk Quick Import parsed preview
  const bulkPreview = useMemo(() => {
    if (!bulkText.trim()) return { items: [], skippedLines: 0 };
    return parseBulkInventoryText({
      rawText: bulkText,
      currencyMode: bulkCurrencyMode,
      bcvRate: safeBcvRate,
      companyId: activeCompany.id,
      existingCount: companyItems.length,
    });
  }, [bulkText, bulkCurrencyMode, safeBcvRate, activeCompany.id, companyItems.length]);

  const handleBulkCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setBulkText(text);
    };
    reader.onerror = () => {
      setFeedbackBanner({
        type: 'error',
        text: 'No se pudo leer el archivo CSV/texto seleccionado.',
      });
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmBulkImport = async () => {
    if (bulkPreview.items.length === 0) {
      setFeedbackBanner({
        type: 'error',
        text: 'No se reconocieron líneas válidas. Use formato: SKU; Nombre; Categoría; Unidad; Stock; Costo; Precio; IVA',
      });
      return;
    }
    try {
      if (onBulkSaveItems) {
        await onBulkSaveItems(bulkPreview.items);
      } else {
        for (const item of bulkPreview.items) {
          await onSaveItem(item);
        }
      }
      const count = bulkPreview.items.length;
      setShowQuickImportModal(false);
      setBulkText('');
      const msg = `${count} producto(s) importados al catálogo de inventario.`;
      setFeedbackBanner({ type: 'success', text: msg });
      onToast?.(msg);
    } catch {
      setFeedbackBanner({
        type: 'error',
        text: 'Ocurrió un error al importar el lote de productos.',
      });
    }
  };

  // Movement / Purchase modal openers
  const handleOpenMovement = (item?: InventoryItem) => {
    setFeedbackBanner(null);
    setMovType('ENTRADA');
    setMovDate(new Date().toISOString().split('T')[0]);
    setMovQty(5);
    setMovInvoiceRef('');
    setMovSupplierName('');
    setMovPaymentAccountCode('2.1.01.01');
    setMovPostToJournal(Boolean(onSavePurchaseEntry));

    if (item) {
      setMovTargetMode('existing');
      setSelectedProductId(item.id);
      const cond = resolveItemVatCondition(item);
      setMovVatCondition(cond);
      setMovCostCurrency('USD');
      setMovUnitCostInput(item.costUSD ?? +(item.weightedAverageCostVES / safeBcvRate).toFixed(2));
      setMovReason('Compra según factura de proveedor');
    } else if (companyItems.length > 0) {
      const first = companyItems[0];
      setMovTargetMode('existing');
      setSelectedProductId(first.id);
      setMovVatCondition(resolveItemVatCondition(first));
      setMovCostCurrency('USD');
      setMovUnitCostInput(first.costUSD ?? +(first.weightedAverageCostVES / safeBcvRate).toFixed(2));
      setMovReason('Compra de mercancía para inventario');
    } else {
      setMovTargetMode('new');
      setSelectedProductId('');
      setMovVatCondition('general_16');
      setMovCostCurrency('USD');
      setMovUnitCostInput(10);
      setNewProdSku(`SKU-${(companyItems.length + 1).toString().padStart(3, '0')}`);
      setNewProdName('');
      setNewProdCategory('General');
      setNewProdUnit('unidades');
      setNewProdSaleUSD(14);
      setMovReason('Compra inicial de producto');
    }
    setShowMovementModal(true);
  };

  const selectedProductForMovement = useMemo(
    () => companyItems.find((i) => i.id === selectedProductId) || null,
    [companyItems, selectedProductId]
  );

  const movUnitCostVES = useMemo(() => {
    const val = Number(movUnitCostInput) || 0;
    return movCostCurrency === 'USD' ? +(val * safeBcvRate).toFixed(2) : +val.toFixed(2);
  }, [movUnitCostInput, movCostCurrency, safeBcvRate]);

  const movUnitCostUSD = useMemo(() => {
    const val = Number(movUnitCostInput) || 0;
    return movCostCurrency === 'USD' ? +val.toFixed(2) : +(val / safeBcvRate).toFixed(2);
  }, [movUnitCostInput, movCostCurrency, safeBcvRate]);

  const projectedCpp = useMemo(() => {
    if (movTargetMode === 'new') {
      return { newStock: Math.max(0, movQty), newCppVES: movUnitCostVES };
    }
    if (!selectedProductForMovement) return { newStock: 0, newCppVES: 0 };
    return computeWeightedAverageCost(
      selectedProductForMovement.currentStock,
      selectedProductForMovement.weightedAverageCostVES,
      movQty,
      movUnitCostVES
    );
  }, [movTargetMode, selectedProductForMovement, movQty, movUnitCostVES]);

  const handleApplyMovement = async () => {
    setFeedbackBanner(null);
    if (movQty <= 0 && movType !== 'AJUSTE') {
      setFeedbackBanner({ type: 'error', text: 'La cantidad del movimiento debe ser mayor a cero.' });
      return;
    }

    try {
      if (movType === 'ENTRADA' && movTargetMode === 'new') {
        if (!newProdName.trim()) {
          setFeedbackBanner({ type: 'error', text: 'Indique el nombre del nuevo producto a registrar.' });
          return;
        }
        const saleVES =
          newProdSaleUSD > 0
            ? +(newProdSaleUSD * safeBcvRate).toFixed(2)
            : +(movUnitCostVES * 1.35).toFixed(2);
        const createdItem = applyPurchaseToInventoryItem({
          companyId: activeCompany.id,
          sku: newProdSku || `SKU-${(companyItems.length + 1).toString().padStart(3, '0')}`,
          name: newProdName.trim(),
          category: newProdCategory,
          unit: newProdUnit,
          quantity: movQty,
          unitCostVES: movUnitCostVES,
          bcvRate: safeBcvRate,
          vatCondition: movVatCondition,
          salePriceVES: saleVES,
        });
        await onSaveItem(createdItem);

        if (movPostToJournal && onSavePurchaseEntry && movUnitCostVES > 0) {
          const payAcc = paymentAccountOptions.find((p) => p.code === movPaymentAccountCode);
          const companyEntryCount = journalEntries.filter((e) => e.companyId === activeCompany.id).length;
          const entry = buildInventoryPurchaseJournalEntry({
            companyId: activeCompany.id,
            entryNumber: companyEntryCount + 1,
            date: movDate,
            productName: createdItem.name,
            quantity: movQty,
            unit: createdItem.unit,
            baseCostVES: +(movQty * movUnitCostVES).toFixed(2),
            vatCondition: movVatCondition,
            bcvRate: safeBcvRate,
            invoiceRef: movInvoiceRef,
            supplierName: movSupplierName,
            paymentAccountCode: payAcc?.code || '2.1.01.01',
            paymentAccountName: payAcc?.label || '2.1.01.01 - Cuentas por Pagar Comerciales',
          });
          await onSavePurchaseEntry(entry);
        }

        setShowMovementModal(false);
        const msg = `Producto "${createdItem.name}" creado (+${movQty} ${createdItem.unit}) y valorado a CPP.`;
        setFeedbackBanner({ type: 'success', text: msg });
        onToast?.(msg);
        return;
      }

      if (!selectedProductForMovement) return;
      const currentStock = Number(selectedProductForMovement.currentStock) || 0;
      const currentCpp = Number(selectedProductForMovement.weightedAverageCostVES) || 0;

      if (movType === 'ENTRADA') {
        const updatedItem = applyPurchaseToInventoryItem({
          existingItem: selectedProductForMovement,
          companyId: activeCompany.id,
          quantity: movQty,
          unitCostVES: movUnitCostVES,
          bcvRate: safeBcvRate,
          vatCondition: movVatCondition,
        });
        await onSaveItem(updatedItem);

        if (movPostToJournal && onSavePurchaseEntry && movUnitCostVES > 0) {
          const payAcc = paymentAccountOptions.find((p) => p.code === movPaymentAccountCode);
          const companyEntryCount = journalEntries.filter((e) => e.companyId === activeCompany.id).length;
          const entry = buildInventoryPurchaseJournalEntry({
            companyId: activeCompany.id,
            entryNumber: companyEntryCount + 1,
            date: movDate,
            productName: updatedItem.name,
            quantity: movQty,
            unit: updatedItem.unit,
            baseCostVES: +(movQty * movUnitCostVES).toFixed(2),
            vatCondition: movVatCondition,
            bcvRate: safeBcvRate,
            invoiceRef: movInvoiceRef,
            supplierName: movSupplierName,
            paymentAccountCode: payAcc?.code || '2.1.01.01',
            paymentAccountName: payAcc?.label || '2.1.01.01 - Cuentas por Pagar Comerciales',
          });
          await onSavePurchaseEntry(entry);
        }

        setShowMovementModal(false);
        const msg = `Compra registrada: +${movQty} ${updatedItem.unit} de ${updatedItem.name} • Nuevo CPP: Bs. ${updatedItem.weightedAverageCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`;
        setFeedbackBanner({ type: 'success', text: msg });
        onToast?.(msg);
      } else if (movType === 'SALIDA') {
        if (movQty > currentStock) {
          setFeedbackBanner({
            type: 'error',
            text: `La cantidad a despachar (${movQty}) excede el stock disponible (${currentStock} ${selectedProductForMovement.unit}).`,
          });
          return;
        }
        const updatedItem: InventoryItem = {
          ...selectedProductForMovement,
          currentStock: +(currentStock - movQty).toFixed(4),
        };
        await onSaveItem(updatedItem);
        setShowMovementModal(false);
        const msg = `Salida registrada: -${movQty} ${updatedItem.unit} de ${updatedItem.name}.`;
        setFeedbackBanner({ type: 'success', text: msg });
        onToast?.(msg);
      } else {
        // AJUSTE
        const newCpp = movUnitCostVES > 0 ? movUnitCostVES : currentCpp;
        const updatedItem: InventoryItem = {
          ...selectedProductForMovement,
          currentStock: Math.max(0, movQty),
          weightedAverageCostVES: +newCpp.toFixed(2),
          costUSD: safeBcvRate > 0 ? +(newCpp / safeBcvRate).toFixed(2) : 0,
        };
        await onSaveItem(updatedItem);
        setShowMovementModal(false);
        const msg = `Ajuste aplicado en ${updatedItem.name}: stock actual ${updatedItem.currentStock} ${updatedItem.unit}.`;
        setFeedbackBanner({ type: 'success', text: msg });
        onToast?.(msg);
      }
    } catch (err) {
      console.error('Error aplicando movimiento de inventario:', err);
      setFeedbackBanner({
        type: 'error',
        text: 'No se pudo completar el movimiento de inventario. Verifique los datos e intente nuevamente.',
      });
    }
  };

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-4 sm:p-6 shadow-xl print-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={`Logotipo de ${activeCompany.name}`}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <div className="text-[11px] sm:text-xs uppercase tracking-widest text-[#d4af37] font-bold">
                VEN-NIF PYME Secc. 13 • Kardex y Costo Promedio Ponderado (CPP)
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-400 shrink-0" />
                Inventario y Catálogo de Productos
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers">
                <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                {activeCompany.rif} • <strong>Cuenta Mayor:</strong> 1.1.03.01
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              onClick={handleExportInventoryXLSX}
              className="py-2 px-3 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              title="Descargar inventario valorizado en formato Excel (.xlsx)"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">Excel (.xlsx)</span>
              {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
            </button>
            <button
              onClick={() => {
                setFeedbackBanner(null);
                setShowQuickImportModal(true);
              }}
              className="py-2 px-3 rounded-xl bg-[#192033] hover:bg-[#222d47] border border-blue-500/50 text-blue-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              title="Pegar lista desde Google Sheets / WhatsApp o subir archivo CSV"
            >
              <ClipboardPaste className="w-4 h-4 text-blue-400" />
              <span>Importación Rápida</span>
            </button>
            <button
              onClick={() => {
                if (onRequirePlanFeature) {
                  onRequirePlanFeature('office_and_print', onOpenImportModal);
                  return;
                }
                onOpenImportModal();
              }}
              className="py-2 px-3 rounded-xl bg-[#232014] hover:bg-[#38311a] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
              title="Importar catálogo desde archivo Excel con mapeo de columnas"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#d4af37]" />
              <span className="hidden sm:inline">Importar Excel</span>
              {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
            </button>
            <button
              onClick={() => {
                if (onRequirePlanFeature) {
                  onRequirePlanFeature('office_and_print', () => window.print());
                  return;
                }
                window.print();
              }}
              className="py-2 px-3 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span className="hidden sm:inline">Imprimir</span>
              {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
            </button>
            <button
              onClick={() => handleOpenMovement()}
              className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-emerald-950/40 transition-all cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Registrar Compra</span>
            </button>
            <button
              onClick={handleOpenNewItem}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Producto</span>
            </button>
          </div>
        </div>

        {/* Valuation Summary Bar */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-[#181824] p-3.5 rounded-xl border border-[#2e2d42]">
            <span className="text-xs text-gray-400 block mb-1">
              Valor Total Inventario (CPP • Balance):
            </span>
            <span className="text-lg font-mono-numbers font-bold text-[#f5de8f]">
              Bs. {totalInventoryValuationVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
            </span>
          </div>
          <div className="bg-[#181824] p-3.5 rounded-xl border border-[#2e2d42]">
            <span className="text-xs text-gray-400 block mb-1">Equivalente en Divisas (BCV):</span>
            <span className="text-lg font-mono-numbers font-bold text-emerald-400">
              ${totalValuationUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD
            </span>
            <span className="text-[10px] text-gray-500 font-mono-numbers block">
              @ Tasa BCV Bs. {safeBcvRate.toFixed(2)}
            </span>
          </div>
          <div className="bg-[#181824] p-3.5 rounded-xl border border-[#2e2d42] flex items-center justify-between">
            <div>
              <span className="text-xs text-gray-400 block mb-1">Catálogo Activo:</span>
              <span className="text-lg font-mono-numbers font-bold text-white">
                {companyItems.length} productos
              </span>
            </div>
            {lowStockCount > 0 && (
              <button
                type="button"
                onClick={() => setOnlyLowStock((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  onlyLowStock
                    ? 'bg-red-600 text-white border-red-400'
                    : 'bg-red-950/60 text-red-300 border-red-700/60 hover:bg-red-900/60'
                }`}
              >
                {lowStockCount} bajo stock
              </button>
            )}
          </div>
        </div>

        {/* Search & Filters */}
        <div className="mt-4 flex flex-wrap items-center gap-2.5 no-print">
          <div className="relative flex-1 min-w-[210px] sm:max-w-xs">
            <input
              type="text"
              placeholder="Buscar SKU, producto o categoría..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-2 pl-8 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
            />
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-2.5" />
          </div>

          <select
            value={vatFilter}
            onChange={(e) => setVatFilter(e.target.value as any)}
            className="bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-2 text-xs text-amber-200 focus:outline-none focus:border-[#d4af37]"
          >
            <option value="TODOS">IVA: Todos los tratamientos</option>
            <option value="general_16">Gravado 16% (General)</option>
            <option value="exento">Exento 0% (Art. 18)</option>
            <option value="reducida_8">Reducida 8%</option>
            <option value="adicional_31">Lujo / Adicional 31%</option>
          </select>

          {onlyLowStock && (
            <button
              type="button"
              onClick={() => setOnlyLowStock(false)}
              className="px-3 py-2 rounded-xl bg-red-950/60 border border-red-600/50 text-red-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span>Filtro: Bajo Stock</span>
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedbackBanner.type === 'error'
              ? 'bg-red-950/40 border-red-600/50 text-red-200'
              : 'bg-emerald-950/40 border-emerald-600/50 text-emerald-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-gray-400 hover:text-white"
          >
            ✕
          </button>
        </div>
      )}

      {/* Mobile Card List */}
      <div className="md:hidden space-y-3 no-print">
        {filteredItems.length === 0 ? (
          <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-6 text-center text-xs text-gray-500">
            No hay productos que coincidan con la búsqueda.
          </div>
        ) : (
          filteredItems.map((item) => {
            const cond = resolveItemVatCondition(item);
            const vatMeta = VAT_CONDITION_META[cond];
            const cppUSD = item.costUSD ?? +(item.weightedAverageCostVES / safeBcvRate).toFixed(2);
            const saleUSD = item.salePriceUSD ?? +(item.salePriceVES / safeBcvRate).toFixed(2);
            const totalVal = item.currentStock * item.weightedAverageCostVES;
            const isLowStock = item.currentStock <= item.minStockAlert;

            return (
              <div
                key={item.id}
                className="bg-[#12121a] border border-[#2a2940] rounded-2xl p-4 space-y-3 shadow-lg"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono-numbers font-bold text-amber-300">
                        {item.sku}
                      </span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${vatMeta.badgeClass}`}>
                        {vatMeta.shortLabel}
                      </span>
                      {item.isSampleData && (
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-500/50 text-[9px] px-1.5 py-0.2 rounded font-bold">
                          EJEMPLO
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-bold text-white mt-0.5 break-words">{item.name}</h4>
                    <div className="text-[11px] text-gray-400">
                      {item.category} • {item.unit}
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-xs font-mono-numbers font-bold shrink-0 ${
                      isLowStock
                        ? 'bg-red-950/70 text-red-300 border border-red-700/60'
                        : 'bg-[#1a1929] text-white border border-[#2e2d44]'
                    }`}
                  >
                    {item.currentStock} {item.unit}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs bg-[#171622] p-2.5 rounded-xl border border-[#252438]">
                  <div>
                    <span className="text-[10px] text-gray-400 block">Costo CPP</span>
                    <strong className="font-mono-numbers text-gray-200 block">
                      Bs. {item.weightedAverageCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </strong>
                    <span className="text-[10px] font-mono-numbers text-gray-400">
                      ${cppUSD.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-gray-400 block">Precio Venta</span>
                    <strong className="font-mono-numbers text-emerald-300 block">
                      Bs. {item.salePriceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </strong>
                    <span className="text-[10px] font-mono-numbers text-emerald-400/80">
                      ${saleUSD.toFixed(2)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-gray-400 block">Valor Total</span>
                    <strong className="font-mono-numbers text-[#f5de8f] block">
                      Bs. {totalVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </strong>
                    <span className="text-[10px] font-mono-numbers text-gray-400">
                      ${(totalVal / safeBcvRate).toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenMovement(item)}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    <span>Compra / Mov.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenEditItem(item)}
                    className="py-2 px-3 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#36344d] text-amber-300 text-xs font-semibold flex items-center gap-1"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemToDelete(item)}
                    className="p-2 rounded-xl bg-[#1e1d2c] hover:bg-red-950/60 border border-[#36344d] text-red-400"
                    title="Eliminar producto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Inventory Table */}
      <div className="hidden md:block bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-2xl print-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#161524] text-gray-400 border-b border-[#252438]">
                <th className="py-2.5 px-3 text-left w-24">SKU</th>
                <th className="py-2.5 px-3 text-left">Descripción del Producto</th>
                <th className="py-2.5 px-3 text-left w-28">Categoría</th>
                <th className="py-2.5 px-3 text-center w-24">Stock Actual</th>
                <th className="py-2.5 px-3 text-right w-36">Costo Prom. (CPP)</th>
                <th className="py-2.5 px-3 text-right w-36 text-[#f5de8f]">Valor Total (Bs.)</th>
                <th className="py-2.5 px-3 text-right w-32 text-emerald-300">Precio Venta</th>
                <th className="py-2.5 px-3 text-center w-24">Condición IVA</th>
                <th className="py-2.5 px-3 text-center w-36 no-print">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2e]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-gray-500">
                    No hay productos en inventario con los criterios de búsqueda.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => {
                  const lineTotalVal = item.currentStock * item.weightedAverageCostVES;
                  const isLowStock = item.currentStock <= item.minStockAlert;
                  const cond = resolveItemVatCondition(item);
                  const vatMeta = VAT_CONDITION_META[cond];
                  const cppUSD = item.costUSD ?? +(item.weightedAverageCostVES / safeBcvRate).toFixed(2);
                  const saleUSD = item.salePriceUSD ?? +(item.salePriceVES / safeBcvRate).toFixed(2);

                  return (
                    <tr key={item.id} className="hover:bg-[#161625] transition-colors">
                      <td className="py-2.5 px-3 font-mono-numbers text-amber-200 font-semibold">
                        {item.sku}
                      </td>
                      <td className="py-2.5 px-3 text-white font-medium">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{item.name}</span>
                          {item.isSampleData && (
                            <span className="bg-amber-500/20 text-amber-300 border border-amber-500/50 text-[9px] px-1.5 py-0.2 rounded font-bold tracking-wider">
                              DATOS DE EJEMPLO
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-gray-500">
                          Unidad: {item.unit} • Stock mín: {item.minStockAlert}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-gray-300">{item.category}</td>
                      <td className="py-2.5 px-3 text-center font-mono-numbers">
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            isLowStock
                              ? 'bg-red-950/60 text-red-300 border border-red-800/40'
                              : 'bg-[#1b1a29] text-white'
                          }`}
                        >
                          {item.currentStock} {item.unit}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers text-gray-200">
                        <div>
                          Bs. {item.weightedAverageCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-gray-400">${cppUSD.toFixed(2)} USD</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers font-bold text-[#f5de8f]">
                        <div>Bs. {lineTotalVal.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</div>
                        <div className="text-[10px] text-gray-400 font-normal">
                          ${(lineTotalVal / safeBcvRate).toFixed(2)} USD
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers text-emerald-300">
                        <div>
                          Bs. {item.salePriceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-emerald-400/80">${saleUSD.toFixed(2)} USD</div>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${vatMeta.badgeClass}`}>
                          {vatMeta.shortLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center no-print">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleOpenMovement(item)}
                            className="py-1 px-2 rounded bg-[#201e2e] hover:bg-[#d4af37]/20 border border-[#35334c] text-amber-300 hover:text-white text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                            title="Registrar compra, salida o ajuste físico"
                          >
                            <ArrowDownLeft className="w-3 h-3" />
                            <span>Mov.</span>
                          </button>
                          <button
                            onClick={() => handleOpenEditItem(item)}
                            className="p-1 text-gray-400 hover:text-amber-300 hover:bg-white/5 rounded cursor-pointer"
                            title="Editar ficha del producto"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setItemToDelete(item)}
                            className="p-1 text-gray-400 hover:text-red-400 hover:bg-red-950/40 rounded cursor-pointer"
                            title="Eliminar producto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Edit / Create Modal (Dual Currency USD <-> Bs. + Full SENIAT VAT) */}
      {showItemModal && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-xl p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div>
                <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                  {isNewItemMode ? 'Nuevo Producto en Catálogo' : 'Editar Ficha de Producto'}
                </h3>
                <p className="text-[11px] text-gray-400">
                  Tasa BCV activa: Bs. {safeBcvRate.toFixed(2)}/USD • Conversión automática USD ↔ Bs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Código SKU / Referencia:</label>
                <input
                  type="text"
                  value={editingItem.sku}
                  onChange={(e) => setEditingItem({ ...editingItem, sku: e.target.value.toUpperCase() })}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-amber-200 font-mono-numbers uppercase"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Categoría:</label>
                <input
                  type="text"
                  value={editingItem.category}
                  onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                  placeholder="ej. Herramientas, Cesta Básica"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="text-gray-400 block mb-1">Nombre o Descripción del Producto:</label>
              <input
                type="text"
                value={editingItem.name}
                onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                placeholder="Ej. Taladro Percutor Industrial 1/2 Pulgada"
                className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Unidad de Medida:</label>
                <input
                  type="text"
                  value={editingItem.unit}
                  onChange={(e) => setEditingItem({ ...editingItem, unit: e.target.value })}
                  placeholder="unidades, kg, bultos"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Existencia Actual:</label>
                <input
                  type="number"
                  step="0.01"
                  value={editingItem.currentStock}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, currentStock: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white font-mono-numbers"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Stock Mínimo:</label>
                <input
                  type="number"
                  step="1"
                  value={editingItem.minStockAlert}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, minStockAlert: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white font-mono-numbers"
                />
              </div>
            </div>

            {/* Dual Currency Cost & Sale Price */}
            <div className="bg-[#171626] p-3.5 rounded-xl border border-[#2b2940] space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#f5de8f]">Costos y Precios (USD ↔ Bs. BCV)</span>
                {editingItem.weightedAverageCostVES > 0 && editingItem.salePriceVES > 0 && (
                  <span className="text-[11px] font-mono-numbers text-emerald-300">
                    Margen:{' '}
                    {(
                      ((editingItem.salePriceVES - editingItem.weightedAverageCostVES) /
                        editingItem.weightedAverageCostVES) *
                      100
                    ).toFixed(1)}
                    %
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-gray-400 block mb-1">Costo Unitario CPP ($ USD):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingItem.costUSD ?? +(editingItem.weightedAverageCostVES / safeBcvRate).toFixed(2)}
                    onChange={(e) => {
                      const usd = parseFloat(e.target.value) || 0;
                      setEditingItem({
                        ...editingItem,
                        costUSD: usd,
                        lastPurchasePriceUSD: usd,
                        weightedAverageCostVES: +(usd * safeBcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-amber-300 font-mono-numbers font-semibold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Costo Unitario CPP (Bs.):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingItem.weightedAverageCostVES}
                    onChange={(e) => {
                      const ves = parseFloat(e.target.value) || 0;
                      const usd = +(ves / safeBcvRate).toFixed(2);
                      setEditingItem({
                        ...editingItem,
                        weightedAverageCostVES: ves,
                        costUSD: usd,
                        lastPurchasePriceUSD: usd,
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-amber-200 font-mono-numbers font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-gray-400 block mb-1">Precio de Venta ($ USD):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingItem.salePriceUSD ?? +(editingItem.salePriceVES / safeBcvRate).toFixed(2)}
                    onChange={(e) => {
                      const usd = parseFloat(e.target.value) || 0;
                      setEditingItem({
                        ...editingItem,
                        salePriceUSD: usd,
                        salePriceVES: +(usd * safeBcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-emerald-400 font-mono-numbers font-semibold"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Precio de Venta (Bs.):</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingItem.salePriceVES}
                    onChange={(e) => {
                      const ves = parseFloat(e.target.value) || 0;
                      setEditingItem({
                        ...editingItem,
                        salePriceVES: ves,
                        salePriceUSD: +(ves / safeBcvRate).toFixed(2),
                      });
                    }}
                    className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-emerald-300 font-mono-numbers font-semibold"
                  />
                </div>
              </div>
            </div>

            <div className="text-xs">
              <label className="text-gray-400 block mb-1 font-semibold">
                Condición de IVA SENIAT aplicable al producto:
              </label>
              <select
                value={resolveItemVatCondition(editingItem)}
                onChange={(e) => {
                  const cond = e.target.value as InventoryVatCondition;
                  setEditingItem({
                    ...editingItem,
                    vatCondition: cond,
                    isVatExempt: cond === 'exento',
                  });
                }}
                className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="general_16">Alícuota General (16% IVA)</option>
                <option value="exento">Exento / Exonerado (0% - Art. 18 Ley IVA)</option>
                <option value="reducida_8">Alícuota Reducida (8% IVA)</option>
                <option value="adicional_31">Alícuota Adicional / Lujo (31% IVA)</option>
              </select>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowItemModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveItemModal}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold cursor-pointer"
              >
                Guardar Producto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Bulk Import Modal (Paste List / CSV / Google Sheets) */}
      {showQuickImportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-blue-500/60 rounded-2xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div>
                <h3 className="font-serif-cpa text-lg font-bold text-blue-200 flex items-center gap-2">
                  <ClipboardPaste className="w-5 h-5 text-blue-400" />
                  Importación Rápida de Productos (Lista / CSV / Sheets)
                </h3>
                <p className="text-[11px] text-gray-400">
                  Pegue varias filas desde Excel, Google Sheets o WhatsApp, o suba un archivo CSV.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowQuickImportModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#171826] p-3 rounded-xl border border-[#2c2e45] text-xs">
              <div className="flex items-center gap-2">
                <span className="text-gray-300 font-semibold">Moneda de montos pegados:</span>
                <button
                  type="button"
                  onClick={() => setBulkCurrencyMode('USD')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    bulkCurrencyMode === 'USD' ? 'bg-emerald-600 text-white' : 'bg-[#222336] text-gray-400'
                  }`}
                >
                  USD ($)
                </button>
                <button
                  type="button"
                  onClick={() => setBulkCurrencyMode('VES')}
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    bulkCurrencyMode === 'VES' ? 'bg-[#d4af37] text-black' : 'bg-[#222336] text-gray-400'
                  }`}
                >
                  Bolívares (Bs.)
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setBulkText(
                      'SKU-101; Cemento Gris 42.5 Kg; Construcción; sacos; 25; 8.50; 11.50; 16\nSKU-102; Arroz Blanco 1 Kg (Bulto 24u); Cesta Básica; bultos; 10; 22.00; 28.00; Exento\nSKU-103; Cable THW #12 Rollo 100m; Electricidad; rollos; 6; 32.00; 45.00; 16'
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-[#222438] hover:bg-[#2d304a] text-amber-300 text-[11px] font-medium"
                >
                  Cargar ejemplo
                </button>
                <label className="px-2.5 py-1 rounded-lg bg-blue-950 hover:bg-blue-900 border border-blue-600/50 text-blue-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3" />
                  <span>Subir CSV</span>
                  <input type="file" accept=".csv,.txt" onChange={handleBulkCsvUpload} className="hidden" />
                </label>
              </div>
            </div>

            <div className="text-xs space-y-1.5">
              <label className="text-gray-400 block">
                Formato por línea:{' '}
                <code className="text-amber-300">
                  SKU; Nombre; Categoría; Unidad; Stock; Costo; Precio Venta; IVA (0 / 8 / 16 / 31)
                </code>
              </label>
              <textarea
                rows={5}
                value={bulkText}
                onChange={(e) => setBulkText(e.target.value)}
                placeholder="Pegue aquí su lista de productos (separados por punto y coma, coma o tabulador)..."
                className="w-full bg-[#0d0d14] border border-[#34334a] focus:border-blue-400 rounded-xl p-3 text-xs text-white font-mono-numbers focus:outline-none"
              />
            </div>

            {bulkPreview.items.length > 0 && (
              <div className="bg-[#161724] border border-[#2c2e45] rounded-xl overflow-hidden">
                <div className="px-3 py-2 bg-[#1c1d2e] text-xs font-semibold text-emerald-300 flex items-center justify-between">
                  <span>Vista previa: {bulkPreview.items.length} producto(s) listos</span>
                  {bulkPreview.skippedLines > 0 && (
                    <span className="text-amber-300">{bulkPreview.skippedLines} línea(s) omitidas</span>
                  )}
                </div>
                <div className="max-h-44 overflow-y-auto">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-gray-400 border-b border-[#282a3e]">
                        <th className="py-1.5 px-2 text-left">SKU</th>
                        <th className="py-1.5 px-2 text-left">Producto</th>
                        <th className="py-1.5 px-2 text-center">Stock</th>
                        <th className="py-1.5 px-2 text-right">Costo Bs.</th>
                        <th className="py-1.5 px-2 text-right">Venta Bs.</th>
                        <th className="py-1.5 px-2 text-center">IVA</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222336]">
                      {bulkPreview.items.map((it, idx) => (
                        <tr key={idx}>
                          <td className="py-1.5 px-2 font-mono-numbers text-amber-200">{it.sku}</td>
                          <td className="py-1.5 px-2 text-white">{it.name}</td>
                          <td className="py-1.5 px-2 text-center font-mono-numbers">
                            {it.currentStock} {it.unit}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-numbers">
                            {it.weightedAverageCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 px-2 text-right font-mono-numbers text-emerald-300">
                            {it.salePriceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            {VAT_CONDITION_META[resolveItemVatCondition(it)].shortLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowQuickImportModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={bulkPreview.items.length === 0}
                onClick={handleConfirmBulkImport}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
              >
                Importar {bulkPreview.items.length} Producto(s)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase / Kardex Movement Modal */}
      {showMovementModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div>
                <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                  {movType === 'ENTRADA' ? 'Registrar Compra / Entrada (CPP)' : 'Movimiento Kardex'}
                </h3>
                <p className="text-[11px] text-gray-400">
                  Recálculo automático de Costo Promedio Ponderado e integración contable
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMovementModal(false)}
                className="text-gray-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Tipo de Movimiento:</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setMovType('ENTRADA')}
                    className={`py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                      movType === 'ENTRADA'
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'bg-[#1b1a29] text-gray-400 hover:text-white'
                    }`}
                  >
                    + COMPRA / ENTRADA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMovTargetMode('existing');
                      setMovType('SALIDA');
                    }}
                    className={`py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                      movType === 'SALIDA'
                        ? 'bg-amber-600 text-white shadow-md'
                        : 'bg-[#1b1a29] text-gray-400 hover:text-white'
                    }`}
                  >
                    − SALIDA
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMovTargetMode('existing');
                      setMovType('AJUSTE');
                    }}
                    className={`py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                      movType === 'AJUSTE'
                        ? 'bg-blue-600 text-white shadow-md'
                        : 'bg-[#1b1a29] text-gray-400 hover:text-white'
                    }`}
                  >
                    AJUSTE
                  </button>
                </div>
              </div>

              {/* Product Selector OR Create New on-the-fly */}
              <div className="bg-[#171624] p-3 rounded-xl border border-[#2c2b42] space-y-2.5">
                {movType === 'ENTRADA' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMovTargetMode('existing')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold ${
                        movTargetMode === 'existing'
                          ? 'bg-[#d4af37] text-black'
                          : 'bg-[#222133] text-gray-300'
                      }`}
                    >
                      Producto Existente
                    </button>
                    <button
                      type="button"
                      onClick={() => setMovTargetMode('new')}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold ${
                        movTargetMode === 'new'
                          ? 'bg-[#d4af37] text-black'
                          : 'bg-[#222133] text-gray-300'
                      }`}
                    >
                      + Crear Producto Nuevo
                    </button>
                  </div>
                )}

                {movTargetMode === 'existing' ? (
                  <div>
                    <label className="text-gray-400 block mb-1">Producto del Catálogo:</label>
                    <select
                      value={selectedProductId}
                      onChange={(e) => {
                        const id = e.target.value;
                        setSelectedProductId(id);
                        const found = companyItems.find((x) => x.id === id);
                        if (found) {
                          setMovVatCondition(resolveItemVatCondition(found));
                          setMovUnitCostInput(
                            movCostCurrency === 'USD'
                              ? found.costUSD ?? +(found.weightedAverageCostVES / safeBcvRate).toFixed(2)
                              : found.weightedAverageCostVES
                          );
                        }
                      }}
                      className="w-full bg-[#0d0d14] border border-[#333148] rounded-lg px-3 py-2 text-white"
                    >
                      {companyItems.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.sku} • {it.name} (Stock: {it.currentStock} {it.unit})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-gray-400 block mb-1 text-[11px]">SKU:</label>
                        <input
                          type="text"
                          value={newProdSku}
                          onChange={(e) => setNewProdSku(e.target.value.toUpperCase())}
                          placeholder="SKU-006"
                          className="w-full bg-[#0d0d14] border border-[#333148] rounded px-2 py-1.5 text-amber-200 font-mono-numbers"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="text-gray-400 block mb-1 text-[11px]">Nombre Producto:</label>
                        <input
                          type="text"
                          value={newProdName}
                          onChange={(e) => setNewProdName(e.target.value)}
                          placeholder="Nombre del artículo"
                          className="w-full bg-[#0d0d14] border border-[#333148] rounded px-2 py-1.5 text-white"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="text-gray-400 block mb-1 text-[11px]">Categoría:</label>
                        <input
                          type="text"
                          value={newProdCategory}
                          onChange={(e) => setNewProdCategory(e.target.value)}
                          className="w-full bg-[#0d0d14] border border-[#333148] rounded px-2 py-1.5 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-gray-400 block mb-1 text-[11px]">Unidad:</label>
                        <input
                          type="text"
                          value={newProdUnit}
                          onChange={(e) => setNewProdUnit(e.target.value)}
                          className="w-full bg-[#0d0d14] border border-[#333148] rounded px-2 py-1.5 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-gray-400 block mb-1 text-[11px]">P. Venta ($):</label>
                        <input
                          type="number"
                          step="0.01"
                          value={newProdSaleUSD}
                          onChange={(e) => setNewProdSaleUSD(parseFloat(e.target.value) || 0)}
                          className="w-full bg-[#0d0d14] border border-[#333148] rounded px-2 py-1.5 text-emerald-300 font-mono-numbers"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-gray-400 block mb-1">Fecha:</label>
                  <input
                    type="date"
                    value={movDate}
                    onChange={(e) => setMovDate(e.target.value)}
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-2.5 py-1.5 text-white"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">
                    Cantidad ({movTargetMode === 'new' ? newProdUnit : selectedProductForMovement?.unit || 'u'}):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={movQty}
                    onChange={(e) => setMovQty(parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-2.5 py-1.5 text-white font-mono-numbers font-semibold"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-gray-400">Costo Unit.:</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (movCostCurrency === 'USD') {
                          setMovCostCurrency('VES');
                          setMovUnitCostInput(movUnitCostVES);
                        } else {
                          setMovCostCurrency('USD');
                          setMovUnitCostInput(movUnitCostUSD);
                        }
                      }}
                      className="text-[10px] px-1.5 py-0.2 rounded bg-[#252438] text-amber-300 font-bold"
                    >
                      {movCostCurrency === 'USD' ? 'USD → Bs.' : 'Bs. → USD'}
                    </button>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    disabled={movType === 'SALIDA'}
                    value={movUnitCostInput}
                    onChange={(e) => setMovUnitCostInput(parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#181824] border border-[#333148] disabled:opacity-50 rounded-lg px-2.5 py-1.5 text-amber-300 font-mono-numbers font-semibold"
                  />
                </div>
              </div>

              {movType === 'ENTRADA' && (
                <div className="text-[11px] text-gray-400 font-mono-numbers">
                  Equivalente unitario: <strong className="text-amber-300">Bs. {movUnitCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong> (${movUnitCostUSD.toFixed(2)} USD @ Bs. {safeBcvRate.toFixed(2)})
                </div>
              )}

              {/* Accounting Integration for Purchases */}
              {movType === 'ENTRADA' && onSavePurchaseEntry && (
                <div className="bg-[#131820] border border-emerald-700/40 rounded-xl p-3 space-y-2.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={movPostToJournal}
                      onChange={(e) => setMovPostToJournal(e.target.checked)}
                      className="rounded border-[#333148] text-emerald-500"
                    />
                    <span className="font-bold text-emerald-300">
                      Generar asiento de Compra + Crédito Fiscal IVA en Libro Diario
                    </span>
                  </label>

                  {movPostToJournal && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      <input
                        type="text"
                        value={movSupplierName}
                        onChange={(e) => setMovSupplierName(e.target.value)}
                        placeholder="Proveedor (opcional)"
                        className="bg-[#0d0d14] border border-[#333148] rounded px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="text"
                        value={movInvoiceRef}
                        onChange={(e) => setMovInvoiceRef(e.target.value)}
                        placeholder="N° Factura proveedor"
                        className="bg-[#0d0d14] border border-[#333148] rounded px-2.5 py-1.5 text-white font-mono-numbers"
                      />
                      <select
                        value={movVatCondition}
                        onChange={(e) => setMovVatCondition(e.target.value as InventoryVatCondition)}
                        className="bg-[#0d0d14] border border-[#333148] rounded px-2.5 py-1.5 text-amber-200"
                      >
                        <option value="general_16">IVA 16% (Crédito Fiscal)</option>
                        <option value="exento">Exento 0% IVA</option>
                        <option value="reducida_8">IVA 8% (Reducida)</option>
                        <option value="adicional_31">IVA 31% (Adicional)</option>
                      </select>
                      <select
                        value={movPaymentAccountCode}
                        onChange={(e) => setMovPaymentAccountCode(e.target.value)}
                        className="bg-[#0d0d14] border border-[#333148] rounded px-2.5 py-1.5 text-white"
                      >
                        {paymentAccountOptions.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="text-gray-400 block mb-1">Motivo / Observación:</label>
                <input
                  type="text"
                  value={movReason}
                  onChange={(e) => setMovReason(e.target.value)}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white"
                />
              </div>

              {/* Real-time CPP recalculation preview */}
              {movType === 'ENTRADA' && (
                <div className="bg-[#181726] p-3 rounded-xl border border-[#2d2b40] space-y-1 text-[11px]">
                  <span className="text-amber-300 font-semibold block">
                    Recálculo Automático Costo Promedio (CPP):
                  </span>
                  {movTargetMode === 'existing' && selectedProductForMovement && (
                    <div className="flex justify-between text-gray-300">
                      <span>Stock Actual:</span>
                      <span className="font-mono-numbers">
                        {selectedProductForMovement.currentStock} @ Bs.{' '}
                        {selectedProductForMovement.weightedAverageCostVES.toLocaleString('es-VE', {
                          minimumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-emerald-300">
                    <span>Nueva Existencia Proyectada:</span>
                    <span className="font-mono-numbers font-bold">
                      {projectedCpp.newStock}{' '}
                      {movTargetMode === 'new' ? newProdUnit : selectedProductForMovement?.unit}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#f5de8f]">
                    <span>Nuevo CPP Proyectado:</span>
                    <span className="font-mono-numbers font-bold">
                      Bs. {projectedCpp.newCppVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })} ($
                      {(projectedCpp.newCppVES / safeBcvRate).toFixed(2)} USD)
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowMovementModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleApplyMovement}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold cursor-pointer"
              >
                {movType === 'ENTRADA' ? 'Guardar Compra y Actualizar CPP' : 'Registrar Movimiento'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Item Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-red-600/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 text-red-400" />
              <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                Eliminar Producto del Inventario
              </h3>
            </div>
            <p className="text-sm text-gray-300">
              ¿Desea eliminar el producto <strong className="text-white">{itemToDelete.name}</strong> (SKU:{' '}
              {itemToDelete.sku}) con existencia de {itemToDelete.currentStock} {itemToDelete.unit}?
            </p>
            <div className="p-3 bg-red-950/30 rounded-xl border border-red-900/60 text-xs text-red-200">
              Se actualizará automáticamente la valoración total del inventario en el Balance General.
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteItem(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Eliminar Producto
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
