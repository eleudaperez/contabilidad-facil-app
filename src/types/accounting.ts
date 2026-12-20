/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BillingSeries {
  id: string;
  name: string;
  prefix: string;
  nextInvoiceNumber: number;
  nextControlNumber: number;
  description: string;
  invoicingMethod: 'portal_app_seniat' | 'proveedor_tecnologico' | 'maquina_fiscal' | 'forma_libre';
}

export interface FiscalParams {
  vatGeneral: number; // 16%
  vatReduced: number; // 8%
  vatAdditional: number; // 31%
  igtfRate: number; // 3%
  specialRetentionDefault: number; // 75% or 100%
  utValueVES?: number; // Valor Unidad Tributaria (U.T.) en Bs. (por defecto Bs. 43,00)
  islrCorrelativeNext?: number; // Próximo número correlativo para comprobantes de retención ISLR
  allowManualOverrides: boolean;
  notes: string;
}

export interface NotificationChannel {
  inApp: boolean; // Notificaciones en la propia aplicación (campana, alertas, banners)
  email: boolean; // Notificaciones por correo electrónico
}

export interface NotificationSettings {
  // Canales y preferencias generales
  globalInApp: boolean;
  globalEmail: boolean;
  notificationEmail: string; // Correo de destino (ej: elepe78@gmail.com)
  emailDigestFrequency: 'inmediato' | 'diario' | 'semanal';

  // 1. Umbral: Saldo Mínimo de Caja & Bancos
  minCashBalanceVES: number; // Saldo mínimo en Bs. (ej: 15.000 Bs.)
  enableMinCashAlert: boolean;
  minCashChannels: NotificationChannel;

  // 2. Umbral: Días antes de vencimiento de IVA (Forma 30 SENIAT)
  vatDeadlineDaysBefore: number; // Días de anticipación (ej: 5 días antes)
  enableVatDeadlineAlert: boolean;
  vatDeadlineChannels: NotificationChannel;

  // 3. Umbral: Días antes para enterar retenciones de IVA (Quincenal Contribuyentes Especiales)
  retentionDeadlineDaysBefore: number; // Días de anticipación (ej: 3 días antes)
  enableRetentionDeadlineAlert: boolean;
  retentionDeadlineChannels: NotificationChannel;

  // 4. Umbral: Días máximos tolerados sin comprobante de retención de clientes
  uncollectedRetentionMaxDays: number; // Días tolerados (ej: 7 días)
  enableUncollectedRetentionAlert: boolean;
  uncollectedRetentionChannels: NotificationChannel;

  // 5. Umbral: Días máximos y monto para partidas bancarias no conciliadas
  unreconciledBankMaxDays: number; // Días sin conciliar (ej: 5 días)
  unreconciledBankMinAmountVES: number; // Monto mínimo en Bs. (ej: 500 Bs.)
  enableUnreconciledBankAlert: boolean;
  unreconciledBankChannels: NotificationChannel;

  // 6. Umbral: Stock Mínimo de Inventario (CPP)
  enableLowStockAlert: boolean;
  lowStockChannels: NotificationChannel;

  // Auditoría de envíos
  lastEmailNotificationSent?: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  globalInApp: true,
  globalEmail: true,
  notificationEmail: 'elepe78@gmail.com',
  emailDigestFrequency: 'inmediato',

  minCashBalanceVES: 15000,
  enableMinCashAlert: true,
  minCashChannels: { inApp: true, email: true },

  vatDeadlineDaysBefore: 5,
  enableVatDeadlineAlert: true,
  vatDeadlineChannels: { inApp: true, email: true },

  retentionDeadlineDaysBefore: 3,
  enableRetentionDeadlineAlert: true,
  retentionDeadlineChannels: { inApp: true, email: true },

  uncollectedRetentionMaxDays: 7,
  enableUncollectedRetentionAlert: true,
  uncollectedRetentionChannels: { inApp: true, email: false },

