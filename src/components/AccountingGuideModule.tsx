/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  FolderTree,
  Landmark,
  Activity,
  Users,
  Scale,
  Split,
  Search,
  ArrowRight,
  Calendar,
  FileCheck2,
  Receipt,
  ShieldAlert,
  HelpCircle,
  Globe,
  FileText,
  CheckCircle2,
  ArrowLeftRight,
  Percent,
  Calculator,
  FileSpreadsheet,
  AlertTriangle,
  Factory,
  Scissors,
  ChefHat,
  TrendingUp,
} from 'lucide-react';
import { AppModuleId } from '../config/plansConfig';

interface AccountingConceptCard {
  id: string;
  title: string;
  subtitle: string;
  whatIs: string;
  whyUseful: string;
  dailyExample: string;
  targetModule: AppModuleId;
  targetLabel: string;
  icon: React.FC<{ className?: string }>;
}

interface SeniatPracticeCard {
  id: string;
  title: string;
  topic: string;
  summary: string;
  howSystemHelps: string;
  practicalTip: string;
  targetModule: AppModuleId;
  targetLabel: string;
}

interface DeclarationStep {
  title: string;
  detail: string;
}

interface DeclarationGuideItem {
  id: 'iva' | 'islr' | 'retenciones';
  badge: string;
  title: string;
  subtitle: string;
  whatIsAndWhy: string;
  whyOrganized: string;
  whatItNeeds: string[];
  howToFillSteps: DeclarationStep[];
  demoNote: string;
  primaryTarget: AppModuleId;
  primaryLabel: string;
  secondaryTarget: AppModuleId;
  secondaryLabel: string;
  icon: React.FC<{ className?: string }>;
}

interface RetentionRelationRow {
  criterion: string;
  ivaRetention: string;
  islrRetention: string;
}

interface Props {
  onNavigate: (module: AppModuleId) => void;
}

const ACCOUNTING_CONCEPTS: AccountingConceptCard[] = [
  {
    id: 'libro-diario',
    title: 'Libro Diario',
    subtitle: 'Registro cronológico · Día a día',
    whatIs:
      'Es el cuaderno ordenado por fecha donde queda anotado cada movimiento económico del negocio: cada venta, compra, pago o cobro, indicando de dónde salió el dinero y en qué se usó.',
    whyUseful:
      'Evita que olvides pagos o cobros realizados días atrás y crea una huella clara que cuadra automáticamente tus cuentas (lo que entra equivale a lo que sale).',
    dailyExample:
      'Si pagas Bs. 4.500 de electricidad por transferencia bancaria, el Libro Diario registra que aumentó el gasto de electricidad y disminuyó el saldo de tu cuenta en el banco por el mismo monto.',
    targetModule: 'diario_mayor',
    targetLabel: 'Abrir Libro Diario',
    icon: BookOpen,
  },
  {
    id: 'libro-mayor',
    title: 'Libro Mayor',
    subtitle: 'Resumen por cuenta · Saldos individuales',
    whatIs:
      'Mientras el Libro Diario ordena todo por fecha, el Libro Mayor agrupa los movimientos por cada cuenta por separado (por ejemplo, solo Banco Banesco, solo Ventas o solo Alquiler) para ver cuánto acumula cada una.',
    whyUseful:
      'Te permite saber en segundos cuánto dinero deberías tener en un banco específico, cuánto te deben tus clientes o cuánto llevas gastado en servicios en el mes.',
    dailyExample:
      'Es como abrir una carpeta distinta para cada cuenta: abres la carpeta "Banco Banesco" y ves todos los depósitos y retiros de ese banco con su saldo final.',
    targetModule: 'diario_mayor',
    targetLabel: 'Ver Libro Mayor',
    icon: FileText,
  },
  {
    id: 'plan-cuentas',
    title: 'Plan de Cuentas',
    subtitle: 'Catálogo ordenado · Estructura del negocio',
    whatIs:
      'Es la lista organizada de todas las categorías (cuentas) que usa tu negocio para clasificar su dinero: lo que tiene (Activos), lo que debe (Pasivos), su capital (Patrimonio), lo que vende (Ingresos) y lo que gasta (Costos y Gastos).',
    whyUseful:
      'Mantiene ordenados todos tus reportes. Si clasificas cada movimiento en la cuenta correcta desde el inicio, los estados financieros salen claros y sin mezclar cosas distintas.',
    dailyExample:
      'Como los pasillos de un supermercado: los granos van en un pasillo y la limpieza en otro. En tu negocio, el alquiler va en su cuenta y la compra de mercancía para vender va en inventario.',
    targetModule: 'plan_cuentas',
    targetLabel: 'Ver Plan de Cuentas',
    icon: FolderTree,
  },
  {
    id: 'conciliacion-bancaria',
    title: 'Conciliación Bancaria',
    subtitle: 'Cruce banco vs. sistema · Control de efectivo',
    whatIs:
      'Es comparar línea por línea el estado de cuenta que descargas de tu banco con los movimientos que registraste en el sistema, para confirmar que coinciden.',
    whyUseful:
      'Descubre rápidamente comisiones bancarias que no habías anotado, transferencias de clientes por identificar, pagos duplicados o errores de monto antes de cerrar el mes.',
    dailyExample:
      'Tu sistema dice que hay Bs. 28.000 en el banco, pero el estado de cuenta muestra Bs. 27.650. Al conciliar detectas Bs. 350 en comisiones de punto de venta que faltaban por registrar.',
    targetModule: 'conciliacion',
    targetLabel: 'Ir a Conciliación Bancaria',
    icon: Landmark,
  },
  {
    id: 'flujo-caja',
    title: 'Flujo de Caja',
    subtitle: 'Entradas y salidas reales · Liquidez',
    whatIs:
      'Muestra el dinero real que entró y salió en efectivo y bancos durante un período, separando las operaciones del negocio, compras de equipos y préstamos o aportes.',
    whyUseful:
      'Un negocio puede tener ventas altas a crédito y aun así quedarse sin efectivo para pagar la quincena. El Flujo de Caja te muestra con claridad si tendrás liquidez disponible.',
    dailyExample:
      'Vendiste mercancía por $2.000 a crédito a 30 días, pero hoy debes pagar $600 de alquiler. El Flujo de Caja te ayuda a ver cuánto dinero disponible hay hoy en caja y bancos.',
    targetModule: 'flujo_efectivo',
    targetLabel: 'Abrir Flujo de Efectivo',
    icon: Activity,
  },
  {
    id: 'nomina-prestaciones',
    title: 'Nómina y Prestaciones',
    subtitle: 'Gestión laboral · LOTTT al día',
    whatIs:
      'Es el cálculo periódico de los sueldos, bonos, deducciones legales (IVSS, FAOV, RPE) de tus trabajadores, más el ahorro obligatorio por antigüedad llamado Prestaciones Sociales.',
    whyUseful:
      'Evita sorpresas financieras cuando un trabajador solicita un anticipo o termina su relación laboral, y te deja listos los recibos de pago exigidos por la ley.',
    dailyExample:
      'Cada quincena el sistema calcula cuánto depositar al trabajador, cuánto se retiene para seguro social y cuánto se aparta trimestralmente para sus prestaciones.',
    targetModule: 'nomina',
    targetLabel: 'Abrir Nómina y Prestaciones',
    icon: Users,
  },
  {
    id: 'cierre-reportes',
    title: 'Cierre y Reportes',
    subtitle: 'Resultados del período · Toma de decisiones',
    whatIs:
      'Es revisar al final del mes que todo esté cuadrado para emitir dos fotografías clave: el Estado de Resultados (si ganaste o perdiste) y el Balance General (qué tienes y qué debes).',
    whyUseful:
      'Te dice si el negocio es rentable de verdad, qué gastos están subiendo demasiado y te permite entregar información ordenada a socios, bancos o tu contador.',
    dailyExample:
      'Al cerrar octubre ves que vendiste $8.500, la mercancía costó $5.100 y gastaste $1.900 en alquiler y servicios: tu ganancia real del mes antes de impuestos fue de $1.500.',
    targetModule: 'estados_financieros',
    targetLabel: 'Ver Estados Financieros',
    icon: Scale,
  },
  {
    id: 'prorrateo-gastos',
    title: 'Prorrateo de Gastos y Costos',
    subtitle: 'Reparto proporcional · Áreas y sucursales',
    whatIs:
      'Es dividir un gasto o costo único que beneficia a varias áreas, productos o sucursales, repartiéndolo de forma justa según un porcentaje, un monto fijo o un peso (como m² o ventas).',
    whyUseful:
      'Evita cargar todo un gasto compartido a una sola área y te deja saber qué sucursal o línea de productos rinde más dinero después de asumir su parte real de los costos.',
    dailyExample:
      'Pagas un flete de $300 por traer 600 unidades para tres líneas distintas (300, 180 y 120 unidades). El prorrateo asigna $150, $90 y $60 respectivamente de forma automática.',
    targetModule: 'prorrateo',
    targetLabel: 'Abrir Módulo de Prorrateo',
    icon: Split,
  },
  {
    id: 'contabilidad-produccion',
    title: 'Contabilidad de Producción y Costos',
    subtitle: 'MPD + MOD + CIF · Costo unitario de fabricación',
    whatIs:
      'Es el control de cuánto cuesta realmente fabricar, transformar o ensamblar un lote de productos, sumando Materia Prima Directa (MPD), Mano de Obra Directa (MOD) y Costos Indirectos de Fabricación (CIF como electricidad, alquiler de taller o mantenimiento).',
    whyUseful:
      'Te dice el costo unitario exacto de cada unidad fabricada para fijar precios sin vender a pérdida, controlar mermas y separar lo que aún está en fábrica (Producto en Proceso) de lo listo para vender (Producto Terminado).',
    dailyExample:
      'Si fabricas 100 camisas con Bs. 60.000 en telas (MPD), Bs. 25.000 en costura (MOD) y Bs. 15.000 de electricidad/alquiler prorrateado (CIF), el lote cuesta Bs. 100.000 y cada camisa Bs. 1.000.',
    targetModule: 'produccion',
    targetLabel: 'Abrir Contabilidad de Producción',
    icon: Factory,
  },
];

