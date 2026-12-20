/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ActiveLicenseRecord,
  PaymentReportRecord,
  SubscriptionPaymentConfig,
  SubscriptionPlanId,
  UserAccount,
} from '../types/accounting';

export type FeatureKey =
  | 'dashboard'
  | 'voice_photo_capture'
  | 'conversational_basic'
  | 'cash_basic'
  | 'bcv_rate'
  | 'calculator_basic'
  | 'google_sheets_export'
  | 'inventarios_catalog'
  | 'backup_restore'
  | 'seniat_center'
  | 'general_ledger'
  | 'fiscal_books'
  | 'bank_reconciliation'
  | 'financial_statements'
  | 'cash_flow'
  | 'vat_closure_forma30'
  | 'islr_retentions'
  | 'obligations_calendar'
  | 'payroll_benefits'
  | 'smart_audit'
  | 'office_and_print'
  | 'multi_company'
  | 'multi_entity_audit'
  | 'cost_proration'
  | 'production_accounting'
  | 'accounting_guide';

export type AppModuleId =
  | 'dashboard'
  | 'conversational'
  | 'diario_mayor'
  | 'libros_iva'
  | 'conciliacion'
  | 'estados_financieros'
  | 'inventarios'
  | 'declaracion_iva'
  | 'retenciones_islr'
  | 'seniat_ref'
  | 'obligaciones'
  | 'plan_cuentas'
  | 'nomina'
  | 'caja'
  | 'flujo_efectivo'
  | 'prorrateo'
  | 'produccion'
  | 'guia_contable'
  | 'auditoria';

export interface PlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  audience: string;
  priceUSD: number;
  priceLabel: string;
  summary: string;
  maxCompanies: number | null; // null = ilimitado
  maxCompaniesLabel: string;
  highlights: string[];
  accentTextClass: string;
  badgeClass: string;
  borderClass: string;
}

export const PLAN_ORDER: Record<SubscriptionPlanId, number> = {
  emprendedor: 1,
  empresa_pro: 2,
  firma_contable: 3,
};

export const ACTIVE_PLAN_STORAGE_KEY = 'cf_active_plan_v1';
export const PAYMENT_CONFIG_STORAGE_KEY = 'cf_subscription_payment_config_v1';
export const PAYMENT_REPORTS_STORAGE_KEY = 'cf_payment_reports_v1';
export const ACTIVE_LICENSE_STORAGE_KEY = 'cf_active_license_v1';
export const SALES_TELEGRAM_PHONE = '+584126539211';
export const SALES_TELEGRAM_DIGITS = '584126539211';
export const SALES_TELEGRAM_URL = 'https://t.me/+584126539211';