  unreconciledBankMaxDays: 5,
  unreconciledBankMinAmountVES: 500,
  enableUnreconciledBankAlert: true,
  unreconciledBankChannels: { inApp: true, email: false },

  enableLowStockAlert: true,
  lowStockChannels: { inApp: true, email: false },
};

export interface Company {
  id: string;
  name: string;
  rif: string; // e.g. J-40192837-1
  address: string;
  phone: string;
  email: string;
  businessType: 'Comercial' | 'Servicios' | 'Manufactura' | 'Farmacia/Salud' | 'Alimentos';
  isSpecialTaxpayer: boolean; // Contribuyente Especial (padrón SENIAT)
  retentionRate: number; // 75 or 100
  defaultInvoicingMethod: 'portal_app_seniat' | 'proveedor_tecnologico' | 'maquina_fiscal' | 'forma_libre';
  series: BillingSeries[];
  activeSeriesId: string;
  fiscalPeriod: string; // e.g. "2026-10"
  fiscalParams: FiscalParams;
  notificationSettings?: NotificationSettings;
  laborMunicipalParams?: LaborMunicipalParams;
  logoUrl?: string;
  isSampleData?: boolean;
  createdAt: string;
}

export type ObligationEntity = 'IVSS' | 'BANAVIH' | 'INCES' | 'ISSO' | 'MINPPTRASS' | 'ALCALDIA' | 'SENIAT';
export type ObligationFrequency = 'quincenal' | 'mensual' | 'trimestral' | 'anual' | 'eventual';
export type ObligationStatus = 'pendiente' | 'pagada' | 'vencida';

export interface ObligationPaymentReceipt {
  fileName: string;
  fileSize?: number;
  fileType?: string;
  dataUrl: string; // base64 string
  uploadedAt: string;
}

