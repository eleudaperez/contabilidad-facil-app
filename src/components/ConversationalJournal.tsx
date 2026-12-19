/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Sparkles,
  Mic,
  MicOff,
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  BookOpen,
  DollarSign,
  FileText,
  Package,
  Layers,
  Edit2,
  Trash2,
  User,
  Hash,
  Calendar,
  X,
  ExternalLink,
} from 'lucide-react';
import {
  Company,
  JournalEntry,
  FiscalInvoice,
  JournalLine,
  InventoryItem,
  InventoryVatCondition,
} from '../types/accounting';
import { standardChartOfAccounts } from '../data/chartOfAccounts';
import { StorageService } from '../services/storageService';
import { auth } from '../services/firebase';
import { FirestoreStorage } from '../services/firestoreStorageService';
import {
  applyPurchaseToInventoryItem,
  buildCostOfSalesJournalEntry,
  computeWeightedAverageCost,
  resolveItemVatCondition,
} from '../utils/inventoryHelpers';
import { parseTransactionsLocally } from '../utils/localAccountingFallback';

interface Props {
  activeCompany: Company;
  bcvRate: number;
  entries?: JournalEntry[];
  inventoryItems?: InventoryItem[];
  onSaveEntry: (entry: JournalEntry, invoice?: FiscalInvoice) => void;
  onDeleteEntry?: (id: string) => void;
  onSaveInventoryItem?: (item: InventoryItem) => Promise<void> | void;
  onOpenVoiceModal?: () => void;
  onNavigateToModule?: (module: string) => void;
}

