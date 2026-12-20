/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Calculator,
  FileCheck2,
  Sliders,
  Plus,
  Trash2,
  Printer,
  Download,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  Search,
  Landmark,
  Users,
  FileCode2,
  Receipt,
  X,
  Info,
  ArrowRight,
  FileSpreadsheet,
} from 'lucide-react';
import {
  Company,
  FiscalInvoice,
  IslrRetentionRecord,
  IslrSubjectType,
} from '../types/accounting';
import {
  DECRETO_1808_CONCEPTS,
  DEFAULT_UT_VALUE_VES,
  ISLR_SUBJECT_TYPE_LABELS,
  buildAnnualBeneficiarySummary,
  buildSeniatIslrXml,
  calculateIslrRetention,
  calculatePnrExemptThresholdVES,
  formatIslrVoucherNumber,
  getCompanyUtValue,
  round2,
} from '../utils/islrDecreto1808';
import { BrandLogo } from './BrandLogo';
import { StorageService } from '../services/storageService';
import { BcvRateService } from '../services/BcvRateService';
import { IslrRetentionVoucherModal } from './IslrRetentionVoucherModal';
import { formatMoneyUSD, formatMoneyVES } from './ReceiptLetterhead';

interface Props {
  activeCompany: Company;
  retentions: IslrRetentionRecord[];
  invoices: FiscalInvoice[];
  bcvRate: number;
  onSaveRetention: (record: IslrRetentionRecord, nextCorrelativeSeq?: number) => Promise<void> | void;
  onDeleteRetention: (id: string) => Promise<void> | void;
  onMarkRemitted: (
    ids: string[],
    remittedDate: string,
    remittanceReference: string,
    postBankEntry: boolean,
    bankAccountCode: string,
    bankAccountName: string
  ) => Promise<void> | void;
  onGenerateJournalEntry: (
    record: IslrRetentionRecord,
    mode: 'cxp' | 'gasto_banco',
    bankAccountCode: string,
    bankAccountName: string
  ) => Promise<void> | void;
  onOpenCompanyFiscalParams: () => void;
  onUpdateCompany: (company: Company) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

const formatBs = (val: number): string =>
  `Bs. ${(val || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const IslrRetentionsModule: React.FC<Props> = ({
  activeCompany,
  retentions,
  invoices,
  bcvRate,
  onSaveRetention,
  onDeleteRetention,
  onMarkRemitted,
  onGenerateJournalEntry,
  onOpenCompanyFiscalParams,
  onUpdateCompany,
  onToast,
}) => {
  const utValueVES = getCompanyUtValue(activeCompany);
  const exemptThresholdVES = calculatePnrExemptThresholdVES(utValueVES);

  // Bank accounts for company
  const bankAccounts = useMemo(() => {
    const accounts = StorageService.getChartOfAccounts(
      activeCompany.id,
      activeCompany.businessType
    ).filter((a) => a.code.startsWith('1.1.01.') && a.level >= 4 && a.isActive !== false);
    if (accounts.length > 0) return accounts;
    return [
      {
        code: '1.1.01.03',
        name: 'Banco Banesco Cuenta Corriente',
        type: 'ACTIVO' as const,
        subType: 'Bancos',
        level: 4,
      },
    ];
  }, [activeCompany.id, activeCompany.businessType]);

  // Quick U.T. editor modal state
  const [showQuickUtEditor, setShowQuickUtEditor] = useState(false);
  const [draftUt, setDraftUt] = useState<string>(String(utValueVES));

  // Form states for Calculator & Issuer
  const todayStr = new Date().toISOString().split('T')[0];
  const [issueDate, setIssueDate] = useState<string>(todayStr);
  const [fiscalPeriod, setFiscalPeriod] = useState<string>(
    activeCompany.fiscalPeriod || todayStr.slice(0, 7)
  );
  const [subjectType, setSubjectType] = useState<IslrSubjectType>('PJD');
  const [conceptId, setConceptId] = useState<string>(DECRETO_1808_CONCEPTS[0].id);
  const [beneficiaryName, setBeneficiaryName] = useState<string>('');
  const [beneficiaryRif, setBeneficiaryRif] = useState<string>('');
  const [beneficiaryAddress, setBeneficiaryAddress] = useState<string>('');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [invoiceNumber, setInvoiceNumber] = useState<string>('');
  const [invoiceControlNumber, setInvoiceControlNumber] = useState<string>('');
  const [invoiceDate, setInvoiceDate] = useState<string>(todayStr);

  const [enteredAmountStr, setEnteredAmountStr] = useState<string>('');
  const [includesVat, setIncludesVat] = useState<boolean>(true);
  const [vatRateApplied, setVatRateApplied] = useState<number>(
    activeCompany.fiscalParams?.vatGeneral || 16
  );
  const [exemptAmountStr, setExemptAmountStr] = useState<string>('0');
  const [useCustomRate, setUseCustomRate] = useState<boolean>(false);
  const [customRateStr, setCustomRateStr] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const [autoPostJournal, setAutoPostJournal] = useState<boolean>(true);
  const [journalMode, setJournalMode] = useState<'cxp' | 'gasto_banco'>('cxp');
  const [selectedBankCode, setSelectedBankCode] = useState<string>(
    bankAccounts.find((b) => b.code === '1.1.01.03')?.code || bankAccounts[0]?.code || '1.1.01.03'
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // List & Tabs state
  const [activeTab, setActiveTab] = useState<'comprobantes' | 'relacion_anual'>('comprobantes');
  const [filterPeriod, setFilterPeriod] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'pendiente_enterar' | 'enterada'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedIdsForRemit, setSelectedIdsForRemit] = useState<string[]>([]);

  // Modals
  const [voucherModalRecord, setVoucherModalRecord] = useState<IslrRetentionRecord | null>(null);
  const [showRemitModal, setShowRemitModal] = useState<boolean>(false);
  const [remitDate, setRemitDate] = useState<string>(todayStr);
  const [remitReference, setRemitReference] = useState<string>('');
  const [remitPostEntry, setRemitPostEntry] = useState<boolean>(true);
  const [remitBankCode, setRemitBankCode] = useState<string>(
    bankAccounts.find((b) => b.code === '1.1.01.03')?.code || bankAccounts[0]?.code || '1.1.01.03'
  );
  const [showAnnualPrintModal, setShowAnnualPrintModal] = useState<boolean>(false);

  // Annual summary year
  const availableYears = useMemo(() => {
    const set = new Set<string>([todayStr.slice(0, 4), (activeCompany.fiscalPeriod || todayStr).slice(0, 4)]);
    retentions.forEach((r) => {
      const y = (r.issueDate || r.fiscalPeriod || '').slice(0, 4);
      if (y.length === 4) set.add(y);
    });
    return Array.from(set).sort().reverse();
  }, [retentions, activeCompany.fiscalPeriod, todayStr]);
  const [selectedYear, setSelectedYear] = useState<string>(
    (activeCompany.fiscalPeriod || todayStr).slice(0, 4)
  );

  // Available periods
  const availablePeriods = useMemo(() => {
    const set = new Set<string>();
    if (activeCompany.fiscalPeriod) set.add(activeCompany.fiscalPeriod);
    retentions.forEach((r) => {
      if (r.fiscalPeriod) set.add(r.fiscalPeriod);
    });
    return Array.from(set).sort().reverse();
  }, [retentions, activeCompany.fiscalPeriod]);

  // Purchase invoices available for quick-fill
  const purchaseInvoices = useMemo(() => {
    return invoices
      .filter((i) => i.companyId === activeCompany.id && i.book === 'COMPRAS')
      .sort((a, b) => (b.operationDate || '').localeCompare(a.operationDate || ''));
  }, [invoices, activeCompany.id]);

  // Live Decreto 1.808 Calculation
  const calcResult = useMemo(() => {
    const entered = parseFloat(enteredAmountStr) || 0;
    const exempt = parseFloat(exemptAmountStr) || 0;
    const override =
      useCustomRate && customRateStr.trim() !== '' && !isNaN(parseFloat(customRateStr))
        ? parseFloat(customRateStr)
        : undefined;

    return calculateIslrRetention({
      enteredAmountVES: entered,
      includesVat,
      vatRateApplied,
      exemptAmountVES: exempt,
      subjectType,
      conceptId,
      utValueVES,
      customRateOverride: override,
    });
  }, [
    enteredAmountStr,
    exemptAmountStr,
    includesVat,
    vatRateApplied,
    subjectType,
    conceptId,
    utValueVES,
    useCustomRate,
    customRateStr,
  ]);

  // Historical BCV rate for selected issueDate (NO mock/invented fallback)
  const issueBcvLookup = useMemo(() => {
    const lookup = BcvRateService.getRateForDate(issueDate);
    if (lookup.hasRate && lookup.rate > 0) {
      return { rate: lookup.rate, date: lookup.date, hasRate: true };
    }
    if (bcvRate > 0 && issueDate === todayStr) {
      return { rate: bcvRate, date: todayStr, hasRate: true };
    }
    return { rate: 0, date: '', hasRate: false };
  }, [issueDate, bcvRate, todayStr]);

  // KPI Metrics
  const kpis = useMemo(() => {
    const pendingList = retentions.filter((r) => r.status === 'pendiente_enterar');
    const pendingSum = round2(pendingList.reduce((s, r) => s + (r.retainedAmountVES || 0), 0));
    const yearList = retentions.filter((r) =>
      (r.issueDate || r.fiscalPeriod || '').startsWith(selectedYear)
    );
    const yearRetainedSum = round2(yearList.reduce((s, r) => s + (r.retainedAmountVES || 0), 0));
    const uniqueBeneficiaries = new Set(
      yearList.map((r) => r.beneficiaryRif.trim().toUpperCase())
    ).size;

    return {
      pendingCount: pendingList.length,
      pendingSum,
      yearRetainedSum,
      yearCount: yearList.length,
      uniqueBeneficiaries,
    };
  }, [retentions, selectedYear]);

  // Filtered vouchers
  const filteredRetentions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return retentions.filter((r) => {
      if (filterPeriod !== 'ALL' && r.fiscalPeriod !== filterPeriod) return false;
      if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
      if (q) {
        const hay = `${r.voucherNumber} ${r.beneficiaryName} ${r.beneficiaryRif} ${r.invoiceNumber} ${r.conceptCode} ${r.conceptDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [retentions, filterPeriod, filterStatus, searchQuery]);

