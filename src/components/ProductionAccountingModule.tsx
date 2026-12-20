/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Factory,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  BookOpen,
  Package,
  Users,
  Split,
  Download,
  FileSpreadsheet,
  Printer,
  AlertTriangle,
  ArrowRight,
  X,
  Search,
  ShoppingBag,
  Info,
  Calculator,
  Layers,
  TrendingUp,
  Sparkles,
  Scissors,
  ChefHat,
  Palette,
  Wrench,
  ChevronRight,
  ChevronLeft,
  Send,
  Lock,
} from 'lucide-react';
import {
  AccountCatalogItem,
  Company,
  FiscalInvoice,
  InventoryItem,
  JournalEntry,
  JournalLine,
  ProductionLaborLine,
  ProductionMaterialLine,
  ProductionOrder,
  ProductionOrderStatus,
  ProductionOverheadLine,
} from '../types/accounting';
import { StorageService } from '../services/storageService';
import { computeWeightedAverageCost } from '../utils/inventoryHelpers';
import { SALES_TELEGRAM_PHONE, SALES_TELEGRAM_URL } from '../config/plansConfig';
import { BrandLogo } from './BrandLogo';

export interface ProrationCifBridgeItem {
  id: string;
  label: string;
  percent: number;
  amountVES: number;
  amountUSD: number;
  concept: string;
  allocationBasis: string;
  exportedAt: string;
}

interface Props {
  activeCompany: Company;
  orders: ProductionOrder[];
  inventoryItems: InventoryItem[];
  invoices: FiscalInvoice[];
  journalEntries: JournalEntry[];
  bcvRate: number;
  canAccessGeneralLedger?: boolean;
  canAccessFullProduction?: boolean;
  isDemoMode?: boolean;
  onOpenPlanModal?: (tab?: 'planes' | 'pago' | 'licencia') => void;
  onSaveOrder: (order: ProductionOrder) => Promise<void> | void;
  onDeleteOrder: (id: string) => Promise<void> | void;
  onSaveJournalEntry: (entry: JournalEntry) => Promise<void> | void;
  onSaveInventoryItem: (item: InventoryItem) => Promise<void> | void;
  onNavigateToDiario?: () => void;
  onNavigateToProration?: () => void;
  onNavigateToGuide?: () => void;
  onToast?: (msg: string) => void;
}

const round2 = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
};

const round4 = (n: number): number => {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
};