export const PLANS_CATALOG: Record<SubscriptionPlanId, PlanDefinition> = {
  emprendedor: {
    id: 'emprendedor',
    name: 'Emprendedor',
    audience: 'Para emprendedores, costura, repostería y comercios individuales',
    priceUSD: 14.99,
    priceLabel: '$14.99 / mes',
    summary:
      '1 entidad / RIF activo con Producción Básica (lotes, costo unitario y ganancia), Prorrateo, Guías paso a paso, caja, inventario CPP, tasa BCV y respaldo JSON.',
    maxCompanies: 1,
    maxCompaniesLabel: '1 entidad / RIF activo',
    highlights: [
      '1 entidad / RIF activo',
      'Producción Básica (lotes paso a paso, costo unitario y calculadora de ganancia)',
      'Prorrateo de gastos compartidos y Guías Educativas simples',
      'Caja, bancos básicos, inventario (CPP), tasa BCV y asistente contable',
      'Respaldo completo local (JSON) y exportación a Google Sheets / CSV',
    ],
    accentTextClass: 'text-sky-300',
    badgeClass: 'bg-sky-950/70 text-sky-200 border border-sky-500/40',
    borderClass: 'border-sky-500/40',
  },
  empresa_pro: {
    id: 'empresa_pro',
    name: 'Empresa Pro (Profesional)',
    audience: 'Para negocios con contabilidad completa, fiscal SENIAT y nómina',
    priceUSD: 34.99,
    priceLabel: '$34.99 / mes',
    summary:
      'Incluye Producción Completa (asientos automáticos en Libro Diario y reparto CIF entre órdenes), Estados Financieros, Flujo de Efectivo, Fiscal IVA/ISLR/Forma 30, Nómina LOTTT y Auditor.',
    maxCompanies: 1,
    maxCompaniesLabel: '1 entidad / RIF activo',
    highlights: [
      'Todo lo incluido en Emprendedor + Producción Completa en Libro Diario',
      'Libro Diario & Mayor, Plan de Cuentas y Estados Financieros VEN-NIF PYME',
      'Fiscal SENIAT: IVA, ISLR (Decreto 1.808), Forma 30, IGTF y Libros Compras/Ventas',
      'Nómina LOTTT, Prestaciones Sociales, Conciliación Bancaria y Flujo de Efectivo',
      'Auditor Contable & Fiscal y exportación Office (.xlsx), PDF e impresión',
    ],
    accentTextClass: 'text-[#f5de8f]',
    badgeClass: 'bg-[#2a2210] text-[#f5de8f] border border-[#d4af37]/50',
    borderClass: 'border-[#d4af37]/60',
  },
  firma_contable: {
    id: 'firma_contable',
    name: 'Firma Contable (Multiempresa)',
    audience: 'Para contadores independientes, firmas y asesoría multiempresa',
    priceUSD: 69.99,
    priceLabel: '$69.99 / mes',
    summary:
      'Múltiples empresas y RIF de clientes con todos los módulos del Plan Profesional por entidad, respaldo completo y exportación multi-formato.',
    maxCompanies: null,
    maxCompaniesLabel: 'Múltiples empresas y RIF de clientes',
    highlights: [
      'Múltiples empresas y RIF de clientes sin límite operativo',
      'Todos los módulos del Plan Profesional (Empresa Pro) habilitados por entidad',
      'Auditoría y tableros multi-entidad + respaldo completo JSON',
      'Exportación multi-formato (.xlsx, CSV, Google Sheets, PDF e impresión)',
    ],
    accentTextClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-950/70 text-emerald-200 border border-emerald-500/50',
    borderClass: 'border-emerald-500/50',
  },
};

export const PLANS_LIST: PlanDefinition[] = [
  PLANS_CATALOG.emprendedor,
  PLANS_CATALOG.empresa_pro,
  PLANS_CATALOG.firma_contable,
];

export const FEATURE_DEFINITIONS: Record<
  FeatureKey,
  { label: string; description: string; minPlan: SubscriptionPlanId }