const DECLARATION_GUIDES: DeclarationGuideItem[] = [
  {
    id: 'iva',
    badge: 'Forma 30 · Mensual o Quincenal según categoría',
    title: 'Declaración de IVA (Impuesto al Valor Agregado)',
    subtitle: 'Cruce entre el IVA cobrado en ventas y el IVA pagado en compras',
    whatIsAndWhy:
      'Es el reporte periódico donde informas al SENIAT cuánto IVA cobraste a tus clientes al vender (Débito Fiscal) y cuánto IVA pagaste a tus proveedores en compras y gastos necesarios del negocio (Crédito Fiscal). Su propósito es entregar al Estado únicamente la diferencia neta recaudada o registrar el saldo a favor cuando tus compras gravadas superaron tus ventas.',
    whyOrganized:
      'Llevarla ordenada evita pagar impuestos de más por olvidar facturas de compra, previene multas por diferencias entre libros y portal, y protege tu excedente de crédito fiscal para meses futuros.',
    whatItNeeds: [
      'Identificación del período fiscal exacto, RIF del contribuyente y condición (Ordinario o Especial).',
      'Libro de Ventas del período: facturas emitidas, notas de débito/crédito, RIF de clientes, bases imponibles por alícuota (16%, 8%, 31%), ventas exentas o no sujetas y total de Débito Fiscal.',
      'Libro de Compras del período: facturas de proveedores legales y vigentes con número de factura, número de control, fecha, RIF, monto exento, base gravada y Crédito Fiscal deducible.',
      'Excedente de Crédito Fiscal del período anterior (si quedó saldo a tu favor en la última Forma 30 presentada).',
      'Comprobantes de retención de IVA recibidos de clientes que son Contribuyentes Especiales (para descontarlos del impuesto a pagar).',
    ],
    howToFillSteps: [
      {
        title: 'Registra y depura tus facturas del período',
        detail:
          'Carga todas tus ventas y compras en "3. Libros Compras & Ventas", verificando fechas, RIF, números de control, notas de crédito/débito y montos exentos vs. gravados.',
      },
      {
        title: 'Valida las retenciones de IVA recibidas',
        detail:
          'Anota en las facturas de venta el monto y número de comprobante de retención de IVA (75% o 100%) que te entregaron tus clientes agentes de retención.',
      },
      {
        title: 'Revisa el borrador automático en la app',
        detail:
          'Ingresa a "11. Cierre & Forma 30 IVA" para visualizar el cálculo preliminar: Total Débitos Fiscales menos Total Créditos Fiscales.',
      },
      {
        title: 'Aplica excedentes anteriores y retenciones soportadas',
        detail:
          'Si tienes Excedente de Crédito Fiscal del mes previo, introdúcelo en el borrador y resta las retenciones de IVA recibidas para obtener el IVA neto a pagar o el nuevo excedente.',
      },
      {
        title: 'Traslada las casillas al portal SENIAT y cierra el mes',
        detail:
          'Con el borrador revisado por tu contador, carga las casillas en la Forma 30 del portal oficial del SENIAT, guarda el certificado/planilla pagada y luego ejecuta el cierre del período.',
      },
    ],
    demoNote:
      'En el Modo Demo ("Inversiones El Ávila, C.A."), ya tienes facturas de compras y ventas cargadas para explorar el cálculo completo de la Forma 30 sin riesgo.',
    primaryTarget: 'declaracion_iva',
    primaryLabel: 'Ir a Cierre & Forma 30 IVA',
    secondaryTarget: 'libros_iva',
    secondaryLabel: 'Revisar Libros de IVA',
    icon: FileSpreadsheet,
  },
  {
    id: 'islr',
    badge: 'Forma DPJ / DPN · Cierre Anual y Estimada',
    title: 'Declaración de ISLR (Impuesto sobre la Renta)',
    subtitle: 'Impuesto sobre la ganancia neta obtenida en el ejercicio fiscal',
    whatIsAndWhy:
      'Es la declaración anual (y estimada cuando corresponde) donde determinas la utilidad o pérdida real de la empresa o persona natural durante su ejercicio económico. Existe para que cada contribuyente aporte sobre su enriquecimiento neto real —no sobre el total bruto vendido— después de restar los costos y gastos normales y necesarios del negocio.',
    whyOrganized:
      'Un expediente anual ordenado te permite deducir legítimamente nómina, alquileres, servicios, depreciación y costos de venta, además de aprovechar las retenciones de ISLR que ya pagaste por adelantado durante el año.',
    whatItNeeds: [
      'Estados Financieros definitivos del ejercicio cerrado: Estado de Resultados (ingresos, costos, gastos) y Balance General cuadrado.',
      'Conciliación Fiscal de la Renta: partidas contables no deducibles (multas, gastos sin soporte legal, provisiones no realizadas) o ingresos exentos/exonerados.',
      'Inventario inicial, compras e inventario final valorizados (costo de ventas sustentado) y relación de nómina/aportes pagados.',
      'Comprobantes de retención de ISLR recibidos de tus clientes (ARC anual emitido por ellos) y anticipos o declaraciones estimadas pagadas durante el año.',
      'Tarifa aplicable según tipo de persona (Tarifa 1 para personas naturales / Tarifa 2 para sociedades) y valor vigente de la Unidad Tributaria (U.T.).',
    ],
    howToFillSteps: [
      {
        title: 'Concilia bancos, inventarios y nómina del ejercicio',
        detail:
          'Verifica que todas las operaciones del año estén asentadas y cuadradas en "2. Libro Diario & Mayor" y que el inventario y la nómina reflejen saldos reales.',
      },
      {
        title: 'Genera los Estados Financieros de cierre',
        detail:
          'Entra a "5-7. Estados Financieros" para revisar tus ingresos totales, costo de ventas, gastos operativos y utilidad contable antes de impuesto.',
      },
      {
        title: 'Reúne los créditos fiscales por retenciones recibidas',
        detail:
          'Recopila las planillas y comprobantes ARC de ISLR que te retuvieron tus clientes durante el año; esos montos se acreditan contra el ISLR determinado.',
      },
      {
        title: 'Realiza la conciliación fiscal con tu CPC',
        detail:
          'Junto a tu Contador Público Colegiado, ajusta la utilidad contable con las partidas fiscales permitidas por la Ley de ISLR para obtener el enriquecimiento neto gravable.',
      },
      {
        title: 'Declara en el portal SENIAT y registra el pasivo o pago',
        detail:
          'Presenta la declaración en línea (DPJ-99026 o DPN según corresponda), registra en el Libro Diario el impuesto causado/pagado y archiva el comprobante oficial.',
      },
    ],
    demoNote:
      'Puedes consultar de inmediato los Estados Financieros de ejemplo de "Inversiones El Ávila, C.A." para ver de dónde salen los ingresos, costos y gastos del ejercicio.',
    primaryTarget: 'estados_financieros',
    primaryLabel: 'Ver Estados Financieros',
    secondaryTarget: 'diario_mayor',
    secondaryLabel: 'Abrir Libro Diario & Mayor',
    icon: Calculator,
  },
  {
    id: 'retenciones',
    badge: 'Agentes de Retención · IVA (Quincenal) & ISLR (Decreto 1.808)',
    title: 'Declaración y Enteramiento de Retenciones (IVA e ISLR)',
    subtitle: 'Anticipo del impuesto retenido al pagar facturas a proveedores',
    whatIsAndWhy:
      'Cuando la ley designa a tu empresa como Agente de Retención, al pagar una factura a un proveedor debes apartar una fracción del IVA (si eres Contribuyente Especial) o un porcentaje de ISLR (según el Decreto 1.808, para todos los agentes pagadores obligados) y entregarlo directamente al SENIAT en nombre de ese proveedor. Existe para asegurar recaudación anticipada y trazabilidad entre quien paga y quien presta el servicio.',
    whyOrganized:
      'El dinero retenido nunca pertenece a la empresa: es un fondo de terceros bajo tu custodia. Declararlo y enterarlo fuera de fecha o sin entregar el comprobante al proveedor genera sanciones severas.',
    whatItNeeds: [
      'Datos completos del proveedor/beneficiario: RIF válido, razón social, tipo de sujeto (Persona Natural Residente/No Residente, Persona Jurídica Domiciliada/No Domiciliada) y domicilio fiscal.',
      'Datos de la factura o pago: fecha de emisión/pago, número de factura, número de control, base imponible y monto del IVA.',
      'Para Retención de IVA: porcentaje oficial aplicable (generalmente 75% o 100% del IVA facturado) y correlativo de 14 dígitos (AAAAMM + 8 dígitos) para el archivo TXT.',
      'Para Retención de ISLR: concepto exacto según Decreto 1.808 (honorarios, servicios, fletes, alquileres, publicidad, etc.), alícuota y sustraendo vigente en PNR cuando la base supere 83,3334 × U.T.',
      'Archivo electrónico requerido (TXT para retenciones de IVA / XML para retenciones de ISLR) y comprobante individual firmado/sellado para entregar al proveedor.',
    ],
    howToFillSteps: [
      {
        title: 'Identifica si aplica retención de IVA, ISLR o ambas',
        detail:
          'Si tu empresa es Contribuyente Especial, calcula retención de IVA al registrar compras en "3. Libros Compras & Ventas". Para servicios sujetos al Decreto 1.808, abre "14. Retenciones ISLR".',
      },
      {
        title: 'Calcula base, porcentaje y sustraendo',
        detail:
          'En "14. Retenciones ISLR", selecciona al proveedor, tipo de persona y concepto; el sistema calcula automáticamente la base, el porcentaje del decreto y el sustraendo según la U.T. configurada.',
      },
      {
        title: 'Emite los comprobantes y el archivo de carga',
        detail:
          'Genera el comprobante individual para el proveedor y descarga el archivo correspondiente (resumen TXT en retenciones de IVA o XML y relación ARC en retenciones de ISLR).',
      },
      {
        title: 'Entera dentro del calendario oficial según tu RIF',
        detail:
          'Consulta "9. Calendario de Obligaciones" para confirmar la fecha límite de tu terminal de RIF, sube el archivo TXT/XML en el portal SENIAT y paga la planilla resultante.',
      },
      {
        title: 'Marca como enterada y concilia el pago bancario',
        detail:
          'Registra la referencia y fecha de pago en la app para rebajar el pasivo ("Retenciones por Enterar") contra la salida de banco en el Libro Diario.',
      },
    ],
    demoNote:
      'En el Modo Demo puedes revisar comprobantes y archivos de retención ya cargados en "Inversiones El Ávila, C.A." tanto en Retenciones ISLR como en el resumen de IVA.',
    primaryTarget: 'retenciones_islr',
    primaryLabel: 'Abrir Retenciones ISLR',
    secondaryTarget: 'obligaciones',
    secondaryLabel: 'Ver Calendario de Vencimientos',
    icon: Percent,
  },
];

