/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface NormativeAlert {
  title: string;
  gaceta: string;
  providencia: string;
  date: string;
  status: 'TRANSICION' | 'VIGENTE' | 'PROPUESTA';
  summary: string;
  daysRemaining?: number;
}

// 21 de octubre de 2026 + 180 días = 19 de abril de 2027
export const NEW_INVOICING_REGIME_EFFECTIVE_DATE = '2027-04-19';
export const NEW_INVOICING_REGIME_PUBLISH_DATE = '2026-10-21';

export function checkInvoicingRegimeStatus(currentDateStr?: string) {
  const now = currentDateStr ? new Date(currentDateStr) : new Date();
  const effectiveDate = new Date(NEW_INVOICING_REGIME_EFFECTIVE_DATE);
  
  const diffTime = effectiveDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const isEffective = diffDays <= 0;

  return {
    isEffective,
    diffDays: isEffective ? 0 : diffDays,
    effectiveDateStr: '19 de abril de 2027',
    publishDateStr: '21 de octubre de 2026',
    gaceta: 'Gaceta Oficial N° 43.484',
    providencia: 'Providencia Administrativa SNAT/2026/00093',
    message: isEffective
      ? 'El nuevo régimen de facturación (Providencia SNAT/2026/00093) está plenamente vigente. Las máquinas fiscales ya no son obligatorias; el contribuyente puede elegir libremente entre Portal/App SENIAT, Proveedor Tecnológico o Máquina Fiscal.'
      : `Período de transición de 180 días en curso (${diffDays} días restantes hasta el 19/04/2027). Sigue vigente el régimen anterior de facturación (Providencia 0071), pero ya puede ir adaptando sus sistemas y series.`
  };
}

export interface SeniatArticle {
  id: string;
  title: string;
  category: 'FACTURACION' | 'IVA' | 'RETENCIONES' | 'RIF' | 'LIBROS';
  legalRef: string;
  gaceta: string;
  explanation: string;
  practicalAdvice: string;
  officialUrl?: string;
}