export interface ObligationItem {
  id: string;
  companyId: string;
  entity: ObligationEntity;
  name: string;
  description: string;
  frequency: ObligationFrequency;
  dueDate: string; // YYYY-MM-DD
  estimatedAmountVES: number;
  status: ObligationStatus;
  officialPortalUrl: string;
  isLaborObligation: boolean;
  notes?: string;
  paidDate?: string;
  paymentReference?: string;
  paymentAmountVES?: number;
  bankUsed?: string;
  receipt?: ObligationPaymentReceipt;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface LaborMunicipalParams {
  hasEmployees: boolean;
  minUrbanSalaryVES: number;
  monthlyPayrollBaseVES: number;
  quarterlyPayrollBaseVES?: number;
  employeesCount: number;
  ivssRiskClass: 1 | 2 | 3;
  ivssWorkerRate: number;
  ivssCapSalaries: number;
  paroForzosoWorkerRate: number;
  paroForzosoEmployerRate: number;
  paroForzosoCapSalaries: number;
  faovWorkerRate: number;
  faovEmployerRate: number;
  incesEmployerRate: number;
  incesWorkerRate: number;
  municipalityName: string;
  municipalityDueDay: number;
  municipalityActivityRate: number;
  municipalityGrossIncomeEstimateVES: number;
  municipalityPortalUrl?: string;
  rnetSolvencyExpirationDate: string;
  rnetRegistrationNumber?: string;
  advanceReminderDays: number;
  // LOTTT Bloque 2 Parametros
  foodAllowanceMonthlyVES: number; // Cestaticket Socialista mensual de referencia
  profitSharingDaysLOTTT: number; // Días de utilidades (mínimo legal 30 días)
  vacationBonusBaseDaysLOTTT: number; // Días base bono vacacional (mínimo 15 días)
  bcvInterestRateSeveranceAnnual: number; // Tasa activa promedio BCV para prestaciones sociales (ej. 52.5% anual)
  settlementPaymentDaysLimit: number; // Límite legal pago finiquito (5 días continuos según Art. 142 LOTTT)
  fideicomisoDefaultModality: 'fideicomiso_banco' | 'fondo_prestaciones' | 'contabilidad_empresa';
}

export const DEFAULT_LABOR_MUNICIPAL_PARAMS: LaborMunicipalParams = {
  hasEmployees: true,
  minUrbanSalaryVES: 130,
  monthlyPayrollBaseVES: 42000,
  quarterlyPayrollBaseVES: 126000,
  employeesCount: 3,
  ivssRiskClass: 2,
  ivssWorkerRate: 4,
  ivssCapSalaries: 5,
  paroForzosoWorkerRate: 0.5,
  paroForzosoEmployerRate: 2,
  paroForzosoCapSalaries: 10,
  faovWorkerRate: 1,
  faovEmployerRate: 2,
  incesEmployerRate: 2,
  incesWorkerRate: 0.5,
  municipalityName: 'Municipio Chacao',
  municipalityDueDay: 15,
  municipalityActivityRate: 1.5,
  municipalityGrossIncomeEstimateVES: 120000,
  municipalityPortalUrl: 'https://sedat.chacao.gob.ve/',
  rnetSolvencyExpirationDate: '2026-12-31',
  rnetRegistrationNumber: 'RNET-2026-44910',
  advanceReminderDays: 5,
  // Bloque 2 Defaults
  foodAllowanceMonthlyVES: 1800, // Ref. Cestaticket indexado en Bs.
  profitSharingDaysLOTTT: 30, // 30 días según mínimo legal LOTTT
  vacationBonusBaseDaysLOTTT: 15, // 15 días según LOTTT
  bcvInterestRateSeveranceAnnual: 52.5, // Tasa referencial activa BCV
  settlementPaymentDaysLimit: 5, // 5 días continuos Art. 142 LOTTT
  fideicomisoDefaultModality: 'contabilidad_empresa',
};

// ==========================================
// BLOQUE 2: MODELOS DE NÓMINA Y PRESTACIONES
// ==========================================

export interface Employee {
  id: string;
  companyId: string;
  firstName: string;
  lastName: string;
  idNumber: string; // Cédula de Identidad (ej. V-18.492.011) - IDENTIFICADOR, NO MONTO
  hireDate: string; // YYYY-MM-DD
  position: string; // Cargo
  monthlySalaryVES: number; // Salario normal mensual
  contractType: 'indeterminado' | 'determinado' | 'obra';
  status: 'activo' | 'egresado';
  terminationDate?: string;
  terminationReason?:
    | 'renuncia'
    | 'despido_injustificado'
    | 'despido_justificado'
    | 'mutuo_acuerdo'
    | 'fin_contrato';
  bankName?: string;
  bankAccountNumber?: string; // Número de cuenta - IDENTIFICADOR, NO MONTO
  vacationBonusDaysCustom?: number;
  profitSharingDaysCustom?: number;
  fideicomisoOption?: 'fideicomiso_banco' | 'fondo_prestaciones' | 'contabilidad_empresa';
  fideicomisoBankName?: string;
  fideicomisoAccountNumber?: string;
  fideicomisoAccountBalanceVES?: number;
  isSampleData?: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PayrollSlip {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeIdNumber: string;
  position: string;
  hireDate?: string;
  monthlySalaryVES: number;
  baseSalaryPeriodVES: number;
  foodAllowanceVES: number; // Cestaticket Socialista
  overtimeOrBonusesVES: number;
  totalEarningsVES: number;
  // Deducciones legales al trabajador
  ivssWorkerVES: number; // 4%
  paroForzosoWorkerVES: number; // 0.5%
  faovWorkerVES: number; // 1%
  islrWorkerVES?: number; // Retención ISLR (si aplica)
  otherDeductionsVES: number;
  totalDeductionsVES: number;
  netPayVES: number;
  // Aportes Patronales
  ivssEmployerVES: number;
  paroForzosoEmployerVES: number;
  faovEmployerVES: number;
  incesEmployerVES: number;
  totalEmployerContributionsVES: number;
}

export interface PayrollPeriod {
  id: string;
  companyId: string;
  frequency: 'quincenal' | 'mensual';
  periodNumber: number; // Quincena 1 o 2, o Mes 1..12
  year: number;
  month: number;
  periodStartDate: string;
  periodEndDate: string;
  paymentDate: string;
  notes?: string;
  status: 'borrador' | 'confirmada';
  slips: PayrollSlip[];
  totalGrossSalaryVES: number;
  totalFoodAllowanceVES: number;
  totalWorkerDeductionsVES: number;
  totalNetPayVES: number;
  totalEmployerCostVES: number;
  journalEntryId?: string;
  createdAt: string;
}

export interface BenefitAdvance {
  id: string;
  companyId: string;
  employeeId: string;
  employeeName: string;
  type: 'prestaciones' | 'utilidades';
  date: string;
  amountVES: number;
  reason: string; // Para vivienda, salud, educación (prestaciones) o anticipo navideño (utilidades)
  voucherReference?: string;
  bankUsed?: string;
  notes?: string;
  journalEntryId?: string;
  isSampleData?: boolean;
  createdAt: string;
}

export interface TrustQuarterlyRecord {
  id: string;
  companyId: string;
  employeeId: string;
  employeeName: string;
  year: number;
  quarter: 1 | 2 | 3 | 4;
  quarterLabel: string; // "I Trimestre 2026 (Ene-Mar)"
  depositDueDate: string;
  daysGuaranteed: number; // 15 días base + 2 adicionales por año a partir del 2do
  integralSalaryDailyVES: number;
  depositAmountVES: number;
  interestRateMonthly: number;
  interestEarnedVES: number;
  advancesDeductedVES: number;
  accumulatedBalanceVES: number;
  modality: 'fideicomiso_banco' | 'fondo_prestaciones' | 'contabilidad_empresa';
  isDeposited: boolean;
  depositedDate?: string;
  depositReference?: string;
  notes?: string;
}

export interface SettlementRecord {
  id: string;
  companyId: string;
  employeeId: string;
  employeeName: string;
  employeeIdNumber: string;
  position: string;
  hireDate: string;
  terminationDate: string;
  terminationReason:
    | 'renuncia'
    | 'despido_injustificado'
    | 'despido_justificado'
    | 'mutuo_acuerdo'
    | 'fin_contrato';
  yearsServed: number;
  monthsServed: number;
  daysServed: number;
  totalDaysServed: number;
  normalSalaryMonthlyVES: number;
  normalSalaryDailyVES: number;
  vacationBonusDays: number;
  profitSharingDays: number;
  alicuotaBonoVacacionalDiariaVES: number;
  alicuotaUtilidadesDiariaVES: number;
  integralSalaryDailyVES: number;
  integralSalaryMonthlyVES: number;
  // Sistema Dual Art. 142 LOTTT
  severanceGarantiaTotalVES: number;
  severanceGarantiaDays: number;
  severanceGarantiaAdditionalDays: number;
  severanceInterestVES: number;
  severanceRetroactivoTotalVES: number;
  severanceRetroactivoDays: number;
  severanceChosenSystem: 'garantia' | 'retroactivo' | 'fraccion_menor_3_meses';
  severanceComparisonExplanation: string;
  severancePayableGrossVES: number;
  // Vacaciones y Bono Vacacional
  vacationPendingDays: number;
  vacationPendingAmountVES: number;
  vacationBonusDaysDue: number;
  vacationBonusAmountVES: number;
  // Utilidades Fraccionadas
  profitSharingMonths: number;
  profitSharingAmountVES: number;
  incesWorkerDeductionUtilidadesVES: number; // 0.5%
  // Anticipos y Deducciones
  advancesSeveranceDeductedVES: number;
  advancesProfitSharingDeductedVES: number;
  otherDeductionsVES: number;
  // Totales
  totalGrossVES: number;
  totalDeductionsVES: number;
  totalNetSettlementVES: number;
  paymentDeadlineDate: string; // 5 días continuos según Art. 142 LOTTT
  journalEntryId?: string;
  googleDocUrl?: string;
  status: 'borrador' | 'pagada';
  notes?: string;
  createdAt: string;
}

export interface JournalLine {
  id: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  companyId: string;
  entryNumber: number;
  date: string;
  description: string;
  referenceDoc: string;
  lines: JournalLine[];
  currencyOrigin: 'VES' | 'USD';
  amountUSD?: number;
  amountVES: number;
  bcvRate: number;
  bcvRateDate?: string; // Fecha de la tasa BCV utilizada (ej. '2026-10-02')
  bcvRateSource?: 'AUTO' | 'MANUAL';
  bcvRateNotes?: string; // ej. "Tasa oficial de la fecha" o "tasa vigente (última publicada)" o "Tasa manual"
  isSampleData?: boolean; // Marca si es dato de ejemplo
  linkedInvoiceId?: string;
  paymentType?: 'cobro_venta' | 'pago_compra' | 'costo_ventas';
  createdAt: string;
}

export type InventoryVatCondition = 'exento' | 'general_16' | 'reducida_8' | 'adicional_31';

export interface InvoiceCatalogLine {
  id: string;
  itemId?: string;
  sku?: string;
  name: string;
  unit?: string;
  quantity: number;
  unitPriceVES: number;
  unitPriceUSD?: number;
  unitCostCPP_VES?: number;
  vatCondition: InventoryVatCondition;
  vatRate: number; // 0, 16, 8, 31
  subtotalVES: number;
  vatAmountVES: number;
  totalLineVES: number;
}

export interface FiscalInvoice {
  id: string;
  companyId: string;
  book: 'VENTAS' | 'COMPRAS';
  operationNumber: number;
  operationDate: string;
  invoiceNumber: string;
  controlNumber: string;
  series: string;
  documentType: 'Factura' | 'Nota de Débito' | 'Nota de Crédito' | 'Certificado de Débito';
  affectedInvoiceNumber?: string;
  partyRif: string; // RIF cliente o proveedor
  partyName: string;
  partyType: 'Contribuyente' | 'No Contribuyente' | 'Sujeto Pasivo Especial';
  invoicingMethodUsed: string;
  
