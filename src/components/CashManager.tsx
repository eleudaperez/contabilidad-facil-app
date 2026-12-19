/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Plus,
  Edit2,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  ClipboardCheck,
  Printer,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  BookOpen,
  DollarSign,
  Coins,
  X,
  Search,
  Filter,
  Receipt,
  Calculator,
  Lock,
} from 'lucide-react';
import {
  AccountCatalogItem,
  CashBox,
  CashBoxType,
  CashCountRecord,
  CashCountStatus,
  CashDenominationItem,
  CashMovement,
  CashMovementType,
  CashSupportType,
  Company,
  JournalEntry,
} from '../types/accounting';
import { BcvRateService } from '../services/BcvRateService';
import { StorageService } from '../services/storageService';
import { FeatureKey } from '../config/plansConfig';
import { BrandLogo } from './BrandLogo';

interface Props {
  activeCompany: Company;
  cashBoxes: CashBox[];
  cashMovements: CashMovement[];
  cashCounts: CashCountRecord[];
  journalEntries: JournalEntry[];
  bcvRate: number;
  canExportOfficeAndPrint?: boolean;
  onRequirePlanFeature?: (feature: FeatureKey, onAllowed?: () => void) => boolean;
  onSaveCashBox: (box: CashBox) => Promise<void> | void;
  onDeleteCashBox: (id: string) => Promise<void> | void;
  onRegisterMovement: (
    movement: CashMovement,
    postToJournal: boolean
  ) => Promise<void> | void;
  onDeleteMovement: (id: string) => Promise<void> | void;
  onPostMovementJournalEntry: (movement: CashMovement) => Promise<void> | void;
  onSaveCashCount: (countRecord: CashCountRecord) => Promise<void> | void;
  onDeleteCashCount: (id: string) => Promise<void> | void;
  onPostCashCountAdjustment: (countRecord: CashCountRecord) => Promise<void> | void;
  onNavigateToDiario?: () => void;
  onToast?: (msg: string) => void;
}

const SUPPORT_LABELS: Record<CashSupportType, string> = {
  factura: 'Factura Fiscal',
  recibo: 'Recibo de Caja',
  vale_caja_chica: 'Vale de Caja Chica',
  comprobante_reposicion: 'Comprobante de Reposición',
  planilla_deposito: 'Planilla de Depósito',
  otro: 'Otro Soporte',
};

const BOX_TYPE_LABELS: Record<CashBoxType, string> = {
  caja_general: 'Caja Principal (Bs.)',
  caja_chica: 'Caja Chica (Fondo Fijo)',
  caja_divisas: 'Caja en Divisas (USD)',
};

const VES_DENOMINATIONS: Array<{ label: string; unitValue: number }> = [
  { label: 'Billete Bs. 500', unitValue: 500 },
  { label: 'Billete Bs. 200', unitValue: 200 },
  { label: 'Billete Bs. 100', unitValue: 100 },
  { label: 'Billete Bs. 50', unitValue: 50 },
  { label: 'Billete Bs. 20', unitValue: 20 },
  { label: 'Billete Bs. 10', unitValue: 10 },
  { label: 'Billete Bs. 5', unitValue: 5 },
  { label: 'Moneda / Billete Bs. 1', unitValue: 1 },
];

const USD_DENOMINATIONS: Array<{ label: string; unitValue: number }> = [
  { label: 'Billete $100', unitValue: 100 },
  { label: 'Billete $50', unitValue: 50 },
  { label: 'Billete $20', unitValue: 20 },
  { label: 'Billete $10', unitValue: 10 },
  { label: 'Billete $5', unitValue: 5 },
  { label: 'Billete $2', unitValue: 2 },
  { label: 'Billete $1', unitValue: 1 },
];

const round2 = (v: number): number => Math.round((v + Number.EPSILON) * 100) / 100;

