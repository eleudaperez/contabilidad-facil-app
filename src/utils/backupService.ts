/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BankStatementItem,
  BenefitAdvance,
  CashBox,
  CashCountRecord,
  CashMovement,
  Company,
  Employee,
  FiscalInvoice,
  InventoryItem,
  IslrRetentionRecord,
  JournalEntry,
  ObligationItem,
  PayrollPeriod,
  ProductionOrder,
  SettlementRecord,
  SubscriptionPlanId,
  UserAccount,
} from '../types/accounting';
import { StorageService } from '../services/storageService';
import {
  ACTIVE_LICENSE_STORAGE_KEY,
  PAYMENT_CONFIG_STORAGE_KEY,
  PAYMENT_REPORTS_STORAGE_KEY,
  getActiveLicense,
  getPaymentReports,
  getSubscriptionPaymentConfig,
  persistLocalPlan,
  resolveUserPlan,
} from '../config/plansConfig';

export interface BackupPayload {
  version: string;
  app: string;
  exportedAt: string;
  activeCompanyId?: string;
  activeCompanyName?: string;
  activeCompanyRif?: string;
  fiscalPeriod?: string;
  planId?: SubscriptionPlanId;
  user?: UserAccount | null;
  companies: Company[];
  invoices: FiscalInvoice[];
  journalEntries: JournalEntry[];
  inventory: InventoryItem[];
  bankStatements: BankStatementItem[];
  obligations: ObligationItem[];
  chartOfAccounts?: Record<string, any>;
  employees: Employee[];
  payrollPeriods: PayrollPeriod[];
  benefitAdvances: BenefitAdvance[];
  settlements: SettlementRecord[];
  islrRetentions: IslrRetentionRecord[];
  cashBoxes: CashBox[];
  cashMovements: CashMovement[];
  cashCounts: CashCountRecord[];
  productionOrders?: ProductionOrder[];
  productionPricingByCompany?: Record<string, any>;
  prorationDraftsByCompany?: Record<string, any>;
  prorationCifBridgeByCompany?: Record<string, any>;
  subscriptionPaymentConfig?: any;
  paymentReports?: any[];
  activeLicense?: any;
  bcvRate?: number;
  bcvRatesHistory?: any;
}

export interface BackupSummary {
  version: string;
  exportedAt: string;
  activeCompanyName: string;
  fiscalPeriod: string;
  bcvRate: number;
  planId?: SubscriptionPlanId;
  companiesCount: number;
  companyNames: string[];
  entriesCount: number;
  invoicesCount: number;
  inventoryCount: number;
  employeesCount: number;
  cashBoxesCount: number;
  islrCount: number;
  bankCount: number;
  obligationsCount: number;
  productionOrdersCount?: number;
}

function mergeById<T extends { id: string }>(baseList: T[], overrideList?: T[]): T[] {
  if (!overrideList || overrideList.length === 0) return baseList;
  const map = new Map<string, T>();
  baseList.forEach((item) => map.set(item.id, item));
  overrideList.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

function collectPrefixedLocalStorageJson(prefix: string): Record<string, any> {
  const result: Record<string, any> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(prefix)) continue;
      const suffix = key.slice(prefix.length);
      if (!suffix) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        result[suffix] = JSON.parse(raw);
      } catch {
        // ignore malformed value
      }
    }
  } catch {
    // ignore storage access errors
  }
  return result;
}

function restorePrefixedLocalStorageJson(prefix: string, map?: Record<string, any>): void {
  if (!map || typeof map !== 'object') return;
  try {
    Object.entries(map).forEach(([suffix, val]) => {
      if (!suffix) return;
      localStorage.setItem(`${prefix}${suffix}`, JSON.stringify(val));
    });
  } catch {
    // ignore storage write errors
  }
}

/**
 * Builds a complete JSON backup merging persisted StorageService records with
 * current in-memory state (important when active session uses Cloud Firestore).
 */
