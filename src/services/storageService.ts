/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Company,
  FiscalInvoice,
  JournalEntry,
  InventoryItem,
  InventoryMovement,
  BankStatementItem,
  UserAccount,
  BillingSeries,
  DEFAULT_NOTIFICATION_SETTINGS,
  ObligationItem,
  ObligationPaymentReceipt,
  LaborMunicipalParams,
  DEFAULT_LABOR_MUNICIPAL_PARAMS,
  AccountCatalogItem,
  Employee,
  PayrollPeriod,
  PayrollSlip,
  BenefitAdvance,
  TrustQuarterlyRecord,
  SettlementRecord,
  InvoiceImportBatch,
  IslrRetentionRecord,
  CashBox,
  CashMovement,
  CashCountRecord,
  ProductionOrder,
} from '../types/accounting';
import { generateInitialChartOfAccounts, standardChartOfAccounts } from '../data/chartOfAccounts';
import { DEFAULT_UT_VALUE_VES, formatIslrVoucherNumber, round2 } from '../utils/islrDecreto1808';

const STORAGE_KEYS = {
  COMPANIES: 'cf_companies_v1',
  ACTIVE_COMPANY_ID: 'cf_active_company_id_v1',
  JOURNAL_ENTRIES: 'cf_journal_entries_v1',
  FISCAL_INVOICES: 'cf_fiscal_invoices_v1',
  INVENTORY_ITEMS: 'cf_inventory_items_v1',
  INVENTORY_MOVEMENTS: 'cf_inventory_movements_v1',
  BANK_STATEMENTS: 'cf_bank_statements_v1',
  CURRENT_USER: 'cf_current_user_v1',
  BCV_RATE: 'cf_bcv_rate_v1',
  BCV_RATES_HISTORY: 'cf_bcv_rates_history_v1',
  OBLIGATIONS: 'cf_obligations_v1',
  CHART_OF_ACCOUNTS: 'cf_chart_of_accounts_v1',
  EMPLOYEES: 'cf_employees_v1',
  PAYROLL_PERIODS: 'cf_payroll_periods_v1',
  BENEFIT_ADVANCES: 'cf_benefit_advances_v1',
  SETTLEMENTS: 'cf_settlements_v1',
  IMPORT_BATCHES: 'cf_import_batches_v1',
  ISLR_RETENTIONS: 'cf_islr_retentions_v1',
  CASH_BOXES: 'cf_cash_boxes_v1',
  CASH_MOVEMENTS: 'cf_cash_movements_v1',
  CASH_COUNTS: 'cf_cash_counts_v1',
  PRODUCTION_ORDERS: 'cf_production_orders_v1',
  SAMPLE_DATA_DELETED: 'cf_sample_data_deleted_v1',
};

function getUpcomingSeedDueDate(dayOfMonth: number, addMonths: number = 0): string {
  const now = new Date();
  let month = now.getMonth() + addMonths;
  const check = new Date(now.getFullYear(), month, dayOfMonth);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (addMonths === 0 && check.getTime() < todayStart.getTime()) {
    month += 1;
  }
  const baseMonth = new Date(now.getFullYear(), month, 1);
  const maxDay = new Date(baseMonth.getFullYear(), baseMonth.getMonth() + 1, 0).getDate();
  const finalDate = new Date(baseMonth.getFullYear(), baseMonth.getMonth(), Math.min(dayOfMonth, maxDay));
  return `${finalDate.getFullYear()}-${String(finalDate.getMonth() + 1).padStart(2, '0')}-${String(finalDate.getDate()).padStart(2, '0')}`;
}

// Seed companies
const DEFAULT_COMPANIES: Company[] = [
  {
    id: 'comp-1',
    name: 'Inversiones El Ávila, C.A.',
    rif: 'J-40192837-1',
    address: 'Av. Francisco de Miranda, Edif. Parque Cristal, Torre Oeste, Piso 8, Chacao, Caracas',
    phone: '0212-285.44.11',
    email: 'administracion@inversioneselavila.com.ve',
    businessType: 'Comercial',
    isSpecialTaxpayer: true, // Notificado como Contribuyente Especial
    retentionRate: 75,
    isSampleData: true,
    defaultInvoicingMethod: 'proveedor_tecnologico',
    activeSeriesId: 'series-a',
    fiscalPeriod: '2026-10',
    fiscalParams: {
      vatGeneral: 16,
      vatReduced: 8,
      vatAdditional: 31,
      igtfRate: 3,
      specialRetentionDefault: 75,
      utValueVES: 43,
      islrCorrelativeNext: 3,
      allowManualOverrides: true,
      notes: 'Normativa vigente SENIAT a octubre 2026. Preparado para reforma.',
    },
    series: [
      {
        id: 'series-a',
        name: 'Serie A - Sede Principal Chacao',
        prefix: 'A-',
        nextInvoiceNumber: 1042,
        nextControlNumber: 5210,
        description: 'Ventas de mostrador y pedidos web',
        invoicingMethod: 'proveedor_tecnologico',
      },
      {
        id: 'series-b',
        name: 'Serie B - Punto de Venta Almacén La Yaguara',
        prefix: 'B-',
        nextInvoiceNumber: 418,
        nextControlNumber: 2105,
        description: 'Despachos al mayor',
        invoicingMethod: 'portal_app_seniat',
      },
    ],
    laborMunicipalParams: {
      hasEmployees: true,
      minUrbanSalaryVES: 130,
      monthlyPayrollBaseVES: 42000,
      quarterlyPayrollBaseVES: 126000,
      employeesCount: 3,
      ivssRiskClass: 2, // 10% patrono
      ivssWorkerRate: 4,
      ivssCapSalaries: 5,
      paroForzosoWorkerRate: 0.5,
      paroForzosoEmployerRate: 2,
      paroForzosoCapSalaries: 10,
      faovWorkerRate: 1,
      faovEmployerRate: 2,
      incesEmployerRate: 2,
      incesWorkerRate: 0.5,
      municipalityName: 'Municipio Chacao (Miranda)',
      municipalityDueDay: 15,
      municipalityActivityRate: 1.5,
      municipalityGrossIncomeEstimateVES: 120000,
      municipalityPortalUrl: 'https://sedat.chacao.gob.ve/',
      rnetSolvencyExpirationDate: '2026-12-31',
      rnetRegistrationNumber: 'RNET-CH-2026-904',
      advanceReminderDays: 5,
      foodAllowanceMonthlyVES: 1800,
      profitSharingDaysLOTTT: 30,
      vacationBonusBaseDaysLOTTT: 15,
      bcvInterestRateSeveranceAnnual: 52.5,
      settlementPaymentDaysLimit: 5,
      fideicomisoDefaultModality: 'contabilidad_empresa',
    },
    createdAt: '2026-01-15T08:00:00.000Z',
  },
  {
    id: 'comp-2',
    name: 'Distribuidora Andina, C.A.',
    rif: 'J-30847192-5',
    address: 'Av. Libertador con Calle 12, Sector Las Delicias, Mérida, Edo. Mérida',
    phone: '0274-263.44.18',
    email: 'administracion@distribuidoraandina.com.ve',
    businessType: 'Alimentos',
    isSpecialTaxpayer: false, // Contribuyente Ordinario
    retentionRate: 0,
    isSampleData: true,
    defaultInvoicingMethod: 'portal_app_seniat',
    activeSeriesId: 'series-p1',
    fiscalPeriod: '2026-10',
    fiscalParams: {
      vatGeneral: 16,
      vatReduced: 8,
      vatAdditional: 31,
      igtfRate: 3,
      specialRetentionDefault: 0,
      utValueVES: 43,
      islrCorrelativeNext: 1,
      allowManualOverrides: true,
      notes: 'Contribuyente Ordinario. Distribución de alimentos y cesta básica exenta.',
    },
    series: [
      {
        id: 'series-p1',
        name: 'Serie F - Matriz Mérida',
        prefix: 'F-',
        nextInvoiceNumber: 303,
        nextControlNumber: 1543,
        description: 'Facturación directa de distribución',
        invoicingMethod: 'portal_app_seniat',
      },
    ],
    laborMunicipalParams: {
      hasEmployees: true,
      minUrbanSalaryVES: 130,
      monthlyPayrollBaseVES: 26500,
      quarterlyPayrollBaseVES: 79500,
      employeesCount: 2,
      ivssRiskClass: 1, // 9% patrono
      ivssWorkerRate: 4,
      ivssCapSalaries: 5,
      paroForzosoWorkerRate: 0.5,
      paroForzosoEmployerRate: 2,
      paroForzosoCapSalaries: 10,
      faovWorkerRate: 1,
      faovEmployerRate: 2,
      incesEmployerRate: 2,
      incesWorkerRate: 0.5,
      municipalityName: 'Municipio Libertador (Mérida)',
      municipalityDueDay: 15,
      municipalityActivityRate: 1.2,
      municipalityGrossIncomeEstimateVES: 85000,
      municipalityPortalUrl: 'https://samat.merida.gob.ve/',
      rnetSolvencyExpirationDate: '2026-12-15',
      rnetRegistrationNumber: 'RNET-MD-2026-318',
      advanceReminderDays: 5,
      foodAllowanceMonthlyVES: 1800,
      profitSharingDaysLOTTT: 30,
      vacationBonusBaseDaysLOTTT: 15,
      bcvInterestRateSeveranceAnnual: 52.5,
      settlementPaymentDaysLimit: 5,
      fideicomisoDefaultModality: 'contabilidad_empresa',
    },
    createdAt: '2026-03-01T10:00:00.000Z',
  },
  {
    id: 'comp-3',
    name: 'Servicios Integrales Táchira, S.R.L.',
    rif: 'J-50291846-0',
    address: 'Carrera 21 entre Pasaje Acueducto y Calle 11, Barrio Obrero, San Cristóbal, Edo. Táchira',
    phone: '0276-344.91.20',
    email: 'contabilidad@serviciostachira.ve',
    businessType: 'Servicios',
    isSpecialTaxpayer: false, // Contribuyente Ordinario
    retentionRate: 0,
    isSampleData: true,
    defaultInvoicingMethod: 'proveedor_tecnologico',
    activeSeriesId: 'series-t1',
    fiscalPeriod: '2026-10',
    fiscalParams: {
      vatGeneral: 16,
      vatReduced: 8,
      vatAdditional: 31,
      igtfRate: 3,
      specialRetentionDefault: 0,
      utValueVES: 43,
      islrCorrelativeNext: 1,
      allowManualOverrides: true,
      notes: 'Contribuyente Ordinario. Prestación de servicios técnicos y soporte corporativo.',
    },
    series: [
      {
        id: 'series-t1',
        name: 'Serie S - San Cristóbal',
        prefix: 'S-',
        nextInvoiceNumber: 120,
        nextControlNumber: 840,
        description: 'Servicios técnicos y consultoría empresarial',
        invoicingMethod: 'proveedor_tecnologico',
      },
    ],
    laborMunicipalParams: {
      hasEmployees: true,
      minUrbanSalaryVES: 130,
      monthlyPayrollBaseVES: 23000,
      quarterlyPayrollBaseVES: 69000,
      employeesCount: 2,
      ivssRiskClass: 1,
      ivssWorkerRate: 4,
      ivssCapSalaries: 5,
      paroForzosoWorkerRate: 0.5,
      paroForzosoEmployerRate: 2,
      paroForzosoCapSalaries: 10,
      faovWorkerRate: 1,
      faovEmployerRate: 2,
      incesEmployerRate: 2,
      incesWorkerRate: 0.5,
      municipalityName: 'Municipio San Cristóbal (Táchira)',
      municipalityDueDay: 15,
      municipalityActivityRate: 1.0,
      municipalityGrossIncomeEstimateVES: 62000,
      municipalityPortalUrl: 'https://alcaldiasancristobal.gob.ve/',
      rnetSolvencyExpirationDate: '2026-12-20',
      rnetRegistrationNumber: 'RNET-TA-2026-502',
      advanceReminderDays: 5,
      foodAllowanceMonthlyVES: 1800,
      profitSharingDaysLOTTT: 30,
      vacationBonusBaseDaysLOTTT: 15,
      bcvInterestRateSeveranceAnnual: 52.5,
      settlementPaymentDaysLimit: 5,
      fideicomisoDefaultModality: 'contabilidad_empresa',
    },
    createdAt: '2026-04-12T09:00:00.000Z',
  },
];

export const SEED_OBLIGATIONS: ObligationItem[] = [
  // comp-1 (Inversiones El Ávila, C.A. - Especial)
  {
    id: 'ob-1',
    companyId: 'comp-1',
    entity: 'IVSS',
    name: 'Aporte Seguro Social Obligatorio (IVSS)',
    description: 'Aporte trabajador (4%, tope 5 SMU) y patrono (10%, Clase II Riesgo Medio) - Nómina activa (3 trabajadores)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 3120.00,
    status: 'pendiente',
    officialPortalUrl: 'http://tiuna.ivss.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador. Basado en nómina de 3 trabajadores.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-2',
    companyId: 'comp-1',
    entity: 'IVSS',
    name: 'Régimen Prestacional de Empleo (Paro Forzoso)',
    description: 'Aporte trabajador 0,5% y patronal 2% con tope de 10 SMU',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 780.00,
    status: 'pendiente',
    officialPortalUrl: 'http://tiuna.ivss.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-3',
    companyId: 'comp-1',
    entity: 'BANAVIH',
    name: 'Fondo de Ahorro Obligatorio para la Vivienda (FAOV)',
    description: 'Aporte mensual obligatorio BANAVIH: 1% nómina trabajador + 2% nómina patrono (Total 3%)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 1260.00,
    status: 'pendiente',
    officialPortalUrl: 'https://faov.banavih.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-4',
    companyId: 'comp-1',
    entity: 'INCES',
    name: 'Aporte Patronal Trimestral INCES (2%)',
    description: 'Aporte patronal trimestral del 2% sobre sueldos y salarios pagados al personal',
    frequency: 'trimestral',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 2520.00,
    status: 'pendiente',
    officialPortalUrl: 'https://tributos.inces.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-5',
    companyId: 'comp-1',
    entity: 'MINPPTRASS',
    name: 'MPPT (MINPPTRASS) - Declaración RNET & Solvencia Laboral',
    description: 'Actualización trimestral de registro laboral RNET y solvencia laboral vigente',
    frequency: 'trimestral',
    dueDate: getUpcomingSeedDueDate(30),
    estimatedAmountVES: 350.00,
    status: 'pendiente',
    officialPortalUrl: 'https://rnet.mpppst.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: timbres fiscales y aranceles administrativos.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-10',
    companyId: 'comp-1',
    entity: 'ISSO',
    name: 'ISSO (INPSASEL / LOPCYMAT) - Gestión de Seguridad y Salud Laboral',
    description: 'Registro de Comité CSSL, declaración de accidentes y previsión LOPCYMAT mensual (Clase II)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(15),
    estimatedAmountVES: 630.00,
    status: 'pendiente',
    officialPortalUrl: 'http://www.inpsasel.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia (1,5% referencial Clase II LOPCYMAT): confirmar con INPSASEL o especialista SSL.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-6',
    companyId: 'comp-1',
    entity: 'ALCALDIA',
    name: 'Alcaldía de Chacao - Impuesto sobre Actividades Económicas',
    description: 'Declaración mensual de ingresos brutos y patente municipal (Alícuota 1,5%)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(15),
    estimatedAmountVES: 1800.00,
    status: 'pendiente',
    officialPortalUrl: 'https://sedat.chacao.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Valor de referencia: estimación sobre base imponible de ingresos brutos del mes.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-7',
    companyId: 'comp-1',
    entity: 'SENIAT',
    name: 'SENIAT - IVA Declaración Quincenal Forma 30',
    description: 'Declaración quincenal de IVA Forma 30 para Sujetos Pasivos Especiales',
    frequency: 'quincenal',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 3450.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador según Libro de Ventas/Compras.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-8',
    companyId: 'comp-1',
    entity: 'SENIAT',
    name: 'SENIAT - Enteramiento de Retenciones de IVA (Quincenal)',
    description: 'Enterar ante el portal SENIAT las retenciones de IVA efectuadas a proveedores (75% / 100%)',
    frequency: 'quincenal',
    dueDate: getUpcomingSeedDueDate(3),
    estimatedAmountVES: 2150.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Obligación estricta de Contribuyente Especial.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-9',
    companyId: 'comp-1',
    entity: 'SENIAT',
    name: 'SENIAT - Enteramiento de Retenciones de ISLR (Sueldos y Servicios)',
    description: 'Enterar ante el portal SENIAT las retenciones de ISLR practicadas a empleados y proveedores de servicios',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 1450.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },

  // comp-2 (Distribuidora Andina, C.A. - Ordinario)
  {
    id: 'ob-201',
    companyId: 'comp-2',
    entity: 'IVSS',
    name: 'Aporte Seguro Social Obligatorio (IVSS)',
    description: 'Aporte trabajador (4%, tope 5 SMU) y patrono (9%, Clase I Riesgo Mínimo)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 1850.00,
    status: 'pendiente',
    officialPortalUrl: 'http://tiuna.ivss.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-202',
    companyId: 'comp-2',
    entity: 'BANAVIH',
    name: 'Fondo de Ahorro Obligatorio para la Vivienda (FAOV)',
    description: 'Aporte mensual obligatorio BANAVIH: 1% nómina trabajador + 2% nómina patrono',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 795.00,
    status: 'pendiente',
    officialPortalUrl: 'https://faov.banavih.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-203',
    companyId: 'comp-2',
    entity: 'ALCALDIA',
    name: 'Alcaldía de Libertador (Mérida) - Impuesto sobre Actividades Económicas',
    description: 'Declaración y pago mensual patente de industria y comercio',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(15),
    estimatedAmountVES: 1020.00,
    status: 'pendiente',
    officialPortalUrl: 'https://samat.merida.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con la dirección de hacienda municipal de Mérida.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-204',
    companyId: 'comp-2',
    entity: 'SENIAT',
    name: 'SENIAT - IVA Forma 30 Mensual (Contribuyente Ordinario)',
    description: 'Declaración mensual según último dígito de RIF (terminación 5)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(18),
    estimatedAmountVES: 1950.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Plazo general entre día 15 y 22 del mes siguiente.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-205',
    companyId: 'comp-2',
    entity: 'IVSS',
    name: 'Régimen Prestacional de Empleo (Paro Forzoso)',
    description: 'Aporte trabajador 0,5% y patronal 2% con tope de 10 SMU',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 390.00,
    status: 'pendiente',
    officialPortalUrl: 'http://tiuna.ivss.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-206',
    companyId: 'comp-2',
    entity: 'INCES',
    name: 'Aporte Patronal Trimestral INCES (2%)',
    description: 'Aporte patronal trimestral del 2% sobre sueldos y salarios pagados',
    frequency: 'trimestral',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 1250.00,
    status: 'pendiente',
    officialPortalUrl: 'https://tributos.inces.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-207',
    companyId: 'comp-2',
    entity: 'MINPPTRASS',
    name: 'MPPT (MINPPTRASS) - Declaración RNET & Solvencia Laboral',
    description: 'Actualización trimestral de registro laboral RNET',
    frequency: 'trimestral',
    dueDate: getUpcomingSeedDueDate(30),
    estimatedAmountVES: 350.00,
    status: 'pendiente',
    officialPortalUrl: 'https://rnet.mpppst.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: timbres fiscales y aranceles administrativos.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-208',
    companyId: 'comp-2',
    entity: 'SENIAT',
    name: 'SENIAT - Enteramiento de Retenciones de ISLR',
    description: 'Enteramiento mensual de retenciones de ISLR efectuadas a proveedores',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(15),
    estimatedAmountVES: 720.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Valor de referencia: confirmar con el organismo o con su contador.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },

  // comp-3 (Servicios Integrales Táchira, S.R.L. - Ordinario)
  {
    id: 'ob-301',
    companyId: 'comp-3',
    entity: 'SENIAT',
    name: 'SENIAT - IVA Forma 30 Mensual (Contribuyente Ordinario)',
    description: 'Declaración mensual de IVA Forma 30 (RIF terminación 0)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(16),
    estimatedAmountVES: 2400.00,
    status: 'pendiente',
    officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Contribuyente ordinario sin retención de IVA.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-302',
    companyId: 'comp-3',
    entity: 'IVSS',
    name: 'Aporte Seguro Social Obligatorio (IVSS)',
    description: 'Aporte trabajador (4%, tope 5 SMU) y patrono (9%, Clase I Riesgo Mínimo)',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(10),
    estimatedAmountVES: 1450.00,
    status: 'pendiente',
    officialPortalUrl: 'http://tiuna.ivss.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia: nómina activa de 2 trabajadores.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-303',
    companyId: 'comp-3',
    entity: 'BANAVIH',
    name: 'Fondo de Ahorro Obligatorio para la Vivienda (FAOV)',
    description: 'Aporte mensual obligatorio BANAVIH: 1% trabajador + 2% patrono',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(5),
    estimatedAmountVES: 690.00,
    status: 'pendiente',
    officialPortalUrl: 'https://faov.banavih.gob.ve/',
    isLaborObligation: true,
    isSampleData: true,
    notes: 'Valor de referencia calculado sobre nómina mensual.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'ob-304',
    companyId: 'comp-3',
    entity: 'ALCALDIA',
    name: 'Alcaldía de San Cristóbal - Impuesto sobre Actividades Económicas',
    description: 'Declaración mensual de ingresos brutos por servicios técnicos',
    frequency: 'mensual',
    dueDate: getUpcomingSeedDueDate(15),
    estimatedAmountVES: 620.00,
    status: 'pendiente',
    officialPortalUrl: 'https://alcaldiasancristobal.gob.ve/',
    isLaborObligation: false,
    isSampleData: true,
    notes: 'Alícuota referencial 1,0% servicios profesionales.',
    createdAt: '2026-10-01T08:00:00.000Z',
  },
];

export const DEFAULT_EMPLOYEES: Employee[] = [
  {
    id: 'emp-101',
    companyId: 'comp-1',
    firstName: 'Carlos Eduardo',
    lastName: 'Mendoza Pérez',
    idNumber: 'V-14.892.301',
    hireDate: '2023-01-15',
    position: 'Gerente Administrativo',
    monthlySalaryVES: 18000,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banco Mercantil',
    bankAccountNumber: '0105-0023-44-1023948571',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Gerencia administrativa y supervisión financiera. Antigüedad mayor a 3 años.',
    createdAt: '2023-01-15T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-102',
    companyId: 'comp-1',
    firstName: 'María Alejandra',
    lastName: 'Rivas Salazar',
    idNumber: 'V-19.204.552',
    hireDate: '2024-06-01',
    position: 'Analista Contable',
    monthlySalaryVES: 14500,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banesco',
    bankAccountNumber: '0134-0981-12-0982341209',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Responsable de libros fiscales IVA, conciliaciones bancarias y cierre mensual.',
    createdAt: '2024-06-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-103',
    companyId: 'comp-1',
    firstName: 'José Gregorio',
    lastName: 'Pérez Blanco',
    idNumber: 'V-22.310.884',
    hireDate: '2026-02-10',
    position: 'Operador Logístico',
    monthlySalaryVES: 9500,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banco Provincial',
    bankAccountNumber: '0108-0112-88-0129384756',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Control de inventario en almacén y despacho de mercancía en Chacao.',
    createdAt: '2026-02-10T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-201',
    companyId: 'comp-2',
    firstName: 'Luis Alejandro',
    lastName: 'Zambrano Mora',
    idNumber: 'V-16.440.129',
    hireDate: '2024-03-01',
    position: 'Coordinador de Despacho',
    monthlySalaryVES: 14500,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banco Provincial',
    bankAccountNumber: '0108-0321-44-0912837465',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Supervisión de ruta y logística de alimentos en Mérida.',
    createdAt: '2024-03-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-202',
    companyId: 'comp-2',
    firstName: 'Andrea Carolina',
    lastName: 'Becerra Rondón',
    idNumber: 'V-21.785.019',
    hireDate: '2025-05-15',
    position: 'Asistente de Facturación',
    monthlySalaryVES: 12000,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banesco',
    bankAccountNumber: '0134-0412-10-8837192045',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Emisión de facturas y control de cobranzas.',
    createdAt: '2025-05-15T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-301',
    companyId: 'comp-3',
    firstName: 'Rafael Antonio',
    lastName: 'Chacón Vivas',
    idNumber: 'V-15.902.771',
    hireDate: '2024-08-01',
    position: 'Especialista Técnico Senior',
    monthlySalaryVES: 13500,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banco Mercantil',
    bankAccountNumber: '0105-0611-22-4491029384',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Soporte técnico de campo y mantenimiento empresarial en San Cristóbal.',
    createdAt: '2024-08-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'emp-302',
    companyId: 'comp-3',
    firstName: 'Daniela Valentina',
    lastName: 'Osorio Márquez',
    idNumber: 'V-24.118.630',
    hireDate: '2025-11-01',
    position: 'Administradora de Contratos',
    monthlySalaryVES: 9500,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banesco',
    bankAccountNumber: '0134-0720-55-1928374650',
    fideicomisoOption: 'contabilidad_empresa',
    isSampleData: true,
    notes: 'Gestión administrativa de clientes y nómina.',
    createdAt: '2025-11-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
  },
];