export const ConversationalJournal: React.FC<Props> = ({
  activeCompany,
  bcvRate,
  entries = [],
  inventoryItems = [],
  onSaveEntry,
  onDeleteEntry,
  onSaveInventoryItem,
  onOpenVoiceModal,
  onNavigateToModule,
}) => {
  const companyInventory = inventoryItems.filter((i) => i.companyId === activeCompany.id);
  const [prompt, setPrompt] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [proposals, setProposals] = useState<any[] | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit entry modal state for Rule 6
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<JournalEntry | null>(null);

  // Calculate historical company average transaction size
  const companyEntries = entries.filter((e) => e.companyId === activeCompany.id);
  const avgEntryVES =
    companyEntries.length > 0
      ? companyEntries.reduce((sum, e) => sum + (e.amountVES || 0), 0) / companyEntries.length
      : 50000;

  // Quick prompt templates
  const samplePrompts = [
    'Vendí 200 dólares en harina de maíz a crédito al cliente Inversiones XYZ RIF J-31089234-5 según Factura 1024',
    'Compré 150 dólares en repuestos industriales al contado según factura 889 al proveedor Ferretería Central RIF J-12345678-9',
    '1. Vendí 300$ en víveres al cliente Distribuidora del Este RIF J-29384920-1 Factura 501.\n2. Pagué 5.000 Bs por servicio de internet CANTV con transferencia Banesco.',
    'Cobré 300 dólares de la factura pendiente del cliente en efectivo',
    'Vendí mercancía ferretera por 800 dólares al contado con IVA 16% cancelado en divisas al cliente Juan Pérez RIF V-14234567-8',
  ];

  // Speech Recognition (Web Speech API)
  const toggleListening = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      setErrorMsg('Su navegador no soporta dictado por voz directo. Por favor escriba en el cuadro de texto.');
      return;
    }

    if (isListening) {
      setIsListening(false);
      return;
    }

    try {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.lang = 'es-VE';
      recognition.continuous = false;
      recognition.interimResults = false;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
        setIsListening(false);
      };

      recognition.onerror = () => {
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err) {
      console.error('Speech error:', err);
      setIsListening(false);
    }
  };

  const handleInterpret = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!prompt.trim()) return;

    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setProposals(null);

    try {
      const companyAccounts = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);
      let rawOps: any[] = [];

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4500);

        const res = await fetch('/api/accounting/interpret', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            prompt,
            bcvRate,
            historicalAverageVES: avgEntryVES,
            companyAccounts,
            companyContext: {
              name: activeCompany.name,
              rif: activeCompany.rif,
              businessType: activeCompany.businessType,
              isSpecialTaxpayer: activeCompany.isSpecialTaxpayer,
              activeSeries: activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId)?.prefix || 'A-',
            },
          }),
        });
        clearTimeout(timeoutId);

        const contentType = (res.headers.get('content-type') || '').toLowerCase();
        if (res.ok && contentType.includes('application/json')) {
          const data = await res.json();
          if (data?.success) {
            rawOps = data.operations || (data.data ? (Array.isArray(data.data) ? data.data : [data.data]) : []);
          }
        }
      } catch {
        // En despliegue estático o sin servidor activo, se utiliza automáticamente el motor local
      }

      if (!rawOps || rawOps.length === 0) {
        rawOps = parseTransactionsLocally(
          prompt,
          bcvRate,
          activeCompany.isSpecialTaxpayer,
          avgEntryVES,
          companyAccounts
        );
      }

      if (rawOps.length > 0) {
        // Normalize proposals with active series and default date
        const today = new Date().toISOString().split('T')[0];
        const activeSeries = activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId) || activeCompany.series[0];

        const preparedOps = rawOps.map((op: any, idx: number) => {
          const isUnusuallyHigh =
            op.isUnusuallyHigh ||
            op.amountVES > avgEntryVES * 3 ||
            op.amountVES > 200000 ||
            op.amountUSD > 5000;

          const missing = [...(op.missingFields || [])];
          if (!op.amountVES || op.amountVES <= 0) {
            if (!missing.includes('amount')) missing.push('amount');
          }
          if (!op.partyName && !missing.includes('partyName')) missing.push('partyName');
          if (!op.partyRif && !missing.includes('partyRif')) missing.push('partyRif');
          if (!op.invoiceNumber && (op.transactionType === 'VENTA' || op.transactionType === 'COMPRA') && !missing.includes('invoiceNumber')) {
            missing.push('invoiceNumber');
          }

          return {
            ...op,
            id: `prop-${Date.now()}-${idx}`,
            date: op.date || today,
            partyName: op.partyName || op.invoiceData?.partyName || '',
            partyRif: op.partyRif || op.invoiceData?.partyRif || '',
            invoiceNumber: op.invoiceNumber || op.invoiceData?.invoiceNumber || '',
            controlNumber: op.controlNumber || op.invoiceData?.controlNumber || '',
            series: op.invoiceData?.series || activeSeries?.prefix || 'A-',
            missingFields: Array.from(new Set(missing)),
            isUnusuallyHigh,
            outlierConfirmed: false,
            proposedNewAccount: op.proposedNewAccount || null,
            createAccountChecked: op.proposedNewAccount ? true : false,
            invSyncChecked: false,
            invTargetMode: companyInventory.length > 0 ? 'existing' : 'new',
            invItemId: companyInventory[0]?.id || '',
            invQty: 1,
            invNewSku: `SKU-${(companyInventory.length + idx + 1).toString().padStart(3, '0')}`,
            invNewName: op.summary ? String(op.summary).slice(0, 40) : 'Mercancía',
            warningMessage:
              op.warningMessage ||
              (isUnusuallyHigh
                ? `⚠️ Este monto (Bs. ${(op.amountVES || 0).toLocaleString('es-VE', { minimumFractionDigits: 2 })}) es mucho mayor que lo habitual para la empresa (promedio: Bs. ${avgEntryVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}). Requiere confirmación expresa antes de guardar.`
                : ''),
          };
        });

        setProposals(preparedOps);
      } else {
        setErrorMsg('No se detectaron transacciones válidas. Verifique que el texto describa una compra, venta o movimiento.');
      }
    } catch (err: any) {
      console.error(err);
      setErrorMsg('No se pudo estructurar el asiento. Intente reformular la operación indicando monto y moneda.');
    } finally {
      setIsLoading(false);
    }
  };

  // Modify individual proposal fields in place (Rule 4 & 5)
  const updateProposalField = (index: number, field: string, value: any) => {
    if (!proposals) return;
    setProposals((prev) => {
      if (!prev) return null;
      const updated = [...prev];
      const target = { ...updated[index], [field]: value };

      // Update missingFields list if filled
      if (target.missingFields && value && typeof value === 'string' && value.trim().length > 0) {
        target.missingFields = target.missingFields.filter((f: string) => f !== field);
      }

      updated[index] = target;
      return updated;
    });
  };

  // Recalculate proposal amounts and accounting entries dynamically when user inputs missing amount (Rule 1, 2, 4)
  const handleRecalculateProposalAmount = (
    propIndex: number,
    rawAmount: number,
    currency: 'USD' | 'VES',
    taxRate: number
  ) => {
    if (!proposals || !proposals[propIndex]) return;
    setProposals((prev) => {
      if (!prev) return null;
      const updated = [...prev];
      const target = { ...updated[propIndex] };

      const rate = target.bcvRateUsed || bcvRate || 896.1225;
      const numAmount = Number(rawAmount) || 0;
      const amountUSD = currency === 'USD' ? numAmount : (rate > 0 ? +(numAmount / rate).toFixed(2) : 0);
      const amountVES = currency === 'USD' ? +(numAmount * rate).toFixed(2) : numAmount;

      let baseAmountVES = amountVES;
      let vatAmountVES = 0;
      let exemptAmountVES = 0;

      if (taxRate === 0) {
        exemptAmountVES = amountVES;
        baseAmountVES = 0;
        vatAmountVES = 0;
      } else if (taxRate === 16) {
        baseAmountVES = +(amountVES / 1.16).toFixed(2);
        vatAmountVES = +(amountVES - baseAmountVES).toFixed(2);
      } else if (taxRate === 8) {
        baseAmountVES = +(amountVES / 1.08).toFixed(2);
        vatAmountVES = +(amountVES - baseAmountVES).toFixed(2);
      } else if (taxRate === 31) {
        baseAmountVES = +(amountVES / 1.31).toFixed(2);
        vatAmountVES = +(amountVES - baseAmountVES).toFixed(2);
      }

      const isSale = target.transactionType === 'VENTA';
      const entries: any[] = [];

      if (isSale) {
        entries.push({
          accountCode: '1.1.02.01',
          accountName: '1.1.02.01 - Cuentas por Cobrar Clientes',
          debit: amountVES,
          credit: 0,
          concept: `Cobro/Crédito Venta ${target.partyName ? `a ${target.partyName}` : ''}`,
        });
        if (baseAmountVES > 0) {
          entries.push({
            accountCode: '4.1.01.01',
            accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
            debit: 0,
            credit: baseAmountVES,
            concept: 'Base imponible venta factura',
          });
        }
        if (exemptAmountVES > 0) {
          entries.push({
            accountCode: '4.1.01.02',
            accountName: '4.1.01.02 - Ventas de Mercancías Exentas',
            debit: 0,
            credit: exemptAmountVES,
            concept: 'Monto exento de venta',
          });
        }
        if (vatAmountVES > 0) {
          entries.push({
            accountCode: '2.1.03.01',
            accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
            debit: 0,
            credit: vatAmountVES,
            concept: 'IVA 16% Débito Fiscal causado',
          });
        }
      } else {
        const expCode = target.proposedNewAccount?.code || (taxRate === 0 ? '5.1.01.01' : '1.1.03.01');
        const expName = target.proposedNewAccount
          ? `${target.proposedNewAccount.code} - ${target.proposedNewAccount.name}`
          : (taxRate === 0 ? '5.1.01.01 - Compras de Mercancías Exentas' : '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)');

        if (baseAmountVES > 0) {
          entries.push({
            accountCode: expCode,
            accountName: expName,
            debit: baseAmountVES,
            credit: 0,
            concept: `Base imponible adquisición ${target.partyName ? `de ${target.partyName}` : ''}`,
          });
        }
        if (exemptAmountVES > 0) {
          entries.push({
            accountCode: expCode,
            accountName: expName,
            debit: exemptAmountVES,
            credit: 0,
            concept: 'Adquisición de bienes o servicios exentos',
          });
        }
        if (vatAmountVES > 0) {
          entries.push({
            accountCode: '1.1.04.01',
            accountName: '1.1.04.01 - Crédito Fiscal IVA (16% Soportado)',
            debit: vatAmountVES,
            credit: 0,
            concept: 'Crédito fiscal IVA deducible',
          });
        }
        entries.push({
          accountCode: '2.1.01.01',
          accountName: '2.1.01.01 - Cuentas por Pagar Proveedores Comerciales',
          debit: 0,
          credit: amountVES,
          concept: `Total por pagar a ${target.partyName || 'Proveedor'}`,
        });
      }

      const isUnusuallyHigh = amountVES > avgEntryVES * 3 || amountVES > 200000 || amountUSD > 5000;
      let missing = target.missingFields || [];
      if (amountVES > 0) {
        missing = missing.filter((f: string) => f !== 'amount');
      }

      target.currencyOrigin = currency;
      target.taxRate = taxRate;
      target.amountUSD = amountUSD;
      target.amountVES = amountVES;
      target.baseAmountVES = baseAmountVES;
      target.vatAmountVES = vatAmountVES;
      target.exemptAmountVES = exemptAmountVES;
      target.suggestedEntries = entries;
      target.isUnusuallyHigh = isUnusuallyHigh;
      target.missingFields = Array.from(new Set(missing));
      if (isUnusuallyHigh) {
        target.warningMessage = `⚠️ Este monto (Bs. ${amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}) es mucho mayor que lo habitual para la empresa (promedio: Bs. ${avgEntryVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}). Requiere confirmación expresa antes de guardar.`;
      } else {
        target.warningMessage = '';
      }

      updated[propIndex] = target;
      return updated;
    });
  };

  // Confirm and Save an individual proposal (Rule 3 & 4 & 5)
  const handleSaveIndividualProposal = (propIndex: number) => {
    if (!proposals || !proposals[propIndex]) return;
    const prop = proposals[propIndex];

    // Check mandatory fields: do not allow silent generic placeholders or zero amounts!
    if (!prop.amountVES || prop.amountVES <= 0) {
      setErrorMsg('Por favor indique el monto de la operación antes de guardar.');
      return;
    }

    if (!prop.partyName || !prop.partyName.trim()) {
      setErrorMsg('Por favor complete el nombre del tercero (Cliente o Proveedor) antes de guardar.');
      return;
    }

    if (!prop.partyRif || !prop.partyRif.trim()) {
      setErrorMsg('Por favor complete el número de RIF del tercero antes de guardar.');
      return;
    }

    const cleanInvNum = prop.invoiceNumber && prop.invoiceNumber.trim() ? prop.invoiceNumber.trim() : '';
    if ((prop.transactionType === 'VENTA' || prop.transactionType === 'COMPRA') && !cleanInvNum) {
      setErrorMsg('Por favor complete el número de la factura (ej. 0046) antes de registrar el asiento contable.');
      return;
    }

    if (prop.isUnusuallyHigh && !prop.outlierConfirmed) {
      setErrorMsg('⚠️ Este monto es desproporcionadamente alto. Debe marcar la casilla de confirmación antes de guardar.');
      return;
    }

    if (prop.isAmountAmbiguous && !prop.ambiguousConfirmed && !prop.outlierConfirmed) {
      setErrorMsg(`ℹ️ Confirme la cifra de Bs. ${prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })} marcando la casilla antes de guardar.`);
      return;
    }

    const entryId = 'je-' + Date.now() + '-' + propIndex;
    const invId = 'inv-' + Date.now() + '-' + propIndex;
    const entryDate = prop.date || new Date().toISOString().split('T')[0];
    const isFiscal = prop.transactionType === 'VENTA' || prop.transactionType === 'COMPRA';

    // Format Journal Entry
    const newEntry: JournalEntry = {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: companyEntries.length + 1,
      date: entryDate,
      description: prop.summary || `Operación ${prop.transactionType} - ${prop.partyName}`,
      referenceDoc: cleanInvNum
        ? `Factura ${cleanInvNum}`
        : `${prop.transactionType} ${prop.partyName ? `con ${prop.partyName}` : ''}`.trim(),
      currencyOrigin: prop.currencyOrigin === 'USD' ? 'USD' : 'VES',
      amountUSD: prop.amountUSD || (bcvRate > 0 ? prop.amountVES / bcvRate : 0),
      amountVES: prop.amountVES,
      bcvRate: prop.bcvRateUsed || bcvRate,
      linkedInvoiceId: isFiscal ? invId : undefined,
      createdAt: new Date().toISOString(),
      lines: (prop.suggestedEntries || []).map((line: any, idx: number) => ({
        id: `jl-${entryId}-${idx}`,
        accountCode: line.accountCode || `0.${idx + 1}`,
        accountName: line.accountName,
        debit: Number(line.debit) || 0,
        credit: Number(line.credit) || 0,
        memo: line.concept || prop.summary,
      })),
    };

    // Build Fiscal Invoice if it is a sale or purchase
    let fiscalInv: FiscalInvoice | undefined;
    if (isFiscal) {
      const activeSeries =
        activeCompany.series.find((s) => s.id === activeCompany.activeSeriesId) || activeCompany.series[0];
      const invNum =
        cleanInvNum ||
        `${activeSeries?.prefix || 'A-'}${String(activeSeries?.nextInvoiceNumber || 100).padStart(8, '0')}`;
      const ctrlNum =
        prop.controlNumber && prop.controlNumber.trim()
          ? prop.controlNumber.trim()
          : `00-${String(activeSeries?.nextControlNumber || 500).padStart(8, '0')}`;

      fiscalInv = {
        id: invId,
        companyId: activeCompany.id,
        journalEntryId: entryId,
        book: prop.transactionType === 'VENTA' ? 'VENTAS' : 'COMPRAS',
        operationNumber: 99,
        operationDate: entryDate,
        invoiceNumber: invNum,
        controlNumber: ctrlNum,
        series: activeSeries?.prefix?.replace('-', '') || 'A',
        documentType: 'Factura',
        partyRif: prop.partyRif.trim(),
        partyName: prop.partyName.trim(),
        partyType: 'Contribuyente',
        invoicingMethodUsed: activeCompany.defaultInvoicingMethod,
        totalWithVat: prop.amountVES,
        exemptAmount: prop.exemptAmountVES || 0,
        baseGeneral: prop.baseAmountVES || (prop.taxRate === 16 ? +(prop.amountVES / 1.16).toFixed(2) : 0),
        vatGeneral: prop.vatAmountVES || (prop.taxRate === 16 ? +(prop.amountVES - prop.amountVES / 1.16).toFixed(2) : 0),
        baseReduced: prop.taxRate === 8 ? prop.baseAmountVES : 0,
        vatReduced: prop.taxRate === 8 ? prop.vatAmountVES : 0,
        baseAdditional: prop.taxRate === 31 ? prop.baseAmountVES : 0,
        vatAdditional: prop.taxRate === 31 ? prop.vatAmountVES : 0,
        igtfAmount: 0,
        vatRetained: 0,
        usdReferenceAmount: prop.amountUSD,
        bcvRate: prop.bcvRateUsed || bcvRate,
        notes: `Registrado mediante Registro Conversacional: "${prompt.slice(0, 100)}"`,
      };
    }

    // Automatically incorporate proposed new account into company chart of accounts if accepted
    let accountCreatedNote = '';
    if (prop.proposedNewAccount && prop.createAccountChecked !== false) {
      const newAccItem = {
        code: prop.proposedNewAccount.code,
        name: prop.proposedNewAccount.name,
        type: (prop.proposedNewAccount.type as any) || 'GASTOS',
        subType: 'Personalizada',
        level: (prop.proposedNewAccount.code.split('.').length as any) || 3,
        parentCode: prop.proposedNewAccount.parentCode,
        isActive: true,
        isCustom: true,
        notes: prop.proposedNewAccount.reason,
        companyId: activeCompany.id,
      };
      StorageService.saveAccount(activeCompany.id, newAccItem);
      if (auth.currentUser) {
        FirestoreStorage.saveAccount(auth.currentUser.uid, activeCompany.id, newAccItem).catch((e) =>
          console.warn('Could not sync proposed account to Firestore:', e)
        );
      }
      accountCreatedNote = ` y se incorporó la subcuenta "${prop.proposedNewAccount.code} - ${prop.proposedNewAccount.name}" al Plan de Cuentas`;
    }

    // Optional Inventory CPP update/deduction
    let invNote = '';
    if (prop.invSyncChecked && onSaveInventoryItem && (Number(prop.invQty) || 0) > 0) {
      const qty = Number(prop.invQty) || 1;
      const rateUsed = prop.bcvRateUsed || bcvRate || 1;
      const baseCostVES =
        (Number(prop.baseAmountVES) || 0) + (Number(prop.exemptAmountVES) || 0) ||
        +(Number(prop.amountVES || 0) / 1.16).toFixed(2);
      const unitCostVES = +(baseCostVES / qty).toFixed(2);
      const vatCond: InventoryVatCondition =
        prop.taxRate === 0 ? 'exento' : prop.taxRate === 8 ? 'reducida_8' : prop.taxRate === 31 ? 'adicional_31' : 'general_16';

      if (prop.transactionType === 'COMPRA') {
        if (prop.invTargetMode === 'existing') {
          const existing = companyInventory.find((i) => i.id === prop.invItemId);
          if (existing) {
            onSaveInventoryItem(
              applyPurchaseToInventoryItem({
                existingItem: existing,
                companyId: activeCompany.id,
                quantity: qty,
                unitCostVES,
                bcvRate: rateUsed,
                vatCondition: resolveItemVatCondition(existing),
              })
            );
            invNote = ` + Inventario actualizado (+${qty} ${existing.unit} en ${existing.name})`;
          }
        } else if (prop.invNewName?.trim()) {
          onSaveInventoryItem(
            applyPurchaseToInventoryItem({
              companyId: activeCompany.id,
              sku: prop.invNewSku || `SKU-${(companyInventory.length + 1).toString().padStart(3, '0')}`,
              name: prop.invNewName.trim(),
              quantity: qty,
              unitCostVES,
              bcvRate: rateUsed,
              vatCondition: vatCond,
            })
          );
          invNote = ` + Producto "${prop.invNewName.trim()}" agregado al inventario`;
        }
        if (fiscalInv) fiscalInv.inventoryAdjusted = true;
      } else if (prop.transactionType === 'VENTA') {
        const existing = companyInventory.find((i) => i.id === prop.invItemId);
        if (existing) {
          onSaveInventoryItem({
            ...existing,
            currentStock: Math.max(0, +(existing.currentStock - qty).toFixed(4)),
          });
          const cosEntry = buildCostOfSalesJournalEntry({
            companyId: activeCompany.id,
            entryNumber: companyEntries.length + 2,
            date: entryDate,
            invoiceNumber: cleanInvNum || 'S/N',
            partyName: prop.partyName || 'Cliente',
            lineItems: [
              {
                id: 'cl-1',
                itemId: existing.id,
                sku: existing.sku,
                name: existing.name,
                unit: existing.unit,
                quantity: qty,
                unitPriceVES: existing.salePriceVES,
                unitCostCPP_VES: existing.weightedAverageCostVES,
                vatCondition: resolveItemVatCondition(existing),
                vatRate: prop.taxRate ?? 16,
                subtotalVES: baseCostVES,
                vatAmountVES: Number(prop.vatAmountVES) || 0,
                totalLineVES: Number(prop.amountVES) || 0,
              },
            ],
            inventoryItems: companyInventory,
            bcvRate: rateUsed,
            linkedInvoiceId: fiscalInv?.id,
          });
          if (cosEntry) {
            onSaveEntry(cosEntry);
          }
          if (fiscalInv) fiscalInv.inventoryAdjusted = true;
          invNote = ` + Descargo inventario (-${qty} ${existing.unit}) y Costo de Ventas CPP`;
        }
      }
    }

    onSaveEntry(newEntry, fiscalInv);
    setErrorMsg(null);
    setSuccessMsg(`¡Operación "${prop.summary}" guardada exitosamente en el Libro Diario${accountCreatedNote}${invNote}!`);

    // Remove the saved proposal from the list
    setProposals((prev) => {
      if (!prev) return null;
      const filtered = prev.filter((_, idx) => idx !== propIndex);
      return filtered.length > 0 ? filtered : null;
    });

    if (proposals.length <= 1) {
      setPrompt('');
    }
  };

  const handleDiscardProposal = (propIndex: number) => {
    setProposals((prev) => {
      if (!prev) return null;
      const filtered = prev.filter((_, idx) => idx !== propIndex);
      return filtered.length > 0 ? filtered : null;
    });
  };

  // Rule 6: Edit Modal State Handlers
  const handleOpenEditModal = (entry: JournalEntry) => {
    setEditingEntry(JSON.parse(JSON.stringify(entry)));
  };

  const handleSaveEditedEntry = () => {
    if (!editingEntry) return;

    // Verify balance
    const dSum = editingEntry.lines.reduce((acc, l) => acc + (Number(l.debit) || 0), 0);
    const cSum = editingEntry.lines.reduce((acc, l) => acc + (Number(l.credit) || 0), 0);

    if (Math.abs(dSum - cSum) > 0.05) {
      setErrorMsg(`El asiento está descuadrado: Total Debe = Bs. ${dSum.toFixed(2)}, Total Haber = Bs. ${cSum.toFixed(2)}. La diferencia debe ser cero.`);
      return;
    }

    onSaveEntry(editingEntry);
    setEditingEntry(null);
    setSuccessMsg('¡Asiento contable actualizado correctamente!');
  };

  const handleDeleteConfirmed = () => {
    if (entryToDelete && onDeleteEntry) {
      onDeleteEntry(entryToDelete.id);
      setEntryToDelete(null);
      setSuccessMsg('Asiento eliminado con éxito.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Top Banner / Assistant Header */}
      <div className="bg-gradient-to-r from-[#171520] via-[#1b1828] to-[#14141d] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-[#d4af37]/5 rounded-full blur-3xl pointer-events-none" />
        <div className="flex items-start gap-4">
          <div className="p-3 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black shadow-lg shadow-[#d4af37]/20 shrink-0">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2 flex-wrap">
              Asistente de Registro Contable Rápido
              <span className="text-xs bg-[#2b2512] text-[#e8ca6b] border border-[#d4af37]/30 px-2 py-0.5 rounded-full font-mono-numbers">
                SENIAT 2026 • Filtro Anti-Errores
              </span>
            </h2>
            <p className="text-sm text-gray-300 max-w-3xl leading-relaxed">
              Escriba o dicte en lenguaje natural. El sistema distingue identificadores (RIF, cédula, factura)
              de los montos reales, procesa múltiples operaciones por separado y solicita confirmación
              con resumen completo de IVA a tasa BCV antes de guardar.
            </p>
          </div>
        </div>

        {/* Input Form */}
        <form onSubmit={handleInterpret} className="mt-6 space-y-3">
          <div className="relative">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Describa una o varias operaciones: ej. 'Vendí 200 dólares en harina al cliente Distribuidora XYZ RIF J-31089234-5 Factura 1024'. Si pega varias operaciones juntas, se analizarán individualmente."
              className="w-full bg-[#0c0c11] border border-[#343245] focus:border-[#d4af37] rounded-xl p-4 text-sm text-white placeholder-gray-500 focus:outline-none transition-all shadow-inner resize-none pr-28"
            />
            <div className="absolute right-3 bottom-3 flex items-center gap-2">
              {onOpenVoiceModal && (
                <button
                  type="button"
                  onClick={onOpenVoiceModal}
                  className="p-2 rounded-lg bg-[#241a2e] hover:bg-[#342442] text-purple-300 hover:text-white border border-purple-500/40 transition-all shadow-sm"
                  title="Grabar nota de voz con procesador de dictado contable"
                >
                  <Sparkles className="w-4 h-4 text-purple-400" />
                </button>
              )}

              <button
                type="button"
                onClick={toggleListening}
                className={`p-2 rounded-lg transition-all ${
                  isListening
                    ? 'bg-red-600 text-white animate-pulse shadow-lg shadow-red-600/40'
                    : 'bg-[#22202f] hover:bg-[#2d2a40] text-gray-300 hover:text-white border border-[#3e3b52]'
                }`}
                title={isListening ? 'Detener dictado' : 'Dictar por voz'}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              <button
                type="submit"
                disabled={isLoading || !prompt.trim()}
                className="py-2 px-4 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-50 text-black font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
              >
                {isLoading ? (
                  <span>Analizando...</span>
                ) : (
                  <>
                    <span>Proponer</span>
                    <Send className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Quick Examples */}
          <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-gray-400">
            <span className="text-amber-400 font-medium">Ejemplos con RIF y Factura:</span>
            {samplePrompts.slice(0, 3).map((s, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setPrompt(s)}
                className="bg-[#161622] hover:bg-[#222233] border border-[#2c2b3d] hover:border-[#d4af37]/50 text-gray-300 hover:text-amber-200 px-2.5 py-1 rounded-lg transition-all text-left truncate max-w-xs"
              >
                "{s.slice(0, 50)}..."
              </button>
            ))}
          </div>
        </form>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/40 border border-emerald-600/50 text-emerald-200 flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="text-sm font-medium">{successMsg}</span>
          </div>
          <button
            onClick={() => setSuccessMsg(null)}
            className="text-emerald-400 hover:text-white text-xs px-2 py-1 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-950/40 border border-red-600/50 text-red-200 flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
            <span className="text-sm font-medium">{errorMsg}</span>
          </div>
          <button
            onClick={() => setErrorMsg(null)}
            className="text-red-400 hover:text-white text-xs px-2 py-1 rounded"
          >
            ✕
          </button>
        </div>
      )}

      {/* Multiple Operations Alert Banner (Rule 3) */}
      {proposals && proposals.length > 1 && (
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-600/50 text-amber-200 flex items-center gap-3">
          <Layers className="w-5 h-5 text-amber-400 shrink-0" />
          <div className="text-sm">
            <strong className="text-white">Se detectaron {proposals.length} operaciones independientes en el texto.</strong> Cada una se procesa por separado y requiere su propia confirmación antes de registrarse en el Libro Diario.
          </div>
        </div>
      )}

      {/* Proposal Review Cards (Rule 3, 4, 5) */}
      {proposals && proposals.map((prop, propIndex) => {
        const totalDebit = prop.suggestedEntries?.reduce((sum: number, l: any) => sum + (Number(l.debit) || 0), 0) || 0;
        const totalCredit = prop.suggestedEntries?.reduce((sum: number, l: any) => sum + (Number(l.credit) || 0), 0) || 0;
        const isBalanced = Math.abs(totalDebit - totalCredit) < 0.05 && (prop.suggestedEntries?.length || 0) > 0;
        const hasMissingAmount = !prop.amountVES || prop.amountVES <= 0 || prop.missingFields?.includes('amount');
        const hasMissingFields =
          hasMissingAmount ||
          !prop.partyName?.trim() ||
          !prop.partyRif?.trim() ||
          (!prop.invoiceNumber?.trim() && (prop.transactionType === 'VENTA' || prop.transactionType === 'COMPRA'));

        const canSave =
          isBalanced &&
          prop.amountVES > 0 &&
          Boolean(prop.partyName?.trim()) &&
          Boolean(prop.partyRif?.trim()) &&
          (!prop.isUnusuallyHigh || prop.outlierConfirmed);

        return (
          <div
            key={prop.id || propIndex}
            className="bg-[#13131b] border-2 border-[#d4af37]/60 rounded-2xl p-6 shadow-2xl space-y-6 animate-fade-in"
          >
            {/* Header of proposal */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252538] pb-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-gradient-to-r from-[#d4af37] to-[#a38018] text-black">
                    {proposals.length > 1 ? `Operación ${propIndex + 1} de ${proposals.length}` : 'Propuesta Contable'}
                  </span>
                  <span className="text-xs bg-[#222030] text-gray-300 border border-[#3b3752] px-2 py-0.5 rounded-full">
                    Tipo: <strong className="text-white">{prop.transactionType}</strong>
                  </span>
                  <span className="text-xs bg-[#1a241e] text-emerald-300 border border-emerald-600/40 px-2 py-0.5 rounded-full">
                    Moneda: <strong className="text-white">{prop.currencyOrigin}</strong>
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-white">{prop.summary}</h3>
              </div>

              {/* Legal currency equivalent box */}
              <div className="bg-[#1b1926] border border-[#3b3752] rounded-xl px-4 py-2 text-right">
                <div className="text-[11px] text-gray-400">Total Contable Legal</div>
                <div className="text-base font-mono-numbers font-bold text-[#f3d98b]">
                  {prop.amountVES > 0
                    ? `Bs. ${prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                    : <span className="text-amber-400 text-sm font-sans">Monto pendiente</span>}
                </div>
                {prop.amountUSD > 0 && (
                  <div className="text-[11px] text-emerald-400 font-mono-numbers">
                    (${prop.amountUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD @ Bs. {prop.bcvRateUsed.toFixed(2)})
                  </div>
                )}
              </div>
            </div>

            {/* RULE 1 & 2: INTERACTIVE PROMPT FOR MISSING AMOUNT */}
            {hasMissingAmount && (
              <div className="p-4 rounded-xl bg-amber-950/40 border-2 border-amber-500 text-amber-200 space-y-3 shadow-xl animate-fade-in">
                <div className="flex items-start gap-3">
                  <HelpCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold text-amber-300 text-sm">
                      ❓ Pregunta del Asistente: ¿Cuál es el monto de la operación y en qué moneda?
                    </div>
                    <p className="text-xs text-amber-200/90 leading-relaxed">
                      El sistema descartó números de RIF, cédula o factura para proteger sus libros de asientos erróneos. Indique el importe real de la transacción:
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-gray-300 text-xs mb-1 font-semibold">
                      Monto de la Operación: <span className="text-red-400">*Requerido</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Ej. 200.00"
                      value={prop.tempAmountInput !== undefined ? prop.tempAmountInput : (prop.currencyOrigin === 'USD' ? (prop.amountUSD || '') : (prop.amountVES || ''))}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateProposalField(propIndex, 'tempAmountInput', val);
                        const num = parseFloat(val) || 0;
                        if (num > 0) {
                          handleRecalculateProposalAmount(propIndex, num, prop.currencyOrigin || 'USD', prop.taxRate ?? 16);
                        }
                      }}
                      className="w-full bg-[#0d0c14] border-2 border-amber-500/70 focus:border-amber-400 rounded-lg px-3 py-2 text-white font-mono-numbers text-sm font-bold focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-300 text-xs mb-1 font-semibold">Moneda de Pago:</label>
                    <select
                      value={prop.currencyOrigin || 'USD'}
                      onChange={(e) => {
                        const curr = e.target.value as 'USD' | 'VES';
                        updateProposalField(propIndex, 'currencyOrigin', curr);
                        const num = parseFloat(prop.tempAmountInput) || (curr === 'USD' ? prop.amountUSD : prop.amountVES) || 0;
                        if (num > 0) {
                          handleRecalculateProposalAmount(propIndex, num, curr, prop.taxRate ?? 16);
                        }
                      }}
                      className="w-full bg-[#0d0c14] border border-[#38364e] focus:border-amber-400 rounded-lg px-3 py-2 text-white text-xs font-semibold focus:outline-none"
                    >
                      <option value="USD">Dólares Estadounidenses ($ / USD)</option>
                      <option value="VES">Bolívares (Bs. / VES)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-gray-300 text-xs mb-1 font-semibold">Tratamiento IVA:</label>
                    <select
                      value={prop.taxRate ?? 16}
                      onChange={(e) => {
                        const tr = Number(e.target.value);
                        updateProposalField(propIndex, 'taxRate', tr);
                        const num = parseFloat(prop.tempAmountInput) || (prop.currencyOrigin === 'USD' ? prop.amountUSD : prop.amountVES) || 0;
                        if (num > 0) {
                          handleRecalculateProposalAmount(propIndex, num, prop.currencyOrigin || 'USD', tr);
                        }
                      }}
                      className="w-full bg-[#0d0c14] border border-[#38364e] focus:border-amber-400 rounded-lg px-3 py-2 text-white text-xs font-semibold focus:outline-none"
                    >
                      <option value={16}>Alícuota General (16%)</option>
                      <option value={0}>Exento / Exonerado (0%)</option>
                      <option value={8}>Alícuota Reducida (8%)</option>
                      <option value={31}>Alícuota Adicional (31%)</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* RULE 5: OUTLIER / ANOMALY WARNING BANNER WITH MANDATORY CONFIRMATION */}
            {prop.isUnusuallyHigh && prop.amountVES > 0 && (
              <div className="p-4 rounded-xl bg-red-950/50 border-2 border-red-500 text-red-200 space-y-3 shadow-xl animate-fade-in">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 mt-0.5 animate-pulse" />
                  <div className="space-y-1">
                    <div className="font-bold text-red-300 text-sm flex items-center gap-1.5">
                      ⚠️ Advertencia: este monto es mucho mayor que lo habitual, confírmalo
                    </div>
                    <p className="text-xs text-red-200 leading-relaxed">
                      El monto propuesto de <strong>Bs. {prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong> ({prop.amountUSD > 0 ? `$${prop.amountUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD` : 'en moneda nacional'}) es significativamente más alto que las operaciones habituales de la empresa (promedio histórico: <strong>Bs. {avgEntryVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong>).
                    </p>
                    <p className="text-[11px] text-gray-400">
                      Verifique que la cifra no corresponda a un número de RIF (ej. J-31089234-5), cédula, teléfono o número de factura.
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-lg bg-red-900/40 border border-red-500/60 cursor-pointer select-none hover:bg-red-900/60 transition-colors">
                  <input
                    type="checkbox"
                    checked={prop.outlierConfirmed || false}
                    onChange={(e) => updateProposalField(propIndex, 'outlierConfirmed', e.target.checked)}
                    className="w-4 h-4 rounded text-red-600 focus:ring-red-500 bg-[#0e0e16] border-red-400 cursor-pointer"
                  />
                  <span className="text-xs text-white font-bold">
                    Confirmo expresamente que este monto (Bs. {prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}) es correcto y NO es un identificador ni número de RIF.
                  </span>
                </label>
              </div>
            )}

            {/* RULE 1.3: MONTO AMBIGUO CON PUNTO DE MILES - CONFIRMACIÓN EXPLÍCITA REQUERIDA */}
            {prop.isAmountAmbiguous && !prop.isUnusuallyHigh && (
              <div className="bg-[#1b1912] border-2 border-amber-500/70 rounded-xl p-4 space-y-3 shadow-lg animate-fade-in">
                <div className="flex items-start gap-3 text-amber-300">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-400" />
                  <div className="space-y-1">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Lectura de Cifra con Formato Venezolano (Punto de Miles)
                    </h4>
                    <p className="text-xs text-gray-200 leading-relaxed">
                      La cifra fue interpretada como{' '}
                      <strong className="text-amber-300 font-mono-numbers text-sm font-bold">
                        Bs. {prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                      </strong>{' '}
                      (asumiendo punto de miles y coma decimal según el estándar tributario venezolano).
                    </p>
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/50 cursor-pointer select-none hover:bg-amber-950/60 transition-colors">
                  <input
                    type="checkbox"
                    checked={prop.ambiguousConfirmed || false}
                    onChange={(e) => updateProposalField(propIndex, 'ambiguousConfirmed', e.target.checked)}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-[#0e0e16] border-amber-400 cursor-pointer"
                  />
                  <span className="text-xs text-white font-bold">
                    Confirmo expresamente que el importe de la operación es Bs. {prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </label>
              </div>
            )}

            {/* RULE 4: PREGUNTAS DEL ASISTENTE ANTES DE PROPONER EL ASIENTO DEFINITIVO */}
            <div className="bg-[#181624] border border-[#36344d] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-wider">
                  <User className="w-4 h-4" />
                  Identificación de Documento y Tercero (CPA SENIAT)
                </div>
                {hasMissingFields ? (
                  <span className="text-[11px] bg-amber-950 text-amber-300 border border-amber-600/40 px-2 py-0.5 rounded-full font-medium">
                    ⚠️ Responda las preguntas pendientes
                  </span>
                ) : (
                  <span className="text-[11px] bg-emerald-950 text-emerald-300 border border-emerald-600/40 px-2 py-0.5 rounded-full font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Datos completos
                  </span>
                )}
              </div>

              {hasMissingFields && (
                <div className="text-xs text-amber-200/90 leading-relaxed bg-[#241e15] border border-amber-600/30 p-2.5 rounded-lg space-y-1">
                  <div><strong>Regla de rigor técnico:</strong> No se rellenan datos genéricos en silencio ("Cliente General", "Factura s/n", RIF de ceros).</div>
                  <div className="text-amber-300 font-medium">Por favor responda las siguientes preguntas antes de proponer el asiento definitivo:</div>
                </div>
              )}

              {/* Editable metadata grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                {/* Date */}
                <div>
                  <label className="block text-gray-400 mb-1 font-medium">1. Fecha de Operación:</label>
                  <input
                    type="date"
                    value={prop.date}
                    onChange={(e) => updateProposalField(propIndex, 'date', e.target.value)}
                    className="w-full bg-[#0e0e16] border border-[#38364e] focus:border-[#d4af37] rounded-lg px-2.5 py-1.5 text-white font-mono-numbers focus:outline-none"
                  />
                </div>

                {/* Party Name */}
                <div>
                  <label className="block text-gray-400 mb-1 font-medium">
                    {prop.transactionType === 'VENTA' ? '2. ¿Nombre del Cliente?' : '2. ¿Nombre del Proveedor?'}
                    {!prop.partyName && <span className="text-red-400 ml-1 font-bold">*Falta</span>}
                  </label>
                  <input
                    type="text"
                    value={prop.partyName}
                    onChange={(e) => updateProposalField(propIndex, 'partyName', e.target.value)}
                    placeholder={prop.transactionType === 'VENTA' ? 'Indique nombre del cliente' : 'Indique nombre del proveedor'}
                    className={`w-full bg-[#0e0e16] border rounded-lg px-2.5 py-1.5 text-white focus:outline-none ${
                      !prop.partyName ? 'border-amber-500/70 bg-amber-950/20' : 'border-[#38364e] focus:border-[#d4af37]'
                    }`}
                  />
                </div>

                {/* Party RIF */}
                <div>
                  <label className="block text-gray-400 mb-1 font-medium">
                    3. ¿RIF o Cédula del Tercero?
                    {!prop.partyRif && <span className="text-red-400 ml-1 font-bold">*Falta</span>}
                  </label>
                  <input
                    type="text"
                    value={prop.partyRif}
                    onChange={(e) => updateProposalField(propIndex, 'partyRif', e.target.value.toUpperCase())}
                    placeholder="Ej. J-31089234-5 o V-12345678-9"
                    className={`w-full bg-[#0e0e16] border rounded-lg px-2.5 py-1.5 text-white font-mono-numbers focus:outline-none ${
                      !prop.partyRif ? 'border-amber-500/70 bg-amber-950/20' : 'border-[#38364e] focus:border-[#d4af37]'
                    }`}
                  />
                </div>

                {/* Invoice Number */}
                <div>
                  <label className="block text-gray-400 mb-1 font-medium">
                    4. ¿N° de Factura / Control?
                    {!prop.invoiceNumber && <span className="text-red-400 ml-1 font-bold">*Falta</span>}
                  </label>
                  <input
                    type="text"
                    value={prop.invoiceNumber}
                    onChange={(e) => updateProposalField(propIndex, 'invoiceNumber', e.target.value)}
                    placeholder="Ej. 0001024 o FAC-123"
                    className={`w-full bg-[#0e0e16] border rounded-lg px-2.5 py-1.5 text-white font-mono-numbers focus:outline-none ${
                      !prop.invoiceNumber ? 'border-amber-500/70 bg-amber-950/20' : 'border-[#38364e] focus:border-[#d4af37]'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* PROPOSED NEW ACCOUNT BANNER (Chart of Accounts Integration) */}
            {prop.proposedNewAccount && (
              <div className="bg-gradient-to-r from-[#1c182b] to-[#141321] border-2 border-purple-500/60 rounded-xl p-4 space-y-2.5 shadow-xl animate-fade-in">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-purple-500/20 pb-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-purple-300 uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    Sugerencia Contable: Nueva Subcuenta Recomendada
                  </div>
                  <span className="text-[10px] bg-purple-950 text-purple-200 border border-purple-500/40 px-2.5 py-0.5 rounded-full font-semibold">
                    No existe en el catálogo actual
                  </span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed">
                  Esta operación describe un concepto especializado que no encaja en las cuentas predeterminadas. En lugar de forzarlo en una cuenta inadecuada, el sistema propone crear una subcuenta a la medida:
                </p>

                <div className="bg-[#0f0e17] border border-purple-900/40 rounded-xl p-3 text-xs space-y-2 font-mono">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-gray-400 font-sans">Subcuenta propuesta:</span>
                    <span className="text-[#f7de8a] font-bold text-sm">
                      {prop.proposedNewAccount.code} — {prop.proposedNewAccount.name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-gray-400 font-sans">Clasificación:</span>
                    <span className="text-purple-300">
                      Tipo: <strong>{prop.proposedNewAccount.type}</strong> | Padre: <strong>{prop.proposedNewAccount.parentCode || 'Raíz'}</strong>
                    </span>
                  </div>
                  {prop.proposedNewAccount.reason && (
                    <div className="text-[11px] text-gray-300 font-sans italic pt-2 border-t border-purple-900/30">
                      💡 Razón técnica: "{prop.proposedNewAccount.reason}"
                    </div>
                  )}
                </div>

                <label className="flex items-center gap-2.5 pt-1 text-xs cursor-pointer select-none bg-[#161424] p-2.5 rounded-xl border border-purple-700/30 hover:border-purple-500/50 transition-colors">
                  <input
                    type="checkbox"
                    checked={prop.createAccountChecked !== false}
                    onChange={(e) => updateProposalField(propIndex, 'createAccountChecked', e.target.checked)}
                    className="w-4 h-4 rounded text-purple-500 focus:ring-purple-400 bg-[#0e0e16] border-[#38364e] cursor-pointer"
                  />
                  <span className="text-gray-200 font-medium">
                    Crear automáticamente e incorporar esta subcuenta en el <strong className="text-purple-300">Plan de Cuentas</strong> de {activeCompany.name} al guardar este asiento
                  </span>
                </label>
              </div>
            )}

            {/* RULE 5: RESUMEN CLARO PRE-GUARDADO (FECHA, TERCERO, RIF, TIPO, BASE, ALÍCUOTA, IVA, TOTAL, MONEDA) */}
            <div className="bg-[#161522] border border-[#2e2d42] rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-[#29283c] pb-2">
                <div className="text-xs font-bold text-gray-200 uppercase tracking-wider flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#d4af37]" />
                  Resumen Oficial Pre-Guardado (9 Campos Requeridos)
                </div>
                <span className="text-[11px] font-mono text-gray-400">
                  Tasa BCV: Bs. {(prop.bcvRateUsed || bcvRate).toFixed(2)}/USD
                </span>
              </div>

              {/* Fila 1 de Resumen: Tercero, RIF, Fecha, Tipo, Moneda */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="bg-[#100f18] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">1. Fecha:</span>
                  <span className="font-semibold text-white truncate block">{prop.date}</span>
                </div>
                <div className="bg-[#100f18] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">2. Tercero:</span>
                  <span className="font-semibold text-white truncate block" title={prop.partyName || 'Pendiente'}>
                    {prop.partyName || <span className="text-amber-400 italic">Por definir</span>}
                  </span>
                </div>
                <div className="bg-[#100f18] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">3. RIF Tercero:</span>
                  <span className="font-mono text-white font-semibold block">
                    {prop.partyRif || <span className="text-amber-400 italic">Por definir</span>}
                  </span>
                </div>
                <div className="bg-[#100f18] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">4. Tipo Operación:</span>
                  <span className="font-bold text-[#d4af37] block">{prop.transactionType}</span>
                </div>
                <div className="bg-[#100f18] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">5. Moneda:</span>
                  <span className="font-semibold text-emerald-400 block">
                    {prop.currencyOrigin} {prop.amountUSD > 0 ? `($${prop.amountUSD.toLocaleString('en-US', { minimumFractionDigits: 2 })})` : ''}
                  </span>
                </div>
              </div>

              {/* Fila 2 de Resumen: Base, Alícuota, IVA, Exento, Total */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="bg-[#12111c] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">6. Base Imponible:</span>
                  <span className="font-mono-numbers text-white font-semibold text-sm">
                    Bs. {(prop.baseAmountVES || 0).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-[#12111c] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">7. Alícuota IVA:</span>
                  <span className="font-semibold text-white text-sm">
                    {prop.taxRate === 0 ? '0% Exento' : `${prop.taxRate}%`}
                  </span>
                </div>
                <div className="bg-[#12111c] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">8. IVA Causado / Crédito:</span>
                  <span className="font-mono-numbers text-amber-300 font-semibold text-sm">
                    Bs. {(prop.vatAmountVES || 0).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-[#12111c] p-2.5 rounded-lg border border-[#272638]">
                  <span className="text-gray-400 block text-[11px]">Monto Exento:</span>
                  <span className="font-mono-numbers text-gray-300 font-semibold text-sm">
                    Bs. {(prop.exemptAmountVES || 0).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-[#12111c] p-2.5 rounded-lg border border-[#d4af37]/40 bg-gradient-to-br from-[#1a1824] to-[#14131d]">
                  <span className="text-amber-300 font-medium block text-[11px]">9. Total Operación:</span>
                  <span className="font-mono-numbers text-[#f7e39a] font-bold text-sm">
                    Bs. {prop.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Nota explicativa de la contadora */}
              <div className="text-xs text-gray-400 italic bg-[#100f18] p-2.5 rounded-lg border-l-2 border-[#d4af37]">
                "{prop.explanation}"
              </div>
            </div>

            {/* Proposed Journal Table (Debe y Haber) */}
            <div className="border border-[#2d2c3e] rounded-xl overflow-hidden shadow-inner">
              <div className="bg-[#1c1a27] px-4 py-2 text-xs font-semibold text-gray-300 border-b border-[#2d2c3e] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#d4af37]" />
                  Asiento Contable Cuadrado (Libro Diario)
                </span>
                <span
                  className={`text-[11px] font-mono-numbers px-2 py-0.5 rounded font-bold ${
                    isBalanced ? 'bg-emerald-950 text-emerald-300' : 'bg-red-950 text-red-300'
                  }`}
                >
                  {isBalanced ? 'Asiento Cuadrado' : 'Asiento Descuadrado'}
                </span>
              </div>

              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#15141f] text-gray-400 border-b border-[#252435]">
                    <th className="py-2.5 px-3 text-left">Código</th>
                    <th className="py-2.5 px-3 text-left">Cuenta Contable</th>
                    <th className="py-2.5 px-3 text-right">Debe (Bs.)</th>
                    <th className="py-2.5 px-3 text-right">Haber (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222131]">
                  {prop.suggestedEntries?.map((entry: any, index: number) => (
                    <tr key={index} className="hover:bg-[#1a1926] transition-colors">
                      <td className="py-2.5 px-3 font-mono-numbers text-gray-400">
                        {entry.accountCode || '-'}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-white">
                        <div>{entry.accountName}</div>
                        {entry.concept && (
                          <div className="text-[10px] text-gray-400 italic">{entry.concept}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers font-semibold text-emerald-300">
                        {entry.debit > 0
                          ? `Bs. ${Number(entry.debit).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers font-semibold text-amber-300">
                        {entry.credit > 0
                          ? `Bs. ${Number(entry.credit).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#181724] font-semibold text-xs border-t border-[#343248]">
                    <td colSpan={2} className="py-2.5 px-3 text-right text-gray-300">
                      TOTALES:
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers text-emerald-300">
                      Bs. {totalDebit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers text-amber-300">
                      Bs. {totalCredit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Optional Inventory CPP Sync for COMPRA / VENTA */}
            {onSaveInventoryItem && (prop.transactionType === 'COMPRA' || prop.transactionType === 'VENTA') && (
              <div className="bg-[#111722] border border-emerald-600/40 rounded-xl p-3.5 space-y-2.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(prop.invSyncChecked)}
                    onChange={(e) => updateProposalField(propIndex, 'invSyncChecked', e.target.checked)}
                    className="rounded border-[#3b3855] text-emerald-500"
                  />
                  <Package className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="font-bold text-emerald-300">
                    {prop.transactionType === 'COMPRA'
                      ? 'Cargar mercancía comprada al Inventario y recalcular CPP'
                      : 'Descontar stock de Inventario y generar asiento de Costo de Venta (CPP)'}
                  </span>
                </label>

                {prop.invSyncChecked && (() => {
                  const qty = Number(prop.invQty) || 1;
                  const baseCost =
                    (Number(prop.baseAmountVES) || 0) + (Number(prop.exemptAmountVES) || 0) ||
                    +(Number(prop.amountVES || 0) / 1.16).toFixed(2);
                  const unitCost = qty > 0 ? baseCost / qty : 0;
                  const existing = companyInventory.find((i) => i.id === prop.invItemId);
                  const cppPreview =
                    prop.transactionType === 'COMPRA' && prop.invTargetMode === 'existing' && existing
                      ? computeWeightedAverageCost(
                          existing.currentStock,
                          existing.weightedAverageCostVES,
                          qty,
                          unitCost
                        )
                      : null;

                  return (
                    <div className="space-y-2 pt-1">
                      {prop.transactionType === 'COMPRA' && (
                        <div className="flex gap-2">
                          {companyInventory.length > 0 && (
                            <button
                              type="button"
                              onClick={() => updateProposalField(propIndex, 'invTargetMode', 'existing')}
                              className={`flex-1 py-1 rounded text-[11px] font-bold ${
                                prop.invTargetMode === 'existing'
                                  ? 'bg-[#d4af37] text-black'
                                  : 'bg-[#1d2030] text-gray-300'
                              }`}
                            >
                              Producto Existente
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => updateProposalField(propIndex, 'invTargetMode', 'new')}
                            className={`flex-1 py-1 rounded text-[11px] font-bold ${
                              prop.invTargetMode === 'new'
                                ? 'bg-[#d4af37] text-black'
                                : 'bg-[#1d2030] text-gray-300'
                            }`}
                          >
                            + Crear Producto Nuevo
                          </button>
                        </div>
                      )}

                      {(prop.invTargetMode === 'existing' || prop.transactionType === 'VENTA') &&
                      companyInventory.length > 0 ? (
                        <select
                          value={prop.invItemId || ''}
                          onChange={(e) => updateProposalField(propIndex, 'invItemId', e.target.value)}
                          className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1.5 text-white text-xs"
                        >
                          {companyInventory.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.sku} • {it.name} (Stock: {it.currentStock} {it.unit} • CPP: Bs.{' '}
                              {it.weightedAverageCostVES.toFixed(2)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={prop.invNewSku || ''}
                            onChange={(e) =>
                              updateProposalField(propIndex, 'invNewSku', e.target.value.toUpperCase())
                            }
                            placeholder="SKU"
                            className="bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-amber-200 font-mono-numbers"
                          />
                          <input
                            type="text"
                            value={prop.invNewName || ''}
                            onChange={(e) => updateProposalField(propIndex, 'invNewName', e.target.value)}
                            placeholder="Nombre del producto"
                            className="col-span-2 bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2 items-center">
                        <div>
                          <label className="text-[10px] text-gray-400 block">Cantidad:</label>
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={prop.invQty ?? 1}
                            onChange={(e) =>
                              updateProposalField(propIndex, 'invQty', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2 py-1 text-white font-mono-numbers"
                          />
                        </div>
                        <div className="bg-[#0c1118] p-2 rounded border border-emerald-800/40 text-[10px]">
                          {prop.transactionType === 'COMPRA' ? (
                            <>
                              <span className="text-gray-400 block">Nuevo Stock / CPP:</span>
                              <strong className="text-emerald-300 font-mono-numbers">
                                {cppPreview ? cppPreview.newStock : qty} u @ Bs.{' '}
                                {(cppPreview ? cppPreview.newCppVES : unitCost).toLocaleString('es-VE', {
                                  minimumFractionDigits: 2,
                                })}
                              </strong>
                            </>
                          ) : (
                            <>
                              <span className="text-gray-400 block">Costo de Venta (CPP):</span>
                              <strong className="text-amber-300 font-mono-numbers">
                                Bs.{' '}
                                {((existing?.weightedAverageCostVES || 0) * qty).toLocaleString('es-VE', {
                                  minimumFractionDigits: 2,
                                })}
                              </strong>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Individual Action Buttons (Rule 3) */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#252538]">
              <div className="text-xs text-gray-400">
                {proposals.length > 1
                  ? `Operación ${propIndex + 1} de ${proposals.length} • Confirmación independiente`
                  : 'Revise los datos antes de formalizar en libros.'}
              </div>

              <div className="flex flex-col sm:flex-row items-end sm:items-center gap-3">
                {!canSave && (
                  <div className="text-[11px] text-amber-400 font-medium flex items-center gap-1.5 text-right">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {prop.amountVES <= 0
                        ? 'Indique el monto de la operación arriba.'
                        : !prop.partyName?.trim()
                        ? 'Complete el nombre del cliente/proveedor.'
                        : !prop.partyRif?.trim()
                        ? 'Complete el número de RIF del tercero.'
                        : prop.isUnusuallyHigh && !prop.outlierConfirmed
                        ? 'Confirme la casilla de monto desproporcionado.'
                        : 'Verifique que el asiento esté cuadrado.'}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDiscardProposal(propIndex)}
                    className="px-4 py-2 rounded-xl bg-[#1e1d2b] hover:bg-[#28273a] text-gray-300 text-xs font-medium transition-colors cursor-pointer"
                  >
                    Descartar esta Operación
                  </button>
                  <button
                    type="button"
                    disabled={!canSave}
                    onClick={() => handleSaveIndividualProposal(propIndex)}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30 flex items-center gap-2 cursor-pointer transition-all"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {proposals.length > 1
                        ? `Guardar Operación ${propIndex + 1}`
                        : 'Confirmar y Guardar Asiento'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}

      {/* RULE 6: RECENT ENTRIES LIST WITH EASY EDIT AND DELETE CAPABILITY */}
      <div className="bg-[#12121a] border border-[#2b2a3d] rounded-2xl p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252436] pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#d4af37]" />
              Asientos Contables Registrados (Historial de Operaciones)
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Todos los asientos registrados pueden editarse o eliminarse fácilmente si detecta algún error de digitación o monto.
            </p>
          </div>

          {onNavigateToModule && (
            <button
              onClick={() => onNavigateToModule('diario_mayor')}
              className="px-3 py-1.5 rounded-lg bg-[#1e1c2b] hover:bg-[#28253a] text-amber-300 hover:text-white border border-[#3d3855] text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <span>Ver Libro Diario Completo</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {companyEntries.length === 0 ? (
          <div className="p-8 text-center text-gray-500 text-sm">
            No hay asientos registrados aún para {activeCompany.name}. Utilice el cuadro superior para registrar transacciones en lenguaje natural.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#181724] text-gray-400 border-b border-[#272638]">
                  <th className="py-2.5 px-3 text-left">Fecha</th>
                  <th className="py-2.5 px-3 text-center">N°</th>
                  <th className="py-2.5 px-3 text-left">Descripción / Concepto</th>
                  <th className="py-2.5 px-3 text-left">Documento / Ref</th>
                  <th className="py-2.5 px-3 text-right">Monto VES</th>
                  <th className="py-2.5 px-3 text-right">Equiv. USD</th>
                  <th className="py-2.5 px-3 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1d2c]">
                {companyEntries.slice(-10).reverse().map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#181724] transition-colors">
                    <td className="py-2.5 px-3 font-mono-numbers text-gray-300">{entry.date}</td>
                    <td className="py-2.5 px-3 text-center font-mono-numbers text-amber-400 font-bold">
                      #{entry.entryNumber}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-white max-w-xs truncate" title={entry.description}>
                      {entry.description}
                    </td>
                    <td className="py-2.5 px-3 text-gray-400 font-mono-numbers truncate max-w-[120px]">
                      {entry.referenceDoc || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers font-semibold text-emerald-300">
                      Bs. {entry.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-numbers text-gray-400">
                      ${(entry.amountUSD || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(entry)}
                          className="p-1.5 rounded-lg bg-[#211f2e] hover:bg-amber-600/30 text-amber-300 hover:text-white transition-colors"
                          title="Editar asiento contable"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {onDeleteEntry && (
                          <button
                            type="button"
                            onClick={() => setEntryToDelete(entry)}
                            className="p-1.5 rounded-lg bg-[#211f2e] hover:bg-red-600/30 text-red-400 hover:text-white transition-colors"
                            title="Eliminar asiento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* RULE 6: MODAL PARA EDITAR ASIENTO */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#14131d] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#29273c] pb-3">
              <div className="flex items-center gap-2">
                <Edit2 className="w-5 h-5 text-[#d4af37]" />
                <h3 className="font-bold text-base text-white">
                  Editar Asiento #{editingEntry.entryNumber}
                </h3>
              </div>
              <button
                onClick={() => setEditingEntry(null)}
                className="text-gray-400 hover:text-white p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-gray-400 mb-1">Fecha:</label>
                <input
                  type="date"
                  value={editingEntry.date}
                  onChange={(e) => setEditingEntry({ ...editingEntry, date: e.target.value })}
                  className="w-full bg-[#0c0c12] border border-[#36354d] rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-gray-400 mb-1">Descripción / Concepto:</label>
                <input
                  type="text"
                  value={editingEntry.description}
                  onChange={(e) => setEditingEntry({ ...editingEntry, description: e.target.value })}
                  className="w-full bg-[#0c0c12] border border-[#36354d] rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Documento de Respaldo:</label>
                <input
                  type="text"
                  value={editingEntry.referenceDoc}
                  onChange={(e) => setEditingEntry({ ...editingEntry, referenceDoc: e.target.value })}
                  className="w-full bg-[#0c0c12] border border-[#36354d] rounded-lg px-2.5 py-1.5 text-white"
                />
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Monto en Bolívares (VES):</label>
                <input
                  type="number"
                  value={editingEntry.amountVES}
                  onChange={(e) => setEditingEntry({ ...editingEntry, amountVES: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-[#0c0c12] border border-[#36354d] rounded-lg px-2.5 py-1.5 text-white font-mono-numbers"
                />
              </div>
              <div>
                <label className="block text-gray-400 mb-1">Equivalente USD:</label>
                <input
                  type="number"
                  value={editingEntry.amountUSD}
                  onChange={(e) => setEditingEntry({ ...editingEntry, amountUSD: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-[#0c0c12] border border-[#36354d] rounded-lg px-2.5 py-1.5 text-white font-mono-numbers"
                />
              </div>
            </div>

            {/* Editable Lines */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-300">
                Líneas del Asiento (Debe y Haber):
              </label>
              <div className="border border-[#2f2e42] rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-[#1a1926] text-gray-400 border-b border-[#2f2e42]">
                      <th className="py-2 px-3 text-left">Código y Cuenta</th>
                      <th className="py-2 px-3 text-right w-32">Debe (Bs.)</th>
                      <th className="py-2 px-3 text-right w-32">Haber (Bs.)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232233]">
                    {editingEntry.lines.map((line, lIdx) => (
                      <tr key={line.id || lIdx}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={line.accountName}
                            onChange={(e) => {
                              const updatedLines = [...editingEntry.lines];
                              updatedLines[lIdx].accountName = e.target.value;
                              setEditingEntry({ ...editingEntry, lines: updatedLines });
                            }}
                            className="w-full bg-[#0c0c12] border border-[#333246] rounded px-2 py-1 text-white text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={line.debit || 0}
                            onChange={(e) => {
                              const updatedLines = [...editingEntry.lines];
                              updatedLines[lIdx].debit = parseFloat(e.target.value) || 0;
                              setEditingEntry({ ...editingEntry, lines: updatedLines });
                            }}
                            className="w-full bg-[#0c0c12] border border-[#333246] rounded px-2 py-1 text-right text-emerald-300 font-mono-numbers text-xs"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={line.credit || 0}
                            onChange={(e) => {
                              const updatedLines = [...editingEntry.lines];
                              updatedLines[lIdx].credit = parseFloat(e.target.value) || 0;
                              setEditingEntry({ ...editingEntry, lines: updatedLines });
                            }}
                            className="w-full bg-[#0c0c12] border border-[#333246] rounded px-2 py-1 text-right text-amber-300 font-mono-numbers text-xs"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    {(() => {
                      const dSum = editingEntry.lines.reduce((acc, l) => acc + (Number(l.debit) || 0), 0);
                      const cSum = editingEntry.lines.reduce((acc, l) => acc + (Number(l.credit) || 0), 0);
                      const isSquare = Math.abs(dSum - cSum) < 0.05;
                      return (
                        <tr className="bg-[#181724] font-semibold border-t border-[#343248]">
                          <td className="py-2 px-3 text-right text-gray-300">
                            TOTALES ({isSquare ? 'Cuadrado' : 'Descuadrado'}):
                          </td>
                          <td className="py-2 px-3 text-right font-mono-numbers text-emerald-300">
                            Bs. {dSum.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-numbers text-amber-300">
                            Bs. {cSum.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })()}
                  </tfoot>
                </table>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#29273c]">
              <button
                type="button"
                onClick={() => setEditingEntry(null)}
                className="px-4 py-2 rounded-xl bg-[#201f2e] text-gray-300 text-xs hover:bg-[#2c2b3e]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveEditedEntry}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold text-xs hover:brightness-110 flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Guardar Cambios</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RULE 6: CONFIRMACION DE ELIMINACION */}
      {entryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#161420] border border-red-500/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="font-bold text-base text-white">¿Eliminar Asiento #{entryToDelete.entryNumber}?</h3>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              ¿Está seguro de eliminar el asiento "{entryToDelete.description}" por{' '}
              <strong className="text-white">
                Bs. {entryToDelete.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
              ? Esta acción recalculará los saldos de las cuentas contables.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEntryToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#222030] text-gray-300 text-xs hover:bg-[#2d2a40]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirmed}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs shadow-lg shadow-red-600/30 flex items-center gap-1.5"
              >
                <Trash2 className="w-4 h-4" />
                <span>Sí, Eliminar Asiento</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