export const seniatNormativeArticles: SeniatArticle[] = [
  {
    id: 'snat-2026-00093',
    title: 'Nuevo Régimen de Facturación: Fin a la exclusividad de Máquinas Fiscales',
    category: 'FACTURACION',
    legalRef: 'Providencia SNAT/2026/00093',
    gaceta: 'Gaceta Oficial Extraordinaria N° 43.484 (21/10/2026)',
    explanation: 'Establece las nuevas modalidades de emisión de facturas. El contribuyente puede optar libremente por: 1) Portal Web o App del SENIAT; 2) Proveedor tecnológico o imprenta digital autorizada; 3) Máquina fiscal. Las máquinas fiscales dejan de ser el único medio exigido para ventas masivas.',
    practicalAdvice: 'Vigencia efectiva a partir del 19 de abril de 2027 (180 días de vacatio legis). Configure sus series de facturación respetando el medio que elija para cada punto o sucursal.',
    officialUrl: 'http://declaraciones.seniat.gob.ve'
  },
  {
    id: 'prov-0071-libros',
    title: 'Formato y Requisitos de Libros de Compras y Ventas',
    category: 'LIBROS',
    legalRef: 'Providencia Administrativa N° 0071 (Artículos 56 al 78) y Reglamento Ley del IVA',
    gaceta: 'Gaceta Oficial N° 39.795',
    explanation: 'Regula las columnas obligatorias del Libro de Compras y Ventas: No. de Operación correlativo, Fecha, RIF y Razón Social, Números de Factura y de Control, Total con IVA, Ventas/Compras Exentas, Bases Imponibles discriminadas por alícuota (16%, 8%, 31%), Impuestos causados, IVA Retenido y No. de Comprobante.',
    practicalAdvice: 'Cada factura debe conservar su serie correlativa sin saltos ni duplicaciones. Debe cerrarse mensualmente y conservarse en el establecimiento por al menos 10 años.',
    officialUrl: 'http://seniatenlinea.seniat.gob.ve'
  },
  {
    id: 'contribuyentes-especiales-2026',
    title: 'Depuración del Padrón de Contribuyentes Especiales (Sujetos Pasivos Especiales)',
    category: 'RETENCIONES',
    legalRef: 'Providencias de Designación e Instructivos SENIAT 2026',
    gaceta: 'Normativa de Sujetos Pasivos Especiales',
    explanation: 'En 2026 el SENIAT redujo el padrón de contribuyentes especiales de más de 132.000 a aproximadamente 40.000 empresas. Solo quienes hayan recibido notificación expresa actúan como agentes de retención de IVA (75% o 100%) y de IGTF (3% por cobros en divisas).',
    practicalAdvice: 'Si su empresa no ha recibido notificación física o digital del SENIAT como "Contribuyente Especial", opera como Contribuyente Ordinario y NO debe practicar retenciones a sus proveedores, ni emitir comprobantes de retención.',
    officialUrl: 'http://www.seniat.gob.ve'
  },
  {
    id: 'rif-digital',
    title: 'RIF Digital y Validación Sin Documento Físico',
    category: 'RIF',
    legalRef: 'Providencia sobre el Registro Único de Información Fiscal (RIF)',
    gaceta: 'SENIAT en Línea - Sistema de Certificación Electrónica',
    explanation: 'El comprobante de RIF es 100% digital con código QR y validación electrónica. No es exigible una fotocopia ni documento en papel para realizar transacciones comerciales ni emitir facturas legales.',
    practicalAdvice: 'Basta con solicitar el número exacto del RIF al cliente o proveedor con su letra (V, J, E, G, P) y verificar su razón social.',
    officialUrl: 'http://seniatenlinea.seniat.gob.ve'
  },
  {
    id: 'alicuotas-iva-vigente',
    title: 'Alícuotas Vigentes del Impuesto al Valor Agregado (IVA)',
    category: 'IVA',
    legalRef: 'Ley del IVA (Decreto N° 1.436) y Decretos de Alícuota',
    gaceta: 'Gaceta Oficial N° 6.507 Extraordinario',
    explanation: 'Alícuota general: 16%. Alícuota reducida: 8% (bienes de primera necesidad expresamente señalados). Alícuota adicional de lujo: 31% (bienes de consumo suntuario). Exentas / Exoneradas: 0% (alimentos básicos no procesados, medicinas esenciales, educación, libros).',
    practicalAdvice: 'Las reformas anunciadas no están publicadas en Gaceta Oficial; no deben aplicarse hasta su promulgación formal. Este sistema permite ajustar los parámetros fiscales con 1 clic cuando se publiquen.',
    officialUrl: 'http://declaraciones.seniat.gob.ve'
  }
];

export const OFFICIAL_SENIAT_LINKS = [
  {
    name: 'Portal Principal SENIAT',
    url: 'http://www.seniat.gob.ve',
    displayUrl: 'www.seniat.gob.ve',
    description: 'Portal oficial del Servicio Nacional Integrado de Administración Aduanera y Tributaria. Noticias, normativas y cotizaciones oficiales.'
  },
  {
    name: 'SENIAT en Línea (Persona Natural y Jurídica)',
    url: 'http://seniatenlinea.seniat.gob.ve',
    displayUrl: 'seniatenlinea.seniat.gob.ve',
    description: 'Consulta de RIF digital, emisión de certificados y trámites de registro tributario.'
  },
  {
    name: 'Declaraciones SENIAT (Forma 30 IVA e ISLR)',
    url: 'http://declaraciones.seniat.gob.ve',
    displayUrl: 'declaraciones.seniat.gob.ve',
    description: 'Sistema para la transmisión telemática de declaraciones de IVA quincenal/mensual, ISLR y retenciones.'
  }
];