> = {
  dashboard: {
    label: 'Tablero Principal',
    description: 'Resumen financiero y métricas clave de la empresa activa.',
    minPlan: 'emprendedor',
  },
  voice_photo_capture: {
    label: 'Captura por Voz y Escáner Foto/PDF',
    description: 'Dictado por nota de voz y lectura óptica de facturas físicas o PDF.',
    minPlan: 'emprendedor',
  },
  conversational_basic: {
    label: 'Registro Rápido / Asistente Contable',
    description: 'Registro guiado de operaciones cotidianas con asistente contable.',
    minPlan: 'emprendedor',
  },
  cash_basic: {
    label: 'Gestión de Cajas (General, Chica y Divisas)',
    description: 'Control básico de movimientos de efectivo en bolívares y divisas.',
    minPlan: 'emprendedor',
  },
  bcv_rate: {
    label: 'Tasa Oficial BCV e Histórico',
    description: 'Sincronización de tasa BCV oficial o manual y conversión dual.',
    minPlan: 'emprendedor',
  },
  calculator_basic: {
    label: 'Calculadora Fiscal SENIAT',
    description: 'Cálculos rápidos de IVA, IGTF y conversión Bs./USD.',
    minPlan: 'emprendedor',
  },
  google_sheets_export: {
    label: 'Exportación a Google Sheets',
    description: 'Envío de hojas de cálculo contables a Google Drive / Sheets.',
    minPlan: 'emprendedor',
  },
  inventarios_catalog: {
    label: 'Catálogo de Productos e Inventario (CPP)',
    description: 'Gestión de productos, stock mínimo y costo promedio ponderado.',
    minPlan: 'emprendedor',
  },
  backup_restore: {
    label: 'Respaldo y Restauración JSON',
    description: 'Copia de seguridad completa descargable y recuperación segura.',
    minPlan: 'emprendedor',
  },
  seniat_center: {
    label: 'Centro de Referencia SENIAT',
    description: 'Consulta normativa tributaria y calendario referencial.',
    minPlan: 'emprendedor',
  },
  general_ledger: {
    label: 'Libro Diario, Libro Mayor y Plan de Cuentas',
    description: 'Contabilidad formal por partida doble, mayor analítico y catálogo contable.',
    minPlan: 'empresa_pro',
  },
  fiscal_books: {
    label: 'Libros de Compras y Ventas SENIAT',
    description: 'Control fiscal de IVA, retenciones, recibos e integración con inventario.',
    minPlan: 'empresa_pro',
  },
  bank_reconciliation: {
    label: 'Conciliación Bancaria',
    description: 'Cruce entre extractos bancarios y registros contables del mayor.',
    minPlan: 'empresa_pro',
  },
  financial_statements: {
    label: 'Estados Financieros VEN-NIF PYME',
    description: 'Balance de Comprobación, Estado de Resultados y Situación Financiera.',
    minPlan: 'empresa_pro',
  },
  cash_flow: {
    label: 'Estado de Flujo de Efectivo (Sección 7)',
    description: 'Clasificación de actividades de operación, inversión y financiación.',
    minPlan: 'empresa_pro',
  },
  vat_closure_forma30: {
    label: 'Cierre Fiscal y Forma 30 IVA',
    description: 'Borrador de declaración mensual/quincenal de IVA y cierre de período.',
    minPlan: 'empresa_pro',
  },
  islr_retentions: {
    label: 'Retenciones ISLR (Decreto 1.808)',
    description: 'Cálculo con U.T. configurable, sustraendo y comprobantes XML/ARC.',
    minPlan: 'empresa_pro',
  },
  obligations_calendar: {
    label: 'Calendario de Obligaciones y Parafiscales',
    description: 'Seguimiento de vencimientos SENIAT, IVSS, FAOV, INCES y Alcaldía.',
    minPlan: 'empresa_pro',
  },
  payroll_benefits: {
    label: 'Nómina, Prestaciones, Fideicomiso y Parafiscales',
    description: 'Recibos Art. 106 LOTTT, cálculo dual de prestaciones, utilidades y finiquitos.',
    minPlan: 'empresa_pro',
  },
  smart_audit: {
    label: 'Auditor Contable & Fiscal por Lapso',
    description: 'Revisión inteligente de consistencia contable, plan de cuentas y brechas fiscales.',
    minPlan: 'empresa_pro',
  },
  office_and_print: {
    label: 'Exportación Office (.xlsx / Word / Docs) e Impresión Directa',
    description: 'Descarga de Dossier Excel, reportes en Word/Google Docs e impresión directa de comprobantes.',
    minPlan: 'empresa_pro',
  },
  multi_company: {
    label: 'Gestión de Múltiples Empresas / Clientes',
    description: 'Registro y administración simultánea de múltiples entidades o clientes fiscales.',
    minPlan: 'firma_contable',
  },
  multi_entity_audit: {
    label: 'Auditoría y Reportes Multi-Entidad',
    description: 'Tablero consolidado de auditoría, vencimientos y saldos por cada cliente de la firma.',
    minPlan: 'firma_contable',
  },
  cost_proration: {
    label: 'Prorrateo de Gastos y Costos',
    description: 'Distribución proporcional por porcentaje, monto fijo o peso hacia lotes y gastos.',
    minPlan: 'emprendedor',
  },
  production_accounting: {
    label: 'Producción Básica (Lotes, Costo Unitario y Ganancia)',
    description: 'Cálculo de lotes paso a paso, costo unitario, calculadora de precio y exportación CSV.',
    minPlan: 'emprendedor',
  },
  accounting_guide: {
    label: 'Guías Educativas Contables y SENIAT',
    description: 'Explicaciones paso a paso en palabras simples sobre costos, prorrateo, IVA, ISLR y retenciones.',
    minPlan: 'emprendedor',
  },
};