const formatVES = (n: number): string =>
  `Bs. ${round2(n).toLocaleString('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatUSD = (n: number): string =>
  `$ ${round2(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const nextOrderNumberForCompany = (orders: ProductionOrder[]): string => {
  const year = new Date().getFullYear();
  let maxSeq = 0;
  orders.forEach((o) => {
    const m = String(o.orderNumber || '').match(/(\d+)$/);
    if (m) {
      const val = parseInt(m[1], 10);
      if (Number.isFinite(val) && val > maxSeq) maxSeq = val;
    }
  });
  return `OP-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
};

const recalculateOrderTotals = (
  order: ProductionOrder,
  fallbackRate: number
): ProductionOrder => {
  const rate = order.bcvRateUsed > 0 ? order.bcvRateUsed : fallbackRate > 0 ? fallbackRate : 1;

  const materials: ProductionMaterialLine[] = (order.materials || []).map((m) => {
    const qty = Math.max(0, Number(m.quantity) || 0);
    const unitCostOrigin = Math.max(0, Number(m.unitCostOrigin) || 0);
    const totalOrigin = round2(qty * unitCostOrigin);
    const unitCostVES = m.currency === 'USD' ? round2(unitCostOrigin * rate) : round2(unitCostOrigin);
    const totalCostVES = m.currency === 'USD' ? round2(totalOrigin * rate) : totalOrigin;
    const totalCostUSD = m.currency === 'USD' ? totalOrigin : rate > 0 ? round2(totalOrigin / rate) : 0;
    return {
      ...m,
      quantity: qty,
      unitCostOrigin,
      unitCostVES,
      totalCostVES,
      totalCostUSD,
    };
  });

  const labor: ProductionLaborLine[] = (order.labor || []).map((l) => {
    const hours = Math.max(0, Number(l.hours) || 0);
    const ratePerHourOrigin = Math.max(0, Number(l.ratePerHourOrigin) || 0);
    const totalOrigin = round2(hours * ratePerHourOrigin);
    const totalCostVES = l.currency === 'USD' ? round2(totalOrigin * rate) : totalOrigin;
    const totalCostUSD = l.currency === 'USD' ? totalOrigin : rate > 0 ? round2(totalOrigin / rate) : 0;
    return {
      ...l,
      hours,
      ratePerHourOrigin,
      totalCostVES,
      totalCostUSD,
    };
  });

  const overheads: ProductionOverheadLine[] = (order.overheads || []).map((o) => {
    const amountOrigin = Math.max(0, Number(o.amountOrigin) || 0);
    const totalCostVES = o.currency === 'USD' ? round2(amountOrigin * rate) : round2(amountOrigin);
    const totalCostUSD =
      o.currency === 'USD' ? round2(amountOrigin) : rate > 0 ? round2(amountOrigin / rate) : 0;
    return {
      ...o,
      amountOrigin,
      totalCostVES,
      totalCostUSD,
    };
  });

  const totalMpdVES = round2(materials.reduce((s, m) => s + m.totalCostVES, 0));
  const totalModVES = round2(labor.reduce((s, l) => s + l.totalCostVES, 0));
  const totalCifVES = round2(overheads.reduce((s, o) => s + o.totalCostVES, 0));
  const totalCostVES = round2(totalMpdVES + totalModVES + totalCifVES);
  const totalCostUSD = rate > 0 ? round2(totalCostVES / rate) : 0;

  const divisorQty =
    order.producedQuantity > 0
      ? order.producedQuantity
      : order.plannedQuantity > 0
        ? order.plannedQuantity
        : 0;

  const unitCostVES = divisorQty > 0 ? round2(totalCostVES / divisorQty) : 0;
  const unitCostUSD = divisorQty > 0 && rate > 0 ? round2(totalCostUSD / divisorQty) : 0;

  return {
    ...order,
    bcvRateUsed: rate,
    materials,
    labor,
    overheads,
    totalMpdVES,
    totalModVES,
    totalCifVES,
    totalCostVES,
    totalCostUSD,
    unitCostVES,
    unitCostUSD,
  };
};

interface WizardTemplatePreset {
  id: 'costura' | 'reposteria' | 'manualidades' | 'taller';
  label: string;
  hint: string;
  productExample: string;
  unit: string;
  qty: number;
  materials: Array<{ name: string; quantity: number; unit: string; unitCostUSD: number }>;
  labor: Array<{ roleOrWorker: string; hours: number; ratePerHourUSD: number }>;
  overheads: Array<{ concept: string; amountUSD: number }>;
}

const ENTREPRENEUR_PRESETS: WizardTemplatePreset[] = [
  {
    id: 'costura',
    label: 'Costura / Confección',
    hint: 'Camisas, uniformes, bolsos o lencería',
    productExample: 'Franela Escolar Talla M',
    unit: 'franelas',
    qty: 20,
    materials: [
      { name: 'Tela algodón / microdurazno', quantity: 22, unit: 'metros', unitCostUSD: 4.5 },
      { name: 'Hilos, etiquetas y cuello', quantity: 20, unit: 'juegos', unitCostUSD: 0.6 },
    ],
    labor: [{ roleOrWorker: 'Tu trabajo (corte y costura)', hours: 12, ratePerHourUSD: 4.0 }],
    overheads: [{ concept: 'Electricidad, agujas y empaque', amountUSD: 14 }],
  },
  {
    id: 'reposteria',
    label: 'Repostería / Comida',
    hint: 'Tortas, ponquesitos, pasapalos o viandas',
    productExample: 'Ponquesitos Decorados Caja x6',
    unit: 'cajas',
    qty: 12,
    materials: [
      { name: 'Harina, azúcar, huevos y mantequilla', quantity: 1, unit: 'lote', unitCostUSD: 18 },
      { name: 'Cajas, capacillos y cobertura', quantity: 12, unit: 'juegos', unitCostUSD: 0.85 },
    ],
    labor: [{ roleOrWorker: 'Tu trabajo (horneado y decoración)', hours: 5, ratePerHourUSD: 3.8 }],
    overheads: [{ concept: 'Gas, horno eléctrico y limpieza', amountUSD: 7 }],
  },
  {
    id: 'manualidades',
    label: 'Manualidades / Artesanal',
    hint: 'Velas, jabones, bisutería o arreglos',
    productExample: 'Velas Aromáticas en Frasco 180g',
    unit: 'velas',
    qty: 25,
    materials: [
      { name: 'Cera de soya, esencia y pabilos', quantity: 25, unit: 'dosis', unitCostUSD: 1.35 },
      { name: 'Frascos de vidrio y etiqueta', quantity: 25, unit: 'juegos', unitCostUSD: 0.9 },
    ],
    labor: [{ roleOrWorker: 'Tu trabajo (fundido y acabado)', hours: 6, ratePerHourUSD: 3.5 }],
    overheads: [{ concept: 'Electricidad y empaque protector', amountUSD: 6 }],
  },
  {
    id: 'taller',
    label: 'Lote desde cero',
    hint: 'Cualquier producto o servicio de taller',
    productExample: '',
    unit: 'unidades',
    qty: 20,
    materials: [],
    labor: [],
    overheads: [],
  },
];

export const ProductionAccountingModule: React.FC<Props> = ({
  activeCompany,
  orders,
  inventoryItems,
  invoices,
  journalEntries,
  bcvRate,
  canAccessGeneralLedger = true,
  canAccessFullProduction,
  isDemoMode = false,
  onOpenPlanModal,
  onSaveOrder,
  onDeleteOrder,
  onSaveJournalEntry,
  onSaveInventoryItem,
  onNavigateToDiario,
  onNavigateToProration,
  onNavigateToGuide,
  onToast,
}) => {
  const safeRate = bcvRate > 0 && Number.isFinite(bcvRate) ? bcvRate : 896.1225;
  const hasFullProductionAccess = Boolean(
    isDemoMode || (canAccessFullProduction !== undefined ? canAccessFullProduction : canAccessGeneralLedger)
  );

  const companyOrders = useMemo(
    () => orders.filter((o) => o.companyId === activeCompany.id),
    [orders, activeCompany.id]
  );

  const companyInventory = useMemo(
    () => inventoryItems.filter((i) => i.companyId === activeCompany.id),
    [inventoryItems, activeCompany.id]
  );

  const companySalesInvoices = useMemo(
    () => invoices.filter((i) => i.companyId === activeCompany.id && i.book === 'VENTAS'),
    [invoices, activeCompany.id]
  );

  const chartAccounts = useMemo<AccountCatalogItem[]>(() => {
    return StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType).filter(
      (a) => a.isActive !== false && a.level >= 4
    );
  }, [activeCompany.id, activeCompany.businessType]);

  const resolveAccountLabel = (code: string, fallbackName: string): string => {
    const found = chartAccounts.find((a) => a.code === code);
    return found ? `${found.code} - ${found.name}` : `${code} - ${fallbackName}`;
  };

  // List filter state
  const [statusFilter, setStatusFilter] = useState<'todas' | ProductionOrderStatus>('todas');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [activeCostTab, setActiveCostTab] = useState<'mpd' | 'mod' | 'cif'>('mpd');

  // Price & Profit Calculator state (persisted per company & order in localStorage)
  const [salePricesByOrder, setSalePricesByOrder] = useState<Record<string, { currency: 'USD' | 'VES'; price: number }>>(() => {
    try {
      const raw = localStorage.getItem(`cf_prod_pricing_v1_${activeCompany.id}`);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(`cf_prod_pricing_v1_${activeCompany.id}`);
      setSalePricesByOrder(raw ? JSON.parse(raw) : {});
    } catch {
      setSalePricesByOrder({});
    }
  }, [activeCompany.id]);

  // Create order 4-step wizard modal
  const [showNewOrderModal, setShowNewOrderModal] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardPresetId, setWizardPresetId] = useState<WizardTemplatePreset['id']>('costura');
  const [newOrderNum, setNewOrderNum] = useState('');
  const [newProductName, setNewProductName] = useState('');
  const [newProductSku, setNewProductSku] = useState('');
  const [newUnit, setNewUnit] = useState('unidades');
  const [newPlannedQty, setNewPlannedQty] = useState<number>(20);
  const [newStartDate, setNewStartDate] = useState<string>(
    () => new Date().toISOString().split('T')[0]
  );
  const [newNotes, setNewNotes] = useState('');
  const [wizardMaterials, setWizardMaterials] = useState<ProductionMaterialLine[]>([]);
  const [wizardLabor, setWizardLabor] = useState<ProductionLaborLine[]>([]);
  const [wizardOverheads, setWizardOverheads] = useState<ProductionOverheadLine[]>([]);

  // Accounting Action Modals (1. WIP, 2. Finish -> Productos Terminados, 3. Costo de Ventas)
  const [journalPreviewModal, setJournalPreviewModal] = useState<{
    mode: 'wip' | 'finish' | 'cogs';
    entry: JournalEntry;
    addToCppInventory?: boolean;
    unitsToSell?: number;
    linkedInvoiceNumber?: string;
    deductMaterialsCount?: number;
  } | null>(null);

  const [finishModalOpen, setFinishModalOpen] = useState(false);
  const [finishProducedQty, setFinishProducedQty] = useState<number>(0);
  const [finishDate, setFinishDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [finishAddToCpp, setFinishAddToCpp] = useState<boolean>(true);
  const [finishTargetAccount, setFinishTargetAccount] = useState<'1.1.03.07' | '1.1.03.01'>('1.1.03.07');

  const [cogsModalOpen, setCogsModalOpen] = useState(false);
  const [cogsUnitsToSell, setCogsUnitsToSell] = useState<number>(0);
  const [cogsDate, setCogsDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [cogsInvoiceId, setCogsInvoiceId] = useState<string>('');

  // Proration CIF Import Modal & Multi-Order CIF Split Modal
  const [showImportProrationModal, setShowImportProrationModal] = useState(false);
  const [showDistributeCifModal, setShowDistributeCifModal] = useState(false);
  const [sharedCifConcept, setSharedCifConcept] = useState(
    'Alquiler y energía eléctrica de planta de producción'
  );
  const [sharedCifCurrency, setSharedCifCurrency] = useState<'VES' | 'USD'>('USD');
  const [sharedCifAmount, setSharedCifAmount] = useState<number>(120);
  const [sharedCifBasis, setSharedCifBasis] = useState<'unidades' | 'costo_directo' | 'horas_mod'>(
    'unidades'
  );
  const [sharedCifAccount, setSharedCifAccount] = useState<string>('5.1.01.08');
  const [selectedOrderIdsForCif, setSelectedOrderIdsForCif] = useState<string[]>([]);

  // Select first order automatically when company changes
  useEffect(() => {
    if (companyOrders.length === 0) {
      setSelectedOrderId('');
      return;
    }
    if (!companyOrders.some((o) => o.id === selectedOrderId)) {
      setSelectedOrderId(companyOrders[0].id);
    }
  }, [activeCompany.id, companyOrders, selectedOrderId]);

  const filteredOrders = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return companyOrders.filter((o) => {
      const matchStatus = statusFilter === 'todas' || o.status === statusFilter;
      const matchSearch =
        !q ||
        `${o.orderNumber} ${o.productName} ${o.productSku || ''}`.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [companyOrders, statusFilter, searchTerm]);

  const selectedOrder = useMemo(
    () => companyOrders.find((o) => o.id === selectedOrderId) || null,
    [companyOrders, selectedOrderId]
  );

  // KPI metrics across company orders
  const kpis = useMemo(() => {
    const inProgress = companyOrders.filter((o) => o.status === 'en_proceso');
    const finished = companyOrders.filter((o) => o.status === 'terminada');
    const totalWipVES = round2(inProgress.reduce((s, o) => s + (o.totalCostVES || 0), 0));
    const totalFinishedVES = round2(finished.reduce((s, o) => s + (o.totalCostVES || 0), 0));
    const totalUnitsProduced = finished.reduce((s, o) => s + (o.producedQuantity || 0), 0);
    return {
      totalCount: companyOrders.length,
      inProgressCount: inProgress.length,
      finishedCount: finished.length,
      totalWipVES,
      totalFinishedVES,
      totalUnitsProduced,
    };
  }, [companyOrders]);

  // Read available CIF rows from ProrationModule (both queued bridge + active draft)
  const prorationBridgeRows = useMemo<ProrationCifBridgeItem[]>(() => {
    const items: ProrationCifBridgeItem[] = [];
    try {
      const queueRaw = localStorage.getItem(`cf_proration_to_cif_v1_${activeCompany.id}`);
      if (queueRaw) {
        const parsedQueue = JSON.parse(queueRaw);
        if (Array.isArray(parsedQueue)) {
          parsedQueue.forEach((item: any, idx: number) => {
            if (item && Number(item.amountVES) > 0) {
              items.push({
                id: item.id || `q-${idx}`,
                label: String(item.label || `Partida ${idx + 1}`),
                percent: Number(item.percent) || 0,
                amountVES: round2(Number(item.amountVES) || 0),
                amountUSD: round2(Number(item.amountUSD) || 0),
                concept: String(item.concept || 'Costo prorrateado'),
                allocationBasis: String(item.allocationBasis || 'Prorrateo'),
                exportedAt: String(item.exportedAt || ''),
              });
            }
          });
        }
      }
    } catch {
      // ignore parse error
    }

    if (items.length === 0) {
      try {
        const draftRaw = localStorage.getItem(`cf_prorrateo_draft_${activeCompany.id}`);
        if (draftRaw) {
          const parsed = JSON.parse(draftRaw);
          if (parsed && Array.isArray(parsed.rows) && Number(parsed.totalAmountInput) > 0) {
            const totalOrigin = Number(parsed.totalAmountInput) || 0;
            const isUsd = parsed.currency === 'USD';
            const method = parsed.method || 'porcentaje';
            const totalWeight = parsed.rows.reduce(
              (s: number, r: any) => s + Math.max(0, Number(r.weight) || 0),
              0
            );
            parsed.rows.forEach((r: any, idx: number) => {
              let pct = 0;
              let amtOrigin = 0;
              if (method === 'porcentaje') {
                pct = Math.max(0, Number(r.percentage) || 0);
                amtOrigin = round2((totalOrigin * pct) / 100);
              } else if (method === 'fijo') {
                amtOrigin = round2(Math.max(0, Number(r.fixedAmount) || 0));
                pct = totalOrigin > 0 ? round2((amtOrigin / totalOrigin) * 100) : 0;
              } else if (totalWeight > 0) {
                const w = Math.max(0, Number(r.weight) || 0);
                pct = round2((w / totalWeight) * 100);
                amtOrigin = round2((totalOrigin * w) / totalWeight);
              }
              const amtVES = isUsd ? round2(amtOrigin * safeRate) : amtOrigin;
              const amtUSD = isUsd ? amtOrigin : safeRate > 0 ? round2(amtOrigin / safeRate) : 0;
              if (amtVES > 0) {
                items.push({
                  id: r.id || `draft-${idx}`,
                  label: String(r.label || `Partida ${idx + 1}`),
                  percent: pct,
                  amountVES: amtVES,
                  amountUSD: amtUSD,
                  concept: String(parsed.description || 'Gasto prorrateado'),
                  allocationBasis:
                    method === 'ponderado'
                      ? `Ponderado (${parsed.weightUnit || 'Base'})`
                      : method === 'fijo'
                        ? 'Monto fijo'
                        : 'Porcentaje (%)',
                  exportedAt: '',
                });
              }
            });
          }
        }
      } catch {
        // ignore parse error
      }
    }
    return items;
  }, [activeCompany.id, safeRate, showImportProrationModal]);

  const updateSelectedOrder = (updater: (cur: ProductionOrder) => ProductionOrder) => {
    if (!selectedOrder) return;
    const updated = recalculateOrderTotals(updater(selectedOrder), safeRate);
    onSaveOrder(updated);
  };

  const updateOrderPricing = (orderId: string, price: number, currency: 'USD' | 'VES') => {
    const cleanPrice = Math.max(0, round2(price));
    setSalePricesByOrder((prev) => {
      const next = { ...prev, [orderId]: { currency, price: cleanPrice } };
      try {
        localStorage.setItem(`cf_prod_pricing_v1_${activeCompany.id}`, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  };

  const applyWizardPreset = (preset: WizardTemplatePreset) => {
    setWizardPresetId(preset.id);
    if (preset.productExample) setNewProductName(preset.productExample);
    setNewUnit(preset.unit);
    setNewPlannedQty(preset.qty);
    const seedTs = Date.now().toString(36);
    setWizardMaterials(
      preset.materials.map((m, idx) => ({
        id: `wpm-${seedTs}-${idx}`,
        name: m.name,
        unit: m.unit,
        quantity: m.quantity,
        currency: 'USD',
        unitCostOrigin: m.unitCostUSD,
        unitCostVES: round2(m.unitCostUSD * safeRate),
        totalCostVES: round2(m.quantity * m.unitCostUSD * safeRate),
        totalCostUSD: round2(m.quantity * m.unitCostUSD),
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      }))
    );
    setWizardLabor(
      preset.labor.map((l, idx) => ({
        id: `wpl-${seedTs}-${idx}`,
        roleOrWorker: l.roleOrWorker,
        hours: l.hours,
        currency: 'USD',
        ratePerHourOrigin: l.ratePerHourUSD,
        totalCostVES: round2(l.hours * l.ratePerHourUSD * safeRate),
        totalCostUSD: round2(l.hours * l.ratePerHourUSD),
        sourceAccountCode: '2.1.02.01',
      }))
    );
    setWizardOverheads(
      preset.overheads.map((o, idx) => ({
        id: `wpo-${seedTs}-${idx}`,
        concept: o.concept,
        allocationBasis: 'Estimación directa del lote',
        fromProration: false,
        currency: 'USD',
        amountOrigin: o.amountUSD,
        totalCostVES: round2(o.amountUSD * safeRate),
        totalCostUSD: round2(o.amountUSD),
        sourceAccountCode: '5.1.01.08',
      }))
    );
  };

  const openGuidedNewOrderModal = () => {
    setNewOrderNum(nextOrderNumberForCompany(companyOrders));
    setWizardStep(1);
    setWizardPresetId('taller');
    setNewProductName('');
    setNewProductSku('');
    setNewUnit('unidades');
    setNewPlannedQty(20);
    setNewStartDate(new Date().toISOString().split('T')[0]);
    setNewNotes('');
    setWizardMaterials([
      {
        id: `wpm-init-${Date.now().toString(36)}`,
        name: '',
        unit: 'unidades',
        quantity: 1,
        currency: 'USD',
        unitCostOrigin: 0,
        unitCostVES: 0,
        totalCostVES: 0,
        totalCostUSD: 0,
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      },
    ]);
    setWizardLabor([
      {
        id: `wpl-init-${Date.now().toString(36)}`,
        roleOrWorker: 'Tu trabajo / confección o elaboración',
        hours: 4,
        currency: 'USD',
        ratePerHourOrigin: 3.5,
        totalCostVES: round2(4 * 3.5 * safeRate),
        totalCostUSD: round2(4 * 3.5),
        sourceAccountCode: '2.1.02.01',
      },
    ]);
    setWizardOverheads([
      {
        id: `wpo-init-${Date.now().toString(36)}`,
        concept: 'Electricidad, gas o empaque',
        allocationBasis: 'Estimación del lote',
        fromProration: false,
        currency: 'USD',
        amountOrigin: 5,
        totalCostVES: round2(5 * safeRate),
        totalCostUSD: 5,
        sourceAccountCode: '5.1.01.08',
      },
    ]);
    setShowNewOrderModal(true);
  };

  const wizardPreviewOrder = useMemo(() => {
    const qty = Math.max(1, Number(newPlannedQty) || 1);
    const cleanedMaterials = wizardMaterials.filter(
      (m) => m.name.trim() !== '' && (m.quantity > 0 || m.unitCostOrigin > 0)
    );
    const cleanedLabor = wizardLabor.filter(
      (l) => l.roleOrWorker.trim() !== '' && l.hours > 0 && l.ratePerHourOrigin >= 0
    );
    const cleanedOverheads = wizardOverheads.filter(
      (o) => o.concept.trim() !== '' && o.amountOrigin > 0
    );
    return recalculateOrderTotals(
      {
        id: 'preview',
        companyId: activeCompany.id,
        orderNumber: newOrderNum || 'OP',
        productName: newProductName || 'Nuevo Lote',
        unitOfMeasure: newUnit || 'unidades',
        plannedQuantity: qty,
        producedQuantity: qty,
        soldQuantity: 0,
        startDate: newStartDate,
        status: 'en_proceso',
        bcvRateUsed: safeRate,
        materials: cleanedMaterials,
        labor: cleanedLabor,
        overheads: cleanedOverheads,
        totalMpdVES: 0,
        totalModVES: 0,
        totalCifVES: 0,
        totalCostVES: 0,
        totalCostUSD: 0,
        unitCostVES: 0,
        unitCostUSD: 0,
        createdAt: new Date().toISOString(),
      },
      safeRate
    );
  }, [
    activeCompany.id,
    newOrderNum,
    newProductName,
    newUnit,
    newPlannedQty,
    newStartDate,
    safeRate,
    wizardMaterials,
    wizardLabor,
    wizardOverheads,
  ]);

  // Create new production order from 4-step wizard
  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProductName.trim()) {
      setWizardStep(1);
      onToast?.('Indique en el Paso 1 qué producto o prenda va a elaborar.');
      return;
    }
    const qty = Math.max(1, Number(newPlannedQty) || 1);
    const newOrder: ProductionOrder = recalculateOrderTotals(
      {
        id: `prod-${Date.now().toString(36)}`,
        companyId: activeCompany.id,
        orderNumber: newOrderNum.trim() || nextOrderNumberForCompany(companyOrders),
        productName: newProductName.trim(),
        productSku: newProductSku.trim() || undefined,
        unitOfMeasure: newUnit.trim() || 'unidades',
        plannedQuantity: qty,
        producedQuantity: qty,
        soldQuantity: 0,
        startDate: newStartDate || new Date().toISOString().split('T')[0],
        status: 'en_proceso',
        bcvRateUsed: safeRate,
        materials: wizardMaterials.filter(
          (m) => m.name.trim() !== '' && (m.quantity > 0 || m.unitCostOrigin > 0)
        ),
        labor: wizardLabor.filter(
          (l) => l.roleOrWorker.trim() !== '' && l.hours > 0 && l.ratePerHourOrigin >= 0
        ),
        overheads: wizardOverheads.filter(
          (o) => o.concept.trim() !== '' && o.amountOrigin > 0
        ),
        totalMpdVES: 0,
        totalModVES: 0,
        totalCifVES: 0,
        totalCostVES: 0,
        totalCostUSD: 0,
        unitCostVES: 0,
        unitCostUSD: 0,
        notes: newNotes.trim() || undefined,
        isSampleData: false,
        createdAt: new Date().toISOString(),
      },
      safeRate
    );
    onSaveOrder(newOrder);
    setSelectedOrderId(newOrder.id);
    if (newOrder.unitCostUSD > 0) {
      updateOrderPricing(newOrder.id, round2(newOrder.unitCostUSD * 1.5), 'USD');
    }
    setShowNewOrderModal(false);
    setNewProductName('');
    setNewProductSku('');
    setNewNotes('');
    onToast?.(
      `Lote ${newOrder.orderNumber} creado. Costo unitario: ${formatUSD(newOrder.unitCostUSD)}.`
    );
  };

  // MPD actions
  const handleAddMaterialRow = (inventoryItem?: InventoryItem) => {
    if (!selectedOrder) return;
    const rate = selectedOrder.bcvRateUsed > 0 ? selectedOrder.bcvRateUsed : safeRate;
    const unitUSD =
      inventoryItem?.costUSD && inventoryItem.costUSD > 0
        ? inventoryItem.costUSD
        : inventoryItem && rate > 0
          ? round2(inventoryItem.weightedAverageCostVES / rate)
          : 0;

    const newLine: ProductionMaterialLine = {
      id: `pm-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      inventoryItemId: inventoryItem?.id,
      sku: inventoryItem?.sku,
      name: inventoryItem ? inventoryItem.name : 'Materia prima / insumo directo',
      unit: inventoryItem?.unit || 'unidades',
      quantity: 1,
      currency: inventoryItem ? (unitUSD > 0 ? 'USD' : 'VES') : 'USD',
      unitCostOrigin: inventoryItem
        ? unitUSD > 0
          ? unitUSD
          : round2(inventoryItem.weightedAverageCostVES)
        : 0,
      unitCostVES: inventoryItem ? round2(inventoryItem.weightedAverageCostVES) : 0,
      totalCostVES: inventoryItem ? round2(inventoryItem.weightedAverageCostVES) : 0,
      totalCostUSD: unitUSD,
      deductFromInventory: Boolean(inventoryItem),
      inventoryDeducted: false,
      sourceAccountCode: inventoryItem ? '1.1.03.01' : '1.1.03.05',
    };

    updateSelectedOrder((cur) => ({
      ...cur,
      materials: [...cur.materials, newLine],
    }));
  };

  // MOD actions
  const handleAddLaborRow = () => {
    if (!selectedOrder) return;
    const newLine: ProductionLaborLine = {
      id: `pl-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      roleOrWorker: 'Operario de Producción Directa',
      hours: 8,
      currency: 'USD',
      ratePerHourOrigin: 4,
      totalCostVES: 0,
      totalCostUSD: 0,
      sourceAccountCode: '2.1.02.01',
    };
    updateSelectedOrder((cur) => ({
      ...cur,
      labor: [...cur.labor, newLine],
    }));
  };

  // CIF actions
  const handleAddOverheadRow = () => {
    if (!selectedOrder) return;
    const newLine: ProductionOverheadLine = {
      id: `po-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      concept: 'Energía, empaque o mantenimiento indirecto',
      allocationBasis: 'Asignación directa',
      fromProration: false,
      currency: 'USD',
      amountOrigin: 0,
      totalCostVES: 0,
      totalCostUSD: 0,
      sourceAccountCode: '5.1.01.08',
    };
    updateSelectedOrder((cur) => ({
      ...cur,
      overheads: [...cur.overheads, newLine],
    }));
  };

  const handleImportProrationItemAsCif = (item: ProrationCifBridgeItem) => {
    if (!selectedOrder) return;
    const newLine: ProductionOverheadLine = {
      id: `po-pr-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
      concept: `${item.concept}: ${item.label}`,
      allocationBasis: `${item.allocationBasis} (${item.percent.toFixed(2)}%)`,
      fromProration: true,
      currency: 'VES',
      amountOrigin: round2(item.amountVES),
      totalCostVES: round2(item.amountVES),
      totalCostUSD: round2(item.amountUSD),
      sourceAccountCode: '5.1.01.08',
    };
    updateSelectedOrder((cur) => ({
      ...cur,
      overheads: [...cur.overheads, newLine],
    }));
    onToast?.(`CIF importado desde Prorrateo: ${item.label} (${formatVES(item.amountVES)}).`);
  };

  // Multi-order CIF distribution engine (exact 1-cent residual compensation)
  const cifDistributionPreview = useMemo(() => {
    const targetOrders = companyOrders.filter((o) => selectedOrderIdsForCif.includes(o.id));
    if (targetOrders.length === 0 || sharedCifAmount <= 0) return [];

    const totalTargetVES =
      sharedCifCurrency === 'USD' ? round2(sharedCifAmount * safeRate) : round2(sharedCifAmount);

    const weights = targetOrders.map((o) => {
      if (sharedCifBasis === 'unidades') {
        return Math.max(0, o.producedQuantity || o.plannedQuantity || 0);
      }
      if (sharedCifBasis === 'costo_directo') {
        return Math.max(0, (o.totalMpdVES || 0) + (o.totalModVES || 0));
      }
      return Math.max(0, (o.labor || []).reduce((s, l) => s + (l.hours || 0), 0));
    });

    const sumWeights = weights.reduce((s, w) => s + w, 0);
    const effectiveWeights = sumWeights > 0 ? weights : targetOrders.map(() => 1);
    const effectiveSum = effectiveWeights.reduce((s, w) => s + w, 0);

    const rows = targetOrders.map((order, idx) => {
      const w = effectiveWeights[idx];
      const pct = effectiveSum > 0 ? round2((w / effectiveSum) * 100) : 0;
      const amtVES = effectiveSum > 0 ? round2((totalTargetVES * w) / effectiveSum) : 0;
      return {
        order,
        weight: w,
        pct,
        amtVES,
        amtUSD: safeRate > 0 ? round2(amtVES / safeRate) : 0,
      };
    });

    const currentSumVES = round2(rows.reduce((s, r) => s + r.amtVES, 0));
    const residual = round2(totalTargetVES - currentSumVES);
    if (Math.abs(residual) > 0 && Math.abs(residual) <= 0.1 && rows.length > 0) {
      const last = rows[rows.length - 1];
      last.amtVES = round2(last.amtVES + residual);
      last.amtUSD = safeRate > 0 ? round2(last.amtVES / safeRate) : 0;
    }

    return rows;
  }, [
    companyOrders,
    selectedOrderIdsForCif,
    sharedCifAmount,
    sharedCifCurrency,
    sharedCifBasis,
    safeRate,
  ]);

  const handleApplySharedCifDistribution = () => {
    if (cifDistributionPreview.length === 0) {
      onToast?.('Seleccione al menos una orden y un monto de CIF mayor a cero.');
      return;
    }

    cifDistributionPreview.forEach((row) => {
      const newCif: ProductionOverheadLine = {
        id: `po-dist-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
        concept: `${sharedCifConcept.trim() || 'CIF Común Prorrateado'} (${row.pct.toFixed(2)}%)`,
        allocationBasis:
          sharedCifBasis === 'unidades'
            ? 'Prorrateo por Unidades'
            : sharedCifBasis === 'costo_directo'
              ? 'Prorrateo por Costo Directo (MPD+MOD)'
              : 'Prorrateo por Horas MOD',
        fromProration: true,
        currency: 'VES',
        amountOrigin: row.amtVES,
        totalCostVES: row.amtVES,
        totalCostUSD: row.amtUSD,
        sourceAccountCode: sharedCifAccount,
      };
      const updated = recalculateOrderTotals(
        {
          ...row.order,
          overheads: [...(row.order.overheads || []), newCif],
        },
        safeRate
      );
      onSaveOrder(updated);
    });

    setShowDistributeCifModal(false);
    onToast?.(
      `CIF común repartido con exactitud entre ${cifDistributionPreview.length} orden(es) de producción.`
    );
  };

  // Next sequential journal entry number
  const nextJournalEntryNumber = useMemo(() => {
    const compEntries = journalEntries.filter((e) => e.companyId === activeCompany.id);
    if (compEntries.length === 0) return 1;
    return Math.max(...compEntries.map((e) => Number(e.entryNumber) || 0)) + 1;
  }, [journalEntries, activeCompany.id]);

  // 1. Build WIP Entry (Productos en Proceso)
  const handlePrepareWipEntry = () => {
    if (!selectedOrder) return;
    if (selectedOrder.totalCostVES <= 0) {
      onToast?.('Agregue al menos un costo (MPD, MOD o CIF) mayor a Bs. 0,00 antes de contabilizar.');
      return;
    }

    const rate = selectedOrder.bcvRateUsed > 0 ? selectedOrder.bcvRateUsed : safeRate;
    const entryId = `je-prod-wip-${Date.now().toString(36)}`;
    const creditLines: JournalLine[] = [];

    // Group MPD credits by account code
    const mpdBuckets = new Map<string, number>();
    selectedOrder.materials.forEach((m) => {
      if (m.totalCostVES <= 0) return;
      const accCode =
        m.sourceAccountCode || (m.deductFromInventory ? '1.1.03.01' : '1.1.03.05');
      mpdBuckets.set(accCode, round2((mpdBuckets.get(accCode) || 0) + m.totalCostVES));
    });
    mpdBuckets.forEach((amount, code) => {
      creditLines.push({
        id: `jl-${entryId}-mpd-${code}`,
        accountCode: code,
        accountName: resolveAccountLabel(
          code,
          code === '1.1.03.01'
            ? 'Inventario de Mercancía para la Venta (CPP)'
            : 'Inventario de Materias Primas'
        ),
        debit: 0,
        credit: round2(amount),
        memo: `Consumo Materia Prima Directa — ${selectedOrder.orderNumber}`,
      });
    });

    // Group MOD credits by account code
    const modBuckets = new Map<string, number>();
    selectedOrder.labor.forEach((l) => {
      if (l.totalCostVES <= 0) return;
      const accCode = l.sourceAccountCode || '2.1.02.01';
      modBuckets.set(accCode, round2((modBuckets.get(accCode) || 0) + l.totalCostVES));
    });
    modBuckets.forEach((amount, code) => {
      creditLines.push({
        id: `jl-${entryId}-mod-${code}`,
        accountCode: code,
        accountName: resolveAccountLabel(code, 'Sueldos y Salarios por Pagar'),
        debit: 0,
        credit: round2(amount),
        memo: `Mano de Obra Directa aplicada — ${selectedOrder.orderNumber}`,
      });
    });

    // Group CIF credits by account code
    const cifBuckets = new Map<string, number>();
    selectedOrder.overheads.forEach((o) => {
      if (o.totalCostVES <= 0) return;
      const accCode = o.sourceAccountCode || '5.1.01.08';
      cifBuckets.set(accCode, round2((cifBuckets.get(accCode) || 0) + o.totalCostVES));
    });
    cifBuckets.forEach((amount, code) => {
      creditLines.push({
        id: `jl-${entryId}-cif-${code}`,
        accountCode: code,
        accountName: resolveAccountLabel(code, 'Costos Indirectos de Fabricación (CIF)'),
        debit: 0,
        credit: round2(amount),
        memo: `CIF aplicado a orden ${selectedOrder.orderNumber}`,
      });
    });

    const exactDebitTotal = round2(creditLines.reduce((s, l) => s + l.credit, 0));
    const debitLine: JournalLine = {
      id: `jl-${entryId}-wip`,
      accountCode: '1.1.03.06',
      accountName: resolveAccountLabel('1.1.03.06', 'Inventario de Productos en Proceso'),
      debit: exactDebitTotal,
      credit: 0,
      memo: `Acumulación de costos ${selectedOrder.orderNumber} (${selectedOrder.productName})`,
    };

    const entry: JournalEntry = {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: nextJournalEntryNumber,
      date: selectedOrder.startDate || new Date().toISOString().split('T')[0],
      description: `Producción en Proceso ${selectedOrder.orderNumber}: ${selectedOrder.productName}`,
      referenceDoc: selectedOrder.orderNumber,
      currencyOrigin: 'VES',
      amountVES: exactDebitTotal,
      amountUSD: rate > 0 ? round2(exactDebitTotal / rate) : 0,
      bcvRate: rate,
      bcvRateDate: selectedOrder.startDate,
      bcvRateSource: 'AUTO',
      createdAt: new Date().toISOString(),
      lines: [debitLine, ...creditLines],
    };

    const deductMaterialsCount = selectedOrder.materials.filter(
      (m) => m.deductFromInventory && m.inventoryItemId && !m.inventoryDeducted && m.quantity > 0
    ).length;

    setJournalPreviewModal({
      mode: 'wip',
      entry,
      deductMaterialsCount,
    });
  };

  // 2. Open Finish Modal -> Traslado a Productos Terminados
  const handleOpenFinishModal = () => {
    if (!selectedOrder) return;
    setFinishProducedQty(
      selectedOrder.producedQuantity > 0
        ? selectedOrder.producedQuantity
        : selectedOrder.plannedQuantity
    );
    setFinishDate(selectedOrder.completionDate || new Date().toISOString().split('T')[0]);
    setFinishAddToCpp(!selectedOrder.finishedInventoryAdded);
    setFinishTargetAccount(selectedOrder.finishedInventoryAdded ? '1.1.03.01' : '1.1.03.07');
    setFinishModalOpen(true);
  };

  const handlePrepareFinishEntry = () => {
    if (!selectedOrder) return;
    const qty = Math.max(1, Number(finishProducedQty) || 1);
    const rate = selectedOrder.bcvRateUsed > 0 ? selectedOrder.bcvRateUsed : safeRate;
    const totalVES = round2(selectedOrder.totalCostVES);
    if (totalVES <= 0) {
      onToast?.('La orden debe tener costos acumulados mayores a Bs. 0,00.');
      return;
    }

    const effectiveAccount = finishAddToCpp ? '1.1.03.01' : finishTargetAccount;
    const entryId = `je-prod-fin-${Date.now().toString(36)}`;
    const entry: JournalEntry = {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: nextJournalEntryNumber,
      date: finishDate || new Date().toISOString().split('T')[0],
      description: `Cierre de Orden ${selectedOrder.orderNumber}: Traslado a Productos Terminados (${qty} ${selectedOrder.unitOfMeasure})`,
      referenceDoc: selectedOrder.orderNumber,
      currencyOrigin: 'VES',
      amountVES: totalVES,
      amountUSD: rate > 0 ? round2(totalVES / rate) : 0,
      bcvRate: rate,
      bcvRateDate: finishDate,
      bcvRateSource: 'AUTO',
      createdAt: new Date().toISOString(),
      lines: [
        {
          id: `jl-${entryId}-1`,
          accountCode: effectiveAccount,
          accountName: resolveAccountLabel(
            effectiveAccount,
            effectiveAccount === '1.1.03.01'
              ? 'Inventario de Mercancía para la Venta (CPP)'
              : 'Inventario de Productos Terminados'
          ),
          debit: totalVES,
          credit: 0,
          memo: `Ingreso de ${qty} ${selectedOrder.unitOfMeasure} de ${selectedOrder.productName} (CU: ${formatVES(
            round2(totalVES / qty)
          )})`,
        },
        {
          id: `jl-${entryId}-2`,
          accountCode: '1.1.03.06',
          accountName: resolveAccountLabel('1.1.03.06', 'Inventario de Productos en Proceso'),
          debit: 0,
          credit: totalVES,
          memo: `Liquidación de lote en proceso ${selectedOrder.orderNumber}`,
        },
      ],
    };

    setFinishModalOpen(false);
    setJournalPreviewModal({
      mode: 'finish',
      entry,
      addToCppInventory: finishAddToCpp,
    });
  };

  // 3. Open COGS Modal -> Costo de Ventas al vender/facturar
  const handleOpenCogsModal = () => {
    if (!selectedOrder) return;
    const remaining = Math.max(0, (selectedOrder.producedQuantity || 0) - (selectedOrder.soldQuantity || 0));
    setCogsUnitsToSell(remaining);
    setCogsDate(new Date().toISOString().split('T')[0]);
    setCogsInvoiceId('');
    setCogsModalOpen(true);
  };

  const handlePrepareCogsEntry = () => {
    if (!selectedOrder) return;
    const remaining = Math.max(0, (selectedOrder.producedQuantity || 0) - (selectedOrder.soldQuantity || 0));
    const units = Math.min(remaining, Math.max(0, Number(cogsUnitsToSell) || 0));
    if (units <= 0) {
      onToast?.('Ingrese una cantidad vendida mayor a cero y dentro de las unidades disponibles.');
      return;
    }

    const rate = selectedOrder.bcvRateUsed > 0 ? selectedOrder.bcvRateUsed : safeRate;
    const totalVES = round2(selectedOrder.totalCostVES);
    const alreadySoldUnits = Math.max(0, selectedOrder.soldQuantity || 0);
    const alreadyRecognizedVES = round2(alreadySoldUnits * (selectedOrder.unitCostVES || 0));

    // Exact residual closure if selling all remaining units so zero centimos remain trapped
    const costAmountVES =
      units >= remaining
        ? Math.max(0, round2(totalVES - alreadyRecognizedVES))
        : round2(units * (selectedOrder.unitCostVES || 0));

    const linkedInv = companySalesInvoices.find((i) => i.id === cogsInvoiceId);
    const creditAccountCode = selectedOrder.finishedInventoryAdded ? '1.1.03.01' : '1.1.03.07';
    const entryId = `je-prod-cogs-${Date.now().toString(36)}`;

    const entry: JournalEntry = {
      id: entryId,
      companyId: activeCompany.id,
      entryNumber: nextJournalEntryNumber,
      date: cogsDate || new Date().toISOString().split('T')[0],
      description: `Costo de Ventas Producción ${selectedOrder.orderNumber} (${units} ${selectedOrder.unitOfMeasure})${
        linkedInv ? ` — Fact. ${linkedInv.invoiceNumber}` : ''
      }`,
      referenceDoc: linkedInv ? `Fact. ${linkedInv.invoiceNumber} / ${selectedOrder.orderNumber}` : selectedOrder.orderNumber,
      currencyOrigin: 'VES',
      amountVES: costAmountVES,
      amountUSD: rate > 0 ? round2(costAmountVES / rate) : 0,
      bcvRate: rate,
      bcvRateDate: cogsDate,
      bcvRateSource: 'AUTO',
      linkedInvoiceId: linkedInv?.id,
      paymentType: 'costo_ventas',
      createdAt: new Date().toISOString(),
      lines: [
        {
          id: `jl-${entryId}-1`,
          accountCode: '5.1.01.01',
          accountName: resolveAccountLabel('5.1.01.01', 'Costo de Mercancía Vendida'),
          debit: costAmountVES,
          credit: 0,
          memo: `Reconocimiento costo de ${units} ${selectedOrder.unitOfMeasure} vendidas (${selectedOrder.productName})`,
        },
        {
          id: `jl-${entryId}-2`,
          accountCode: creditAccountCode,
          accountName: resolveAccountLabel(
            creditAccountCode,
            creditAccountCode === '1.1.03.01'
              ? 'Inventario de Mercancía para la Venta (CPP)'
              : 'Inventario de Productos Terminados'
          ),
          debit: 0,
          credit: costAmountVES,
          memo: `Descargo de inventario terminado lote ${selectedOrder.orderNumber}`,
        },
      ],
    };

    setCogsModalOpen(false);
    setJournalPreviewModal({
      mode: 'cogs',
      entry,
      unitsToSell: units,
      linkedInvoiceNumber: linkedInv?.invoiceNumber,
    });
  };

  // Confirm & Persist Journal Entry + Inventory Sync
  const handleConfirmPostJournal = async (goToDiario: boolean) => {
    if (!journalPreviewModal || !selectedOrder) return;
    const { mode, entry, addToCppInventory, unitsToSell } = journalPreviewModal;

    const totalD = round2(entry.lines.reduce((s, l) => s + l.debit, 0));
    const totalC = round2(entry.lines.reduce((s, l) => s + l.credit, 0));
    if (Math.abs(totalD - totalC) > 0.01) {
      onToast?.('Error de cuadre contable: Débitos y Créditos deben ser iguales.');
      return;
    }

    await onSaveJournalEntry(entry);

    if (mode === 'wip') {
      // Deduct raw material stock if flagged and not yet deducted
      const updatedMaterials = selectedOrder.materials.map((m) => {
        if (m.deductFromInventory && m.inventoryItemId && !m.inventoryDeducted && m.quantity > 0) {
          const item = companyInventory.find((i) => i.id === m.inventoryItemId);
          if (item) {
            const nextStock = Math.max(0, round4(item.currentStock - m.quantity));
            onSaveInventoryItem({
              ...item,
              currentStock: nextStock,
            });
            return { ...m, inventoryDeducted: true };
          }
        }
        return m;
      });

      onSaveOrder(
        recalculateOrderTotals(
          {
            ...selectedOrder,
            materials: updatedMaterials,
            wipJournalEntryId: entry.id,
          },
          safeRate
        )
      );
      onToast?.(`Asiento de Productos en Proceso contabilizado (${selectedOrder.orderNumber}).`);
    } else if (mode === 'finish') {
      const qty = Math.max(1, Number(finishProducedQty) || selectedOrder.producedQuantity || 1);
      const updatedOrder = recalculateOrderTotals(
        {
          ...selectedOrder,
          producedQuantity: qty,
          status: 'terminada',
          completionDate: entry.date,
          finishedJournalEntryId: entry.id,
        },
        safeRate
      );

      let finishedItemId = updatedOrder.finishedInventoryItemId;
      let addedToCpp = Boolean(updatedOrder.finishedInventoryAdded);

      if (addToCppInventory && !addedToCpp) {
        const rate = updatedOrder.bcvRateUsed > 0 ? updatedOrder.bcvRateUsed : safeRate;
        const existingItem =
          companyInventory.find((i) => i.id === finishedItemId) ||
          companyInventory.find(
            (i) =>
              (updatedOrder.productSku &&
                i.sku.toLowerCase() === updatedOrder.productSku.toLowerCase()) ||
              i.name.toLowerCase() === updatedOrder.productName.toLowerCase()
          );

        if (existingItem) {
          const cppRes = computeWeightedAverageCost(
            existingItem.currentStock,
            existingItem.weightedAverageCostVES,
            qty,
            updatedOrder.unitCostVES
          );
          const updatedInv: InventoryItem = {
            ...existingItem,
            currentStock: cppRes.newStock,
            weightedAverageCostVES: cppRes.newCppVES,
            costUSD: rate > 0 ? round2(cppRes.newCppVES / rate) : existingItem.costUSD,
          };
          await onSaveInventoryItem(updatedInv);
          finishedItemId = updatedInv.id;
        } else {
          const newInvId = `inv-prod-${Date.now().toString(36)}`;
          const newInv: InventoryItem = {
            id: newInvId,
            companyId: activeCompany.id,
            sku: updatedOrder.productSku || updatedOrder.orderNumber,
            name: updatedOrder.productName,
            category: 'Producción Terminada',
            unit: updatedOrder.unitOfMeasure || 'unidades',
            currentStock: qty,
            weightedAverageCostVES: updatedOrder.unitCostVES,
            costUSD: updatedOrder.unitCostUSD,
            lastPurchasePriceUSD: updatedOrder.unitCostUSD,
            salePriceVES: round2(updatedOrder.unitCostVES * 1.35),
            salePriceUSD: round2(updatedOrder.unitCostUSD * 1.35),
            isVatExempt: false,
            vatCondition: 'general_16',
            minStockAlert: Math.max(1, Math.round(qty * 0.2)),
            isSampleData: false,
          };
          await onSaveInventoryItem(newInv);
          finishedItemId = newInvId;
        }
        addedToCpp = true;
      }

      onSaveOrder({
        ...updatedOrder,
        finishedInventoryItemId: finishedItemId,
        finishedInventoryAdded: addedToCpp,
      });
      onToast?.(`Orden ${selectedOrder.orderNumber} finalizada y trasladada a Productos Terminados.`);
    } else if (mode === 'cogs') {
      const soldDelta = Math.max(0, Number(unitsToSell) || 0);
      const nextSold = Math.min(
        selectedOrder.producedQuantity,
        (selectedOrder.soldQuantity || 0) + soldDelta
      );
      if (selectedOrder.finishedInventoryAdded && selectedOrder.finishedInventoryItemId && soldDelta > 0) {
        const invItem = companyInventory.find((i) => i.id === selectedOrder.finishedInventoryItemId);
        if (invItem) {
          await onSaveInventoryItem({
            ...invItem,
            currentStock: Math.max(0, round4(invItem.currentStock - soldDelta)),
          });
        }
      }
      onSaveOrder({
        ...selectedOrder,
        soldQuantity: nextSold,
        cogsJournalEntryIds: [...(selectedOrder.cogsJournalEntryIds || []), entry.id],
      });
      onToast?.(`Costo de Ventas reconocido por ${soldDelta} ${selectedOrder.unitOfMeasure}.`);
    }

    setJournalPreviewModal(null);
    if (goToDiario && onNavigateToDiario) {
      onNavigateToDiario();
    }
  };

  // Exports (Excel & CSV)
  const handleExportExcel = () => {
    if (!selectedOrder) return;
    if (!hasFullProductionAccess) {
      onToast?.('La exportación avanzada a Excel (.xlsx) está incluida en Plan Empresa Pro (Profesional).');
      onOpenPlanModal?.('planes');
      return;
    }
    const aoa: any[][] = [
      [activeCompany.name.toUpperCase()],
      [`RIF: ${activeCompany.rif}  |  ORDEN DE PRODUCCIÓN ${selectedOrder.orderNumber}`],
      [`Producto: ${selectedOrder.productName} (${selectedOrder.unitOfMeasure})`],
      [
        `Estado: ${
          selectedOrder.status === 'terminada' ? 'Terminada' : 'En proceso'
        }  |  Planificada: ${selectedOrder.plannedQuantity}  |  Producida: ${
          selectedOrder.producedQuantity
        }  |  Tasa BCV: Bs. ${selectedOrder.bcvRateUsed.toFixed(4)}`,
      ],
      [],
      ['Elemento', 'Detalle / Concepto', 'Cantidad / Horas', 'Costo Unit. / Tarifa', 'Total Bs.', 'Total USD'],
      ...selectedOrder.materials.map((m) => [
        'MPD - Materia Prima',
        m.name,
        `${m.quantity} ${m.unit}`,
        `${m.currency} ${m.unitCostOrigin.toFixed(2)}`,
        round2(m.totalCostVES),
        round2(m.totalCostUSD),
      ]),
      ...selectedOrder.labor.map((l) => [
        'MOD - Mano de Obra',
        l.roleOrWorker,
        `${l.hours} hrs`,
        `${l.currency} ${l.ratePerHourOrigin.toFixed(2)}/h`,
        round2(l.totalCostVES),
        round2(l.totalCostUSD),
      ]),
      ...selectedOrder.overheads.map((o) => [
        'CIF - Costo Indirecto',
        `${o.concept}${o.allocationBasis ? ` (${o.allocationBasis})` : ''}`,
        o.fromProration ? 'Prorrateado' : '1 lote',
        `${o.currency} ${o.amountOrigin.toFixed(2)}`,
        round2(o.totalCostVES),
        round2(o.totalCostUSD),
      ]),
      [],
      ['SUBTOTAL MPD', '', '', '', selectedOrder.totalMpdVES, round2(selectedOrder.totalMpdVES / selectedOrder.bcvRateUsed)],
      ['SUBTOTAL MOD', '', '', '', selectedOrder.totalModVES, round2(selectedOrder.totalModVES / selectedOrder.bcvRateUsed)],
      ['SUBTOTAL CIF', '', '', '', selectedOrder.totalCifVES, round2(selectedOrder.totalCifVES / selectedOrder.bcvRateUsed)],
      ['COSTO TOTAL DEL LOTE', '', '', '', selectedOrder.totalCostVES, selectedOrder.totalCostUSD],
      ['COSTO UNITARIO DE PRODUCCIÓN', '', `${selectedOrder.producedQuantity} ${selectedOrder.unitOfMeasure}`, '', selectedOrder.unitCostVES, selectedOrder.unitCostUSD],
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
      { wch: 24 },
      { wch: 42 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Orden_Produccion');
    XLSX.writeFile(wb, `Produccion_${selectedOrder.orderNumber}_${activeCompany.rif}.xlsx`);
    onToast?.('Hoja de costos de producción exportada a Excel (.xlsx).');
  };

  const handleExportCSV = () => {
    const headers = [
      'Orden',
      'Producto',
      'Estado',
      'Fecha_Inicio',
      'Cantidad_Producida',
      'Unidad',
      'MPD_Bs',
      'MOD_Bs',
      'CIF_Bs',
      'Costo_Total_Bs',
      'Costo_Unitario_Bs',
      'Costo_Total_USD',
      'Costo_Unitario_USD',
    ];
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      headers.join(','),
      ...companyOrders.map((o) =>
        [
          esc(o.orderNumber),
          esc(o.productName),
          esc(o.status === 'terminada' ? 'Terminada' : 'En proceso'),
          esc(o.startDate),
          o.producedQuantity,
          esc(o.unitOfMeasure),
          o.totalMpdVES.toFixed(2),
          o.totalModVES.toFixed(2),
          o.totalCifVES.toFixed(2),
          o.totalCostVES.toFixed(2),
          o.unitCostVES.toFixed(2),
          o.totalCostUSD.toFixed(2),
          o.unitCostUSD.toFixed(2),
        ].join(',')
      ),
    ];
    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Ordenes_Produccion_${activeCompany.rif}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onToast?.('Resumen de órdenes de producción descargado en CSV.');
  };

  const remainingUnitsToSell = selectedOrder
    ? Math.max(0, (selectedOrder.producedQuantity || 0) - (selectedOrder.soldQuantity || 0))
    : 0;

  const pricingCalc = useMemo(() => {
    if (!selectedOrder) return null;
    const rate = selectedOrder.bcvRateUsed > 0 ? selectedOrder.bcvRateUsed : safeRate;
    const saved = salePricesByOrder[selectedOrder.id];
    const defaultPriceUSD =
      selectedOrder.unitCostUSD > 0 ? round2(selectedOrder.unitCostUSD * 1.5) : 0;
    const currency: 'USD' | 'VES' = saved?.currency || 'USD';
    const rawPrice = saved ? saved.price : defaultPriceUSD;
    const salePriceUSD =
      currency === 'USD' ? rawPrice : rate > 0 ? round2(rawPrice / rate) : 0;
    const salePriceVES =
      currency === 'VES' ? rawPrice : round2(rawPrice * rate);

    const qty = Math.max(1, selectedOrder.producedQuantity || selectedOrder.plannedQuantity || 1);
    const unitProfitUSD = round2(salePriceUSD - selectedOrder.unitCostUSD);
    const unitProfitVES = round2(salePriceVES - selectedOrder.unitCostVES);
    const totalBatchProfitUSD = round2(unitProfitUSD * qty);
    const totalBatchProfitVES = round2(unitProfitVES * qty);
    const marginOnSalePct = salePriceVES > 0 ? round2((unitProfitVES / salePriceVES) * 100) : 0;
    const markupOnCostPct =
      selectedOrder.unitCostVES > 0 ? round2((unitProfitVES / selectedOrder.unitCostVES) * 100) : 0;
    const breakEvenUnits =
      salePriceVES > 0 && selectedOrder.totalCostVES > 0
        ? Math.ceil(selectedOrder.totalCostVES / salePriceVES)
        : 0;

    return {
      currency,
      rawPrice,
      salePriceUSD,
      salePriceVES,
      unitProfitUSD,
      unitProfitVES,
      totalBatchProfitUSD,
      totalBatchProfitVES,
      marginOnSalePct,
      markupOnCostPct,
      breakEvenUnits,
      qty,
    };
  }, [selectedOrder, salePricesByOrder, safeRate]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Print-only Corporate Header */}
      <div className="hidden print:flex items-center justify-between border-b border-gray-300 pb-3 mb-4 text-black">
        <div className="flex items-center gap-3">
          <BrandLogo logoUrl={activeCompany.logoUrl} size="md" alt={activeCompany.name} />
          <div>
            <h1 className="text-base font-bold uppercase">{activeCompany.name}</h1>
            <p className="text-xs text-gray-600">
              RIF: {activeCompany.rif} · Hoja de Costos de Producción
              {selectedOrder ? ` · ${selectedOrder.orderNumber}` : ''}
            </p>
          </div>
        </div>
        <div className="text-right text-xs">
          <div className="font-semibold">Tasa BCV Referencia</div>
          <div>Bs. {safeRate.toFixed(4)} / USD</div>
        </div>
      </div>

      {/* Header & Top Actions */}
      <div className="bg-[#12121a] border border-[#2a283d] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#252436] pb-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#d4af37]">
              Costos para Emprendedores y Talleres · Materiales + Tu Trabajo + Gastos Compartidos
            </div>
            <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
              <Factory className="w-5 h-5 text-[#d4af37]" />
              <span>Contabilidad de Producción</span>
            </h2>
            <p className="text-xs text-gray-300 max-w-2xl">
              Calcula cuánto te cuesta hacer tus prendas, tortas, manualidades o lotes paso a paso, define tu precio de venta y ganancia real, y genera los asientos contables automáticamente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onNavigateToGuide && (
              <button
                type="button"
                onClick={onNavigateToGuide}
                className="px-3 py-2 rounded-xl bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-amber-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Info className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>Cómo Calcular Costos</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedOrderIdsForCif(
                  companyOrders.filter((o) => o.status === 'en_proceso').map((o) => o.id).length > 0
                    ? companyOrders.filter((o) => o.status === 'en_proceso').map((o) => o.id)
                    : companyOrders.map((o) => o.id)
                );
                setShowDistributeCifModal(true);
              }}
              disabled={companyOrders.length === 0}
              className="px-3 py-2 rounded-xl bg-[#191826] hover:bg-[#242236] disabled:opacity-45 border border-[#d4af37]/40 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Split className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Repartir Gastos entre Lotes</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!selectedOrder}
              className="px-3 py-2 rounded-xl bg-[#17251c] hover:bg-[#203627] disabled:opacity-45 border border-emerald-600/50 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              {!hasFullProductionAccess && <Lock className="w-3 h-3 text-amber-300" />}
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={companyOrders.length === 0}
              className="px-3 py-2 rounded-xl bg-[#171928] hover:bg-[#22253a] disabled:opacity-45 border border-[#343652] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-300" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl bg-[#1c1a24] hover:bg-[#282534] border border-[#3a364d] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={openGuidedNewOrderModal}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Crear Lote Guiado</span>
            </button>
          </div>
        </div>

        {/* Plan Level Indicator Strip */}
        <div
          className={`rounded-xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-2 text-xs ${
            isDemoMode
              ? 'bg-[#191712] border-[#d4af37]/40 text-amber-200'
              : hasFullProductionAccess
                ? 'bg-[#121e19] border-emerald-500/35 text-emerald-200'
                : 'bg-[#161928] border-sky-500/40 text-sky-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 shrink-0 text-[#d4af37]" />
            {isDemoMode ? (
              <span>
                <strong>Modo Demo Abierto:</strong> Estás probando <strong>Producción Completa</strong> con lotes de costura y repostería artesanal sin restricciones.
              </span>
            ) : hasFullProductionAccess ? (
              <span>
                <strong>Producción Completa Activa:</strong> Lotes guiados, calculadora de precio, inventario CPP, Libro Diario y Excel desbloqueados.
              </span>
            ) : (
              <span>
                <strong>Producción Básica (Plan Emprendedor):</strong> Incluye asistente de lotes, costo por unidad, Prorrateo y calculadora de ganancia. Los asientos al Libro Diario y Excel están en <strong>Plan Empresa Pro</strong>.
              </span>
            )}
          </div>
          {!isDemoMode && !hasFullProductionAccess && (
            <div className="flex items-center gap-2 shrink-0">
              {onOpenPlanModal && (
                <button
                  type="button"
                  onClick={() => onOpenPlanModal('planes')}
                  className="px-3 py-1 rounded-lg bg-[#d4af37] hover:brightness-110 text-black font-bold cursor-pointer"
                >
                  Subir a Plan Empresa Pro
                </button>
              )}
              <a
                href={SALES_TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                <span>Telegram {SALES_TELEGRAM_PHONE}</span>
              </a>
            </div>
          )}
        </div>

        {/* KPI Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3.5">
            <div className="text-gray-400">Órdenes Registradas</div>
            <div className="text-lg font-bold text-white font-mono-numbers tabular-nums mt-0.5">
              {kpis.totalCount}
            </div>
            <div className="text-[11px] text-amber-300 mt-0.5">
              {kpis.inProgressCount} en proceso · {kpis.finishedCount} terminadas
            </div>
          </div>

          <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3.5">
            <div className="text-gray-400">Acumulado en Proceso (WIP)</div>
            <div className="text-base font-bold text-[#f5de8f] font-mono-numbers tabular-nums mt-0.5">
              {formatVES(kpis.totalWipVES)}
            </div>
            <div className="text-[11px] text-gray-400 font-mono-numbers tabular-nums mt-0.5">
              {formatUSD(safeRate > 0 ? kpis.totalWipVES / safeRate : 0)}
            </div>
          </div>

          <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3.5">
            <div className="text-gray-400">Lotes Terminados</div>
            <div className="text-base font-bold text-emerald-300 font-mono-numbers tabular-nums mt-0.5">
              {formatVES(kpis.totalFinishedVES)}
            </div>
            <div className="text-[11px] text-gray-400 font-mono-numbers tabular-nums mt-0.5">
              {formatUSD(safeRate > 0 ? kpis.totalFinishedVES / safeRate : 0)}
            </div>
          </div>

          <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3.5">
            <div className="text-gray-400">Unidades Terminadas / Tasa BCV</div>
            <div className="text-lg font-bold text-white font-mono-numbers tabular-nums mt-0.5">
              {kpis.totalUnitsProduced.toLocaleString('es-VE')} u.
            </div>
            <div className="text-[11px] text-gray-400 font-mono-numbers tabular-nums mt-0.5">
              Ref. BCV Bs. {safeRate.toFixed(2)} / USD
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Left Orders List + Right Order Cost Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Sidebar: Orders Selector */}
        <div className="lg:col-span-4 bg-[#12121a] border border-[#28273c] rounded-2xl p-4 space-y-3 h-fit no-print">
          <div className="flex items-center justify-between gap-2 border-b border-[#242336] pb-2.5">
            <h3 className="text-sm font-bold text-white font-serif-cpa">Órdenes / Lotes</h3>
            <div className="flex items-center gap-1 bg-[#181724] p-0.5 rounded-lg border border-[#2c2b40] text-[11px]">
              {(['todas', 'en_proceso', 'terminada'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2 py-1 rounded-md font-semibold cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#d4af37] text-black'
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {st === 'todas' ? 'Todas' : st === 'en_proceso' ? 'Proceso' : 'Terminadas'}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar orden, producto o SKU..."
              className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-gray-500 focus:outline-none"
            />
            <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-2" />
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-6 text-center text-xs text-gray-400 border border-dashed border-[#2c2b40] rounded-xl space-y-2">
              <p>No hay órdenes de producción para este filtro.</p>
              <button
                type="button"
                onClick={openGuidedNewOrderModal}
                className="px-3 py-1.5 rounded-lg bg-[#221d10] border border-[#d4af37]/45 text-[#f5de8f] font-semibold cursor-pointer"
              >
                Crear Primer Lote Guiado
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
              {filteredOrders.map((order) => {
                const isSelected = order.id === selectedOrder?.id;
                const isFinished = order.status === 'terminada';
                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-[#1c1a14] border-[#d4af37]'
                        : 'bg-[#161522] border-[#29283d] hover:border-[#454363]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold font-mono-numbers text-[#f5de8f]">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${
                          isFinished
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-600/40'
                            : 'bg-amber-950/60 text-amber-200 border border-amber-600/40'
                        }`}
                      >
                        {isFinished ? 'Terminada' : 'En proceso'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-white line-clamp-1">
                      {order.productName}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono-numbers tabular-nums">
                      <span>
                        {order.producedQuantity} {order.unitOfMeasure} · {order.startDate}
                      </span>
                      <span className="text-white font-semibold">{formatVES(order.totalCostVES)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-gray-400">
                      <span>CU: {formatVES(order.unitCostVES)} / u</span>
                      <span className="text-emerald-300">
                        {order.wipJournalEntryId ? 'WIP ✓' : 'Sin asiento WIP'} ·{' '}
                        {order.finishedJournalEntryId ? 'PT ✓' : 'Sin traslado'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Workspace: Selected Production Order Detail */}
        <div className="lg:col-span-8 space-y-5">
          {!selectedOrder ? (
            <div className="bg-[#12121a] border border-[#28273c] rounded-2xl p-10 text-center space-y-3">
              <Factory className="w-10 h-10 text-[#d4af37] mx-auto opacity-80" />
              <h3 className="text-base font-bold text-white font-serif-cpa">
                Selecciona o crea una Orden de Producción
              </h3>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                Registra Materia Prima Directa, Mano de Obra Directa y CIF para calcular el costo unitario exacto y generar los asientos contables en tu Libro Diario.
              </p>
            </div>
          ) : (
            <>
              {/* Order Header & Parameters */}
              <div className="bg-[#12121a] border border-[#28273c] rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#242336] pb-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold font-mono-numbers text-[#d4af37]">
                        {selectedOrder.orderNumber}
                      </span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-md font-semibold ${
                          selectedOrder.status === 'terminada'
                            ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-600/40'
                            : 'bg-amber-950/60 text-amber-200 border border-amber-600/40'
                        }`}
                      >
                        {selectedOrder.status === 'terminada' ? 'Terminada' : 'En proceso'}
                      </span>
                      {selectedOrder.isSampleData && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#1f1d2e] text-amber-200 border border-[#3a3652]">
                          Ejemplo Demo
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-white font-serif-cpa mt-1">
                      {selectedOrder.productName}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onDeleteOrder(selectedOrder.id);
                      onToast?.(`Orden ${selectedOrder.orderNumber} eliminada.`);
                    }}
                    className="p-2 rounded-lg bg-[#1b161b] hover:bg-red-950/50 border border-[#332632] text-gray-400 hover:text-red-300 cursor-pointer no-print"
                    title="Eliminar orden"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Editable Order Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="block text-gray-400 mb-1">Producto a Fabricar</label>
                    <input
                      type="text"
                      value={selectedOrder.productName}
                      onChange={(e) =>
                        updateSelectedOrder((cur) => ({ ...cur, productName: e.target.value }))
                      }
                      className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl px-2.5 py-1.5 text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Cant. Producida</label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={selectedOrder.producedQuantity}
                      onChange={(e) =>
                        updateSelectedOrder((cur) => ({
                          ...cur,
                          producedQuantity: Math.max(0, parseFloat(e.target.value) || 0),
                        }))
                      }
                      className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl px-2.5 py-1.5 text-[#f5de8f] font-bold font-mono-numbers tabular-nums focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Unidad</label>
                    <input
                      type="text"
                      value={selectedOrder.unitOfMeasure}
                      onChange={(e) =>
                        updateSelectedOrder((cur) => ({ ...cur, unitOfMeasure: e.target.value }))
                      }
                      className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl px-2.5 py-1.5 text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Estado</label>
                    <select
                      value={selectedOrder.status}
                      onChange={(e) =>
                        updateSelectedOrder((cur) => ({
                          ...cur,
                          status: e.target.value as ProductionOrderStatus,
                          completionDate:
                            e.target.value === 'terminada'
                              ? cur.completionDate || new Date().toISOString().split('T')[0]
                              : undefined,
                        }))
                      }
                      className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl px-2 py-1.5 text-white focus:outline-none"
                    >
                      <option value="en_proceso">En proceso</option>
                      <option value="terminada">Terminada</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Tasa BCV Orden</label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={selectedOrder.bcvRateUsed}
                      onChange={(e) =>
                        updateSelectedOrder((cur) => ({
                          ...cur,
                          bcvRateUsed: Math.max(1, parseFloat(e.target.value) || safeRate),
                        }))
                      }
                      className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl px-2.5 py-1.5 text-white font-mono-numbers tabular-nums focus:outline-none"
                    />
                  </div>
                </div>

                {/* Cost Summary & Unit Cost Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-[#242336] text-xs font-mono-numbers tabular-nums">
                  <div className="bg-[#161522] border border-[#29283d] rounded-xl p-2.5">
                    <span className="text-[11px] text-gray-400 font-sans block">
                      Materiales Directos
                    </span>
                    <span className="font-bold text-white">{formatVES(selectedOrder.totalMpdVES)}</span>
                    <span className="text-[10px] text-gray-400 block">
                      {formatUSD(selectedOrder.bcvRateUsed > 0 ? selectedOrder.totalMpdVES / selectedOrder.bcvRateUsed : 0)}
                    </span>
                  </div>
                  <div className="bg-[#161522] border border-[#29283d] rounded-xl p-2.5">
                    <span className="text-[11px] text-gray-400 font-sans block">
                      Tu Trabajo (MOD)
                    </span>
                    <span className="font-bold text-white">{formatVES(selectedOrder.totalModVES)}</span>
                    <span className="text-[10px] text-gray-400 block">
                      {formatUSD(selectedOrder.bcvRateUsed > 0 ? selectedOrder.totalModVES / selectedOrder.bcvRateUsed : 0)}
                    </span>
                  </div>
                  <div className="bg-[#161522] border border-[#29283d] rounded-xl p-2.5">
                    <span className="text-[11px] text-gray-400 font-sans block">
                      Gastos Compartidos
                    </span>
                    <span className="font-bold text-white">{formatVES(selectedOrder.totalCifVES)}</span>
                    <span className="text-[10px] text-gray-400 block">
                      {formatUSD(selectedOrder.bcvRateUsed > 0 ? selectedOrder.totalCifVES / selectedOrder.bcvRateUsed : 0)}
                    </span>
                  </div>
                  <div className="bg-[#1c1912] border border-[#d4af37]/45 rounded-xl p-2.5">
                    <span className="text-[11px] text-amber-200 font-sans block">
                      Costo Total del Lote
                    </span>
                    <span className="font-bold text-[#f5de8f]">
                      {formatVES(selectedOrder.totalCostVES)}
                    </span>
                    <span className="text-[10px] text-gray-300 block">
                      {formatUSD(selectedOrder.totalCostUSD)}
                    </span>
                  </div>
                  <div className="bg-[#142019] border border-emerald-500/40 rounded-xl p-2.5">
                    <span className="text-[11px] text-emerald-300 font-sans block">
                      Costo por Unidad ({selectedOrder.producedQuantity} u.)
                    </span>
                    <span className="font-bold text-emerald-300">
                      {formatVES(selectedOrder.unitCostVES)}
                    </span>
                    <span className="text-[10px] text-gray-300 block">
                      {formatUSD(selectedOrder.unitCostUSD)} / {selectedOrder.unitOfMeasure}
                    </span>
                  </div>
                </div>
              </div>

              {/* Quick Price & Profit Calculator for Entrepreneurs */}
              {pricingCalc && (
                <div className="bg-[#12121a] border border-emerald-500/35 rounded-2xl p-5 space-y-4 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#242336] pb-3">
                    <div>
                      <h4 className="text-sm font-bold text-emerald-300 font-serif-cpa flex items-center gap-2">
                        <TrendingUp className="w-4 h-4 text-emerald-400" />
                        <span>Calculadora Rápida de Precio y Ganancia</span>
                      </h4>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        Define a cuánto quieres vender cada {selectedOrder.unitOfMeasure.replace(/s$/, '') || 'unidad'} y mira al instante tu ganancia real y cuántas unidades necesitas vender para recuperar tu inversión.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="text-gray-400 mr-1">Margen rápido:</span>
                      {[30, 50, 80, 100].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => {
                            if (pricingCalc.currency === 'USD') {
                              updateOrderPricing(
                                selectedOrder.id,
                                round2(selectedOrder.unitCostUSD * (1 + pct / 100)),
                                'USD'
                              );
                            } else {
                              updateOrderPricing(
                                selectedOrder.id,
                                round2(selectedOrder.unitCostVES * (1 + pct / 100)),
                                'VES'
                              );
                            }
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#191826] hover:bg-[#26243a] border border-[#32304d] text-amber-200 font-semibold cursor-pointer"
                        >
                          +{pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3 space-y-1.5">
                      <label className="block text-[11px] text-gray-400">
                        Tu Precio de Venta por Unidad
                      </label>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={pricingCalc.currency}
                          onChange={(e) => {
                            const nextCurr = e.target.value as 'USD' | 'VES';
                            const converted =
                              nextCurr === 'USD'
                                ? pricingCalc.salePriceUSD
                                : pricingCalc.salePriceVES;
                            updateOrderPricing(selectedOrder.id, converted, nextCurr);
                          }}
                          className="bg-[#0c0c12] border border-[#312f48] rounded-lg px-2 py-1.5 text-amber-200 font-semibold focus:outline-none"
                        >
                          <option value="USD">USD</option>
                          <option value="VES">Bs.</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={pricingCalc.rawPrice}
                          onChange={(e) =>
                            updateOrderPricing(
                              selectedOrder.id,
                              parseFloat(e.target.value) || 0,
                              pricingCalc.currency
                            )
                          }
                          className="w-full bg-[#0c0c12] border border-emerald-500/45 focus:border-emerald-400 rounded-lg px-2.5 py-1.5 text-white font-bold font-mono-numbers tabular-nums text-right focus:outline-none"
                        />
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono-numbers tabular-nums">
                        Equiv: {pricingCalc.currency === 'USD' ? formatVES(pricingCalc.salePriceVES) : formatUSD(pricingCalc.salePriceUSD)}
                      </div>
                    </div>

                    <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3 font-mono-numbers tabular-nums">
                      <span className="text-[11px] text-gray-400 font-sans block">
                        Ganancia por Unidad
                      </span>
                      <span
                        className={`text-base font-bold block mt-1 ${
                          pricingCalc.unitProfitVES > 0 ? 'text-emerald-300' : 'text-red-300'
                        }`}
                      >
                        {formatUSD(pricingCalc.unitProfitUSD)}
                      </span>
                      <span className="text-[11px] text-gray-300 block">
                        {formatVES(pricingCalc.unitProfitVES)}
                      </span>
                      <span className="text-[10px] text-amber-200 block mt-0.5 font-sans">
                        Margen sobre venta: {pricingCalc.marginOnSalePct.toFixed(1)}% · Sobre costo: +{pricingCalc.markupOnCostPct.toFixed(1)}%
                      </span>
                    </div>

                    <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3 font-mono-numbers tabular-nums">
                      <span className="text-[11px] text-gray-400 font-sans block">
                        Ganancia Total del Lote ({pricingCalc.qty} u.)
                      </span>
                      <span
                        className={`text-base font-bold block mt-1 ${
                          pricingCalc.totalBatchProfitVES > 0 ? 'text-[#f5de8f]' : 'text-red-300'
                        }`}
                      >
                        {formatUSD(pricingCalc.totalBatchProfitUSD)}
                      </span>
                      <span className="text-[11px] text-gray-300 block">
                        {formatVES(pricingCalc.totalBatchProfitVES)}
                      </span>
                      <span className="text-[10px] text-gray-400 block mt-0.5 font-sans">
                        Venta total estimada: {formatUSD(pricingCalc.salePriceUSD * pricingCalc.qty)}
                      </span>
                    </div>

                    <div className="bg-[#161522] border border-[#2a293f] rounded-xl p-3 font-mono-numbers tabular-nums">
                      <span className="text-[11px] text-gray-400 font-sans block">
                        Punto de Equilibrio del Lote
                      </span>
                      <span className="text-base font-bold text-white block mt-1">
                        {pricingCalc.breakEvenUnits > 0
                          ? `${pricingCalc.breakEvenUnits} ${selectedOrder.unitOfMeasure}`
                          : '—'}
                      </span>
                      <span className="text-[10px] text-gray-300 font-sans leading-snug block mt-1">
                        {pricingCalc.breakEvenUnits > 0 && pricingCalc.breakEvenUnits <= pricingCalc.qty
                          ? `Vendiendo ${pricingCalc.breakEvenUnits} recuperas todo lo invertido; el resto es ganancia neta.`
                          : pricingCalc.breakEvenUnits > pricingCalc.qty
                            ? 'Con este precio no alcanzas a cubrir el lote completo.'
                            : 'Agrega costos y precio para calcular.'}
                      </span>
                    </div>
                  </div>

                  {selectedOrder.unitCostVES > 0 && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                        pricingCalc.unitProfitVES <= 0
                          ? 'bg-red-950/35 border-red-500/45 text-red-200'
                          : pricingCalc.marginOnSalePct < 20
                            ? 'bg-amber-950/35 border-amber-500/45 text-amber-200'
                            : 'bg-emerald-950/30 border-emerald-500/40 text-emerald-200'
                      }`}
                    >
                      {pricingCalc.unitProfitVES <= 0 ? (
                        <>
                          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                          <span>
                            <strong>Atención:</strong> El precio de venta está por debajo o igual a tu costo unitario ({formatUSD(selectedOrder.unitCostUSD)}). Súbelo para no perder dinero.
                          </span>
                        </>
                      ) : pricingCalc.marginOnSalePct < 20 ? (
                        <>
                          <Info className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>
                            <strong>Margen ajustado ({pricingCalc.marginOnSalePct.toFixed(1)}%):</strong> Cubres tus costos y ganas {formatUSD(pricingCalc.unitProfitUSD)} por unidad, pero queda poco colchón para descuentos o reposición.
                          </span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            <strong>Buen margen ({pricingCalc.marginOnSalePct.toFixed(1)}%):</strong> Ganas {formatUSD(pricingCalc.unitProfitUSD)} por cada unidad y {formatUSD(pricingCalc.totalBatchProfitUSD)} al vender todo el lote.
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* 3 Cost Elements Tabs: MPD / MOD / CIF */}
              <div className="bg-[#12121a] border border-[#28273c] rounded-2xl overflow-hidden">
                <div className="px-5 py-3 border-b border-[#252438] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-[#181724] rounded-xl border border-[#2c2b40]">
                    <button
                      type="button"
                      onClick={() => setActiveCostTab('mpd')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        activeCostTab === 'mpd'
                          ? 'bg-[#d4af37] text-black font-bold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>1. Materiales Directos ({selectedOrder.materials.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCostTab('mod')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        activeCostTab === 'mod'
                          ? 'bg-[#d4af37] text-black font-bold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>2. Tu Trabajo / Mano de Obra ({selectedOrder.labor.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCostTab('cif')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        activeCostTab === 'cif'
                          ? 'bg-[#d4af37] text-black font-bold'
                          : 'text-gray-400 hover:text-white'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>3. Gastos Compartidos / CIF ({selectedOrder.overheads.length})</span>
                    </button>
                  </div>

                  {/* Contextual Add Buttons */}
                  <div className="flex flex-wrap items-center gap-2 no-print">
                    {activeCostTab === 'mpd' && (
                      <>
                        {companyInventory.length > 0 && (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const inv = companyInventory.find((i) => i.id === e.target.value);
                              if (inv) handleAddMaterialRow(inv);
                              e.target.value = '';
                            }}
                            className="bg-[#181724] border border-[#3a3854] rounded-lg px-2.5 py-1.5 text-xs text-amber-200 focus:outline-none cursor-pointer"
                          >
                            <option value="" disabled>
                              + Tomar de Inventario (CPP)...
                            </option>
                            {companyInventory.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.sku} - {item.name} (Stock: {item.currentStock} {item.unit})
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAddMaterialRow()}
                          className="px-3 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/45 text-[#f5de8f] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Material Manual</span>
                        </button>
                      </>
                    )}

                    {activeCostTab === 'mod' && (
                      <button
                        type="button"
                        onClick={handleAddLaborRow}
                        className="px-3 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/45 text-[#f5de8f] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar Mano de Obra</span>
                      </button>
                    )}

                    {activeCostTab === 'cif' && (
                      <>
                        <button
                          type="button"
                          onClick={() => setShowImportProrationModal(true)}
                          className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#d4af37]/45 text-amber-200 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Split className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Traer desde Prorrateo</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleAddOverheadRow}
                          className="px-3 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/45 text-[#f5de8f] text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Agregar CIF</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Tab 1: MPD */}
                {activeCostTab === 'mpd' && (
                  <div className="p-4 overflow-x-auto">
                    {selectedOrder.materials.length === 0 ? (
                      <div className="py-8 text-center text-xs text-gray-400">
                        Sin materia prima registrada. Selecciona un insumo de tu Inventario CPP o agrega uno manual.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#252438] text-gray-400">
                            <th className="py-2 px-2">Material / Insumo</th>
                            <th className="py-2 px-2 w-24">Cant.</th>
                            <th className="py-2 px-2 w-24">Unidad</th>
                            <th className="py-2 px-2 w-20">Moneda</th>
                            <th className="py-2 px-2 w-28">Costo Unit.</th>
                            <th className="py-2 px-2 w-32 text-right">Subtotal (Bs.)</th>
                            <th className="py-2 px-2 w-32 text-center">Inventario</th>
                            <th className="py-2 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1f1e30]">
                          {selectedOrder.materials.map((mat) => (
                            <tr key={mat.id} className="hover:bg-[#171624]">
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={mat.name}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.map((m) =>
                                        m.id === mat.id ? { ...m, name: e.target.value } : m
                                      ),
                                    }))
                                  }
                                  className="w-full min-w-[170px] bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={mat.quantity}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.map((m) =>
                                        m.id === mat.id
                                          ? { ...m, quantity: Math.max(0, parseFloat(e.target.value) || 0) }
                                          : m
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white font-mono-numbers tabular-nums text-right focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={mat.unit}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.map((m) =>
                                        m.id === mat.id ? { ...m, unit: e.target.value } : m
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-gray-200 focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={mat.currency}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.map((m) =>
                                        m.id === mat.id
                                          ? { ...m, currency: e.target.value as 'VES' | 'USD' }
                                          : m
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1.5 py-1 text-amber-200 focus:outline-none"
                                >
                                  <option value="USD">USD</option>
                                  <option value="VES">Bs.</option>
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={mat.unitCostOrigin}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.map((m) =>
                                        m.id === mat.id
                                          ? {
                                              ...m,
                                              unitCostOrigin: Math.max(0, parseFloat(e.target.value) || 0),
                                            }
                                          : m
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white font-mono-numbers tabular-nums text-right focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2 text-right font-mono-numbers tabular-nums">
                                <div className="font-semibold text-[#f5de8f]">
                                  {formatVES(mat.totalCostVES)}
                                </div>
                                <div className="text-[10px] text-gray-400">
                                  {formatUSD(mat.totalCostUSD)}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-center">
                                {mat.inventoryItemId ? (
                                  mat.inventoryDeducted ? (
                                    <span className="text-[10px] text-emerald-300 font-semibold">
                                      Descontado ✓
                                    </span>
                                  ) : (
                                    <label className="inline-flex items-center gap-1 text-[11px] text-gray-300 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={mat.deductFromInventory}
                                        onChange={(e) =>
                                          updateSelectedOrder((cur) => ({
                                            ...cur,
                                            materials: cur.materials.map((m) =>
                                              m.id === mat.id
                                                ? {
                                                    ...m,
                                                    deductFromInventory: e.target.checked,
                                                    sourceAccountCode: e.target.checked
                                                      ? '1.1.03.01'
                                                      : '1.1.03.05',
                                                  }
                                                : m
                                            ),
                                          }))
                                        }
                                        className="accent-[#d4af37]"
                                      />
                                      <span>Descontar</span>
                                    </label>
                                  )
                                ) : (
                                  <span className="text-[10px] text-gray-500">Manual</span>
                                )}
                              </td>
                              <td className="py-2 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      materials: cur.materials.filter((m) => m.id !== mat.id),
                                    }))
                                  }
                                  className="text-gray-500 hover:text-red-400 cursor-pointer"
                                  title="Quitar línea"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {/* Tab 2: MOD */}
                {activeCostTab === 'mod' && (
                  <div className="p-4 overflow-x-auto">
                    {selectedOrder.labor.length === 0 ? (
                      <div className="py-8 text-center text-xs text-gray-400">
                        Sin mano de obra directa registrada en esta orden.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#252438] text-gray-400">
                            <th className="py-2 px-2">Trabajador / Cargo Directo</th>
                            <th className="py-2 px-2 w-24">Horas</th>
                            <th className="py-2 px-2 w-20">Moneda</th>
                            <th className="py-2 px-2 w-28">Tarifa / Hora</th>
                            <th className="py-2 px-2 w-44">Cuenta Contrapartida</th>
                            <th className="py-2 px-2 w-32 text-right">Total (Bs.)</th>
                            <th className="py-2 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1f1e30]">
                          {selectedOrder.labor.map((lab) => (
                            <tr key={lab.id} className="hover:bg-[#171624]">
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={lab.roleOrWorker}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.map((l) =>
                                        l.id === lab.id ? { ...l, roleOrWorker: e.target.value } : l
                                      ),
                                    }))
                                  }
                                  className="w-full min-w-[170px] bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.25"
                                  value={lab.hours}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.map((l) =>
                                        l.id === lab.id
                                          ? { ...l, hours: Math.max(0, parseFloat(e.target.value) || 0) }
                                          : l
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white font-mono-numbers tabular-nums text-right focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={lab.currency}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.map((l) =>
                                        l.id === lab.id
                                          ? { ...l, currency: e.target.value as 'VES' | 'USD' }
                                          : l
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1.5 py-1 text-amber-200 focus:outline-none"
                                >
                                  <option value="USD">USD</option>
                                  <option value="VES">Bs.</option>
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={lab.ratePerHourOrigin}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.map((l) =>
                                        l.id === lab.id
                                          ? {
                                              ...l,
                                              ratePerHourOrigin: Math.max(0, parseFloat(e.target.value) || 0),
                                            }
                                          : l
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white font-mono-numbers tabular-nums text-right focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={lab.sourceAccountCode || '2.1.02.01'}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.map((l) =>
                                        l.id === lab.id ? { ...l, sourceAccountCode: e.target.value } : l
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-gray-200 focus:outline-none"
                                >
                                  <option value="2.1.02.01">2.1.02.01 - Sueldos por Pagar</option>
                                  <option value="5.1.01.07">5.1.01.07 - MOD Aplicada</option>
                                  <option value="1.1.01.03">1.1.01.03 - Banco Banesco</option>
                                  <option value="1.1.01.01">1.1.01.01 - Caja Principal</option>
                                </select>
                              </td>
                              <td className="py-2 px-2 text-right font-mono-numbers tabular-nums">
                                <div className="font-semibold text-[#f5de8f]">
                                  {formatVES(lab.totalCostVES)}
                                </div>
                                <div className="text-[10px] text-gray-400">
                                  {formatUSD(lab.totalCostUSD)}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      labor: cur.labor.filter((l) => l.id !== lab.id),
                                    }))
                                  }
                                  className="text-gray-500 hover:text-red-400 cursor-pointer"
                                  title="Quitar línea"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                {/* Tab 3: CIF */}
                {activeCostTab === 'cif' && (
                  <div className="p-4 space-y-3 overflow-x-auto">
                    {selectedOrder.overheads.length === 0 ? (
                      <div className="py-8 text-center text-xs text-gray-400">
                        Sin Costos Indirectos de Fabricación (CIF). Puedes agregarlos directamente o traerlos desde el módulo de Prorrateo.
                      </div>
                    ) : (
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#252438] text-gray-400">
                            <th className="py-2 px-2">Concepto CIF</th>
                            <th className="py-2 px-2 w-40">Base / Criterio</th>
                            <th className="py-2 px-2 w-20">Moneda</th>
                            <th className="py-2 px-2 w-28">Monto</th>
                            <th className="py-2 px-2 w-44">Cuenta Contrapartida</th>
                            <th className="py-2 px-2 w-32 text-right">Total (Bs.)</th>
                            <th className="py-2 px-2 w-10"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1f1e30]">
                          {selectedOrder.overheads.map((ov) => (
                            <tr key={ov.id} className="hover:bg-[#171624]">
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={ov.concept}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.map((o) =>
                                        o.id === ov.id ? { ...o, concept: e.target.value } : o
                                      ),
                                    }))
                                  }
                                  className="w-full min-w-[170px] bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="text"
                                  value={ov.allocationBasis || ''}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.map((o) =>
                                        o.id === ov.id ? { ...o, allocationBasis: e.target.value } : o
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-gray-300 focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={ov.currency}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.map((o) =>
                                        o.id === ov.id
                                          ? { ...o, currency: e.target.value as 'VES' | 'USD' }
                                          : o
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1.5 py-1 text-amber-200 focus:outline-none"
                                >
                                  <option value="USD">USD</option>
                                  <option value="VES">Bs.</option>
                                </select>
                              </td>
                              <td className="py-2 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={ov.amountOrigin}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.map((o) =>
                                        o.id === ov.id
                                          ? {
                                              ...o,
                                              amountOrigin: Math.max(0, parseFloat(e.target.value) || 0),
                                            }
                                          : o
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-white font-mono-numbers tabular-nums text-right focus:outline-none focus:border-[#d4af37]"
                                />
                              </td>
                              <td className="py-2 px-2">
                                <select
                                  value={ov.sourceAccountCode || '5.1.01.08'}
                                  onChange={(e) =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.map((o) =>
                                        o.id === ov.id ? { ...o, sourceAccountCode: e.target.value } : o
                                      ),
                                    }))
                                  }
                                  className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1 text-gray-200 focus:outline-none"
                                >
                                  <option value="5.1.01.08">5.1.01.08 - CIF Aplicados</option>
                                  <option value="2.1.01.01">2.1.01.01 - Proveedores por Pagar</option>
                                  <option value="1.1.01.03">1.1.01.03 - Banco Banesco</option>
                                </select>
                              </td>
                              <td className="py-2 px-2 text-right font-mono-numbers tabular-nums">
                                <div className="font-semibold text-[#f5de8f]">
                                  {formatVES(ov.totalCostVES)}
                                </div>
                                <div className="text-[10px] text-gray-400">
                                  {formatUSD(ov.totalCostUSD)}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSelectedOrder((cur) => ({
                                      ...cur,
                                      overheads: cur.overheads.filter((o) => o.id !== ov.id),
                                    }))
                                  }
                                  className="text-gray-500 hover:text-red-400 cursor-pointer"
                                  title="Quitar línea"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </div>

              {/* Accounting Workflow Bar: WIP -> Productos Terminados -> Costo de Ventas */}
              <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-5 space-y-4 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#242336] pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#f5de8f] font-serif-cpa flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#d4af37]" />
                      <span>Contabilidad Automática en el Libro Diario (Partida Doble)</span>
                    </h4>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Sin que tengas que saber contabilidad, estos 3 botones llevan tus lotes desde Producción en Proceso hasta Inventario Terminado y Costo de Ventas con cuadre exacto.
                    </p>
                  </div>
                  {!hasFullProductionAccess && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-amber-300">
                        El envío al Libro Diario requiere Plan Empresa Pro (Profesional).
                      </span>
                      {onOpenPlanModal && (
                        <button
                          type="button"
                          onClick={() => onOpenPlanModal('planes')}
                          className="px-2.5 py-1 rounded-lg bg-[#d4af37] text-black text-[11px] font-bold cursor-pointer"
                        >
                          Ver Planes
                        </button>
                      )}
                      <a
                        href={SALES_TELEGRAM_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Send className="w-3 h-3" />
                        <span>Telegram {SALES_TELEGRAM_PHONE}</span>
                      </a>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {/* Step 1: WIP */}
                  <div className="bg-[#171624] border border-[#2a293f] rounded-xl p-3.5 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">1. Lote en Preparación (Proceso)</span>
                        {selectedOrder.wipJournalEntryId ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-300" />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Registra materiales + tu trabajo + gastos en <strong className="text-gray-200">1.1.03.06 Productos en Proceso</strong> y descuenta materiales de inventario si aplica.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={selectedOrder.totalCostVES <= 0 || !hasFullProductionAccess}
                      onClick={handlePrepareWipEntry}
                      className="w-full py-2 px-3 rounded-lg bg-[#221d10] hover:bg-[#312915] disabled:opacity-45 border border-[#d4af37]/50 text-[#f5de8f] font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {selectedOrder.wipJournalEntryId
                        ? 'Re-generar Asiento en Proceso'
                        : 'Contabilizar en Proceso'}
                    </button>
                  </div>

                  {/* Step 2: Finished Goods */}
                  <div className="bg-[#171624] border border-[#2a293f] rounded-xl p-3.5 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">2. Lote Listo (Productos Terminados)</span>
                        {selectedOrder.finishedJournalEntryId ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : (
                          <Clock className="w-4 h-4 text-amber-300" />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Cierra el lote y pásalo a <strong className="text-gray-200">Productos Terminados</strong> (y opcionalmente a tu catálogo de ventas CPP).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={selectedOrder.totalCostVES <= 0 || !hasFullProductionAccess}
                      onClick={handleOpenFinishModal}
                      className="w-full py-2 px-3 rounded-lg bg-[#18261e] hover:bg-[#22362a] disabled:opacity-45 border border-emerald-500/45 text-emerald-300 font-semibold cursor-pointer whitespace-nowrap"
                    >
                      {selectedOrder.finishedJournalEntryId
                        ? 'Ver / Nuevo Traslado'
                        : 'Finalizar y Pasar a Terminados'}
                    </button>
                  </div>

                  {/* Step 3: COGS */}
                  <div className="bg-[#171624] border border-[#2a293f] rounded-xl p-3.5 flex flex-col justify-between space-y-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">3. Costo al Vender el Lote</span>
                        <span className="text-[11px] font-mono-numbers text-amber-200">
                          {selectedOrder.soldQuantity || 0}/{selectedOrder.producedQuantity} u.
                        </span>
                      </div>
                      <p className="text-[11px] text-gray-400 leading-relaxed">
                        Cuando vendas unidades, descarga el inventario terminado y registra <strong className="text-gray-200">5.1.01.01 Costo de Ventas</strong>.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={
                        selectedOrder.status !== 'terminada' ||
                        remainingUnitsToSell <= 0 ||
                        !hasFullProductionAccess
                      }
                      onClick={handleOpenCogsModal}
                      className="w-full py-2 px-3 rounded-lg bg-[#1d1c2e] hover:bg-[#2a2842] disabled:opacity-45 border border-[#454266] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#d4af37]" />
                      <span>
                        {remainingUnitsToSell <= 0 && selectedOrder.status === 'terminada'
                          ? 'Lote Vendido al 100%'
                          : 'Reconocer Costo de Venta'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* MODAL: 4-Step Entrepreneur Guided Batch Wizard */}
      {showNewOrderModal && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateOrder}
            className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-3xl p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[92dvh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <div>
                <div className="text-[11px] font-semibold text-[#d4af37]">
                  Asistente Paso a Paso para Emprendedores · Sin jerga difícil
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#f5de8f] font-serif-cpa">
                  Crear Nuevo Lote / Tanda de Producción
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowNewOrderModal(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 4-Step Progress Navigation */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { step: 1 as const, label: '1. Producto y Unidades' },
                { step: 2 as const, label: '2. Materiales Directos' },
                { step: 3 as const, label: '3. Tu Trabajo / Ayuda' },
                { step: 4 as const, label: '4. Gastos y Resumen' },
              ].map((s) => (
                <button
                  key={s.step}
                  type="button"
                  onClick={() => setWizardStep(s.step)}
                  className={`px-3 py-2 rounded-xl border font-bold text-left transition-colors cursor-pointer ${
                    wizardStep === s.step
                      ? 'bg-[#d4af37] text-black border-[#d4af37]'
                      : wizardStep > s.step
                        ? 'bg-[#17251c] text-emerald-300 border-emerald-500/40'
                        : 'bg-[#171624] text-gray-300 border-[#2d2b44] hover:border-[#d4af37]/40'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* STEP 1: Product, Category Preset & Quantity */}
            {wizardStep === 1 && (
              <div className="space-y-4">
                <div>
                  <div className="text-[11px] font-semibold text-gray-300 mb-2">
                    Elige una plantilla de ejemplo (opcional) o empieza desde cero:
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ENTREPRENEUR_PRESETS.map((preset) => {
                      const active = wizardPresetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => applyWizardPreset(preset)}
                          className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#221d10] border-[#d4af37] text-[#f5de8f]'
                              : 'bg-[#161522] border-[#2b2940] text-gray-300 hover:border-[#49466a]'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 font-bold text-xs">
                            {preset.id === 'costura' && <Scissors className="w-3.5 h-3.5 text-[#d4af37]" />}
                            {preset.id === 'reposteria' && <ChefHat className="w-3.5 h-3.5 text-[#d4af37]" />}
                            {preset.id === 'manualidades' && <Palette className="w-3.5 h-3.5 text-[#d4af37]" />}
                            {preset.id === 'taller' && <Wrench className="w-3.5 h-3.5 text-[#d4af37]" />}
                            <span>{preset.label}</span>
                          </div>
                          <div className="text-[10px] text-gray-400 mt-1">{preset.hint}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-gray-300 font-semibold mb-1">
                      ¿Qué producto o prenda vas a hacer?
                    </label>
                    <input
                      type="text"
                      value={newProductName}
                      onChange={(e) => setNewProductName(e.target.value)}
                      placeholder="Ej. 24 Camisas Polo, Torta de Chocolate, Velas Aromáticas..."
                      required
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">¿Cuántas unidades salen de esta tanda?</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={newPlannedQty}
                      onChange={(e) => setNewPlannedQty(Math.max(1, parseFloat(e.target.value) || 1))}
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-[#f5de8f] font-bold font-mono-numbers tabular-nums focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Cómo las cuentas (unidad)</label>
                    <input
                      type="text"
                      value={newUnit}
                      onChange={(e) => setNewUnit(e.target.value)}
                      placeholder="camisas, porciones, frascos, unidades..."
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">N° de Lote / Orden</label>
                    <input
                      type="text"
                      value={newOrderNum}
                      onChange={(e) => setNewOrderNum(e.target.value)}
                      required
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div>
                    <label className="block text-gray-400 mb-1">Fecha de inicio</label>
                    <input
                      type="date"
                      value={newStartDate}
                      onChange={(e) => setNewStartDate(e.target.value)}
                      required
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-gray-400 mb-1">Notas o detalles del pedido (opcional)</label>
                    <input
                      type="text"
                      value={newNotes}
                      onChange={(e) => setNewNotes(e.target.value)}
                      placeholder="Ej. Pedido cliente aniversario, tallas variadas S-M-L..."
                      className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Direct Materials */}
            {wizardStep === 2 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-white text-sm">
                      ¿Cuánto gastaste en telas, ingredientes o insumos para este lote?
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Agrega los materiales que van directo al producto. También puedes tomarlos de tu Inventario.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {companyInventory.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          const inv = companyInventory.find((i) => i.id === e.target.value);
                          if (inv) {
                            const unitUSD =
                              inv.costUSD && inv.costUSD > 0
                                ? inv.costUSD
                                : safeRate > 0
                                  ? round2(inv.weightedAverageCostVES / safeRate)
                                  : 0;
                            setWizardMaterials((prev) => [
                              ...prev,
                              {
                                id: `wpm-inv-${Date.now().toString(36)}`,
                                inventoryItemId: inv.id,
                                sku: inv.sku,
                                name: inv.name,
                                unit: inv.unit,
                                quantity: 1,
                                currency: unitUSD > 0 ? 'USD' : 'VES',
                                unitCostOrigin: unitUSD > 0 ? unitUSD : round2(inv.weightedAverageCostVES),
                                unitCostVES: round2(inv.weightedAverageCostVES),
                                totalCostVES: round2(inv.weightedAverageCostVES),
                                totalCostUSD: unitUSD,
                                deductFromInventory: true,
                                inventoryDeducted: false,
                                sourceAccountCode: '1.1.03.01',
                              },
                            ]);
                          }
                          e.target.value = '';
                        }}
                        className="bg-[#181724] border border-[#3a3854] rounded-lg px-2.5 py-1.5 text-amber-200 focus:outline-none cursor-pointer"
                      >
                        <option value="" disabled>
                          + Tomar de Inventario...
                        </option>
                        {companyInventory.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} ({item.currentStock} {item.unit})
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setWizardMaterials((prev) => [
                          ...prev,
                          {
                            id: `wpm-${Date.now().toString(36)}-${prev.length}`,
                            name: '',
                            unit: 'unidades',
                            quantity: 1,
                            currency: 'USD',
                            unitCostOrigin: 0,
                            unitCostVES: 0,
                            totalCostVES: 0,
                            totalCostUSD: 0,
                            deductFromInventory: false,
                            inventoryDeducted: false,
                            sourceAccountCode: '1.1.03.05',
                          },
                        ])
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#221d10] border border-[#d4af37]/45 text-[#f5de8f] font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Material</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {wizardMaterials.map((mat) => (
                    <div
                      key={mat.id}
                      className="grid grid-cols-12 gap-2 items-center bg-[#161522] border border-[#29283d] rounded-xl p-2"
                    >
                      <input
                        type="text"
                        value={mat.name}
                        onChange={(e) =>
                          setWizardMaterials((prev) =>
                            prev.map((m) => (m.id === mat.id ? { ...m, name: e.target.value } : m))
                          )
                        }
                        placeholder="Ej. Tela algodón, harina, frascos..."
                        className="col-span-12 sm:col-span-4 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2.5 py-1.5 text-white focus:outline-none"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={mat.quantity}
                        onChange={(e) =>
                          setWizardMaterials((prev) =>
                            prev.map((m) =>
                              m.id === mat.id
                                ? { ...m, quantity: Math.max(0, parseFloat(e.target.value) || 0) }
                                : m
                            )
                          )
                        }
                        placeholder="Cant."
                        className="col-span-4 sm:col-span-2 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-white font-mono-numbers text-right focus:outline-none"
                      />
                      <input
                        type="text"
                        value={mat.unit}
                        onChange={(e) =>
                          setWizardMaterials((prev) =>
                            prev.map((m) => (m.id === mat.id ? { ...m, unit: e.target.value } : m))
                          )
                        }
                        placeholder="metros/kg"
                        className="col-span-4 sm:col-span-2 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-gray-200 focus:outline-none"
                      />
                      <select
                        value={mat.currency}
                        onChange={(e) =>
                          setWizardMaterials((prev) =>
                            prev.map((m) =>
                              m.id === mat.id ? { ...m, currency: e.target.value as 'VES' | 'USD' } : m
                            )
                          )
                        }
                        className="col-span-4 sm:col-span-1 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1 py-1.5 text-amber-200 focus:outline-none"
                      >
                        <option value="USD">$</option>
                        <option value="VES">Bs</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={mat.unitCostOrigin}
                        onChange={(e) =>
                          setWizardMaterials((prev) =>
                            prev.map((m) =>
                              m.id === mat.id
                                ? { ...m, unitCostOrigin: Math.max(0, parseFloat(e.target.value) || 0) }
                                : m
                            )
                          )
                        }
                        placeholder="Costo u."
                        className="col-span-10 sm:col-span-2 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-[#f5de8f] font-mono-numbers text-right focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setWizardMaterials((prev) => prev.filter((m) => m.id !== mat.id))
                        }
                        className="col-span-2 sm:col-span-1 text-gray-500 hover:text-red-400 flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 3: Entrepreneur's Time / Direct Labor */}
            {wizardStep === 3 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-white text-sm">
                      ¿Cuánto vale tu tiempo o el pago a tu ayudante en este lote?
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Tu propio trabajo también cuesta dinero: así aseguras que tu precio cubra tu esfuerzo, no solo los materiales.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setWizardLabor((prev) => [
                        ...prev,
                        {
                          id: `wpl-${Date.now().toString(36)}-${prev.length}`,
                          roleOrWorker: 'Ayudante o trabajo adicional',
                          hours: 4,
                          currency: 'USD',
                          ratePerHourOrigin: 3,
                          totalCostVES: 0,
                          totalCostUSD: 0,
                          sourceAccountCode: '2.1.02.01',
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#221d10] border border-[#d4af37]/45 text-[#f5de8f] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar Trabajo</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {wizardLabor.map((lab) => (
                    <div
                      key={lab.id}
                      className="grid grid-cols-12 gap-2 items-center bg-[#161522] border border-[#29283d] rounded-xl p-2"
                    >
                      <input
                        type="text"
                        value={lab.roleOrWorker}
                        onChange={(e) =>
                          setWizardLabor((prev) =>
                            prev.map((l) =>
                              l.id === lab.id ? { ...l, roleOrWorker: e.target.value } : l
                            )
                          )
                        }
                        placeholder="Ej. Tu costura, horneado o ayudante..."
                        className="col-span-12 sm:col-span-5 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2.5 py-1.5 text-white focus:outline-none"
                      />
                      <div className="col-span-4 sm:col-span-2">
                        <input
                          type="number"
                          min="0"
                          step="0.25"
                          value={lab.hours}
                          onChange={(e) =>
                            setWizardLabor((prev) =>
                              prev.map((l) =>
                                l.id === lab.id
                                  ? { ...l, hours: Math.max(0, parseFloat(e.target.value) || 0) }
                                  : l
                              )
                            )
                          }
                          title="Horas trabajadas"
                          className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-white font-mono-numbers text-right focus:outline-none"
                        />
                      </div>
                      <select
                        value={lab.currency}
                        onChange={(e) =>
                          setWizardLabor((prev) =>
                            prev.map((l) =>
                              l.id === lab.id
                                ? { ...l, currency: e.target.value as 'VES' | 'USD' }
                                : l
                            )
                          )
                        }
                        className="col-span-3 sm:col-span-1 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1 py-1.5 text-amber-200 focus:outline-none"
                      >
                        <option value="USD">$</option>
                        <option value="VES">Bs</option>
                      </select>
                      <div className="col-span-4 sm:col-span-3">
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={lab.ratePerHourOrigin}
                          onChange={(e) =>
                            setWizardLabor((prev) =>
                              prev.map((l) =>
                                l.id === lab.id
                                  ? {
                                      ...l,
                                      ratePerHourOrigin: Math.max(0, parseFloat(e.target.value) || 0),
                                    }
                                  : l
                              )
                            )
                          }
                          title="Pago por hora"
                          className="w-full bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-[#f5de8f] font-mono-numbers text-right focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setWizardLabor((prev) => prev.filter((l) => l.id !== lab.id))
                        }
                        className="col-span-1 text-gray-500 hover:text-red-400 flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 4: Shared Overhead (CIF) + Live Batch Total & Unit Cost Summary */}
            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-white text-sm">
                      ¿Qué gastos del taller o cocina tocan a este lote? (Luz, gas, bolsas, alquiler)
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Si ya repartiste un gasto en <strong>Prorrateo</strong>, puedes traerlo luego con un clic.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setWizardOverheads((prev) => [
                        ...prev,
                        {
                          id: `wpo-${Date.now().toString(36)}-${prev.length}`,
                          concept: 'Bolsas, etiquetas, luz o gas',
                          allocationBasis: 'Estimación del lote',
                          fromProration: false,
                          currency: 'USD',
                          amountOrigin: 0,
                          totalCostVES: 0,
                          totalCostUSD: 0,
                          sourceAccountCode: '5.1.01.08',
                        },
                      ])
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#221d10] border border-[#d4af37]/45 text-[#f5de8f] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar Gasto</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {wizardOverheads.map((ov) => (
                    <div
                      key={ov.id}
                      className="grid grid-cols-12 gap-2 items-center bg-[#161522] border border-[#29283d] rounded-xl p-2"
                    >
                      <input
                        type="text"
                        value={ov.concept}
                        onChange={(e) =>
                          setWizardOverheads((prev) =>
                            prev.map((o) =>
                              o.id === ov.id ? { ...o, concept: e.target.value } : o
                            )
                          )
                        }
                        placeholder="Ej. Luz, gas, alquiler, bolsas..."
                        className="col-span-12 sm:col-span-7 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2.5 py-1.5 text-white focus:outline-none"
                      />
                      <select
                        value={ov.currency}
                        onChange={(e) =>
                          setWizardOverheads((prev) =>
                            prev.map((o) =>
                              o.id === ov.id
                                ? { ...o, currency: e.target.value as 'VES' | 'USD' }
                                : o
                            )
                          )
                        }
                        className="col-span-4 sm:col-span-2 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-1.5 py-1.5 text-amber-200 focus:outline-none"
                      >
                        <option value="USD">USD</option>
                        <option value="VES">Bs.</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={ov.amountOrigin}
                        onChange={(e) =>
                          setWizardOverheads((prev) =>
                            prev.map((o) =>
                              o.id === ov.id
                                ? { ...o, amountOrigin: Math.max(0, parseFloat(e.target.value) || 0) }
                                : o
                            )
                          )
                        }
                        className="col-span-6 sm:col-span-2 bg-[#0c0c12] border border-[#2f2d45] rounded-lg px-2 py-1.5 text-[#f5de8f] font-mono-numbers text-right focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setWizardOverheads((prev) => prev.filter((o) => o.id !== ov.id))
                        }
                        className="col-span-2 sm:col-span-1 text-gray-500 hover:text-red-400 flex justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Live Cost Preview Bar Always Visible inside Wizard */}
            <div className="p-3.5 rounded-xl bg-[#181724] border border-[#d4af37]/40 grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono-numbers tabular-nums">
              <div>
                <div className="text-[10px] text-gray-400 font-sans">Materiales + Trabajo + Gastos</div>
                <div className="text-xs font-semibold text-white mt-0.5">
                  {formatUSD(wizardPreviewOrder.totalCostUSD)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-amber-200 font-sans">Costo Total del Lote</div>
                <div className="text-sm font-bold text-[#f5de8f] mt-0.5">
                  {formatVES(wizardPreviewOrder.totalCostVES)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-emerald-300 font-sans">
                  Costo por Unidad ({wizardPreviewOrder.producedQuantity} u.)
                </div>
                <div className="text-sm font-bold text-emerald-300 mt-0.5">
                  {formatUSD(wizardPreviewOrder.unitCostUSD)} · {formatVES(wizardPreviewOrder.unitCostVES)}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-sky-300 font-sans">Precio Sugerido (+50%)</div>
                <div className="text-sm font-bold text-sky-200 mt-0.5">
                  {formatUSD(round2(wizardPreviewOrder.unitCostUSD * 1.5))} / u.
                </div>
              </div>
            </div>

            {/* Wizard Footer Navigation */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#252438]">
              <button
                type="button"
                onClick={() =>
                  wizardStep > 1
                    ? setWizardStep((wizardStep - 1) as 1 | 2 | 3 | 4)
                    : setShowNewOrderModal(false)
                }
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2a3f] text-gray-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {wizardStep > 1 && <ChevronLeft className="w-4 h-4" />}
                <span>{wizardStep > 1 ? 'Paso Anterior' : 'Cancelar'}</span>
              </button>

              <div className="flex items-center gap-2">
                {wizardStep < 4 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep((wizardStep + 1) as 1 | 2 | 3 | 4)}
                    className="px-4 py-2 rounded-xl bg-[#242236] hover:bg-[#312e49] border border-[#d4af37]/50 text-[#f5de8f] font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Siguiente Paso</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold shadow cursor-pointer"
                >
                  Guardar Lote y Calcular Ganancia
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: Import CIF from ProrationModule */}
      {showImportProrationModal && selectedOrder && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-xl p-5 sm:p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#f5de8f] font-serif-cpa">
                  Traer CIF desde Módulo de Prorrateo
                </h3>
                <p className="text-[11px] text-gray-400">
                  Importa partidas prorrateadas de {activeCompany.name} hacia la orden {selectedOrder.orderNumber}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowImportProrationModal(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {prorationBridgeRows.length === 0 ? (
              <div className="p-5 rounded-xl bg-[#171624] border border-[#2b2940] text-center space-y-3">
                <p className="text-gray-300">
                  No hay un cálculo de prorrateo con monto mayor a cero guardado actualmente para esta empresa.
                </p>
                {onNavigateToProration && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowImportProrationModal(false);
                      onNavigateToProration();
                    }}
                    className="px-4 py-2 rounded-xl bg-[#d4af37] text-black font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Split className="w-4 h-4" />
                    <span>Ir a Prorrateo para calcular CIF</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {prorationBridgeRows.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#171624] border border-[#2a293f] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{item.label}</div>
                      <div className="text-[11px] text-gray-400 truncate">
                        {item.concept} · {item.allocationBasis} ({item.percent.toFixed(2)}%)
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right font-mono-numbers tabular-nums">
                        <div className="font-bold text-[#f5de8f]">{formatVES(item.amountVES)}</div>
                        <div className="text-[10px] text-gray-400">{formatUSD(item.amountUSD)}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleImportProrationItemAsCif(item)}
                        className="px-3 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/50 text-[#f5de8f] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Agregar CIF
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#252438]">
              {onNavigateToProration ? (
                <button
                  type="button"
                  onClick={() => {
                    setShowImportProrationModal(false);
                    onNavigateToProration();
                  }}
                  className="text-amber-300 hover:text-[#f5de8f] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Abrir Módulo Prorrateo completo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setShowImportProrationModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-200 font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Distribute Common CIF Across Multiple Production Orders */}
      {showDistributeCifModal && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-2xl p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#f5de8f] font-serif-cpa">
                  Repartir CIF Común entre Órdenes de Producción
                </h3>
                <p className="text-[11px] text-gray-400">
                  Prorratea costos indirectos compartidos (electricidad, alquiler de taller, supervisión) entre varios lotes con ajuste exacto al céntimo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDistributeCifModal(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-6">
                <label className="block text-gray-400 mb-1">Concepto del CIF Común</label>
                <input
                  type="text"
                  value={sharedCifConcept}
                  onChange={(e) => setSharedCifConcept(e.target.value)}
                  className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-gray-400 mb-1">Moneda</label>
                <select
                  value={sharedCifCurrency}
                  onChange={(e) => setSharedCifCurrency(e.target.value as 'VES' | 'USD')}
                  className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-2 py-2 text-amber-200 focus:outline-none"
                >
                  <option value="USD">USD</option>
                  <option value="VES">Bs.</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block text-gray-400 mb-1">
                  Monto Total CIF ({sharedCifCurrency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={sharedCifAmount}
                  onChange={(e) => setSharedCifAmount(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full bg-[#0c0c12] border border-[#d4af37]/50 rounded-xl px-3 py-2 text-[#f5de8f] font-bold font-mono-numbers tabular-nums focus:outline-none"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-gray-400 mb-1">Base de Prorrateo</label>
                <select
                  value={sharedCifBasis}
                  onChange={(e) =>
                    setSharedCifBasis(
                      e.target.value as 'unidades' | 'costo_directo' | 'horas_mod'
                    )
                  }
                  className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none"
                >
                  <option value="unidades">Proporcional por Unidades Producidas</option>
                  <option value="costo_directo">Proporcional por Costo Directo (MPD + MOD)</option>
                  <option value="horas_mod">Proporcional por Horas de Mano de Obra</option>
                </select>
              </div>
              <div className="sm:col-span-6">
                <label className="block text-gray-400 mb-1">Cuenta Contrapartida CIF</label>
                <select
                  value={sharedCifAccount}
                  onChange={(e) => setSharedCifAccount(e.target.value)}
                  className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none"
                >
                  <option value="5.1.01.08">5.1.01.08 - CIF Aplicados</option>
                  <option value="2.1.01.01">2.1.01.01 - Proveedores por Pagar</option>
                  <option value="1.1.01.03">1.1.01.03 - Banco Banesco</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-gray-300">Órdenes Participantes y Vista Previa:</div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {companyOrders.map((o) => {
                  const checked = selectedOrderIdsForCif.includes(o.id);
                  const prev = cifDistributionPreview.find((p) => p.order.id === o.id);
                  return (
                    <label
                      key={o.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[#171624] border border-[#2a293f] cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedOrderIdsForCif((prevIds) =>
                              e.target.checked
                                ? [...prevIds, o.id]
                                : prevIds.filter((id) => id !== o.id)
                            )
                          }
                          className="accent-[#d4af37]"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate">
                            {o.orderNumber} · {o.productName}
                          </div>
                          <div className="text-[11px] text-gray-400">
                            {o.producedQuantity} {o.unitOfMeasure} · Costo directo:{' '}
                            {formatVES((o.totalMpdVES || 0) + (o.totalModVES || 0))}
                          </div>
                        </div>
                      </div>
                      {prev ? (
                        <div className="text-right font-mono-numbers tabular-nums shrink-0">
                          <div className="font-bold text-[#f5de8f]">{formatVES(prev.amtVES)}</div>
                          <div className="text-[10px] text-emerald-300">{prev.pct.toFixed(2)}%</div>
                        </div>
                      ) : (
                        <span className="text-[11px] text-gray-500">No incluida</span>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setShowDistributeCifModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={cifDistributionPreview.length === 0}
                onClick={handleApplySharedCifDistribution}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] disabled:opacity-45 text-black font-bold cursor-pointer"
              >
                Aplicar CIF a Órdenes Seleccionadas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Finish Production Order -> Productos Terminados */}
      {finishModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12121a] border border-emerald-500/45 rounded-2xl w-full max-w-md p-5 sm:p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <h3 className="text-base font-bold text-emerald-300 font-serif-cpa">
                Finalizar Orden y Trasladar a Terminados
              </h3>
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">
                    Cantidad Real Terminada ({selectedOrder.unitOfMeasure})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={finishProducedQty}
                    onChange={(e) => setFinishProducedQty(Math.max(1, parseFloat(e.target.value) || 1))}
                    className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers tabular-nums focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Fecha de Terminación</label>
                  <input
                    type="date"
                    value={finishDate}
                    onChange={(e) => setFinishDate(e.target.value)}
                    className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#171624] border border-[#2a293f] space-y-1 font-mono-numbers tabular-nums">
                <div className="flex justify-between">
                  <span className="text-gray-400 font-sans">Costo Total del Lote:</span>
                  <span className="font-bold text-[#f5de8f]">
                    {formatVES(selectedOrder.totalCostVES)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400 font-sans">Nuevo Costo Unitario:</span>
                  <span className="font-bold text-emerald-300">
                    {formatVES(
                      finishProducedQty > 0
                        ? round2(selectedOrder.totalCostVES / finishProducedQty)
                        : 0
                    )}{' '}
                    ({round4(finishProducedQty > 0 ? selectedOrder.totalCostVES / finishProducedQty : 0).toFixed(4)} Bs/u)
                  </span>
                </div>
              </div>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#161522] border border-[#2b2a40] cursor-pointer">
                <input
                  type="checkbox"
                  checked={finishAddToCpp}
                  onChange={(e) => setFinishAddToCpp(e.target.checked)}
                  className="mt-0.5 accent-[#d4af37]"
                />
                <div className="leading-relaxed">
                  <div className="font-semibold text-white">
                    Ingresar lote al Catálogo de Inventario (CPP) para la venta
                  </div>
                  <div className="text-[11px] text-gray-400">
                    Si lo marcas, se cargará el producto en <strong className="text-gray-200">1.1.03.01</strong> y en tu Kardex CPP; si no, se contabilizará en <strong className="text-gray-200">1.1.03.07 Productos Terminados</strong>.
                  </div>
                </div>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setFinishModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePrepareFinishEntry}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
              >
                Previsualizar Asiento de Cierre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Recognize COGS (Costo de Ventas) */}
      {cogsModalOpen && selectedOrder && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-md p-5 sm:p-6 space-y-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <h3 className="text-base font-bold text-[#f5de8f] font-serif-cpa">
                Reconocer Costo de Ventas al Facturar
              </h3>
              <button
                type="button"
                onClick={() => setCogsModalOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-400 mb-1">
                    Unidades Vendidas (Disp: {remainingUnitsToSell})
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={remainingUnitsToSell}
                    step="1"
                    value={cogsUnitsToSell}
                    onChange={(e) =>
                      setCogsUnitsToSell(
                        Math.min(remainingUnitsToSell, Math.max(0, parseFloat(e.target.value) || 0))
                      )
                    }
                    className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers tabular-nums focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="block text-gray-400 mb-1">Fecha de Venta</label>
                  <input
                    type="date"
                    value={cogsDate}
                    onChange={(e) => setCogsDate(e.target.value)}
                    className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none"
                  />
                </div>
              </div>

              {companySalesInvoices.length > 0 && (
                <div>
                  <label className="block text-gray-400 mb-1">
                    Vincular Factura de Venta (Opcional)
                  </label>
                  <select
                    value={cogsInvoiceId}
                    onChange={(e) => setCogsInvoiceId(e.target.value)}
                    className="w-full bg-[#0c0c12] border border-[#312f48] rounded-xl px-3 py-2 text-white focus:outline-none"
                  >
                    <option value="">Sin vincular factura específica</option>
                    {companySalesInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} · {inv.partyName} ({inv.operationDate})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#171624] border border-[#2a293f] flex justify-between items-center font-mono-numbers tabular-nums">
                <span className="text-gray-300 font-sans">Costo de Ventas a Reconocer:</span>
                <span className="font-bold text-[#f5de8f] text-sm">
                  {formatVES(
                    cogsUnitsToSell >= remainingUnitsToSell
                      ? Math.max(
                          0,
                          round2(
                            selectedOrder.totalCostVES -
                              round2((selectedOrder.soldQuantity || 0) * selectedOrder.unitCostVES)
                          )
                        )
                      : round2(cogsUnitsToSell * selectedOrder.unitCostVES)
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setCogsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={cogsUnitsToSell <= 0}
                onClick={handlePrepareCogsEntry}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] disabled:opacity-45 text-black font-bold cursor-pointer"
              >
                Previsualizar Asiento Costo de Ventas
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Double-Entry Journal Preview before saving to Libro Diario */}
      {journalPreviewModal && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-[#12121a] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-5 sm:p-6 space-y-4 text-xs shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252438] pb-3">
              <div>
                <div className="text-[11px] font-bold text-[#d4af37]">
                  Verificación de Partida Doble · Asiento #{journalPreviewModal.entry.entryNumber}
                </div>
                <h3 className="text-base font-bold text-white font-serif-cpa">
                  {journalPreviewModal.entry.description}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setJournalPreviewModal(null)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {journalPreviewModal.deductMaterialsCount ? (
              <div className="p-3 rounded-xl bg-amber-950/35 border border-amber-500/40 text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Al confirmar se descontará del stock de Inventario (CPP) el consumo de{' '}
                  <strong>{journalPreviewModal.deductMaterialsCount}</strong> material(es) vinculado(s).
                </span>
              </div>
            ) : null}

            <div className="overflow-x-auto border border-[#26253a] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#181724] border-b border-[#26253a] text-[#f5de8f]">
                    <th className="py-2.5 px-3">Cuenta Contable</th>
                    <th className="py-2.5 px-3">Concepto</th>
                    <th className="py-2.5 px-3 text-right">Debe (Bs.)</th>
                    <th className="py-2.5 px-3 text-right">Haber (Bs.)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#201f32]">
                  {journalPreviewModal.entry.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="py-2.5 px-3 font-medium text-white">{line.accountName}</td>
                      <td className="py-2.5 px-3 text-gray-300">{line.memo}</td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-emerald-300 font-semibold">
                        {line.debit > 0 ? formatVES(line.debit) : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers tabular-nums text-amber-200 font-semibold">
                        {line.credit > 0 ? formatVES(line.credit) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#181724] border-t border-[#2c2b40] font-bold font-mono-numbers tabular-nums">
                    <td colSpan={2} className="py-2.5 px-3 text-right text-gray-300 font-sans">
                      SUMAS IGUALES:
                    </td>
                    <td className="py-2.5 px-3 text-right text-emerald-300">
                      {formatVES(
                        journalPreviewModal.entry.lines.reduce((s, l) => s + l.debit, 0)
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#f5de8f]">
                      {formatVES(
                        journalPreviewModal.entry.lines.reduce((s, l) => s + l.credit, 0)
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#252438]">
              <button
                type="button"
                onClick={() => setJournalPreviewModal(null)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleConfirmPostJournal(false)}
                className="px-4 py-2 rounded-xl bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/50 text-[#f5de8f] font-bold cursor-pointer"
              >
                Contabilizar en Diario
              </button>
              {onNavigateToDiario && (
                <button
                  type="button"
                  onClick={() => handleConfirmPostJournal(true)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Contabilizar e Ir al Libro Diario</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