  // Annual beneficiary summary
  const annualSummary = useMemo(
    () => buildAnnualBeneficiarySummary(retentions, selectedYear),
    [retentions, selectedYear]
  );

  // Quick-fill from Purchase Invoice
  const handleSelectPurchaseInvoice = (invId: string) => {
    setSelectedInvoiceId(invId);
    if (!invId) return;
    const inv = purchaseInvoices.find((i) => i.id === invId);
    if (!inv) return;

    setBeneficiaryName(inv.partyName || '');
    setBeneficiaryRif((inv.partyRif || '').toUpperCase());
    setInvoiceNumber(inv.invoiceNumber || '');
    setInvoiceControlNumber(inv.controlNumber || '');
    setInvoiceDate(inv.operationDate || todayStr);
    if (inv.operationDate && inv.operationDate.length >= 7) {
      setFiscalPeriod(inv.operationDate.slice(0, 7));
    }

    // Infer subject type from RIF prefix
    const upperRif = (inv.partyRif || '').trim().toUpperCase();
    if (upperRif.startsWith('V-') || upperRif.startsWith('E-')) {
      setSubjectType('PNR');
    } else if (upperRif.startsWith('J-') || upperRif.startsWith('G-')) {
      setSubjectType('PJD');
    }

    // VAT detection
    let detectedVatRate = activeCompany.fiscalParams?.vatGeneral || 16;
    if ((inv.vatReduced || 0) > 0 && (inv.vatGeneral || 0) === 0) detectedVatRate = 8;
    else if ((inv.vatAdditional || 0) > 0 && (inv.vatGeneral || 0) === 0) detectedVatRate = 31;
    else if (
      (inv.vatGeneral || 0) === 0 &&
      (inv.vatReduced || 0) === 0 &&
      (inv.vatAdditional || 0) === 0
    ) {
      detectedVatRate = 0;
    }

    setIncludesVat(true);
    setVatRateApplied(detectedVatRate);
    setEnteredAmountStr(String(round2(inv.totalWithVat || 0)));
    setExemptAmountStr(String(round2(inv.exemptAmount || 0)));
    onToast?.(`Datos cargados desde factura de compra ${inv.invoiceNumber}.`);
  };

  // Next voucher number preview
  const nextVoucherPreview = useMemo(() => {
    const info = StorageService.getNextIslrVoucherNumber(activeCompany, issueDate);
    return info;
  }, [activeCompany, issueDate, retentions.length]);

  const handleSaveUtInline = async () => {
    const parsed = parseFloat(draftUt);
    if (isNaN(parsed) || parsed <= 0) {
      onToast?.('Ingrese un valor de Unidad Tributaria mayor a Bs. 0,00.');
      return;
    }
    const updatedCompany: Company = {
      ...activeCompany,
      fiscalParams: {
        ...activeCompany.fiscalParams,
        utValueVES: round2(parsed),
      },
    };
    await onUpdateCompany(updatedCompany);
    setShowQuickUtEditor(false);
    onToast?.(`Unidad Tributaria actualizada a Bs. ${formatMoneyVES(parsed)} para ${activeCompany.name}.`);
  };

  const handleCreateRetention = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = beneficiaryName.trim();
    const cleanRif = beneficiaryRif.trim().toUpperCase();
    const cleanInvoiceNum = invoiceNumber.trim();
    const amountVal = parseFloat(enteredAmountStr) || 0;

    if (!cleanName || cleanRif.length < 5) {
      setFormError('Indique el Nombre / Razón Social y RIF o Cédula válido del beneficiario.');
      return;
    }
    if (!cleanInvoiceNum) {
      setFormError('Indique el N° de Factura o Documento sujeto a retención.');
      return;
    }
    if (amountVal <= 0) {
      setFormError('El monto de la operación debe ser mayor a Bs. 0,00.');
      return;
    }