export const DEFAULT_BENEFIT_ADVANCES: BenefitAdvance[] = [
  {
    id: 'adv-101',
    companyId: 'comp-1',
    employeeId: 'emp-101',
    employeeName: 'Carlos Eduardo Mendoza Pérez',
    type: 'prestaciones',
    date: '2026-07-15',
    amountVES: 5000,
    reason: 'Anticipo del 50% de prestaciones para gastos médicos y mejoras de vivienda familiar (Art. 144 LOTTT).',
    voucherReference: 'TRANSF-0105-883921',
    bankUsed: 'Banco Mercantil',
    isSampleData: true,
    createdAt: '2026-07-15T10:00:00.000Z',
  },
  {
    id: 'adv-102',
    companyId: 'comp-1',
    employeeId: 'emp-102',
    employeeName: 'María Alejandra Rivas Salazar',
    type: 'utilidades',
    date: '2025-12-10',
    amountVES: 3500,
    reason: 'Anticipo navideño de utilidades año 2025.',
    voucherReference: 'TRANSF-0134-299104',
    bankUsed: 'Banesco',
    isSampleData: true,
    createdAt: '2025-12-10T10:00:00.000Z',
  },
];

const DEFAULT_USER: UserAccount = {
  id: 'usr-cpa-1',
  name: '',
  email: '',
  role: 'contador',
  cpcNumber: '',
  rif: '',
  phone: '',
  assignedCompanyIds: ['comp-1', 'comp-2', 'comp-3'],
};

// Seed invoices
const SEED_INVOICES: FiscalInvoice[] = [
  {
    id: 'inv-v-1',
    companyId: 'comp-1',
    book: 'VENTAS',
    operationNumber: 1,
    operationDate: '2026-10-02',
    invoiceNumber: 'A-00001039',
    controlNumber: '00-00005207',
    series: 'A',
    documentType: 'Factura',
    partyRif: 'J-50123849-0',
    partyName: 'Comercializadora El Sol, C.A.',
    partyType: 'Sujeto Pasivo Especial',
    invoicingMethodUsed: 'proveedor_tecnologico',
    totalWithVat: 58000.00,
    exemptAmount: 0,
    baseGeneral: 50000.00,
    vatGeneral: 8000.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 6000.00, // 75% de 8000
    retentionVoucherNumber: '20261000000045',
    retentionDate: '2026-10-02',
    usdReferenceAmount: 66.93,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 866,56)',
    isSampleData: true,
    journalEntryId: 'je-1',
    notes: 'Venta de material ferretero. Retención recibida de cliente especial.',
  },
  {
    id: 'inv-v-2',
    companyId: 'comp-1',
    book: 'VENTAS',
    operationNumber: 2,
    operationDate: '2026-10-06',
    invoiceNumber: 'A-00001040',
    controlNumber: '00-00005208',
    series: 'A',
    documentType: 'Factura',
    partyRif: 'V-16892341-9',
    partyName: 'Carlos Eduardo Mendoza (Persona Natural)',
    partyType: 'No Contribuyente',
    invoicingMethodUsed: 'proveedor_tecnologico',
    totalWithVat: 11600.00,
    exemptAmount: 0,
    baseGeneral: 10000.00,
    vatGeneral: 1600.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 348.00, // Pago en USD efectivo con IGTF 3%
    vatRetained: 0,
    usdReferenceAmount: 13.30,
    bcvRate: 872.3927,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 872,39)',
    isSampleData: true,
    notes: 'Venta de mostrador cancelada en divisas con percepción de IGTF.',
  },
  {
    id: 'inv-v-3',
    companyId: 'comp-1',
    book: 'VENTAS',
    operationNumber: 3,
    operationDate: '2026-10-12',
    invoiceNumber: 'B-00000417',
    controlNumber: '00-00002104',
    series: 'B',
    documentType: 'Factura',
    partyRif: 'J-29831924-2',
    partyName: 'Supermercado Central Guarenas, S.A.',
    partyType: 'Contribuyente',
    invoicingMethodUsed: 'portal_app_seniat',
    totalWithVat: 35000.00,
    exemptAmount: 15000.00, // Alimentos exentos
    baseGeneral: 17241.38,
    vatGeneral: 2758.62,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 0,
    usdReferenceAmount: 39.97,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-09: Bs. 875,65)',
    isSampleData: true,
    notes: 'Despacho mayorista con rubros mixtos gravados y exentos.',
  },
  {
    id: 'inv-c-1',
    companyId: 'comp-1',
    book: 'COMPRAS',
    operationNumber: 1,
    operationDate: '2026-10-04',
    invoiceNumber: '003921',
    controlNumber: '00-001289',
    series: 'UNICA',
    documentType: 'Factura',
    partyRif: 'J-00037829-4',
    partyName: 'Importadora Industrial del Centro, C.A.',
    partyType: 'Contribuyente',
    invoicingMethodUsed: 'maquina_fiscal',
    totalWithVat: 46400.00,
    exemptAmount: 0,
    baseGeneral: 40000.00,
    vatGeneral: 6400.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 4800.00, // 75% retención practicada por nosotros como Especiales
    retentionVoucherNumber: '20261000000101',
    retentionDate: '2026-10-04',
    usdReferenceAmount: 53.55,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-02: Bs. 866,56)',
    isSampleData: true,
    journalEntryId: 'je-2',
    notes: 'Compra de inventario para reposición. Se practicó retención del 75%.',
  },
  {
    id: 'inv-c-2',
    companyId: 'comp-1',
    book: 'COMPRAS',
    operationNumber: 2,
    operationDate: '2026-10-10',
    invoiceNumber: '008129',
    controlNumber: '00-004412',
    series: 'A',
    documentType: 'Factura',
    partyRif: 'J-40918234-9',
    partyName: 'Inmobiliaria Parque Cristal, C.A.',
    partyType: 'Sujeto Pasivo Especial',
    invoicingMethodUsed: 'proveedor_tecnologico',
    totalWithVat: 23200.00,
    exemptAmount: 0,
    baseGeneral: 20000.00,
    vatGeneral: 3200.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 2400.00,
    retentionVoucherNumber: '20261000000102',
    retentionDate: '2026-10-10',
    usdReferenceAmount: 26.49,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-09: Bs. 875,65)',
    isSampleData: true,
    journalEntryId: 'je-3',
    notes: 'Pago de canon de arrendamiento de la oficina en Chacao.',
  },
  // comp-2 (Distribuidora Andina, C.A. - Ordinario)
  {
    id: 'inv-v-201',
    companyId: 'comp-2',
    book: 'VENTAS',
    operationNumber: 1,
    operationDate: '2026-10-05',
    invoiceNumber: 'F-00000301',
    controlNumber: '00-00001541',
    series: 'F',
    documentType: 'Factura',
    partyRif: 'J-40281933-4',
    partyName: 'Abastos La Sierra Mérida, C.A.',
    partyType: 'Contribuyente',
    invoicingMethodUsed: 'portal_app_seniat',
    totalWithVat: 49600.00,
    exemptAmount: 20000.00,
    baseGeneral: 25517.24,
    vatGeneral: 4082.76,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 0,
    usdReferenceAmount: 57.24,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-02: Bs. 866,56)',
    isSampleData: true,
    journalEntryId: 'je-201',
    notes: 'Venta de víveres exentos y productos gravados al 16%.',
  },
  {
    id: 'inv-c-201',
    companyId: 'comp-2',
    book: 'COMPRAS',
    operationNumber: 1,
    operationDate: '2026-10-07',
    invoiceNumber: '007412',
    controlNumber: '00-0008812',
    series: 'UNICA',
    documentType: 'Factura',
    partyRif: 'J-30112233-8',
    partyName: 'Agroindustrial Los Andes, C.A.',
    partyType: 'Contribuyente',
    invoicingMethodUsed: 'proveedor_tecnologico',
    totalWithVat: 28000.00,
    exemptAmount: 10000.00,
    baseGeneral: 15517.24,
    vatGeneral: 2482.76,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 0,
    usdReferenceAmount: 32.10,
    bcvRate: 872.3927,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-06: Bs. 872,39)',
    isSampleData: true,
    journalEntryId: 'je-202',
    notes: 'Reposición de inventario alimenticio. Contribuyente ordinario no retiene IVA.',
  },
  // comp-3 (Servicios Integrales Táchira, S.R.L. - Ordinario)
  {
    id: 'inv-v-301',
    companyId: 'comp-3',
    book: 'VENTAS',
    operationNumber: 1,
    operationDate: '2026-10-08',
    invoiceNumber: 'S-00000118',
    controlNumber: '00-00000838',
    series: 'S',
    documentType: 'Factura',
    partyRif: 'J-40987654-1',
    partyName: 'Clínica San Cristóbal, C.A.',
    partyType: 'Sujeto Pasivo Especial',
    invoicingMethodUsed: 'proveedor_tecnologico',
    totalWithVat: 34800.00,
    exemptAmount: 0,
    baseGeneral: 30000.00,
    vatGeneral: 4800.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 3600.00,
    retentionVoucherNumber: '20261000000312',
    retentionDate: '2026-10-08',
    usdReferenceAmount: 39.89,
    bcvRate: 872.3927,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-06: Bs. 872,39)',
    isSampleData: true,
    journalEntryId: 'je-301',
    notes: 'Servicio de mantenimiento eléctrico y soporte técnico mensual.',
  },
  {
    id: 'inv-c-301',
    companyId: 'comp-3',
    book: 'COMPRAS',
    operationNumber: 1,
    operationDate: '2026-10-09',
    invoiceNumber: '002290',
    controlNumber: '00-0003190',
    series: 'A',
    documentType: 'Factura',
    partyRif: 'J-31554422-0',
    partyName: 'Suministros Eléctricos Frontera, C.A.',
    partyType: 'Contribuyente',
    invoicingMethodUsed: 'portal_app_seniat',
    totalWithVat: 11600.00,
    exemptAmount: 0,
    baseGeneral: 10000.00,
    vatGeneral: 1600.00,
    baseReduced: 0,
    vatReduced: 0,
    baseAdditional: 0,
    vatAdditional: 0,
    igtfAmount: 0,
    vatRetained: 0,
    usdReferenceAmount: 13.25,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 875,65)',
    isSampleData: true,
    journalEntryId: 'je-302',
    notes: 'Compra de repuestos e insumos técnicos para cuadrilla.',
  },
];

// Seed journal entries
const SEED_JOURNAL_ENTRIES: JournalEntry[] = [
  {
    id: 'je-0',
    companyId: 'comp-1',
    entryNumber: 0,
    date: '2026-09-25',
    description: 'Saldo inicial / Aporte de capital en Banco de Venezuela Cta. Cte. para operaciones del ejercicio',
    referenceDoc: 'Depósito CAP-001',
    currencyOrigin: 'VES',
    amountUSD: 175.62,
    amountVES: 150000.00,
    bcvRate: 854.10,
    bcvRateDate: '2026-09-25',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de cierre de septiembre 2026 (Bs. 854,10)',
    isSampleData: true,
    createdAt: '2026-09-25T10:00:00Z',
    lines: [
      {
        id: 'jl-0-1',
        accountCode: '1.1.01.04',
        accountName: '1.1.01.04 - Banco de Venezuela Cuenta Corriente',
        debit: 150000.00,
        credit: 0,
        memo: 'Apertura / saldo disponible en Banco de Venezuela al cierre de septiembre',
      },
      {
        id: 'jl-0-2',
        accountCode: '3.1.01.01',
        accountName: '3.1.01.01 - Capital Social Suscrito y Pagado',
        debit: 0,
        credit: 150000.00,
        memo: 'Capital inicial disponible para capital de trabajo',
      },
    ],
  },
  {
    id: 'je-1',
    companyId: 'comp-1',
    entryNumber: 1,
    date: '2026-10-02',
    description: 'Venta de mercancías a Comercializadora El Sol, C.A. s/f A-00001039 con retención de IVA 75%',
    referenceDoc: 'Factura A-00001039',
    currencyOrigin: 'VES',
    amountUSD: 66.93,
    amountVES: 58000.00,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 866,56)',
    isSampleData: true,
    linkedInvoiceId: 'inv-v-1',
    createdAt: '2026-10-02T10:30:00Z',
    lines: [
      {
        id: 'jl-1-1',
        accountCode: '1.1.02.01',
        accountName: '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)',
        debit: 52000.00,
        credit: 0,
        memo: 'Neto a cobrar tras deducción de comprobante de retención',
      },
      {
        id: 'jl-1-2',
        accountCode: '1.1.04.04',
        accountName: '1.1.04.04 - Retención de IVA Soportada (Comprobantes Recibidos)',
        debit: 6000.00,
        credit: 0,
        memo: 'Retención de IVA 75% según comprobante N° 20261000000045',
      },
      {
        id: 'jl-1-3',
        accountCode: '4.1.01.01',
        accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
        debit: 0,
        credit: 50000.00,
        memo: 'Ingreso base por venta de mercancía',
      },
      {
        id: 'jl-1-4',
        accountCode: '2.1.03.01',
        accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
        debit: 0,
        credit: 8000.00,
        memo: 'Débito Fiscal IVA 16% causado s/f A-00001039',
      },
    ],
  },
  {
    id: 'je-2',
    companyId: 'comp-1',
    entryNumber: 2,
    date: '2026-10-04',
    description: 'Compra de inventario a Importadora Industrial del Centro, C.A. s/f 003921 con retención de IVA 75%',
    referenceDoc: 'Factura 003921',
    currencyOrigin: 'VES',
    amountUSD: 53.55,
    amountVES: 46400.00,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-02: Bs. 866,56)',
    isSampleData: true,
    linkedInvoiceId: 'inv-c-1',
    createdAt: '2026-10-04T14:15:00Z',
    lines: [
      {
        id: 'jl-2-1',
        accountCode: '1.1.03.01',
        accountName: '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)',
        debit: 40000.00,
        credit: 0,
        memo: 'Entrada al almacén de mercancía para la venta',
      },
      {
        id: 'jl-2-2',
        accountCode: '1.1.04.01',
        accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
        debit: 6400.00,
        credit: 0,
        memo: 'IVA Crédito Fiscal soportado en factura de compra',
      },
      {
        id: 'jl-2-3',
        accountCode: '2.1.03.04',
        accountName: '2.1.03.04 - Retenciones de IVA por Enterar al SENIAT',
        debit: 0,
        credit: 4800.00,
        memo: 'Retención de IVA 75% practicada al proveedor s/c 20261000000101',
      },
      {
        id: 'jl-2-4',
        accountCode: '2.1.01.01',
        accountName: '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
        debit: 0,
        credit: 41600.00,
        memo: 'Neto adeudado al proveedor comercial',
      },
    ],
  },
  {
    id: 'je-3',
    companyId: 'comp-1',
    entryNumber: 3,
    date: '2026-10-10',
    description: 'Pago de alquiler de oficina Inmobiliaria Parque Cristal s/f 008129',
    referenceDoc: 'Factura 008129',
    currencyOrigin: 'VES',
    amountUSD: 26.49,
    amountVES: 23200.00,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-09: Bs. 875,65)',
    isSampleData: true,
    linkedInvoiceId: 'inv-c-2',
    createdAt: '2026-10-10T11:00:00Z',
    lines: [
      {
        id: 'jl-3-1',
        accountCode: '6.1.01.02',
        accountName: '6.1.01.02 - Alquiler de Local Comercial / Oficina',
        debit: 20000.00,
        credit: 0,
        memo: 'Gasto operativo de alquiler octubre 2026',
      },
      {
        id: 'jl-3-2',
        accountCode: '1.1.04.01',
        accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
        debit: 3200.00,
        credit: 0,
        memo: 'IVA Crédito Fiscal 16% deducible',
      },
      {
        id: 'jl-3-3',
        accountCode: '2.1.03.04',
        accountName: '2.1.03.04 - Retenciones de IVA por Enterar al SENIAT',
        debit: 0,
        credit: 2400.00,
        memo: 'Retención practicada de IVA 75%',
      },
      {
        id: 'jl-3-4',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 0,
        credit: 20800.00,
        memo: 'Transferencia bancaria Banesco N° ref 904812',
      },
    ],
  },
  {
    id: 'je-4',
    companyId: 'comp-1',
    entryNumber: 4,
    date: '2026-10-02',
    description: 'Cobro de Factura A-00001039 Comercializadora El Sol, C.A. mediante transferencia bancaria Banesco REF-892104',
    referenceDoc: 'Transferencia REF-892104 / Factura A-00001039',
    currencyOrigin: 'VES',
    amountUSD: 60.01,
    amountVES: 52000.00,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 866,56)',
    isSampleData: true,
    linkedInvoiceId: 'inv-v-1',
    paymentType: 'cobro_venta',
    createdAt: '2026-10-02T15:30:00Z',
    lines: [
      {
        id: 'jl-4-1',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 52000.00,
        credit: 0,
        memo: 'Ingreso a cuenta Banesco por transferencia cliente s/f A-00001039',
      },
      {
        id: 'jl-4-2',
        accountCode: '1.1.02.01',
        accountName: '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)',
        debit: 0,
        credit: 52000.00,
        memo: 'Cancelación de saldo comercial cliente Comercializadora El Sol',
      },
    ],
  },
  {
    id: 'je-5',
    companyId: 'comp-1',
    entryNumber: 5,
    date: '2026-10-05',
    description: 'Ingreso en Caja Principal por ventas al contado en efectivo Bs. s/recibo REC-00105',
    referenceDoc: 'Recibo de Caja REC-00105',
    currencyOrigin: 'VES',
    amountUSD: 13.79,
    amountVES: 12000.00,
    bcvRate: 870.20,
    bcvRateDate: '2026-10-05',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 870,20)',
    isSampleData: true,
    createdAt: '2026-10-05T14:20:00Z',
    lines: [
      {
        id: 'jl-5-1',
        accountCode: '1.1.01.01',
        accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
        debit: 12000.00,
        credit: 0,
        memo: 'Efectivo ingresado a Caja Principal Chacao',
      },
      {
        id: 'jl-5-2',
        accountCode: '4.1.01.01',
        accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
        debit: 0,
        credit: 12000.00,
        memo: 'Ventas contado mostrador s/recibo REC-00105',
      },
    ],
  },
  {
    id: 'je-6',
    companyId: 'comp-1',
    entryNumber: 6,
    date: '2026-10-06',
    description: 'Asignación inicial de Fondo Fijo de Caja Chica Sede Chacao desde Caja Principal',
    referenceDoc: 'Comprobante REP-CC-001',
    currencyOrigin: 'VES',
    amountUSD: 5.75,
    amountVES: 5000.00,
    bcvRate: 870.20,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 870,20)',
    isSampleData: true,
    createdAt: '2026-10-06T09:15:00Z',
    lines: [
      {
        id: 'jl-6-1',
        accountCode: '1.1.01.02',
        accountName: '1.1.01.02 - Caja Chica',
        debit: 5000.00,
        credit: 0,
        memo: 'Apertura de fondo fijo de Caja Chica',
      },
      {
        id: 'jl-6-2',
        accountCode: '1.1.01.01',
        accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
        debit: 0,
        credit: 5000.00,
        memo: 'Traslado de efectivo desde Caja Principal para Caja Chica',
      },
    ],
  },
  {
    id: 'je-7',
    companyId: 'comp-1',
    entryNumber: 7,
    date: '2026-10-12',
    description: 'Egreso de Caja Chica por compra de papelería y artículos de limpieza s/vale VALE-014',
    referenceDoc: 'Vale Caja Chica VALE-014',
    currencyOrigin: 'VES',
    amountUSD: 1.65,
    amountVES: 1450.00,
    bcvRate: 879.10,
    bcvRateDate: '2026-10-12',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 879,10)',
    isSampleData: true,
    createdAt: '2026-10-12T16:10:00Z',
    lines: [
      {
        id: 'jl-7-1',
        accountCode: '6.1.01.05',
        accountName: '6.1.01.05 - Artículos de Oficina y Limpieza',
        debit: 1450.00,
        credit: 0,
        memo: 'Papelería La Castellana - insumos menores de oficina',
      },
      {
        id: 'jl-7-2',
        accountCode: '1.1.01.02',
        accountName: '1.1.01.02 - Caja Chica',
        debit: 0,
        credit: 1450.00,
        memo: 'Desembolso en efectivo desde Caja Chica s/vale VALE-014',
      },
    ],
  },
  {
    id: 'je-8',
    companyId: 'comp-1',
    entryNumber: 8,
    date: '2026-10-15',
    description: 'Ingreso en Caja en Divisas ($250,00 USD efectivo) por aporte operativo de socios',
    referenceDoc: 'Recibo REC-USD-009',
    currencyOrigin: 'USD',
    amountUSD: 250.00,
    amountVES: 221375.00,
    bcvRate: 885.50,
    bcvRateDate: '2026-10-15',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 885,50)',
    isSampleData: true,
    createdAt: '2026-10-15T10:00:00Z',
    lines: [
      {
        id: 'jl-8-1',
        accountCode: '1.1.01.07',
        accountName: '1.1.01.07 - Caja en Divisas (USD Efectivo)',
        debit: 221375.00,
        credit: 0,
        memo: 'Recepción física de USD 250,00 en bóveda / caja divisas ($250 @ Bs. 885,50)',
      },
      {
        id: 'jl-8-2',
        accountCode: '3.1.01.01',
        accountName: '3.1.01.01 - Capital Social Suscrito y Pagado',
        debit: 0,
        credit: 221375.00,
        memo: 'Fondo operativo en efectivo divisas aportado por socios',
      },
    ],
  },
  {
    id: 'je-9',
    companyId: 'comp-1',
    entryNumber: 9,
    date: '2026-10-18',
    description: 'Adquisición de equipo de computación y punto fiscal para administración s/f FAC-EQ-402',
    referenceDoc: 'Factura FAC-EQ-402',
    currencyOrigin: 'VES',
    amountUSD: 20.80,
    amountVES: 18500.00,
    bcvRate: 889.40,
    bcvRateDate: '2026-10-18',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV del día hábil anterior (Bs. 889,40)',
    isSampleData: true,
    createdAt: '2026-10-18T11:20:00Z',
    lines: [
      {
        id: 'jl-9-1',
        accountCode: '1.2.01.01',
        accountName: '1.2.01.01 - Equipos de Computación y Sistemas',
        debit: 18500.00,
        credit: 0,
        memo: 'Incorporación de estación de facturación y servidor contable',
      },
      {
        id: 'jl-9-2',
        accountCode: '1.1.01.04',
        accountName: '1.1.01.04 - Banco de Venezuela Cuenta Corriente',
        debit: 0,
        credit: 18500.00,
        memo: 'Transferencia Banco de Venezuela REF-331920 por compra de activo fijo',
      },
    ],
  },
  {
    id: 'je-10',
    companyId: 'comp-1',
    entryNumber: 10,
    date: '2026-10-15',
    description: 'Pago de nómina administrativa 1ra quincena de octubre 2026 vía Banco de Venezuela',
    referenceDoc: 'Nómina Q1-OCT-2026',
    currencyOrigin: 'VES',
    amountUSD: 16.04,
    amountVES: 14200.00,
    bcvRate: 885.50,
    bcvRateDate: '2026-10-15',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 885,50)',
    isSampleData: true,
    createdAt: '2026-10-15T16:45:00Z',
    lines: [
      {
        id: 'jl-10-1',
        accountCode: '6.1.01.01',
        accountName: '6.1.01.01 - Sueldos, Salarios y Nómina Administrativa',
        debit: 14200.00,
        credit: 0,
        memo: 'Cancelación quincenal de sueldos y bonificaciones del personal',
      },
      {
        id: 'jl-10-2',
        accountCode: '1.1.01.04',
        accountName: '1.1.01.04 - Banco de Venezuela Cuenta Corriente',
        debit: 0,
        credit: 14200.00,
        memo: 'Transferencia masiva de nómina Banco de Venezuela REF-330411',
      },
    ],
  },
  {
    id: 'je-11',
    companyId: 'comp-1',
    entryNumber: 11,
    date: '2026-10-16',
    description: 'Enteramiento ante el SENIAT de retenciones de IVA practicadas s/planilla 99035',
    referenceDoc: 'Planilla SENIAT 99035',
    currencyOrigin: 'VES',
    amountUSD: 2.71,
    amountVES: 2400.00,
    bcvRate: 885.50,
    bcvRateDate: '2026-10-16',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 885,50)',
    isSampleData: true,
    createdAt: '2026-10-16T09:30:00Z',
    lines: [
      {
        id: 'jl-11-1',
        accountCode: '2.1.03.04',
        accountName: '2.1.03.04 - Retenciones de IVA por Enterar al SENIAT',
        debit: 2400.00,
        credit: 0,
        memo: 'Enteramiento de retención IVA 75% factura alquiler Parque Cristal',
      },
      {
        id: 'jl-11-2',
        accountCode: '1.1.01.04',
        accountName: '1.1.01.04 - Banco de Venezuela Cuenta Corriente',
        debit: 0,
        credit: 2400.00,
        memo: 'Pago tributario electrónico Banco de Venezuela REF-330885',
      },
    ],
  },
  // comp-2 (Distribuidora Andina, C.A.)
  {
    id: 'je-201',
    companyId: 'comp-2',
    entryNumber: 1,
    date: '2026-10-05',
    description: 'Venta de víveres a Abastos La Sierra Mérida, C.A. s/f F-00000301',
    referenceDoc: 'Factura F-00000301',
    currencyOrigin: 'VES',
    amountUSD: 57.24,
    amountVES: 49600.00,
    bcvRate: 866.5612,
    bcvRateDate: '2026-10-02',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-02: Bs. 866,56)',
    isSampleData: true,
    linkedInvoiceId: 'inv-v-201',
    createdAt: '2026-10-05T11:00:00Z',
    lines: [
      {
        id: 'jl-201-1',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 49600.00,
        credit: 0,
        memo: 'Cobro directo en transferencia bancaria Banesco',
      },
      {
        id: 'jl-201-2',
        accountCode: '4.1.01.01',
        accountName: '4.1.01.01 - Ventas de Mercancías Gravadas y Exentas',
        debit: 0,
        credit: 45517.24,
        memo: 'Base imponible gravada y cesta básica exenta',
      },
      {
        id: 'jl-201-3',
        accountCode: '2.1.03.01',
        accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
        debit: 0,
        credit: 4082.76,
        memo: 'Débito Fiscal IVA 16% s/f F-00000301',
      },
    ],
  },
  {
    id: 'je-202',
    companyId: 'comp-2',
    entryNumber: 2,
    date: '2026-10-07',
    description: 'Compra de mercancía alimentaria a Agroindustrial Los Andes, C.A. s/f 007412',
    referenceDoc: 'Factura 007412',
    currencyOrigin: 'VES',
    amountUSD: 32.10,
    amountVES: 28000.00,
    bcvRate: 872.3927,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-06: Bs. 872,39)',
    isSampleData: true,
    linkedInvoiceId: 'inv-c-201',
    createdAt: '2026-10-07T15:20:00Z',
    lines: [
      {
        id: 'jl-202-1',
        accountCode: '1.1.03.01',
        accountName: '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)',
        debit: 25517.24,
        credit: 0,
        memo: 'Entrada de mercancía a depósito en Mérida',
      },
      {
        id: 'jl-202-2',
        accountCode: '1.1.04.01',
        accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
        debit: 2482.76,
        credit: 0,
        memo: 'Crédito Fiscal IVA deducible s/f 007412',
      },
      {
        id: 'jl-202-3',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 0,
        credit: 28000.00,
        memo: 'Pago transferencia electrónica a proveedor',
      },
    ],
  },
  // comp-3 (Servicios Integrales Táchira, S.R.L.)
  {
    id: 'je-301',
    companyId: 'comp-3',
    entryNumber: 1,
    date: '2026-10-08',
    description: 'Prestación de servicios técnicos a Clínica San Cristóbal, C.A. s/f S-00000118',
    referenceDoc: 'Factura S-00000118',
    currencyOrigin: 'VES',
    amountUSD: 39.89,
    amountVES: 34800.00,
    bcvRate: 872.3927,
    bcvRateDate: '2026-10-06',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial día hábil anterior (2026-10-06: Bs. 872,39)',
    isSampleData: true,
    linkedInvoiceId: 'inv-v-301',
    createdAt: '2026-10-08T10:15:00Z',
    lines: [
      {
        id: 'jl-301-1',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 31200.00,
        credit: 0,
        memo: 'Cobro neto recibido por transferencia bancaria',
      },
      {
        id: 'jl-301-2',
        accountCode: '1.1.04.04',
        accountName: '1.1.04.04 - Retención de IVA Soportada (Comprobantes Recibidos)',
        debit: 3600.00,
        credit: 0,
        memo: 'Retención 75% recibida s/c 20261000000312',
      },
      {
        id: 'jl-301-3',
        accountCode: '4.1.01.01',
        accountName: '4.1.01.01 - Ingresos por Servicios Técnicos Gravados',
        debit: 0,
        credit: 30000.00,
        memo: 'Base imponible servicios de mantenimiento',
      },
      {
        id: 'jl-301-4',
        accountCode: '2.1.03.01',
        accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
        debit: 0,
        credit: 4800.00,
        memo: 'Débito Fiscal IVA 16% causado s/f S-00000118',
      },
    ],
  },
  {
    id: 'je-302',
    companyId: 'comp-3',
    entryNumber: 2,
    date: '2026-10-09',
    description: 'Compra de insumos eléctricos a Suministros Eléctricos Frontera, C.A. s/f 002290',
    referenceDoc: 'Factura 002290',
    currencyOrigin: 'VES',
    amountUSD: 13.25,
    amountVES: 11600.00,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    bcvRateSource: 'AUTO',
    bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 875,65)',
    isSampleData: true,
    linkedInvoiceId: 'inv-c-301',
    createdAt: '2026-10-09T14:40:00Z',
    lines: [
      {
        id: 'jl-302-1',
        accountCode: '6.1.01.05',
        accountName: '6.1.01.05 - Materiales e Insumos Operativos',
        debit: 10000.00,
        credit: 0,
        memo: 'Insumos técnicos para prestación de servicios',
      },
      {
        id: 'jl-302-2',
        accountCode: '1.1.04.01',
        accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
        debit: 1600.00,
        credit: 0,
        memo: 'Crédito Fiscal IVA 16% deducible',
      },
      {
        id: 'jl-302-3',
        accountCode: '1.1.01.03',
        accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
        debit: 0,
        credit: 11600.00,
        memo: 'Pago transferencia electrónica Banesco',
      },
    ],
  },
];