  // Tax breakdown in Bolívares (VES)
  totalWithVat: number; // Total factura con IVA
  exemptAmount: number; // Monto exento o exonerado
  baseGeneral: number; // Base 16%
  vatGeneral: number; // Impuesto 16%
  baseReduced: number; // Base 8%
  vatReduced: number; // Impuesto 8%
  baseAdditional: number; // Base 31%
  vatAdditional: number; // Impuesto 31%
  igtfAmount: number; // IGTF 3% si pagó en divisas
  vatRetained: number; // Retención de IVA soportada o efectuada
  retentionVoucherNumber?: string;
  retentionDate?: string;

  // Catalog line items & payment currency
  lineItems?: InvoiceCatalogLine[];
  paymentCurrency?: 'VES' | 'USD' | 'MIXTO';
  isReceipt?: boolean;
  inventoryAdjusted?: boolean;
  costOfSalesEntryId?: string;

  // Reference in USD
  usdReferenceAmount?: number;
  bcvRate: number;
  bcvRateDate?: string;
  bcvRateSource?: 'AUTO' | 'MANUAL';
  bcvRateNotes?: string;
  isSampleData?: boolean;
  journalEntryId?: string;
  importBatchId?: string; // ID del lote de importación para trazabilidad y deshacer
  notes?: string;
}

export interface InvoiceImportBatch {
  id: string;
  companyId: string;
  importedAt: string;
  fileName: string;
  book: 'VENTAS' | 'COMPRAS';
  invoicesCount: number;
  skippedCount: number;
  replacedCount: number;
  totalBaseVES: number;
  totalVatVES: number;
  totalWithVatVES: number;
  invoiceIds: string[];
  journalEntryIds: string[];
}

export interface InventoryItem {
  id: string;
  companyId: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  currentStock: number;
  weightedAverageCostVES: number; // CPP en Bs.
  costUSD?: number;
  lastPurchasePriceUSD?: number;
  salePriceVES: number;
  salePriceUSD?: number;
  isVatExempt: boolean;
  vatCondition?: InventoryVatCondition;
  minStockAlert: number;
  isSampleData?: boolean;
}

export interface InventoryMovement {
  id: string;
  companyId: string;
  itemId: string;
  date: string;
  type: 'ENTRADA' | 'SALIDA' | 'AJUSTE';
  quantity: number;
  unitCostVES: number;
  totalCostVES: number;
  referenceDoc: string;
  reason: string;
}

export interface BankStatementItem {
  id: string;
  companyId: string;
  date: string;
  bankName: string;
  reference: string;
  description: string;
  amount: number; // Positivo = crédito/abono, Negativo = débito/cargo
  isReconciled: boolean;
  matchedEntryId?: string;
  isSampleData?: boolean;
  notes?: string;
}

export interface AccountCatalogItem {
  code: string;
  name: string;
  type: 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESOS' | 'COSTOS' | 'GASTOS' | 'Activo' | 'Pasivo' | 'Patrimonio' | 'Ingresos' | 'Costos' | 'Gastos';
  subType: string;
  level: number;
  parentCode?: string;
  isActive?: boolean;
  isCustom?: boolean;
  notes?: string;
  companyId?: string;
}

export interface ProposedNewAccount {
  code: string;
  name: string;
  type: 'ACTIVO' | 'PASIVO' | 'PATRIMONIO' | 'INGRESOS' | 'COSTOS' | 'GASTOS' | 'Activo' | 'Pasivo' | 'Patrimonio' | 'Ingresos' | 'Costos' | 'Gastos';
  parentCode?: string;
  reason: string;
}

export type SubscriptionPlanId = 'emprendedor' | 'empresa_pro' | 'firma_contable';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: 'contador' | 'cliente';
  planId?: SubscriptionPlanId;
  licenseCode?: string;
  licenseActivatedAt?: string;
  cpcNumber?: string; // Carnet Colegio Contadores Públicos
  rif?: string; // RIF profesional del contador (ej. V-12345678-9)
  phone?: string;
  assignedCompanyIds: string[];
}

export type SubscriptionPaymentMethodType =
  | 'pago_movil'
  | 'transferencia_ves'
  | 'zelle'
  | 'binance_pay'
  | 'efectivo_usd';

export interface SubscriptionPaymentConfig {
  pagoMovil: {
    bankName: string;
    documentId: string; // Cédula o RIF
    phone: string;
    holderName: string;
  };
  bankTransfer: {
    bankName: string;
    accountNumber: string;
    accountType: 'Corriente' | 'Ahorro';
    holderName: string;
    documentId: string;
  };
  foreignCurrency: {
    preferredChannelsLabel: string; // ej. Zelle / Binance Pay / Efectivo USD
    zelleEmail: string;
    zelleHolder: string;
    binanceIdOrEmail: string;
    cashNotes: string;
  };
  whatsappSupportNumber: string; // Ej. 584141234567
}

export interface PaymentReportRecord {
  id: string;
  planId: SubscriptionPlanId;
  planName: string;
  amountUSD: number;
  amountVES: number;
  bcvRateUsed: number;
  method: SubscriptionPaymentMethodType;
  referenceNumber: string;
  paymentDate: string;
  customerName: string;
  contactInfo: string;
  notes?: string;
  createdAt: string;
}

export interface ActiveLicenseRecord {
  code: string;
  planId: SubscriptionPlanId;
  activatedAt: string;
}

export interface BcvRateRecord {
  date: string; // YYYY-MM-DD
  rate: number;
  source: 'AUTO' | 'MANUAL';
  lastUpdated: string;
  provider?: string;
  notes?: string;
  isConfirmedFallback?: boolean;
  confirmedFromDate?: string;
}

// ==========================================
// RETENCIONES DE ISLR (DECRETO 1.808 SENIAT)
// ==========================================

export type IslrSubjectType = 'PNR' | 'PJD' | 'PNNR' | 'PJND';

export interface IslrConceptRateRule {
  code: string; // Código concepto planilla SENIAT / Decreto 1.808
  ratePercent: number; // % de retención aplicable
  taxableRatio?: number; // Proporción gravable de la base (ej. 1.0 = 100%, 0.90 = 90% en honorarios no residentes)
  appliesSustraendo: boolean; // Solo PNR cuando aplica factor 83.3334 U.T.
  notes?: string;
}

export interface IslrConceptCatalogItem {
  id: string;
  category:
    | 'Honorarios y Servicios'
    | 'Contratistas y Obras'
    | 'Comisiones'
    | 'Arrendamientos'
    | 'Publicidad y Medios'
    | 'Transporte y Seguros'
    | 'Financiero y Otros';
  name: string;
  legalRef: string;
  rules: Record<IslrSubjectType, IslrConceptRateRule>;
}

export interface IslrRetentionRecord {
  id: string;
  companyId: string;
  voucherNumber: string; // Formato AAAAMM-00000001
  issueDate: string; // YYYY-MM-DD
  fiscalPeriod: string; // YYYY-MM
  subjectType: IslrSubjectType;
  beneficiaryName: string;
  beneficiaryRif: string;
  beneficiaryAddress?: string;
  conceptId: string;
  conceptCode: string;
  conceptDescription: string;
  invoiceId?: string;
  invoiceNumber: string;
  invoiceControlNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  enteredAmountVES: number;
  includesVat: boolean;
  vatRateApplied: number; // 16, 8, 31, 0
  exemptAmountVES: number;
  vatSeparatedVES: number;
  totalDocumentVES: number;
  taxableBaseVES: number; // Base imponible sujeta a retención ISLR
  effectiveTaxableRatio: number; // 1.0 normalmente, 0.90 si aplica Art. 9 lit. c
  retentionRate: number; // % aplicado
  utValueVES: number; // Valor de la U.T. usada en el cálculo
  sustraendoVES: number;
  exemptThresholdVES: number; // U.T. * 83.3334
  isBelowExemptThreshold: boolean;
  grossRetentionVES: number;
  retainedAmountVES: number;
  netPayableVES: number; // totalDocumentVES - retainedAmountVES
  bcvRate?: number;
  bcvRateDate?: string;
  status: 'pendiente_enterar' | 'enterada';
  remittedDate?: string;
  remittanceReference?: string;
  journalEntryId?: string;
  notes?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

// ==========================================
// MÓDULO DE CAJA (GENERAL, CHICA Y DIVISAS)
// ==========================================

export type CashBoxType = 'caja_general' | 'caja_chica' | 'caja_divisas';

export type CashSupportType =
  | 'factura'
  | 'recibo'
  | 'vale_caja_chica'
  | 'comprobante_reposicion'
  | 'planilla_deposito'
  | 'otro';

export type CashMovementType = 'ingreso' | 'egreso' | 'reposicion' | 'ajuste_arqueo';

export interface CashBox {
  id: string;
  companyId: string;
  name: string;
  type: CashBoxType;
  currency: 'VES' | 'USD';
  accountCode: string; // e.g., 1.1.01.01, 1.1.01.02, 1.1.01.07
  accountName: string;
  assignedFundVES?: number; // Fondo fijo asignado para Caja Chica (en Bs.)
  replenishThresholdPct?: number; // Umbral % alerta reposición (ej. 25%)
  custodianName?: string; // Responsable / Cajero
  openingBalance: number; // Saldo inicial en la moneda de la caja (VES o USD)
  notes?: string;
  isActive: boolean;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CashMovement {
  id: string;
  companyId: string;
  cashBoxId: string;
  date: string; // YYYY-MM-DD
  type: CashMovementType;
  concept: string;
  amount: number; // Monto en la moneda seleccionada de la operación (positive)
  currency: 'VES' | 'USD';
  amountVES: number; // Equivalente en Bs.
  amountUSD?: number; // Equivalente en USD
  bcvRateUsed?: number;
  bcvRateDate?: string;
  supportType: CashSupportType;
  supportReference?: string; // N° Factura, Recibo o Vale
  counterpartyName?: string; // Cliente / Proveedor / Beneficiario
  counterpartAccountCode?: string; // Contrapartida contable (ej. 6.1.01.05, 4.1.01.01, 1.1.01.03)
  counterpartAccountName?: string;
  journalEntryId?: string;
  notes?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface CashDenominationItem {
  label: string;
  unitValue: number;
  quantity: number;
}

export type CashCountStatus = 'cuadrado' | 'sobrante' | 'faltante';

export interface CashCountRecord {
  id: string;
  companyId: string;
  cashBoxId: string;
  cashBoxName: string;
  date: string; // YYYY-MM-DD
  currency: 'VES' | 'USD';
  bookBalance: number; // Saldo contable en moneda de la caja
  countedBalance: number; // Efectivo físico contado en moneda de la caja
  difference: number; // countedBalance - bookBalance (>0 sobrante, <0 faltante, 0 cuadrado)
  status: CashCountStatus;
  bcvRateUsed?: number;
  denominationsBreakdown?: CashDenominationItem[];
  responsibleName?: string;
  notes?: string;
  adjustmentJournalEntryId?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}

// ==========================================
// MÓDULO DE CONTABILIDAD DE PRODUCCIÓN
// ==========================================

export type ProductionOrderStatus = 'en_proceso' | 'terminada';

export interface ProductionMaterialLine {
  id: string;
  inventoryItemId?: string;
  sku?: string;
  name: string;
  unit: string;
  quantity: number;
  currency: 'VES' | 'USD';
  unitCostOrigin: number;
  unitCostVES: number;
  totalCostVES: number;
  totalCostUSD: number;
  deductFromInventory: boolean;
  inventoryDeducted?: boolean;
  sourceAccountCode?: string;
}

export interface ProductionLaborLine {
  id: string;
  roleOrWorker: string;
  hours: number;
  currency: 'VES' | 'USD';
  ratePerHourOrigin: number;
  totalCostVES: number;
  totalCostUSD: number;
  sourceAccountCode?: string;
}

export interface ProductionOverheadLine {
  id: string;
  concept: string;
  allocationBasis?: string;
  fromProration?: boolean;
  currency: 'VES' | 'USD';
  amountOrigin: number;
  totalCostVES: number;
  totalCostUSD: number;
  sourceAccountCode?: string;
}

export interface ProductionOrder {
  id: string;
  companyId: string;
  orderNumber: string;
  productName: string;
  productSku?: string;
  finishedInventoryItemId?: string;
  unitOfMeasure: string;
  plannedQuantity: number;
  producedQuantity: number;
  soldQuantity: number;
  startDate: string;
  completionDate?: string;
  status: ProductionOrderStatus;
  bcvRateUsed: number;
  materials: ProductionMaterialLine[];
  labor: ProductionLaborLine[];
  overheads: ProductionOverheadLine[];
  totalMpdVES: number;
  totalModVES: number;
  totalCifVES: number;
  totalCostVES: number;
  totalCostUSD: number;
  unitCostVES: number;
  unitCostUSD: number;
  wipJournalEntryId?: string;
  finishedJournalEntryId?: string;
  cogsJournalEntryIds?: string[];
  finishedInventoryAdded?: boolean;
  notes?: string;
  isSampleData?: boolean;
  createdAt: string;
  updatedAt?: string;
}