    setIsSubmitting(true);
    try {
      const voucherInfo = StorageService.getNextIslrVoucherNumber(activeCompany, issueDate);
      const selectedConcept = calcResult.concept;

      const newRecord: IslrRetentionRecord = {
        id: `islr-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
        companyId: activeCompany.id,
        voucherNumber: voucherInfo.voucherNumber,
        issueDate,
        fiscalPeriod,
        subjectType,
        beneficiaryName: cleanName,
        beneficiaryRif: cleanRif,
        beneficiaryAddress: beneficiaryAddress.trim() || undefined,
        conceptId: selectedConcept.id,
        conceptCode: calcResult.conceptCode,
        conceptDescription: selectedConcept.name,
        invoiceId: selectedInvoiceId || undefined,
        invoiceNumber: cleanInvoiceNum,
        invoiceControlNumber: invoiceControlNumber.trim() || '00-000000',
        invoiceDate: invoiceDate || issueDate,
        enteredAmountVES: calcResult.enteredAmountVES,
        includesVat: calcResult.includesVat,
        vatRateApplied: calcResult.vatRateApplied,
        exemptAmountVES: calcResult.exemptAmountVES,
        vatSeparatedVES: calcResult.vatSeparatedVES,
        totalDocumentVES: calcResult.totalDocumentVES,
        taxableBaseVES: calcResult.taxableBaseVES,
        effectiveTaxableRatio: calcResult.effectiveTaxableRatio,
        retentionRate: calcResult.retentionRate,
        utValueVES: calcResult.utValueVES,
        sustraendoVES: calcResult.sustraendoVES,
        exemptThresholdVES: calcResult.exemptThresholdVES,
        isBelowExemptThreshold: calcResult.isBelowExemptThreshold,
        grossRetentionVES: calcResult.grossRetentionVES,
        retainedAmountVES: calcResult.retainedAmountVES,
        netPayableVES: calcResult.netPayableVES,
        bcvRate: issueBcvLookup.hasRate ? issueBcvLookup.rate : undefined,
        bcvRateDate: issueBcvLookup.hasRate ? issueBcvLookup.date : undefined,
        status: calcResult.retainedAmountVES > 0 ? 'pendiente_enterar' : 'enterada',
        notes: notes.trim() || undefined,
        isSampleData: false,
        createdAt: new Date().toISOString(),
      };

      await onSaveRetention(newRecord, voucherInfo.nextSeq);

      if (autoPostJournal && newRecord.retainedAmountVES > 0) {
        const bankAcc = bankAccounts.find((b) => b.code === selectedBankCode) || bankAccounts[0];
        await onGenerateJournalEntry(
          newRecord,
          journalMode,
          bankAcc?.code || '1.1.01.03',
          bankAcc?.name || 'Banco Banesco Cuenta Corriente'
        );
      }

      // Reset form inputs while keeping issueDate / fiscalPeriod convenient
      setBeneficiaryName('');
      setBeneficiaryRif('');
      setBeneficiaryAddress('');
      setSelectedInvoiceId('');
      setInvoiceNumber('');
      setInvoiceControlNumber('');
      setEnteredAmountStr('');
      setExemptAmountStr('0');
      setCustomRateStr('');
      setUseCustomRate(false);
      setNotes('');

      setVoucherModalRecord(newRecord);
      onToast?.(
        `Comprobante ISLR ${newRecord.voucherNumber} emitido (Retenido: ${formatBs(newRecord.retainedAmountVES)}).`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Remittance handler
  const pendingForRemit = useMemo(() => {
    const base = retentions.filter((r) => r.status === 'pendiente_enterar');
    if (selectedIdsForRemit.length > 0) {
      const selSet = new Set(selectedIdsForRemit);
      return base.filter((r) => selSet.has(r.id));
    }
    if (filterPeriod !== 'ALL') {
      return base.filter((r) => r.fiscalPeriod === filterPeriod);
    }
    return base;
  }, [retentions, selectedIdsForRemit, filterPeriod]);

  const handleConfirmRemittance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pendingForRemit.length === 0) return;
    if (!remitReference.trim()) {
      onToast?.('Indique el N° de Planilla o Referencia bancaria del enteramiento.');
      return;
    }
    const bankAcc = bankAccounts.find((b) => b.code === remitBankCode) || bankAccounts[0];
    await onMarkRemitted(
      pendingForRemit.map((r) => r.id),
      remitDate,
      remitReference.trim(),
      remitPostEntry,
      bankAcc?.code || '1.1.01.03',
      bankAcc?.name || 'Banco Banesco Cuenta Corriente'
    );
    setSelectedIdsForRemit([]);
    setRemitReference('');
    setShowRemitModal(false);
  };

  // Export SENIAT XML
  const handleDownloadXml = () => {
    try {
      const targetPeriod =
        filterPeriod !== 'ALL' ? filterPeriod : activeCompany.fiscalPeriod || todayStr.slice(0, 7);
      const periodRetentions = retentions.filter(
        (r) => r.fiscalPeriod === targetPeriod && (Number(r.retainedAmountVES) || 0) > 0
      );
      if (periodRetentions.length === 0) {
        onToast?.(`No hay retenciones de ISLR con monto > 0 en el período ${targetPeriod} para exportar.`);
        return;
      }
      const xml = buildSeniatIslrXml(activeCompany, retentions, targetPeriod);
      const blob = new Blob([xml], { type: 'application/xml;charset=ISO-8859-1' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ISLR_${(activeCompany.rif || 'RIF').replace(/[^a-zA-Z0-9]/g, '')}_${targetPeriod.replace('-', '')}.xml`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onToast?.(`Archivo XML SENIAT (${periodRetentions.length} registros) descargado.`);
    } catch (err) {
      console.error('Error generando XML SENIAT:', err);
      onToast?.('No se pudo generar el archivo XML SENIAT. Verifique el RIF y los datos del período.');
    }
  };