export const MODULE_FEATURE_MAP: Record<AppModuleId, FeatureKey> = {
  dashboard: 'dashboard',
  conversational: 'conversational_basic',
  diario_mayor: 'general_ledger',
  libros_iva: 'fiscal_books',
  conciliacion: 'bank_reconciliation',
  estados_financieros: 'financial_statements',
  inventarios: 'inventarios_catalog',
  declaracion_iva: 'vat_closure_forma30',
  retenciones_islr: 'islr_retentions',
  seniat_ref: 'seniat_center',
  obligaciones: 'obligations_calendar',
  plan_cuentas: 'general_ledger',
  nomina: 'payroll_benefits',
  caja: 'cash_basic',
  flujo_efectivo: 'cash_flow',
  prorrateo: 'cost_proration',
  produccion: 'production_accounting',
  guia_contable: 'accounting_guide',
  auditoria: 'smart_audit',
};

export function resolveUserPlan(user?: UserAccount | null): SubscriptionPlanId {
  if (user?.planId && PLANS_CATALOG[user.planId]) {
    return user.planId;
  }
  try {
    const saved = localStorage.getItem(ACTIVE_PLAN_STORAGE_KEY);
    if (saved && (saved === 'emprendedor' || saved === 'empresa_pro' || saved === 'firma_contable')) {
      return saved;
    }
  } catch {
    // ignore storage read error
  }
  return 'firma_contable';
}

export function persistLocalPlan(planId: SubscriptionPlanId): void {
  try {
    localStorage.setItem(ACTIVE_PLAN_STORAGE_KEY, planId);
  } catch {
    // ignore storage write error
  }
}

export function hasPlanFeature(planId: SubscriptionPlanId, feature: FeatureKey): boolean {
  const minPlan = FEATURE_DEFINITIONS[feature]?.minPlan || 'emprendedor';
  return PLAN_ORDER[planId] >= PLAN_ORDER[minPlan];
}

export function getRequiredPlanForFeature(feature: FeatureKey): PlanDefinition {
  const minPlan = FEATURE_DEFINITIONS[feature]?.minPlan || 'empresa_pro';
  return PLANS_CATALOG[minPlan];
}

export function canCreateMoreCompanies(planId: SubscriptionPlanId, currentCount: number): boolean {
  const limit = PLANS_CATALOG[planId]?.maxCompanies;
  if (limit === null || limit === undefined) return true;
  return currentCount < limit;
}

export function getPlanGateMessage(
  currentPlanId: SubscriptionPlanId,
  feature: FeatureKey
): {
  title: string;
  message: string;
  currentPlan: PlanDefinition;
  requiredPlan: PlanDefinition;
  featureLabel: string;
  featureDescription: string;
} {
  const def = FEATURE_DEFINITIONS[feature];
  const currentPlan = PLANS_CATALOG[currentPlanId];
  const requiredPlan = PLANS_CATALOG[def.minPlan];
  return {
    title: `${def.label} requiere Plan ${requiredPlan.name}`,
    message: `Tu plan actual (${currentPlan.name}) no incluye "${def.label}". Esta función está disponible a partir del plan ${requiredPlan.name}.`,
    currentPlan,
    requiredPlan,
    featureLabel: def.label,
    featureDescription: def.description,
  };
}

// ==========================================
// DATOS DE PAGO CONFIGURABLES Y LICENCIAS
// ==========================================

export const DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG: SubscriptionPaymentConfig = {
  pagoMovil: {
    bankName: 'Banesco (0134)',
    documentId: 'J-50123456-0',
    phone: '0414-000.00.00',
    holderName: 'Contabilidad Fácil Sistemas, C.A.',
  },
  bankTransfer: {
    bankName: 'Banco Mercantil (0105)',
    accountNumber: '0105-0000-00-0000000000',
    accountType: 'Corriente',
    holderName: 'Contabilidad Fácil Sistemas, C.A.',
    documentId: 'J-50123456-0',
  },
  foreignCurrency: {
    preferredChannelsLabel: 'Zelle / Binance Pay / Efectivo USD',
    zelleEmail: 'pagos@contabilidadfacil.ve',
    zelleHolder: 'Contabilidad Fácil LLC',
    binanceIdOrEmail: 'pagos@contabilidadfacil.ve',
    cashNotes: 'Efectivo USD en taquilla autorizada / entrega acordada previa cita.',
  },
  whatsappSupportNumber: '584126539211',
};