const RETENTION_RELATIONSHIP_ROWS: RetentionRelationRow[] = [
  {
    criterion: '¿Sobre qué monto se calcula?',
    ivaRetention:
      'Se calcula sobre el monto del IVA facturado (por lo general 75% o 100% de ese IVA, según corresponda).',
    islrRetention:
      'Se calcula sobre la base imponible (monto sin IVA) del servicio, honorario, flete o alquiler según la tabla del Decreto 1.808.',
  },
  {
    criterion: '¿Cuándo actúas como agente (la practicas al pagar)?',
    ivaRetention:
      'Solo si el SENIAT te designó Contribuyente Especial. Descuentas parte del IVA al pagar al proveedor, generas TXT/comprobante y lo enteras quincenalmente.',
    islrRetention:
      'Aplica a personas jurídicas y pagadores obligados por el Decreto 1.808 aunque no sean Contribuyentes Especiales. Retienes al pagar o abonar en cuenta, declaras por XML y emites comprobante y ARC anual.',
  },
  {
    criterion: '¿Cómo se cruza si un cliente te la practica a ti?',
    ivaRetention:
      'Es un crédito a tu favor en IVA: lo descuentas directamente del IVA por pagar en la Forma 30 del período (o se suma a tu excedente si no alcanza).',
    islrRetention:
      'Es un pago anticipado de tu ISLR anual: lo acreditas al final del ejercicio fiscal en tu declaración de ISLR contra el impuesto anual determinado.',
  },
  {
    criterion: '¿Qué pasa si se confunden o se mezclan?',
    ivaRetention:
      'Una retención de IVA recibida jamás se descuenta en la declaración anual de ISLR ni se compensa contra retenciones practicadas sin soporte formal.',
    islrRetention:
      'Una retención de ISLR recibida nunca se coloca en la Forma 30 de IVA; se resguarda con su comprobante y relación ARC para la declaración anual de renta.',
  },
];