  // Export Annual Beneficiary Summary to Excel (.xlsx)
  const handleExportAnnualExcel = () => {
    if (annualSummary.length === 0) {
      onToast?.(`No existen retenciones registradas en el año ${selectedYear}.`);
      return;
    }
    const rows = annualSummary.map((row) => ({
      'RIF / Cédula': row.beneficiaryRif,
      'Beneficiario / Razón Social': row.beneficiaryName,
      'Tipo de Sujeto': `${row.subjectType} - ${ISLR_SUBJECT_TYPE_LABELS[row.subjectType].label}`,
      'Comprobantes Emitidos': row.vouchersCount,
      'Total Facturado (Bs.)': row.totalDocumentVES,
      'Base Imponible Acumulada (Bs.)': row.totalTaxableBaseVES,
      'Sustraendo Total (Bs.)': row.totalSustraendoVES,
      'ISLR Retenido Acumulado (Bs.)': row.totalRetainedVES,
      'Neto Pagado (Bs.)': row.totalNetPaidVES,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `ISLR_${selectedYear}`);
    XLSX.writeFile(
      wb,
      `Relacion_Anual_ISLR_${activeCompany.rif.replace(/[^a-zA-Z0-9]/g, '')}_${selectedYear}.xlsx`
    );
    onToast?.(`Relación Anual por Beneficiario ${selectedYear} exportada a Excel (.xlsx).`);
  };

  const toggleSelectVoucher = (id: string) => {
    setSelectedIdsForRemit((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const formatVoucherTitlePeriod = (period: string) =>
    period === 'ALL' ? 'Todos los períodos' : period;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner + Active U.T. Controls */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#d4af37] flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-[#d4af37]" />
                SENIAT Venezuela • Decreto N° 1.808 (ISLR)
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-[#d4af37]/15 text-[#f5de8f] border border-[#d4af37]/30">
                {activeCompany.name}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white font-serif-cpa">
              Retenciones de ISLR, Comprobantes y Enteramiento
            </h2>
            <p className="text-xs text-gray-300 max-w-2xl">
              Calcula retenciones con separación automática de IVA, sustraendo PNR (U.T. × % × 83,3334), emisión de comprobantes correlativos, acumulación por enterar y relación anual por beneficiario.
            </p>
          </div>

          {/* U.T. Config Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDraftUt(String(utValueVES));
                setShowQuickUtEditor((v) => !v);
              }}
              className="px-3 py-2 min-h-[44px] rounded-xl bg-[#1b1927] hover:bg-[#242136] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-[#d4af37]" />
              <span>U.T. Vigente: Bs. {formatMoneyVES(utValueVES)}</span>
            </button>

            <button
              type="button"
              onClick={onOpenCompanyFiscalParams}
              className="px-3 py-2 min-h-[44px] rounded-xl bg-[#1f1d2e] hover:bg-[#2a2840] border border-[#363450] text-gray-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Parámetros SENIAT</span>
            </button>
          </div>
        </div>

        {/* Inline Quick U.T. Editor */}
        {showQuickUtEditor && (
          <div className="bg-[#181726] border border-[#d4af37]/50 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div className="space-y-1 flex-1">
              <label className="text-xs font-semibold text-[#f5de8f] block">
                Actualizar Valor de la Unidad Tributaria (U.T.) para {activeCompany.name}:
              </label>
              <p className="text-[11px] text-gray-400">
                Valor por defecto: Bs. {DEFAULT_UT_VALUE_VES.toFixed(2)}. Modifica este parámetro al publicarse ajuste oficial en Gaceta Oficial.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={draftUt}
                onChange={(e) => setDraftUt(e.target.value)}
                className="w-32 bg-[#0e0e15] border border-[#3d3b59] rounded-lg px-3 py-2 text-amber-200 font-mono-numbers font-bold text-xs focus:outline-none focus:border-[#d4af37]"
              />
              <button
                type="button"
                onClick={handleSaveUtInline}
                className="px-3.5 py-2 min-h-[40px] rounded-lg bg-[#d4af37] hover:bg-[#e5c14d] text-black text-xs font-bold cursor-pointer"
              >
                Aplicar U.T.
              </button>
              <button
                type="button"
                onClick={() => setShowQuickUtEditor(false)}
                className="px-3 py-2 min-h-[40px] rounded-lg bg-[#232234] text-gray-300 text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-[#151421] border border-[#2d2b44]">
            <div className="text-[11px] text-gray-400 font-semibold uppercase tracking-wide">
              U.T. y Umbral Exento PNR
            </div>
            <div className="text-lg sm:text-xl font-black font-mono-numbers text-[#f5de8f] mt-1">
              Bs. {formatMoneyVES(utValueVES)}{' '}
              <span className="text-xs font-normal text-gray-400">/ U.T.</span>
            </div>
            <div className="text-[11px] text-gray-300 font-mono-numbers mt-1">
              Umbral (83,3334 U.T.): <strong>Bs. {formatMoneyVES(exemptThresholdVES)}</strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#151421] border border-amber-700/40">
            <div className="flex items-center justify-between text-[11px] text-amber-300 font-semibold uppercase tracking-wide">
              <span>Acumulado Por Enterar</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-600/40 font-mono-numbers text-[10px]">
                {kpis.pendingCount} comp.
              </span>
            </div>
            <div className="text-lg sm:text-xl font-black font-mono-numbers text-white mt-1">
              {formatBs(kpis.pendingSum)}
            </div>
            <div className="text-[11px] text-gray-400 font-mono-numbers mt-1">
              {bcvRate > 0 ? `Equiv. $${formatMoneyUSD(kpis.pendingSum, bcvRate)} USD` : 'Cuenta 2.1.03.05'}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#151421] border border-emerald-800/40">
            <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold uppercase tracking-wide">
              <span>Total Retenido ({selectedYear})</span>
              <span className="px-1.5 py-0.5 rounded bg-emerald-950/70 border border-emerald-700/40 font-mono-numbers text-[10px]">
                {kpis.yearCount} emitidos
              </span>
            </div>
            <div className="text-lg sm:text-xl font-black font-mono-numbers text-white mt-1">
              {formatBs(kpis.yearRetainedSum)}
            </div>
            <div className="text-[11px] text-gray-400 mt-1">
              Acumulado ejercicio fiscal {selectedYear}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#151421] border border-cyan-800/40">
            <div className="text-[11px] text-cyan-300 font-semibold uppercase tracking-wide">
              Beneficiarios Retenidos ({selectedYear})
            </div>
            <div className="text-lg sm:text-xl font-black font-mono-numbers text-white mt-1">
              {kpis.uniqueBeneficiaries}{' '}
              <span className="text-xs font-normal text-gray-400">sujetos distintos</span>
            </div>
            <div className="text-[11px] text-gray-400 mt-1">
              Próximo N°: <span className="font-mono-numbers text-[#f5de8f]">{nextVoucherPreview.voucherNumber}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Calculator & Voucher Issuer Card */}
      <form
        onSubmit={handleCreateRetention}
        className="bg-[#12121a] border border-[#27263b] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#252538] pb-3.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#d4af37]">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-base sm:text-lg font-bold text-[#f5de8f]">
                Calculadora y Emisor de Retención ISLR (Decreto 1.808)
              </h3>
              <p className="text-[11px] text-gray-400">
                Selecciona el tipo de sujeto, el concepto del Decreto 1.808 y el monto para emitir el comprobante oficial.
              </p>
            </div>
          </div>

          {/* Quick-fill from Libro de Compras */}
          <div className="w-full sm:w-auto sm:min-w-[270px]">
            <label className="text-[10px] uppercase tracking-wider text-gray-400 block mb-1">
              Cargar desde Factura de Compra (opcional):
            </label>
            <select
              value={selectedInvoiceId}
              onChange={(e) => handleSelectPurchaseInvoice(e.target.value)}
              className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-xs text-amber-200 focus:outline-none focus:border-[#d4af37]"
            >
              <option value="">-- Seleccionar factura de compra --</option>
              {purchaseInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.operationDate} | #{inv.invoiceNumber} | {inv.partyName} ({formatBs(inv.totalWithVat)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {formError && (
          <div className="bg-red-950/60 border border-red-500/60 text-red-200 text-xs rounded-xl px-3.5 py-2.5 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Form Columns (7 cols) */}
          <div className="lg:col-span-7 space-y-4 text-xs">
            {/* Subject Type Selector Pills */}
            <div className="space-y-1.5">
              <label className="text-gray-300 font-semibold block">
                1. Tipo de Sujeto Retenido (Decreto 1.808):
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(['PNR', 'PJD', 'PNNR', 'PJND'] as IslrSubjectType[]).map((st) => {
                  const info = ISLR_SUBJECT_TYPE_LABELS[st];
                  const active = subjectType === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setSubjectType(st);
                        setUseCustomRate(false);
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#d4af37]/15 border-[#d4af37] text-white shadow-md'
                          : 'bg-[#171624] border-[#2c2a40] text-gray-300 hover:border-[#d4af37]/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-[#f5de8f]">{info.label}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[#0e0e15] text-[10px] font-mono-numbers text-gray-300">
                          {info.short}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400 mt-0.5 leading-snug">
                        {info.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Concepto & Código Decreto 1.808 */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-gray-300 font-semibold block mb-1">
                  2. Concepto y Código Decreto 1.808:
                </label>
                <select
                  value={conceptId}
                  onChange={(e) => {
                    setConceptId(e.target.value);
                    setUseCustomRate(false);
                  }}
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  {DECRETO_1808_CONCEPTS.map((c) => {
                    const rule = c.rules[subjectType];
                    return (
                      <option key={c.id} value={c.id}>
                        [{rule.code}] {c.name} ({rule.ratePercent}%)
                      </option>
                    );
                  })}
                </select>
                <span className="text-[10px] text-gray-400 block mt-1">
                  {calcResult.concept.legalRef} • {calcResult.concept.rules[subjectType].notes}
                </span>
              </div>

              <div>
                <label className="text-gray-300 font-semibold block mb-1">
                  % Retención {activeCompany.fiscalParams?.allowManualOverrides ? '(Editable)' : ''}:
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    disabled={!activeCompany.fiscalParams?.allowManualOverrides}
                    value={useCustomRate ? customRateStr : calcResult.retentionRate}
                    onChange={(e) => {
                      setUseCustomRate(true);
                      setCustomRateStr(e.target.value);
                    }}
                    className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2.5 text-amber-200 font-mono-numbers font-bold focus:outline-none focus:border-[#d4af37] disabled:opacity-60"
                  />
                  {useCustomRate && (
                    <button
                      type="button"
                      onClick={() => {
                        setUseCustomRate(false);
                        setCustomRateStr('');
                      }}
                      title="Restaurar porcentaje oficial Decreto 1.808"
                      className="p-2 rounded-lg bg-[#252216] text-[#f5de8f] text-[10px] shrink-0 cursor-pointer"
                    >
                      Auto
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Beneficiary Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="text-gray-300 font-semibold block mb-1">
                  3. Beneficiario / Razón Social:
                </label>
                <input
                  type="text"
                  required
                  value={beneficiaryName}
                  onChange={(e) => setBeneficiaryName(e.target.value)}
                  placeholder="ej. Lic. Carlos Méndez o Inversiones Sur, C.A."
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-300 font-semibold block mb-1">RIF / Cédula:</label>
                <input
                  type="text"
                  required
                  value={beneficiaryRif}
                  onChange={(e) => setBeneficiaryRif(e.target.value.toUpperCase())}
                  placeholder="ej. V-14892011-3 / J-30981234-5"
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2.5 text-amber-200 font-mono-numbers uppercase focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            {/* Invoice & Dates */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-gray-300 block mb-1">N° Factura:</label>
                <input
                  type="text"
                  required
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="000145"
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">N° Control:</label>
                <input
                  type="text"
                  value={invoiceControlNumber}
                  onChange={(e) => setInvoiceControlNumber(e.target.value)}
                  placeholder="00-001234"
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">Fecha Factura:</label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-2.5 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">Fecha Comprobante:</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => {
                    setIssueDate(e.target.value);
                    if (e.target.value.length >= 7) {
                      setFiscalPeriod(e.target.value.slice(0, 7));
                    }
                  }}
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-2.5 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            {/* Amount & Automatic VAT Separation */}
            <div className="bg-[#171625] border border-[#2d2b44] rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  4. Monto de la Operación y Separación Automática de IVA
                </span>
                <div className="inline-flex rounded-lg bg-[#0d0d14] p-0.5 border border-[#33314a]">
                  <button
                    type="button"
                    onClick={() => setIncludesVat(true)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      includesVat ? 'bg-[#d4af37] text-black' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Monto Incluye IVA
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncludesVat(false)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      !includesVat ? 'bg-[#d4af37] text-black' : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Base Imponible (Sin IVA)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-gray-300 block mb-1">
                    {includesVat ? 'Total Factura c/IVA (Bs.):' : 'Base Imponible (Bs.):'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={enteredAmountStr}
                    onChange={(e) => setEnteredAmountStr(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-[#0e0e15] border border-[#3b3957] rounded-xl px-3 py-2 text-white font-mono-numbers font-bold text-sm focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Alícuota IVA de la Factura:</label>
                  <select
                    value={vatRateApplied}
                    onChange={(e) => setVatRateApplied(parseFloat(e.target.value) || 0)}
                    className="w-full bg-[#0e0e15] border border-[#3b3957] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value={activeCompany.fiscalParams?.vatGeneral || 16}>
                      General ({activeCompany.fiscalParams?.vatGeneral || 16}%)
                    </option>
                    <option value={activeCompany.fiscalParams?.vatReduced || 8}>
                      Reducida ({activeCompany.fiscalParams?.vatReduced || 8}%)
                    </option>
                    <option value={activeCompany.fiscalParams?.vatAdditional || 31}>
                      Adicional ({activeCompany.fiscalParams?.vatAdditional || 31}%)
                    </option>
                    <option value={0}>Exento / Sin IVA (0%)</option>
                  </select>
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Porción Exenta IVA (Bs.):</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={exemptAmountStr}
                    onChange={(e) => setExemptAmountStr(e.target.value)}
                    className="w-full bg-[#0e0e15] border border-[#3b3957] rounded-xl px-3 py-2 text-gray-200 font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>
            </div>

            {/* Accounting Option */}
            <div className="bg-[#171625] border border-[#2d2b44] rounded-xl p-3.5 space-y-2.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPostJournal}
                  onChange={(e) => setAutoPostJournal(e.target.checked)}
                  className="accent-[#d4af37] w-4 h-4"
                />
                <span>
                  Contabilizar automáticamente en Libro Diario (Cuenta 2.1.03.05 Retenciones de ISLR por Enterar)
                </span>
              </label>

              {autoPostJournal && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[11px] text-gray-400 block mb-1">Modo de Asiento:</label>
                    <select
                      value={journalMode}
                      onChange={(e) => setJournalMode(e.target.value as 'cxp' | 'gasto_banco')}
                      className="w-full bg-[#0e0e15] border border-[#383652] rounded-lg px-2.5 py-1.5 text-white text-xs"
                    >
                      <option value="cxp">Rebajar CxP Proveedores (2.1.01.01 vs 2.1.03.05)</option>
                      <option value="gasto_banco">Registrar Gasto + Pago Neto Banco + Ret. ISLR</option>
                    </select>
                  </div>

                  {journalMode === 'gasto_banco' && (
                    <div>
                      <label className="text-[11px] text-gray-400 block mb-1">Banco / Caja para Pago Neto:</label>
                      <select
                        value={selectedBankCode}
                        onChange={(e) => setSelectedBankCode(e.target.value)}
                        className="w-full bg-[#0e0e15] border border-[#383652] rounded-lg px-2.5 py-1.5 text-white text-xs"
                      >
                        {bankAccounts.map((b) => (
                          <option key={b.code} value={b.code}>
                            {b.code} - {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right Live Calculation Preview (5 cols) */}
          <div className="lg:col-span-5 flex flex-col justify-between bg-[#161523] border border-[#d4af37]/40 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#2a2840] pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#f5de8f]">
                  Liquidación en Tiempo Real
                </span>
                <span className="px-2 py-0.5 rounded bg-[#232016] border border-[#d4af37]/40 text-[#f5de8f] font-mono-numbers text-[11px] font-bold">
                  Cód. {calcResult.conceptCode}
                </span>
              </div>

              <div className="space-y-2 text-xs font-mono-numbers">
                <div className="flex justify-between text-gray-300">
                  <span className="font-sans">Total Documento c/IVA:</span>
                  <span>{formatBs(calcResult.totalDocumentVES)}</span>
                </div>
                <div className="flex justify-between text-gray-400">
                  <span className="font-sans">IVA Separado ({calcResult.vatRateApplied}%):</span>
                  <span>- {formatBs(calcResult.vatSeparatedVES)}</span>
                </div>
                <div className="flex justify-between text-white font-bold border-t border-[#292740] pt-2">
                  <span className="font-sans">Base Imponible ISLR:</span>
                  <span>{formatBs(calcResult.taxableBaseVES)}</span>
                </div>
                {calcResult.effectiveTaxableRatio < 1 && (
                  <div className="flex justify-between text-cyan-300">
                    <span className="font-sans">
                      Base Gravable ({Math.round(calcResult.effectiveTaxableRatio * 100)}%):
                    </span>
                    <span>{formatBs(calcResult.effectiveBaseForRateVES)}</span>
                  </div>
                )}
                <div className="flex justify-between text-gray-300">
                  <span className="font-sans">
                    Retención Bruta ({calcResult.retentionRate.toFixed(2)}%):
                  </span>
                  <span>{formatBs(calcResult.grossRetentionVES)}</span>
                </div>
                <div className="flex justify-between text-emerald-300">
                  <span className="font-sans">
                    Sustraendo PNR ({utValueVES.toFixed(2)} × {calcResult.retentionRate}% × 83,3334):
                  </span>
                  <span>
                    {calcResult.appliesSustraendo
                      ? `- ${formatBs(calcResult.sustraendoVES)}`
                      : 'No aplica'}
                  </span>
                </div>
              </div>

              {calcResult.appliesSustraendo && calcResult.isBelowExemptThreshold && (
                <div className="p-2.5 rounded-xl bg-amber-950/60 border border-amber-500/50 text-amber-200 text-[11px] flex items-start gap-2">
                  <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    La base imponible ({formatBs(calcResult.taxableBaseVES)}) no supera el umbral mínimo exento de {formatBs(calcResult.exemptThresholdVES)}. La retención resultante es <strong>Bs. 0,00</strong>.
                  </span>
                </div>
              )}

              {/* Final Retained & Net Payable Highlight */}
              <div className="bg-[#0e0e15] border border-[#d4af37]/50 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#f5de8f] uppercase">
                    Monto ISLR a Retener:
                  </span>
                  <span className="text-xl font-black font-mono-numbers text-amber-300">
                    {formatBs(calcResult.retainedAmountVES)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono-numbers">
                  <span>Equivalente USD:</span>
                  <span>
                    {issueBcvLookup.hasRate
                      ? `$${formatMoneyUSD(calcResult.retainedAmountVES, issueBcvLookup.rate)} USD (Tasa ${issueBcvLookup.date}: Bs. ${formatMoneyVES(issueBcvLookup.rate)})`
                      : 'Sin tasa BCV para la fecha'}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-[#262538] pt-2 text-xs font-mono-numbers">
                  <span className="text-emerald-300 font-sans font-semibold">
                    Neto a Pagar al Beneficiario:
                  </span>
                  <span className="font-bold text-emerald-300">
                    {formatBs(calcResult.netPayableVES)}
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-gray-400 leading-relaxed bg-[#11101a] p-2.5 rounded-lg border border-[#26253b]">
                <strong>Fórmula:</strong> {calcResult.formulaExplanation}
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="text-[11px] text-gray-400 flex items-center justify-between font-mono-numbers">
                <span>Próximo Comprobante:</span>
                <strong className="text-[#f5de8f]">{nextVoucherPreview.voucherNumber}</strong>
              </div>
              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3 px-4 min-h-[46px] rounded-xl bg-gradient-to-r from-[#d4af37] via-[#f5de8f] to-[#b38f24] hover:brightness-110 text-black text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#d4af37]/25 transition-all cursor-pointer disabled:opacity-60"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Retención y Emitir Comprobante</span>
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Bottom Tabs: Comprobantes & Relación Anual */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#252538] pb-3">
          <div className="flex bg-[#181824] p-1 rounded-xl border border-[#2c2b3e] overflow-x-auto gap-1 whitespace-nowrap">
            <button
              type="button"
              onClick={() => setActiveTab('comprobantes')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                activeTab === 'comprobantes'
                  ? 'bg-[#d4af37] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Comprobantes Emitidos ({retentions.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('relacion_anual')}
              className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                activeTab === 'relacion_anual'
                  ? 'bg-[#d4af37] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Relación Anual por Beneficiario ({selectedYear})</span>
            </button>
          </div>

          {activeTab === 'comprobantes' ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadXml}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-[#1b1a2a] hover:bg-[#25243b] border border-cyan-700/50 text-cyan-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileCode2 className="w-4 h-4" />
                <span>XML SENIAT</span>
              </button>
              <button
                type="button"
                disabled={pendingForRemit.length === 0}
                onClick={() => setShowRemitModal(true)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-[#222132] disabled:text-gray-500 text-white text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
              >
                <Landmark className="w-4 h-4" />
                <span>
                  Enterar al SENIAT ({pendingForRemit.length})
                </span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="bg-[#181824] border border-[#34324c] text-white text-xs rounded-xl px-3 py-2 min-h-[40px] font-mono-numbers"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    Año Fiscal {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportAnnualExcel}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAnnualPrintModal(true)}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-[#d4af37] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Relación</span>
              </button>
            </div>
          )}
        </div>

        {/* SUB-TAB 1: COMPROBANTES */}
        {activeTab === 'comprobantes' && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#171624] p-3 rounded-xl border border-[#2b2940]">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por beneficiario, RIF, comprobante o factura..."
                  className="w-full bg-[#0e0e15] border border-[#35334e] rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={filterPeriod}
                  onChange={(e) => setFilterPeriod(e.target.value)}
                  className="bg-[#0e0e15] border border-[#35334e] rounded-lg px-2.5 py-2 text-white font-mono-numbers"
                >
                  <option value="ALL">Todos los períodos</option>
                  {availablePeriods.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(e.target.value as 'ALL' | 'pendiente_enterar' | 'enterada')
                  }
                  className="bg-[#0e0e15] border border-[#35334e] rounded-lg px-2.5 py-2 text-white"
                >
                  <option value="ALL">Todos los estados</option>
                  <option value="pendiente_enterar">Pendiente por Enterar</option>
                  <option value="enterada">Enterada al SENIAT</option>
                </select>
              </div>
            </div>

            {filteredRetentions.length === 0 ? (
              <div className="p-8 text-center bg-[#151421] rounded-xl border border-dashed border-[#2f2d45] space-y-2">
                <Info className="w-8 h-8 text-gray-400 mx-auto" />
                <h4 className="text-sm font-semibold text-gray-300">
                  No hay comprobantes de retención ISLR para los filtros seleccionados
                </h4>
                <p className="text-xs text-gray-400 max-w-md mx-auto">
                  Utilice la calculadora superior para emitir un nuevo comprobante según el Decreto 1.808.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2b2940]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#171626] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#2b2940]">
                    <tr>
                      <th className="py-2.5 px-2.5 w-8 text-center">Sel.</th>
                      <th className="py-2.5 px-3">Comprobante / Fecha</th>
                      <th className="py-2.5 px-3">Beneficiario / Sujeto</th>
                      <th className="py-2.5 px-3">Concepto [Cód.]</th>
                      <th className="py-2.5 px-3">Factura</th>
                      <th className="py-2.5 px-3 text-right">Base Imponible</th>
                      <th className="py-2.5 px-3 text-right">Sustraendo</th>
                      <th className="py-2.5 px-3 text-right text-[#f5de8f]">ISLR Retenido</th>
                      <th className="py-2.5 px-3 text-center">Estado</th>
                      <th className="py-2.5 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e1d2c] font-mono-numbers">
                    {filteredRetentions.map((rec) => {
                      const isPending = rec.status === 'pendiente_enterar';
                      const isChecked = selectedIdsForRemit.includes(rec.id);
                      return (
                        <tr key={rec.id} className="hover:bg-[#1a1928] transition-colors">
                          <td className="py-2.5 px-2.5 text-center">
                            {isPending && (
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleSelectVoucher(rec.id)}
                                className="accent-[#d4af37] w-4 h-4 cursor-pointer"
                                aria-label={`Seleccionar comprobante ${rec.voucherNumber}`}
                              />
                            )}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-bold text-[#f5de8f]">{rec.voucherNumber}</div>
                            <div className="text-[10px] text-gray-400">{rec.issueDate}</div>
                          </td>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="font-semibold text-white max-w-[190px] truncate">
                              {rec.beneficiaryName}
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono-numbers flex items-center gap-1.5">
                              <span>{rec.beneficiaryRif}</span>
                              <span className="px-1 py-0.2 rounded bg-[#232236] text-amber-200">
                                {rec.subjectType}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 font-sans">
                            <div className="text-gray-200 max-w-[200px] truncate">
                              <span className="font-mono-numbers font-bold text-cyan-300">
                                [{rec.conceptCode}]
                              </span>{' '}
                              {rec.conceptDescription}
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono-numbers">
                              Tarifa: {rec.retentionRate}%
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="text-gray-200">{rec.invoiceNumber}</div>
                            <div className="text-[10px] text-gray-500">{rec.invoiceDate}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right text-gray-300 whitespace-nowrap">
                            {formatBs(rec.taxableBaseVES)}
                          </td>
                          <td className="py-2.5 px-3 text-right text-emerald-300 whitespace-nowrap">
                            {rec.sustraendoVES > 0 ? formatBs(rec.sustraendoVES) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="font-bold text-amber-300">
                              {formatBs(rec.retainedAmountVES)}
                            </div>
                            <div className="text-[10px] text-gray-400">
                              Neto: {formatBs(rec.netPayableVES)}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap font-sans">
                            {isPending ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/70 text-amber-300 border border-amber-600/50">
                                Por Enterar
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-600/50">
                                <CheckCircle2 className="w-3 h-3" />
                                Enterada
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap font-sans">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setVoucherModalRecord(rec)}
                                title="Ver, Imprimir PDF o Descargar Word"
                                className="p-2 rounded-lg bg-[#201f32] hover:bg-[#2c2a44] text-[#f5de8f] cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                              {!rec.journalEntryId && rec.retainedAmountVES > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const bankAcc =
                                      bankAccounts.find((b) => b.code === selectedBankCode) ||
                                      bankAccounts[0];
                                    onGenerateJournalEntry(
                                      rec,
                                      'cxp',
                                      bankAcc?.code || '1.1.01.03',
                                      bankAcc?.name || 'Banco Banesco Cuenta Corriente'
                                    );
                                  }}
                                  title="Contabilizar en Libro Diario (2.1.03.05)"
                                  className="p-2 rounded-lg bg-cyan-950/70 hover:bg-cyan-900 text-cyan-300 cursor-pointer"
                                >
                                  <BookOpen className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {confirmDeleteId === rec.id ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteRetention(rec.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1.5 rounded-lg bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(rec.id)}
                                  title="Eliminar comprobante"
                                  className="p-2 rounded-lg bg-[#231922] hover:bg-red-950 text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-[#171626] font-bold text-xs text-white border-t border-[#2b2940]">
                    <tr>
                      <td colSpan={5} className="py-3 px-3 text-right uppercase text-gray-300">
                        Total ({formatVoucherTitlePeriod(filterPeriod)}):
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers">
                        {formatBs(
                          filteredRetentions.reduce((s, r) => s + (r.taxableBaseVES || 0), 0)
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers text-emerald-300">
                        {formatBs(
                          filteredRetentions.reduce((s, r) => s + (r.sustraendoVES || 0), 0)
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers text-[#f5de8f] text-sm">
                        {formatBs(
                          filteredRetentions.reduce((s, r) => s + (r.retainedAmountVES || 0), 0)
                        )}
                      </td>
                      <td colSpan={2}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* SUB-TAB 2: RELACIÓN ANUAL POR BENEFICIARIO */}
        {activeTab === 'relacion_anual' && (
          <div className="space-y-4">
            {annualSummary.length === 0 ? (
              <div className="p-8 text-center bg-[#151421] rounded-xl border border-dashed border-[#2f2d45] space-y-2">
                <Info className="w-8 h-8 text-gray-400 mx-auto" />
                <h4 className="text-sm font-semibold text-gray-300">
                  Sin retenciones registradas para el año {selectedYear}
                </h4>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#2b2940]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#171626] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#2b2940]">
                    <tr>
                      <th className="py-2.5 px-3">RIF / Cédula</th>
                      <th className="py-2.5 px-3">Beneficiario / Razón Social</th>
                      <th className="py-2.5 px-3 text-center">Sujeto</th>
                      <th className="py-2.5 px-3 text-center">Comp.</th>
                      <th className="py-2.5 px-3 text-right">Total Facturado</th>
                      <th className="py-2.5 px-3 text-right">Base Imponible</th>
                      <th className="py-2.5 px-3 text-right">Sustraendo</th>
                      <th className="py-2.5 px-3 text-right text-[#f5de8f]">ISLR Retenido Anual</th>
                      <th className="py-2.5 px-3 text-right">Neto Pagado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e1d2c] font-mono-numbers">
                    {annualSummary.map((row) => (
                      <tr
                        key={`${row.beneficiaryRif}-${row.subjectType}`}
                        className="hover:bg-[#1a1928] transition-colors"
                      >
                        <td className="py-2.5 px-3 font-semibold text-amber-200 whitespace-nowrap">
                          {row.beneficiaryRif}
                        </td>
                        <td className="py-2.5 px-3 font-sans font-medium text-white">
                          {row.beneficiaryName}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className="px-2 py-0.5 rounded bg-[#232236] text-gray-200 text-[10px] font-bold">
                            {row.subjectType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center text-gray-300">
                          {row.vouchersCount}
                        </td>
                        <td className="py-2.5 px-3 text-right text-gray-300 whitespace-nowrap">
                          {formatBs(row.totalDocumentVES)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-gray-200 whitespace-nowrap">
                          {formatBs(row.totalTaxableBaseVES)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-300 whitespace-nowrap">
                          {formatBs(row.totalSustraendoVES)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#f5de8f] whitespace-nowrap">
                          {formatBs(row.totalRetainedVES)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-gray-300 whitespace-nowrap">
                          {formatBs(row.totalNetPaidVES)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-[#171626] font-bold text-xs text-white border-t border-[#2b2940]">
                    <tr>
                      <td colSpan={3} className="py-3 px-3 text-right uppercase text-gray-300">
                        Total Relación Anual {selectedYear}:
                      </td>
                      <td className="py-3 px-3 text-center font-mono-numbers">
                        {annualSummary.reduce((s, r) => s + r.vouchersCount, 0)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers">
                        {formatBs(annualSummary.reduce((s, r) => s + r.totalDocumentVES, 0))}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers">
                        {formatBs(annualSummary.reduce((s, r) => s + r.totalTaxableBaseVES, 0))}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers text-emerald-300">
                        {formatBs(annualSummary.reduce((s, r) => s + r.totalSustraendoVES, 0))}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers text-[#f5de8f] text-sm">
                        {formatBs(annualSummary.reduce((s, r) => s + r.totalRetainedVES, 0))}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-numbers">
                        {formatBs(annualSummary.reduce((s, r) => s + r.totalNetPaidVES, 0))}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Voucher Official Print/Word Modal */}
      <IslrRetentionVoucherModal
        isOpen={Boolean(voucherModalRecord)}
        company={activeCompany}
        record={voucherModalRecord}
        bcvRate={bcvRate}
        onClose={() => setVoucherModalRecord(null)}
      />

      {/* Enteramiento Modal */}
      {showRemitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <form
            onSubmit={handleConfirmRemittance}
            className="bg-[#13131c] border border-emerald-500/50 rounded-2xl w-full max-w-lg p-5 shadow-2xl text-white space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-emerald-400" />
                <h3 className="font-serif-cpa text-base font-bold text-emerald-300">
                  Enterar Retenciones de ISLR al SENIAT
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRemitModal(false)}
                className="p-2 rounded-lg text-gray-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-[#181726] border border-[#2c2a42] rounded-xl p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-gray-400">Comprobantes incluidos:</span>
                <strong className="font-mono-numbers">{pendingForRemit.length}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Monto Total a Enterar:</span>
                <strong className="font-mono-numbers text-emerald-300 text-sm">
                  {formatBs(pendingForRemit.reduce((s, r) => s + (r.retainedAmountVES || 0), 0))}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-gray-300 block mb-1">Fecha de Enteramiento:</label>
                <input
                  type="date"
                  required
                  value={remitDate}
                  onChange={(e) => setRemitDate(e.target.value)}
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-white font-mono-numbers"
                />
              </div>
              <div>
                <label className="text-gray-300 block mb-1">N° Planilla / Referencia Bancaria:</label>
                <input
                  type="text"
                  required
                  value={remitReference}
                  onChange={(e) => setRemitReference(e.target.value)}
                  placeholder="ej. PLAN-990231"
                  className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-amber-200 font-mono-numbers"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remitPostEntry}
                  onChange={(e) => setRemitPostEntry(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Generar asiento de pago en Libro Diario (2.1.03.05 vs Banco)</span>
              </label>

              {remitPostEntry && (
                <div>
                  <label className="text-[11px] text-gray-400 block mb-1">Banco de Salida:</label>
                  <select
                    value={remitBankCode}
                    onChange={(e) => setRemitBankCode(e.target.value)}
                    className="w-full bg-[#181824] border border-[#34324c] rounded-xl px-3 py-2 text-white"
                  >
                    {bankAccounts.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.code} - {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowRemitModal(false)}
                className="px-4 py-2 min-h-[40px] rounded-xl bg-[#222131] text-gray-300 text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Confirmar Enteramiento</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Annual Print Report Modal */}
      {showAnnualPrintModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-md print-document-modal-backdrop">
          <div className="bg-white text-gray-900 rounded-2xl w-full max-w-4xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto print-document-sheet print-paper-report">
            <div className="flex items-center justify-between pb-3 border-b border-gray-200 no-print">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
                Relación Anual de Retenciones ISLR • Ejercicio {selectedYear}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Guardar PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowAnnualPrintModal(false)}
                  className="p-2 rounded-xl bg-gray-100 text-gray-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="border-b-2 border-gray-900 pb-3 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <BrandLogo
                  logoUrl={activeCompany.logoUrl}
                  size="lg"
                  alt={`Logotipo de ${activeCompany.name}`}
                  className="mt-0.5"
                />
                <div>
                  <h2 className="font-black text-base uppercase text-gray-950">
                    {activeCompany.name}
                  </h2>
                  <div className="text-xs font-mono text-gray-700">
                    RIF: {activeCompany.rif} • {activeCompany.address || 'Domicilio fiscal SENIAT'}
                  </div>
                </div>
              </div>
              <div className="sm:text-right">
                <div className="inline-block px-2.5 py-1 bg-gray-900 text-white text-[11px] font-bold uppercase rounded">
                  Relación Anual por Beneficiario (ISLR)
                </div>
                <div className="text-xs font-mono text-gray-700 mt-1">
                  Año Fiscal: {selectedYear} • Decreto 1.808
                </div>
              </div>
            </div>

            <div className="overflow-x-auto border border-gray-300 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-gray-100 text-gray-700 text-[10px] uppercase">
                  <tr>
                    <th className="py-2 px-2.5 border-b border-gray-300">RIF / Cédula</th>
                    <th className="py-2 px-2.5 border-b border-gray-300">Beneficiario</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-center">Tipo</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-center">Comp.</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-right">Base Imponible</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-right">Sustraendo</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-right">ISLR Retenido</th>
                    <th className="py-2 px-2.5 border-b border-gray-300 text-right">Neto Pagado</th>
                  </tr>
                </thead>
                <tbody className="font-mono divide-y divide-gray-200">
                  {annualSummary.map((row) => (
                    <tr key={`${row.beneficiaryRif}-${row.subjectType}`}>
                      <td className="py-2 px-2.5 whitespace-nowrap">{row.beneficiaryRif}</td>
                      <td className="py-2 px-2.5 font-sans font-medium">{row.beneficiaryName}</td>
                      <td className="py-2 px-2.5 text-center">{row.subjectType}</td>
                      <td className="py-2 px-2.5 text-center">{row.vouchersCount}</td>
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        Bs. {formatMoneyVES(row.totalTaxableBaseVES)}
                      </td>
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        Bs. {formatMoneyVES(row.totalSustraendoVES)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-bold whitespace-nowrap">
                        Bs. {formatMoneyVES(row.totalRetainedVES)}
                      </td>
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        Bs. {formatMoneyVES(row.totalNetPaidVES)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-100 font-bold border-t border-gray-300 font-mono">
                  <tr>
                    <td colSpan={3} className="py-2.5 px-2.5 text-right font-sans uppercase">
                      Total Anual {selectedYear}:
                    </td>
                    <td className="py-2.5 px-2.5 text-center">
                      {annualSummary.reduce((s, r) => s + r.vouchersCount, 0)}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      Bs. {formatMoneyVES(annualSummary.reduce((s, r) => s + r.totalTaxableBaseVES, 0))}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      Bs. {formatMoneyVES(annualSummary.reduce((s, r) => s + r.totalSustraendoVES, 0))}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      Bs. {formatMoneyVES(annualSummary.reduce((s, r) => s + r.totalRetainedVES, 0))}
                    </td>
                    <td className="py-2.5 px-2.5 text-right">
                      Bs. {formatMoneyVES(annualSummary.reduce((s, r) => s + r.totalNetPaidVES, 0))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