export function getSubscriptionPaymentConfig(): SubscriptionPaymentConfig {
  try {
    const raw = localStorage.getItem(PAYMENT_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG;
    const parsed = JSON.parse(raw);
    const savedContact = String(parsed?.whatsappSupportNumber || '').trim();
    const resolvedContact =
      !savedContact || savedContact === '584140000000'
        ? DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG.whatsappSupportNumber
        : savedContact;
    return {
      pagoMovil: {
        ...DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG.pagoMovil,
        ...(parsed?.pagoMovil || {}),
      },
      bankTransfer: {
        ...DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG.bankTransfer,
        ...(parsed?.bankTransfer || {}),
      },
      foreignCurrency: {
        ...DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG.foreignCurrency,
        ...(parsed?.foreignCurrency || {}),
      },
      whatsappSupportNumber: resolvedContact,
    };
  } catch {
    return DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG;
  }
}

export function saveSubscriptionPaymentConfig(config: SubscriptionPaymentConfig): void {
  try {
    localStorage.setItem(PAYMENT_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage write error
  }
}

export function resetSubscriptionPaymentConfig(): SubscriptionPaymentConfig {
  saveSubscriptionPaymentConfig(DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG);
  return DEFAULT_SUBSCRIPTION_PAYMENT_CONFIG;
}

export function getPaymentReports(): PaymentReportRecord[] {
  try {
    const raw = localStorage.getItem(PAYMENT_REPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePaymentReport(report: PaymentReportRecord): PaymentReportRecord[] {
  const existing = getPaymentReports();
  const updated = [report, ...existing].slice(0, 30);
  try {
    localStorage.setItem(PAYMENT_REPORTS_STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage write error
  }
  return updated;
}

export function getActiveLicense(): ActiveLicenseRecord | null {
  try {
    const raw = localStorage.getItem(ACTIVE_LICENSE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.code === 'string' &&
      (parsed.planId === 'emprendedor' ||
        parsed.planId === 'empresa_pro' ||
        parsed.planId === 'firma_contable')
    ) {
      return parsed as ActiveLicenseRecord;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveActiveLicense(license: ActiveLicenseRecord): void {
  try {
    localStorage.setItem(ACTIVE_LICENSE_STORAGE_KEY, JSON.stringify(license));
  } catch {
    // ignore storage write error
  }
}

export function clearActiveLicense(): void {
  try {
    localStorage.removeItem(ACTIVE_LICENSE_STORAGE_KEY);
  } catch {
    // ignore storage remove error
  }
}

export function validateLicenseCode(
  rawCode: string
):
  | { valid: true; planId: SubscriptionPlanId; normalizedCode: string }
  | { valid: false; error: string } {
  const normalized = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) {
    return {
      valid: false,
      error: 'Ingrese un código de licencia válido (ej. CF-PRO-2026A1).',
    };
  }

  let planId: SubscriptionPlanId | null = null;
  let suffix = '';

  if (normalized.startsWith('CF-EMP-')) {
    planId = 'emprendedor';
    suffix = normalized.slice('CF-EMP-'.length);
  } else if (normalized.startsWith('CF-PRO-')) {
    planId = 'empresa_pro';
    suffix = normalized.slice('CF-PRO-'.length);
  } else if (normalized.startsWith('CF-FIRMA-')) {
    planId = 'firma_contable';
    suffix = normalized.slice('CF-FIRMA-'.length);
  }

  if (!planId) {
    return {
      valid: false,
      error:
        'Prefijo no reconocido. El código debe iniciar con CF-EMP- (Emprendedor), CF-PRO- (Empresa Pro) o CF-FIRMA- (Firma Contable).',
    };
  }

  const cleanSuffix = suffix.replace(/-/g, '');
  if (cleanSuffix.length < 4 || !/^[A-Z0-9-]+$/.test(suffix)) {
    return {
      valid: false,
      error:
        'Formato de código incompleto. Verifique los caracteres alfanuméricos después del prefijo (mínimo 4 caracteres, ej. CF-PRO-8492A).',
    };
  }

  return {
    valid: true,
    planId,
    normalizedCode: normalized,
  };
}

