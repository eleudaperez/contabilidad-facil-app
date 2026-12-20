/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Company,
  IslrConceptCatalogItem,
  IslrRetentionRecord,
  IslrSubjectType,
} from '../types/accounting';

export const DEFAULT_UT_VALUE_VES = 43.0;
export const DECRETO_1808_SUSTRAENDO_FACTOR = 83.3334;

export const ISLR_SUBJECT_TYPE_LABELS: Record<
  IslrSubjectType,
  { short: string; label: string; description: string }
> = {
  PNR: {
    short: 'PNR',
    label: 'Persona Natural Residente',
    description: 'Domiciliada en el país. Aplica sustraendo (U.T. × % × 83,3334) y umbral mínimo exento.',
  },
  PJD: {
    short: 'PJD',
    label: 'Persona Jurídica Domiciliada',
    description: 'Empresas, C.A., S.R.L. domiciliadas en Venezuela. Sin sustraendo ni umbral exento.',
  },
  PNNR: {
    short: 'PNNR',
    label: 'Persona Natural No Residente',
    description: 'No residente en el país. Alícuota fija Decreto 1.808 (34%) sin sustraendo.',
  },
  PJND: {
    short: 'PJND',
    label: 'Persona Jurídica No Domiciliada',
    description: 'Entidad extranjera no domiciliada. Alícuota fija o proporcional según concepto, sin sustraendo.',
  },
};