export function buildCompleteBackupPayload(overrides?: {
  activeCompany?: Company | null;
  companies?: Company[];
  user?: UserAccount | null;
  bcvRate?: number;
  planId?: SubscriptionPlanId;
  journalEntries?: JournalEntry[];
  invoices?: FiscalInvoice[];
  inventoryItems?: InventoryItem[];
  bankStatements?: BankStatementItem[];
  obligations?: ObligationItem[];
  employees?: Employee[];
  payrollPeriods?: PayrollPeriod[];
  benefitAdvances?: BenefitAdvance[];
  settlements?: SettlementRecord[];
  islrRetentions?: IslrRetentionRecord[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  cashCounts?: CashCountRecord[];
  productionOrders?: ProductionOrder[];
}): BackupPayload {
  const baseRaw = JSON.parse(StorageService.exportAllDataJson());
  const activeComp = overrides?.activeCompany || StorageService.getActiveCompany();
  const resolvedUser = overrides?.user || StorageService.getUser();
  const resolvedPlan = overrides?.planId || resolveUserPlan(resolvedUser);

  const companies = mergeById<Company>(baseRaw.companies || [], overrides?.companies);
  const invoices = mergeById<FiscalInvoice>(baseRaw.invoices || [], overrides?.invoices);
  const journalEntries = mergeById<JournalEntry>(
    baseRaw.journalEntries || [],
    overrides?.journalEntries
  );
  const inventory = mergeById<InventoryItem>(baseRaw.inventory || [], overrides?.inventoryItems);
  const bankStatements = mergeById<BankStatementItem>(
    baseRaw.bankStatements || [],
    overrides?.bankStatements
  );
  const obligations = mergeById<ObligationItem>(
    baseRaw.obligations || [],
    overrides?.obligations
  );
  const employees = mergeById<Employee>(baseRaw.employees || [], overrides?.employees);
  const payrollPeriods = mergeById<PayrollPeriod>(
    baseRaw.payrollPeriods || [],
    overrides?.payrollPeriods
  );
  const benefitAdvances = mergeById<BenefitAdvance>(
    baseRaw.benefitAdvances || [],
    overrides?.benefitAdvances
  );
  const settlements = mergeById<SettlementRecord>(
    baseRaw.settlements || [],
    overrides?.settlements
  );
  const islrRetentions = mergeById<IslrRetentionRecord>(
    baseRaw.islrRetentions || [],
    overrides?.islrRetentions
  );
  const cashBoxes = mergeById<CashBox>(baseRaw.cashBoxes || [], overrides?.cashBoxes);
  const cashMovements = mergeById<CashMovement>(
    baseRaw.cashMovements || [],
    overrides?.cashMovements
  );
  const cashCounts = mergeById<CashCountRecord>(baseRaw.cashCounts || [], overrides?.cashCounts);
  const productionOrders = mergeById<ProductionOrder>(
    baseRaw.productionOrders || [],
    overrides?.productionOrders
  );

  const productionPricingByCompany = collectPrefixedLocalStorageJson('cf_prod_pricing_v1_');
  const prorationDraftsByCompany = collectPrefixedLocalStorageJson('cf_prorrateo_draft_');
  const prorationCifBridgeByCompany = collectPrefixedLocalStorageJson('cf_proration_to_cif_v1_');

  return {
    version: '2.0',
    app: 'Contabilidad Fácil',
    exportedAt: new Date().toISOString(),
    activeCompanyId: activeComp?.id,
    activeCompanyName: activeComp?.name,
    activeCompanyRif: activeComp?.rif,
    fiscalPeriod: activeComp?.fiscalPeriod,
    planId: resolvedPlan,
    user: resolvedUser ? { ...resolvedUser, planId: resolvedPlan } : null,
    companies,
    invoices,
    journalEntries,
    inventory,
    bankStatements,
    obligations,
    chartOfAccounts: baseRaw.chartOfAccounts || {},
    employees,
    payrollPeriods,
    benefitAdvances,
    settlements,
    islrRetentions,
    cashBoxes,
    cashMovements,
    cashCounts,
    productionOrders,
    productionPricingByCompany,
    prorationDraftsByCompany,
    prorationCifBridgeByCompany,
    subscriptionPaymentConfig: getSubscriptionPaymentConfig(),
    paymentReports: getPaymentReports(),
    activeLicense: getActiveLicense(),
    bcvRate: overrides?.bcvRate || baseRaw.bcvRate,
    bcvRatesHistory: baseRaw.bcvRatesHistory || null,
  };
}

export function downloadBackupJsonFile(payload: BackupPayload): string {
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const cleanRif = (payload.activeCompanyRif || 'General').replace(/[^A-Za-z0-9-]/g, '');
  const fileName = `ContabilidadFacil_Respaldo_${cleanRif}_${new Date().toISOString().split('T')[0]}.json`;
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}

export function parseAndValidateBackup(jsonStr: string):
  | { valid: true; payload: BackupPayload; summary: BackupSummary }
  | { valid: false; error: string } {
  try {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { valid: false, error: 'El archivo seleccionado no contiene un objeto JSON de respaldo válido.' };
    }

    const hasRecognizedCollection =
      Array.isArray(parsed.companies) ||
      Array.isArray(parsed.journalEntries) ||
      Array.isArray(parsed.invoices) ||
      Array.isArray(parsed.inventory);

    if (!hasRecognizedCollection) {
      return {
        valid: false,
        error: 'El archivo JSON no corresponde a un respaldo de Contabilidad Fácil (faltan empresas, asientos o comprobantes).',
      };
    }

    const companies: Company[] = Array.isArray(parsed.companies) ? parsed.companies : [];
    const journalEntries: JournalEntry[] = Array.isArray(parsed.journalEntries)
      ? parsed.journalEntries
      : [];
    const invoices: FiscalInvoice[] = Array.isArray(parsed.invoices) ? parsed.invoices : [];
    const inventory: InventoryItem[] = Array.isArray(parsed.inventory) ? parsed.inventory : [];
    const bankStatements: BankStatementItem[] = Array.isArray(parsed.bankStatements)
      ? parsed.bankStatements
      : [];
    const obligations: ObligationItem[] = Array.isArray(parsed.obligations) ? parsed.obligations : [];
    const employees: Employee[] = Array.isArray(parsed.employees) ? parsed.employees : [];
    const payrollPeriods: PayrollPeriod[] = Array.isArray(parsed.payrollPeriods)
      ? parsed.payrollPeriods
      : [];
    const benefitAdvances: BenefitAdvance[] = Array.isArray(parsed.benefitAdvances)
      ? parsed.benefitAdvances
      : [];
    const settlements: SettlementRecord[] = Array.isArray(parsed.settlements)
      ? parsed.settlements
      : [];
    const islrRetentions: IslrRetentionRecord[] = Array.isArray(parsed.islrRetentions)
      ? parsed.islrRetentions
      : [];
    const cashBoxes: CashBox[] = Array.isArray(parsed.cashBoxes) ? parsed.cashBoxes : [];
    const cashMovements: CashMovement[] = Array.isArray(parsed.cashMovements)
      ? parsed.cashMovements
      : [];
    const cashCounts: CashCountRecord[] = Array.isArray(parsed.cashCounts) ? parsed.cashCounts : [];
    const productionOrders: ProductionOrder[] = Array.isArray(parsed.productionOrders)
      ? parsed.productionOrders
      : [];

    const payload: BackupPayload = {
      version: String(parsed.version || '1.0'),
      app: String(parsed.app || 'Contabilidad Fácil'),
      exportedAt: String(parsed.exportedAt || parsed.timestamp || new Date().toISOString()),
      activeCompanyId: parsed.activeCompanyId || companies[0]?.id,
      activeCompanyName:
        parsed.activeCompanyName ||
        companies.find((c) => c.id === parsed.activeCompanyId)?.name ||
        companies[0]?.name ||
        'Empresa respaldada',
      activeCompanyRif:
        parsed.activeCompanyRif ||
        companies.find((c) => c.id === parsed.activeCompanyId)?.rif ||
        companies[0]?.rif,
      fiscalPeriod:
        parsed.fiscalPeriod ||
        companies.find((c) => c.id === parsed.activeCompanyId)?.fiscalPeriod ||
        companies[0]?.fiscalPeriod ||
        new Date().toISOString().slice(0, 7),
      planId: parsed.planId || parsed.user?.planId,
      user: parsed.user || null,
      companies,
      invoices,
      journalEntries,
      inventory,
      bankStatements,
      obligations,
      chartOfAccounts: parsed.chartOfAccounts || {},
      employees,
      payrollPeriods,
      benefitAdvances,
      settlements,
      islrRetentions,
      cashBoxes,
      cashMovements,
      cashCounts,
      productionOrders,
      productionPricingByCompany:
        parsed.productionPricingByCompany && typeof parsed.productionPricingByCompany === 'object'
          ? parsed.productionPricingByCompany
          : undefined,
      prorationDraftsByCompany:
        parsed.prorationDraftsByCompany && typeof parsed.prorationDraftsByCompany === 'object'
          ? parsed.prorationDraftsByCompany
          : undefined,
      prorationCifBridgeByCompany:
        parsed.prorationCifBridgeByCompany && typeof parsed.prorationCifBridgeByCompany === 'object'
          ? parsed.prorationCifBridgeByCompany
          : undefined,
      subscriptionPaymentConfig: parsed.subscriptionPaymentConfig || undefined,
      paymentReports: Array.isArray(parsed.paymentReports) ? parsed.paymentReports : undefined,
      activeLicense: parsed.activeLicense || undefined,
      bcvRate: typeof parsed.bcvRate === 'number' ? parsed.bcvRate : undefined,
      bcvRatesHistory: parsed.bcvRatesHistory || null,
    };

    const summary: BackupSummary = {
      version: payload.version,
      exportedAt: payload.exportedAt,
      activeCompanyName: payload.activeCompanyName || 'Sin especificar',
      fiscalPeriod: payload.fiscalPeriod || '-',
      bcvRate: payload.bcvRate || 0,
      planId: payload.planId,
      companiesCount: companies.length,
      companyNames: companies.map((c) => c.name),
      entriesCount: journalEntries.length,
      invoicesCount: invoices.length,
      inventoryCount: inventory.length,
      employeesCount: employees.length,
      cashBoxesCount: cashBoxes.length,
      islrCount: islrRetentions.length,
      bankCount: bankStatements.length,
      obligationsCount: obligations.length,
      productionOrdersCount: productionOrders.length,
    };

    return { valid: true, payload, summary };
  } catch {
    return {
      valid: false,
      error: 'No se pudo leer el archivo JSON. Verifique que el archivo no esté dañado.',
    };
  }
}

