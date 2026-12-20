/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Employee,
  LaborMunicipalParams,
  PayrollSlip,
  SettlementRecord,
  TrustQuarterlyRecord,
} from '../types/accounting';
import { safeDateStr, safeNumber } from './safeMath';

export interface SeniorityBreakdown {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  fractionOver6Months: boolean;
  text: string;
}

/**
 * Calculates seniority between two dates (hire date and calculation/termination date).
 */
export function calculateSeniority(hireDateStr: string, asOfDateStr: string): SeniorityBreakdown {
  const hireDate = new Date(hireDateStr);
  const asOfDate = new Date(asOfDateStr);

  if (isNaN(hireDate.getTime()) || isNaN(asOfDate.getTime()) || asOfDate < hireDate) {
    return {
      years: 0,
      months: 0,
      days: 0,
      totalDays: 0,
      fractionOver6Months: false,
      text: '0 años, 0 meses, 0 días',
    };
  }

  const diffTime = asOfDate.getTime() - hireDate.getTime();
  const totalDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  let years = asOfDate.getFullYear() - hireDate.getFullYear();
  let months = asOfDate.getMonth() - hireDate.getMonth();
  let days = asOfDate.getDate() - hireDate.getDate();

  if (days < 0) {
    months -= 1;
    // Days in previous month
    const prevMonthLastDay = new Date(asOfDate.getFullYear(), asOfDate.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }

  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const fractionOver6Months = months > 6 || (months === 6 && days > 0);

  const parts = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'año' : 'años'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mes' : 'meses'}`);
  if (days > 0 || parts.length === 0) parts.push(`${days} ${days === 1 ? 'día' : 'días'}`);

  return {
    years,
    months,
    days,
    totalDays,
    fractionOver6Months,
    text: parts.join(', '),
  };
}

/**
 * LOTTT Salario Integral (Art. 122):
 * Salario Normal Diario + Alícuota Bono Vacacional + Alícuota Utilidades.
 *
 * Alícuota Bono Vacacional = (Días de Bono Vacacional x Salario Diario) / 360
 * Alícuota Utilidades = (Días de Utilidades x Salario Diario) / 360
 */
export interface IntegralSalaryCalculation {
  normalSalaryMonthlyVES: number;
  normalSalaryDailyVES: number;
  seniorityYears: number;
  vacationBonusDays: number;
  profitSharingDays: number;
  alicuotaBonoVacacionalDiariaVES: number;
  alicuotaUtilidadesDiariaVES: number;
  integralSalaryDailyVES: number;
  integralSalaryMonthlyVES: number;
}

export function calculateIntegralSalary(
  monthlySalaryVES: number,
  hireDateStr: string,
  asOfDateStr: string,
  params: LaborMunicipalParams,
  customVacationBonusDays?: number,
  customProfitSharingDays?: number
): IntegralSalaryCalculation {
  const safeMonthly = Math.max(0, safeNumber(monthlySalaryVES, 0));
  const normalSalaryDailyVES = safeMonthly / 30;
  const seniority = calculateSeniority(
    safeDateStr(hireDateStr),
    safeDateStr(asOfDateStr)
  );

  // Bono vacacional LOTTT Art. 192: mínimo 15 días + 1 día por cada año cumplido hasta 30 días
  let vacationBonusDays = safeNumber(customVacationBonusDays, 0);
  if (!vacationBonusDays || vacationBonusDays <= 0) {
    const baseDays = Math.max(15, safeNumber(params?.vacationBonusBaseDaysLOTTT, 15));
    const additionalDays = Math.max(0, seniority.years > 0 ? seniority.years - 1 : 0);
    vacationBonusDays = Math.min(30, baseDays + additionalDays);
  }

  // Días de utilidades LOTTT Art. 131: mínimo legal 30 días, o parámetro empresa
  const customProfitDays = safeNumber(customProfitSharingDays, 0);
  const profitSharingDays =
    customProfitDays > 0
      ? customProfitDays
      : Math.max(15, safeNumber(params?.profitSharingDaysLOTTT, 30));

  const alicuotaBonoVacacionalDiariaVES = (vacationBonusDays * normalSalaryDailyVES) / 360;
  const alicuotaUtilidadesDiariaVES = (profitSharingDays * normalSalaryDailyVES) / 360;

  const integralSalaryDailyVES =
    normalSalaryDailyVES + alicuotaBonoVacacionalDiariaVES + alicuotaUtilidadesDiariaVES;
  const integralSalaryMonthlyVES = integralSalaryDailyVES * 30;

  return {
    normalSalaryMonthlyVES: safeMonthly,
    normalSalaryDailyVES,
    seniorityYears: seniority.years,
    vacationBonusDays,
    profitSharingDays,
    alicuotaBonoVacacionalDiariaVES,
    alicuotaUtilidadesDiariaVES,
    integralSalaryDailyVES,
    integralSalaryMonthlyVES,
  };
}

/**
 * SISTEMA DUAL DE PRESTACIONES SOCIALES (Art. 142 LOTTT):
 * Se calculan dos opciones y se paga la que resulte mayor.
 */
export interface DualSeveranceResult {
  seniority: SeniorityBreakdown;
  integralSalary: IntegralSalaryCalculation;
  // A. Garantía de Prestaciones (Art. 142 lit. a & b)
  garantiaQuartersCount: number;
  garantiaBaseDays: number; // 15 días por trimestre
  garantiaAdditionalDays: number; // 2 días por año a partir del 2do año (max 30)
  garantiaTotalDays: number;
  garantiaPrincipalVES: number;
  garantiaInterestVES: number;
  garantiaTotalWithInterestVES: number;
  // B. Retroactivo (Art. 142 lit. c)
  retroactivoYearsFactor: number;
  retroactivoDays: number; // 30 días por año o fracción > 6 meses
  retroactivoTotalVES: number;
  // C. Menos de 3 meses (Art. 142 lit. d)
  isUnder3Months: boolean;
  under3MonthsDays: number;
  under3MonthsTotalVES: number;
  // Elección
  chosenSystem: 'garantia' | 'retroactivo' | 'fraccion_menor_3_meses';
  comparisonExplanation: string;
  severancePayableGrossVES: number;
  advancesDeductedVES: number;
  netSeverancePayableVES: number;
}

export function calculateDualSeverance(
  employee: Employee,
  asOfDateStr: string,
  params: LaborMunicipalParams,
  advancesReceivedVES: number = 0
): DualSeveranceResult {
  const seniority = calculateSeniority(employee.hireDate, asOfDateStr);
  const integralSalary = calculateIntegralSalary(
    employee.monthlySalaryVES,
    employee.hireDate,
    asOfDateStr,
    params,
    employee.vacationBonusDaysCustom,
    employee.profitSharingDaysCustom
  );

  const totalMonthsWorked = seniority.years * 12 + seniority.months;

  // 1. Caso especial: Menos de 3 meses de servicio (Art. 142 lit. d)
  if (totalMonthsWorked < 3) {
    // 5 días de salario integral por cada mes o fracción mayor a 14 días
    let monthsToCount = seniority.months;
    if (seniority.days > 14) monthsToCount += 1;
    monthsToCount = Math.max(1, monthsToCount);

    const under3MonthsDays = monthsToCount * 5;
    const under3MonthsTotalVES = under3MonthsDays * integralSalary.integralSalaryDailyVES;

    const netPayable = Math.max(0, under3MonthsTotalVES - advancesReceivedVES);

    return {
      seniority,
      integralSalary,
      garantiaQuartersCount: 0,
      garantiaBaseDays: 0,
      garantiaAdditionalDays: 0,
      garantiaTotalDays: under3MonthsDays,
      garantiaPrincipalVES: under3MonthsTotalVES,
      garantiaInterestVES: 0,
      garantiaTotalWithInterestVES: under3MonthsTotalVES,
      retroactivoYearsFactor: 0,
      retroactivoDays: 0,
      retroactivoTotalVES: 0,
      isUnder3Months: true,
      under3MonthsDays,
      under3MonthsTotalVES,
      chosenSystem: 'fraccion_menor_3_meses',
      comparisonExplanation: `La relación laboral terminó antes de los 3 meses (${seniority.text}). Aplica el Art. 142 literal d LOTTT: 5 días de salario integral por mes o fracción trabajada.`,
      severancePayableGrossVES: under3MonthsTotalVES,
      advancesDeductedVES: advancesReceivedVES,
      netSeverancePayableVES: netPayable,
    };
  }

  // 2. Garantía (Art. 142 lit. a & b)
  // 15 días por cada trimestre vencido
  const quartersCount = Math.floor(totalMonthsWorked / 3);
  const garantiaBaseDays = quartersCount * 15;

  // Días adicionales (lit. b): A partir del 2do año de servicio, 2 días adicionales por año acumulativos hasta 30 días
  let garantiaAdditionalDays = 0;
  if (seniority.years >= 2) {
    garantiaAdditionalDays = Math.min(30, (seniority.years - 1) * 2);
  }

  const garantiaTotalDays = garantiaBaseDays + garantiaAdditionalDays;
  const garantiaPrincipalVES = garantiaTotalDays * integralSalary.integralSalaryDailyVES;

  // Intereses sobre la garantía:
  // Referencia tasa activa promedio BCV anual prorrateada por la antigüedad
  const annualRate = (params.bcvInterestRateSeveranceAnnual || 52.5) / 100;
  const averageHoldingYears = Math.max(0.25, totalMonthsWorked / 24); // Promedio ponderado acumulativo
  const garantiaInterestVES = garantiaPrincipalVES * (annualRate * averageHoldingYears * 0.4);
  const garantiaTotalWithInterestVES = garantiaPrincipalVES + garantiaInterestVES;

  // 3. Retroactivo (Art. 142 lit. c)
  // 30 días de salario integral por cada año de servicio o fracción superior a 6 meses
  let retroactivoYearsFactor = seniority.years;
  if (seniority.fractionOver6Months) {
    retroactivoYearsFactor += 1;
  }
  retroactivoYearsFactor = Math.max(1, retroactivoYearsFactor);
  const retroactivoDays = retroactivoYearsFactor * 30;
  const retroactivoTotalVES = retroactivoDays * integralSalary.integralSalaryDailyVES;

  // 4. Comparación Dual: se paga el mayor
  let chosenSystem: 'garantia' | 'retroactivo' = 'retroactivo';
  let comparisonExplanation = '';
  let severancePayableGrossVES = 0;

  if (garantiaTotalWithInterestVES >= retroactivoTotalVES) {
    chosenSystem = 'garantia';
    severancePayableGrossVES = garantiaTotalWithInterestVES;
    comparisonExplanation = `Resulta mayor el régimen de Garantía con días adicionales e intereses (Bs. ${garantiaTotalWithInterestVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}) frente al cálculo retroactivo (Bs. ${retroactivoTotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}). Se liquida según Art. 142 literal a y b.`;
  } else {
    chosenSystem = 'retroactivo';
    severancePayableGrossVES = retroactivoTotalVES;
    comparisonExplanation = `Resulta mayor el régimen Retroactivo (Bs. ${retroactivoTotalVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por ${retroactivoDays} días a último salario integral) frente a la Garantía acumulada (Bs. ${garantiaTotalWithInterestVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}). Se liquida según Art. 142 literal c.`;
  }

  const netSeverancePayableVES = Math.max(0, severancePayableGrossVES - advancesReceivedVES);

  return {
    seniority,
    integralSalary,
    garantiaQuartersCount: quartersCount,
    garantiaBaseDays,
    garantiaAdditionalDays,
    garantiaTotalDays,
    garantiaPrincipalVES,
    garantiaInterestVES,
    garantiaTotalWithInterestVES,
    retroactivoYearsFactor,
    retroactivoDays,
    retroactivoTotalVES,
    isUnder3Months: false,
    under3MonthsDays: 0,
    under3MonthsTotalVES: 0,
    chosenSystem,
    comparisonExplanation,
    severancePayableGrossVES,
    advancesDeductedVES: advancesReceivedVES,
    netSeverancePayableVES,
  };
}

/**
 * Calculates a single payroll slip for an employee.
 */
export function calculatePayrollSlip(
  employee: Employee,
  periodFrequency: 'quincenal' | 'mensual',
  params: LaborMunicipalParams,
  overtimeOrBonusesVES: number = 0,
  otherDeductionsVES: number = 0
): PayrollSlip {
  const factor = periodFrequency === 'quincenal' ? 0.5 : 1;
  const baseSalaryPeriodVES = (employee.monthlySalaryVES || 0) * factor;
  const foodAllowanceVES = (params.foodAllowanceMonthlyVES || 1800) * factor;
  const totalEarningsVES = baseSalaryPeriodVES + foodAllowanceVES + overtimeOrBonusesVES;

  // IVSS Trabajador 4% (tope legal 5 SMU)
  const smu = params.minUrbanSalaryVES || 130;
  const ivssCapMonthly = (params.ivssCapSalaries || 5) * smu;
  const ivssSubjectMonthly = Math.min(employee.monthlySalaryVES, ivssCapMonthly);
  const ivssWorkerVES = ivssSubjectMonthly * factor * ((params.ivssWorkerRate || 4) / 100);

  // Paro Forzoso Trabajador 0.5% (tope legal 10 SMU)
  const paroForzosoCapMonthly = (params.paroForzosoCapSalaries || 10) * smu;
  const paroForzosoSubjectMonthly = Math.min(employee.monthlySalaryVES, paroForzosoCapMonthly);
  const paroForzosoWorkerVES =
    paroForzosoSubjectMonthly * factor * ((params.paroForzosoWorkerRate || 0.5) / 100);

  // FAOV Trabajador 1% (sobre salario normal devengado en el período)
  const faovWorkerVES = baseSalaryPeriodVES * ((params.faovWorkerRate || 1) / 100);

  const totalDeductionsVES =
    ivssWorkerVES + paroForzosoWorkerVES + faovWorkerVES + otherDeductionsVES;
  const netPayVES = totalEarningsVES - totalDeductionsVES;

  // Aportes Patronales
  // IVSS Patronal según riesgo: Clase 1=9%, Clase 2=10%, Clase 3=11%
  let ivssEmployerRate = 10;
  if (params.ivssRiskClass === 1) ivssEmployerRate = 9;
  else if (params.ivssRiskClass === 3) ivssEmployerRate = 11;

  const ivssEmployerVES = ivssSubjectMonthly * factor * (ivssEmployerRate / 100);
  const paroForzosoEmployerVES =
    paroForzosoSubjectMonthly * factor * ((params.paroForzosoEmployerRate || 2) / 100);
  const faovEmployerVES = baseSalaryPeriodVES * ((params.faovEmployerRate || 2) / 100);
  const incesEmployerVES = baseSalaryPeriodVES * ((params.incesEmployerRate || 2) / 100);

  const totalEmployerContributionsVES =
    ivssEmployerVES + paroForzosoEmployerVES + faovEmployerVES + incesEmployerVES;

  return {
    id: `slip-${employee.id}-${Date.now()}`,
    employeeId: employee.id,
    employeeName: `${employee.firstName} ${employee.lastName}`,
    employeeIdNumber: employee.idNumber,
    position: employee.position,
    hireDate: employee.hireDate,
    monthlySalaryVES: employee.monthlySalaryVES,
    baseSalaryPeriodVES,
    foodAllowanceVES,
    overtimeOrBonusesVES,
    totalEarningsVES,
    ivssWorkerVES,
    paroForzosoWorkerVES,
    faovWorkerVES,
    islrWorkerVES: 0,
    otherDeductionsVES,
    totalDeductionsVES,
    netPayVES,
    ivssEmployerVES,
    paroForzosoEmployerVES,
    faovEmployerVES,
    incesEmployerVES,
    totalEmployerContributionsVES,
  };
}

/**
 * Calculates annual profit sharing (utilidades) for an employee.
 */
export function calculateEmployeeProfitSharing(
  employee: Employee,
  fiscalYear: number,
  params: LaborMunicipalParams,
  advancesReceivedVES: number = 0
): {
  daysOfProfitSharing: number;
  monthsCounted: number;
  isFractionalYear: boolean;
  grossAmountVES: number;
  incesWorkerRate: number;
  incesWorkerDeductionVES: number;
  advancesDeductedVES: number;
  netPayableVES: number;
} {
  const safeMonthly = Math.max(0, safeNumber(employee.monthlySalaryVES, 0));
  const normalDailySalaryVES = safeMonthly / 30;
  const customDays = safeNumber(employee.profitSharingDaysCustom, 0);
  const daysOfProfitSharing =
    customDays > 0
      ? customDays
      : Math.max(15, safeNumber(params?.profitSharingDaysLOTTT, 30));

  // Check hire year safely
  const hireDateObj = new Date(safeDateStr(employee.hireDate));
  const hireYear = Number.isNaN(hireDateObj.getTime()) ? new Date().getFullYear() : hireDateObj.getFullYear();
  const hireMonth = Number.isNaN(hireDateObj.getTime()) ? 0 : hireDateObj.getMonth();

  let monthsCounted = 12;
  let isFractionalYear = false;

  if (hireYear === fiscalYear) {
    isFractionalYear = true;
    monthsCounted = Math.max(1, 12 - hireMonth);
  } else if (hireYear > fiscalYear) {
    isFractionalYear = true;
    monthsCounted = 0;
  }

  // LOTTT Art. 131: Días proporcionales a meses trabajados
  const fractionalDays = (daysOfProfitSharing * monthsCounted) / 12;
  const grossAmountVES = fractionalDays * normalDailySalaryVES;

  // Aporte del trabajador al INCES sobre utilidades (0,5%)
  const incesWorkerRate = params?.incesWorkerRate !== undefined ? safeNumber(params.incesWorkerRate, 0.5) : 0.5;
  const incesWorkerDeductionVES = grossAmountVES * (incesWorkerRate / 100);
  const safeAdvances = Math.max(0, safeNumber(advancesReceivedVES, 0));

  const netPayableVES = Math.max(0, grossAmountVES - incesWorkerDeductionVES - safeAdvances);

  return {
    daysOfProfitSharing,
    monthsCounted,
    isFractionalYear,
    grossAmountVES,
    incesWorkerRate,
    incesWorkerDeductionVES,
    advancesDeductedVES: safeAdvances,
    netPayableVES,
  };
}

/**
 * Full settlement termination calculation (Finiquito de Liquidación por Egreso).
 */
export function calculateFullSettlement(
  employee: Employee,
  terminationDateStr: string,
  reason: NonNullable<Employee['terminationReason']> = 'renuncia',
  params: LaborMunicipalParams,
  advancesSeveranceVES: number = 0,
  advancesProfitSharingVES: number = 0,
  otherDeductionsVES: number = 0
): SettlementRecord {
  const safeTermStr = safeDateStr(terminationDateStr, true);
  const safeAdvSev = Math.max(0, safeNumber(advancesSeveranceVES, 0));
  const safeAdvProf = Math.max(0, safeNumber(advancesProfitSharingVES, 0));
  const safeOtherDed = Math.max(0, safeNumber(otherDeductionsVES, 0));

  const dualSeverance = calculateDualSeverance(
    employee,
    safeTermStr,
    params,
    safeAdvSev
  );
  const seniority = dualSeverance.seniority;
  const integralSalary = dualSeverance.integralSalary;
  const normalDailySalaryVES = integralSalary.normalSalaryDailyVES;

  // Vacaciones vencidas y fraccionadas (Art. 190 y 191 LOTTT):
  const vacationBaseDays = Math.min(30, 15 + Math.max(0, seniority.years - 1));
  const vacationFractionalDays = (vacationBaseDays * Math.max(1, seniority.months)) / 12;
  const vacationPendingDays = Number(vacationFractionalDays.toFixed(2));
  const vacationPendingAmountVES = vacationPendingDays * normalDailySalaryVES;

  // Bono vacacional vencido y fraccionado (Art. 192 LOTTT):
  const vacationBonusBaseDays = Math.min(30, safeNumber(params?.vacationBonusBaseDaysLOTTT, 15) + Math.max(0, seniority.years - 1));
  const vacationBonusFractionalDays = (vacationBonusBaseDays * Math.max(1, seniority.months)) / 12;
  const vacationBonusDaysDue = Number(vacationBonusFractionalDays.toFixed(2));
  const vacationBonusAmountVES = vacationBonusDaysDue * normalDailySalaryVES;

  // Utilidades fraccionadas del año fiscal en curso:
  const termDateObj = new Date(safeTermStr);
  const currentFiscalYear = Number.isNaN(termDateObj.getTime())
    ? new Date().getFullYear()
    : termDateObj.getFullYear();
  const profitSharingCalc = calculateEmployeeProfitSharing(
    employee,
    currentFiscalYear,
    params,
    safeAdvProf
  );

  const severancePayableGrossVES = dualSeverance.severancePayableGrossVES;

  // Totales
  const totalGrossVES =
    severancePayableGrossVES +
    vacationPendingAmountVES +
    vacationBonusAmountVES +
    profitSharingCalc.grossAmountVES;

  const totalDeductionsVES =
    safeAdvSev +
    safeAdvProf +
    profitSharingCalc.incesWorkerDeductionVES +
    safeOtherDed;

  const totalNetSettlementVES = Math.max(0, totalGrossVES - totalDeductionsVES);

  // Fecha límite de pago: 5 días continuos según Art. 142 LOTTT
  const safeTermDate = Number.isNaN(termDateObj.getTime()) ? new Date() : termDateObj;
  const paymentDaysLimit = Math.max(1, safeNumber(params?.settlementPaymentDaysLimit, 5));
  const deadlineDateObj = new Date(safeTermDate.getTime() + paymentDaysLimit * 86400000);
  const paymentDeadlineDate = Number.isNaN(deadlineDateObj.getTime())
    ? safeTermStr
    : deadlineDateObj.toISOString().split('T')[0];

  return {
    id: `settle-${employee.id}-${Date.now()}`,
    companyId: employee.companyId,
    employeeId: employee.id,
    employeeName: `${employee.firstName} ${employee.lastName}`,
    employeeIdNumber: employee.idNumber,
    position: employee.position,
    hireDate: employee.hireDate,
    terminationDate: safeTermStr,
    terminationReason: reason,
    yearsServed: seniority.years,
    monthsServed: seniority.months,
    daysServed: seniority.days,
    totalDaysServed: seniority.totalDays,
    normalSalaryMonthlyVES: safeNumber(employee.monthlySalaryVES, 0),
    normalSalaryDailyVES: normalDailySalaryVES,
    vacationBonusDays: integralSalary.vacationBonusDays,
    profitSharingDays: integralSalary.profitSharingDays,
    alicuotaBonoVacacionalDiariaVES: integralSalary.alicuotaBonoVacacionalDiariaVES,
    alicuotaUtilidadesDiariaVES: integralSalary.alicuotaUtilidadesDiariaVES,
    integralSalaryDailyVES: integralSalary.integralSalaryDailyVES,
    integralSalaryMonthlyVES: integralSalary.integralSalaryMonthlyVES,
    severanceGarantiaTotalVES: dualSeverance.garantiaTotalWithInterestVES,
    severanceGarantiaDays: dualSeverance.garantiaBaseDays,
    severanceGarantiaAdditionalDays: dualSeverance.garantiaAdditionalDays,
    severanceInterestVES: dualSeverance.garantiaInterestVES,
    severanceRetroactivoTotalVES: dualSeverance.retroactivoTotalVES,
    severanceRetroactivoDays: dualSeverance.retroactivoDays,
    severanceChosenSystem: dualSeverance.chosenSystem,
    severanceComparisonExplanation: dualSeverance.comparisonExplanation,
    severancePayableGrossVES,
    vacationPendingDays,
    vacationPendingAmountVES,
    vacationBonusDaysDue,
    vacationBonusAmountVES,
    profitSharingMonths: profitSharingCalc.monthsCounted,
    profitSharingAmountVES: profitSharingCalc.grossAmountVES,
    incesWorkerDeductionUtilidadesVES: profitSharingCalc.incesWorkerDeductionVES,
    advancesSeveranceDeductedVES: advancesSeveranceVES,
    advancesProfitSharingDeductedVES: advancesProfitSharingVES,
    otherDeductionsVES,
    totalGrossVES,
    totalDeductionsVES,
    totalNetSettlementVES,
    paymentDeadlineDate,
    status: 'borrador',
    createdAt: new Date().toISOString(),
  };
}