export const DECRETO_1808_CONCEPTS: IslrConceptCatalogItem[] = [
  {
    id: 'honorarios_profesionales',
    category: 'Honorarios y Servicios',
    name: 'Honorarios Profesionales No Mercantiles',
    legalRef: 'Decreto 1.808 Art. 9 Num. 1 (Lit. a–d)',
    rules: {
      PNR: {
        code: '001',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.) para personas naturales residentes.',
      },
      PJD: {
        code: '002',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sobre el total pagado o abonado en cuenta sin sustraendo.',
      },
      PNNR: {
        code: '003',
        ratePercent: 34,
        taxableRatio: 0.9,
        appliesSustraendo: false,
        notes: '34% sobre el 90% del monto pagado o abonado en cuenta.',
      },
      PJND: {
        code: '004',
        ratePercent: 34,
        taxableRatio: 0.9,
        appliesSustraendo: false,
        notes: 'Tarifa aplicable sobre el 90% de los honorarios pagados al exterior.',
      },
    },
  },
  {
    id: 'contratistas_servicios',
    category: 'Contratistas y Obras',
    name: 'Contratistas y Subcontratistas (Obras y Servicios)',
    legalRef: 'Decreto 1.808 Art. 9 Num. 11',
    rules: {
      PNR: {
        code: '051',
        ratePercent: 1,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '1% con sustraendo (83,3334 U.T.) por ejecución de obras o servicios.',
      },
      PJD: {
        code: '052',
        ratePercent: 2,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '2% sobre la base imponible sin IVA, sin sustraendo.',
      },
      PNNR: {
        code: '053',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sobre el 100% pagado a no residente.',
      },
      PJND: {
        code: '054',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% referencial o tarifa aplicable según servicio prestado.',
      },
    },
  },
  {
    id: 'comisiones_mercantiles',
    category: 'Comisiones',
    name: 'Comisiones Mercantiles y Análogas (No Sueldos)',
    legalRef: 'Decreto 1.808 Art. 9 Num. 2',
    rules: {
      PNR: {
        code: '011',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '012',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '013',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '014',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
    },
  },
  {
    id: 'arrendamiento_inmuebles',
    category: 'Arrendamientos',
    name: 'Arrendamiento de Bienes Inmuebles (Locales / Oficinas)',
    legalRef: 'Decreto 1.808 Art. 9 Num. 13',
    rules: {
      PNR: {
        code: '027',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.) sobre canon sin IVA.',
      },
      PJD: {
        code: '028',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sobre canon sin IVA, sin sustraendo.',
      },
      PNNR: {
        code: '029',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sobre el 100% del arrendamiento.',
      },
      PJND: {
        code: '030',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sobre arrendamiento de inmuebles situados en el país.',
      },
    },
  },
  {
    id: 'arrendamiento_muebles',
    category: 'Arrendamientos',
    name: 'Arrendamiento de Bienes Muebles (Equipos / Maquinaria)',
    legalRef: 'Decreto 1.808 Art. 9 Num. 14',
    rules: {
      PNR: {
        code: '031',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '032',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '033',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '034',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
    },
  },
  {
    id: 'publicidad_propaganda',
    category: 'Publicidad y Medios',
    name: 'Publicidad, Propaganda y Agencias Publicitarias',
    legalRef: 'Decreto 1.808 Art. 9 Num. 19',
    rules: {
      PNR: {
        code: '042',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '043',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo (3% si es directamente a emisoras de radio).',
      },
      PNNR: {
        code: '044',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '045',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
    },
  },
  {
    id: 'publicidad_radio',
    category: 'Publicidad y Medios',
    name: 'Publicidad Pagada Directamente a Emisoras de Radio',
    legalRef: 'Decreto 1.808 Art. 9 Num. 19 Lit. b',
    rules: {
      PNR: {
        code: '042R',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '044R',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '3% tarifa especial para emisoras de radio domiciliadas.',
      },
      PNNR: {
        code: '044N',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '045R',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '3% sin sustraendo.',
      },
    },
  },
  {
    id: 'fletes_nacionales',
    category: 'Transporte y Seguros',
    name: 'Fletes Pagados a Empresas o Transportistas Nacionales',
    legalRef: 'Decreto 1.808 Art. 9 Num. 10',
    rules: {
      PNR: {
        code: '049',
        ratePercent: 1,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '1% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '050',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '3% sobre el monto pagado por concepto de fletes, sin sustraendo.',
      },
      PNNR: {
        code: '050N',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '050J',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sobre enriquecimiento neto presunto.',
      },
    },
  },
  {
    id: 'primas_seguro',
    category: 'Transporte y Seguros',
    name: 'Primas de Seguro y Reaseguro / Corretaje de Seguros',
    legalRef: 'Decreto 1.808 Art. 9 Num. 12',
    rules: {
      PNR: {
        code: '035',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '036',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '037',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '038',
        ratePercent: 10,
        taxableRatio: 0.3,
        appliesSustraendo: false,
        notes: '10% sobre el 30% de las primas pagadas a no domiciliadas (3% efectivo).',
      },
    },
  },
  {
    id: 'intereses_capital',
    category: 'Financiero y Otros',
    name: 'Intereses Provenientes de Préstamos y Créditos',
    legalRef: 'Decreto 1.808 Art. 9 Num. 3',
    rules: {
      PNR: {
        code: '017',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '018',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '019',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '020',
        ratePercent: 4.95,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '4,95% para instituciones financieras del exterior (34% otros casos).',
      },
    },
  },
  {
    id: 'regalias_asistencia_tecnica',
    category: 'Honorarios y Servicios',
    name: 'Asistencia Técnica, Servicios Tecnológicos y Regalías',
    legalRef: 'Decreto 1.808 Art. 9 Num. 4–6',
    rules: {
      PNR: {
        code: '055',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '056',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '057',
        ratePercent: 34,
        taxableRatio: 0.3,
        appliesSustraendo: false,
        notes: '34% sobre el 30% (Asistencia Técnica) / 50% (Servicios Tecnológicos).',
      },
      PJND: {
        code: '058',
        ratePercent: 34,
        taxableRatio: 0.5,
        appliesSustraendo: false,
        notes: '34% sobre el 50% del pago bruto por servicios tecnológicos del exterior.',
      },
    },
  },
  {
    id: 'adquisicion_fondo_comercio',
    category: 'Financiero y Otros',
    name: 'Adquisición de Fondos de Comercio',
    legalRef: 'Decreto 1.808 Art. 9 Num. 17',
    rules: {
      PNR: {
        code: '046',
        ratePercent: 3,
        taxableRatio: 1,
        appliesSustraendo: true,
        notes: '3% con sustraendo (83,3334 U.T.).',
      },
      PJD: {
        code: '047',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
      PNNR: {
        code: '048',
        ratePercent: 34,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '34% sin sustraendo.',
      },
      PJND: {
        code: '048J',
        ratePercent: 5,
        taxableRatio: 1,
        appliesSustraendo: false,
        notes: '5% sin sustraendo.',
      },
    },
  },
];

export const round2 = (value: number): number =>
  Math.round(((Number(value) || 0) + Number.EPSILON) * 100) / 100;

export function getCompanyUtValue(company?: Company | null): number {
  const val = company?.fiscalParams?.utValueVES;
  return val && val > 0 ? val : DEFAULT_UT_VALUE_VES;
}

export function calculateSustraendoVES(utValueVES: number, ratePercent: number): number {
  const safeUt = Math.max(0, Number(utValueVES) || 0);
  const safeRate = Math.max(0, Number(ratePercent) || 0);
  return round2(safeUt * (safeRate / 100) * DECRETO_1808_SUSTRAENDO_FACTOR);
}

export function calculatePnrExemptThresholdVES(utValueVES: number): number {
  const safeUt = Math.max(0, Number(utValueVES) || 0);
  return round2(safeUt * DECRETO_1808_SUSTRAENDO_FACTOR);
}

export interface IslrCalculationInput {
  enteredAmountVES: number;
  includesVat: boolean;
  vatRateApplied: number; // e.g. 16, 8, 31, 0
  exemptAmountVES?: number; // Portion of document not subject to IVA
  subjectType: IslrSubjectType;
  conceptId: string;
  utValueVES: number;
  customRateOverride?: number;
}

export interface IslrCalculationResult {
  concept: IslrConceptCatalogItem;
  conceptCode: string;
  subjectType: IslrSubjectType;
  enteredAmountVES: number;
  includesVat: boolean;
  vatRateApplied: number;
  exemptAmountVES: number;
  vatSeparatedVES: number;
  totalDocumentVES: number;
  taxableBaseVES: number;
  effectiveTaxableRatio: number;
  effectiveBaseForRateVES: number;
  retentionRate: number;
  appliesSustraendo: boolean;
  utValueVES: number;
  exemptThresholdVES: number;
  sustraendoVES: number;
  isBelowExemptThreshold: boolean;
  grossRetentionVES: number;
  retainedAmountVES: number;
  netPayableVES: number;
  formulaExplanation: string;
}

export function calculateIslrRetention(input: IslrCalculationInput): IslrCalculationResult {
  const concept =
    DECRETO_1808_CONCEPTS.find((c) => c.id === input.conceptId) || DECRETO_1808_CONCEPTS[0];
  const rule = concept.rules[input.subjectType];
  const safeEntered = Math.max(0, Number(input.enteredAmountVES) || 0);
  const safeExempt = Math.max(0, Math.min(safeEntered, Number(input.exemptAmountVES) || 0));
  const safeVatRate = Math.max(0, Number(input.vatRateApplied) || 0);
  const utValueVES = Math.max(0, Number(input.utValueVES) || DEFAULT_UT_VALUE_VES);

  let vatSeparatedVES = 0;
  let taxableBaseVES = safeEntered;
  let totalDocumentVES = safeEntered;

  if (input.includesVat && safeVatRate > 0) {
    const taxablePlusVatPortion = Math.max(0, safeEntered - safeExempt);
    const taxedBasePortion = round2(taxablePlusVatPortion / (1 + safeVatRate / 100));
    vatSeparatedVES = round2(taxablePlusVatPortion - taxedBasePortion);
    taxableBaseVES = round2(taxedBasePortion + safeExempt);
    totalDocumentVES = round2(safeEntered);
  } else {
    vatSeparatedVES = safeVatRate > 0 ? round2(Math.max(0, safeEntered - safeExempt) * (safeVatRate / 100)) : 0;
    taxableBaseVES = round2(safeEntered);
    totalDocumentVES = round2(safeEntered + vatSeparatedVES);
  }

  const retentionRate =
    input.customRateOverride !== undefined && input.customRateOverride >= 0
      ? Number(input.customRateOverride)
      : rule.ratePercent;
  const effectiveTaxableRatio = rule.taxableRatio ?? 1;
  const effectiveBaseForRateVES = round2(taxableBaseVES * effectiveTaxableRatio);

  const appliesSustraendo = input.subjectType === 'PNR' && rule.appliesSustraendo;
  const exemptThresholdVES = appliesSustraendo ? calculatePnrExemptThresholdVES(utValueVES) : 0;
  const sustraendoVES = appliesSustraendo
    ? calculateSustraendoVES(utValueVES, retentionRate)
    : 0;

  const grossRetentionVES = round2(effectiveBaseForRateVES * (retentionRate / 100));

  let isBelowExemptThreshold = false;
  let retainedAmountVES = grossRetentionVES;

  if (appliesSustraendo) {
    if (taxableBaseVES <= exemptThresholdVES || grossRetentionVES <= sustraendoVES) {
      isBelowExemptThreshold = true;
      retainedAmountVES = 0;
    } else {
      retainedAmountVES = round2(grossRetentionVES - sustraendoVES);
    }
  }

  const netPayableVES = round2(Math.max(0, totalDocumentVES - retainedAmountVES));

  let formulaExplanation = '';
  if (appliesSustraendo) {
    if (isBelowExemptThreshold) {
      formulaExplanation = `Base (Bs. ${taxableBaseVES.toFixed(2)}) no supera el umbral mínimo exento de Bs. ${exemptThresholdVES.toFixed(2)} (${utValueVES.toFixed(2)} × 83,3334). Retención = Bs. 0,00.`;
    } else {
      formulaExplanation = `(Bs. ${effectiveBaseForRateVES.toFixed(2)} × ${retentionRate}%) − Sustraendo Bs. ${sustraendoVES.toFixed(2)} [${utValueVES.toFixed(2)} × ${retentionRate}% × 83,3334] = Bs. ${retainedAmountVES.toFixed(2)}`;
    }
  } else {
    formulaExplanation =
      effectiveTaxableRatio < 1
        ? `(Bs. ${taxableBaseVES.toFixed(2)} × ${(effectiveTaxableRatio * 100).toFixed(0)}%) × ${retentionRate}% = Bs. ${retainedAmountVES.toFixed(2)} (sin sustraendo)`
        : `Bs. ${taxableBaseVES.toFixed(2)} × ${retentionRate}% = Bs. ${retainedAmountVES.toFixed(2)} (sin sustraendo)`;
  }

  return {
    concept,
    conceptCode: rule.code,
    subjectType: input.subjectType,
    enteredAmountVES: round2(safeEntered),
    includesVat: input.includesVat,
    vatRateApplied: safeVatRate,
    exemptAmountVES: round2(safeExempt),
    vatSeparatedVES,
    totalDocumentVES,
    taxableBaseVES,
    effectiveTaxableRatio,
    effectiveBaseForRateVES,
    retentionRate,
    appliesSustraendo,
    utValueVES,
    exemptThresholdVES,
    sustraendoVES,
    isBelowExemptThreshold,
    grossRetentionVES,
    retainedAmountVES,
    netPayableVES,
    formulaExplanation,
  };
}

export function formatIslrVoucherNumber(issueDate: string, seqNumber: number): string {
  const cleanYm = (issueDate || new Date().toISOString().slice(0, 7))
    .slice(0, 7)
    .replace(/[^0-9]/g, '');
  const prefix = cleanYm.length === 6 ? cleanYm : new Date().toISOString().slice(0, 7).replace('-', '');
  return `${prefix}-${String(Math.max(1, seqNumber)).padStart(8, '0')}`;
}

export interface BeneficiaryAnnualSummaryRow {
  beneficiaryRif: string;
  beneficiaryName: string;
  subjectType: IslrSubjectType;
  vouchersCount: number;
  totalDocumentVES: number;
  totalTaxableBaseVES: number;
  totalSustraendoVES: number;
  totalRetainedVES: number;
  totalNetPaidVES: number;
  records: IslrRetentionRecord[];
}

export function buildAnnualBeneficiarySummary(
  retentions: IslrRetentionRecord[],
  year: string
): BeneficiaryAnnualSummaryRow[] {
  const byRif = new Map<string, BeneficiaryAnnualSummaryRow>();

  (retentions || [])
    .filter((r) => (r?.issueDate || r?.fiscalPeriod || '').startsWith(year))
    .forEach((r) => {
      const cleanRif = (r.beneficiaryRif || 'SIN-RIF').trim().toUpperCase();
      const key = `${cleanRif}__${r.subjectType || 'PJD'}`;
      const existing = byRif.get(key);
      if (existing) {
        existing.vouchersCount += 1;
        existing.totalDocumentVES = round2(existing.totalDocumentVES + (Number(r.totalDocumentVES) || 0));
        existing.totalTaxableBaseVES = round2(existing.totalTaxableBaseVES + (Number(r.taxableBaseVES) || 0));
        existing.totalSustraendoVES = round2(existing.totalSustraendoVES + (Number(r.sustraendoVES) || 0));
        existing.totalRetainedVES = round2(existing.totalRetainedVES + (Number(r.retainedAmountVES) || 0));
        existing.totalNetPaidVES = round2(existing.totalNetPaidVES + (Number(r.netPayableVES) || 0));
        existing.records.push(r);
      } else {
        byRif.set(key, {
          beneficiaryRif: cleanRif,
          beneficiaryName: r.beneficiaryName || 'Beneficiario sin nombre',
          subjectType: r.subjectType || 'PJD',
          vouchersCount: 1,
          totalDocumentVES: round2(Number(r.totalDocumentVES) || 0),
          totalTaxableBaseVES: round2(Number(r.taxableBaseVES) || 0),
          totalSustraendoVES: round2(Number(r.sustraendoVES) || 0),
          totalRetainedVES: round2(Number(r.retainedAmountVES) || 0),
          totalNetPaidVES: round2(Number(r.netPayableVES) || 0),
          records: [r],
        });
      }
    });

  return Array.from(byRif.values()).sort((a, b) => b.totalRetainedVES - a.totalRetainedVES);
}

/**
 * Generates a SENIAT-compatible ISLR Retentions XML string for a fiscal period (YYYY-MM).
 */
export function buildSeniatIslrXml(
  company: Company,
  retentions: IslrRetentionRecord[],
  fiscalPeriod: string
): string {
  const cleanRif = (rif: string) => (rif || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanPeriodo = (fiscalPeriod || '').replace(/[^0-9]/g, '');
  const agentRif = cleanRif(company?.rif || '');

  const itemsXml = (retentions || [])
    .filter((r) => r.fiscalPeriod === fiscalPeriod && (Number(r.retainedAmountVES) || 0) > 0)
    .map((r) => {
      const rawDate = r.invoiceDate || r.issueDate || new Date().toISOString().split('T')[0];
      const [yyyy, mm, dd] = rawDate.split('-');
      const fechaOp = dd && mm && yyyy ? `${dd}/${mm}/${yyyy}` : rawDate;
      const ctrl = (r.invoiceControlNumber || '00-000000').replace(/[^a-zA-Z0-9-]/g, '');
      const fac = (r.invoiceNumber || '0').replace(/[^a-zA-Z0-9-]/g, '');
      const codeNum = (r.conceptCode || '001').replace(/[^0-9]/g, '').padStart(3, '0') || '001';
      const ratio = Number(r.effectiveTaxableRatio) > 0 ? Number(r.effectiveTaxableRatio) : 1;
      const xmlBase = round2((Number(r.taxableBaseVES) || 0) * ratio);
      return `  <DetalleRetencion>
    <RifRetenido>${cleanRif(r.beneficiaryRif || '')}</RifRetenido>
    <NumeroFactura>${fac}</NumeroFactura>
    <NumeroControl>${ctrl}</NumeroControl>
    <FechaOperacion>${fechaOp}</FechaOperacion>
    <CodigoConcepto>${codeNum}</CodigoConcepto>
    <MontoOperacion>${xmlBase.toFixed(2)}</MontoOperacion>
    <PorcentajeRetencion>${(Number(r.retentionRate) || 0).toFixed(2)}</PorcentajeRetencion>
  </DetalleRetencion>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="ISO-8859-1"?>
<RelacionRetencionesISLR RifAgente="${agentRif}" Periodo="${cleanPeriodo}">
${itemsXml}
</RelacionRetencionesISLR>`;
}
