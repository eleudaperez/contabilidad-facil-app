/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AccountCatalogItem, Company } from '../types/accounting';

export const standardChartOfAccounts: AccountCatalogItem[] = [
  // 1. ACTIVO
  { code: '1', name: 'ACTIVO', type: 'ACTIVO', subType: 'GRUPO', level: 1, isActive: true },
  { code: '1.1', name: 'Activo Corriente', type: 'ACTIVO', subType: 'SUBGRUPO', level: 2, parentCode: '1', isActive: true },
  { code: '1.1.01', name: 'Efectivo y Equivalentes de Efectivo', type: 'ACTIVO', subType: 'RUBRO', level: 3, parentCode: '1.1', isActive: true },
  { code: '1.1.01.01', name: 'Caja Principal (Moneda Nacional)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.02', name: 'Caja Chica', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.03', name: 'Banco Banesco Cuenta Corriente', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.04', name: 'Banco de Venezuela Cuenta Corriente', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.05', name: 'Banco Mercantil Cuenta Corriente', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.06', name: 'Bancos Custodia Divisas (Cuentas Convenio 20)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },
  { code: '1.1.01.07', name: 'Caja en Divisas (USD Efectivo)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.01', isActive: true },

  { code: '1.1.02', name: 'Cuentas y Documentos por Cobrar', type: 'ACTIVO', subType: 'RUBRO', level: 3, parentCode: '1.1', isActive: true },
  { code: '1.1.02.01', name: 'Cuentas por Cobrar Comerciales (Clientes)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.02', isActive: true },
  { code: '1.1.02.02', name: 'Anticipos a Proveedores', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.02', isActive: true },
  { code: '1.1.02.03', name: 'Cuentas por Cobrar Accionistas / Empleados', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.02', isActive: true },

  { code: '1.1.03', name: 'Inventarios de Mercancías', type: 'ACTIVO', subType: 'RUBRO', level: 3, parentCode: '1.1', isActive: true },
  { code: '1.1.03.01', name: 'Inventario de Mercancía para la Venta (CPP)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.03', isActive: true },
  { code: '1.1.03.02', name: 'Mercancía en Tránsito', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.03', isActive: true },
  { code: '1.1.03.05', name: 'Inventario de Materias Primas', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.03', isActive: true },
  { code: '1.1.03.06', name: 'Inventario de Productos en Proceso', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.03', isActive: true },
  { code: '1.1.03.07', name: 'Inventario de Productos Terminados', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.03', isActive: true },

  { code: '1.1.04', name: 'Créditos Fiscales y Pagos Anticipados', type: 'ACTIVO', subType: 'RUBRO', level: 3, parentCode: '1.1', isActive: true },
  { code: '1.1.04.01', name: 'Crédito Fiscal IVA (16% General)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },
  { code: '1.1.04.02', name: 'Crédito Fiscal IVA (8% Reducida)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },
  { code: '1.1.04.03', name: 'Crédito Fiscal IVA (31% Adicional)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },
  { code: '1.1.04.04', name: 'Retención de IVA Soportada (Comprobantes Recibidos)', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },
  { code: '1.1.04.05', name: 'Excedente de Crédito Fiscal Meses Anteriores', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },
  { code: '1.1.04.06', name: 'Anticipos de ISLR Pagados', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.1.04', isActive: true },

  { code: '1.2', name: 'Activo No Corriente', type: 'ACTIVO', subType: 'SUBGRUPO', level: 2, parentCode: '1', isActive: true },
  { code: '1.2.01', name: 'Propiedad, Planta y Equipos', type: 'ACTIVO', subType: 'RUBRO', level: 3, parentCode: '1.2', isActive: true },
  { code: '1.2.01.01', name: 'Equipos de Computación y Sistemas', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.2.01', isActive: true },
  { code: '1.2.01.02', name: 'Mobiliario y Enseres de Oficina', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.2.01', isActive: true },
  { code: '1.2.01.03', name: 'Vehículos de Reparto', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.2.01', isActive: true },
  { code: '1.2.01.99', name: 'Depreciación Acumulada Propiedad Planta y Equipos', type: 'ACTIVO', subType: 'CUENTA', level: 4, parentCode: '1.2.01', isActive: true },

  // 2. PASIVO
  { code: '2', name: 'PASIVO', type: 'PASIVO', subType: 'GRUPO', level: 1, isActive: true },
  { code: '2.1', name: 'Pasivo Corriente', type: 'PASIVO', subType: 'SUBGRUPO', level: 2, parentCode: '2', isActive: true },
  { code: '2.1.01', name: 'Cuentas y Documentos por Pagar', type: 'PASIVO', subType: 'RUBRO', level: 3, parentCode: '2.1', isActive: true },
  { code: '2.1.01.01', name: 'Cuentas por Pagar Comerciales (Proveedores)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.01', isActive: true },
  { code: '2.1.01.02', name: 'Anticipos Recibidos de Clientes', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.01', isActive: true },

  { code: '2.1.02', name: 'Obligaciones Laborales', type: 'PASIVO', subType: 'RUBRO', level: 3, parentCode: '2.1', isActive: true },
  { code: '2.1.02.01', name: 'Sueldos y Salarios por Pagar', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.02', isActive: true },
  { code: '2.1.02.02', name: 'Prestaciones Sociales Acumuladas', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.02', isActive: true },
  { code: '2.1.02.03', name: 'Aportes Patronales por Pagar (IVSS, FAOV, INCES)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.02', isActive: true },

  { code: '2.1.03', name: 'Obligaciones Tributarias SENIAT', type: 'PASIVO', subType: 'RUBRO', level: 3, parentCode: '2.1', isActive: true },
  { code: '2.1.03.01', name: 'Débito Fiscal IVA (16% General)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.02', name: 'Débito Fiscal IVA (8% Reducida)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.03', name: 'Débito Fiscal IVA (31% Adicional)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.04', name: 'Retenciones de IVA por Enterar al SENIAT', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.05', name: 'Retenciones de ISLR por Enterar', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.06', name: 'IGTF por Enterar (3% Divisas)', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.07', name: 'Impuesto sobre la Renta (ISLR) por Pagar', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },
  { code: '2.1.03.08', name: 'Impuestos Municipales por Pagar', type: 'PASIVO', subType: 'CUENTA', level: 4, parentCode: '2.1.03', isActive: true },

  // 3. PATRIMONIO
  { code: '3', name: 'PATRIMONIO', type: 'PATRIMONIO', subType: 'GRUPO', level: 1, isActive: true },
  { code: '3.1', name: 'Capital y Reservas', type: 'PATRIMONIO', subType: 'SUBGRUPO', level: 2, parentCode: '3', isActive: true },
  { code: '3.1.01.01', name: 'Capital Social Suscrito y Pagado', type: 'PATRIMONIO', subType: 'CUENTA', level: 4, parentCode: '3.1', isActive: true },
  { code: '3.1.02.01', name: 'Reserva Legal (5% Código de Comercio)', type: 'PATRIMONIO', subType: 'CUENTA', level: 4, parentCode: '3.1', isActive: true },
  { code: '3.1.03.01', name: 'Utilidades Retenidas / Acumuladas', type: 'PATRIMONIO', subType: 'CUENTA', level: 4, parentCode: '3.1', isActive: true },
  { code: '3.1.04.01', name: 'Utilidad o Pérdida del Ejercicio en Curso', type: 'PATRIMONIO', subType: 'CUENTA', level: 4, parentCode: '3.1', isActive: true },

  // 4. INGRESOS
  { code: '4', name: 'INGRESOS', type: 'INGRESOS', subType: 'GRUPO', level: 1, isActive: true },
  { code: '4.1', name: 'Ingresos Operacionales', type: 'INGRESOS', subType: 'SUBGRUPO', level: 2, parentCode: '4', isActive: true },
  { code: '4.1.01', name: 'Ventas y Prestación de Servicios', type: 'INGRESOS', subType: 'RUBRO', level: 3, parentCode: '4.1', isActive: true },
  { code: '4.1.01.01', name: 'Ventas de Mercancías Gravadas (16%)', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.1.01', isActive: true },
  { code: '4.1.01.02', name: 'Ventas de Mercancías Exentas / Exoneradas', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.1.01', isActive: true },
  { code: '4.1.01.03', name: 'Ingresos por Prestación de Servicios', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.1.01', isActive: true },
  { code: '4.1.01.04', name: 'Descuentos y Devoluciones en Ventas', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.1.01', isActive: true },
  { code: '4.2', name: 'Ingresos No Operacionales', type: 'INGRESOS', subType: 'SUBGRUPO', level: 2, parentCode: '4', isActive: true },
  { code: '4.2.01.01', name: 'Diferencial Cambiario a Favor (Ganancia en Cambio)', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.2', isActive: true },
  { code: '4.2.01.02', name: 'Sobrantes en Arqueo de Caja', type: 'INGRESOS', subType: 'CUENTA', level: 4, parentCode: '4.2', isActive: true },

  // 5. COSTO DE VENTAS
  { code: '5', name: 'COSTOS', type: 'COSTOS', subType: 'GRUPO', level: 1, isActive: true },
  { code: '5.1', name: 'Costo Operacional', type: 'COSTOS', subType: 'SUBGRUPO', level: 2, parentCode: '5', isActive: true },
  { code: '5.1.01', name: 'Costos Directos de Venta y Producción', type: 'COSTOS', subType: 'RUBRO', level: 3, parentCode: '5.1', isActive: true },
  { code: '5.1.01.01', name: 'Costo de Mercancía Vendida', type: 'COSTOS', subType: 'CUENTA', level: 4, parentCode: '5.1.01', isActive: true },
  { code: '5.1.01.02', name: 'Fletes y Acarreos en Compras', type: 'COSTOS', subType: 'CUENTA', level: 4, parentCode: '5.1.01', isActive: true },
  { code: '5.1.01.06', name: 'Materia Prima Directa Consumida', type: 'COSTOS', subType: 'CUENTA', level: 4, parentCode: '5.1.01', isActive: true },
  { code: '5.1.01.07', name: 'Mano de Obra Directa en Planta', type: 'COSTOS', subType: 'CUENTA', level: 4, parentCode: '5.1.01', isActive: true },
  { code: '5.1.01.08', name: 'Costos Indirectos de Fabricación (CIF)', type: 'COSTOS', subType: 'CUENTA', level: 4, parentCode: '5.1.01', isActive: true },

  // 6. GASTOS OPERATIVOS
  { code: '6', name: 'GASTOS', type: 'GASTOS', subType: 'GRUPO', level: 1, isActive: true },
  { code: '6.1', name: 'Gastos de Administración y Operación', type: 'GASTOS', subType: 'SUBGRUPO', level: 2, parentCode: '6', isActive: true },
  { code: '6.1.01', name: 'Gastos Operacionales Generales', type: 'GASTOS', subType: 'RUBRO', level: 3, parentCode: '6.1', isActive: true },
  { code: '6.1.01.01', name: 'Gastos de Personal (Sueldos y Bonos)', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.02', name: 'Alquiler de Local Comercial / Oficina', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.03', name: 'Servicios Públicos (Electricidad, Agua, Internet)', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.04', name: 'Honorarios Profesionales y Contables', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.05', name: 'Artículos de Oficina y Limpieza', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.06', name: 'Comisiones Bancarias y Puntos de Venta', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.07', name: 'Gasto por IGTF Bancario y Comercial', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.08', name: 'Diferencial Cambiario en Contra (Pérdida en Cambio)', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.09', name: 'Gastos de Depreciación', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
  { code: '6.1.01.22', name: 'Faltantes y Diferencias en Arqueo de Caja', type: 'GASTOS', subType: 'CUENTA', level: 4, parentCode: '6.1.01', isActive: true },
];

/**
 * Builds the initial tailored chart of accounts based on the company's business type.
 */
export function generateInitialChartOfAccounts(
  businessType: Company['businessType'],
  companyId?: string
): AccountCatalogItem[] {
  // Start with cloned standard list
  const baseList: AccountCatalogItem[] = standardChartOfAccounts.map((a) => ({
    ...a,
    isActive: a.isActive ?? true,
    companyId: companyId,
  }));

  const specialized: AccountCatalogItem[] = [];

  switch (businessType) {
    case 'Alimentos':
      specialized.push(
        {
          code: '1.1.03.03',
          name: 'Inventario de Alimentos y Perecederos',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Alimentos refrigerados, secos y productos de consumo perecedero',
        },
        {
          code: '1.1.03.04',
          name: 'Materiales de Empaque y Envases Sanitarios',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Bolsas térmicas, bandejas, envases y sellos de salubridad',
        },
        {
          code: '5.1.01.03',
          name: 'Costos de Cadena de Frío y Conservación de Alimentos',
          type: 'COSTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '5.1.01',
          isActive: true,
          companyId,
          notes: 'Energía directa y refrigerantes para cámaras y cavas',
        },
        {
          code: '6.1.01.10',
          name: 'Merma de Inventario y Pérdidas de Perecederos',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Desperdicio inevitable, vencimiento y roturas de alimentos',
        },
        {
          code: '6.1.01.11',
          name: 'Mantenimiento de Cavas y Equipos de Frío',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Cargas de gas, filtros y servicio técnico de refrigeración',
        },
        {
          code: '6.1.01.12',
          name: 'Permisos Sanitarios, Fumigación y Análisis Microbiológicos',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Control de plagas, certificados de manipulación y sanidad',
        }
      );
      break;

    case 'Servicios':
      specialized.push(
        {
          code: '4.1.01.05',
          name: 'Honorarios Profesionales Facturados',
          type: 'INGRESOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '4.1.01',
          isActive: true,
          companyId,
          notes: 'Cobro por servicios técnicos, asesorías y consultorías',
        },
        {
          code: '5.1.01.05',
          name: 'Costos Directos de Especialistas y Subcontratistas',
          type: 'COSTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '5.1.01',
          isActive: true,
          companyId,
          notes: 'Pagos directos a técnicos o consultores asignados a proyectos',
        },
        {
          code: '6.1.01.15',
          name: 'Suscripciones y Licencias de Software Profesional',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Herramientas SaaS, nube, firmas electrónicas y plataformas',
        }
      );
      break;

    case 'Manufactura':
      specialized.push(
        {
          code: '1.1.03.05',
          name: 'Inventario de Materias Primas',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Materiales base para transformación industrial',
        },
        {
          code: '1.1.03.06',
          name: 'Inventario de Productos en Proceso',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Lotes en línea de producción',
        },
        {
          code: '1.1.03.07',
          name: 'Inventario de Productos Terminados',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Bienes fabricados listos para distribución',
        },
        {
          code: '5.1.01.06',
          name: 'Materia Prima Directa Consumida',
          type: 'COSTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '5.1.01',
          isActive: true,
          companyId,
        },
        {
          code: '5.1.01.07',
          name: 'Mano de Obra Directa en Planta',
          type: 'COSTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '5.1.01',
          isActive: true,
          companyId,
        },
        {
          code: '5.1.01.08',
          name: 'Costos Indirectos de Fabricación (CIF)',
          type: 'COSTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '5.1.01',
          isActive: true,
          companyId,
        },
        {
          code: '6.1.01.18',
          name: 'Mantenimiento Preventivo de Maquinarias de Planta',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
        }
      );
      break;

    case 'Farmacia/Salud':
      specialized.push(
        {
          code: '1.1.03.08',
          name: 'Inventario de Medicamentos (Exentos de IVA)',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
          notes: 'Fármacos esenciales y productos terapéuticos exentos',
        },
        {
          code: '1.1.03.09',
          name: 'Material Médico-Quirúrgico y Descartables',
          type: 'ACTIVO',
          subType: 'CUENTA',
          level: 4,
          parentCode: '1.1.03',
          isActive: true,
          companyId,
        },
        {
          code: '6.1.01.20',
          name: 'Merma por Vencimiento de Fármacos y Descarte',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Medicamentos retirados por caducidad o deterioro',
        },
        {
          code: '6.1.01.21',
          name: 'Regencia Farmacéutica y Permisos Sanitarios',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
        }
      );
      break;

    case 'Comercial':
    default:
      specialized.push(
        {
          code: '6.1.01.16',
          name: 'Comisiones a Vendedores y Fuerza de Ventas',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
          notes: 'Incentivos y porcentajes por volumen de ventas',
        },
        {
          code: '6.1.01.17',
          name: 'Publicidad, Promoción y Redes Sociales',
          type: 'GASTOS',
          subType: 'CUENTA',
          level: 4,
          parentCode: '6.1.01',
          isActive: true,
          companyId,
        }
      );
      break;
  }

  // Merge & deduplicate by code, sorting numerically
  const byCode = new Map<string, AccountCatalogItem>();
  [...baseList, ...specialized].forEach((acc) => {
    byCode.set(acc.code, acc);
  });
  return Array.from(byCode.values()).sort((a, b) =>
    a.code.localeCompare(b.code, undefined, { numeric: true })
  );
}