export function applyBackupLocally(payload: BackupPayload): void {
  StorageService.importAllDataJson(JSON.stringify(payload));
  if (payload.activeCompanyId) {
    StorageService.setActiveCompany(payload.activeCompanyId);
  } else if (payload.companies.length > 0) {
    StorageService.setActiveCompany(payload.companies[0].id);
  }
  if (payload.user) {
    const existing = StorageService.getUser();
    StorageService.setUser({
      ...existing,
      ...payload.user,
      planId: payload.planId || payload.user.planId || existing.planId,
    });
  }
  if (payload.planId) {
    persistLocalPlan(payload.planId);
  }
  restorePrefixedLocalStorageJson('cf_prod_pricing_v1_', payload.productionPricingByCompany);
  restorePrefixedLocalStorageJson('cf_prorrateo_draft_', payload.prorationDraftsByCompany);
  restorePrefixedLocalStorageJson('cf_proration_to_cif_v1_', payload.prorationCifBridgeByCompany);
  try {
    if (payload.subscriptionPaymentConfig && typeof payload.subscriptionPaymentConfig === 'object') {
      localStorage.setItem(
        PAYMENT_CONFIG_STORAGE_KEY,
        JSON.stringify(payload.subscriptionPaymentConfig)
      );
    }
    if (Array.isArray(payload.paymentReports)) {
      localStorage.setItem(PAYMENT_REPORTS_STORAGE_KEY, JSON.stringify(payload.paymentReports));
    }
    if (payload.activeLicense && typeof payload.activeLicense === 'object') {
      localStorage.setItem(ACTIVE_LICENSE_STORAGE_KEY, JSON.stringify(payload.activeLicense));
    }
  } catch {
    // ignore storage write errors
  }
}