const fmtVES = (v: number): string =>
  `Bs. ${(v || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const fmtUSD = (v: number): string =>
  `$ ${(v || 0).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export const CashManager: React.FC<Props> = ({
  activeCompany,
  cashBoxes,
  cashMovements,
  cashCounts,
  journalEntries,
  bcvRate,
  canExportOfficeAndPrint = true,
  onRequirePlanFeature,
  onSaveCashBox,
  onDeleteCashBox,
  onRegisterMovement,
  onDeleteMovement,
  onPostMovementJournalEntry,
  onSaveCashCount,
  onDeleteCashCount,
  onPostCashCountAdjustment,
  onNavigateToDiario,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'cajas' | 'movimientos' | 'arqueo'>('cajas');

  // Filter states for movements
  const [filterBoxId, setFilterBoxId] = useState<string>('ALL');
  const [filterType, setFilterType] = useState<'ALL' | CashMovementType>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Box modal state
  const [isBoxModalOpen, setIsBoxModalOpen] = useState(false);
  const [editingBox, setEditingBox] = useState<CashBox | null>(null);
  const [boxName, setBoxName] = useState('');
  const [boxType, setBoxType] = useState<CashBoxType>('caja_general');
  const [boxCurrency, setBoxCurrency] = useState<'VES' | 'USD'>('VES');
  const [boxAccountCode, setBoxAccountCode] = useState('1.1.01.01');
  const [boxAssignedFund, setBoxAssignedFund] = useState('5000');
  const [boxThresholdPct, setBoxThresholdPct] = useState('30');
  const [boxOpeningBalance, setBoxOpeningBalance] = useState('0');
  const [boxCustodian, setBoxCustodian] = useState('');
  const [boxNotes, setBoxNotes] = useState('');
  const [boxToDelete, setBoxToDelete] = useState<CashBox | null>(null);

  // Movement modal state
  const [isMovModalOpen, setIsMovModalOpen] = useState(false);
  const [movBoxId, setMovBoxId] = useState<string>('');
  const [movDate, setMovDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [movType, setMovType] = useState<CashMovementType>('ingreso');
  const [movConcept, setMovConcept] = useState('');
  const [movAmount, setMovAmount] = useState('');
  const [movCurrency, setMovCurrency] = useState<'VES' | 'USD'>('VES');
  const [movRateOverride, setMovRateOverride] = useState<string>(
    bcvRate > 0 ? bcvRate.toFixed(2) : ''
  );
  const [movSupportType, setMovSupportType] = useState<CashSupportType>('recibo');
  const [movSupportRef, setMovSupportRef] = useState('');
  const [movCounterparty, setMovCounterparty] = useState('');
  const [movCounterAccountCode, setMovCounterAccountCode] = useState('4.1.01.01');
  const [movNotes, setMovNotes] = useState('');
  const [movPostToJournal, setMovPostToJournal] = useState(true);
  const [movToDelete, setMovToDelete] = useState<CashMovement | null>(null);

  // Arqueo state
  const [arqueoBoxId, setArqueoBoxId] = useState<string>('');
  const [arqueoDate, setArqueoDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [arqueoResponsible, setArqueoResponsible] = useState<string>('');
  const [arqueoNotes, setArqueoNotes] = useState<string>('');
  const [useDenominationHelper, setUseDenominationHelper] = useState<boolean>(true);
  const [denominationQty, setDenominationQty] = useState<Record<number, number>>({});
  const [manualCountedBalance, setManualCountedBalance] = useState<string>('');
  const [printableCount, setPrintableCount] = useState<CashCountRecord | null>(null);

  // Company-scoped records
  const companyBoxes = useMemo(
    () => cashBoxes.filter((cb) => cb.companyId === activeCompany.id),
    [cashBoxes, activeCompany.id]
  );

  const companyMovements = useMemo(
    () => cashMovements.filter((cm) => cm.companyId === activeCompany.id),
    [cashMovements, activeCompany.id]
  );

  const companyCounts = useMemo(
    () => cashCounts.filter((cc) => cc.companyId === activeCompany.id),
    [cashCounts, activeCompany.id]
  );

  const companyEntries = useMemo(
    () => journalEntries.filter((e) => e.companyId === activeCompany.id),
    [journalEntries, activeCompany.id]
  );

  const companyAccounts = useMemo(
    () => StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType),
    [activeCompany.id, activeCompany.businessType]
  );

  const cashLedgerAccounts = useMemo(
    () =>
      companyAccounts.filter(
        (a) => a.code.startsWith('1.1.01.') && a.level >= 4 && a.isActive !== false
      ),
    [companyAccounts]
  );

  const counterpartAccounts = useMemo(
    () => companyAccounts.filter((a) => a.level >= 4 && a.isActive !== false),
    [companyAccounts]
  );

  // Compute Ledger Balance (1.1.01.xx) per account code
  const ledgerBalanceByAccount = useMemo(() => {
    const map = new Map<string, number>();
    companyEntries.forEach((entry) => {
      entry.lines.forEach((line) => {
        if (line.accountCode.startsWith('1.1.01.')) {
          const prev = map.get(line.accountCode) || 0;
          map.set(line.accountCode, round2(prev + (line.debit || 0) - (line.credit || 0)));
        }
      });
    });
    return map;
  }, [companyEntries]);

  // Enrich each CashBox with live balance & VES equivalent
  const enrichedBoxes = useMemo(() => {
    return companyBoxes.map((box) => {
      const currentBalance = StorageService.computeCashBoxBalance(box, companyMovements);
      const balanceVES =
        box.currency === 'USD'
          ? round2(currentBalance * (bcvRate > 0 ? bcvRate : 0))
          : currentBalance;
      const balanceUSD =
        box.currency === 'USD'
          ? currentBalance
          : bcvRate > 0
          ? round2(currentBalance / bcvRate)
          : 0;
      const ledgerVES = ledgerBalanceByAccount.get(box.accountCode) || 0;
      const fundPct =
        box.type === 'caja_chica' && box.assignedFundVES && box.assignedFundVES > 0
          ? Math.max(0, Math.min(100, Math.round((currentBalance / box.assignedFundVES) * 100)))
          : null;
      const needsReplenish =
        box.type === 'caja_chica' &&
        box.assignedFundVES &&
        box.assignedFundVES > 0 &&
        fundPct !== null &&
        fundPct <= (box.replenishThresholdPct ?? 30);

      return {
        box,
        currentBalance,
        balanceVES,
        balanceUSD,
        ledgerVES,
        fundPct,
        needsReplenish,
      };
    });
  }, [companyBoxes, companyMovements, bcvRate, ledgerBalanceByAccount]);

  // Consolidated KPI totals
  const kpiTotals = useMemo(() => {
    const generalVES = enrichedBoxes
      .filter((x) => x.box.type === 'caja_general' && x.box.isActive)
      .reduce((s, x) => s + x.balanceVES, 0);
    const chicaItems = enrichedBoxes.filter(
      (x) => x.box.type === 'caja_chica' && x.box.isActive
    );
    const chicaVES = chicaItems.reduce((s, x) => s + x.balanceVES, 0);
    const chicaAssignedVES = chicaItems.reduce(
      (s, x) => s + (x.box.assignedFundVES || 0),
      0
    );
    const divisasUSD = enrichedBoxes
      .filter((x) => x.box.type === 'caja_divisas' && x.box.isActive)
      .reduce((s, x) => s + x.currentBalance, 0);
    const divisasVES = round2(divisasUSD * (bcvRate > 0 ? bcvRate : 0));
    const consolidatedVES = round2(generalVES + chicaVES + divisasVES);
    const consolidatedUSD = bcvRate > 0 ? round2(consolidatedVES / bcvRate) : divisasUSD;

    return {
      generalVES: round2(generalVES),
      chicaVES: round2(chicaVES),
      chicaAssignedVES: round2(chicaAssignedVES),
      chicaPct:
        chicaAssignedVES > 0
          ? Math.max(0, Math.min(100, Math.round((chicaVES / chicaAssignedVES) * 100)))
          : 0,
      divisasUSD: round2(divisasUSD),
      divisasVES,
      consolidatedVES,
      consolidatedUSD,
    };
  }, [enrichedBoxes, bcvRate]);

  // Filtered movements
  const filteredMovements = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return companyMovements.filter((m) => {
      if (filterBoxId !== 'ALL' && m.cashBoxId !== filterBoxId) return false;
      if (filterType !== 'ALL' && m.type !== filterType) return false;
      if (q) {
        const match =
          m.concept.toLowerCase().includes(q) ||
          (m.supportReference || '').toLowerCase().includes(q) ||
          (m.counterpartyName || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [companyMovements, filterBoxId, filterType, searchTerm]);

  // Active box for Arqueo
  const selectedArqueoBoxId = arqueoBoxId || companyBoxes[0]?.id || '';
  const selectedArqueoEnriched = enrichedBoxes.find(
    (e) => e.box.id === selectedArqueoBoxId
  );

  const activeDenominations =
    selectedArqueoEnriched?.box.currency === 'USD'
      ? USD_DENOMINATIONS
      : VES_DENOMINATIONS;

  const countedFromDenominations = useMemo(() => {
    return round2(
      activeDenominations.reduce(
        (s, d) => s + d.unitValue * (Number(denominationQty[d.unitValue]) || 0),
        0
      )
    );
  }, [activeDenominations, denominationQty]);

  const effectiveCountedBalance = useDenominationHelper
    ? countedFromDenominations
    : round2(parseFloat(manualCountedBalance) || 0);

  const arqueoBookBalance = selectedArqueoEnriched?.currentBalance || 0;
  const arqueoDiff = round2(effectiveCountedBalance - arqueoBookBalance);
  const arqueoStatus: CashCountStatus =
    Math.abs(arqueoDiff) < 0.01 ? 'cuadrado' : arqueoDiff > 0 ? 'sobrante' : 'faltante';

  // Handlers: Box Modal
  const openCreateBoxModal = () => {
    setEditingBox(null);
    setBoxName('');
    setBoxType('caja_general');
    setBoxCurrency('VES');
    setBoxAccountCode('1.1.01.01');
    setBoxAssignedFund('5000');
    setBoxThresholdPct('30');
    setBoxOpeningBalance('0');
    setBoxCustodian('');
    setBoxNotes('');
    setIsBoxModalOpen(true);
  };

  const openEditBoxModal = (box: CashBox) => {
    setEditingBox(box);
    setBoxName(box.name);
    setBoxType(box.type);
    setBoxCurrency(box.currency);
    setBoxAccountCode(box.accountCode);
    setBoxAssignedFund(String(box.assignedFundVES ?? 5000));
    setBoxThresholdPct(String(box.replenishThresholdPct ?? 30));
    setBoxOpeningBalance(String(box.openingBalance ?? 0));
    setBoxCustodian(box.custodianName || '');
    setBoxNotes(box.notes || '');
    setIsBoxModalOpen(true);
  };

  const handleBoxTypeChange = (nextType: CashBoxType) => {
    setBoxType(nextType);
    if (nextType === 'caja_divisas') {
      setBoxCurrency('USD');
      setBoxAccountCode('1.1.01.07');
    } else if (nextType === 'caja_chica') {
      setBoxCurrency('VES');
      setBoxAccountCode('1.1.01.02');
    } else {
      setBoxCurrency('VES');
      setBoxAccountCode('1.1.01.01');
    }
  };

  const handleSubmitBox = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!boxName.trim()) {
      onToast?.('Ingrese un nombre para la caja.');
      return;
    }
    const accObj =
      cashLedgerAccounts.find((a) => a.code === boxAccountCode) ||
      companyAccounts.find((a) => a.code === boxAccountCode);

    const payload: CashBox = {
      id: editingBox?.id || `cb-${Date.now().toString(36)}`,
      companyId: activeCompany.id,
      name: boxName.trim(),
      type: boxType,
      currency: boxCurrency,
      accountCode: boxAccountCode,
      accountName: accObj?.name || 'Caja',
      assignedFundVES:
        boxType === 'caja_chica' ? Math.max(0, parseFloat(boxAssignedFund) || 0) : undefined,
      replenishThresholdPct:
        boxType === 'caja_chica' ? Math.max(1, Math.min(90, parseFloat(boxThresholdPct) || 30)) : undefined,
      custodianName: boxCustodian.trim() || undefined,
      openingBalance: parseFloat(boxOpeningBalance) || 0,
      notes: boxNotes.trim() || undefined,
      isActive: editingBox?.isActive ?? true,
      isSampleData: editingBox?.isSampleData,
      createdAt: editingBox?.createdAt || new Date().toISOString(),
    };

    try {
      await onSaveCashBox(payload);
      setIsBoxModalOpen(false);
    } catch {
      onToast?.('No se pudo guardar la caja. Verifique los datos e intente nuevamente.');
    }
  };

  // Handlers: Movement Modal
  const openMovementModal = (opts?: {
    box?: CashBox;
    type?: CashMovementType;
    prefillAmount?: number;
    prefillConcept?: string;
  }) => {
    const targetBox = opts?.box || companyBoxes[0];
    const today = new Date().toISOString().split('T')[0];
    const lookup = BcvRateService.getRateForDate(today);
    const activeRate = lookup.hasRate && lookup.rate > 0 ? lookup.rate : bcvRate;
    const typeToUse = opts?.type || 'ingreso';

    setMovBoxId(targetBox?.id || '');
    setMovDate(today);
    setMovType(typeToUse);
    setMovCurrency(targetBox?.currency || 'VES');
    setMovRateOverride(activeRate > 0 ? activeRate.toFixed(2) : '');
    setMovAmount(opts?.prefillAmount ? opts.prefillAmount.toFixed(2) : '');
    setMovConcept(opts?.prefillConcept || '');
    setMovSupportType(
      typeToUse === 'reposicion'
        ? 'comprobante_reposicion'
        : targetBox?.type === 'caja_chica' && typeToUse === 'egreso'
        ? 'vale_caja_chica'
        : 'recibo'
    );
    setMovSupportRef('');
    setMovCounterparty('');
    setMovCounterAccountCode(
      typeToUse === 'reposicion'
        ? '1.1.01.03'
        : typeToUse === 'egreso'
        ? '6.1.01.05'
        : '4.1.01.01'
    );
    setMovNotes('');
    setMovPostToJournal(true);
    setIsMovModalOpen(true);
  };

  const handleMovDateChange = (newDate: string) => {
    setMovDate(newDate);
    const lookup = BcvRateService.getRateForDate(newDate);
    if (lookup.hasRate && lookup.rate > 0) {
      setMovRateOverride(lookup.rate.toFixed(2));
    }
  };

  const handleMovBoxChange = (newBoxId: string) => {
    setMovBoxId(newBoxId);
    const box = companyBoxes.find((b) => b.id === newBoxId);
    if (box) {
      setMovCurrency(box.currency);
      if (box.type === 'caja_chica' && movType === 'egreso') {
        setMovSupportType('vale_caja_chica');
      }
    }
  };

  const handleMovTypeChange = (nextType: CashMovementType) => {
    setMovType(nextType);
    if (nextType === 'reposicion') {
      setMovSupportType('comprobante_reposicion');
      setMovCounterAccountCode('1.1.01.03');
    } else if (nextType === 'egreso') {
      const box = companyBoxes.find((b) => b.id === movBoxId);
      setMovSupportType(box?.type === 'caja_chica' ? 'vale_caja_chica' : 'factura');
      setMovCounterAccountCode('6.1.01.05');
    } else {
      setMovSupportType('recibo');
      setMovCounterAccountCode('4.1.01.01');
    }
  };

  const handleSubmitMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const box = companyBoxes.find((b) => b.id === movBoxId);
    if (!box) {
      onToast?.('Debe seleccionar o crear una caja primero.');
      return;
    }
    const rawAmount = parseFloat(movAmount) || 0;
    if (rawAmount <= 0 || !movConcept.trim()) {
      onToast?.('Ingrese un concepto y un monto mayor a cero.');
      return;
    }
    const rate = parseFloat(movRateOverride) || bcvRate || 0;
    const amountVES =
      movCurrency === 'USD' ? round2(rawAmount * (rate > 0 ? rate : 1)) : round2(rawAmount);
    const amountUSD =
      movCurrency === 'USD' ? round2(rawAmount) : rate > 0 ? round2(amountVES / rate) : 0;

    const counterAcc = counterpartAccounts.find((a) => a.code === movCounterAccountCode);

    const newMovement: CashMovement = {
      id: `cm-${Date.now().toString(36)}`,
      companyId: activeCompany.id,
      cashBoxId: box.id,
      date: movDate,
      type: movType,
      concept: movConcept.trim(),
      amount: round2(rawAmount),
      currency: movCurrency,
      amountVES,
      amountUSD,
      bcvRateUsed: rate > 0 ? rate : undefined,
      bcvRateDate: movDate,
      supportType: movSupportType,
      supportReference: movSupportRef.trim() || undefined,
      counterpartyName: movCounterparty.trim() || undefined,
      counterpartAccountCode: movCounterAccountCode,
      counterpartAccountName: counterAcc
        ? `${counterAcc.code} - ${counterAcc.name}`
        : movCounterAccountCode,
      notes: movNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      await onRegisterMovement(newMovement, movPostToJournal);
      setIsMovModalOpen(false);
    } catch {
      onToast?.('Ocurrió un error al registrar el movimiento de caja.');
    }
  };

  // Handlers: Arqueo de Caja
  const handleSaveArqueo = async (postAdjustmentImmediately: boolean) => {
    if (!selectedArqueoEnriched) {
      onToast?.('Cree una caja antes de registrar un arqueo.');
      return;
    }
    const { box, currentBalance } = selectedArqueoEnriched;
    const breakdown: CashDenominationItem[] = useDenominationHelper
      ? activeDenominations
          .map((d) => ({
            label: d.label,
            unitValue: d.unitValue,
            quantity: Number(denominationQty[d.unitValue]) || 0,
          }))
          .filter((item) => item.quantity > 0)
      : [];

    const lookup = BcvRateService.getRateForDate(arqueoDate);
    const rate = lookup.hasRate && lookup.rate > 0 ? lookup.rate : bcvRate;

    const record: CashCountRecord = {
      id: `cc-${Date.now().toString(36)}`,
      companyId: activeCompany.id,
      cashBoxId: box.id,
      cashBoxName: box.name,
      date: arqueoDate,
      currency: box.currency,
      bookBalance: round2(currentBalance),
      countedBalance: round2(effectiveCountedBalance),
      difference: round2(effectiveCountedBalance - currentBalance),
      status: arqueoStatus,
      bcvRateUsed: rate > 0 ? rate : undefined,
      denominationsBreakdown: breakdown.length > 0 ? breakdown : undefined,
      responsibleName: arqueoResponsible.trim() || box.custodianName || 'Cajero / Responsable',
      notes: arqueoNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    try {
      await onSaveCashCount(record);
      if (postAdjustmentImmediately && Math.abs(record.difference) >= 0.01) {
        await onPostCashCountAdjustment(record);
      }
      setDenominationQty({});
      setManualCountedBalance('');
      setArqueoNotes('');
    } catch {
      onToast?.('Error al registrar el arqueo de caja.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#12111b] border border-[#2a273d] rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="p-2 rounded-xl bg-gradient-to-br from-[#d4af37]/20 to-[#aa851d]/10 border border-[#d4af37]/40 text-[#d4af37]">
              <Wallet className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
                Módulo de Caja (General, Caja Chica y Divisas)
              </h2>
              <p className="text-xs text-gray-400">
                Control de efectivo VES/USD, fondos fijos, reposiciones, arqueos y asientos automáticos VEN-NIF PYME.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openMovementModal({ type: 'ingreso' })}
            disabled={companyBoxes.length === 0}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Movimiento</span>
          </button>
          <button
            type="button"
            onClick={openCreateBoxModal}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold flex items-center gap-1.5 shadow hover:brightness-110 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Caja</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase">
            <span>Caja Principal (Bs.)</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black font-mono-numbers text-white">
            {fmtVES(kpiTotals.generalVES)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            Ref.: {bcvRate > 0 ? fmtUSD(kpiTotals.generalVES / bcvRate) : 'Sin tasa BCV'}
          </div>
        </div>

        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase">
            <span>Caja Chica (Fondo Fijo)</span>
            <Coins className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-black font-mono-numbers text-[#f5de8f]">
            {fmtVES(kpiTotals.chicaVES)}
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] text-gray-400 font-mono-numbers">
              <span>Asignado: {fmtVES(kpiTotals.chicaAssignedVES)}</span>
              <span>{kpiTotals.chicaPct}% disp.</span>
            </div>
            <div className="w-full h-1.5 bg-[#1e1d2d] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full ${
                  kpiTotals.chicaPct <= 30 ? 'bg-red-500' : 'bg-[#d4af37]'
                }`}
                style={{ width: `${kpiTotals.chicaPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-gray-400 uppercase">
            <span>Caja en Divisas (USD)</span>
            <DollarSign className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-black font-mono-numbers text-sky-300">
            {fmtUSD(kpiTotals.divisasUSD)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            {bcvRate > 0
              ? `${fmtVES(kpiTotals.divisasVES)} (Tasa Bs. ${bcvRate.toFixed(2)})`
              : 'Sin tasa BCV activa'}
          </div>
        </div>

        <div className="bg-[#12111b] border border-[#d4af37]/30 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#f5de8f] uppercase">
            <span>Total Consolidado Cajas</span>
            <ClipboardCheck className="w-4 h-4 text-[#d4af37]" />
          </div>
          <div className="text-xl font-black font-mono-numbers text-white">
            {fmtVES(kpiTotals.consolidatedVES)}
          </div>
          <div className="text-[11px] text-gray-400 font-mono-numbers">
            Equiv. Total: {fmtUSD(kpiTotals.consolidatedUSD)} • {companyBoxes.length} caja(s)
          </div>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto bg-[#101018] border border-[#242336] p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => setSubTab('cajas')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-all ${
            subTab === 'cajas'
              ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow'
              : 'text-gray-300 hover:text-white hover:bg-[#1a1926]'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>1. Cajas & Fondos ({companyBoxes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('movimientos')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-all ${
            subTab === 'movimientos'
              ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow'
              : 'text-gray-300 hover:text-white hover:bg-[#1a1926]'
          }`}
        >
          <Receipt className="w-4 h-4" />
          <span>2. Movimientos de Caja ({companyMovements.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('arqueo')}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 transition-all ${
            subTab === 'arqueo'
              ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow'
              : 'text-gray-300 hover:text-white hover:bg-[#1a1926]'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>3. Arqueo de Caja ({companyCounts.length})</span>
        </button>
      </div>

      {/* TAB 1: CAJAS REGISTRADAS */}
      {subTab === 'cajas' && (
        <div className="space-y-4">
          {enrichedBoxes.length === 0 ? (
            <div className="bg-[#12111b] border border-dashed border-[#34314a] rounded-2xl p-8 text-center space-y-3">
              <Wallet className="w-10 h-10 text-[#d4af37] mx-auto opacity-80" />
              <h3 className="text-sm font-bold text-white">No hay cajas registradas para {activeCompany.name}</h3>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                Cree su Caja Principal en Bolívares, Caja Chica con fondo fijo o Caja en Divisas (USD) para controlar el efectivo y los arqueos.
              </p>
              <button
                type="button"
                onClick={openCreateBoxModal}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Crear Primera Caja</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {enrichedBoxes.map(
                ({ box, currentBalance, balanceVES, balanceUSD, ledgerVES, fundPct, needsReplenish }) => {
                  const ledgerDiff = round2(balanceVES - ledgerVES);
                  const replenishAmount =
                    box.type === 'caja_chica' && box.assignedFundVES
                      ? Math.max(0, round2(box.assignedFundVES - currentBalance))
                      : 0;

                  return (
                    <div
                      key={box.id}
                      className={`bg-[#12111b] border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-lg ${
                        needsReplenish
                          ? 'border-amber-500/60'
                          : currentBalance < 0
                          ? 'border-red-500/60'
                          : 'border-[#262438]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#1d1b2b] text-[#f5de8f] border border-[#d4af37]/30">
                                {BOX_TYPE_LABELS[box.type]}
                              </span>
                              <span className="text-[10px] font-mono text-gray-400 bg-[#0d0c14] px-2 py-0.5 rounded border border-[#242234]">
                                {box.accountCode}
                              </span>
                              {needsReplenish && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-950/80 text-amber-300 border border-amber-500/50">
                                  Reponer Fondo
                                </span>
                              )}
                            </div>
                            <h3 className="font-bold text-white text-sm sm:text-base break-words">
                              {box.name}
                            </h3>
                            <p className="text-[11px] text-gray-400">
                              Responsable: {box.custodianName || 'Sin asignar'}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditBoxModal(box)}
                              className="p-2 rounded-lg bg-[#1b1a28] hover:bg-[#27253a] text-gray-300 hover:text-white"
                              title="Editar caja"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setBoxToDelete(box)}
                              className="p-2 rounded-lg bg-[#1b1a28] hover:bg-red-950/60 text-gray-400 hover:text-red-400"
                              title="Eliminar caja"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Balance Display */}
                        <div className="bg-[#0d0c14] border border-[#222033] rounded-xl p-3 space-y-1.5">
                          <div className="text-[10px] text-gray-400 uppercase">Saldo Disponible en Caja</div>
                          <div
                            className={`text-2xl font-black font-mono-numbers ${
                              currentBalance < 0
                                ? 'text-red-400'
                                : box.currency === 'USD'
                                ? 'text-sky-300'
                                : 'text-emerald-300'
                            }`}
                          >
                            {box.currency === 'USD' ? fmtUSD(currentBalance) : fmtVES(currentBalance)}
                          </div>
                          <div className="text-[11px] text-gray-400 font-mono-numbers flex flex-wrap justify-between gap-2">
                            <span>
                              {box.currency === 'USD'
                                ? `Equiv.: ${fmtVES(balanceVES)}`
                                : `Ref.: ${bcvRate > 0 ? fmtUSD(balanceUSD) : 'Sin tasa BCV'}`}
                            </span>
                            <span
                              className={
                                Math.abs(ledgerDiff) < 1 ? 'text-emerald-400' : 'text-amber-300'
                              }
                            >
                              Mayor: {fmtVES(ledgerVES)}
                            </span>
                          </div>
                        </div>

                        {/* Caja Chica Progress */}
                        {box.type === 'caja_chica' && box.assignedFundVES && box.assignedFundVES > 0 && (
                          <div className="space-y-1.5 bg-[#161522] border border-[#29263c] rounded-xl p-2.5 text-[11px]">
                            <div className="flex justify-between text-gray-300 font-mono-numbers">
                              <span>Fondo Fijo: {fmtVES(box.assignedFundVES)}</span>
                              <span className="font-bold text-[#f5de8f]">{fundPct}% disponible</span>
                            </div>
                            <div className="w-full h-2 bg-[#0d0c14] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  needsReplenish ? 'bg-amber-500' : 'bg-emerald-500'
                                }`}
                                style={{ width: `${fundPct ?? 0}%` }}
                              />
                            </div>
                            {replenishAmount > 0 && (
                              <div className="flex items-center justify-between pt-1">
                                <span className="text-gray-400">
                                  Por reponer: <strong className="text-amber-300 font-mono-numbers">{fmtVES(replenishAmount)}</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openMovementModal({
                                      box,
                                      type: 'reposicion',
                                      prefillAmount: replenishAmount,
                                      prefillConcept: `Reposición de Caja Chica (${box.name}) para restituir fondo fijo`,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 font-bold text-[11px] flex items-center gap-1"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  <span>Reponer</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {box.notes && (
                          <p className="text-[11px] text-gray-400 leading-relaxed">{box.notes}</p>
                        )}
                      </div>

                      {/* Quick Actions */}
                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222033]">
                        <button
                          type="button"
                          onClick={() => openMovementModal({ box, type: 'ingreso' })}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#191826] hover:bg-[#232135] border border-[#322f4a] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Movimiento</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setArqueoBoxId(box.id);
                            setSubTab('arqueo');
                          }}
                          className="min-h-[44px] px-3 py-2 rounded-xl bg-[#191826] hover:bg-[#232135] border border-[#322f4a] text-[#f5de8f] text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>Hacer Arqueo</span>
                        </button>
                      </div>
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MOVIMIENTOS DE CAJA */}
      {subTab === 'movimientos' && (
        <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#222033] pb-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[180px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar concepto, soporte o tercero..."
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <select
                value={filterBoxId}
                onChange={(e) => setFilterBoxId(e.target.value)}
                className="bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
              >
                <option value="ALL">Todas las cajas</option>
                {companyBoxes.map((cb) => (
                  <option key={cb.id} value={cb.id}>
                    {cb.name} ({cb.currency})
                  </option>
                ))}
              </select>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
              >
                <option value="ALL">Todos los tipos</option>
                <option value="ingreso">Ingresos / Cobros</option>
                <option value="egreso">Egresos / Gastos</option>
                <option value="reposicion">Reposiciones de Caja</option>
              </select>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openMovementModal({ type: 'ingreso' })}
                disabled={companyBoxes.length === 0}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowDownLeft className="w-4 h-4" />
                <span>Ingreso</span>
              </button>
              <button
                type="button"
                onClick={() => openMovementModal({ type: 'egreso' })}
                disabled={companyBoxes.length === 0}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-red-600/80 hover:bg-red-600 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <ArrowUpRight className="w-4 h-4" />
                <span>Egreso / Gasto</span>
              </button>
            </div>
          </div>

          {filteredMovements.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">
              No hay movimientos de caja que coincidan con el filtro seleccionado.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredMovements.map((mov) => {
                const box = companyBoxes.find((b) => b.id === mov.cashBoxId);
                const linkedEntry = mov.journalEntryId
                  ? companyEntries.find((e) => e.id === mov.journalEntryId)
                  : undefined;
                const isOutflow = mov.type === 'egreso';

                return (
                  <div
                    key={mov.id}
                    className="bg-[#161522] border border-[#29263c] rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-gray-400">{mov.date}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            mov.type === 'ingreso'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/50'
                              : mov.type === 'reposicion'
                              ? 'bg-amber-950/70 text-amber-300 border border-amber-700/50'
                              : 'bg-red-950/70 text-red-300 border border-red-700/50'
                          }`}
                        >
                          {mov.type === 'ingreso'
                            ? 'Ingreso'
                            : mov.type === 'reposicion'
                            ? 'Reposición'
                            : mov.type === 'ajuste_arqueo'
                            ? 'Ajuste Arqueo'
                            : 'Egreso'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#f5de8f]">
                          {box?.name || 'Caja'}
                        </span>
                        <span className="text-[10px] bg-[#0f0e17] border border-[#2a273e] px-2 py-0.5 rounded text-gray-300">
                          {SUPPORT_LABELS[mov.supportType] || mov.supportType}
                          {mov.supportReference ? ` #${mov.supportReference}` : ''}
                        </span>
                      </div>

                      <div className="font-semibold text-white break-words">{mov.concept}</div>

                      <div className="text-[11px] text-gray-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        {mov.counterpartyName && <span>Tercero: {mov.counterpartyName}</span>}
                        {mov.counterpartAccountCode && (
                          <span>Contrapartida: {mov.counterpartAccountName || mov.counterpartAccountCode}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap md:flex-col md:items-end justify-between gap-2 shrink-0">
                      <div className="md:text-right font-mono-numbers">
                        <div
                          className={`text-sm font-black ${
                            isOutflow ? 'text-red-400' : 'text-emerald-400'
                          }`}
                        >
                          {isOutflow ? '-' : '+'}
                          {mov.currency === 'USD' ? fmtUSD(mov.amount) : fmtVES(mov.amountVES)}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {mov.currency === 'USD'
                            ? `${fmtVES(mov.amountVES)} ${mov.bcvRateUsed ? `@ ${mov.bcvRateUsed.toFixed(2)}` : ''}`
                            : mov.amountUSD
                            ? `Ref. ${fmtUSD(mov.amountUSD)}`
                            : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {linkedEntry ? (
                          <button
                            type="button"
                            onClick={onNavigateToDiario}
                            className="px-2.5 py-1 rounded-lg bg-[#1d1c2b] hover:bg-[#2a283d] border border-[#3a3652] text-[#f5de8f] text-[10px] font-semibold flex items-center gap-1"
                            title="Ver asiento en Libro Diario"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Asiento #{linkedEntry.entryNumber}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPostMovementJournalEntry(mov)}
                            className="px-2.5 py-1 rounded-lg bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/50 text-[#f5de8f] text-[10px] font-bold flex items-center gap-1"
                          >
                            <BookOpen className="w-3 h-3" />
                            <span>Contabilizar</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setMovToDelete(mov)}
                          className="p-1.5 rounded-lg bg-[#1b1a28] hover:bg-red-950/60 text-gray-400 hover:text-red-400"
                          title="Eliminar movimiento"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ARQUEO DE CAJA */}
      {subTab === 'arqueo' && (
        <div className="space-y-5">
          <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222033] pb-3">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-[#d4af37]" />
                  <span>Herramienta de Arqueo de Caja (Físico vs. Saldo Contable)</span>
                </h3>
                <p className="text-xs text-gray-400">
                  Cuadre el efectivo físico contado por denominaciones o monto directo frente al saldo en libros y contabilice diferencias si aplica.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUseDenominationHelper(!useDenominationHelper)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1b1a28] hover:bg-[#27253a] border border-[#34314a] text-xs text-[#f5de8f] font-semibold flex items-center gap-1.5 self-start sm:self-auto"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>
                  {useDenominationHelper ? 'Cambiar a Monto Directo' : 'Usar Conteo por Billetes'}
                </span>
              </button>
            </div>

            {companyBoxes.length === 0 ? (
              <div className="text-xs text-gray-400 py-4">
                Primero cree al menos una caja en la pestaña "1. Cajas & Fondos".
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Configuration & Denominations */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                        Caja a Arquear
                      </label>
                      <select
                        value={selectedArqueoBoxId}
                        onChange={(e) => {
                          setArqueoBoxId(e.target.value);
                          setDenominationQty({});
                          setManualCountedBalance('');
                        }}
                        className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                      >
                        {companyBoxes.map((cb) => (
                          <option key={cb.id} value={cb.id}>
                            {cb.name} ({cb.currency})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                        Fecha de Arqueo
                      </label>
                      <input
                        type="date"
                        value={arqueoDate}
                        onChange={(e) => setArqueoDate(e.target.value)}
                        className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                        Responsable / Cajero
                      </label>
                      <input
                        type="text"
                        value={arqueoResponsible}
                        onChange={(e) => setArqueoResponsible(e.target.value)}
                        placeholder={selectedArqueoEnriched?.box.custodianName || 'Nombre del cajero'}
                        className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                      />
                    </div>
                  </div>

                  {useDenominationHelper ? (
                    <div className="bg-[#0d0c14] border border-[#242236] rounded-xl p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs font-bold text-gray-300">
                        <span>
                          Desglose de Billetes ({selectedArqueoEnriched?.box.currency || 'VES'})
                        </span>
                        <button
                          type="button"
                          onClick={() => setDenominationQty({})}
                          className="text-[11px] text-gray-400 hover:text-white underline"
                        >
                          Limpiar conteo
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeDenominations.map((den) => {
                          const qty = denominationQty[den.unitValue] || 0;
                          const sub = round2(den.unitValue * qty);
                          return (
                            <div
                              key={den.unitValue}
                              className="flex items-center justify-between gap-2 bg-[#141320] border border-[#27243a] rounded-lg px-2.5 py-1.5 text-xs"
                            >
                              <span className="text-gray-300 font-medium">{den.label}</span>
                              <div className="flex items-center gap-2">
                                <input
                                  type="number"
                                  min={0}
                                  value={qty || ''}
                                  onChange={(e) =>
                                    setDenominationQty((prev) => ({
                                      ...prev,
                                      [den.unitValue]: Math.max(0, parseInt(e.target.value, 10) || 0),
                                    }))
                                  }
                                  placeholder="0"
                                  className="w-16 bg-[#0b0a10] border border-[#34304d] rounded-lg px-2 py-1 text-right font-mono-numbers text-white focus:border-[#d4af37] outline-none"
                                />
                                <span className="w-24 text-right font-mono-numbers text-[11px] text-[#f5de8f]">
                                  {selectedArqueoEnriched?.box.currency === 'USD'
                                    ? fmtUSD(sub)
                                    : fmtVES(sub)}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                        Total Efectivo Físico Contado ({selectedArqueoEnriched?.box.currency || 'VES'})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={manualCountedBalance}
                        onChange={(e) => setManualCountedBalance(e.target.value)}
                        placeholder="0.00"
                        className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-base font-bold font-mono-numbers text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-400 mb-1">
                      Observaciones / Detalle de Vales Pendientes
                    </label>
                    <textarea
                      rows={2}
                      value={arqueoNotes}
                      onChange={(e) => setArqueoNotes(e.target.value)}
                      placeholder="Ej.: Efectivo verificado más vales de caja chica..."
                      className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2 text-xs text-white focus:border-[#d4af37] outline-none"
                    />
                  </div>
                </div>

                {/* Right: Live Comparison Result */}
                <div className="lg:col-span-5 flex flex-col justify-between bg-[#161522] border border-[#2c2940] rounded-2xl p-4 space-y-4">
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#d4af37]">
                      Resultado Comparativo del Arqueo
                    </div>

                    <div className="space-y-2 text-xs font-mono-numbers">
                      <div className="flex justify-between items-center py-2 border-b border-[#252338]">
                        <span className="text-gray-400 font-sans">Saldo Contable en Caja:</span>
                        <strong className="text-white text-sm">
                          {selectedArqueoEnriched?.box.currency === 'USD'
                            ? fmtUSD(arqueoBookBalance)
                            : fmtVES(arqueoBookBalance)}
                        </strong>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-[#252338]">
                        <span className="text-gray-400 font-sans">Efectivo Físico Contado:</span>
                        <strong className="text-[#f5de8f] text-sm">
                          {selectedArqueoEnriched?.box.currency === 'USD'
                            ? fmtUSD(effectiveCountedBalance)
                            : fmtVES(effectiveCountedBalance)}
                        </strong>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-gray-300 font-sans font-bold">Diferencia:</span>
                        <strong
                          className={`text-base font-black ${
                            arqueoStatus === 'cuadrado'
                              ? 'text-emerald-400'
                              : arqueoStatus === 'sobrante'
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }`}
                        >
                          {arqueoDiff > 0 ? '+' : ''}
                          {selectedArqueoEnriched?.box.currency === 'USD'
                            ? fmtUSD(arqueoDiff)
                            : fmtVES(arqueoDiff)}
                        </strong>
                      </div>
                    </div>

                    <div
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                        arqueoStatus === 'cuadrado'
                          ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-300'
                          : arqueoStatus === 'sobrante'
                          ? 'bg-amber-950/40 border-amber-500/50 text-amber-300'
                          : 'bg-red-950/40 border-red-500/50 text-red-300'
                      }`}
                    >
                      {arqueoStatus === 'cuadrado' ? (
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                      ) : arqueoStatus === 'sobrante' ? (
                        <AlertTriangle className="w-5 h-5 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 shrink-0" />
                      )}
                      <div>
                        <div className="font-bold uppercase">
                          {arqueoStatus === 'cuadrado'
                            ? 'Cuadre Exacto'
                            : arqueoStatus === 'sobrante'
                            ? 'Sobrante de Caja Detectado'
                            : 'Faltante de Caja Detectado'}
                        </div>
                        <div className="text-[11px] opacity-90">
                          {arqueoStatus === 'cuadrado'
                            ? 'El conteo físico coincide exactamente con el saldo en libros.'
                            : arqueoStatus === 'sobrante'
                            ? 'Se recomienda contabilizar ajuste a Ingresos por Sobrantes (4.2.01.02).'
                            : 'Se recomienda contabilizar ajuste a Faltantes en Arqueo (6.1.01.22).'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleSaveArqueo(false)}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold shadow hover:brightness-110 flex items-center justify-center gap-2"
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      <span>Guardar Acta de Arqueo</span>
                    </button>
                    {arqueoStatus !== 'cuadrado' && (
                      <button
                        type="button"
                        onClick={() => handleSaveArqueo(true)}
                        className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#222033] hover:bg-[#2d2a42] border border-[#d4af37]/40 text-[#f5de8f] text-xs font-bold flex items-center justify-center gap-2"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>Guardar y Contabilizar Ajuste en Diario</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Historial de Arqueos */}
          <div className="bg-[#12111b] border border-[#262438] rounded-2xl p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Historial de Arqueos de Caja</h3>
            {companyCounts.length === 0 ? (
              <p className="text-xs text-gray-400">No hay actas de arqueo registradas aún.</p>
            ) : (
              <div className="space-y-2.5">
                {companyCounts.map((cc) => (
                  <div
                    key={cc.id}
                    className="bg-[#161522] border border-[#29263c] rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-gray-400">{cc.date}</span>
                        <span className="font-bold text-white">{cc.cashBoxName}</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            cc.status === 'cuadrado'
                              ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/50'
                              : cc.status === 'sobrante'
                              ? 'bg-amber-950/70 text-amber-300 border border-amber-700/50'
                              : 'bg-red-950/70 text-red-300 border border-red-700/50'
                          }`}
                        >
                          {cc.status === 'cuadrado'
                            ? 'Cuadrado'
                            : cc.status === 'sobrante'
                            ? 'Sobrante'
                            : 'Faltante'}
                        </span>
                        {cc.adjustmentJournalEntryId && (
                          <span className="text-[10px] bg-[#1e1d2e] text-[#f5de8f] border border-[#d4af37]/30 px-2 py-0.5 rounded">
                            Ajuste Contabilizado
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-400 font-mono-numbers flex flex-wrap gap-x-4 gap-y-0.5">
                        <span>
                          Libros: {cc.currency === 'USD' ? fmtUSD(cc.bookBalance) : fmtVES(cc.bookBalance)}
                        </span>
                        <span>
                          Contado: {cc.currency === 'USD' ? fmtUSD(cc.countedBalance) : fmtVES(cc.countedBalance)}
                        </span>
                        <span
                          className={
                            cc.status === 'cuadrado'
                              ? 'text-emerald-400'
                              : cc.status === 'sobrante'
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }
                        >
                          Dif.: {cc.difference > 0 ? '+' : ''}
                          {cc.currency === 'USD' ? fmtUSD(cc.difference) : fmtVES(cc.difference)}
                        </span>
                      </div>
                      {cc.notes && <p className="text-[11px] text-gray-400">{cc.notes}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {cc.status !== 'cuadrado' && !cc.adjustmentJournalEntryId && (
                        <button
                          type="button"
                          onClick={() => onPostCashCountAdjustment(cc)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#d4af37]/20 hover:bg-[#d4af37]/30 border border-[#d4af37]/50 text-[#f5de8f] text-[11px] font-bold flex items-center gap-1"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Contabilizar Ajuste</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintableCount(cc)}
                        className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#201f30] hover:bg-[#2c2a42] border border-[#3a3754] text-white text-[11px] font-semibold flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5 text-[#d4af37]" />
                        <span>Acta PDF / Imprimir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCashCount(cc.id)}
                        className="p-2 rounded-lg bg-[#1b1a28] hover:bg-red-950/60 text-gray-400 hover:text-red-400"
                        title="Eliminar acta"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: CREAR / EDITAR CAJA */}
      {isBoxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitBox}
            className="bg-[#14131d] border border-[#d4af37]/50 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <h3 className="text-base font-bold text-[#f5de8f]">
                {editingBox ? 'Editar Caja' : 'Crear Nueva Caja'}
              </h3>
              <button
                type="button"
                onClick={() => setIsBoxModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#1e1d2b] text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-gray-400 mb-1">Nombre de la Caja *</label>
                <input
                  type="text"
                  required
                  value={boxName}
                  onChange={(e) => setBoxName(e.target.value)}
                  placeholder="Ej.: Caja Principal Sucursal Este"
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Tipo de Caja</label>
                <select
                  value={boxType}
                  onChange={(e) => handleBoxTypeChange(e.target.value as CashBoxType)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  <option value="caja_general">Caja Principal (Bs.)</option>
                  <option value="caja_chica">Caja Chica (Fondo Fijo)</option>
                  <option value="caja_divisas">Caja en Divisas (USD)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Moneda</label>
                <select
                  value={boxCurrency}
                  onChange={(e) => setBoxCurrency(e.target.value as 'VES' | 'USD')}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  <option value="VES">Bolívares (VES)</option>
                  <option value="USD">Dólares Efectivo (USD)</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-gray-400 mb-1">
                  Cuenta Contable Vinculada (Plan de Cuentas 1.1.01)
                </label>
                <select
                  value={boxAccountCode}
                  onChange={(e) => setBoxAccountCode(e.target.value)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  {cashLedgerAccounts.map((acc) => (
                    <option key={acc.code} value={acc.code}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              {boxType === 'caja_chica' && (
                <>
                  <div>
                    <label className="block text-[11px] text-gray-400 mb-1">
                      Fondo Fijo Asignado (Bs.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={boxAssignedFund}
                      onChange={(e) => setBoxAssignedFund(e.target.value)}
                      className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white font-mono-numbers focus:border-[#d4af37] outline-none min-h-[44px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-gray-400 mb-1">
                      Alerta Reposición (% disp.)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={90}
                      value={boxThresholdPct}
                      onChange={(e) => setBoxThresholdPct(e.target.value)}
                      className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white font-mono-numbers focus:border-[#d4af37] outline-none min-h-[44px]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Saldo Inicial ({boxCurrency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={boxOpeningBalance}
                  onChange={(e) => setBoxOpeningBalance(e.target.value)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white font-mono-numbers focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Custodio / Responsable
                </label>
                <input
                  type="text"
                  value={boxCustodian}
                  onChange={(e) => setBoxCustodian(e.target.value)}
                  placeholder="Ej.: Cajero Principal"
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-gray-400 mb-1">Notas</label>
                <input
                  type="text"
                  value={boxNotes}
                  onChange={(e) => setBoxNotes(e.target.value)}
                  placeholder="Observaciones operativas de esta caja..."
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setIsBoxModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold"
              >
                {editingBox ? 'Guardar Cambios' : 'Crear Caja'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: REGISTRAR MOVIMIENTO */}
      {isMovModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitMovement}
            className="bg-[#14131d] border border-[#d4af37]/50 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto p-5 space-y-4 text-xs text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <h3 className="text-base font-bold text-[#f5de8f]">
                Registrar Movimiento de Caja
              </h3>
              <button
                type="button"
                onClick={() => setIsMovModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#1e1d2b] text-gray-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Caja *</label>
                <select
                  value={movBoxId}
                  onChange={(e) => handleMovBoxChange(e.target.value)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  {companyBoxes.map((cb) => (
                    <option key={cb.id} value={cb.id}>
                      {cb.name} ({cb.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Tipo de Operación</label>
                <select
                  value={movType}
                  onChange={(e) => handleMovTypeChange(e.target.value as CashMovementType)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  <option value="ingreso">Ingreso / Cobro en Efectivo</option>
                  <option value="egreso">Egreso / Gasto Menor</option>
                  <option value="reposicion">Reposición de Caja Chica</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Fecha *</label>
                <input
                  type="date"
                  required
                  value={movDate}
                  onChange={(e) => handleMovDateChange(e.target.value)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Moneda & Tasa BCV</label>
                <div className="flex gap-2">
                  <select
                    value={movCurrency}
                    onChange={(e) => setMovCurrency(e.target.value as 'VES' | 'USD')}
                    className="bg-[#0d0c14] border border-[#2b2840] rounded-xl px-2.5 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                  >
                    <option value="VES">VES</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={movRateOverride}
                    onChange={(e) => setMovRateOverride(e.target.value)}
                    placeholder="Tasa BCV"
                    className="flex-1 bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white font-mono-numbers focus:border-[#d4af37] outline-none min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Monto ({movCurrency}) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  required
                  value={movAmount}
                  onChange={(e) => setMovAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white font-bold font-mono-numbers focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Equivalente Calculado
                </label>
                <div className="w-full bg-[#0d0c14] border border-[#222033] rounded-xl px-3 py-2.5 font-mono-numbers text-[#f5de8f] min-h-[44px] flex items-center">
                  {(() => {
                    const amt = parseFloat(movAmount) || 0;
                    const rate = parseFloat(movRateOverride) || bcvRate || 0;
                    if (amt <= 0 || rate <= 0) return '—';
                    return movCurrency === 'USD'
                      ? fmtVES(amt * rate)
                      : fmtUSD(amt / rate);
                  })()}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] text-gray-400 mb-1">Concepto / Descripción *</label>
                <input
                  type="text"
                  required
                  value={movConcept}
                  onChange={(e) => setMovConcept(e.target.value)}
                  placeholder="Ej.: Compra de insumos menores / Cobro factura contado..."
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">Tipo de Soporte</label>
                <select
                  value={movSupportType}
                  onChange={(e) => setMovSupportType(e.target.value as CashSupportType)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  {Object.entries(SUPPORT_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  N° Soporte / Vale / Factura
                </label>
                <input
                  type="text"
                  value={movSupportRef}
                  onChange={(e) => setMovSupportRef(e.target.value)}
                  placeholder="Ej.: VALE-015 / FAC-1042"
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Tercero / Beneficiario
                </label>
                <input
                  type="text"
                  value={movCounterparty}
                  onChange={(e) => setMovCounterparty(e.target.value)}
                  placeholder="Cliente, proveedor o empleado"
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                />
              </div>

              <div>
                <label className="block text-[11px] text-gray-400 mb-1">
                  Cuenta Contrapartida (Diario)
                </label>
                <select
                  value={movCounterAccountCode}
                  onChange={(e) => setMovCounterAccountCode(e.target.value)}
                  className="w-full bg-[#0d0c14] border border-[#2b2840] rounded-xl px-3 py-2.5 text-white focus:border-[#d4af37] outline-none min-h-[44px]"
                >
                  {counterpartAccounts.map((acc) => (
                    <option key={acc.code} value={acc.code}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 flex items-center gap-2 pt-1">
                <input
                  id="movPostToJournal"
                  type="checkbox"
                  checked={movPostToJournal}
                  onChange={(e) => setMovPostToJournal(e.target.checked)}
                  className="w-4 h-4 accent-[#d4af37]"
                />
                <label htmlFor="movPostToJournal" className="text-xs text-gray-200 cursor-pointer">
                  Contabilizar automáticamente asiento en el Libro Diario y Mayor
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setIsMovModalOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold"
              >
                Registrar Movimiento
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE BOX CONFIRMATION */}
      {boxToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#14131d] border border-red-500/50 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs text-white">
            <h3 className="text-base font-bold text-red-300">Eliminar Caja</h3>
            <p className="text-gray-300 leading-relaxed">
              ¿Está seguro de eliminar la caja <strong>{boxToDelete.name}</strong>? Sus asientos contables históricos permanecerán en el Libro Diario.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBoxToDelete(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteCashBox(boxToDelete.id);
                  setBoxToDelete(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE MOVEMENT CONFIRMATION */}
      {movToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#14131d] border border-red-500/50 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs text-white">
            <h3 className="text-base font-bold text-red-300">Eliminar Movimiento</h3>
            <p className="text-gray-300 leading-relaxed">
              ¿Eliminar el movimiento <strong>{movToDelete.concept}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovToDelete(null)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMovement(movToDelete.id);
                  setMovToDelete(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRINTABLE ACTA DE ARQUEO MODAL */}
      {printableCount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm print-document-modal-backdrop overflow-y-auto">
          <div className="bg-white text-black rounded-2xl w-full max-w-2xl p-6 sm:p-8 shadow-2xl space-y-5 my-auto">
            <div className="flex items-center justify-between border-b border-gray-300 pb-3 no-print">
              <span className="text-xs font-bold uppercase text-gray-500">
                Vista Previa de Impresión — Acta de Arqueo
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (onRequirePlanFeature) {
                      onRequirePlanFeature('office_and_print', () => window.print());
                      return;
                    }
                    window.print();
                  }}
                  className="px-4 py-2 rounded-lg bg-black text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir / Guardar PDF</span>
                  {!canExportOfficeAndPrint && <Lock className="w-3 h-3 text-amber-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => setPrintableCount(null)}
                  className="px-3 py-2 rounded-lg bg-gray-200 text-gray-800 text-xs font-bold"
                >
                  Cerrar
                </button>
              </div>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex justify-between items-start gap-3 border-b-2 border-black pb-3">
                <div className="flex items-start gap-3">
                  <BrandLogo
                    logoUrl={activeCompany.logoUrl}
                    size="lg"
                    alt={`Logotipo de ${activeCompany.name}`}
                    className="mt-0.5"
                  />
                  <div>
                    <h2 className="text-base font-black uppercase">{activeCompany.name}</h2>
                    <p className="font-mono">RIF: {activeCompany.rif}</p>
                    {activeCompany.address && <p className="text-gray-600">{activeCompany.address}</p>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-black uppercase text-sm">ACTA DE ARQUEO DE CAJA</div>
                  <div className="font-mono">Fecha: {printableCount.date}</div>
                  <div className="font-mono font-bold uppercase">
                    Estado: {printableCount.status.toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 bg-gray-50 border border-gray-200 p-3 rounded-lg">
                <div>
                  <strong>Caja Arqueada:</strong> {printableCount.cashBoxName}
                </div>
                <div>
                  <strong>Moneda:</strong> {printableCount.currency}
                </div>
                <div>
                  <strong>Responsable / Cajero:</strong> {printableCount.responsibleName || '—'}
                </div>
                <div>
                  <strong>Tasa BCV Ref.:</strong>{' '}
                  {printableCount.bcvRateUsed ? `Bs. ${printableCount.bcvRateUsed.toFixed(2)}` : 'N/A'}
                </div>
              </div>

              {printableCount.denominationsBreakdown && printableCount.denominationsBreakdown.length > 0 && (
                <table className="w-full border-collapse border border-gray-300 text-xs">
                  <thead>
                    <tr className="bg-gray-100">
                      <th className="border border-gray-300 p-2 text-left">Denominación</th>
                      <th className="border border-gray-300 p-2 text-right">Cantidad</th>
                      <th className="border border-gray-300 p-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {printableCount.denominationsBreakdown.map((d, idx) => (
                      <tr key={idx}>
                        <td className="border border-gray-300 p-2">{d.label}</td>
                        <td className="border border-gray-300 p-2 text-right font-mono">{d.quantity}</td>
                        <td className="border border-gray-300 p-2 text-right font-mono">
                          {printableCount.currency === 'USD'
                            ? fmtUSD(d.unitValue * d.quantity)
                            : fmtVES(d.unitValue * d.quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              <div className="border border-gray-300 rounded-lg p-3 space-y-1.5 font-mono">
                <div className="flex justify-between">
                  <span className="font-sans">Saldo Contable en Libros:</span>
                  <strong>
                    {printableCount.currency === 'USD'
                      ? fmtUSD(printableCount.bookBalance)
                      : fmtVES(printableCount.bookBalance)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans">Total Efectivo Físico Contado:</span>
                  <strong>
                    {printableCount.currency === 'USD'
                      ? fmtUSD(printableCount.countedBalance)
                      : fmtVES(printableCount.countedBalance)}
                  </strong>
                </div>
                <div className="flex justify-between border-t border-gray-300 pt-1.5 text-sm">
                  <span className="font-sans font-bold">Diferencia ({printableCount.status.toUpperCase()}):</span>
                  <strong>
                    {printableCount.difference > 0 ? '+' : ''}
                    {printableCount.currency === 'USD'
                      ? fmtUSD(printableCount.difference)
                      : fmtVES(printableCount.difference)}
                  </strong>
                </div>
              </div>

              {printableCount.notes && (
                <div className="text-gray-700">
                  <strong>Observaciones:</strong> {printableCount.notes}
                </div>
              )}

              <div className="grid grid-cols-2 gap-8 pt-10 text-center">
                <div className="border-t border-black pt-2">
                  <div className="font-bold">Firma del Cajero / Custodio</div>
                  <div className="text-gray-600">{printableCount.responsibleName || 'Responsable'}</div>
                </div>
                <div className="border-t border-black pt-2">
                  <div className="font-bold">Revisado por Administración / Contador</div>
                  <div className="text-gray-600">Sello y Fecha</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