const SENIAT_PRACTICAL_TOPICS: SeniatPracticeCard[] = [
  {
    id: 'seniat-rif',
    title: 'El RIF y tu Categoría de Contribuyente',
    topic: 'Identificación Fiscal · Ordinario vs. Especial',
    summary:
      'El RIF identifica a tu empresa o firma personal ante el SENIAT. Según el volumen de operaciones y designación oficial, puedes ser Contribuyente Ordinario (declaras IVA mensualmente) o Contribuyente Especial (actúas como agente de retención de IVA y declaras en calendarios quincenales).',
    howSystemHelps:
      'Al configurar tu empresa en el sistema indicas tu RIF y si es Contribuyente Especial. Desde ese momento, el calendario fiscal y el cálculo de retenciones se ajustan automáticamente a tu perfil.',
    practicalTip:
      'Verifica siempre que el RIF de tus clientes y proveedores en facturas esté completo y sin errores de dígito antes de registrar el comprobante.',
    targetModule: 'obligaciones',
    targetLabel: 'Ver Calendario de Obligaciones',
  },
  {
    id: 'seniat-iva',
    title: 'IVA y Declaración Periódica (Forma 30)',
    topic: 'Crédito Fiscal · Débito Fiscal · Libros de IVA',
    summary:
      'Cada vez que vendes cobras IVA (Débito Fiscal) y cada vez que compras con factura legal pagas IVA (Crédito Fiscal). Al finalizar el período, restas el IVA pagado en compras del IVA cobrado en ventas para determinar el saldo a declarar en la Forma 30.',
    howSystemHelps:
      'Los Libros de Compras y Ventas consolidan tus facturas y retenciones recibidas, y el módulo de Cierre & Forma 30 muestra un borrador estructurado listo para comparar antes de declarar.',
    practicalTip:
      'Si tus compras superan a tus ventas en un mes, no pierdes ese IVA: se convierte en Excedente de Crédito Fiscal para descontarlo en períodos siguientes.',
    targetModule: 'declaracion_iva',
    targetLabel: 'Ir a Cierre & Forma 30 IVA',
  },
  {
    id: 'seniat-islr',
    title: 'ISLR y Retenciones (Decreto 1.808)',
    topic: 'Impuesto sobre la Renta · Comprobantes ARC / XML',
    summary:
      'El ISLR grava la ganancia anual del negocio. Adicionalmente, cuando contratas ciertos servicios profesionales, fletes, alquileres o publicidad, la ley puede exigir retener un porcentaje del ISLR al proveedor y enterarlo al SENIAT dentro de los plazos establecidos.',
    howSystemHelps:
      'El módulo de Retenciones ISLR calcula base, porcentaje y sustraendo aplicable según Unidad Tributaria configurable, emite comprobantes de retención y organiza los datos para el resumen.',
    practicalTip:
      'Entrega el comprobante de retención al proveedor en el plazo correspondiente y guarda copia de respaldo junto a la factura original.',
    targetModule: 'retenciones_islr',
    targetLabel: 'Abrir Retenciones ISLR',
  },
  {
    id: 'seniat-soportes',
    title: 'Orden de Soportes y Facturación Vigente',
    topic: 'Facturas Legales · Números de Control · Respaldo',
    summary:
      'Toda operación con efecto fiscal debe estar respaldada por factura o documento equivalente válido con fecha, RIF, razón social, número de factura, número de control y detalle de montos exentos y gravados.',
    howSystemHelps:
      'El Centro SENIAT reúne la referencia de providencias vigentes (como la Providencia SNAT/2026/00093 sobre modalidades de facturación), y los respaldos JSON/Excel te permiten conservar historial organizado.',
    practicalTip:
      'Archiva de forma correlativa las facturas anuladas (conservando original y copias) y respalda tus libros mensualmente.',
    targetModule: 'seniat_ref',
    targetLabel: 'Consultar Centro SENIAT',
  },
  {
    id: 'seniat-calendarios',
    title: 'Calendarios y Vencimientos según Terminal de RIF',
    topic: 'Prevención de Sanciones · Alertas Tempranas',
    summary:
      'Los plazos de declaración de IVA, anticipos y retenciones cambian según el último dígito del RIF de la empresa y el calendario oficial publicado cada año por el SENIAT.',
    howSystemHelps:
      'El Calendario de Obligaciones y el panel de alertas te muestran fechas próximas a vencer para IVA, ISLR, aportes parafiscales (IVSS, FAOV, INCES) y tributos municipales.',
    practicalTip:
      'Evita esperar al último día del vencimiento: concilia bancos y cierra tus libros al menos 3 días antes de la fecha límite.',
    targetModule: 'obligaciones',
    targetLabel: 'Revisar Vencimientos',
  },
  {
    id: 'seniat-orden-prorrateo',
    title: 'Orden Diario y Prorrateo de Gastos Compartidos',
    topic: 'Trazabilidad Contable · Centros de Costo',
    summary:
      'Registrar cada factura, recibo y movimiento bancario a diario evita reconstruir meses completos a última hora. Cuando existen facturas globales (como alquiler de galpón compartido, fletes combinados o servicios comunes), el prorrateo deja documentado el criterio exacto de distribución.',
    howSystemHelps:
      'Desde el Módulo de Prorrateo repartes el gasto por %, monto fijo o base numérica y envías el asiento detallado línea por línea al Libro Diario, manteniendo trazabilidad para revisiones internas o auditorías.',
    practicalTip:
      'Conserva el reporte impreso o Excel del prorrateo junto a la factura principal para que cualquier socio o auditor entienda por qué se asignó cada porcentaje.',
    targetModule: 'prorrateo',
    targetLabel: 'Ir al Módulo de Prorrateo',
  },
];