// Seed inventory items
const SEED_INVENTORY: InventoryItem[] = [
  {
    id: 'inv-item-1',
    companyId: 'comp-1',
    sku: 'FER-001',
    name: 'Taladro Percutor Industrial 1/2 Pulgada',
    category: 'Herramientas',
    unit: 'unidades',
    currentStock: 4,
    weightedAverageCostVES: 34662.45,
    costUSD: 40.00,
    lastPurchasePriceUSD: 40.00,
    salePriceVES: 50260.55,
    salePriceUSD: 58.00,
    isVatExempt: false,
    vatCondition: 'general_16',
    minStockAlert: 2,
    isSampleData: true,
  },
  {
    id: 'inv-item-2',
    companyId: 'comp-1',
    sku: 'FER-002',
    name: 'Caja de Tornillos Drywall 6x1 (1000 u)',
    category: 'Fijaciones',
    unit: 'cajas',
    currentStock: 18,
    weightedAverageCostVES: 4332.81,
    costUSD: 5.00,
    lastPurchasePriceUSD: 5.00,
    salePriceVES: 6499.21,
    salePriceUSD: 7.50,
    isVatExempt: false,
    vatCondition: 'general_16',
    minStockAlert: 6,
    isSampleData: true,
  },
  {
    id: 'inv-item-3',
    companyId: 'comp-1',
    sku: 'FER-003',
    name: 'Pintura Caucho Mate Blanco Galón',
    category: 'Pinturas',
    unit: 'galones',
    currentStock: 12,
    weightedAverageCostVES: 10398.73,
    costUSD: 12.00,
    lastPurchasePriceUSD: 12.00,
    salePriceVES: 15598.10,
    salePriceUSD: 18.00,
    isVatExempt: false,
    vatCondition: 'general_16',
    minStockAlert: 5,
    isSampleData: true,
  },
  {
    id: 'inv-item-4',
    companyId: 'comp-1',
    sku: 'ALI-004',
    name: 'Harina de Maíz Precocida (Bulto 20 Kg)',
    category: 'Cesta Básica',
    unit: 'bultos',
    currentStock: 15,
    weightedAverageCostVES: 12131.86,
    costUSD: 14.00,
    lastPurchasePriceUSD: 14.00,
    salePriceVES: 16464.66,
    salePriceUSD: 19.00,
    isVatExempt: true,
    vatCondition: 'exento',
    minStockAlert: 5,
    isSampleData: true,
  },
  {
    id: 'inv-item-5',
    companyId: 'comp-1',
    sku: 'FER-005',
    name: 'Disco de Corte Diamantado 4-1/2"',
    category: 'Abrasivos',
    unit: 'unidades',
    currentStock: 3,
    weightedAverageCostVES: 3466.24,
    costUSD: 4.00,
    lastPurchasePriceUSD: 4.00,
    salePriceVES: 5632.65,
    salePriceUSD: 6.50,
    isVatExempt: false,
    vatCondition: 'general_16',
    minStockAlert: 8,
    isSampleData: true,
  },
  {
    id: 'inv-item-201',
    companyId: 'comp-2',
    sku: 'ALI-001',
    name: 'Harina de Maíz Precocida (Bulto 20 Kg)',
    category: 'Cesta Básica',
    unit: 'bultos',
    currentStock: 65,
    weightedAverageCostVES: 12131.86,
    costUSD: 14.00,
    lastPurchasePriceUSD: 14.00,
    salePriceVES: 16464.66,
    salePriceUSD: 19.00,
    isVatExempt: true,
    vatCondition: 'exento',
    minStockAlert: 15,
    isSampleData: true,
  },
  {
    id: 'inv-item-202',
    companyId: 'comp-2',
    sku: 'ALI-002',
    name: 'Aceite Vegetal Comestible (Caja 12x1L)',
    category: 'Víveres',
    unit: 'cajas',
    currentStock: 34,
    weightedAverageCostVES: 19064.35,
    costUSD: 22.00,
    lastPurchasePriceUSD: 22.00,
    salePriceVES: 25996.84,
    salePriceUSD: 30.00,
    isVatExempt: false,
    vatCondition: 'general_16',
    minStockAlert: 8,
    isSampleData: true,
  },
];

// Seed bank statements
const SEED_BANK_STATEMENTS: BankStatementItem[] = [
  {
    id: 'bs-0',
    companyId: 'comp-1',
    date: '2026-09-25',
    bankName: 'Banco de Venezuela Cuenta Corriente',
    reference: 'CAP-001',
    description: 'DEPÓSITO APORTE CAPITAL INICIAL DE SOCIOS',
    amount: 150000.00,
    isReconciled: true,
    matchedEntryId: 'je-0',
    notes: 'Saldo inicial al cierre de septiembre 2026',
    isSampleData: true,
  },
  {
    id: 'bs-1',
    companyId: 'comp-1',
    date: '2026-10-02',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-892104',
    description: 'DEPÓSITO/TRANSFERENCIA CLIENTE COMERCIALIZADORA EL SOL',
    amount: 52000.00,
    isReconciled: true,
    matchedEntryId: 'je-1',
    notes: 'Pago recibido conforme de factura A-00001039',
    isSampleData: true,
  },
  {
    id: 'bs-2',
    companyId: 'comp-1',
    date: '2026-10-10',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-904812',
    description: 'PAGO ELECTRÓNICO PROVEEDORES PARQUE CRISTAL',
    amount: -20800.00,
    isReconciled: true,
    matchedEntryId: 'je-3',
    notes: 'Pago alquiler oficina Chacao',
    isSampleData: true,
  },
  {
    id: 'bs-3',
    companyId: 'comp-1',
    date: '2026-10-14',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-001928',
    description: 'COMISIÓN MANTENIMIENTO DE CUENTA Y TDD',
    amount: -180.00,
    isReconciled: false,
    notes: 'Partida en tránsito / pendiente registrar asiento bancario',
    isSampleData: true,
  },
  {
    id: 'bs-4',
    companyId: 'comp-1',
    date: '2026-10-18',
    bankName: 'Banco de Venezuela Cuenta Corriente',
    reference: 'REF-331920',
    description: 'TRANSFERENCIA PROVEEDOR EQUIPO DE COMPUTACIÓN FAC-EQ-402',
    amount: -18500.00,
    isReconciled: true,
    matchedEntryId: 'je-9',
    notes: 'Adquisición de activo fijo / equipo de facturación',
    isSampleData: true,
  },
  {
    id: 'bs-5',
    companyId: 'comp-1',
    date: '2026-10-15',
    bankName: 'Banco de Venezuela Cuenta Corriente',
    reference: 'REF-330411',
    description: 'PAGO NÓMINA 1RA QUINCENA OCTUBRE 2026',
    amount: -14200.00,
    isReconciled: true,
    matchedEntryId: 'je-10',
    notes: 'Transferencia quincenal de nómina administrativa',
    isSampleData: true,
  },
  {
    id: 'bs-6',
    companyId: 'comp-1',
    date: '2026-10-16',
    bankName: 'Banco de Venezuela Cuenta Corriente',
    reference: 'REF-330885',
    description: 'ENTERAMIENTO SENIAT RETENCIÓN IVA PLANILLA 99035',
    amount: -2400.00,
    isReconciled: true,
    matchedEntryId: 'je-11',
    notes: 'Pago electrónico de retención IVA practicada',
    isSampleData: true,
  },
  {
    id: 'bs-201',
    companyId: 'comp-2',
    date: '2026-10-05',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-772101',
    description: 'TRANSFERENCIA ABASTOS LA SIERRA MÉRIDA',
    amount: 49600.00,
    isReconciled: true,
    matchedEntryId: 'je-201',
    notes: 'Cobro factura F-00000301',
    isSampleData: true,
  },
  {
    id: 'bs-202',
    companyId: 'comp-2',
    date: '2026-10-07',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-772409',
    description: 'PAGO AGROINDUSTRIAL LOS ANDES C.A.',
    amount: -28000.00,
    isReconciled: true,
    matchedEntryId: 'je-202',
    notes: 'Pago compra inventario factura 007412',
    isSampleData: true,
  },
  {
    id: 'bs-301',
    companyId: 'comp-3',
    date: '2026-10-08',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-610294',
    description: 'TRANSFERENCIA CLÍNICA SAN CRISTÓBAL',
    amount: 31200.00,
    isReconciled: true,
    matchedEntryId: 'je-301',
    notes: 'Cobro neto factura S-00000118 tras retención 75%',
    isSampleData: true,
  },
  {
    id: 'bs-302',
    companyId: 'comp-3',
    date: '2026-10-09',
    bankName: 'Banco Banesco Cuenta Corriente',
    reference: 'REF-610511',
    description: 'PAGO SUMINISTROS ELÉCTRICOS FRONTERA',
    amount: -11600.00,
    isReconciled: true,
    matchedEntryId: 'je-302',
    notes: 'Compra insumos técnicos factura 002290',
    isSampleData: true,
  },
];

// Seed ISLR Retentions (Decreto 1.808)
const SEED_ISLR_RETENTIONS: IslrRetentionRecord[] = [
  {
    id: 'islr-sample-1',
    companyId: 'comp-1',
    voucherNumber: '202610-00000001',
    issueDate: '2026-10-10',
    fiscalPeriod: '2026-10',
    subjectType: 'PJD',
    beneficiaryName: 'Inmobiliaria Parque Cristal, C.A.',
    beneficiaryRif: 'J-30112233-4',
    beneficiaryAddress: 'Av. Francisco de Miranda, Edif. Parque Cristal, Chacao, Caracas',
    conceptId: 'arrendamiento_inmuebles',
    conceptCode: '028',
    conceptDescription: 'Arrendamiento de Bienes Inmuebles (Locales / Oficinas)',
    invoiceId: 'inv-c-2',
    invoiceNumber: '008129',
    invoiceControlNumber: '00-0094812',
    invoiceDate: '2026-10-10',
    enteredAmountVES: 23200.0,
    includesVat: true,
    vatRateApplied: 16,
    exemptAmountVES: 0,
    vatSeparatedVES: 3200.0,
    totalDocumentVES: 23200.0,
    taxableBaseVES: 20000.0,
    effectiveTaxableRatio: 1,
    retentionRate: 5,
    utValueVES: 43.0,
    sustraendoVES: 0,
    exemptThresholdVES: 0,
    isBelowExemptThreshold: false,
    grossRetentionVES: 1000.0,
    retainedAmountVES: 1000.0,
    netPayableVES: 22200.0,
    bcvRate: 875.6505,
    bcvRateDate: '2026-10-09',
    status: 'pendiente_enterar',
    notes: 'Retención 5% PJD sobre canon de arrendamiento oficina octubre 2026.',
    isSampleData: true,
    createdAt: '2026-10-10T11:30:00.000Z',
  },
  {
    id: 'islr-sample-2',
    companyId: 'comp-1',
    voucherNumber: '202610-00000002',
    issueDate: '2026-10-14',
    fiscalPeriod: '2026-10',
    subjectType: 'PNR',
    beneficiaryName: 'Lic. Carlos Eduardo Mendoza',
    beneficiaryRif: 'V-14528391-2',
    beneficiaryAddress: 'Urb. Los Palos Grandes, Chacao, Caracas',
    conceptId: 'honorarios_profesionales',
    conceptCode: '001',
    conceptDescription: 'Honorarios Profesionales No Mercantiles',
    invoiceNumber: 'H-00000114',
    invoiceControlNumber: '00-0001824',
    invoiceDate: '2026-10-14',
    enteredAmountVES: 15000.0,
    includesVat: false,
    vatRateApplied: 0,
    exemptAmountVES: 0,
    vatSeparatedVES: 0,
    totalDocumentVES: 15000.0,
    taxableBaseVES: 15000.0,
    effectiveTaxableRatio: 1,
    retentionRate: 3,
    utValueVES: 43.0,
    sustraendoVES: 107.5,
    exemptThresholdVES: 3583.34,
    isBelowExemptThreshold: false,
    grossRetentionVES: 450.0,
    retainedAmountVES: 342.5,
    netPayableVES: 14657.5,
    bcvRate: 882.4,
    bcvRateDate: '2026-10-14',
    status: 'pendiente_enterar',
    notes: 'Honorarios profesionales de auditoría y asesoría fiscal (3% menos sustraendo Bs. 107,50).',
    isSampleData: true,
    createdAt: '2026-10-14T16:00:00.000Z',
  },
];

// Seed Cash Boxes, Movements & Counts (Módulo de Caja para comp-1)
const SEED_CASH_BOXES: CashBox[] = [
  {
    id: 'cb-1',
    companyId: 'comp-1',
    name: 'Caja Principal (Efectivo Bs.)',
    type: 'caja_general',
    currency: 'VES',
    accountCode: '1.1.01.01',
    accountName: 'Caja Principal (Moneda Nacional)',
    custodianName: 'Tesorería Sede Chacao',
    openingBalance: 0,
    notes: 'Caja receptora de cobranzas en efectivo en Bolívares.',
    isActive: true,
    isSampleData: true,
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'cb-2',
    companyId: 'comp-1',
    name: 'Caja Chica Sede Chacao',
    type: 'caja_chica',
    currency: 'VES',
    accountCode: '1.1.01.02',
    accountName: 'Caja Chica',
    assignedFundVES: 5000.0,
    replenishThresholdPct: 30,
    custodianName: 'Asistente Administrativo',
    openingBalance: 0,
    notes: 'Fondo fijo asignado de Bs. 5.000,00 para gastos menores con vale.',
    isActive: true,
    isSampleData: true,
    createdAt: '2026-10-01T08:00:00.000Z',
  },
  {
    id: 'cb-3',
    companyId: 'comp-1',
    name: 'Caja en Divisas (USD Efectivo)',
    type: 'caja_divisas',
    currency: 'USD',
    accountCode: '1.1.01.07',
    accountName: 'Caja en Divisas (USD Efectivo)',
    custodianName: 'Gerencia Administrativa',
    openingBalance: 0,
    notes: 'Custodia de efectivo en dólares americanos valuado a tasa oficial BCV.',
    isActive: true,
    isSampleData: true,
    createdAt: '2026-10-01T08:00:00.000Z',
  },
];

const SEED_CASH_MOVEMENTS: CashMovement[] = [
  {
    id: 'cm-1',
    companyId: 'comp-1',
    cashBoxId: 'cb-1',
    date: '2026-10-05',
    type: 'ingreso',
    concept: 'Ventas al contado en efectivo mostrador (Cliente Varios)',
    amount: 12000.0,
    currency: 'VES',
    amountVES: 12000.0,
    amountUSD: 13.79,
    bcvRateUsed: 870.2,
    bcvRateDate: '2026-10-05',
    supportType: 'recibo',
    supportReference: 'REC-00105',
    counterpartyName: 'Clientes de Mostrador',
    counterpartAccountCode: '4.1.01.01',
    counterpartAccountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
    journalEntryId: 'je-5',
    notes: 'Ingreso diario de caja en moneda nacional.',
    isSampleData: true,
    createdAt: '2026-10-05T14:20:00.000Z',
  },
  {
    id: 'cm-2-out',
    companyId: 'comp-1',
    cashBoxId: 'cb-1',
    date: '2026-10-06',
    type: 'egreso',
    concept: 'Traslado de efectivo para apertura de Fondo Fijo Caja Chica',
    amount: 5000.0,
    currency: 'VES',
    amountVES: 5000.0,
    amountUSD: 5.75,
    bcvRateUsed: 870.2,
    bcvRateDate: '2026-10-06',
    supportType: 'comprobante_reposicion',
    supportReference: 'REP-CC-001',
    counterpartyName: 'Caja Chica Sede Chacao',
    counterpartAccountCode: '1.1.01.02',
    counterpartAccountName: '1.1.01.02 - Caja Chica',
    journalEntryId: 'je-6',
    notes: 'Salida de Caja Principal para fondeo de Caja Chica.',
    isSampleData: true,
    createdAt: '2026-10-06T09:15:00.000Z',
  },
  {
    id: 'cm-2',
    companyId: 'comp-1',
    cashBoxId: 'cb-2',
    date: '2026-10-06',
    type: 'reposicion',
    concept: 'Fondeo inicial de Caja Chica Sede Chacao desde Caja Principal',
    amount: 5000.0,
    currency: 'VES',
    amountVES: 5000.0,
    amountUSD: 5.75,
    bcvRateUsed: 870.2,
    bcvRateDate: '2026-10-06',
    supportType: 'comprobante_reposicion',
    supportReference: 'REP-CC-001',
    counterpartyName: 'Caja Principal (Efectivo Bs.)',
    counterpartAccountCode: '1.1.01.01',
    counterpartAccountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
    journalEntryId: 'je-6',
    notes: 'Asignación inicial de fondo fijo de caja chica.',
    isSampleData: true,
    createdAt: '2026-10-06T09:15:00.000Z',
  },
  {
    id: 'cm-3',
    companyId: 'comp-1',
    cashBoxId: 'cb-2',
    date: '2026-10-12',
    type: 'egreso',
    concept: 'Compra de papelería, resma de papel y artículos de limpieza',
    amount: 1450.0,
    currency: 'VES',
    amountVES: 1450.0,
    amountUSD: 1.65,
    bcvRateUsed: 879.1,
    bcvRateDate: '2026-10-12',
    supportType: 'vale_caja_chica',
    supportReference: 'VALE-014',
    counterpartyName: 'Papelería La Castellana',
    counterpartAccountCode: '6.1.01.05',
    counterpartAccountName: '6.1.01.05 - Artículos de Oficina y Limpieza',
    journalEntryId: 'je-7',
    notes: 'Gasto menor respaldado con factura simplificada y vale firmado.',
    isSampleData: true,
    createdAt: '2026-10-12T16:10:00.000Z',
  },
  {
    id: 'cm-4',
    companyId: 'comp-1',
    cashBoxId: 'cb-3',
    date: '2026-10-15',
    type: 'ingreso',
    concept: 'Aporte operativo en efectivo USD para fondo de Caja en Divisas',
    amount: 250.0,
    currency: 'USD',
    amountVES: 221375.0,
    amountUSD: 250.0,
    bcvRateUsed: 885.5,
    bcvRateDate: '2026-10-15',
    supportType: 'recibo',
    supportReference: 'REC-USD-009',
    counterpartyName: 'Socios Inversiones El Ávila',
    counterpartAccountCode: '3.1.01.01',
    counterpartAccountName: '3.1.01.01 - Capital Social Suscrito y Pagado',
    journalEntryId: 'je-8',
    notes: 'Recepción física de USD 250,00 en efectivo.',
    isSampleData: true,
    createdAt: '2026-10-15T10:00:00.000Z',
  },
];

const SEED_CASH_COUNTS: CashCountRecord[] = [
  {
    id: 'cc-1',
    companyId: 'comp-1',
    cashBoxId: 'cb-2',
    cashBoxName: 'Caja Chica Sede Chacao',
    date: '2026-10-15',
    currency: 'VES',
    bookBalance: 3550.0,
    countedBalance: 3550.0,
    difference: 0,
    status: 'cuadrado',
    bcvRateUsed: 885.5,
    denominationsBreakdown: [
      { label: 'Billete Bs. 500', unitValue: 500, quantity: 4 },
      { label: 'Billete Bs. 200', unitValue: 200, quantity: 6 },
      { label: 'Billete Bs. 100', unitValue: 100, quantity: 3 },
      { label: 'Billete Bs. 50', unitValue: 50, quantity: 1 },
    ],
    responsibleName: 'Asistente Administrativo',
    notes:
      'Arqueo quincenal conforme: Bs. 3.550,00 en efectivo + Bs. 1.450,00 en Vale #014 = Bs. 5.000,00 Fondo Fijo asignado.',
    isSampleData: true,
    createdAt: '2026-10-15T17:30:00.000Z',
  },
];

const SEED_PRODUCTION_ORDERS: ProductionOrder[] = [
  {
    id: 'prod-sample-1',
    companyId: 'comp-1',
    orderNumber: 'OP-2026-001',
    productName: 'Camisas Polo Corporativas (Taller de Confección)',
    productSku: 'CONF-POLO-01',
    unitOfMeasure: 'camisas',
    plannedQuantity: 24,
    producedQuantity: 24,
    soldQuantity: 0,
    startDate: '2026-10-05',
    completionDate: '2026-10-10',
    status: 'terminada',
    bcvRateUsed: 866.5612,
    materials: [
      {
        id: 'pm-s1-1',
        name: 'Tela Piqué de Algodón (26 metros)',
        unit: 'metros',
        quantity: 26,
        currency: 'USD',
        unitCostOrigin: 5.5,
        unitCostVES: 4766.09,
        totalCostVES: 123918.25,
        totalCostUSD: 143.0,
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      },
      {
        id: 'pm-s1-2',
        name: 'Cuellos, Puños, Botones, Hilos y Etiquetas',
        unit: 'juegos',
        quantity: 24,
        currency: 'USD',
        unitCostOrigin: 1.75,
        unitCostVES: 1516.48,
        totalCostVES: 36395.57,
        totalCostUSD: 42.0,
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      },
    ],
    labor: [
      {
        id: 'pl-s1-1',
        roleOrWorker: 'Corte, Costura en Overlock/Recta y Acabado',
        hours: 20,
        currency: 'USD',
        ratePerHourOrigin: 3.5,
        totalCostVES: 60659.28,
        totalCostUSD: 70.0,
        sourceAccountCode: '2.1.02.01',
      },
    ],
    overheads: [
      {
        id: 'po-s1-1',
        concept: 'Luz del taller, desgaste de máquinas y bolsas de empaque',
        allocationBasis: 'Prorrateo del taller',
        fromProration: true,
        currency: 'USD',
        amountOrigin: 33.0,
        totalCostVES: 28596.52,
        totalCostUSD: 33.0,
        sourceAccountCode: '5.1.01.08',
      },
    ],
    totalMpdVES: 160313.82,
    totalModVES: 60659.28,
    totalCifVES: 28596.52,
    totalCostVES: 249569.62,
    totalCostUSD: 288.0,
    unitCostVES: 10398.73,
    unitCostUSD: 12.0,
    notes: 'Lote de ejemplo en confección: 24 camisas terminadas a $12,00 cada una.',
    isSampleData: true,
    createdAt: '2026-10-05T09:00:00.000Z',
    updatedAt: '2026-10-10T16:30:00.000Z',
  },
  {
    id: 'prod-sample-2',
    companyId: 'comp-1',
    orderNumber: 'OP-2026-002',
    productName: 'Torta Marmoleada Artesanal en Porciones (Repostería)',
    productSku: 'REP-TOR-02',
    unitOfMeasure: 'porciones',
    plannedQuantity: 30,
    producedQuantity: 30,
    soldQuantity: 0,
    startDate: '2026-10-14',
    status: 'en_proceso',
    bcvRateUsed: 885.5,
    materials: [
      {
        id: 'pm-s2-1',
        name: 'Harina, Azúcar, Mantequilla, Huevos y Cacao',
        unit: 'tandas',
        quantity: 3,
        currency: 'USD',
        unitCostOrigin: 12.0,
        unitCostVES: 10626.0,
        totalCostVES: 31878.0,
        totalCostUSD: 36.0,
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      },
      {
        id: 'pm-s2-2',
        name: 'Envases Transparentes con Tapa y Etiquetas',
        unit: 'unidades',
        quantity: 30,
        currency: 'USD',
        unitCostOrigin: 0.4,
        unitCostVES: 354.2,
        totalCostVES: 10626.0,
        totalCostUSD: 12.0,
        deductFromInventory: false,
        inventoryDeducted: false,
        sourceAccountCode: '1.1.03.05',
      },
    ],
    labor: [
      {
        id: 'pl-s2-1',
        roleOrWorker: 'Preparación, Horneado y Empaque Artesanal',
        hours: 6,
        currency: 'USD',
        ratePerHourOrigin: 3.5,
        totalCostVES: 18595.5,
        totalCostUSD: 21.0,
        sourceAccountCode: '2.1.02.01',
      },
    ],
    overheads: [
      {
        id: 'po-s2-1',
        concept: 'Gas de horno, electricidad y limpieza de cocina',
        allocationBasis: 'Por tanda horneada',
        fromProration: false,
        currency: 'USD',
        amountOrigin: 6.0,
        totalCostVES: 5313.0,
        totalCostUSD: 6.0,
        sourceAccountCode: '5.1.01.08',
      },
    ],
    totalMpdVES: 42504.0,
    totalModVES: 18595.5,
    totalCifVES: 5313.0,
    totalCostVES: 66412.5,
    totalCostUSD: 75.0,
    unitCostVES: 2213.75,
    unitCostUSD: 2.5,
    notes: 'Lote artesanal de ejemplo: 30 porciones listas a $2,50 cada una.',
    isSampleData: true,
    createdAt: '2026-10-14T10:15:00.000Z',
    updatedAt: '2026-10-14T10:15:00.000Z',
  },
];

// Helpers
function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.error(`Error loading key ${key}:`, err);
    return defaultValue;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error(`Error saving key ${key}:`, err);
  }
}