export const AccountingGuideModule: React.FC<Props> = ({ onNavigate }) => {
  const [activeSection, setActiveSection] = useState<
    'all' | 'costos' | 'conceptos' | 'declaraciones' | 'seniat'
  >('all');
  const [searchTerm, setSearchTerm] = useState('');

  const normalizedQuery = searchTerm.trim().toLowerCase();

  const filteredConcepts = useMemo(() => {
    if (!normalizedQuery) return ACCOUNTING_CONCEPTS;
    return ACCOUNTING_CONCEPTS.filter((item) =>
      `${item.title} ${item.subtitle} ${item.whatIs} ${item.whyUseful} ${item.dailyExample}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const filteredDeclarations = useMemo(() => {
    if (!normalizedQuery) return DECLARATION_GUIDES;
    return DECLARATION_GUIDES.filter((item) => {
      const stepsText = item.howToFillSteps.map((s) => `${s.title} ${s.detail}`).join(' ');
      const needsText = item.whatItNeeds.join(' ');
      return `${item.badge} ${item.title} ${item.subtitle} ${item.whatIsAndWhy} ${item.whyOrganized} ${needsText} ${stepsText} ${item.demoNote}`
        .toLowerCase()
        .includes(normalizedQuery);
    });
  }, [normalizedQuery]);

  const showRetentionRelation = useMemo(() => {
    if (!normalizedQuery) return true;
    const relationBlob = [
      'relacion entre retenciones iva e islr errores frecuentes decreto 1808 forma 30 arc xml txt',
      ...RETENTION_RELATIONSHIP_ROWS.map(
        (r) => `${r.criterion} ${r.ivaRetention} ${r.islrRetention}`
      ),
    ]
      .join(' ')
      .toLowerCase();
    return relationBlob.includes(normalizedQuery) || filteredDeclarations.length > 0;
  }, [normalizedQuery, filteredDeclarations.length]);

  const filteredSeniatTopics = useMemo(() => {
    if (!normalizedQuery) return SENIAT_PRACTICAL_TOPICS;
    return SENIAT_PRACTICAL_TOPICS.filter((item) =>
      `${item.title} ${item.topic} ${item.summary} ${item.howSystemHelps} ${item.practicalTip}`
        .toLowerCase()
        .includes(normalizedQuery)
    );
  }, [normalizedQuery]);

  const showCostosSection = useMemo(() => {
    const visibleByTab = activeSection === 'all' || activeSection === 'costos';
    if (!visibleByTab) return false;
    if (!normalizedQuery) return true;
    return 'como calcular costo fabricas costura camisas reposteria tortas artesanales emprendedores materiales trabajo gastos compartidos prorrateo ganancia punto equilibrio precio venta'.includes(
      normalizedQuery
    ) || normalizedQuery.includes('costo') || normalizedQuery.includes('precio') || normalizedQuery.includes('costura') || normalizedQuery.includes('torta');
  }, [activeSection, normalizedQuery]);
  const showConceptsSection = activeSection === 'all' || activeSection === 'conceptos';
  const showDeclarationsSection = activeSection === 'all' || activeSection === 'declaraciones';
  const showSeniatSection = activeSection === 'all' || activeSection === 'seniat';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#12121a] border border-[#2a283d] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-[#252436] pb-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[#d4af37]">
              Educación Financiera, Costos para Emprendedores y Orientación Fiscal
            </div>
            <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#d4af37] shrink-0" />
              <span>Guías Paso a Paso: Costos, Contabilidad, IVA, ISLR y SENIAT</span>
            </h2>
            <p className="text-xs text-gray-300 max-w-3xl">
              Explicaciones claras, sin saber contabilidad previa: aprende a calcular cuánto cuesta lo que fabricas, cómo repartir gastos con Prorrateo y cómo llenar paso a paso IVA, ISLR y Retenciones.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#181724] rounded-xl border border-[#2d2c42]">
            <button
              type="button"
              onClick={() => setActiveSection('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === 'all'
                  ? 'bg-[#d4af37] text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Ver Toda la Guía
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('costos')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === 'costos'
                  ? 'bg-[#d4af37] text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Costo de lo que Fabricas
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('conceptos')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === 'conceptos'
                  ? 'bg-[#d4af37] text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Entiende tu Contabilidad
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('declaraciones')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === 'declaraciones'
                  ? 'bg-[#d4af37] text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              IVA, ISLR y Retenciones
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('seniat')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSection === 'seniat'
                  ? 'bg-[#d4af37] text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Guía Práctica SENIAT
            </button>
          </div>
        </div>

        {/* Live Search + Quick Jumps */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative w-full sm:w-96">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar tema (ej. Forma 30, ISLR, Retenciones, Decreto 1808, RIF)..."
              className="w-full bg-[#0c0c12] border border-[#312f48] focus:border-[#d4af37] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none"
            />
            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-2.5" />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('declaracion_iva')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Forma 30 IVA</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('retenciones_islr')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Receipt className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Retenciones ISLR</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('prorrateo')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-gray-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Split className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Prorrateo</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('produccion')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-amber-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Factory className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Producción</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('seniat_ref')}
              className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-gray-200 font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Centro Legal SENIAT</span>
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 0: CÓMO CALCULAR EL COSTO DE LO QUE FABRICAS */}
      {showCostosSection && (
        <section className="space-y-5">
          <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-[#252436] pb-4">
              <div className="flex items-start gap-3">
                <div className="p-2.5 rounded-xl bg-[#221d10] border border-[#d4af37]/45 text-[#d4af37] shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-amber-300">
                    Para Emprendedores · Sin necesidad de saber contabilidad
                  </div>
                  <h3 className="text-lg font-bold text-white font-serif-cpa">
                    Cómo Calcular el Costo de lo que Fabricas y Fijar tu Precio
                  </h3>
                  <p className="text-xs text-gray-300 mt-0.5 max-w-3xl">
                    Muchos emprendedores solo suman los materiales y luego sienten que el dinero no alcanza. Aquí aprendes la fórmula completa en 4 pasos para nunca vender a pérdida.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('prorrateo')}
                  className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Split className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Ir a Prorrateo</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('produccion')}
                  className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Factory className="w-3.5 h-3.5" />
                  <span>Crear Lote en Producción</span>
                </button>
              </div>
            </div>

            {/* 4 Simple Steps */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                <div className="font-bold text-[#f5de8f]">Paso 1 · Materiales Directos</div>
                <p className="text-gray-300 leading-relaxed">
                  Anota todo lo que se va en el producto: telas, hilos, botones, harina, huevos, frascos, envases o etiquetas.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                <div className="font-bold text-amber-200">Paso 2 · Tu Trabajo y Ayuda</div>
                <p className="text-gray-300 leading-relaxed">
                  Ponle valor a tus horas de costura, cocina o taller (y lo que pagas a ayudantes). ¡Tu tiempo también es un costo!
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                <div className="font-bold text-sky-300">Paso 3 · Gastos Compartidos</div>
                <p className="text-gray-300 leading-relaxed">
                  Luz, gas, internet, bolsas y alquiler se reparten entre tus tandas usando el módulo <strong className="text-white">Prorrateo</strong>.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                <div className="font-bold text-emerald-300">Paso 4 · Costo Unitario y Precio</div>
                <p className="text-gray-300 leading-relaxed">
                  Divide el <strong className="text-white">Costo Total ÷ Unidades</strong> que salieron y suma tu margen de ganancia para fijar tu precio de venta.
                </p>
              </div>
            </div>

            {/* 2 Practical Worked Examples */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {/* Example 1: Costura */}
              <div className="p-4 rounded-xl bg-[#101018] border border-[#2c2a42] space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#222133] pb-2.5">
                  <div className="flex items-center gap-2 font-bold text-[#f5de8f] text-sm">
                    <Scissors className="w-4 h-4 text-[#d4af37]" />
                    <span>Ejemplo Práctico 1: Costura (24 Camisas Polo)</span>
                  </div>
                  <span className="text-[11px] font-mono-numbers text-amber-200">Lote: 24 u.</span>
                </div>
                <ul className="space-y-1.5 text-gray-300 font-mono-numbers tabular-nums">
                  <li className="flex justify-between">
                    <span className="font-sans">Materiales (tela piqué, hilos, botones, cuello):</span>
                    <strong className="text-white">$185,00</strong>
                  </li>
                  <li className="flex justify-between">
                    <span className="font-sans">Tu trabajo (20 horas de corte y costura × $3,50/h):</span>
                    <strong className="text-white">$70,00</strong>
                  </li>
                  <li className="flex justify-between">
                    <span className="font-sans">Gastos compartidos (luz, agujas, bolsas, taller):</span>
                    <strong className="text-white">$33,00</strong>
                  </li>
                  <li className="flex justify-between border-t border-[#262538] pt-1.5 text-[#f5de8f]">
                    <span className="font-sans font-bold">Costo Total del Lote ÷ 24 camisas:</span>
                    <strong>$288,00 → $12,00 c/u</strong>
                  </li>
                </ul>
                <div className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/35 text-emerald-200 leading-relaxed">
                  <strong>Resultado:</strong> Si vendes cada camisa en <strong>$20,00</strong>, ganas <strong>$8,00 netos por camisa</strong> ($192,00 en todo el lote). Con vender <strong>15 camisas</strong> recuperas todo lo invertido.
                </div>
              </div>

              {/* Example 2: Reposteria / Casero */}
              <div className="p-4 rounded-xl bg-[#101018] border border-[#2c2a42] space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-[#222133] pb-2.5">
                  <div className="flex items-center gap-2 font-bold text-[#f5de8f] text-sm">
                    <ChefHat className="w-4 h-4 text-[#d4af37]" />
                    <span>Ejemplo Práctico 2: Repostería / Producto Casero (30 Porciones)</span>
                  </div>
                  <span className="text-[11px] font-mono-numbers text-amber-200">Tanda: 30 u.</span>
                </div>
                <ul className="space-y-1.5 text-gray-300 font-mono-numbers tabular-nums">
                  <li className="flex justify-between">
                    <span className="font-sans">Ingredientes y envases (harina, huevos, cacao, domos):</span>
                    <strong className="text-white">$48,00</strong>
                  </li>
                  <li className="flex justify-between">
                    <span className="font-sans">Tu trabajo (6 horas de preparación y horneado × $3,50/h):</span>
                    <strong className="text-white">$21,00</strong>
                  </li>
                  <li className="flex justify-between">
                    <span className="font-sans">Gastos compartidos (gas, electricidad, limpieza):</span>
                    <strong className="text-white">$6,00</strong>
                  </li>
                  <li className="flex justify-between border-t border-[#262538] pt-1.5 text-[#f5de8f]">
                    <span className="font-sans font-bold">Costo Total de la Tanda ÷ 30 porciones:</span>
                    <strong>$75,00 → $2,50 c/u</strong>
                  </li>
                </ul>
                <div className="p-2.5 rounded-lg bg-emerald-950/35 border border-emerald-500/35 text-emerald-200 leading-relaxed">
                  <strong>Resultado:</strong> Si vendes cada porción en <strong>$4,50</strong>, ganas <strong>$2,00 netos por porción</strong> ($60,00 en el lote) y con <strong>17 porciones</strong> cubres todos tus gastos.
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* SECTION 1: DECLARACIONES DE IVA, ISLR Y RETENCIONES */}
      {showDeclarationsSection && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div>
              <h3 className="text-lg font-bold text-[#f5de8f] font-serif-cpa">
                Cómo Llenar tus Declaraciones: IVA, ISLR y Retenciones
              </h3>
              <p className="text-xs text-gray-400">
                Propósito de cada obligación, recaudos necesarios, paso a paso desde los libros de Contabilidad Fácil y cómo se relacionan entre sí.
              </p>
            </div>
            <span className="text-xs text-gray-400 font-mono-numbers tabular-nums">
              {filteredDeclarations.length}{' '}
              {filteredDeclarations.length === 1 ? 'declaración explicada' : 'declaraciones explicadas'}
            </span>
          </div>

          {filteredDeclarations.length === 0 && !showRetentionRelation ? (
            <div className="bg-[#12121a] border border-[#28273c] rounded-2xl p-6 text-center text-xs text-gray-400">
              No se encontraron guías de declaraciones que coincidan con "{searchTerm}".
            </div>
          ) : (
            <>
              <div className="space-y-4">
                {filteredDeclarations.map((decl) => {
                  const IconComponent = decl.icon;
                  return (
                    <article
                      key={decl.id}
                      className="bg-[#12121a] border border-[#2a283f] hover:border-[#d4af37]/45 rounded-2xl p-5 sm:p-6 space-y-5 transition-colors"
                    >
                      {/* Top Title & Direct Navigation */}
                      <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3 border-b border-[#242336] pb-4">
                        <div className="flex items-start gap-3">
                          <div className="p-2.5 rounded-xl bg-[#1b1a28] border border-[#32304a] text-[#d4af37] shrink-0 mt-0.5">
                            <IconComponent className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="text-[11px] font-semibold text-amber-300/90">
                              {decl.badge}
                            </div>
                            <h4 className="text-lg font-bold text-white font-serif-cpa mt-0.5">
                              {decl.title}
                            </h4>
                            <p className="text-xs text-gray-400 mt-0.5">{decl.subtitle}</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onNavigate(decl.secondaryTarget)}
                            className="px-3 py-1.5 rounded-lg bg-[#191826] hover:bg-[#242236] border border-[#32304a] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <span>{decl.secondaryLabel}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onNavigate(decl.primaryTarget)}
                            className="px-3.5 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <span>{decl.primaryLabel}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* 1. Qué es y por qué se hace */}
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-[#171624] border border-[#29283e] rounded-xl p-4">
                        <div className="lg:col-span-7 space-y-1.5">
                          <div className="text-xs font-bold text-[#f5de8f]">
                            1. ¿Qué es y por qué se hace?
                          </div>
                          <p className="text-xs text-gray-200 leading-relaxed">
                            {decl.whatIsAndWhy}
                          </p>
                        </div>
                        <div className="lg:col-span-5 space-y-1.5 border-t lg:border-t-0 lg:border-l border-[#29283e] pt-3 lg:pt-0 lg:pl-4">
                          <div className="text-xs font-bold text-emerald-300">
                            ¿Por qué llevarla ordenada?
                          </div>
                          <p className="text-xs text-gray-300 leading-relaxed">
                            {decl.whyOrganized}
                          </p>
                        </div>
                      </div>

                      {/* 2. Qué debe llevar + 3. Cómo se llena */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {/* Qué debe llevar */}
                        <div className="space-y-3 border border-[#252438] rounded-xl p-4 bg-[#101018]">
                          <div className="text-xs font-bold text-[#f5de8f] border-b border-[#222133] pb-2">
                            2. ¿Qué debe llevar? (Datos, soportes y montos habituales)
                          </div>
                          <ul className="space-y-2.5">
                            {decl.whatItNeeds.map((req, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 text-xs text-gray-200 leading-relaxed">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                <span>{req}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {/* Cómo se llena paso a paso */}
                        <div className="space-y-3 border border-[#252438] rounded-xl p-4 bg-[#101018]">
                          <div className="text-xs font-bold text-[#f5de8f] border-b border-[#222133] pb-2">
                            3. ¿Cómo se llena? (Paso a paso orientativo desde la app)
                          </div>
                          <ol className="space-y-2.5">
                            {decl.howToFillSteps.map((step, idx) => (
                              <li key={idx} className="flex items-start gap-2.5 text-xs">
                                <span className="w-5 h-5 rounded-md bg-[#221d10] border border-[#d4af37]/45 text-[#f5de8f] font-bold font-mono-numbers tabular-nums flex items-center justify-center shrink-0 mt-0.5">
                                  {idx + 1}
                                </span>
                                <div className="space-y-0.5 leading-relaxed">
                                  <div className="font-semibold text-white">{step.title}</div>
                                  <p className="text-gray-300">{step.detail}</p>
                                </div>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </div>

                      {/* Demo compatibility note */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-gray-400">
                        <span>{decl.demoNote}</span>
                        <button
                          type="button"
                          onClick={() => onNavigate('obligaciones')}
                          className="text-amber-300 hover:text-[#f5de8f] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Calendar className="w-3.5 h-3.5" />
                          <span>Consultar vencimientos</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Relación entre Retenciones, IVA e ISLR */}
              {showRetentionRelation && (
                <div className="bg-[#12121a] border border-[#d4af37]/35 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#252436] pb-3">
                    <div className="flex items-start gap-3">
                      <div className="p-2 rounded-xl bg-[#221d10] border border-[#d4af37]/45 text-[#d4af37] shrink-0">
                        <ArrowLeftRight className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white font-serif-cpa">
                          Relación entre las Retenciones, el IVA y el ISLR
                        </h4>
                        <p className="text-xs text-gray-300 mt-0.5">
                          Aunque ambas se llaman "retenciones", pertenecen a impuestos distintos, se calculan sobre bases diferentes y se declaran por separado.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#2c2a40] text-[#f5de8f]">
                          <th className="py-2.5 px-3 font-bold w-1/4">Aspecto clave</th>
                          <th className="py-2.5 px-3 font-bold w-[37.5%]">
                            Retención de IVA (Forma 30 / TXT Quincenal)
                          </th>
                          <th className="py-2.5 px-3 font-bold w-[37.5%]">
                            Retención de ISLR (Decreto 1.808 / XML y ARC)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222133]">
                        {RETENTION_RELATIONSHIP_ROWS.map((row, idx) => (
                          <tr key={idx} className="hover:bg-[#171624] transition-colors">
                            <td className="py-3 px-3 font-semibold text-white align-top">
                              {row.criterion}
                            </td>
                            <td className="py-3 px-3 text-gray-200 leading-relaxed align-top">
                              {row.ivaRetention}
                            </td>
                            <td className="py-3 px-3 text-gray-200 leading-relaxed align-top">
                              {row.islrRetention}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="bg-[#171624] border border-[#2b2940] rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-gray-200 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-amber-200">Regla práctica para no confundirse: </span>
                      Cuando un servicio lleva IVA y además está sujeto a retención de ISLR, una misma factura puede generar <strong className="text-white">dos retenciones independientes</strong> (si eres Contribuyente Especial): una sobre el IVA (para el TXT quincenal de IVA) y otra sobre la base imponible sin IVA (para el XML mensual de ISLR). Nunca las sumes en un solo comprobante ni las cruces en el formulario equivocado.
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* SECTION 2: ENTIENDE TU CONTABILIDAD */}
      {showConceptsSection && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div>
              <h3 className="text-lg font-bold text-[#f5de8f] font-serif-cpa">
                Entiende tu Contabilidad en Palabras Simples
              </h3>
              <p className="text-xs text-gray-400">
                Guía paso a paso para dueños de negocios y emprendedores, sin jerga complicada.
              </p>
            </div>
            <span className="text-xs text-gray-400 font-mono-numbers tabular-nums">
              {filteredConcepts.length} {filteredConcepts.length === 1 ? 'tema' : 'temas'}
            </span>
          </div>

          {filteredConcepts.length === 0 ? (
            <div className="bg-[#12121a] border border-[#28273c] rounded-2xl p-6 text-center text-xs text-gray-400">
              No se encontraron conceptos contables que coincidan con "{searchTerm}".
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredConcepts.map((card) => {
                const IconComponent = card.icon;
                return (
                  <article
                    key={card.id}
                    className="bg-[#12121a] border border-[#28273c] hover:border-[#d4af37]/45 rounded-2xl p-5 flex flex-col justify-between space-y-4 transition-colors"
                  >
                    <div className="space-y-3.5">
                      <div className="flex items-start justify-between gap-3 border-b border-[#222133] pb-3">
                        <div>
                          <div className="text-[11px] text-amber-300/90 font-medium">
                            {card.subtitle}
                          </div>
                          <h4 className="text-base font-bold text-white font-serif-cpa mt-0.5">
                            {card.title}
                          </h4>
                        </div>
                        <div className="p-2 rounded-xl bg-[#1b1a28] border border-[#302e46] text-[#d4af37] shrink-0">
                          <IconComponent className="w-4 h-4" />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs font-bold text-[#f5de8f]">
                          ¿Qué es en palabras simples?
                        </div>
                        <p className="text-xs text-gray-200 leading-relaxed">{card.whatIs}</p>
                      </div>

                      <div className="space-y-1">
                        <div className="text-xs font-bold text-emerald-300">
                          ¿Para qué me sirve en mi negocio?
                        </div>
                        <p className="text-xs text-gray-300 leading-relaxed">{card.whyUseful}</p>
                      </div>

                      <div className="p-3 rounded-xl bg-[#171624] border border-[#29283e] space-y-1">
                        <div className="text-[11px] font-bold text-amber-200">
                          Ejemplo cotidiano
                        </div>
                        <p className="text-xs text-gray-300 leading-relaxed">
                          {card.dailyExample}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#222133] flex justify-end">
                      <button
                        type="button"
                        onClick={() => onNavigate(card.targetModule)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#1d1b2b] hover:bg-[#2a273d] border border-[#373452] text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <span>{card.targetLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {(!normalizedQuery ||
            'produccion costos directos indirectos mpd mod cif producto en proceso producto terminado costo unitario costo de ventas prorrateo'
              .includes(normalizedQuery) ||
            filteredConcepts.some((c) => c.id === 'contabilidad-produccion')) && (
            <div className="bg-[#12121a] border border-[#d4af37]/35 rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-[#252436] pb-3">
                <div className="flex items-start gap-3">
                  <div className="p-2 rounded-xl bg-[#221d10] border border-[#d4af37]/45 text-[#d4af37] shrink-0">
                    <Factory className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-bold text-white font-serif-cpa">
                      Cómo Funciona la Contabilidad de Producción en 4 Pasos Simples
                    </h4>
                    <p className="text-xs text-gray-300 mt-0.5">
                      Diferencia entre costos directos vs. indirectos, inventario en proceso vs. terminado y cálculo del costo unitario.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('produccion')}
                  className="px-3.5 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <span>Ir a 18. Producción</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                  <div className="font-bold text-[#f5de8f]">1. Directos vs. Indirectos</div>
                  <p className="text-gray-300 leading-relaxed">
                    <strong className="text-white">Directos (MPD y MOD):</strong> materiales y horas del operario medibles directo en el lote. <strong className="text-white">Indirectos (CIF):</strong> luz, alquiler o depreciación de planta que se reparten desde Prorrateo o entre órdenes.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                  <div className="font-bold text-amber-200">2. Producto en Proceso (1.1.03.06)</div>
                  <p className="text-gray-300 leading-relaxed">
                    Mientras la orden está en fabricación (<strong className="text-white">En Proceso</strong>), todos los costos acumulados forman parte del activo circulante "Productos en Proceso", sin convertirse todavía en gasto.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                  <div className="font-bold text-emerald-300">3. Producto Terminado y Costo Unitario</div>
                  <p className="text-gray-300 leading-relaxed">
                    Al cerrar el lote, se divide <strong className="text-white">Costo Total ÷ Unidades Producidas</strong> (ajustando cualquier céntimo residual para no descuadrar la partida doble) y el saldo pasa a Productos Terminados o al Kardex CPP.
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#171624] border border-[#29283e] space-y-1.5">
                  <div className="font-bold text-sky-300">4. Costo de Ventas (5.1.01.01)</div>
                  <p className="text-gray-300 leading-relaxed">
                    El costo solo pasa al Estado de Resultados como <strong className="text-white">Costo de Ventas</strong> cuando vendes las unidades terminadas, garantizando que el ingreso y su costo coincidan en el mismo período.
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-gray-400">
                Nota orientativa: los asientos de producción generados en el módulo son borradores contables de apoyo basados en VEN-NIF PYME y deben ser validados por tu Contador Público Colegiado (CPC) según la estructura de costos de tu empresa.
              </p>
            </div>
          )}
        </section>
      )}

      {/* SECTION 3: GUÍA PRÁCTICA SOBRE EL SENIAT EN EL SISTEMA */}
      {showSeniatSection && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
            <div>
              <h3 className="text-lg font-bold text-[#f5de8f] font-serif-cpa">
                Guía Práctica sobre el SENIAT en el Sistema
              </h3>
              <p className="text-xs text-gray-400">
                Cómo se conecta tu registro diario y el prorrateo de gastos con tus obligaciones ante el SENIAT.
              </p>
            </div>
            <span className="text-xs text-gray-400 font-mono-numbers tabular-nums">
              {filteredSeniatTopics.length}{' '}
              {filteredSeniatTopics.length === 1 ? 'tema práctico' : 'temas prácticos'}
            </span>
          </div>

          {filteredSeniatTopics.length === 0 ? (
            <div className="bg-[#12121a] border border-[#28273c] rounded-2xl p-6 text-center text-xs text-gray-400">
              No se encontraron guías del SENIAT que coincidan con "{searchTerm}".
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredSeniatTopics.map((item) => (
                <article
                  key={item.id}
                  className="bg-[#12121a] border border-[#28273c] hover:border-[#d4af37]/45 rounded-2xl p-5 flex flex-col justify-between space-y-4 transition-colors"
                >
                  <div className="space-y-3">
                    <div className="border-b border-[#222133] pb-2.5">
                      <div className="text-[11px] text-amber-300/90 font-medium">
                        {item.topic}
                      </div>
                      <h4 className="text-base font-bold text-white font-serif-cpa mt-0.5">
                        {item.title}
                      </h4>
                    </div>

                    <p className="text-xs text-gray-200 leading-relaxed">{item.summary}</p>

                    <div className="space-y-1">
                      <div className="text-xs font-bold text-emerald-300">
                        Cómo te ayuda Contabilidad Fácil
                      </div>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        {item.howSystemHelps}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#171624] border border-[#29283e] space-y-1">
                      <div className="text-[11px] font-bold text-[#f5de8f]">
                        Recomendación práctica
                      </div>
                      <p className="text-xs text-gray-300 leading-relaxed">
                        {item.practicalTip}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#222133] flex justify-end">
                    <button
                      type="button"
                      onClick={() => onNavigate(item.targetModule)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#221d10] hover:bg-[#312915] border border-[#d4af37]/45 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <span>{item.targetLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Permanent Orientative & Legal Verification Disclaimer */}
      <div className="bg-[#161410] border border-[#d4af37]/45 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-[#d4af37] shrink-0 mt-0.5" />
        <div className="space-y-1.5 text-xs text-gray-200 leading-relaxed">
          <div className="font-bold text-[#f5de8f]">
            Aviso Importante: Guía Educativa y Orientativa · Verificación Oficial SENIAT y CPC
          </div>
          <p>
            Todo el contenido de estas guías (cálculo de costos, prorrateo, preparación de declaraciones de IVA, ISLR y Retenciones) tiene carácter exclusivamente <strong className="text-white">educativo y orientativo</strong>. No sustituye asesoría tributaria o contable profesional ni constituye una declaración oficial.
          </p>
          <p className="text-gray-300">
            Antes de declarar o pagar cualquier tributo, verifica siempre los <strong className="text-white">formularios vigentes, alícuotas, tablas, sustraendos, Unidad Tributaria (U.T.), formatos TXT/XML y criterios vigentes</strong> en las fuentes y el portal oficial del <strong className="text-white">SENIAT</strong> y confirma tus cifras junto a un <strong className="text-white">Contador Público Colegiado (CPC)</strong>.
          </p>
        </div>
      </div>
    </div>
  );
};