function getHistoricalBcvRateForDate(dateStr?: string): {
  rate: number;
  source: 'AUTO' | 'MANUAL';
  status: 'OFICIAL' | 'MANUAL' | 'SIN_TASA';
  isExact: boolean;
  notes: string;
  hasRate: boolean;
} {
  const targetDate = (dateStr || new Date().toISOString()).split('T')[0].trim();
  try {
    const raw = localStorage.getItem('cf_bcv_rates_history_v1');
    if (raw) {
      const map = JSON.parse(raw);
      if (map[targetDate] && Number(map[targetDate].rate) > 0) {
        const isManual = map[targetDate].source === 'MANUAL';
        return {
          rate: Number(map[targetDate].rate),
          source: isManual ? 'MANUAL' : 'AUTO',
          status: isManual ? 'MANUAL' : 'OFICIAL',
          isExact: true,
          notes: map[targetDate].notes || (isManual ? 'Tasa manual' : `Tasa oficial BCV (${Number(map[targetDate].rate).toFixed(2)} Bs/$)`),
          hasRate: true,
        };
      }
      const sorted = Object.keys(map).sort((a, b) => a.localeCompare(b));
      let closestPreceding: string | null = null;
      for (const d of sorted) {
        if (d <= targetDate && map[d] && Number(map[d].rate) > 0) {
          closestPreceding = d;
        } else if (d > targetDate) {
          break;
        }
      }
      if (closestPreceding && map[closestPreceding]) {
        const isManual = map[closestPreceding].source === 'MANUAL';
        const diffDays = Math.ceil(Math.abs(new Date(targetDate).getTime() - new Date(closestPreceding).getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 10) {
          return {
            rate: Number(map[closestPreceding].rate),
            source: isManual ? 'MANUAL' : 'AUTO',
            status: isManual ? 'MANUAL' : 'OFICIAL',
            isExact: false,
            notes: `Tasa oficial día hábil anterior (${closestPreceding}: ${Number(map[closestPreceding].rate).toFixed(2)} Bs/$)`,
            hasRate: true,
          };
        }
      }
    }
  } catch {
    // fallback below
  }
  return {
    rate: 0,
    source: 'AUTO',
    status: 'SIN_TASA',
    isExact: false,
    notes: 'Sin tasa, pendiente (ingrese tasa bcv.org.ve)',
    hasRate: false,
  };
}

export const StorageService = {
  // Initialization & Self-Healing Migration
  init() {
    if (!localStorage.getItem(STORAGE_KEYS.COMPANIES)) {
      saveToStorage(STORAGE_KEYS.COMPANIES, DEFAULT_COMPANIES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.ACTIVE_COMPANY_ID)) {
      saveToStorage(STORAGE_KEYS.ACTIVE_COMPANY_ID, DEFAULT_COMPANIES[0].id);
    }
    if (!localStorage.getItem(STORAGE_KEYS.CURRENT_USER)) {
      saveToStorage(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
    }
    if (!localStorage.getItem(STORAGE_KEYS.BCV_RATE)) {
      saveToStorage(STORAGE_KEYS.BCV_RATE, 896.12);
    }
    if (!localStorage.getItem(STORAGE_KEYS.FISCAL_INVOICES)) {
      saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, SEED_INVOICES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.JOURNAL_ENTRIES)) {
      saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, SEED_JOURNAL_ENTRIES);
    }
    if (!localStorage.getItem(STORAGE_KEYS.INVENTORY_ITEMS)) {
      saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, SEED_INVENTORY);
    }
    if (!localStorage.getItem(STORAGE_KEYS.BANK_STATEMENTS)) {
      saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, SEED_BANK_STATEMENTS);
    }
    if (!localStorage.getItem(STORAGE_KEYS.OBLIGATIONS)) {
      saveToStorage(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    }
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    if (!sampleDeleted) {
      if (!localStorage.getItem(STORAGE_KEYS.EMPLOYEES)) {
        saveToStorage(STORAGE_KEYS.EMPLOYEES, DEFAULT_EMPLOYEES);
      }
      if (!localStorage.getItem(STORAGE_KEYS.BENEFIT_ADVANCES)) {
        saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, DEFAULT_BENEFIT_ADVANCES);
      }
      if (!localStorage.getItem(STORAGE_KEYS.ISLR_RETENTIONS)) {
        saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, SEED_ISLR_RETENTIONS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.CASH_BOXES)) {
        saveToStorage(STORAGE_KEYS.CASH_BOXES, SEED_CASH_BOXES);
      }
      if (!localStorage.getItem(STORAGE_KEYS.CASH_MOVEMENTS)) {
        saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, SEED_CASH_MOVEMENTS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.CASH_COUNTS)) {
        saveToStorage(STORAGE_KEYS.CASH_COUNTS, SEED_CASH_COUNTS);
      }
      if (!localStorage.getItem(STORAGE_KEYS.PRODUCTION_ORDERS)) {
        saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, SEED_PRODUCTION_ORDERS);
      }

      // Softly ensure all 3 demo companies and their seed items exist for existing sessions
      try {
        const currentComps = loadFromStorage<Company[]>(STORAGE_KEYS.COMPANIES, []);
        let compsChanged = false;
        const nextComps = currentComps.map((c) => {
          if (c.id === 'comp-2' && c.name === 'Distribuidora Los Próceres, S.R.L.' && c.isSampleData) {
            compsChanged = true;
            return DEFAULT_COMPANIES[1];
          }
          return c;
        });
        DEFAULT_COMPANIES.forEach((dc) => {
          if (!nextComps.some((c) => c.id === dc.id)) {
            nextComps.push(dc);
            compsChanged = true;
          }
        });
        if (compsChanged) {
          saveToStorage(STORAGE_KEYS.COMPANIES, nextComps);
        }

        const mergeMissingSeeds = <T extends { id: string }>(key: string, seeds: T[]) => {
          const existing = loadFromStorage<T[]>(key, []);
          const existingIds = new Set(existing.map((x) => x.id));
          const missing = seeds.filter((s) => !existingIds.has(s.id));
          if (missing.length > 0) {
            saveToStorage(key, [...existing, ...missing]);
          }
        };
        mergeMissingSeeds(STORAGE_KEYS.FISCAL_INVOICES, SEED_INVOICES);
        mergeMissingSeeds(STORAGE_KEYS.JOURNAL_ENTRIES, SEED_JOURNAL_ENTRIES);
        mergeMissingSeeds(STORAGE_KEYS.INVENTORY_ITEMS, SEED_INVENTORY);
        mergeMissingSeeds(STORAGE_KEYS.BANK_STATEMENTS, SEED_BANK_STATEMENTS);
        mergeMissingSeeds(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
        mergeMissingSeeds(STORAGE_KEYS.EMPLOYEES, DEFAULT_EMPLOYEES);
        mergeMissingSeeds(STORAGE_KEYS.ISLR_RETENTIONS, SEED_ISLR_RETENTIONS);
        mergeMissingSeeds(STORAGE_KEYS.CASH_BOXES, SEED_CASH_BOXES);
        mergeMissingSeeds(STORAGE_KEYS.CASH_MOVEMENTS, SEED_CASH_MOVEMENTS);
        mergeMissingSeeds(STORAGE_KEYS.CASH_COUNTS, SEED_CASH_COUNTS);
        mergeMissingSeeds(STORAGE_KEYS.PRODUCTION_ORDERS, SEED_PRODUCTION_ORDERS);

        // Upgrade legacy sample production orders (KIT-PIN-01 / CMB-FER-02) cleanly to entrepreneur examples
        const existingProdOrders = loadFromStorage<ProductionOrder[]>(
          STORAGE_KEYS.PRODUCTION_ORDERS,
          []
        );
        let prodChanged = false;
        const upgradedProdOrders = existingProdOrders.map((po) => {
          if (
            po.isSampleData &&
            ((po.id === 'prod-sample-1' && po.productSku === 'KIT-PIN-01') ||
              (po.id === 'prod-sample-2' && po.productSku === 'CMB-FER-02'))
          ) {
            const replacement = SEED_PRODUCTION_ORDERS.find((s) => s.id === po.id);
            if (replacement) {
              prodChanged = true;
              return replacement;
            }
          }
          return po;
        });
        if (prodChanged) {
          saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, upgradedProdOrders);
        }
      } catch (e) {
        console.warn('Sample multi-company merge warning:', e);
      }
    }

    // 1. SELF-HEALING: Sanitize user profile to remove any old mock/placeholder data
    try {
      const currentUser = loadFromStorage<UserAccount>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
      if (
        currentUser.name === 'Lic. María Elena Gómez' ||
        currentUser.name === 'Contador Colegiado' ||
        currentUser.cpcNumber === 'CPC N° 84.192' ||
        currentUser.cpcNumber === 'CPC-78901'
      ) {
        currentUser.name = '';
        currentUser.cpcNumber = '';
        currentUser.rif = '';
        currentUser.phone = '';
        currentUser.email = '';
        saveToStorage(STORAGE_KEYS.CURRENT_USER, currentUser);
      }
    } catch (e) {
      console.warn('User profile sanitize error:', e);
    }

    // 2. SELF-HEALING: Recalculate entries with accurate historical BCV rates
    try {
      const entries = loadFromStorage<JournalEntry[]>(STORAGE_KEYS.JOURNAL_ENTRIES, []);
      let entriesChanged = false;
      const updatedEntries = entries.map((entry) => {
        let changed = false;
        let rate = entry.bcvRate;
        let rateDate = entry.bcvRateDate;
        let rateSource = entry.bcvRateSource;
        let rateNotes = entry.bcvRateNotes;
        let isSample = entry.isSampleData;

        let linkedInv = entry.linkedInvoiceId;
        let payType = entry.paymentType;

        if (['je-1', 'je-2', 'je-3', 'je-4'].includes(entry.id)) {
          if (!isSample) {
            isSample = true;
            changed = true;
          }
        }
        if (entry.id === 'je-4' && (!linkedInv || !payType)) {
          linkedInv = 'inv-v-1';
          payType = 'cobro_venta';
          changed = true;
        }

        // Fix specifically entry 1 if it had the old rate 45 or amount 1288.88
        if (entry.id === 'je-1' && (rate < 500 || entry.amountUSD === 1288.88 || rate === 45 || rate === 45.2)) {
          rate = 866.5612;
          rateDate = '2026-10-02';
          rateSource = 'AUTO';
          rateNotes = 'Tasa oficial BCV de la fecha (Bs. 866,56)';
          changed = true;
        } else if (entry.date.startsWith('2026') && (rate < 100 || !rateDate || entry.amountUSD === 1288.88)) {
          const lookup = getHistoricalBcvRateForDate(entry.date);
          if (lookup.hasRate && lookup.rate > 0) {
            rate = lookup.rate;
            rateDate = entry.date;
            rateSource = lookup.source;
            rateNotes = lookup.notes;
            changed = true;
          }
        }

        const calculatedUsd = rate > 0 ? Number((entry.amountVES / rate).toFixed(2)) : 0;
        if (Math.abs((entry.amountUSD || 0) - calculatedUsd) > 0.05) {
          changed = true;
        }

        if (changed) {
          entriesChanged = true;
          return {
            ...entry,
            currencyOrigin: entry.currencyOrigin || 'VES',
            bcvRate: rate,
            bcvRateDate: rateDate || entry.date,
            bcvRateSource: rateSource || 'AUTO',
            bcvRateNotes: rateNotes,
            amountUSD: calculatedUsd,
            isSampleData: isSample,
            linkedInvoiceId: linkedInv,
            paymentType: payType,
          };
        }
        return entry;
      });

      // Inject je-4 only if sample company comp-1 still exists (avoid resurrecting deleted sample data)
      const storedCompanies = loadFromStorage<Company[]>(STORAGE_KEYS.COMPANIES, DEFAULT_COMPANIES);
      const hasSampleComp1 = storedCompanies.some((c) => c.id === 'comp-1');
      const hasJe4 = updatedEntries.some((e) => e.id === 'je-4');
      if (!hasJe4 && hasSampleComp1) {
        updatedEntries.push({
          id: 'je-4',
          companyId: 'comp-1',
          entryNumber: 4,
          date: '2026-10-02',
          description: 'Cobro de Factura A-00001039 Comercializadora El Sol, C.A. mediante transferencia bancaria Banesco REF-892104',
          referenceDoc: 'Transferencia REF-892104 / Factura A-00001039',
          currencyOrigin: 'VES',
          amountUSD: 60.01,
          amountVES: 52000.00,
          bcvRate: 866.5612,
          bcvRateDate: '2026-10-02',
          bcvRateSource: 'AUTO',
          bcvRateNotes: 'Tasa oficial BCV de la fecha (Bs. 866,56)',
          isSampleData: true,
          linkedInvoiceId: 'inv-v-1',
          paymentType: 'cobro_venta',
          createdAt: '2026-10-02T15:30:00Z',
          lines: [
            {
              id: 'jl-4-1',
              accountCode: '1.1.01.03',
              accountName: '1.1.01.03 - Banco Banesco Cuenta Corriente',
              debit: 52000.00,
              credit: 0,
              memo: 'Ingreso a cuenta Banesco por transferencia cliente s/f A-00001039',
            },
            {
              id: 'jl-4-2',
              accountCode: '1.1.02.01',
              accountName: '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)',
              debit: 0,
              credit: 52000.00,
              memo: 'Cancelación de saldo comercial cliente Comercializadora El Sol',
            },
          ],
        });
        entriesChanged = true;
      }

      if (entriesChanged) {
        saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, updatedEntries);
      }
    } catch (e) {
      console.warn('Entries rate migration error:', e);
    }

    // 3. SELF-HEALING: Recalculate invoices with accurate historical BCV rates
    try {
      const invoices = loadFromStorage<FiscalInvoice[]>(STORAGE_KEYS.FISCAL_INVOICES, []);
      let invChanged = false;
      const updatedInvoices = invoices.map((inv) => {
        let changed = false;
        let rate = inv.bcvRate;
        let isSample = inv.isSampleData;

        if (['inv-v-1', 'inv-v-2', 'inv-v-3', 'inv-c-1', 'inv-c-2'].includes(inv.id)) {
          if (!isSample) {
            isSample = true;
            changed = true;
          }
        }

        // Fix specifically inv-v-1
        if (inv.id === 'inv-v-1' && (rate < 500 || inv.usdReferenceAmount === 1288.88 || rate === 45 || rate === 45.2)) {
          rate = 866.5612;
          inv.bcvRate = rate;
          inv.bcvRateDate = '2026-10-02';
          inv.bcvRateSource = 'AUTO';
          inv.bcvRateNotes = 'Tasa oficial BCV de la fecha (Bs. 866,56)';
          inv.usdReferenceAmount = 66.93;
          changed = true;
        } else if (inv.operationDate.startsWith('2026') && (rate < 100 || !inv.bcvRateDate)) {
          const lookup = getHistoricalBcvRateForDate(inv.operationDate);
          if (lookup.hasRate && lookup.rate > 0) {
            rate = lookup.rate;
            inv.bcvRate = rate;
            inv.bcvRateDate = inv.operationDate;
            inv.bcvRateSource = lookup.source;
            inv.bcvRateNotes = lookup.notes;
            changed = true;
          }
        }

        const calculatedUsd = rate > 0 ? Number((inv.totalWithVat / rate).toFixed(2)) : 0;
        if (Math.abs((inv.usdReferenceAmount || 0) - calculatedUsd) > 0.05) {
          inv.usdReferenceAmount = calculatedUsd;
          changed = true;
        }

        if (isSample !== inv.isSampleData) {
          inv.isSampleData = isSample;
          changed = true;
        }

        if (changed) invChanged = true;
        return inv;
      });
      if (invChanged) {
        saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, updatedInvoices);
      }
    } catch (e) {
      console.warn('Invoices rate migration error:', e);
    }
  },

  // BCV Rate
  getBcvRate(): number {
    return loadFromStorage<number>(STORAGE_KEYS.BCV_RATE, 896.12);
  },
  setBcvRate(rate: number): void {
    saveToStorage(STORAGE_KEYS.BCV_RATE, rate);
  },

  // User
  getUser(): UserAccount {
    return loadFromStorage<UserAccount>(STORAGE_KEYS.CURRENT_USER, DEFAULT_USER);
  },
  setUser(user: UserAccount): void {
    saveToStorage(STORAGE_KEYS.CURRENT_USER, user);
  },

  // Companies
  getCompanies(): Company[] {
    const list = loadFromStorage<Company[]>(STORAGE_KEYS.COMPANIES, DEFAULT_COMPANIES);
    const zeroLaborDefaults: LaborMunicipalParams = {
      ...DEFAULT_LABOR_MUNICIPAL_PARAMS,
      hasEmployees: false,
      employeesCount: 0,
      monthlyPayrollBaseVES: 0,
      quarterlyPayrollBaseVES: 0,
      municipalityGrossIncomeEstimateVES: 0,
    };
    return list.map((c) => {
      const isSample = Boolean(c.isSampleData) || c.id === 'comp-1' || c.id === 'comp-2' || c.id === 'comp-3';
      return {
        ...c,
        isSampleData: isSample,
        fiscalParams: {
          ...c.fiscalParams,
          utValueVES: c.fiscalParams?.utValueVES && c.fiscalParams.utValueVES > 0 ? c.fiscalParams.utValueVES : DEFAULT_UT_VALUE_VES,
          islrCorrelativeNext: c.fiscalParams?.islrCorrelativeNext && c.fiscalParams.islrCorrelativeNext > 0 ? c.fiscalParams.islrCorrelativeNext : 1,
        },
        notificationSettings: c.notificationSettings
          ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...c.notificationSettings }
          : { ...DEFAULT_NOTIFICATION_SETTINGS },
        laborMunicipalParams: c.laborMunicipalParams
          ? { ...(isSample ? DEFAULT_LABOR_MUNICIPAL_PARAMS : zeroLaborDefaults), ...c.laborMunicipalParams }
          : { ...(isSample ? DEFAULT_LABOR_MUNICIPAL_PARAMS : zeroLaborDefaults) },
      };
    });
  },
  getActiveCompany(): Company {
    const list = this.getCompanies();
    const activeId = loadFromStorage<string>(STORAGE_KEYS.ACTIVE_COMPANY_ID, list[0]?.id || 'comp-1');
    const found = list.find((c) => c.id === activeId);
    return found || list[0] || DEFAULT_COMPANIES[0];
  },
  setActiveCompany(id: string): void {
    saveToStorage(STORAGE_KEYS.ACTIVE_COMPANY_ID, id);
  },
  saveCompany(company: Company): void {
    const list = this.getCompanies();
    const idx = list.findIndex((c) => c.id === company.id);
    if (idx >= 0) {
      list[idx] = company;
    } else {
      list.push(company);
    }
    saveToStorage(STORAGE_KEYS.COMPANIES, list);
  },
  deleteCompany(companyId: string): { success: boolean; message: string } {
    const list = this.getCompanies();
    if (list.length <= 1) {
      return { success: false, message: 'No se puede eliminar la única empresa registrada. Cree otra antes de eliminar esta.' };
    }
    const filtered = list.filter((c) => c.id !== companyId);
    saveToStorage(STORAGE_KEYS.COMPANIES, filtered);

    // Delete all related records for this company
    this.deleteCompanyData(companyId);

    // Set new active company if deleted company was active or missing
    const currentActiveId = loadFromStorage<string>(STORAGE_KEYS.ACTIVE_COMPANY_ID, '');
    if (currentActiveId === companyId || !filtered.some((c) => c.id === currentActiveId)) {
      this.setActiveCompany(filtered[0].id);
    }
    return { success: true, message: 'Empresa y todos sus libros contables eliminados exitosamente.' };
  },
  deleteCompanyData(companyId: string): void {
    const invoices = this.getInvoices().filter((i) => i.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, invoices);

    const entries = this.getJournalEntries().filter((e) => e.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, entries);

    const inventory = this.getInventoryItems().filter((item) => item.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, inventory);

    const bank = this.getBankStatements().filter((b) => b.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, bank);

    const obligations = this.getObligations().filter((o) => o.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, obligations);

    const employees = this.getEmployees().filter((emp) => emp.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.EMPLOYEES, employees);

    const payrolls = this.getPayrollPeriods().filter((p) => p.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.PAYROLL_PERIODS, payrolls);

    const advances = this.getBenefitAdvances().filter((a) => a.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, advances);

    const settlements = this.getSettlements().filter((s) => s.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.SETTLEMENTS, settlements);

    const islr = this.getIslrRetentions().filter((r) => r.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, islr);

    const cashBoxes = this.getCashBoxes().filter((cb) => cb.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.CASH_BOXES, cashBoxes);

    const cashMovements = this.getCashMovements().filter((cm) => cm.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, cashMovements);

    const cashCounts = this.getCashCounts().filter((cc) => cc.companyId !== companyId);
    saveToStorage(STORAGE_KEYS.CASH_COUNTS, cashCounts);

    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );
    if (allCharts[companyId]) {
      delete allCharts[companyId];
      saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
    }
  },

  // Invoices (Libro de Compras / Ventas)
  getInvoices(companyId?: string): FiscalInvoice[] {
    const list = loadFromStorage<FiscalInvoice[]>(STORAGE_KEYS.FISCAL_INVOICES, SEED_INVOICES);
    if (!companyId) return list;
    return list.filter((i) => i.companyId === companyId);
  },
  saveInvoice(invoice: FiscalInvoice): void {
    const list = this.getInvoices();
    const idx = list.findIndex((i) => i.id === invoice.id);
    if (idx >= 0) {
      list[idx] = invoice;
    } else {
      list.push(invoice);
    }
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, list);

    // Sync to linked journal entry if exists
    if (invoice.journalEntryId) {
      const entries = this.getJournalEntries();
      const entryIdx = entries.findIndex((e) => e.id === invoice.journalEntryId);
      if (entryIdx >= 0) {
        entries[entryIdx].date = invoice.operationDate;
        entries[entryIdx].amountVES = invoice.totalWithVat;
        entries[entryIdx].referenceDoc = `Factura ${invoice.invoiceNumber}`;
        saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, entries);
      }
    }
  },
  deleteInvoice(invoiceId: string): void {
    const list = this.getInvoices();
    const targetInvoice = list.find((i) => i.id === invoiceId);
    const filtered = list.filter((i) => i.id !== invoiceId);
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, filtered);

    // CASCADE DELETE TO JOURNAL: if linked to a journal entry, remove it so books remain 100% reconciled
    if (targetInvoice) {
      const entries = this.getJournalEntries();
      const filteredEntries = entries.filter((e) => {
        if (targetInvoice.journalEntryId && e.id === targetInvoice.journalEntryId) return false;
        if (e.linkedInvoiceId === invoiceId) return false;
        return true;
      });
      if (filteredEntries.length !== entries.length) {
        saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, filteredEntries);
      }
    }
  },

  // Journal Entries (Libro Diario)
  getJournalEntries(companyId?: string): JournalEntry[] {
    const list = loadFromStorage<JournalEntry[]>(STORAGE_KEYS.JOURNAL_ENTRIES, SEED_JOURNAL_ENTRIES);
    if (!companyId) return list;
    return list.filter((e) => e.companyId === companyId);
  },
  saveJournalEntry(entry: JournalEntry): void {
    const list = this.getJournalEntries();
    const idx = list.findIndex((e) => e.id === entry.id);
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.push(entry);
    }
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, list);

    // Sync to linked fiscal invoice ONLY for the main accrual entry (never overwrite invoice totals on cobro/pago entries)
    if (!entry.paymentType) {
      const invoices = this.getInvoices();
      const invIdx = invoices.findIndex(
        (inv) =>
          inv.journalEntryId === entry.id ||
          (entry.linkedInvoiceId && inv.id === entry.linkedInvoiceId && (!inv.journalEntryId || inv.journalEntryId === entry.id))
      );
      if (invIdx >= 0) {
        invoices[invIdx].operationDate = entry.date;
        invoices[invIdx].totalWithVat = entry.amountVES;
        if (entry.bcvRate > 0) {
          invoices[invIdx].bcvRate = entry.bcvRate;
        }
        saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, invoices);
      }
    }
  },
  deleteJournalEntry(entryId: string): void {
    const list = this.getJournalEntries();
    const targetEntry = list.find((e) => e.id === entryId);
    const filtered = list.filter((e) => e.id !== entryId);
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, filtered);

    // CASCADE DELETE TO FISCAL BOOKS ONLY IF MAIN ACCRUAL ENTRY (never delete invoice if deleting a cobro/pago entry):
    if (targetEntry && !targetEntry.paymentType) {
      const invoices = this.getInvoices();
      const filteredInvoices = invoices.filter((inv) => {
        if (targetEntry.linkedInvoiceId && inv.id === targetEntry.linkedInvoiceId) return false;
        if (inv.journalEntryId === entryId) return false;
        // Secondary safety match by invoice number and company
        const invNumMatch = targetEntry.referenceDoc.match(/\b(?:facturas?|fac\.?)\s*([A-Za-z0-9-]+)/i);
        if (
          invNumMatch &&
          inv.companyId === targetEntry.companyId &&
          inv.invoiceNumber.toLowerCase() === invNumMatch[1].toLowerCase()
        ) {
          return false;
        }
        return true;
      });
      if (filteredInvoices.length !== invoices.length) {
        saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, filteredInvoices);
      }
    }
  },

  // Inventory Items & Movements
  getInventoryItems(companyId?: string): InventoryItem[] {
    const list = loadFromStorage<InventoryItem[]>(STORAGE_KEYS.INVENTORY_ITEMS, SEED_INVENTORY);
    if (!companyId) return list;
    return list.filter((i) => i.companyId === companyId);
  },
  saveInventoryItem(item: InventoryItem): void {
    const list = this.getInventoryItems();
    const idx = list.findIndex((i) => i.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.push(item);
    }
    saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, list);
  },
  deleteInventoryItem(itemId: string): void {
    const list = this.getInventoryItems();
    const filtered = list.filter((i) => i.id !== itemId);
    saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, filtered);
  },

  // Bank Statements
  getBankStatements(companyId?: string): BankStatementItem[] {
    const list = loadFromStorage<BankStatementItem[]>(STORAGE_KEYS.BANK_STATEMENTS, SEED_BANK_STATEMENTS);
    if (!companyId) return list;
    return list.filter((b) => b.companyId === companyId);
  },
  saveBankStatement(item: BankStatementItem): void {
    const list = this.getBankStatements();
    const idx = list.findIndex((b) => b.id === item.id);
    if (idx >= 0) {
      list[idx] = item;
    } else {
      list.push(item);
    }
    saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, list);
  },
  deleteBankStatement(id: string): void {
    const list = this.getBankStatements();
    const filtered = list.filter((b) => b.id !== id);
    saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, filtered);
  },

  // Obligations (Laborales, Parafiscales, Municipales y SENIAT)
  getObligations(companyId?: string): ObligationItem[] {
    const list = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const todayStr = new Date().toISOString().split('T')[0];

    // Automatically evaluate status based on current date
    const evaluated = list.map((item) => {
      if (item.paidDate || item.status === 'pagada') {
        return { ...item, status: 'pagada' as const };
      }
      if (item.dueDate < todayStr) {
        return { ...item, status: 'vencida' as const };
      }
      return { ...item, status: 'pendiente' as const };
    });

    if (!companyId) return evaluated;
    return evaluated.filter((o) => o.companyId === companyId);
  },
  saveObligation(item: ObligationItem): void {
    const list = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const idx = list.findIndex((o) => o.id === item.id);
    const updated: ObligationItem = {
      ...item,
      updatedAt: new Date().toISOString(),
    };
    if (idx >= 0) {
      list[idx] = updated;
    } else {
      list.push(updated);
    }
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, list);
  },
  deleteObligation(id: string): void {
    const list = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const filtered = list.filter((o) => o.id !== id);
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, filtered);
  },
  markObligationPaid(
    id: string,
    paymentData: {
      paidDate: string;
      paymentReference: string;
      paymentAmountVES: number;
      bankUsed?: string;
      receipt?: ObligationPaymentReceipt;
      notes?: string;
    }
  ): void {
    const list = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const idx = list.findIndex((o) => o.id === id);
    if (idx >= 0) {
      list[idx] = {
        ...list[idx],
        status: 'pagada',
        paidDate: paymentData.paidDate,
        paymentReference: paymentData.paymentReference,
        paymentAmountVES: paymentData.paymentAmountVES,
        bankUsed: paymentData.bankUsed,
        receipt: paymentData.receipt || list[idx].receipt,
        notes: paymentData.notes
          ? `${list[idx].notes || ''}\n${paymentData.notes}`.trim()
          : list[idx].notes,
        updatedAt: new Date().toISOString(),
      };
      saveToStorage(STORAGE_KEYS.OBLIGATIONS, list);
    }
  },
  generateDefaultObligationsForCompany(company: Company): ObligationItem[] {
    const seedMatches = SEED_OBLIGATIONS.filter((o) => o.companyId === company.id);
    if (seedMatches.length > 0) return seedMatches;

    const nowIso = new Date().toISOString();
    const list: ObligationItem[] = [
      {
        id: `ob-${company.id}-iva`,
        companyId: company.id,
        entity: 'SENIAT',
        name: company.isSpecialTaxpayer
          ? 'SENIAT - IVA Declaración Quincenal Forma 30'
          : 'SENIAT - IVA Forma 30 Mensual (Contribuyente Ordinario)',
        description: company.isSpecialTaxpayer
          ? 'Declaración quincenal de IVA Forma 30 para Sujetos Pasivos Especiales'
          : 'Declaración mensual de IVA Forma 30 según calendario de RIF',
        frequency: company.isSpecialTaxpayer ? 'quincenal' : 'mensual',
        dueDate: getUpcomingSeedDueDate(company.isSpecialTaxpayer ? 5 : 18),
        estimatedAmountVES: 0,
        status: 'pendiente',
        officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
        isLaborObligation: false,
        isSampleData: false,
        notes: 'Obligación generada automáticamente según el perfil fiscal de la empresa.',
        createdAt: nowIso,
      },
      {
        id: `ob-${company.id}-islr`,
        companyId: company.id,
        entity: 'SENIAT',
        name: 'SENIAT - Enteramiento de Retenciones de ISLR',
        description: 'Enteramiento mensual de retenciones de ISLR efectuadas a proveedores y personal',
        frequency: 'mensual',
        dueDate: getUpcomingSeedDueDate(10),
        estimatedAmountVES: 0,
        status: 'pendiente',
        officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
        isLaborObligation: false,
        isSampleData: false,
        createdAt: nowIso,
      },
      {
        id: `ob-${company.id}-alc`,
        companyId: company.id,
        entity: 'ALCALDIA',
        name: `${company.laborMunicipalParams?.municipalityName || 'Alcaldía Municipal'} - Actividades Económicas`,
        description: 'Declaración y pago mensual de patente de industria y comercio',
        frequency: 'mensual',
        dueDate: getUpcomingSeedDueDate(company.laborMunicipalParams?.municipalityDueDay || 15),
        estimatedAmountVES: 0,
        status: 'pendiente',
        officialPortalUrl: company.laborMunicipalParams?.municipalityPortalUrl || '',
        isLaborObligation: false,
        isSampleData: false,
        createdAt: nowIso,
      },
    ];

    if (company.isSpecialTaxpayer) {
      list.push({
        id: `ob-${company.id}-retiva`,
        companyId: company.id,
        entity: 'SENIAT',
        name: 'SENIAT - Enteramiento de Retenciones de IVA (Quincenal)',
        description: 'Enterar ante el portal SENIAT las retenciones de IVA practicadas a proveedores',
        frequency: 'quincenal',
        dueDate: getUpcomingSeedDueDate(3),
        estimatedAmountVES: 0,
        status: 'pendiente',
        officialPortalUrl: 'http://declaraciones.seniat.gob.ve/',
        isLaborObligation: false,
        isSampleData: false,
        createdAt: nowIso,
      });
    }

    return list;
  },
  resetCompanyObligationsToDefaults(company: Company): void {
    const all = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const others = all.filter((o) => o.companyId !== company.id);
    const defaults = this.generateDefaultObligationsForCompany(company);
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, [...others, ...defaults]);
  },

  // Chart of Accounts (Plan de Cuentas por Empresa)
  getChartOfAccounts(companyId: string, businessType?: string): AccountCatalogItem[] {
    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );

    if (allCharts[companyId] && Array.isArray(allCharts[companyId]) && allCharts[companyId].length > 0) {
      // Softly ensure newly added standard accounts (e.g., 1.1.01.07 Caja en Divisas, 4.2.01.02, 6.1.01.22) exist
      const existingList = allCharts[companyId];
      const existingCodes = new Set(existingList.map((a) => a.code));
      const newStandardCodes = standardChartOfAccounts.filter((sa) => !existingCodes.has(sa.code));
      if (newStandardCodes.length > 0) {
        const merged = [
          ...existingList,
          ...newStandardCodes.map((sa) => ({ ...sa, isActive: sa.isActive ?? true, companyId })),
        ].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
        allCharts[companyId] = merged;
        saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
        return merged;
      }
      return existingList;
    }

    // If not yet generated, build initial tailored chart based on company's business type
    const companies = this.getCompanies();
    const comp = companies.find((c) => c.id === companyId) || companies[0];
    const initialChart = generateInitialChartOfAccounts((businessType as any) || comp?.businessType || 'Comercial', companyId);

    allCharts[companyId] = initialChart;
    saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
    return initialChart;
  },

  saveAccount(companyId: string, account: AccountCatalogItem): { success: boolean; message: string } {
    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );
    const accounts = [...this.getChartOfAccounts(companyId)];

    const existingIdx = accounts.findIndex((a) => a.code === account.code);
    if (existingIdx >= 0) {
      accounts[existingIdx] = {
        ...accounts[existingIdx],
        ...account,
        companyId,
      };
    } else {
      accounts.push({
        ...account,
        companyId,
        isActive: account.isActive ?? true,
        isCustom: true,
      });
      accounts.sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    }

    allCharts[companyId] = accounts;
    saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
    return { success: true, message: `Cuenta ${account.code} - ${account.name} guardada exitosamente.` };
  },

  toggleAccountActive(companyId: string, code: string): boolean {
    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );
    const accounts = [...this.getChartOfAccounts(companyId)];
    const target = accounts.find((a) => a.code === code);
    if (!target) return false;

    target.isActive = target.isActive === false ? true : false;
    allCharts[companyId] = accounts;
    saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
    return target.isActive;
  },

  checkAccountHasMovements(companyId: string, code: string): { hasMovements: boolean; count: number; reason?: string } {
    const entries = this.getJournalEntries(companyId);
    let count = 0;
    entries.forEach((e) => {
      e.lines.forEach((l) => {
        if (l.accountCode === code || l.accountCode.startsWith(code + '.')) {
          count++;
        }
      });
    });
    return {
      hasMovements: count > 0,
      count,
      reason: count > 0 ? `La cuenta registra ${count} movimiento(s) en el Libro Diario.` : undefined,
    };
  },

  deleteAccount(companyId: string, code: string): { success: boolean; message: string; hasMovements?: boolean } {
    const { hasMovements, count } = this.checkAccountHasMovements(companyId, code);
    const accounts = this.getChartOfAccounts(companyId);
    const target = accounts.find((a) => a.code === code);

    if (hasMovements) {
      return {
        success: false,
        hasMovements: true,
        message: `La cuenta "${target?.name || code}" posee ${count} movimiento(s) contable(s) registrado(s). Por integridad contable y normativa fiscal no puede eliminarse. Puede desactivarla para que no aparezca en nuevos registros conservando su historial.`,
      };
    }

    // Check if it has active subaccounts
    const hasSubaccounts = accounts.some((a) => a.parentCode === code && a.code !== code);
    if (hasSubaccounts) {
      return {
        success: false,
        hasMovements: false,
        message: `La cuenta "${target?.name || code}" tiene subcuentas asociadas. Debe reasignar o eliminar primero las subcuentas hijas.`,
      };
    }

    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );
    const filtered = accounts.filter((a) => a.code !== code);
    allCharts[companyId] = filtered;
    saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);

    return {
      success: true,
      hasMovements: false,
      message: `Cuenta "${target?.name || code}" eliminada exitosamente del plan de cuentas.`,
    };
  },

  resetChartOfAccounts(companyId: string, businessType?: string): AccountCatalogItem[] {
    const companies = this.getCompanies();
    const comp = companies.find((c) => c.id === companyId) || companies[0];
    const initialChart = generateInitialChartOfAccounts((businessType as any) || comp?.businessType || 'Comercial', companyId);

    const allCharts = loadFromStorage<Record<string, AccountCatalogItem[]>>(
      STORAGE_KEYS.CHART_OF_ACCOUNTS,
      {}
    );
    allCharts[companyId] = initialChart;
    saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, allCharts);
    return initialChart;
  },

  // -------------------------------------------------------------
  // BLOQUE 2: NÓMINA, TRABAJADORES, PRESTACIONES Y LIQUIDACIONES
  // -------------------------------------------------------------

  getEmployees(companyId?: string): Employee[] {
    const list = loadFromStorage<Employee[]>(STORAGE_KEYS.EMPLOYEES, DEFAULT_EMPLOYEES);
    if (!companyId) return list;
    return list.filter((e) => e.companyId === companyId);
  },

  saveEmployee(employee: Employee): Employee {
    const list = this.getEmployees();
    const idx = list.findIndex((e) => e.id === employee.id);
    let updated: Employee[];
    const now = new Date().toISOString();
    const cleanEmp: Employee = {
      ...employee,
      updatedAt: now,
      createdAt: employee.createdAt || now,
    };
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = cleanEmp;
    } else {
      updated = [cleanEmp, ...list];
    }
    saveToStorage(STORAGE_KEYS.EMPLOYEES, updated);
    return cleanEmp;
  },

  deleteEmployee(id: string): void {
    const list = this.getEmployees();
    const filtered = list.filter((e) => e.id !== id);
    saveToStorage(STORAGE_KEYS.EMPLOYEES, filtered);
  },

  getPayrollPeriods(companyId?: string): PayrollPeriod[] {
    const list = loadFromStorage<PayrollPeriod[]>(STORAGE_KEYS.PAYROLL_PERIODS, []);
    if (!companyId) return list;
    return list.filter((p) => p.companyId === companyId);
  },

  savePayrollPeriod(period: PayrollPeriod): PayrollPeriod {
    const list = this.getPayrollPeriods();
    const idx = list.findIndex((p) => p.id === period.id);
    let updated: PayrollPeriod[];
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = period;
    } else {
      updated = [period, ...list];
    }
    saveToStorage(STORAGE_KEYS.PAYROLL_PERIODS, updated);
    return period;
  },

  getBenefitAdvances(companyId?: string): BenefitAdvance[] {
    const list = loadFromStorage<BenefitAdvance[]>(
      STORAGE_KEYS.BENEFIT_ADVANCES,
      DEFAULT_BENEFIT_ADVANCES
    );
    if (!companyId) return list;
    return list.filter((a) => a.companyId === companyId);
  },

  saveBenefitAdvance(adv: BenefitAdvance): BenefitAdvance {
    const list = this.getBenefitAdvances();
    const idx = list.findIndex((a) => a.id === adv.id);
    let updated: BenefitAdvance[];
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = adv;
    } else {
      updated = [adv, ...list];
    }
    saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, updated);
    return adv;
  },

  deleteBenefitAdvance(id: string): void {
    const list = this.getBenefitAdvances();
    const filtered = list.filter((a) => a.id !== id);
    saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, filtered);
  },

  getSettlements(companyId?: string): SettlementRecord[] {
    const list = loadFromStorage<SettlementRecord[]>(STORAGE_KEYS.SETTLEMENTS, []);
    if (!companyId) return list;
    return list.filter((s) => s.companyId === companyId);
  },

  saveSettlement(settlement: SettlementRecord): SettlementRecord {
    const list = this.getSettlements();
    const idx = list.findIndex((s) => s.id === settlement.id);
    let updated: SettlementRecord[];
    if (idx >= 0) {
      updated = [...list];
      updated[idx] = settlement;
    } else {
      updated = [settlement, ...list];
    }
    saveToStorage(STORAGE_KEYS.SETTLEMENTS, updated);
    return settlement;
  },

  // Genera el asiento contable de Nómina automáticamente
  createPayrollJournalEntry(company: Company, period: PayrollPeriod, bcvRate: number): JournalEntry {
    const totalSueldos = period.totalGrossSalaryVES;
    const totalCestaticket = period.totalFoodAllowanceVES;
    const totalAportesPatronales = period.totalEmployerCostVES;
    const totalRetencionesTrabajador = period.totalWorkerDeductionsVES;
    const totalNetoPagar = period.totalNetPayVES;

    const existingEntries = this.getJournalEntries(company.id);
    const entryNumber = existingEntries.length > 0 ? Math.max(...existingEntries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const dateStr = period.paymentDate || new Date().toISOString().split('T')[0];

    const lines = [
      {
        id: `line-${Date.now()}-1`,
        accountCode: '6.1.01.01',
        accountName: 'Gastos de Personal (Sueldos y Salarios)',
        debit: Number(totalSueldos.toFixed(2)),
        credit: 0,
        memo: `Nómina ${period.frequency} N° ${period.periodNumber} (${period.slips.length} trabajadores)`,
      },
      {
        id: `line-${Date.now()}-2`,
        accountCode: '6.1.01.10',
        accountName: 'Beneficio de Alimentación (Cestaticket Socialista)',
        debit: Number(totalCestaticket.toFixed(2)),
        credit: 0,
        memo: 'Asignación Cestaticket de ley',
      },
      {
        id: `line-${Date.now()}-3`,
        accountCode: '6.1.01.11',
        accountName: 'Gastos de Aportes Patronales (IVSS, FAOV, INCES)',
        debit: Number(totalAportesPatronales.toFixed(2)),
        credit: 0,
        memo: 'Aportes parafiscales patronales causados',
      },
      {
        id: `line-${Date.now()}-4`,
        accountCode: '2.1.02.04',
        accountName: 'Retenciones Laborales por Enterar (IVSS, Paro Forzoso, FAOV)',
        debit: 0,
        credit: Number(totalRetencionesTrabajador.toFixed(2)),
        memo: 'Retenciones deducidas al personal en nómina',
      },
      {
        id: `line-${Date.now()}-5`,
        accountCode: '2.1.02.03',
        accountName: 'Aportes Patronales por Pagar (IVSS, FAOV, INCES)',
        debit: 0,
        credit: Number(totalAportesPatronales.toFixed(2)),
        memo: 'Pasivo parafiscal patronal por pagar',
      },
      {
        id: `line-${Date.now()}-6`,
        accountCode: '2.1.02.01',
        accountName: 'Sueldos y Salarios por Pagar',
        debit: 0,
        credit: Number(totalNetoPagar.toFixed(2)),
        memo: 'Neto a transferir a nómina bancaria de trabajadores',
      },
    ];

    const round2 = (v: number) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
    const totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const fixedCredits = round2(lines[3].credit + lines[4].credit);
    const balancedNetPay = round2(totalDebit - fixedCredits);
    if (balancedNetPay >= 0 && Math.abs(balancedNetPay - lines[5].credit) <= 0.05) {
      lines[5].credit = balancedNetPay;
    }

    const newEntry: JournalEntry = {
      id: `je-nom-${Date.now()}`,
      companyId: company.id,
      entryNumber,
      date: dateStr,
      description: `Registro contable de Nómina ${period.frequency === 'quincenal' ? 'Quincenal' : 'Mensual'} Período ${period.periodStartDate} al ${period.periodEndDate}`,
      referenceDoc: `NOM-${period.year}-${String(period.periodNumber).padStart(2, '0')}`,
      lines,
      currencyOrigin: 'VES',
      amountVES: totalDebit,
      amountUSD: bcvRate > 0 ? round2(totalDebit / bcvRate) : 0,
      bcvRate: bcvRate || 1,
      createdAt: new Date().toISOString(),
    };

    this.saveJournalEntry(newEntry);
    return newEntry;
  },

  // Genera el asiento contable de Finiquito / Liquidación
  createSettlementJournalEntry(company: Company, settlement: SettlementRecord, bcvRate: number): JournalEntry {
    const existingEntries = this.getJournalEntries(company.id);
    const entryNumber = existingEntries.length > 0 ? Math.max(...existingEntries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const dateStr = settlement.terminationDate || new Date().toISOString().split('T')[0];

    const lines = [
      {
        id: `line-${Date.now()}-1`,
        accountCode: '2.1.02.02',
        accountName: 'Prestaciones Sociales Acumuladas (Garantía / Pasivo)',
        debit: Number(settlement.severancePayableGrossVES.toFixed(2)),
        credit: 0,
        memo: `Liquidación prestaciones Art. 142 LOTTT (${settlement.employeeName})`,
      },
      {
        id: `line-${Date.now()}-2`,
        accountCode: '6.1.01.01',
        accountName: 'Gastos de Personal (Vacaciones y Bono Vacacional)',
        debit: Number((settlement.vacationPendingAmountVES + settlement.vacationBonusAmountVES).toFixed(2)),
        credit: 0,
        memo: 'Vacaciones y bono vacacional fraccionados',
      },
      {
        id: `line-${Date.now()}-3`,
        accountCode: '6.1.01.14',
        accountName: 'Gastos de Utilidades al Personal',
        debit: Number(settlement.profitSharingAmountVES.toFixed(2)),
        credit: 0,
        memo: `Utilidades fraccionadas (${settlement.profitSharingMonths} meses)`,
      },
    ];

    if (settlement.advancesSeveranceDeductedVES > 0) {
      lines.push({
        id: `line-${Date.now()}-4`,
        accountCode: '1.1.02.04',
        accountName: 'Anticipos de Prestaciones Sociales a Trabajadores',
        debit: 0,
        credit: Number(settlement.advancesSeveranceDeductedVES.toFixed(2)),
        memo: 'Descuento de anticipos de prestaciones recibidos',
      });
    }

    if (settlement.advancesProfitSharingDeductedVES > 0) {
      lines.push({
        id: `line-${Date.now()}-5`,
        accountCode: '1.1.02.05',
        accountName: 'Anticipos de Utilidades a Trabajadores',
        debit: 0,
        credit: Number(settlement.advancesProfitSharingDeductedVES.toFixed(2)),
        memo: 'Descuento de anticipos de utilidades recibidos',
      });
    }

    if (settlement.incesWorkerDeductionUtilidadesVES > 0) {
      lines.push({
        id: `line-${Date.now()}-6`,
        accountCode: '2.1.02.04',
        accountName: 'Retenciones Laborales por Enterar (INCES 0,5% Utilidades)',
        debit: 0,
        credit: Number(settlement.incesWorkerDeductionUtilidadesVES.toFixed(2)),
        memo: 'Aporte trabajador INCES sobre utilidades fraccionadas',
      });
    }

    if ((settlement.otherDeductionsVES || 0) > 0) {
      lines.push({
        id: `line-${Date.now()}-6b`,
        accountCode: '1.1.02.04',
        accountName: 'Otras Deducciones / Préstamos al Personal',
        debit: 0,
        credit: Number((settlement.otherDeductionsVES || 0).toFixed(2)),
        memo: 'Otras deducciones aplicadas en liquidación',
      });
    }

    const round2 = (v: number) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
    const totalDebit = round2(lines.reduce((s, l) => s + l.debit, 0));
    const creditsBeforeNet = round2(lines.reduce((s, l) => s + l.credit, 0));
    const netSettlementCredit = round2(Math.max(0, totalDebit - creditsBeforeNet));

    lines.push({
      id: `line-${Date.now()}-7`,
      accountCode: '2.1.02.01',
      accountName: 'Liquidaciones y Finiquitos por Pagar',
      debit: 0,
      credit: netSettlementCredit,
      memo: `Neto a pagar finiquito de ${settlement.employeeName}`,
    });

    const newEntry: JournalEntry = {
      id: `je-settle-${Date.now()}`,
      companyId: company.id,
      entryNumber,
      date: dateStr,
      description: `Finiquito de liquidación laboral por ${settlement.terminationReason} de ${settlement.employeeName} (${settlement.employeeIdNumber})`,
      referenceDoc: `FINIQ-${settlement.employeeId.slice(-6).toUpperCase()}`,
      lines,
      currencyOrigin: 'VES',
      amountVES: totalDebit,
      amountUSD: bcvRate > 0 ? round2(totalDebit / bcvRate) : 0,
      bcvRate: bcvRate || 1,
      createdAt: new Date().toISOString(),
    };

    this.saveJournalEntry(newEntry);
    return newEntry;
  },

  // Alimenta el calendario de obligaciones con los montos de la nómina
  feedPayrollToObligations(company: Company, period: PayrollPeriod): void {
    const obligations = this.getObligations();
    let updated = false;

    const totalIvss = period.slips.reduce((s, sl) => s + sl.ivssWorkerVES + sl.ivssEmployerVES, 0);
    const totalFaov = period.slips.reduce((s, sl) => s + sl.faovWorkerVES + sl.faovEmployerVES, 0);
    const totalInces = period.slips.reduce((s, sl) => s + sl.incesEmployerVES, 0);

    const newObligations = obligations.map((ob) => {
      if (ob.companyId !== company.id || ob.status === 'pagada') return ob;

      if (ob.entity === 'IVSS' && totalIvss > 0) {
        updated = true;
        return {
          ...ob,
          estimatedAmountVES: Number(totalIvss.toFixed(2)),
          notes: `Actualizado automáticamente desde Nómina N° ${period.periodNumber}. Valor de referencia: confirmar con el organismo.`,
        };
      }
      if (ob.entity === 'BANAVIH' && totalFaov > 0) {
        updated = true;
        return {
          ...ob,
          estimatedAmountVES: Number(totalFaov.toFixed(2)),
          notes: `Actualizado automáticamente desde Nómina N° ${period.periodNumber}. Valor de referencia: confirmar con el organismo.`,
        };
      }
      if (ob.entity === 'INCES' && totalInces > 0) {
        updated = true;
        return {
          ...ob,
          estimatedAmountVES: Number((totalInces * 3).toFixed(2)),
          notes: `Estimación trimestral calculada desde Nómina N° ${period.periodNumber}.`,
        };
      }
      return ob;
    });

    if (updated) {
      saveToStorage(STORAGE_KEYS.OBLIGATIONS, newObligations);
    }
  },

  // Export / Import Backup
  exportAllDataJson(): string {
    const data = {
      version: '1.0',
      timestamp: new Date().toISOString(),
      companies: this.getCompanies(),
      invoices: this.getInvoices(),
      journalEntries: this.getJournalEntries(),
      inventory: this.getInventoryItems(),
      bankStatements: this.getBankStatements(),
      obligations: this.getObligations(),
      chartOfAccounts: loadFromStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, {}),
      employees: this.getEmployees(),
      payrollPeriods: this.getPayrollPeriods(),
      benefitAdvances: this.getBenefitAdvances(),
      settlements: this.getSettlements(),
      islrRetentions: this.getIslrRetentions(),
      cashBoxes: this.getCashBoxes(),
      cashMovements: this.getCashMovements(),
      cashCounts: this.getCashCounts(),
      productionOrders: this.getProductionOrders(),
      bcvRate: this.getBcvRate(),
      bcvRatesHistory: loadFromStorage(STORAGE_KEYS.BCV_RATES_HISTORY, null),
    };
    return JSON.stringify(data, null, 2);
  },
  importAllDataJson(jsonStr: string): boolean {
    try {
      const data = JSON.parse(jsonStr);
      if (data.companies) saveToStorage(STORAGE_KEYS.COMPANIES, data.companies);
      if (data.invoices) saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, data.invoices);
      if (data.journalEntries) saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, data.journalEntries);
      if (data.inventory) saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, data.inventory);
      if (data.bankStatements) saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, data.bankStatements);
      if (data.obligations) saveToStorage(STORAGE_KEYS.OBLIGATIONS, data.obligations);
      if (data.chartOfAccounts) saveToStorage(STORAGE_KEYS.CHART_OF_ACCOUNTS, data.chartOfAccounts);
      if (data.employees) saveToStorage(STORAGE_KEYS.EMPLOYEES, data.employees);
      if (data.payrollPeriods) saveToStorage(STORAGE_KEYS.PAYROLL_PERIODS, data.payrollPeriods);
      if (data.benefitAdvances) saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, data.benefitAdvances);
      if (data.settlements) saveToStorage(STORAGE_KEYS.SETTLEMENTS, data.settlements);
      if (data.islrRetentions) saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, data.islrRetentions);
      if (data.cashBoxes) saveToStorage(STORAGE_KEYS.CASH_BOXES, data.cashBoxes);
      if (data.cashMovements) saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, data.cashMovements);
      if (data.cashCounts) saveToStorage(STORAGE_KEYS.CASH_COUNTS, data.cashCounts);
      if (data.productionOrders) saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, data.productionOrders);
      if (data.bcvRate) saveToStorage(STORAGE_KEYS.BCV_RATE, data.bcvRate);
      if (data.bcvRatesHistory) saveToStorage(STORAGE_KEYS.BCV_RATES_HISTORY, data.bcvRatesHistory);
      return true;
    } catch (err) {
      console.error('Import error:', err);
      return false;
    }
  },

  // Delete ONLY sample data using exact seed IDs + explicit isSampleData flags (preserves 100% of user records)
  deleteSampleData(): { success: boolean; deletedCount: number; message: string } {
    localStorage.setItem(STORAGE_KEYS.SAMPLE_DATA_DELETED, 'true');
    const SAMPLE_COMPANY_IDS = new Set(['comp-1', 'comp-2', 'comp-3']);
    const SAMPLE_INVOICE_IDS = new Set([
      'inv-v-1', 'inv-v-2', 'inv-v-3', 'inv-c-1', 'inv-c-2',
      'inv-v-201', 'inv-c-201', 'inv-v-301', 'inv-c-301',
    ]);
    const SAMPLE_ENTRY_IDS = new Set([
      'je-0', 'je-1', 'je-2', 'je-3', 'je-4', 'je-5', 'je-6', 'je-7', 'je-8', 'je-9', 'je-10', 'je-11',
      'je-201', 'je-202', 'je-301', 'je-302',
    ]);
    const SAMPLE_EMPLOYEE_IDS = new Set([
      'emp-101', 'emp-102', 'emp-103',
      'emp-201', 'emp-202', 'emp-301', 'emp-302',
    ]);
    const SAMPLE_ADVANCE_IDS = new Set(['adv-101', 'adv-102']);
    const SAMPLE_INVENTORY_IDS = new Set([
      'inv-item-1', 'inv-item-2', 'inv-item-3', 'inv-item-4', 'inv-item-5',
      'inv-item-201', 'inv-item-202',
    ]);
    const SAMPLE_BANK_IDS = new Set([
      'bs-0', 'bs-1', 'bs-2', 'bs-3', 'bs-4', 'bs-5', 'bs-6',
      'bs-201', 'bs-202', 'bs-301', 'bs-302',
    ]);
    const SAMPLE_OBLIGATION_IDS = new Set([
      'ob-1', 'ob-2', 'ob-3', 'ob-4', 'ob-5', 'ob-6', 'ob-7', 'ob-8', 'ob-9', 'ob-10',
      'ob-201', 'ob-202', 'ob-203', 'ob-204', 'ob-205', 'ob-206', 'ob-207', 'ob-208',
      'ob-301', 'ob-302', 'ob-303', 'ob-304',
    ]);

    let deletedCount = 0;

    // Companies first so we know which sample company IDs exist
    const companies = this.getCompanies();
    const isSampleCompany = (cId: string) => {
      const comp = companies.find((c) => c.id === cId);
      return Boolean(comp?.isSampleData) || SAMPLE_COMPANY_IDS.has(cId);
    };

    // Invoices
    const invoices = this.getInvoices();
    const remainingInvoices = invoices.filter(
      (inv) => !inv.isSampleData && !SAMPLE_INVOICE_IDS.has(inv.id) && !isSampleCompany(inv.companyId)
    );
    deletedCount += invoices.length - remainingInvoices.length;
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, remainingInvoices);

    // Journal Entries
    const entries = this.getJournalEntries();
    const remainingEntries = entries.filter(
      (e) => !e.isSampleData && !SAMPLE_ENTRY_IDS.has(e.id) && !isSampleCompany(e.companyId)
    );
    deletedCount += entries.length - remainingEntries.length;
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, remainingEntries);

    // Employees
    const employees = this.getEmployees();
    const remainingEmployees = employees.filter(
      (emp) => !emp.isSampleData && !SAMPLE_EMPLOYEE_IDS.has(emp.id) && !isSampleCompany(emp.companyId)
    );
    deletedCount += employees.length - remainingEmployees.length;
    saveToStorage(STORAGE_KEYS.EMPLOYEES, remainingEmployees);

    // Advances
    const advances = this.getBenefitAdvances();
    const remainingAdvances = advances.filter(
      (adv) => !adv.isSampleData && !SAMPLE_ADVANCE_IDS.has(adv.id) && !isSampleCompany(adv.companyId)
    );
    deletedCount += advances.length - remainingAdvances.length;
    saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, remainingAdvances);

    // Inventory
    const inventory = this.getInventoryItems();
    const remainingInventory = inventory.filter(
      (item) => !item.isSampleData && !SAMPLE_INVENTORY_IDS.has(item.id) && !isSampleCompany(item.companyId)
    );
    deletedCount += inventory.length - remainingInventory.length;
    saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, remainingInventory);

    // Bank statements
    const bank = this.getBankStatements();
    const remainingBank = bank.filter(
      (b) => !b.isSampleData && !SAMPLE_BANK_IDS.has(b.id) && !isSampleCompany(b.companyId)
    );
    deletedCount += bank.length - remainingBank.length;
    saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, remainingBank);

    // Obligations
    const obligations = this.getObligations();
    const remainingObligations = obligations.filter(
      (o) => !o.isSampleData && !SAMPLE_OBLIGATION_IDS.has(o.id) && !isSampleCompany(o.companyId)
    );
    deletedCount += obligations.length - remainingObligations.length;
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, remainingObligations);

    // Payrolls & Settlements belonging to sample companies
    const payrolls = this.getPayrollPeriods();
    const remainingPayrolls = payrolls.filter((p) => !isSampleCompany(p.companyId));
    deletedCount += payrolls.length - remainingPayrolls.length;
    saveToStorage(STORAGE_KEYS.PAYROLL_PERIODS, remainingPayrolls);

    const settlements = this.getSettlements();
    const remainingSettlements = settlements.filter((s) => !isSampleCompany(s.companyId));
    deletedCount += settlements.length - remainingSettlements.length;
    saveToStorage(STORAGE_KEYS.SETTLEMENTS, remainingSettlements);

    const islrRetentions = this.getIslrRetentions();
    const SAMPLE_ISLR_IDS = new Set(['islr-sample-1', 'islr-sample-2']);
    const remainingIslr = islrRetentions.filter(
      (r) => !r.isSampleData && !SAMPLE_ISLR_IDS.has(r.id) && !isSampleCompany(r.companyId)
    );
    deletedCount += islrRetentions.length - remainingIslr.length;
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, remainingIslr);

    const cashBoxes = this.getCashBoxes();
    const SAMPLE_CASH_BOX_IDS = new Set(['cb-1', 'cb-2', 'cb-3']);
    const remainingCashBoxes = cashBoxes.filter(
      (cb) => !cb.isSampleData && !SAMPLE_CASH_BOX_IDS.has(cb.id) && !isSampleCompany(cb.companyId)
    );
    deletedCount += cashBoxes.length - remainingCashBoxes.length;
    saveToStorage(STORAGE_KEYS.CASH_BOXES, remainingCashBoxes);

    const cashMovements = this.getCashMovements();
    const SAMPLE_CASH_MOVEMENT_IDS = new Set(['cm-1', 'cm-2-out', 'cm-2', 'cm-3', 'cm-4']);
    const remainingCashMovements = cashMovements.filter(
      (cm) => !cm.isSampleData && !SAMPLE_CASH_MOVEMENT_IDS.has(cm.id) && !isSampleCompany(cm.companyId)
    );
    deletedCount += cashMovements.length - remainingCashMovements.length;
    saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, remainingCashMovements);

    const cashCounts = this.getCashCounts();
    const SAMPLE_CASH_COUNT_IDS = new Set(['cc-1']);
    const remainingCashCounts = cashCounts.filter(
      (cc) => !cc.isSampleData && !SAMPLE_CASH_COUNT_IDS.has(cc.id) && !isSampleCompany(cc.companyId)
    );
    deletedCount += cashCounts.length - remainingCashCounts.length;
    saveToStorage(STORAGE_KEYS.CASH_COUNTS, remainingCashCounts);

    const productionOrders = this.getProductionOrders();
    const SAMPLE_PRODUCTION_IDS = new Set(['prod-sample-1', 'prod-sample-2']);
    const remainingProductionOrders = productionOrders.filter(
      (po) => !po.isSampleData && !SAMPLE_PRODUCTION_IDS.has(po.id) && !isSampleCompany(po.companyId)
    );
    deletedCount += productionOrders.length - remainingProductionOrders.length;
    saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, remainingProductionOrders);

    // Companies
    const userCompanies = companies.filter((c) => !c.isSampleData && !SAMPLE_COMPANY_IDS.has(c.id));
    if (userCompanies.length > 0) {
      deletedCount += companies.length - userCompanies.length;
      saveToStorage(STORAGE_KEYS.COMPANIES, userCompanies);
      this.setActiveCompany(userCompanies[0].id);
    } else {
      const freshCompany: Company = {
        id: 'comp-user-' + Date.now().toString(36),
        name: 'Mi Empresa, C.A.',
        rif: 'J-00000000-0',
        address: 'Dirección fiscal de la empresa',
        phone: '',
        email: '',
        businessType: 'Servicios',
        isSpecialTaxpayer: false,
        retentionRate: 0,
        isSampleData: false,
        defaultInvoicingMethod: 'portal_app_seniat',
        activeSeriesId: 'series-1',
        fiscalPeriod: new Date().toISOString().slice(0, 7),
        fiscalParams: {
          vatGeneral: 16,
          vatReduced: 8,
          vatAdditional: 31,
          igtfRate: 3,
          specialRetentionDefault: 0,
          allowManualOverrides: true,
          notes: 'Configuración fiscal estándar para Venezuela.',
        },
        series: [
          {
            id: 'series-1',
            name: 'Serie Principal',
            description: 'Facturación estándar principal',
            prefix: 'A-',
            nextInvoiceNumber: 1,
            nextControlNumber: 1,
            invoicingMethod: 'portal_app_seniat',
          },
        ],
        laborMunicipalParams: {
          ...DEFAULT_LABOR_MUNICIPAL_PARAMS,
          hasEmployees: false,
          employeesCount: 0,
          monthlyPayrollBaseVES: 0,
          quarterlyPayrollBaseVES: 0,
          municipalityGrossIncomeEstimateVES: 0,
        },
        createdAt: new Date().toISOString(),
      };
      deletedCount += companies.length;
      saveToStorage(STORAGE_KEYS.COMPANIES, [freshCompany]);
      this.setActiveCompany(freshCompany.id);
    }

    return {
      success: true,
      deletedCount,
      message: `Se eliminaron ${deletedCount} registros de ejemplo exitosamente. Tus registros propios se conservaron intactos.`,
    };
  },

  isSampleDataDeleted(): boolean {
    return localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
  },

  getSampleSeeds() {
    return {
      companies: DEFAULT_COMPANIES,
      invoices: SEED_INVOICES,
      journalEntries: SEED_JOURNAL_ENTRIES,
      inventory: SEED_INVENTORY,
      bankStatements: SEED_BANK_STATEMENTS,
      obligations: SEED_OBLIGATIONS,
      employees: DEFAULT_EMPLOYEES,
      benefitAdvances: DEFAULT_BENEFIT_ADVANCES,
      islrRetentions: SEED_ISLR_RETENTIONS,
      cashBoxes: SEED_CASH_BOXES,
      cashMovements: SEED_CASH_MOVEMENTS,
      cashCounts: SEED_CASH_COUNTS,
      productionOrders: SEED_PRODUCTION_ORDERS,
    };
  },

  // Restore ALL sample companies and sample data while strictly preserving user-created non-sample records
  restoreSampleData(): { success: boolean; restoredCount: number; message: string } {
    localStorage.removeItem(STORAGE_KEYS.SAMPLE_DATA_DELETED);
    const SAMPLE_COMPANY_IDS = new Set(['comp-1', 'comp-2', 'comp-3']);
    const SAMPLE_INVOICE_IDS = new Set([
      'inv-v-1', 'inv-v-2', 'inv-v-3', 'inv-c-1', 'inv-c-2',
      'inv-v-201', 'inv-c-201', 'inv-v-301', 'inv-c-301',
    ]);
    const SAMPLE_ENTRY_IDS = new Set([
      'je-0', 'je-1', 'je-2', 'je-3', 'je-4', 'je-5', 'je-6', 'je-7', 'je-8', 'je-9', 'je-10', 'je-11',
      'je-201', 'je-202', 'je-301', 'je-302',
    ]);
    const SAMPLE_EMPLOYEE_IDS = new Set([
      'emp-101', 'emp-102', 'emp-103',
      'emp-201', 'emp-202', 'emp-301', 'emp-302',
    ]);
    const SAMPLE_ADVANCE_IDS = new Set(['adv-101', 'adv-102']);
    const SAMPLE_INVENTORY_IDS = new Set([
      'inv-item-1', 'inv-item-2', 'inv-item-3', 'inv-item-4', 'inv-item-5',
      'inv-item-201', 'inv-item-202',
    ]);
    const SAMPLE_BANK_IDS = new Set([
      'bs-0', 'bs-1', 'bs-2', 'bs-3', 'bs-4', 'bs-5', 'bs-6',
      'bs-201', 'bs-202', 'bs-301', 'bs-302',
    ]);
    const SAMPLE_OBLIGATION_IDS = new Set([
      'ob-1', 'ob-2', 'ob-3', 'ob-4', 'ob-5', 'ob-6', 'ob-7', 'ob-8', 'ob-9', 'ob-10',
      'ob-201', 'ob-202', 'ob-203', 'ob-204', 'ob-205', 'ob-206', 'ob-207', 'ob-208',
      'ob-301', 'ob-302', 'ob-303', 'ob-304',
    ]);

    // Preserve only genuine user companies (ignore placeholder 'Mi Empresa, C.A.' if empty/untouched or keep real user companies)
    const userCompanies = this.getCompanies().filter(
      (c) => !c.isSampleData && !SAMPLE_COMPANY_IDS.has(c.id)
    );
    const mergedCompanies = [...DEFAULT_COMPANIES, ...userCompanies];
    saveToStorage(STORAGE_KEYS.COMPANIES, mergedCompanies);
    this.setActiveCompany(DEFAULT_COMPANIES[0].id);

    const userInvoices = this.getInvoices().filter(
      (i) => !i.isSampleData && !SAMPLE_INVOICE_IDS.has(i.id) && !SAMPLE_COMPANY_IDS.has(i.companyId)
    );
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, [...SEED_INVOICES, ...userInvoices]);

    const userEntries = this.getJournalEntries().filter(
      (e) => !e.isSampleData && !SAMPLE_ENTRY_IDS.has(e.id) && !SAMPLE_COMPANY_IDS.has(e.companyId)
    );
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, [...SEED_JOURNAL_ENTRIES, ...userEntries]);

    const userEmployees = this.getEmployees().filter(
      (emp) => !emp.isSampleData && !SAMPLE_EMPLOYEE_IDS.has(emp.id) && !SAMPLE_COMPANY_IDS.has(emp.companyId)
    );
    saveToStorage(STORAGE_KEYS.EMPLOYEES, [...DEFAULT_EMPLOYEES, ...userEmployees]);

    const userAdvances = this.getBenefitAdvances().filter(
      (adv) => !adv.isSampleData && !SAMPLE_ADVANCE_IDS.has(adv.id) && !SAMPLE_COMPANY_IDS.has(adv.companyId)
    );
    saveToStorage(STORAGE_KEYS.BENEFIT_ADVANCES, [...DEFAULT_BENEFIT_ADVANCES, ...userAdvances]);

    const userInventory = this.getInventoryItems().filter(
      (item) => !item.isSampleData && !SAMPLE_INVENTORY_IDS.has(item.id) && !SAMPLE_COMPANY_IDS.has(item.companyId)
    );
    saveToStorage(STORAGE_KEYS.INVENTORY_ITEMS, [...SEED_INVENTORY, ...userInventory]);

    const userBank = this.getBankStatements().filter(
      (b) => !b.isSampleData && !SAMPLE_BANK_IDS.has(b.id) && !SAMPLE_COMPANY_IDS.has(b.companyId)
    );
    saveToStorage(STORAGE_KEYS.BANK_STATEMENTS, [...SEED_BANK_STATEMENTS, ...userBank]);

    const userObligations = this.getObligations().filter(
      (o) => !o.isSampleData && !SAMPLE_OBLIGATION_IDS.has(o.id) && !SAMPLE_COMPANY_IDS.has(o.companyId)
    );
    saveToStorage(STORAGE_KEYS.OBLIGATIONS, [...SEED_OBLIGATIONS, ...userObligations]);

    // Clean stale generated payrolls/settlements from sample companies while keeping user company records
    const userPayrolls = this.getPayrollPeriods().filter((p) => !SAMPLE_COMPANY_IDS.has(p.companyId));
    saveToStorage(STORAGE_KEYS.PAYROLL_PERIODS, userPayrolls);

    const userSettlements = this.getSettlements().filter((s) => !SAMPLE_COMPANY_IDS.has(s.companyId));
    saveToStorage(STORAGE_KEYS.SETTLEMENTS, userSettlements);

    const SAMPLE_ISLR_IDS = new Set(['islr-sample-1', 'islr-sample-2']);
    const userIslr = this.getIslrRetentions().filter(
      (r) => !r.isSampleData && !SAMPLE_ISLR_IDS.has(r.id) && !SAMPLE_COMPANY_IDS.has(r.companyId)
    );
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, [...SEED_ISLR_RETENTIONS, ...userIslr]);

    const SAMPLE_CASH_BOX_IDS = new Set(['cb-1', 'cb-2', 'cb-3']);
    const userCashBoxes = this.getCashBoxes().filter(
      (cb) => !cb.isSampleData && !SAMPLE_CASH_BOX_IDS.has(cb.id) && !SAMPLE_COMPANY_IDS.has(cb.companyId)
    );
    saveToStorage(STORAGE_KEYS.CASH_BOXES, [...SEED_CASH_BOXES, ...userCashBoxes]);

    const SAMPLE_CASH_MOVEMENT_IDS = new Set(['cm-1', 'cm-2-out', 'cm-2', 'cm-3', 'cm-4']);
    const userCashMovements = this.getCashMovements().filter(
      (cm) => !cm.isSampleData && !SAMPLE_CASH_MOVEMENT_IDS.has(cm.id) && !SAMPLE_COMPANY_IDS.has(cm.companyId)
    );
    saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, [...SEED_CASH_MOVEMENTS, ...userCashMovements]);

    const SAMPLE_CASH_COUNT_IDS = new Set(['cc-1']);
    const userCashCounts = this.getCashCounts().filter(
      (cc) => !cc.isSampleData && !SAMPLE_CASH_COUNT_IDS.has(cc.id) && !SAMPLE_COMPANY_IDS.has(cc.companyId)
    );
    saveToStorage(STORAGE_KEYS.CASH_COUNTS, [...SEED_CASH_COUNTS, ...userCashCounts]);

    const SAMPLE_PRODUCTION_IDS = new Set(['prod-sample-1', 'prod-sample-2']);
    const userProductionOrders = this.getProductionOrders().filter(
      (po) => !po.isSampleData && !SAMPLE_PRODUCTION_IDS.has(po.id) && !SAMPLE_COMPANY_IDS.has(po.companyId)
    );
    saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, [...SEED_PRODUCTION_ORDERS, ...userProductionOrders]);

    const restoredCount =
      DEFAULT_COMPANIES.length +
      SEED_INVOICES.length +
      SEED_JOURNAL_ENTRIES.length +
      DEFAULT_EMPLOYEES.length +
      DEFAULT_BENEFIT_ADVANCES.length +
      SEED_INVENTORY.length +
      SEED_BANK_STATEMENTS.length +
      SEED_OBLIGATIONS.length +
      SEED_ISLR_RETENTIONS.length +
      SEED_CASH_BOXES.length +
      SEED_CASH_MOVEMENTS.length +
      SEED_CASH_COUNTS.length +
      SEED_PRODUCTION_ORDERS.length;

    return {
      success: true,
      restoredCount,
      message: `Datos de ejemplo restaurados (${restoredCount} registros cargados en Inversiones El Ávila, C.A., Distribuidora Andina, C.A. y Servicios Integrales Táchira, S.R.L.). Tus empresas y registros propios se mantuvieron intactos.`,
    };
  },

  // Generates a balanced JournalEntry from an invoice in Libro de Ventas o Compras
  generateJournalEntryForInvoice(invoiceId: string): JournalEntry | null {
    const invoices = this.getInvoices();
    const invoice = invoices.find((i) => i.id === invoiceId);
    if (!invoice) return null;

    const rateLookup = getHistoricalBcvRateForDate(invoice.operationDate);
    const rate = invoice.bcvRate > 0 ? invoice.bcvRate : rateLookup.rate;
    const rateDate = invoice.bcvRateDate || invoice.operationDate;
    const rateSource = invoice.bcvRateSource || rateLookup.source;
    const rateNotes = invoice.bcvRateNotes || rateLookup.notes;

    const entries = this.getJournalEntries();
    const nextEntryNumber = entries.filter((e) => e.companyId === invoice.companyId).length + 1;
    const entryId = 'je-gen-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1000);

    const isSale = invoice.book === 'VENTAS';
    const vatSum = (invoice.vatGeneral || 0) + (invoice.vatReduced || 0) + (invoice.vatAdditional || 0);
    const baseTotal = (invoice.baseGeneral || 0) + (invoice.baseReduced || 0) + (invoice.baseAdditional || 0) + (invoice.exemptAmount || 0);
    const retainedVat = invoice.vatRetained || 0;
    const netReceivablePayable = invoice.totalWithVat - retainedVat;

    const lines: Array<{
      id: string;
      accountCode: string;
      accountName: string;
      debit: number;
      credit: number;
      memo: string;
    }> = [];

    if (isSale) {
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: '1.1.02.01',
        accountName: '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)',
        debit: netReceivablePayable,
        credit: 0,
        memo: `Neto por cobrar s/f ${invoice.invoiceNumber} a ${invoice.partyName}`,
      });
      if (retainedVat > 0) {
        lines.push({
          id: `jl-${entryId}-2`,
          accountCode: '1.1.04.04',
          accountName: '1.1.04.04 - Retención de IVA Soportada (Comprobantes Recibidos)',
          debit: retainedVat,
          credit: 0,
          memo: `Retención de IVA según comprobante ${invoice.retentionVoucherNumber || 's/n'}`,
        });
      }
      lines.push({
        id: `jl-${entryId}-3`,
        accountCode: '4.1.01.01',
        accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
        debit: 0,
        credit: baseTotal,
        memo: `Base imponible gravada y exenta de venta`,
      });
      if (vatSum > 0) {
        lines.push({
          id: `jl-${entryId}-4`,
          accountCode: '2.1.03.01',
          accountName: '2.1.03.01 - Débito Fiscal IVA (16% General)',
          debit: 0,
          credit: vatSum,
          memo: `Débito fiscal IVA causado s/f ${invoice.invoiceNumber}`,
        });
      }
      if (invoice.igtfAmount && invoice.igtfAmount > 0) {
        lines.push({
          id: `jl-${entryId}-5`,
          accountCode: '2.1.03.06',
          accountName: '2.1.03.06 - Retenciones de IGTF por Enterar',
          debit: 0,
          credit: invoice.igtfAmount,
          memo: 'Percepción IGTF 3% pago en divisas',
        });
      }
    } else {
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: '1.1.03.01',
        accountName: '1.1.03.01 - Inventario de Mercancía para la Venta (CPP)',
        debit: baseTotal,
        credit: 0,
        memo: `Gasto/Compra s/f ${invoice.invoiceNumber} de ${invoice.partyName}`,
      });
      if (vatSum > 0) {
        lines.push({
          id: `jl-${entryId}-2`,
          accountCode: '1.1.04.01',
          accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
          debit: vatSum,
          credit: 0,
          memo: `Crédito fiscal IVA deducible s/f ${invoice.invoiceNumber}`,
        });
      }
      if (retainedVat > 0) {
        lines.push({
          id: `jl-${entryId}-3`,
          accountCode: '2.1.03.04',
          accountName: '2.1.03.04 - Retenciones de IVA por Enterar al SENIAT',
          debit: 0,
          credit: retainedVat,
          memo: `Retención de IVA practicada s/c ${invoice.retentionVoucherNumber || 's/n'}`,
        });
      }
      lines.push({
        id: `jl-${entryId}-4`,
        accountCode: '2.1.01.01',
        accountName: '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
        debit: 0,
        credit: netReceivablePayable,
        memo: `Neto a pagar a proveedor ${invoice.partyName}`,
      });
    }

    const calculatedUsd = rate > 0 ? Number((invoice.totalWithVat / rate).toFixed(2)) : 0;

    const newEntry: JournalEntry = {
      id: entryId,
      companyId: invoice.companyId,
      entryNumber: nextEntryNumber,
      date: invoice.operationDate,
      description: isSale
        ? `Venta s/f ${invoice.invoiceNumber} a ${invoice.partyName}`
        : `Compra/Gasto s/f ${invoice.invoiceNumber} de ${invoice.partyName}`,
      referenceDoc: `Factura ${invoice.invoiceNumber}`,
      currencyOrigin: 'VES',
      amountVES: invoice.totalWithVat,
      amountUSD: calculatedUsd,
      bcvRate: rate,
      bcvRateDate: rateDate,
      bcvRateSource: rateSource,
      bcvRateNotes: rateNotes,
      linkedInvoiceId: invoice.id,
      createdAt: new Date().toISOString(),
      lines,
    };

    this.saveJournalEntry(newEntry);

    invoice.journalEntryId = newEntry.id;
    this.saveInvoice(invoice);

    return newEntry;
  },

  // Summarizes collection/payment status of a fiscal invoice from journal entries
  getInvoicePaymentSummary(
    invoice: FiscalInvoice,
    companyEntries: JournalEntry[]
  ): {
    netTotalVES: number;
    paidVES: number;
    pendingVES: number;
    status: 'pagada' | 'cobrada' | 'parcial' | 'pendiente';
    paymentCount: number;
  } {
    const netTotalVES = Math.max(0, Number((invoice.totalWithVat - (invoice.vatRetained || 0)).toFixed(2)));
    const isSale = invoice.book === 'VENTAS';

    let cashPaidVES = 0;
    let paymentCount = 0;

    // 1. Check main accrual entry for direct bank/cash settlement (e.g. paid immediately without CxC/CxP)
    const accrualEntry = companyEntries.find(
      (e) =>
        !e.paymentType &&
        (e.id === invoice.journalEntryId || e.linkedInvoiceId === invoice.id)
    );
    if (accrualEntry) {
      const hasReceivableOrPayable = accrualEntry.lines.some((l) =>
        isSale
          ? l.accountCode.startsWith('1.1.02') && l.debit > 0
          : l.accountCode.startsWith('2.1.01') && l.credit > 0
      );
      if (!hasReceivableOrPayable) {
        const directBankMovement = accrualEntry.lines.reduce((s, l) => {
          if (!l.accountCode.startsWith('1.1.01')) return s;
          return s + (isSale ? l.debit : l.credit);
        }, 0);
        if (directBankMovement > 0) {
          cashPaidVES += directBankMovement;
          paymentCount++;
        }
      }
    }

    // 2. Sum explicit collection/payment entries linked to this invoice
    const expectedPaymentType = isSale ? 'cobro_venta' : 'pago_compra';
    const paymentEntries = companyEntries.filter(
      (e) =>
        e.linkedInvoiceId === invoice.id &&
        e.paymentType === expectedPaymentType
    );

    paymentEntries.forEach((e) => {
      paymentCount++;
      const bankMovement = e.lines.reduce((s, l) => {
        if (!l.accountCode.startsWith('1.1.01')) return s;
        return s + (isSale ? l.debit : l.credit);
      }, 0);
      cashPaidVES += bankMovement > 0 ? bankMovement : e.amountVES;
    });

    const paidVES = Number(cashPaidVES.toFixed(2));
    const pendingVES = Math.max(0, Number((netTotalVES - paidVES).toFixed(2)));

    let status: 'pagada' | 'cobrada' | 'parcial' | 'pendiente';
    if (pendingVES <= 0.05) {
      status = isSale ? 'cobrada' : 'pagada';
    } else if (paidVES > 0) {
      status = 'parcial';
    } else {
      status = 'pendiente';
    }

    return {
      netTotalVES,
      paidVES,
      pendingVES: pendingVES <= 0.05 ? 0 : pendingVES,
      status,
      paymentCount,
    };
  },

  // Creates a balanced Cobro (VENTAS) or Pago (COMPRAS) journal entry for an invoice
  createInvoicePaymentJournalEntry(params: {
    invoice: FiscalInvoice;
    date: string;
    amountVES: number;
    bankAccountCode: string;
    bankAccountName: string;
    retentionAmountVES?: number;
    retentionVoucherNumber?: string;
    reference?: string;
    notes?: string;
  }): { entry: JournalEntry; accrualEntry?: JournalEntry; updatedInvoice: FiscalInvoice } {
    const {
      invoice,
      date,
      amountVES,
      bankAccountCode,
      bankAccountName,
      retentionAmountVES = 0,
      retentionVoucherNumber,
      reference,
      notes,
    } = params;

    const invoices = this.getInvoices();
    let workingInvoice = { ...(invoices.find((i) => i.id === invoice.id) || invoice) };
    let accrualEntry: JournalEntry | undefined;

    // Ensure invoice has its accrual journal entry before registering collection/payment
    const companyEntries = this.getJournalEntries(workingInvoice.companyId);
    const hasAccrual = companyEntries.some(
      (e) =>
        !e.paymentType &&
        (e.id === workingInvoice.journalEntryId || e.linkedInvoiceId === workingInvoice.id)
    );
    if (!hasAccrual) {
      const generated = this.generateJournalEntryForInvoice(workingInvoice.id);
      if (generated) {
        accrualEntry = generated;
        workingInvoice = {
          ...workingInvoice,
          journalEntryId: generated.id,
        };
      }
    }

    const isSale = workingInvoice.book === 'VENTAS';
    const rateLookup = getHistoricalBcvRateForDate(date);
    const rateUsed = rateLookup.hasRate && rateLookup.rate > 0 ? rateLookup.rate : (workingInvoice.bcvRate || 0);
    const cleanRet = Math.max(0, Number((retentionAmountVES || 0).toFixed(2)));
    const cleanAmount = Math.max(0, Number(amountVES.toFixed(2)));
    const totalSettledVES = Number((cleanAmount + cleanRet).toFixed(2));
    const calculatedUsd = rateUsed > 0 ? Number((totalSettledVES / rateUsed).toFixed(2)) : 0;

    const refreshedEntries = this.getJournalEntries(workingInvoice.companyId);
    const nextEntryNumber =
      refreshedEntries.length > 0
        ? Math.max(...refreshedEntries.map((e) => e.entryNumber || 0)) + 1
        : 1;
    const entryId = `je-pay-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const refText = reference?.trim()
      ? `${reference.trim()} / Factura ${workingInvoice.invoiceNumber}`
      : `Factura ${workingInvoice.invoiceNumber}`;

    const lines: JournalEntry['lines'] = [];

    if (isSale) {
      // Debe: Banco o Caja
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: bankAccountCode,
        accountName: `${bankAccountCode} - ${bankAccountName}`,
        debit: cleanAmount,
        credit: 0,
        memo: `Cobro recibido s/f ${workingInvoice.invoiceNumber}${reference ? ` (${reference})` : ''}`,
      });
      // Debe opcional: Retención de IVA Soportada
      if (cleanRet > 0) {
        lines.push({
          id: `jl-${entryId}-2`,
          accountCode: '1.1.04.04',
          accountName: '1.1.04.04 - Retención de IVA Soportada (Comprobantes Recibidos)',
          debit: cleanRet,
          credit: 0,
          memo: `Retención de IVA s/c ${retentionVoucherNumber || 's/n'}`,
        });
      }
      // Haber: Cuentas por Cobrar Comerciales
      lines.push({
        id: `jl-${entryId}-3`,
        accountCode: '1.1.02.01',
        accountName: '1.1.02.01 - Cuentas por Cobrar Comerciales (Clientes)',
        debit: 0,
        credit: totalSettledVES,
        memo: `Cancelación de CxC ${workingInvoice.partyName} s/f ${workingInvoice.invoiceNumber}`,
      });
    } else {
      // Debe: Cuentas por Pagar Comerciales
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: '2.1.01.01',
        accountName: '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
        debit: totalSettledVES,
        credit: 0,
        memo: `Cancelación de CxP a ${workingInvoice.partyName} s/f ${workingInvoice.invoiceNumber}`,
      });
      // Haber opcional: Retenciones de IVA por Enterar
      if (cleanRet > 0) {
        lines.push({
          id: `jl-${entryId}-2`,
          accountCode: '2.1.03.04',
          accountName: '2.1.03.04 - Retenciones de IVA por Enterar al SENIAT',
          debit: 0,
          credit: cleanRet,
          memo: `Retención de IVA practicada s/c ${retentionVoucherNumber || 's/n'}`,
        });
      }
      // Haber: Banco o Caja
      lines.push({
        id: `jl-${entryId}-3`,
        accountCode: bankAccountCode,
        accountName: `${bankAccountCode} - ${bankAccountName}`,
        debit: 0,
        credit: cleanAmount,
        memo: `Pago efectuado s/f ${workingInvoice.invoiceNumber}${reference ? ` (${reference})` : ''}`,
      });
    }

    const paymentEntry: JournalEntry = {
      id: entryId,
      companyId: workingInvoice.companyId,
      entryNumber: nextEntryNumber,
      date,
      description: isSale
        ? `Cobro de Factura ${workingInvoice.invoiceNumber} - ${workingInvoice.partyName}${notes ? ` (${notes})` : ''}`
        : `Pago de Factura ${workingInvoice.invoiceNumber} - ${workingInvoice.partyName}${notes ? ` (${notes})` : ''}`,
      referenceDoc: refText,
      currencyOrigin: 'VES',
      amountVES: totalSettledVES,
      amountUSD: calculatedUsd,
      bcvRate: rateUsed,
      bcvRateDate: rateLookup.hasRate ? date : workingInvoice.bcvRateDate,
      bcvRateSource: rateLookup.hasRate ? rateLookup.source : workingInvoice.bcvRateSource,
      bcvRateNotes: rateLookup.hasRate ? rateLookup.notes : 'Sin tasa registrada para la fecha',
      linkedInvoiceId: workingInvoice.id,
      paymentType: isSale ? 'cobro_venta' : 'pago_compra',
      createdAt: new Date().toISOString(),
      lines,
    };

    // Update invoice retention fields if a retention was registered during collection/payment
    if (cleanRet > 0) {
      workingInvoice = {
        ...workingInvoice,
        vatRetained: Number(((workingInvoice.vatRetained || 0) + cleanRet).toFixed(2)),
        retentionVoucherNumber: retentionVoucherNumber || workingInvoice.retentionVoucherNumber,
        retentionDate: date,
      };
      this.saveInvoice(workingInvoice);
    }

    this.saveJournalEntry(paymentEntry);

    return {
      entry: paymentEntry,
      accrualEntry,
      updatedInvoice: workingInvoice,
    };
  },

  // Import Batches (Lotes de Importación para auditoría y reversión completa)
  getImportBatches(companyId?: string): InvoiceImportBatch[] {
    const list = loadFromStorage<InvoiceImportBatch[]>(STORAGE_KEYS.IMPORT_BATCHES, []);
    if (!companyId) return list;
    return list.filter((b) => b.companyId === companyId);
  },
  saveImportBatch(batch: InvoiceImportBatch): void {
    const list = loadFromStorage<InvoiceImportBatch[]>(STORAGE_KEYS.IMPORT_BATCHES, []);
    const idx = list.findIndex((b) => b.id === batch.id);
    if (idx >= 0) {
      list[idx] = batch;
    } else {
      list.unshift(batch); // newest first
    }
    saveToStorage(STORAGE_KEYS.IMPORT_BATCHES, list);
  },
  undoImportBatch(batchId: string): { success: boolean; deletedInvoices: number; deletedEntries: number } {
    const batches = loadFromStorage<InvoiceImportBatch[]>(STORAGE_KEYS.IMPORT_BATCHES, []);
    const targetBatch = batches.find((b) => b.id === batchId);
    if (!targetBatch) {
      return { success: false, deletedInvoices: 0, deletedEntries: 0 };
    }

    // 1. Remove invoices associated with this batch
    const invoices = this.getInvoices();
    const targetInvIds = new Set(targetBatch.invoiceIds);
    const remainingInvoices = invoices.filter(
      (inv) => !targetInvIds.has(inv.id) && inv.importBatchId !== batchId
    );
    const deletedInvoicesCount = invoices.length - remainingInvoices.length;
    saveToStorage(STORAGE_KEYS.FISCAL_INVOICES, remainingInvoices);

    // 2. Remove journal entries generated by this batch
    const entries = this.getJournalEntries();
    const targetEntryIds = new Set(targetBatch.journalEntryIds);
    const remainingEntries = entries.filter((e) => {
      if (targetEntryIds.has(e.id)) return false;
      if (e.linkedInvoiceId && targetInvIds.has(e.linkedInvoiceId)) return false;
      return true;
    });
    const deletedEntriesCount = entries.length - remainingEntries.length;
    saveToStorage(STORAGE_KEYS.JOURNAL_ENTRIES, remainingEntries);

    // 3. Remove the batch from history
    const remainingBatches = batches.filter((b) => b.id !== batchId);
    saveToStorage(STORAGE_KEYS.IMPORT_BATCHES, remainingBatches);

    return {
      success: true,
      deletedInvoices: deletedInvoicesCount,
      deletedEntries: deletedEntriesCount,
    };
  },

  // ==========================================
  // RETENCIONES DE ISLR (DECRETO 1.808 SENIAT)
  // ==========================================
  getIslrRetentions(companyId?: string): IslrRetentionRecord[] {
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    const list = loadFromStorage<IslrRetentionRecord[]>(
      STORAGE_KEYS.ISLR_RETENTIONS,
      sampleDeleted ? [] : SEED_ISLR_RETENTIONS
    );
    const sorted = [...list].sort((a, b) =>
      (b.issueDate || '').localeCompare(a.issueDate || '') ||
      (b.voucherNumber || '').localeCompare(a.voucherNumber || '')
    );
    if (!companyId) return sorted;
    return sorted.filter((r) => r.companyId === companyId);
  },

  saveIslrRetention(record: IslrRetentionRecord): IslrRetentionRecord {
    const list = this.getIslrRetentions();
    const now = new Date().toISOString();
    const clean: IslrRetentionRecord = {
      ...record,
      updatedAt: now,
      createdAt: record.createdAt || now,
    };
    const idx = list.findIndex((r) => r.id === clean.id);
    if (idx >= 0) {
      list[idx] = clean;
    } else {
      list.unshift(clean);
    }
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, list);
    return clean;
  },

  deleteIslrRetention(id: string): void {
    const list = this.getIslrRetentions();
    const filtered = list.filter((r) => r.id !== id);
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, filtered);
  },

  markIslrRetentionsRemitted(
    ids: string[],
    remittedDate: string,
    remittanceReference: string
  ): IslrRetentionRecord[] {
    const targetSet = new Set(ids);
    const list = this.getIslrRetentions();
    const now = new Date().toISOString();
    const updatedRecords: IslrRetentionRecord[] = [];
    const next = list.map((r) => {
      if (targetSet.has(r.id)) {
        const upd: IslrRetentionRecord = {
          ...r,
          status: 'enterada',
          remittedDate,
          remittanceReference: remittanceReference.trim(),
          updatedAt: now,
        };
        updatedRecords.push(upd);
        return upd;
      }
      return r;
    });
    saveToStorage(STORAGE_KEYS.ISLR_RETENTIONS, next);
    return updatedRecords;
  },

  getNextIslrVoucherNumber(
    company: Company,
    issueDate: string
  ): { voucherNumber: string; nextSeq: number } {
    const existing = this.getIslrRetentions(company.id);
    const configuredNext = company.fiscalParams?.islrCorrelativeNext || 1;
    const maxFromExisting = existing.reduce((max, r) => {
      const parts = (r.voucherNumber || '').split('-');
      const tail = parseInt(parts[parts.length - 1] || '0', 10);
      return !isNaN(tail) && tail > max ? tail : max;
    }, 0);
    const seq = Math.max(configuredNext, maxFromExisting + 1);
    return {
      voucherNumber: formatIslrVoucherNumber(issueDate, seq),
      nextSeq: seq + 1,
    };
  },

  createIslrRetentionJournalEntry(
    company: Company,
    record: IslrRetentionRecord,
    mode: 'cxp' | 'gasto_banco',
    bankAccountCode: string = '1.1.01.03',
    bankAccountName: string = 'Banco Banesco Cuenta Corriente',
    bcvRateFallback: number = 0
  ): JournalEntry {
    const entries = this.getJournalEntries(company.id);
    const nextEntryNumber =
      entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const dateStr = record.issueDate || new Date().toISOString().split('T')[0];
    const rateLookup = getHistoricalBcvRateForDate(dateStr);
    const rate =
      rateLookup.hasRate && rateLookup.rate > 0
        ? rateLookup.rate
        : record.bcvRate || bcvRateFallback || 0;

    const entryId = `je-islr-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const retained = round2(record.retainedAmountVES);
    const base = round2(record.taxableBaseVES);
    const vat = round2(record.vatSeparatedVES || 0);
    const netPay = round2(record.netPayableVES);

    const lines: JournalEntry['lines'] = [];

    if (mode === 'cxp') {
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: '2.1.01.01',
        accountName: '2.1.01.01 - Cuentas por Pagar Comerciales (Proveedores)',
        debit: retained,
        credit: 0,
        memo: `Deducción retención ISLR ${record.retentionRate}% s/c ${record.voucherNumber} (${record.beneficiaryName})`,
      });
      lines.push({
        id: `jl-${entryId}-2`,
        accountCode: '2.1.03.05',
        accountName: '2.1.03.05 - Retenciones de ISLR por Enterar al SENIAT',
        debit: 0,
        credit: retained,
        memo: `ISLR retenido Cód. ${record.conceptCode} s/f ${record.invoiceNumber}`,
      });
    } else {
      lines.push({
        id: `jl-${entryId}-1`,
        accountCode: '6.1.01.05',
        accountName: '6.1.01.05 - Honorarios Profesionales y Servicios Contratados',
        debit: base,
        credit: 0,
        memo: `${record.conceptDescription} (${record.beneficiaryName} - ${record.beneficiaryRif})`,
      });
      if (vat > 0) {
        lines.push({
          id: `jl-${entryId}-2`,
          accountCode: '1.1.04.01',
          accountName: '1.1.04.01 - Crédito Fiscal IVA (16% General)',
          debit: vat,
          credit: 0,
          memo: `IVA soportado s/f ${record.invoiceNumber}`,
        });
      }
      if (retained > 0) {
        lines.push({
          id: `jl-${entryId}-3`,
          accountCode: '2.1.03.05',
          accountName: '2.1.03.05 - Retenciones de ISLR por Enterar al SENIAT',
          debit: 0,
          credit: retained,
          memo: `Retención ISLR ${record.retentionRate}% s/c ${record.voucherNumber}`,
        });
      }
      lines.push({
        id: `jl-${entryId}-4`,
        accountCode: bankAccountCode,
        accountName: `${bankAccountCode} - ${bankAccountName}`,
        debit: 0,
        credit: netPay,
        memo: `Pago neto al beneficiario s/f ${record.invoiceNumber}`,
      });
    }

    const totalAmount = round2(lines.reduce((s, l) => s + (l.debit || 0), 0));

    const newEntry: JournalEntry = {
      id: entryId,
      companyId: company.id,
      entryNumber: nextEntryNumber,
      date: dateStr,
      description: `Retención ISLR Comprobante ${record.voucherNumber} (${record.conceptCode}) - ${record.beneficiaryName} s/f ${record.invoiceNumber}`,
      referenceDoc: `Comp. ISLR ${record.voucherNumber}`,
      lines,
      currencyOrigin: 'VES',
      amountVES: totalAmount,
      amountUSD: rate > 0 ? round2(totalAmount / rate) : 0,
      bcvRate: rate,
      bcvRateDate: rateLookup.hasRate ? dateStr : record.bcvRateDate,
      bcvRateSource: rateLookup.hasRate ? rateLookup.source : 'AUTO',
      bcvRateNotes: rateLookup.hasRate ? rateLookup.notes : 'Sin tasa BCV para la fecha',
      linkedInvoiceId: record.invoiceId,
      createdAt: new Date().toISOString(),
    };

    this.saveJournalEntry(newEntry);

    const updatedRecord: IslrRetentionRecord = {
      ...record,
      journalEntryId: newEntry.id,
      updatedAt: new Date().toISOString(),
    };
    this.saveIslrRetention(updatedRecord);

    return newEntry;
  },

  createIslrRemittanceJournalEntry(
    company: Company,
    records: IslrRetentionRecord[],
    date: string,
    reference: string,
    bankAccountCode: string = '1.1.01.03',
    bankAccountName: string = 'Banco Banesco Cuenta Corriente',
    bcvRateFallback: number = 0
  ): JournalEntry {
    const entries = this.getJournalEntries(company.id);
    const nextEntryNumber =
      entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const totalRemitted = round2(records.reduce((s, r) => s + (r.retainedAmountVES || 0), 0));
    const rateLookup = getHistoricalBcvRateForDate(date);
    const rate = rateLookup.hasRate && rateLookup.rate > 0 ? rateLookup.rate : bcvRateFallback || 0;
    const entryId = `je-islr-ent-${Date.now().toString(36)}`;

    const newEntry: JournalEntry = {
      id: entryId,
      companyId: company.id,
      entryNumber: nextEntryNumber,
      date,
      description: `Enteramiento de Retenciones de ISLR al SENIAT (${records.length} comprobante(s)) Ref. ${reference}`,
      referenceDoc: `Planilla ISLR ${reference}`,
      lines: [
        {
          id: `jl-${entryId}-1`,
          accountCode: '2.1.03.05',
          accountName: '2.1.03.05 - Retenciones de ISLR por Enterar al SENIAT',
          debit: totalRemitted,
          credit: 0,
          memo: `Enteramiento al Fisco Nacional (${records.map((r) => r.voucherNumber).slice(0, 3).join(', ')}${records.length > 3 ? '...' : ''})`,
        },
        {
          id: `jl-${entryId}-2`,
          accountCode: bankAccountCode,
          accountName: `${bankAccountCode} - ${bankAccountName}`,
          debit: 0,
          credit: totalRemitted,
          memo: `Pago electrónico Planilla SENIAT Ref. ${reference}`,
        },
      ],
      currencyOrigin: 'VES',
      amountVES: totalRemitted,
      amountUSD: rate > 0 ? round2(totalRemitted / rate) : 0,
      bcvRate: rate,
      bcvRateDate: rateLookup.hasRate ? date : undefined,
      bcvRateSource: rateLookup.hasRate ? rateLookup.source : 'AUTO',
      bcvRateNotes: rateLookup.hasRate ? rateLookup.notes : undefined,
      createdAt: new Date().toISOString(),
    };

    this.saveJournalEntry(newEntry);
    return newEntry;
  },

  syncIslrPendingToObligations(companyId: string): ObligationItem | null {
    const retentions = this.getIslrRetentions(companyId);
    const pendingSum = round2(
      retentions
        .filter((r) => r.status === 'pendiente_enterar')
        .reduce((s, r) => s + (r.retainedAmountVES || 0), 0)
    );
    const pendingCount = retentions.filter((r) => r.status === 'pendiente_enterar').length;

    const allObs = loadFromStorage<ObligationItem[]>(STORAGE_KEYS.OBLIGATIONS, SEED_OBLIGATIONS);
    const idx = allObs.findIndex(
      (o) =>
        o.companyId === companyId &&
        o.entity === 'SENIAT' &&
        /islr/i.test(o.name) &&
        o.status !== 'pagada'
    );
    if (idx >= 0) {
      const updatedOb: ObligationItem = {
        ...allObs[idx],
        estimatedAmountVES: pendingSum,
        notes:
          pendingCount > 0
            ? `Acumulado automático de ${pendingCount} comprobante(s) de retención ISLR pendientes por enterar (Decreto 1.808).`
            : 'Sin retenciones de ISLR pendientes por enterar en el período.',
        updatedAt: new Date().toISOString(),
      };
      allObs[idx] = updatedOb;
      saveToStorage(STORAGE_KEYS.OBLIGATIONS, allObs);
      return updatedOb;
    }
    return null;
  },

  // ==========================================
  // MÓDULO DE CAJA (GENERAL, CHICA Y DIVISAS)
  // ==========================================
  getCashBoxes(companyId?: string): CashBox[] {
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    const list = loadFromStorage<CashBox[]>(
      STORAGE_KEYS.CASH_BOXES,
      sampleDeleted ? [] : SEED_CASH_BOXES
    );
    if (!companyId) return list;
    return list.filter((cb) => cb.companyId === companyId);
  },

  saveCashBox(box: CashBox): CashBox {
    const list = this.getCashBoxes();
    const now = new Date().toISOString();
    const clean: CashBox = {
      ...box,
      updatedAt: now,
      createdAt: box.createdAt || now,
    };
    const idx = list.findIndex((cb) => cb.id === clean.id);
    if (idx >= 0) {
      list[idx] = clean;
    } else {
      list.push(clean);
    }
    saveToStorage(STORAGE_KEYS.CASH_BOXES, list);
    return clean;
  },

  deleteCashBox(id: string): void {
    const list = this.getCashBoxes().filter((cb) => cb.id !== id);
    saveToStorage(STORAGE_KEYS.CASH_BOXES, list);
  },

  getCashMovements(companyId?: string, cashBoxId?: string): CashMovement[] {
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    const list = loadFromStorage<CashMovement[]>(
      STORAGE_KEYS.CASH_MOVEMENTS,
      sampleDeleted ? [] : SEED_CASH_MOVEMENTS
    );
    const sorted = [...list].sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    return sorted.filter(
      (m) =>
        (!companyId || m.companyId === companyId) &&
        (!cashBoxId || m.cashBoxId === cashBoxId)
    );
  },

  saveCashMovement(movement: CashMovement): CashMovement {
    const list = this.getCashMovements();
    const now = new Date().toISOString();
    const clean: CashMovement = {
      ...movement,
      updatedAt: now,
      createdAt: movement.createdAt || now,
    };
    const idx = list.findIndex((m) => m.id === clean.id);
    if (idx >= 0) {
      list[idx] = clean;
    } else {
      list.unshift(clean);
    }
    saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, list);
    return clean;
  },

  deleteCashMovement(id: string): void {
    const list = this.getCashMovements().filter((m) => m.id !== id);
    saveToStorage(STORAGE_KEYS.CASH_MOVEMENTS, list);
  },

  getCashCounts(companyId?: string, cashBoxId?: string): CashCountRecord[] {
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    const list = loadFromStorage<CashCountRecord[]>(
      STORAGE_KEYS.CASH_COUNTS,
      sampleDeleted ? [] : SEED_CASH_COUNTS
    );
    const sorted = [...list].sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    return sorted.filter(
      (c) =>
        (!companyId || c.companyId === companyId) &&
        (!cashBoxId || c.cashBoxId === cashBoxId)
    );
  },

  saveCashCount(record: CashCountRecord): CashCountRecord {
    const list = this.getCashCounts();
    const now = new Date().toISOString();
    const clean: CashCountRecord = {
      ...record,
      updatedAt: now,
      createdAt: record.createdAt || now,
    };
    const idx = list.findIndex((c) => c.id === clean.id);
    if (idx >= 0) {
      list[idx] = clean;
    } else {
      list.unshift(clean);
    }
    saveToStorage(STORAGE_KEYS.CASH_COUNTS, list);
    return clean;
  },

  deleteCashCount(id: string): void {
    const list = this.getCashCounts().filter((c) => c.id !== id);
    saveToStorage(STORAGE_KEYS.CASH_COUNTS, list);
  },

  computeCashBoxBalance(box: CashBox, movements: CashMovement[]): number {
    const boxMovements = movements.filter((m) => m.cashBoxId === box.id);
    const delta = boxMovements.reduce((sum, m) => {
      const valueInBoxCurrency =
        box.currency === 'USD'
          ? m.currency === 'USD'
            ? m.amount
            : m.amountUSD ?? (m.bcvRateUsed && m.bcvRateUsed > 0 ? m.amountVES / m.bcvRateUsed : 0)
          : m.amountVES;
      if (m.type === 'egreso') {
        return sum - Math.abs(valueInBoxCurrency);
      }
      // ingreso, reposicion, or ajuste_arqueo (positive adds, negative subtracts if signed, though ajuste uses sign or ingreso/egreso)
      if (m.type === 'ajuste_arqueo') {
        return sum + valueInBoxCurrency;
      }
      return sum + Math.abs(valueInBoxCurrency);
    }, 0);
    return round2((box.openingBalance || 0) + delta);
  },

  createCashMovementJournalEntry(
    company: Company,
    box: CashBox,
    movement: CashMovement,
    bcvRateFallback: number = 0
  ): JournalEntry {
    const entries = this.getJournalEntries(company.id);
    const nextEntryNumber =
      entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const dateStr = movement.date || new Date().toISOString().split('T')[0];
    const rateLookup = getHistoricalBcvRateForDate(dateStr);
    const rate =
      movement.bcvRateUsed && movement.bcvRateUsed > 0
        ? movement.bcvRateUsed
        : rateLookup.hasRate && rateLookup.rate > 0
        ? rateLookup.rate
        : bcvRateFallback || 0;

    const amountVES = round2(movement.amountVES || (movement.currency === 'USD' ? movement.amount * rate : movement.amount));
    const amountUSD =
      movement.amountUSD !== undefined
        ? round2(movement.amountUSD)
        : rate > 0
        ? round2(amountVES / rate)
        : 0;

    const isOutflow = movement.type === 'egreso' || (movement.type === 'ajuste_arqueo' && amountVES < 0);
    const absVES = round2(Math.abs(amountVES));

    const cashAccountLabel = `${box.accountCode} - ${box.accountName}`;
    const defaultCounterCode =
      movement.type === 'reposicion'
        ? '1.1.01.03'
        : isOutflow
        ? '6.1.01.05'
        : '4.1.01.01';
    const defaultCounterName =
      movement.type === 'reposicion'
        ? '1.1.01.03 - Banco Banesco Cuenta Corriente'
        : isOutflow
        ? '6.1.01.05 - Artículos de Oficina y Limpieza'
        : '4.1.01.01 - Ventas de Mercancías Gravadas (16%)';

    const counterCode = movement.counterpartAccountCode || defaultCounterCode;
    const rawCounterName = movement.counterpartAccountName || defaultCounterName;
    const counterName = rawCounterName.startsWith(counterCode)
      ? rawCounterName
      : `${counterCode} - ${rawCounterName}`;

    const entryId = `je-cash-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
    const supportLabel = movement.supportReference
      ? `${movement.supportType.replace(/_/g, ' ').toUpperCase()} ${movement.supportReference}`
      : movement.supportType.replace(/_/g, ' ').toUpperCase();

    const lines: JournalEntry['lines'] = isOutflow
      ? [
          {
            id: `jl-${entryId}-1`,
            accountCode: counterCode,
            accountName: counterName,
            debit: absVES,
            credit: 0,
            memo: `${movement.concept}${movement.counterpartyName ? ` (${movement.counterpartyName})` : ''}`,
          },
          {
            id: `jl-${entryId}-2`,
            accountCode: box.accountCode,
            accountName: cashAccountLabel,
            debit: 0,
            credit: absVES,
            memo: `Salida de ${box.name} s/ ${supportLabel}`,
          },
        ]
      : [
          {
            id: `jl-${entryId}-1`,
            accountCode: box.accountCode,
            accountName: cashAccountLabel,
            debit: absVES,
            credit: 0,
            memo: `${movement.type === 'reposicion' ? 'Reposición a' : 'Ingreso en'} ${box.name} s/ ${supportLabel}`,
          },
          {
            id: `jl-${entryId}-2`,
            accountCode: counterCode,
            accountName: counterName,
            debit: 0,
            credit: absVES,
            memo: `${movement.concept}${movement.counterpartyName ? ` (${movement.counterpartyName})` : ''}`,
          },
        ];

    const newEntry: JournalEntry = {
      id: entryId,
      companyId: company.id,
      entryNumber: nextEntryNumber,
      date: dateStr,
      description: `${
        movement.type === 'reposicion'
          ? 'Reposición de Caja'
          : isOutflow
          ? 'Egreso de Caja'
          : 'Ingreso en Caja'
      } (${box.name}): ${movement.concept}`,
      referenceDoc: supportLabel,
      lines,
      currencyOrigin: movement.currency,
      amountVES: absVES,
      amountUSD,
      bcvRate: rate,
      bcvRateDate: movement.bcvRateDate || (rateLookup.hasRate ? dateStr : undefined),
      bcvRateSource: rateLookup.hasRate ? rateLookup.source : 'AUTO',
      bcvRateNotes: rateLookup.hasRate ? rateLookup.notes : undefined,
      createdAt: new Date().toISOString(),
    };

    this.saveJournalEntry(newEntry);

    const updatedMov: CashMovement = {
      ...movement,
      journalEntryId: newEntry.id,
      updatedAt: new Date().toISOString(),
    };
    this.saveCashMovement(updatedMov);

    return newEntry;
  },

  createCashCountAdjustmentEntry(
    company: Company,
    box: CashBox,
    countRecord: CashCountRecord,
    bcvRateFallback: number = 0
  ): { entry: JournalEntry; movement: CashMovement; updatedCount: CashCountRecord } | null {
    const diff = round2(countRecord.difference);
    if (Math.abs(diff) < 0.01) return null;

    const entries = this.getJournalEntries(company.id);
    const nextEntryNumber =
      entries.length > 0 ? Math.max(...entries.map((e) => e.entryNumber || 0)) + 1 : 1;
    const dateStr = countRecord.date || new Date().toISOString().split('T')[0];
    const rateLookup = getHistoricalBcvRateForDate(dateStr);
    const rate =
      countRecord.bcvRateUsed && countRecord.bcvRateUsed > 0
        ? countRecord.bcvRateUsed
        : rateLookup.hasRate && rateLookup.rate > 0
        ? rateLookup.rate
        : bcvRateFallback || 0;

    const absDiffInBoxCurrency = round2(Math.abs(diff));
    const absDiffVES =
      countRecord.currency === 'USD'
        ? round2(absDiffInBoxCurrency * (rate > 0 ? rate : 1))
        : absDiffInBoxCurrency;
    const absDiffUSD =
      countRecord.currency === 'USD'
        ? absDiffInBoxCurrency
        : rate > 0
        ? round2(absDiffVES / rate)
        : 0;

    const isSurplus = diff > 0;
    const entryId = `je-arq-${Date.now().toString(36)}`;
    const cashLabel = `${box.accountCode} - ${box.accountName}`;

    const lines: JournalEntry['lines'] = isSurplus
      ? [
          {
            id: `jl-${entryId}-1`,
            accountCode: box.accountCode,
            accountName: cashLabel,
            debit: absDiffVES,
            credit: 0,
            memo: `Ajuste por sobrante detectado en arqueo de ${box.name}`,
          },
          {
            id: `jl-${entryId}-2`,
            accountCode: '4.2.01.02',
            accountName: '4.2.01.02 - Sobrantes en Arqueo de Caja',
            debit: 0,
            credit: absDiffVES,
            memo: `Sobrante en arqueo del ${dateStr}`,
          },
        ]
      : [
          {
            id: `jl-${entryId}-1`,
            accountCode: '6.1.01.22',
            accountName: '6.1.01.22 - Faltantes y Diferencias en Arqueo de Caja',
            debit: absDiffVES,
            credit: 0,
            memo: `Faltante detectado en arqueo de ${box.name} (${countRecord.responsibleName || 'Cajero'})`,
          },
          {
            id: `jl-${entryId}-2`,
            accountCode: box.accountCode,
            accountName: cashLabel,
            debit: 0,
            credit: absDiffVES,
            memo: `Ajuste contable a saldo real contado en ${box.name}`,
          },
        ];

    const entry: JournalEntry = {
      id: entryId,
      companyId: company.id,
      entryNumber: nextEntryNumber,
      date: dateStr,
      description: `Ajuste por ${isSurplus ? 'Sobrante' : 'Faltante'} en Arqueo de Caja (${box.name})`,
      referenceDoc: `ARQUEO-${dateStr}`,
      lines,
      currencyOrigin: countRecord.currency,
      amountVES: absDiffVES,
      amountUSD: absDiffUSD,
      bcvRate: rate,
      bcvRateDate: rateLookup.hasRate ? dateStr : undefined,
      bcvRateSource: rateLookup.hasRate ? rateLookup.source : 'AUTO',
      createdAt: new Date().toISOString(),
    };
    this.saveJournalEntry(entry);

    const movement: CashMovement = {
      id: `cm-arq-${Date.now().toString(36)}`,
      companyId: company.id,
      cashBoxId: box.id,
      date: dateStr,
      type: isSurplus ? 'ingreso' : 'egreso',
      concept: `Ajuste por ${isSurplus ? 'Sobrante' : 'Faltante'} en Arqueo de Caja (${dateStr})`,
      amount: absDiffInBoxCurrency,
      currency: countRecord.currency,
      amountVES: absDiffVES,
      amountUSD: absDiffUSD,
      bcvRateUsed: rate,
      bcvRateDate: dateStr,
      supportType: 'otro',
      supportReference: `ARQ-${dateStr}`,
      counterpartyName: countRecord.responsibleName || box.custodianName || 'Cajero',
      counterpartAccountCode: isSurplus ? '4.2.01.02' : '6.1.01.22',
      counterpartAccountName: isSurplus
        ? '4.2.01.02 - Sobrantes en Arqueo de Caja'
        : '6.1.01.22 - Faltantes y Diferencias en Arqueo de Caja',
      journalEntryId: entry.id,
      notes: countRecord.notes,
      createdAt: new Date().toISOString(),
    };
    this.saveCashMovement(movement);

    const updatedCount: CashCountRecord = {
      ...countRecord,
      adjustmentJournalEntryId: entry.id,
      updatedAt: new Date().toISOString(),
    };
    this.saveCashCount(updatedCount);

    return { entry, movement, updatedCount };
  },

  // ==========================================
  // MÓDULO DE CONTABILIDAD DE PRODUCCIÓN
  // ==========================================
  getProductionOrders(companyId?: string): ProductionOrder[] {
    const sampleDeleted = localStorage.getItem(STORAGE_KEYS.SAMPLE_DATA_DELETED) === 'true';
    const list = loadFromStorage<ProductionOrder[]>(
      STORAGE_KEYS.PRODUCTION_ORDERS,
      sampleDeleted ? [] : SEED_PRODUCTION_ORDERS
    );
    const sorted = [...list].sort(
      (a, b) =>
        (b.startDate || '').localeCompare(a.startDate || '') ||
        (b.createdAt || '').localeCompare(a.createdAt || '')
    );
    if (!companyId) return sorted;
    return sorted.filter((po) => po.companyId === companyId);
  },

  saveProductionOrder(order: ProductionOrder): ProductionOrder {
    const list = this.getProductionOrders();
    const now = new Date().toISOString();
    const clean: ProductionOrder = {
      ...order,
      updatedAt: now,
      createdAt: order.createdAt || now,
    };
    const idx = list.findIndex((po) => po.id === clean.id);
    if (idx >= 0) {
      list[idx] = clean;
    } else {
      list.unshift(clean);
    }
    saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, list);
    return clean;
  },

  deleteProductionOrder(id: string): void {
    const list = this.getProductionOrders().filter((po) => po.id !== id);
    saveToStorage(STORAGE_KEYS.PRODUCTION_ORDERS, list);
  },
};

export function calculateObligationEstimates(params: LaborMunicipalParams) {
  const {
    hasEmployees,
    minUrbanSalaryVES,
    monthlyPayrollBaseVES,
    quarterlyPayrollBaseVES = monthlyPayrollBaseVES * 3,
    employeesCount,
    ivssRiskClass,
    ivssWorkerRate,
    ivssCapSalaries,
    paroForzosoWorkerRate,
    paroForzosoEmployerRate,
    paroForzosoCapSalaries,
    faovWorkerRate,
    faovEmployerRate,
    incesEmployerRate,
    municipalityActivityRate,
    municipalityGrossIncomeEstimateVES,
  } = params;

  if (!hasEmployees || employeesCount <= 0) {
    return {
      ivssTotalVES: 0,
      ivssWorkerVES: 0,
      ivssEmployerVES: 0,
      paroForzosoTotalVES: 0,
      faovTotalVES: 0,
      incesTotalVES: 0,
      alcaldiaVES: Math.round(((municipalityGrossIncomeEstimateVES * municipalityActivityRate) / 100) * 100) / 100,
    };
  }

  const averageWorkerSalary = monthlyPayrollBaseVES / Math.max(1, employeesCount);

  // IVSS: 4% trabajador, 9/10/11% patrono. Tope: 5 SMU por trabajador
  const ivssCappedSalary = Math.min(averageWorkerSalary, ivssCapSalaries * minUrbanSalaryVES);
  const ivssEmployerRate = ivssRiskClass === 1 ? 9 : ivssRiskClass === 2 ? 10 : 11;
  const ivssWorkerVES = ivssCappedSalary * (ivssWorkerRate / 100) * employeesCount;
  const ivssEmployerVES = ivssCappedSalary * (ivssEmployerRate / 100) * employeesCount;
  const ivssTotalVES = ivssWorkerVES + ivssEmployerVES;

  // Paro Forzoso: 0.5% trabajador, 2% patrono. Tope: 10 SMU
  const pfCappedSalary = Math.min(averageWorkerSalary, paroForzosoCapSalaries * minUrbanSalaryVES);
  const pfWorker = pfCappedSalary * (paroForzosoWorkerRate / 100) * employeesCount;
  const pfEmployer = pfCappedSalary * (paroForzosoEmployerRate / 100) * employeesCount;
  const paroForzosoTotalVES = pfWorker + pfEmployer;

  // FAOV: 1% trabajador + 2% patrono = 3% de la nómina
  const faovTotalVES = monthlyPayrollBaseVES * ((faovWorkerRate + faovEmployerRate) / 100);

  // INCES: 2% trimestral patronal
  const incesTotalVES = quarterlyPayrollBaseVES * (incesEmployerRate / 100);

  // Alcaldía: alícuota sobre ingresos brutos
  const alcaldiaVES = (municipalityGrossIncomeEstimateVES * municipalityActivityRate) / 100;

  return {
    ivssTotalVES: Math.round(ivssTotalVES * 100) / 100,
    ivssWorkerVES: Math.round(ivssWorkerVES * 100) / 100,
    ivssEmployerVES: Math.round(ivssEmployerVES * 100) / 100,
    paroForzosoTotalVES: Math.round(paroForzosoTotalVES * 100) / 100,
    faovTotalVES: Math.round(faovTotalVES * 100) / 100,
    incesTotalVES: Math.round(incesTotalVES * 100) / 100,
    alcaldiaVES: Math.round(alcaldiaVES * 100) / 100,
  };
}

// Initialize once when module loads
StorageService.init();
