/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Users,
  Briefcase,
  Calendar,
  DollarSign,
  FileText,
  Calculator,
  ShieldCheck,
  AlertTriangle,
  Scale,
  Award,
  Sparkles,
  Plus,
  Trash2,
  Edit2,
  CheckCircle2,
  Printer,
  FileCheck2,
  ExternalLink,
  Info,
  Clock,
  Layers,
  Landmark,
  Building2,
  ArrowRight,
  TrendingUp,
  Percent,
  Check,
  X,
  FileSpreadsheet,
  Download,
  Share2,
} from 'lucide-react';
import {
  Company,
  Employee,
  PayrollPeriod,
  PayrollSlip,
  BenefitAdvance,
  TrustQuarterlyRecord,
  SettlementRecord,
  LaborMunicipalParams,
  DEFAULT_LABOR_MUNICIPAL_PARAMS,
} from '../types/accounting';
import {
  calculateSeniority,
  calculateIntegralSalary,
  calculateDualSeverance,
  calculatePayrollSlip,
  calculateEmployeeProfitSharing,
  calculateFullSettlement,
} from '../utils/lotttCalculations';
import { GoogleDriveService } from '../services/GoogleDriveService';
import {
  ReceiptCorporateHeader,
  ReceiptWorkerInfoGrid,
  ReceiptSignatureFooter,
  exportReceiptToWordDoc,
  formatMoneyVES,
  formatMoneyUSD,
} from './ReceiptLetterhead';

interface Props {
  activeCompany: Company;
  employees: Employee[];
  payrollPeriods: PayrollPeriod[];
  benefitAdvances: BenefitAdvance[];
  settlements: SettlementRecord[];
  bcvRate: number;
  onSaveEmployee: (employee: Employee) => void;
  onDeleteEmployee: (id: string) => void;
  onSavePayrollPeriod: (period: PayrollPeriod) => void;
  onSaveBenefitAdvance: (advance: BenefitAdvance) => void;
  onDeleteBenefitAdvance: (id: string) => void;
  onSaveSettlement: (settlement: SettlementRecord) => void;
  onUpdateCompany: (company: Company) => void;
  onGeneratePayrollJournalEntry?: (period: PayrollPeriod) => void;
  onGenerateSettlementJournalEntry?: (settlement: SettlementRecord) => void;
  onFeedPayrollToObligations?: (period: PayrollPeriod) => void;
  onNavigateToModule?: (module: string) => void;
  onNavigateToObligations?: () => void;
  onNavigateToDiario?: () => void;
}

export const PayrollAndBenefitsManager: React.FC<Props> = ({
  activeCompany,
  employees,
  payrollPeriods,
  benefitAdvances,
  settlements,
  bcvRate,
  onSaveEmployee,
  onDeleteEmployee,
  onSavePayrollPeriod,
  onSaveBenefitAdvance,
  onDeleteBenefitAdvance,
  onSaveSettlement,
  onUpdateCompany,
  onGeneratePayrollJournalEntry,
  onGenerateSettlementJournalEntry,
  onFeedPayrollToObligations,
  onNavigateToModule,
  onNavigateToObligations,
  onNavigateToDiario,
}) => {
  // Active Tab
  const [activeTab, setActiveTab] = useState<
    'trabajadores' | 'nomina' | 'prestaciones' | 'fideicomiso' | 'utilidades' | 'liquidaciones'
  >('trabajadores');

  // Filter & Search
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeStatusFilter, setEmployeeStatusFilter] = useState<'todos' | 'activo' | 'egresado'>(
    'activo'
  );

  // Selected entities for modals
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isEmployeeModalOpen, setIsEmployeeModalOpen] = useState(false);
  const [isAdvanceModalOpen, setIsAdvanceModalOpen] = useState(false);
  const [isSettlementModalOpen, setIsSettlementModalOpen] = useState(false);
  const [isParamsModalOpen, setIsParamsModalOpen] = useState(false);
  const [isPaySlipViewerOpen, setIsPaySlipViewerOpen] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<PayrollSlip | null>(null);
  const [selectedSlipPeriodInfo, setSelectedSlipPeriodInfo] = useState<{
    frequency: 'quincenal' | 'mensual';
    periodNumber: number;
    startDate: string;
    endDate: string;
    paymentDate: string;
  } | null>(null);
  const [isProfitSharingReceiptOpen, setIsProfitSharingReceiptOpen] = useState(false);
  const [selectedProfitSharingReceipt, setSelectedProfitSharingReceipt] = useState<{
    employee: Employee;
    fiscalYear: number;
    daysOfProfitSharing: number;
    monthsCounted: number;
    isFractionalYear: boolean;
    grossAmountVES: number;
    incesWorkerRate: number;
    incesWorkerDeductionVES: number;
    advancesDeductedVES: number;
    netPayableVES: number;
  } | null>(null);
  const [isSettlementDocOpen, setIsSettlementDocOpen] = useState(false);
  const [selectedSettlementForDoc, setSelectedSettlementForDoc] = useState<SettlementRecord | null>(
    null
  );
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [confirmModalData, setConfirmModalData] = useState<{
    title: string;
    message: string;
    details?: string[];
    onConfirm: () => void;
  } | null>(null);
  const [docExportNotice, setDocExportNotice] = useState<string | null>(null);
  const [sectionNotice, setSectionNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [empModalError, setEmpModalError] = useState<string | null>(null);
  const [advModalError, setAdvModalError] = useState<string | null>(null);
  const [settleModalError, setSettleModalError] = useState<string | null>(null);

  const isAnyPrintableDocModalOpen =
    (isPaySlipViewerOpen && !!selectedSlip) ||
    (isSettlementDocOpen && !!selectedSettlementForDoc) ||
    (isProfitSharingReceiptOpen && !!selectedProfitSharingReceipt);

  // Parameters
  const params: LaborMunicipalParams =
    activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS;
  const [draftParams, setDraftParams] = useState<LaborMunicipalParams>({ ...params });

  // Employee Form state
  const [empForm, setEmpForm] = useState<Partial<Employee>>({
    firstName: '',
    lastName: '',
    idNumber: 'V-',
    hireDate: new Date().toISOString().split('T')[0],
    position: '',
    monthlySalaryVES: 15000,
    contractType: 'indeterminado',
    status: 'activo',
    bankName: 'Banco Mercantil',
    bankAccountNumber: '',
    fideicomisoOption: 'contabilidad_empresa',
    notes: '',
  });

  // Advance Form state
  const [advForm, setAdvForm] = useState<{
    employeeId: string;
    type: 'prestaciones' | 'utilidades';
    date: string;
    amountVES: number;
    reason: string;
    voucherReference: string;
    bankUsed: string;
  }>({
    employeeId: '',
    type: 'prestaciones',
    date: new Date().toISOString().split('T')[0],
    amountVES: 5000,
    reason: 'Anticipo para vivienda / salud (Art. 144 LOTTT)',
    voucherReference: '',
    bankUsed: 'Banco Mercantil',
  });

  // Payroll Period Generator state
  const [payrollFreq, setPayrollFreq] = useState<'quincenal' | 'mensual'>('quincenal');
  const [payrollNumber, setPayrollNumber] = useState<number>(1);
  const [payrollMonth, setPayrollMonth] = useState<number>(new Date().getMonth() + 1);
  const [payrollYear, setPayrollYear] = useState<number>(new Date().getFullYear());
  const [payrollStartDate, setPayrollStartDate] = useState<string>(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [payrollEndDate, setPayrollEndDate] = useState<string>(
    new Date(new Date().getFullYear(), new Date().getMonth(), 15).toISOString().split('T')[0]
  );
  const [payrollPayDate, setPayrollPayDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  // Settlement Form state
  const [settleForm, setSettleForm] = useState<{
    employeeId: string;
    terminationDate: string;
    reason: Employee['terminationReason'];
    advancesSeveranceVES: number;
    advancesProfitSharingVES: number;
    otherDeductionsVES: number;
  }>({
    employeeId: '',
    terminationDate: new Date().toISOString().split('T')[0],
    reason: 'renuncia',
    advancesSeveranceVES: 0,
    advancesProfitSharingVES: 0,
    otherDeductionsVES: 0,
  });

  // Filtered employees for this company
  const companyEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (e.companyId !== activeCompany.id) return false;
      if (employeeStatusFilter !== 'todos' && e.status !== employeeStatusFilter) return false;
      if (employeeSearch.trim()) {
        const q = employeeSearch.toLowerCase();
        const matchName = `${e.firstName} ${e.lastName}`.toLowerCase().includes(q);
        const matchId = e.idNumber.toLowerCase().includes(q);
        const matchPos = e.position.toLowerCase().includes(q);
        return matchName || matchId || matchPos;
      }
      return true;
    });
  }, [employees, activeCompany.id, employeeStatusFilter, employeeSearch]);

  const activeEmployeesList = useMemo(() => {
    return employees.filter((e) => e.companyId === activeCompany.id && e.status === 'activo');
  }, [employees, activeCompany.id]);

  // Total monthly payroll normal base
  const totalMonthlyPayrollNormalVES = useMemo(() => {
    return activeEmployeesList.reduce((sum, e) => sum + (e.monthlySalaryVES || 0), 0);
  }, [activeEmployeesList]);

  // Generated Payroll Slips Preview
  const currentPayrollSlipsPreview = useMemo(() => {
    return activeEmployeesList.map((emp) => {
      return calculatePayrollSlip(emp, payrollFreq, params, 0, 0);
    });
  }, [activeEmployeesList, payrollFreq, params]);

  const totalPayrollEarningsVES = currentPayrollSlipsPreview.reduce(
    (s, sl) => s + sl.totalEarningsVES,
    0
  );
  const totalPayrollDeductionsVES = currentPayrollSlipsPreview.reduce(
    (s, sl) => s + sl.totalDeductionsVES,
    0
  );
  const totalPayrollNetPayVES = currentPayrollSlipsPreview.reduce((s, sl) => s + sl.netPayVES, 0);
  const totalPayrollEmployerCostVES = currentPayrollSlipsPreview.reduce(
    (s, sl) => s + sl.totalEmployerContributionsVES,
    0
  );

  // Filtered Advances for active company
  const companyAdvances = useMemo(() => {
    return benefitAdvances.filter((a) => a.companyId === activeCompany.id);
  }, [benefitAdvances, activeCompany.id]);

  // Consolidated Monthly Parafiscales & LOTTT Dual/Fideicomiso Summary
  const consolidatedLaborSummary = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    let ivssWorker = 0;
    let ivssEmployer = 0;
    let paroWorker = 0;
    let paroEmployer = 0;
    let faovWorker = 0;
    let faovEmployer = 0;
    let incesEmployer = 0;
    let totalDualNetVES = 0;
    let totalGarantiaInterestVES = 0;

    for (const emp of activeEmployeesList) {
      const monthlySlip = calculatePayrollSlip(emp, 'mensual', params, 0, 0);
      ivssWorker += monthlySlip.ivssWorkerVES;
      ivssEmployer += monthlySlip.ivssEmployerVES;
      paroWorker += monthlySlip.paroForzosoWorkerVES;
      paroEmployer += monthlySlip.paroForzosoEmployerVES;
      faovWorker += monthlySlip.faovWorkerVES;
      faovEmployer += monthlySlip.faovEmployerVES;
      incesEmployer += monthlySlip.incesEmployerVES;

      const sevAdvances = companyAdvances
        .filter((a) => a.employeeId === emp.id && a.type === 'prestaciones')
        .reduce((s, a) => s + a.amountVES, 0);
      const dual = calculateDualSeverance(emp, todayStr, params, sevAdvances);
      totalDualNetVES += dual.netSeverancePayableVES;
      totalGarantiaInterestVES += dual.garantiaInterestVES;
    }

    const issoRatePct =
      params.ivssRiskClass === 1 ? 0.75 : params.ivssRiskClass === 3 ? 3.0 : 1.5;
    const issoMonthlyVES = totalMonthlyPayrollNormalVES * (issoRatePct / 100);
    const totalEmployerMonthlyParafiscalesVES =
      ivssEmployer + paroEmployer + faovEmployer + incesEmployer + issoMonthlyVES;

    return {
      ivssWorker,
      ivssEmployer,
      paroWorker,
      paroEmployer,
      ivssCombinedTotal: ivssWorker + ivssEmployer + paroWorker + paroEmployer,
      faovWorker,
      faovEmployer,
      faovTotal: faovWorker + faovEmployer,
      incesEmployer,
      incesQuarterlyEstimate: incesEmployer * 3,
      issoRatePct,
      issoMonthlyVES,
      totalDualNetVES,
      totalGarantiaInterestVES,
      totalEmployerMonthlyParafiscalesVES,
    };
  }, [activeEmployeesList, params, companyAdvances, totalMonthlyPayrollNormalVES]);

  // Filtered Settlements for active company
  const companySettlements = useMemo(() => {
    return settlements.filter((s) => s.companyId === activeCompany.id);
  }, [settlements, activeCompany.id]);

  // Open Add/Edit Employee Modal
  const handleOpenAddEmployee = () => {
    setEmpForm({
      firstName: '',
      lastName: '',
      idNumber: 'V-',
      hireDate: new Date().toISOString().split('T')[0],
      position: '',
      monthlySalaryVES: 15000,
      contractType: 'indeterminado',
      status: 'activo',
      bankName: 'Banco Mercantil',
      bankAccountNumber: '',
      fideicomisoOption: 'contabilidad_empresa',
      notes: '',
    });
    setSelectedEmployee(null);
    setIsEmployeeModalOpen(true);
  };

  const handleOpenEditEmployee = (emp: Employee) => {
    setSelectedEmployee(emp);
    setEmpForm({ ...emp });
    setIsEmployeeModalOpen(true);
  };

  // Submit Employee
  const handleSaveEmployeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEmpModalError(null);
    if (!empForm.firstName?.trim() || !empForm.lastName?.trim() || !empForm.idNumber?.trim()) {
      setEmpModalError('Por favor complete los campos obligatorios del trabajador.');
      return;
    }

    // Safety check: idNumber and bankAccountNumber are identifiers, not amounts
    const cleanId = empForm.idNumber.trim().toUpperCase();
    const cleanBank = (empForm.bankAccountNumber || '').trim().replace(/\s+/g, '');

    const newEmp: Employee = {
      id: selectedEmployee ? selectedEmployee.id : `emp-${Date.now()}`,
      companyId: activeCompany.id,
      firstName: empForm.firstName.trim(),
      lastName: empForm.lastName.trim(),
      idNumber: cleanId,
      hireDate: empForm.hireDate || new Date().toISOString().split('T')[0],
      position: empForm.position?.trim() || 'Colaborador',
      monthlySalaryVES: parseFloat(String(empForm.monthlySalaryVES)) || 0,
      contractType: empForm.contractType || 'indeterminado',
      status: empForm.status || 'activo',
      terminationDate: empForm.terminationDate,
      terminationReason: empForm.terminationReason,
      bankName: empForm.bankName,
      bankAccountNumber: cleanBank,
      vacationBonusDaysCustom: empForm.vacationBonusDaysCustom
        ? Number(empForm.vacationBonusDaysCustom)
        : undefined,
      profitSharingDaysCustom: empForm.profitSharingDaysCustom
        ? Number(empForm.profitSharingDaysCustom)
        : undefined,
      fideicomisoOption: empForm.fideicomisoOption || 'contabilidad_empresa',
      fideicomisoBankName: empForm.fideicomisoBankName,
      fideicomisoAccountNumber: empForm.fideicomisoAccountNumber,
      notes: empForm.notes?.trim(),
      createdAt: selectedEmployee?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    onSaveEmployee(newEmp);
    setEmpModalError(null);
    setIsEmployeeModalOpen(false);
  };

  // Submit Payroll Period
  const handleConfirmAndSavePayroll = () => {
    setSectionNotice(null);
    if (activeEmployeesList.length === 0) {
      setSectionNotice({ type: 'error', text: 'No hay trabajadores activos para procesar la nómina.' });
      return;
    }

    setConfirmModalData({
      title: 'Confirmar y Guardar Nómina',
      message: `¿Desea registrar formalmente la Nómina ${payrollFreq === 'quincenal' ? 'Quincenal' : 'Mensual'} N° ${payrollNumber} (${activeEmployeesList.length} trabajadores)?`,
      details: [
        `Período: ${payrollStartDate} al ${payrollEndDate}`,
        `Total Asignaciones: Bs. ${totalPayrollEarningsVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Total Deducciones Personal: Bs. ${totalPayrollDeductionsVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Neto a Transferir: Bs. ${totalPayrollNetPayVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Aportes Patronales Causados: Bs. ${totalPayrollEmployerCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      ],
      onConfirm: () => {
        const newPeriod: PayrollPeriod = {
          id: `pay-${Date.now()}`,
          companyId: activeCompany.id,
          frequency: payrollFreq,
          periodNumber: payrollNumber,
          year: payrollYear,
          month: payrollMonth,
          periodStartDate: payrollStartDate,
          periodEndDate: payrollEndDate,
          paymentDate: payrollPayDate,
          status: 'confirmada',
          slips: currentPayrollSlipsPreview,
          totalGrossSalaryVES: currentPayrollSlipsPreview.reduce(
            (s, sl) => s + sl.baseSalaryPeriodVES,
            0
          ),
          totalFoodAllowanceVES: currentPayrollSlipsPreview.reduce(
            (s, sl) => s + sl.foodAllowanceVES,
            0
          ),
          totalWorkerDeductionsVES: totalPayrollDeductionsVES,
          totalNetPayVES: totalPayrollNetPayVES,
          totalEmployerCostVES: totalPayrollEmployerCostVES,
          createdAt: new Date().toISOString(),
        };

        onSavePayrollPeriod(newPeriod);

        // Feed obligations calendar if callback provided
        if (onFeedPayrollToObligations) {
          onFeedPayrollToObligations(newPeriod);
        }

        setIsConfirmModalOpen(false);
      },
    });
    setIsConfirmModalOpen(true);
  };

  // Submit Benefit Advance
  const handleSaveAdvanceSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdvModalError(null);
    if (!advForm.employeeId || advForm.amountVES <= 0) {
      setAdvModalError('Seleccione un trabajador e ingrese un monto válido de anticipo.');
      return;
    }

    const emp = employees.find((e) => e.id === advForm.employeeId);
    if (!emp) {
      setAdvModalError('Trabajador seleccionado no encontrado.');
      return;
    }

    setConfirmModalData({
      title: 'Confirmar Registro de Anticipo',
      message: `¿Registrar anticipo de ${advForm.type === 'prestaciones' ? 'Prestaciones Sociales' : 'Utilidades'} para ${emp.firstName} ${emp.lastName}?`,
      details: [
        `Monto: Bs. ${advForm.amountVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Cédula: ${emp.idNumber}`,
        `Motivo: ${advForm.reason}`,
      ],
      onConfirm: () => {
        const newAdv: BenefitAdvance = {
          id: `adv-${Date.now()}`,
          companyId: activeCompany.id,
          employeeId: emp.id,
          employeeName: `${emp.firstName} ${emp.lastName}`,
          type: advForm.type,
          date: advForm.date,
          amountVES: advForm.amountVES,
          reason: advForm.reason.trim(),
          voucherReference: advForm.voucherReference.trim(),
          bankUsed: advForm.bankUsed,
          createdAt: new Date().toISOString(),
        };

        onSaveBenefitAdvance(newAdv);
        setIsAdvanceModalOpen(false);
        setIsConfirmModalOpen(false);
      },
    });
    setIsConfirmModalOpen(true);
  };

  // Submit Settlement (Finiquito)
  const handleProcessSettlementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSettleModalError(null);
    if (!settleForm.employeeId) {
      setSettleModalError('Seleccione un trabajador para liquidar.');
      return;
    }

    const emp = employees.find((e) => e.id === settleForm.employeeId);
    if (!emp) {
      setSettleModalError('Trabajador seleccionado no encontrado.');
      return;
    }

    // Automatic calculation of full settlement
    const settlementRecord = calculateFullSettlement(
      emp,
      settleForm.terminationDate,
      settleForm.reason,
      params,
      settleForm.advancesSeveranceVES,
      settleForm.advancesProfitSharingVES,
      settleForm.otherDeductionsVES
    );

    setConfirmModalData({
      title: 'Confirmar Liquidación de Trabajador',
      message: `¿Proceder con la liquidación por finiquito de ${emp.firstName} ${emp.lastName} (${emp.idNumber})?`,
      details: [
        `Causa de Egreso: ${(settleForm.reason || 'renuncia').replace(/_/g, ' ').toUpperCase()}`,
        `Antigüedad: ${settlementRecord.yearsServed} años, ${settlementRecord.monthsServed} meses, ${settlementRecord.daysServed} días`,
        `Sistema Prestaciones Aplicado: ${settlementRecord.severanceChosenSystem.toUpperCase()}`,
        `Monto Prestaciones: Bs. ${settlementRecord.severancePayableGrossVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Total Finiquito Neto a Pagar: Bs. ${settlementRecord.totalNetSettlementVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        `Fecha Límite Legal de Pago: ${settlementRecord.paymentDeadlineDate}`,
      ],
      onConfirm: () => {
        onSaveSettlement(settlementRecord);

        // Update employee status to egresado
        const updatedEmp: Employee = {
          ...emp,
          status: 'egresado',
          terminationDate: settleForm.terminationDate,
          terminationReason: settleForm.reason,
          updatedAt: new Date().toISOString(),
        };
        onSaveEmployee(updatedEmp);

        setIsSettlementModalOpen(false);
        setIsConfirmModalOpen(false);

        // Open Document Viewer
        setSelectedSettlementForDoc(settlementRecord);
        setIsSettlementDocOpen(true);
      },
    });
    setIsConfirmModalOpen(true);
  };

  // Export Settlement to Google Docs
  const [isExportingToDocs, setIsExportingToDocs] = useState(false);
  const handleExportSettlementToDocs = async (settlement: SettlementRecord) => {
    setDocExportNotice(null);
    if (!GoogleDriveService.isConnected()) {
      setDocExportNotice(
        'Para exportar directamente a Google Docs, conecte su cuenta de Google Workspace en la barra superior, o utilice "Exportar Office (.doc)" / "Imprimir / PDF".'
      );
      return;
    }

    setIsExportingToDocs(true);
    try {
      const docTitle = `Liquidación Laboral - ${settlement.employeeName} - ${settlement.employeeIdNumber}`;
      const docContent = generateSettlementDocPlainText(settlement, activeCompany);
      const res = await GoogleDriveService.generateDocumentInGoogleDocs(
        docTitle,
        docContent,
        'Actas',
        activeCompany.name
      );
      if (res && res.documentUrl) {
        setDocExportNotice(`Documento creado en Google Docs correctamente.`);
      } else {
        setDocExportNotice('Documento creado en su Google Drive.');
      }
    } catch (err) {
      console.error(err);
      setDocExportNotice(
        'No se pudo exportar a Google Docs. Puede descargar en Office (.doc) o imprimir en PDF.'
      );
    } finally {
      setIsExportingToDocs(false);
    }
  };

  // Helper text for plain text settlement document
  const generateSettlementDocPlainText = (s: SettlementRecord, c: Company) => {
    const taxpayerType = c.isSpecialTaxpayer ? 'Contribuyente Especial' : 'Contribuyente Ordinario';
    const usdEq = formatMoneyUSD(s.totalNetSettlementVES, bcvRate);
    return `
FINIQUITO DE LIQUIDACIÓN Y PAGO DE PRESTACIONES SOCIALES (ART. 106 Y 142 LOTTT)
(Ley Orgánica del Trabajo, los Trabajadores y las Trabajadoras - LOTTT)

RAZÓN SOCIAL: ${c.name}
RIF: ${c.rif} • RÉGIMEN: ${taxpayerType}
DIRECCIÓN FISCAL: ${c.address || 'Domicilio fiscal registrado'}
${c.phone ? `TELÉFONO: ${c.phone}` : ''} ${c.email ? `• CORREO: ${c.email}` : ''}

DATOS DEL TRABAJADOR:
Nombre y Apellido: ${s.employeeName}
Cédula de Identidad: ${s.employeeIdNumber}
Cargo Desempeñado: ${s.position}
Fecha de Ingreso: ${s.hireDate}
Fecha de Egreso: ${s.terminationDate}
Causa de Terminación: ${s.terminationReason.replace(/_/g, ' ').toUpperCase()}
Tiempo de Servicio: ${s.yearsServed} años, ${s.monthsServed} meses, ${s.daysServed} días

BASES DE CÁLCULO SALARIAL:
Salario Normal Mensual: Bs. ${s.normalSalaryMonthlyVES.toFixed(2)}
Salario Normal Diario: Bs. ${s.normalSalaryDailyVES.toFixed(2)}
Alícuota Diaria Bono Vacacional: Bs. ${s.alicuotaBonoVacacionalDiariaVES.toFixed(2)}
Alícuota Diaria Utilidades: Bs. ${s.alicuotaUtilidadesDiariaVES.toFixed(2)}
SALARIO INTEGRAL DIARIO (Art. 122 LOTTT): Bs. ${s.integralSalaryDailyVES.toFixed(2)}

SISTEMA DUAL DE PRESTACIONES SOCIALES (Art. 142 LOTTT):
- Opción Garantía (lit. a y b): Bs. ${s.severanceGarantiaTotalVES.toFixed(2)}
- Opción Retroactivo (lit. c): Bs. ${s.severanceRetroactivoTotalVES.toFixed(2)}
Régimen Aplicado: ${s.severanceChosenSystem.toUpperCase()} (Monto Mayor por Ley)
Monto Bruto Prestaciones Sociales: Bs. ${s.severancePayableGrossVES.toFixed(2)}

OTROS CONCEPTOS LABORALES CAUSADOS:
- Vacaciones Fraccionadas (${s.vacationPendingDays} días): Bs. ${s.vacationPendingAmountVES.toFixed(2)}
- Bono Vacacional Fraccionado (${s.vacationBonusDaysDue} días): Bs. ${s.vacationBonusAmountVES.toFixed(2)}
- Utilidades Fraccionadas (${s.profitSharingMonths} meses): Bs. ${s.profitSharingAmountVES.toFixed(2)}
TOTAL ASIGNACIONES BRUTAS: Bs. ${s.totalGrossVES.toFixed(2)}

DEDUCCIONES Y ANTICIPOS:
- Anticipos de Prestaciones Sociales Recibidos: Bs. ${s.advancesSeveranceDeductedVES.toFixed(2)}
- Anticipos de Utilidades Recibidos: Bs. ${s.advancesProfitSharingDeductedVES.toFixed(2)}
- Aporte Trabajador INCES 0,5% s/ Utilidades: Bs. ${s.incesWorkerDeductionUtilidadesVES.toFixed(2)}
- Otras Deducciones: Bs. ${s.otherDeductionsVES.toFixed(2)}
TOTAL DEDUCCIONES: Bs. ${s.totalDeductionsVES.toFixed(2)}

MONTO NETO A PAGAR: Bs. ${s.totalNetSettlementVES.toFixed(2)}${usdEq ? ` (≈ $${usdEq} USD a Tasa BCV: Bs. ${bcvRate.toFixed(2)})` : ''}
FECHA LÍMITE DE PAGO LEGAL: ${s.paymentDeadlineDate}

DECLARACIÓN DE CONFORMIDAD:
El trabajador manifiesta recibir a su entera satisfacción la cantidad neta indicada, declarando no tener reclamo ulterior alguno contra la empresa por concepto de salarios, prestaciones sociales, utilidades, vacaciones ni ningún otro beneficio derivado de la relación laboral que hoy culmina.

___________________________ [HUELLA]    ___________________________ [SELLO]
Firma del Trabajador                    Por la Empresa / Patrono
C.I. ${s.employeeIdNumber}              ${c.name}
    `.trim();
  };

  return (
    <div className="space-y-6">
      <div className={isAnyPrintableDocModalOpen ? 'no-print space-y-6' : 'space-y-6'}>
      {/* Top Banner: LOTTT Header & CPA Disclaimer */}
      <div className="bg-[#12111b] border border-[#2d2a3f] rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#262015] border border-[#d4af37]/40 text-[#f5de8f]">
                <Scale className="w-3.5 h-3.5 text-[#d4af37]" />
                <span>LOTTT Venezuela • Módulo 13</span>
              </span>
              <span className="text-xs text-gray-400 font-mono">
                Empresa: <strong className="text-white">{activeCompany.name}</strong> • RIF:{' '}
                <strong className="text-amber-300 font-mono-numbers">{activeCompany.rif}</strong>
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight flex items-center gap-2">
              <Briefcase className="w-6 h-6 text-[#d4af37]" />
              <span>Nómina, Prestaciones Sociales & Fideicomiso</span>
            </h1>

            <p className="text-xs text-gray-400 max-w-3xl leading-relaxed">
              Gestión laboral venezolana bajo la LOTTT: Salario integral con alícuotas, sistema dual de
              prestaciones sociales (Art. 142), fideicomiso trimestral, utilidades con anticipos,
              asientos contables automáticos y liquidaciones por finiquito.
            </p>
          </div>

          {/* Quick Metrics & Parameters Launcher */}
          <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-3 shrink-0 w-full lg:w-auto">
            <div className="grid grid-cols-2 sm:flex gap-3">
              <div className="bg-[#181624] border border-[#302c46] px-4 py-2.5 rounded-2xl">
                <span className="text-[10px] text-gray-400 block font-medium">Trabajadores Activos</span>
                <div className="text-lg font-bold text-white font-mono-numbers flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#d4af37] shrink-0" />
                  <span>{activeEmployeesList.length}</span>
                </div>
              </div>

              <div className="bg-[#181624] border border-[#302c46] px-4 py-2.5 rounded-2xl">
                <span className="text-[10px] text-gray-400 block font-medium">Nómina Normal Mensual</span>
                <div className="text-base sm:text-lg font-bold text-amber-300 font-mono-numbers leading-tight">
                  Bs. {totalMonthlyPayrollNormalVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                {bcvRate > 0 && (
                  <span className="text-[10px] text-gray-400 font-mono-numbers block">
                    ≈ ${(totalMonthlyPayrollNormalVES / bcvRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                )}
              </div>
            </div>

            <button
              onClick={() => {
                setDraftParams({ ...(activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS) });
                setIsParamsModalOpen(true);
              }}
              className="px-3.5 py-2.5 rounded-2xl bg-[#231f13] hover:bg-[#332c16] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow"
            >
              <Calculator className="w-4 h-4 text-[#d4af37] shrink-0" />
              <span>Parámetros Laborales</span>
            </button>
          </div>
        </div>

        {/* Legal Disclaimer & Quick Dual/Fideicomiso Summary */}
        <div className="mt-4 pt-3 border-t border-[#221e33] flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-400/90 italic">
          <span className="flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Valor de referencia: confirmar con la normativa vigente</span>
          </span>
          <span className="text-gray-400 not-italic flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-numbers">
            <span>
              Pasivo Dual LOTTT:{' '}
              <strong className="text-emerald-400">
                Bs. {consolidatedLaborSummary.totalDualNetVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>
            <span>
              Intereses Fideicomiso:{' '}
              <strong className="text-amber-300">
                +Bs. {consolidatedLaborSummary.totalGarantiaInterestVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </strong>
            </span>
          </span>
        </div>
      </div>

      {/* Consolidated Monthly Parafiscales Strip (IVSS, Banavih/FAOV, INCES, ISSO/INPSASEL, MPPT) */}
      <div className="bg-[#12111b] border border-[#2a273d] rounded-2xl p-4 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#d4af37] shrink-0" />
            <h2 className="text-xs sm:text-sm font-bold text-white">
              Resumen Mensual de Aportes & Retenciones Parafiscales
            </h2>
          </div>
          <span className="text-[11px] text-gray-400 font-mono-numbers">
            Total Patronal Mensual Est.:{' '}
            <strong className="text-[#f5de8f]">
              Bs. {consolidatedLaborSummary.totalEmployerMonthlyParafiscalesVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </strong>
            {bcvRate > 0 && (
              <span className="text-gray-400 ml-1">
                (≈ ${(consolidatedLaborSummary.totalEmployerMonthlyParafiscalesVES / bcvRate).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD)
              </span>
            )}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          {/* 1. IVSS + Paro Forzoso */}
          <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-blue-300">IVSS + Paro Forzoso</span>
              <span className="text-[10px] text-gray-400 font-mono">Riesgo C.{params.ivssRiskClass}</span>
            </div>
            <div className="text-sm font-bold text-white font-mono-numbers">
              Bs. {consolidatedLaborSummary.ivssCombinedTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug font-mono-numbers">
              Ret. Trab.: Bs. {(consolidatedLaborSummary.ivssWorker + consolidatedLaborSummary.paroWorker).toLocaleString('es-VE', { minimumFractionDigits: 2 })} • Patrono: Bs. {(consolidatedLaborSummary.ivssEmployer + consolidatedLaborSummary.paroEmployer).toLocaleString('es-VE', { minimumFractionDigits: 2 })}
            </div>
          </div>

          {/* 2. Banavih (FAOV) */}
          <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-amber-300">Banavih (FAOV)</span>
              <span className="text-[10px] text-gray-400 font-mono">1% + 2%</span>
            </div>
            <div className="text-sm font-bold text-white font-mono-numbers">
              Bs. {consolidatedLaborSummary.faovTotal.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug font-mono-numbers">
              Ret. Trab.: Bs. {consolidatedLaborSummary.faovWorker.toLocaleString('es-VE', { minimumFractionDigits: 2 })} • Patrono: Bs. {consolidatedLaborSummary.faovEmployer.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
            </div>
          </div>

          {/* 3. INCES */}
          <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-purple-300">INCES</span>
              <span className="text-[10px] text-gray-400 font-mono">2% Pat. / 0,5% Util.</span>
            </div>
            <div className="text-sm font-bold text-white font-mono-numbers">
              Bs. {consolidatedLaborSummary.incesEmployer.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/mes
            </div>
            <div className="text-[10px] text-gray-400 leading-snug font-mono-numbers">
              Provisión trimestral: Bs. {consolidatedLaborSummary.incesQuarterlyEstimate.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
            </div>
          </div>

          {/* 4. ISSO (INPSASEL / LOPCYMAT) */}
          <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-teal-300">ISSO (INPSASEL)</span>
              <span className="text-[10px] text-gray-400 font-mono">Ref. {consolidatedLaborSummary.issoRatePct.toFixed(2)}%</span>
            </div>
            <div className="text-sm font-bold text-white font-mono-numbers">
              Bs. {consolidatedLaborSummary.issoMonthlyVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug">
              LOPCYMAT • Comité CSSL y prevención laboral mensual
            </div>
          </div>

          {/* 5. MPPT (MINPPTRASS) */}
          <div className="bg-[#161522] border border-[#2c2940] rounded-xl p-3 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold text-cyan-300">MPPT (MINPPTRASS)</span>
              <span className="text-[10px] text-emerald-400 font-semibold">RNET</span>
            </div>
            <div className="text-xs font-bold text-white font-mono leading-snug break-all">
              {params.rnetRegistrationNumber || 'RNET por registrar'}
            </div>
            <div className="text-[10px] text-gray-400 leading-snug">
              Solvencia Laboral hasta: {params.rnetSolvencyExpirationDate || 'Por confirmar'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Navigation (scroll horizontal suave sin recorte en móvil) */}
      <div className="flex items-center gap-2 overflow-x-auto scroll-smooth px-0.5 pb-2 border-b border-[#242436] scrollbar-none">
        {[
          { id: 'trabajadores', label: '1. Trabajadores', icon: Users, badge: activeEmployeesList.length },
          { id: 'nomina', label: '2. Nómina y Recibos', icon: DollarSign },
          { id: 'prestaciones', label: '3. Prestaciones (Dual)', icon: Scale },
          { id: 'fideicomiso', label: '4. Fideicomiso / Garantía', icon: Landmark },
          { id: 'utilidades', label: '5. Utilidades y Anticipos', icon: Award },
          { id: 'liquidaciones', label: '6. Finiquitos y Egreso', icon: FileCheck2, badge: companySettlements.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`shrink-0 px-3.5 sm:px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-lg shadow-[#d4af37]/20 font-black'
                  : 'bg-[#151420] hover:bg-[#201e30] text-gray-300 border border-[#29263c]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-numbers leading-none ${
                    isActive ? 'bg-black text-[#d4af37]' : 'bg-[#2b2742] text-amber-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {sectionNotice && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            sectionNotice.type === 'error'
              ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
              : 'bg-amber-950/50 border-amber-500/40 text-amber-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{sectionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setSectionNotice(null)}
            className="text-gray-300 hover:text-white font-semibold text-[11px]"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 1: FICHA DEL TRABAJADOR & SALARIO INTEGRAL                  */}
      {/* ============================================================== */}
      {activeTab === 'trabajadores' && (
        <div className="space-y-4">
          {/* Controls: Search, Filter, Add Employee */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111118] border border-[#242436] p-3 rounded-2xl">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <input
                type="text"
                placeholder="Buscar por nombre, cédula (V-...) o cargo..."
                value={employeeSearch}
                onChange={(e) => setEmployeeSearch(e.target.value)}
                className="w-full bg-[#181824] border border-[#2f2f44] rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center bg-[#181824] border border-[#2f2f44] p-1 rounded-xl text-xs">
                {(['activo', 'egresado', 'todos'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setEmployeeStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg capitalize transition-colors ${
                      employeeStatusFilter === st
                        ? 'bg-[#d4af37] text-black font-bold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <button
                onClick={handleOpenAddEmployee}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/40"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Trabajador</span>
              </button>
            </div>
          </div>

          {/* Employees List Cards */}
          {companyEmployees.length === 0 ? (
            <div className="bg-[#12121a] border border-[#232334] rounded-2xl p-12 text-center text-gray-400 space-y-3">
              <Users className="w-10 h-10 text-gray-600 mx-auto" />
              <h4 className="text-base font-bold text-white">No se encontraron trabajadores</h4>
              <p className="text-xs text-gray-400 max-w-md mx-auto">
                Registre los trabajadores de la empresa para habilitar el cálculo de nómina, salario integral,
                fideicomiso y prestaciones bajo la LOTTT.
              </p>
              <button
                onClick={handleOpenAddEmployee}
                className="mt-2 px-4 py-2 rounded-xl bg-[#231f13] border border-[#d4af37]/40 text-[#f5de8f] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#332b17]"
              >
                <Plus className="w-4 h-4 text-[#d4af37]" />
                <span>Agregar Primer Trabajador</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {companyEmployees.map((emp) => {
                const todayStr = new Date().toISOString().split('T')[0];
                const seniority = calculateSeniority(emp.hireDate, emp.terminationDate || todayStr);
                const integral = calculateIntegralSalary(
                  emp.monthlySalaryVES,
                  emp.hireDate,
                  emp.terminationDate || todayStr,
                  params,
                  emp.vacationBonusDaysCustom,
                  emp.profitSharingDaysCustom
                );

                return (
                  <div
                    key={emp.id}
                    className={`rounded-2xl border p-4.5 flex flex-col justify-between space-y-4 shadow-lg transition-all ${
                      emp.status === 'activo'
                        ? 'bg-[#14141e] border-[#29293e] hover:border-[#3d3d5a]'
                        : 'bg-[#181214] border-red-950/60 opacity-80'
                    }`}
                  >
                    <div>
                      {/* Top: Status & Contract */}
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase border ${
                            emp.status === 'activo'
                              ? 'bg-emerald-950/70 border-emerald-600/40 text-emerald-300'
                              : 'bg-red-950/70 border-red-600/40 text-red-300'
                          }`}
                        >
                          {emp.status}
                        </span>

                        <span className="text-[11px] font-mono text-gray-400 uppercase bg-[#1d1d29] px-2 py-0.5 rounded border border-[#2b2b3c]">
                          {emp.contractType}
                        </span>
                      </div>

                      {/* Name & ID */}
                      <h3 className="font-bold text-white text-base leading-snug">
                        {emp.firstName} {emp.lastName}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-amber-300 font-mono-numbers mt-0.5">
                        <span>C.I. {emp.idNumber}</span>
                        <span className="text-gray-500">•</span>
                        <span className="text-gray-300">{emp.position}</span>
                      </div>

                      {/* Seniority */}
                      <div className="mt-3 bg-[#0d0d14] border border-[#20202e] rounded-xl p-2.5 space-y-1.5 text-xs">
                        <div className="flex items-center justify-between text-gray-400">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-400" />
                            <span>Antigüedad:</span>
                          </span>
                          <strong className="text-white font-mono-numbers">{seniority.text}</strong>
                        </div>
                        <div className="flex items-center justify-between text-gray-400 text-[11px]">
                          <span>Fecha de Ingreso:</span>
                          <span className="font-mono-numbers text-gray-300">{emp.hireDate}</span>
                        </div>
                        {emp.terminationDate && (
                          <div className="flex items-center justify-between text-red-300 text-[11px] border-t border-[#1a1a26] pt-1">
                            <span>Egreso ({emp.terminationReason}):</span>
                            <span className="font-mono-numbers">{emp.terminationDate}</span>
                          </div>
                        )}
                      </div>

                      {/* Salary & Salario Integral (Art. 122 LOTTT) */}
                      <div className="mt-3 bg-[#111019] border border-[#262438] rounded-xl p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-gray-400">Salario Normal Mensual:</span>
                          <strong className="text-white font-mono-numbers text-sm">
                            Bs. {emp.monthlySalaryVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </strong>
                        </div>

                        {/* Integral Breakdown */}
                        <div className="border-t border-[#1f1d2e] pt-1.5 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between text-gray-400">
                            <span>Salario Diario Base:</span>
                            <span className="font-mono-numbers">Bs. {integral.normalSalaryDailyVES.toFixed(2)}</span>
                          </div>
                          <div className="flex items-center justify-between text-gray-400">
                            <span>Alícuota Bono Vacacional ({integral.vacationBonusDays}d):</span>
                            <span className="font-mono-numbers text-[#f5de8f]">
                              +Bs. {integral.alicuotaBonoVacacionalDiariaVES.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-gray-400">
                            <span>Alícuota Utilidades ({integral.profitSharingDays}d):</span>
                            <span className="font-mono-numbers text-[#f5de8f]">
                              +Bs. {integral.alicuotaUtilidadesDiariaVES.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between font-bold text-amber-300 border-t border-[#1a1926] pt-1">
                            <span className="flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-[#d4af37]" />
                              <span>Salario Integral Diario:</span>
                            </span>
                            <span className="font-mono-numbers">Bs. {integral.integralSalaryDailyVES.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Bank Details */}
                      {emp.bankAccountNumber && (
                        <div className="text-[10px] text-gray-400 mt-2 font-mono flex items-center justify-between">
                          <span>{emp.bankName || 'Banco'}:</span>
                          <span>{emp.bankAccountNumber}</span>
                        </div>
                      )}
                    </div>

                    {/* Card Actions Footer */}
                    <div className="pt-2 border-t border-[#20202e] flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => handleOpenEditEmployee(emp)}
                          className="p-1.5 rounded-lg bg-[#1c1c28] hover:bg-[#28283a] text-gray-300 hover:text-white border border-[#303046] transition-colors"
                          title="Editar Ficha del Trabajador"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setConfirmModalData({
                              title: 'Eliminar Ficha de Trabajador',
                              message: `¿Desea eliminar permanentemente al trabajador ${emp.firstName} ${emp.lastName} (${emp.idNumber})?`,
                              details: [
                                `Cargo: ${emp.position}`,
                                `Salario Mensual: Bs. ${(Number(emp.monthlySalaryVES) || 0).toLocaleString('es-VE', { minimumFractionDigits: 2 })}`,
                              ],
                              onConfirm: () => {
                                onDeleteEmployee(emp.id);
                                setIsConfirmModalOpen(false);
                              },
                            });
                            setIsConfirmModalOpen(true);
                          }}
                          className="p-1.5 rounded-lg bg-[#1c1c28] hover:bg-red-950/70 text-gray-400 hover:text-red-300 border border-[#303046] hover:border-red-800 transition-colors"
                          title="Eliminar Trabajador"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {emp.status === 'activo' && (
                          <>
                            <button
                              onClick={() => {
                                setAdvForm({
                                  employeeId: emp.id,
                                  type: 'prestaciones',
                                  date: new Date().toISOString().split('T')[0],
                                  amountVES: Math.min(
                                    emp.monthlySalaryVES,
                                    integral.integralSalaryMonthlyVES * 0.5
                                  ),
                                  reason: 'Anticipo de prestaciones para vivienda / salud (Art. 144 LOTTT)',
                                  voucherReference: '',
                                  bankUsed: emp.bankName || 'Banco Mercantil',
                                });
                                setIsAdvanceModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-[#1a1a26] hover:bg-[#252538] text-amber-300 hover:text-white text-xs font-medium border border-[#2d2d40]"
                              title="Registrar Anticipo"
                            >
                              Anticipo
                            </button>

                            <button
                              onClick={() => {
                                setSettleForm({
                                  employeeId: emp.id,
                                  terminationDate: new Date().toISOString().split('T')[0],
                                  reason: 'renuncia',
                                  advancesSeveranceVES: 0,
                                  advancesProfitSharingVES: 0,
                                  otherDeductionsVES: 0,
                                });
                                setIsSettlementModalOpen(true);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-red-950/70 hover:bg-red-900 border border-red-700/50 text-red-200 text-xs font-bold"
                              title="Simular o Procesar Finiquito por Egreso"
                            >
                              Finiquito
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: NÓMINA Y RECIBOS DE PAGO                                */}
      {/* ============================================================== */}
      {activeTab === 'nomina' && (
        <div className="space-y-5">
          {/* Payroll Generator Form */}
          <div className="bg-[#12111b] border border-[#29263c] rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#232034] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#8c711a] text-black">
                  <DollarSign className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base">Generador de Nómina & Recibos de Pago</h3>
                  <p className="text-xs text-gray-400">
                    Cálculo quincenal o mensual con asignaciones, Cestaticket, deducciones legales y aportes patronales.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmAndSavePayroll}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/50"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Confirmar & Guardar Nómina</span>
                </button>
              </div>
            </div>

            {/* Inputs Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block text-gray-400 font-medium mb-1">Frecuencia:</label>
                <select
                  value={payrollFreq}
                  onChange={(e) => setPayrollFreq(e.target.value as any)}
                  className="w-full bg-[#171624] border border-[#312e48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="quincenal">Quincenal (15 días)</option>
                  <option value="mensual">Mensual (30 días)</option>
                </select>
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">N° de Nómina:</label>
                <input
                  type="number"
                  min="1"
                  max="24"
                  value={payrollNumber}
                  onChange={(e) => setPayrollNumber(parseInt(e.target.value, 10) || 1)}
                  className="w-full bg-[#171624] border border-[#312e48] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">Fecha Desde:</label>
                <input
                  type="date"
                  value={payrollStartDate}
                  onChange={(e) => setPayrollStartDate(e.target.value)}
                  className="w-full bg-[#171624] border border-[#312e48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">Fecha Hasta:</label>
                <input
                  type="date"
                  value={payrollEndDate}
                  onChange={(e) => setPayrollEndDate(e.target.value)}
                  className="w-full bg-[#171624] border border-[#312e48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-400 font-medium mb-1">Fecha de Pago:</label>
                <input
                  type="date"
                  value={payrollPayDate}
                  onChange={(e) => setPayrollPayDate(e.target.value)}
                  className="w-full bg-[#171624] border border-[#312e48] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            {/* Total KPI Summary Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0d0d14] border border-[#1f1d2e] p-3 rounded-xl text-xs font-mono-numbers">
              <div>
                <span className="text-[10px] text-gray-400 block">Total Asignaciones:</span>
                <strong className="text-white text-sm">
                  Bs. {totalPayrollEarningsVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 block">Deducciones Personal:</span>
                <strong className="text-amber-400 text-sm">
                  Bs. {totalPayrollDeductionsVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 block">Neto a Transferir:</span>
                <strong className="text-emerald-400 text-sm">
                  Bs. {totalPayrollNetPayVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-gray-400 block">Aportes Patronales:</span>
                <strong className="text-purple-300 text-sm">
                  Bs. {totalPayrollEmployerCostVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </strong>
              </div>
            </div>
          </div>

          {/* Table of Slips */}
          <div className="bg-[#12111b] border border-[#29263c] rounded-2xl overflow-hidden shadow-lg">
            <div className="p-4 border-b border-[#232034] flex items-center justify-between">
              <span className="text-xs font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#d4af37]" />
                <span>Desglose por Trabajador ({currentPayrollSlipsPreview.length} recibos generados)</span>
              </span>
              <span className="text-[11px] text-amber-300/90 italic">
                Valor de referencia: confirmar con la normativa vigente
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-gray-300">
                <thead className="bg-[#171624] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#29263c]">
                  <tr>
                    <th className="py-3 px-3">Trabajador & C.I.</th>
                    <th className="py-3 px-3">Sueldo Base</th>
                    <th className="py-3 px-3">Cestaticket</th>
                    <th className="py-3 px-3">IVSS (4%)</th>
                    <th className="py-3 px-3">Paro (0,5%)</th>
                    <th className="py-3 px-3">FAOV (1%)</th>
                    <th className="py-3 px-3 text-right">Neto a Pagar</th>
                    <th className="py-3 px-3 text-right">Costo Patronal</th>
                    <th className="py-3 px-3 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#201e30] font-mono-numbers">
                  {currentPayrollSlipsPreview.map((slip) => (
                    <tr key={slip.id} className="hover:bg-[#181625] transition-colors">
                      <td className="py-3 px-3 font-sans">
                        <div className="font-bold text-white text-xs">{slip.employeeName}</div>
                        <div className="text-[10px] text-gray-400 font-mono">{slip.employeeIdNumber}</div>
                      </td>
                      <td className="py-3 px-3">Bs. {slip.baseSalaryPeriodVES.toFixed(2)}</td>
                      <td className="py-3 px-3 text-amber-300">Bs. {slip.foodAllowanceVES.toFixed(2)}</td>
                      <td className="py-3 px-3 text-red-300">-Bs. {slip.ivssWorkerVES.toFixed(2)}</td>
                      <td className="py-3 px-3 text-red-300">-Bs. {slip.paroForzosoWorkerVES.toFixed(2)}</td>
                      <td className="py-3 px-3 text-red-300">-Bs. {slip.faovWorkerVES.toFixed(2)}</td>
                      <td className="py-3 px-3 text-right font-bold text-emerald-400 text-sm">
                        Bs. {slip.netPayVES.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-right text-purple-300">
                        Bs. {slip.totalEmployerContributionsVES.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSlip(slip);
                            setSelectedSlipPeriodInfo({
                              frequency: payrollFreq,
                              periodNumber: payrollNumber,
                              startDate: payrollStartDate,
                              endDate: payrollEndDate,
                              paymentDate: payrollPayDate,
                            });
                            setIsPaySlipViewerOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#1f1d2e] hover:bg-[#2c2a3e] text-amber-300 hover:text-white font-sans text-xs font-medium border border-[#35324c]"
                        >
                          Ver Recibo
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Payroll Actions: Asiento Contable & Alimentar Calendario */}
          <div className="bg-[#141320] border border-[#2b2742] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div>
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#d4af37]" />
                <span>Automatización Contable & Calendario de Obligaciones</span>
              </h4>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Asiente en el Libro Diario los gastos de personal y pasivos parafiscales, y alimente el
                calendario para el pago puntual al IVSS y BANAVIH.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {onGeneratePayrollJournalEntry && (
                <button
                  type="button"
                  onClick={() => {
                    const tempPeriod: PayrollPeriod = {
                      id: `pay-${Date.now()}`,
                      companyId: activeCompany.id,
                      frequency: payrollFreq,
                      periodNumber: payrollNumber,
                      year: payrollYear,
                      month: payrollMonth,
                      periodStartDate: payrollStartDate,
                      periodEndDate: payrollEndDate,
                      paymentDate: payrollPayDate,
                      status: 'confirmada',
                      slips: currentPayrollSlipsPreview,
                      totalGrossSalaryVES: currentPayrollSlipsPreview.reduce(
                        (s, sl) => s + sl.baseSalaryPeriodVES,
                        0
                      ),
                      totalFoodAllowanceVES: currentPayrollSlipsPreview.reduce(
                        (s, sl) => s + sl.foodAllowanceVES,
                        0
                      ),
                      totalWorkerDeductionsVES: totalPayrollDeductionsVES,
                      totalNetPayVES: totalPayrollNetPayVES,
                      totalEmployerCostVES: totalPayrollEmployerCostVES,
                      createdAt: new Date().toISOString(),
                    };
                    onGeneratePayrollJournalEntry(tempPeriod);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#231f13] hover:bg-[#332b17] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center gap-1.5 transition-all"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[#d4af37]" />
                  <span>Generar Asiento en Diario</span>
                </button>
              )}

              {onNavigateToModule && (
                <button
                  type="button"
                  onClick={() => onNavigateToModule('obligaciones')}
                  className="px-3.5 py-2 rounded-xl bg-[#1d1b2a] hover:bg-[#28253b] text-gray-300 hover:text-white text-xs font-medium border border-[#35314e] flex items-center gap-1.5 transition-colors"
                >
                  <Calendar className="w-4 h-4 text-amber-400" />
                  <span>Ir a Obligaciones</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: PRESTACIONES SOCIALES - SISTEMA DUAL ART. 142 LOTTT      */}
      {/* ============================================================== */}
      {activeTab === 'prestaciones' && (
        <div className="space-y-4">
          <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 shadow-lg space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#232034] pb-2.5">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Scale className="w-5 h-5 text-[#d4af37]" />
                  <span>Sistema Dual de Prestaciones Sociales (Artículo 142 LOTTT)</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Comparativa paralela: Garantía trimestral acumulada (lit. a y b) vs Régimen Retroactivo
                  (lit. c). La ley ordena pagar el monto que resulte mayor.
                </p>
              </div>

              <span className="text-[11px] text-amber-300/90 italic">
                Valor de referencia: confirmar con la normativa vigente
              </span>
            </div>

            {/* Side-by-side comparison cards for each active employee */}
            <div className="space-y-4 pt-2">
              {activeEmployeesList.map((emp) => {
                const todayStr = new Date().toISOString().split('T')[0];
                const empAdvances = companyAdvances
                  .filter((a) => a.employeeId === emp.id && a.type === 'prestaciones')
                  .reduce((s, a) => s + a.amountVES, 0);

                const dual = calculateDualSeverance(emp, todayStr, params, empAdvances);

                return (
                  <div
                    key={emp.id}
                    className="bg-[#161522] border border-[#2c293e] rounded-2xl p-4.5 space-y-3 shadow-md"
                  >
                    {/* Worker Info Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#242133] pb-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#8c711a] text-black font-black flex items-center justify-center text-sm">
                          {emp.firstName.charAt(0)}
                          {emp.lastName.charAt(0)}
                        </div>
                        <div>
                          <div className="font-bold text-white text-sm">
                            {emp.firstName} {emp.lastName}
                          </div>
                          <div className="text-xs text-amber-300 font-mono-numbers">
                            C.I. {emp.idNumber} • Cargo: {emp.position} • Ingreso: {emp.hireDate}
                          </div>
                        </div>
                      </div>

                      <div className="text-right text-xs">
                        <span className="text-gray-400 block">Antigüedad Cumplida:</span>
                        <strong className="text-white font-mono-numbers">{dual.seniority.text}</strong>
                      </div>
                    </div>

                    {/* Dual System Columns */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {/* Option A: Garantía */}
                      <div
                        className={`rounded-xl p-3.5 border transition-all ${
                          dual.chosenSystem === 'garantia'
                            ? 'bg-[#1a1710] border-amber-500/70 shadow-md ring-1 ring-amber-500/40'
                            : 'bg-[#100f18] border-[#252236]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-bold text-white flex items-center gap-1.5">
                            <Landmark className="w-4 h-4 text-[#d4af37]" />
                            <span>Opción A: Garantía (Art. 142 a/b)</span>
                          </span>
                          {dual.chosenSystem === 'garantia' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-black">
                              Mayor por Ley
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 text-gray-400 font-mono-numbers text-[11px]">
                          <div className="flex justify-between">
                            <span>Trimestres trabajados:</span>
                            <span className="text-white">{dual.garantiaQuartersCount} trimestres</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Días base (15d / trim):</span>
                            <span className="text-white">{dual.garantiaBaseDays} días</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Días adicionales (lit. b):</span>
                            <span className="text-amber-300">+{dual.garantiaAdditionalDays} días</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Salario Integral Diario:</span>
                            <span className="text-white">
                              Bs. {dual.integralSalary.integralSalaryDailyVES.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between border-t border-white/10 pt-1">
                            <span>Principal de Garantía:</span>
                            <span className="text-white">Bs. {dual.garantiaPrincipalVES.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Intereses s/ prestaciones:</span>
                            <span className="text-amber-400">+Bs. {dual.garantiaInterestVES.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between font-bold text-white border-t border-white/10 pt-1 text-xs">
                            <span>Total Garantía c/ Intereses:</span>
                            <span className="text-amber-300 font-mono-numbers">
                              Bs. {dual.garantiaTotalWithInterestVES.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Option B: Retroactivo */}
                      <div
                        className={`rounded-xl p-3.5 border transition-all ${
                          dual.chosenSystem === 'retroactivo'
                            ? 'bg-[#1a1710] border-amber-500/70 shadow-md ring-1 ring-amber-500/40'
                            : 'bg-[#100f18] border-[#252236]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-bold text-white flex items-center gap-1.5">
                            <Scale className="w-4 h-4 text-emerald-400" />
                            <span>Opción B: Retroactivo (Art. 142 c)</span>
                          </span>
                          {dual.chosenSystem === 'retroactivo' && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500 text-black">
                              Mayor por Ley
                            </span>
                          )}
                        </div>

                        <div className="space-y-1 text-gray-400 font-mono-numbers text-[11px]">
                          <div className="flex justify-between">
                            <span>Años de servicio computables:</span>
                            <span className="text-white">{dual.retroactivoYearsFactor} año(s)</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Días computados (30d / año):</span>
                            <span className="text-white">{dual.retroactivoDays} días</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Último Salario Integral Diario:</span>
                            <span className="text-white">
                              Bs. {dual.integralSalary.integralSalaryDailyVES.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Fracción &gt; 6 meses tomada:</span>
                            <span className="text-white">
                              {dual.seniority.fractionOver6Months ? 'Sí (Añade 30d)' : 'No'}
                            </span>
                          </div>
                          <div className="flex justify-between font-bold text-white border-t border-white/10 pt-2 text-xs">
                            <span>Total Régimen Retroactivo:</span>
                            <span className="text-emerald-400 font-mono-numbers">
                              Bs. {dual.retroactivoTotalVES.toFixed(2)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Legal Comparison Conclusion & Advances Deducted */}
                    <div className="bg-[#0f0e16] border border-[#221f31] rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-amber-300 flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-[#d4af37]" />
                          <span>Dictamen Art. 142 LOTTT:</span>
                        </div>
                        <p className="text-[11px] text-gray-300 mt-0.5 max-w-xl">
                          {dual.comparisonExplanation}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        {dual.advancesDeductedVES > 0 && (
                          <div className="text-[11px] text-red-300 font-mono-numbers">
                            Anticipos deducidos: -Bs. {dual.advancesDeductedVES.toFixed(2)}
                          </div>
                        )}
                        <div className="text-xs text-gray-400">Saldo Neto Exigible:</div>
                        <div className="text-base font-black text-emerald-400 font-mono-numbers">
                          Bs. {dual.netSeverancePayableVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: FIDEICOMISO / GARANTÍA DE PRESTACIONES                    */}
      {/* ============================================================== */}
      {activeTab === 'fideicomiso' && (
        <div className="space-y-4">
          <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#232034] pb-3">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Landmark className="w-5 h-5 text-[#d4af37]" />
                  <span>Control de Fideicomiso & Garantía Trimestral (Art. 143 LOTTT)</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Modalidad de depósito (bancario, fondo o contabilidad de la empresa), control trimestral de
                  garantía, cálculo de intereses y pasivo consolidado.
                </p>
              </div>

              <span className="text-[11px] text-amber-300/90 italic">
                Valor de referencia: confirmar con la normativa vigente
              </span>
            </div>

            {/* Trust Balance KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="bg-[#181625] border border-[#2f2b45] p-3.5 rounded-xl">
                <span className="text-[10px] text-gray-400 block font-medium">Modalidad Empresarial</span>
                <div className="text-sm font-bold text-white capitalize mt-1 flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[#d4af37]" />
                  <span>{params.fideicomisoDefaultModality.replace(/_/g, ' ')}</span>
                </div>
              </div>

              <div className="bg-[#181625] border border-[#2f2b45] p-3.5 rounded-xl">
                <span className="text-[10px] text-gray-400 block font-medium">Tasa BCV Prestaciones (Referencial)</span>
                <div className="text-sm font-bold text-amber-300 font-mono-numbers mt-1 flex items-center gap-1.5">
                  <Percent className="w-4 h-4 text-amber-400" />
                  <span>{params.bcvInterestRateSeveranceAnnual}% Anual</span>
                </div>
              </div>

              <div className="bg-[#181625] border border-[#2f2b45] p-3.5 rounded-xl">
                <span className="text-[10px] text-gray-400 block font-medium">Próximo Vencimiento Depósito</span>
                <div className="text-sm font-bold text-emerald-400 font-mono-numbers mt-1 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-400" />
                  <span>15 días continuos post-trimestre</span>
                </div>
              </div>
            </div>

            {/* Employees Trust Table */}
            <div className="overflow-x-auto rounded-xl border border-[#242136]">
              <table className="w-full text-left text-xs text-gray-300">
                <thead className="bg-[#171625] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#29263c]">
                  <tr>
                    <th className="py-3 px-3">Trabajador</th>
                    <th className="py-3 px-3">Modalidad</th>
                    <th className="py-3 px-3">Salario Integral Diario</th>
                    <th className="py-3 px-3">Días Garantizados</th>
                    <th className="py-3 px-3">Garantía Acumulada</th>
                    <th className="py-3 px-3">Intereses Acumulados</th>
                    <th className="py-3 px-3">Anticipos Recibidos</th>
                    <th className="py-3 px-3 text-right">Saldo en Balance (Pasivo)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#201e30] font-mono-numbers">
                  {activeEmployeesList.map((emp) => {
                    const todayStr = new Date().toISOString().split('T')[0];
                    const empAdvances = companyAdvances
                      .filter((a) => a.employeeId === emp.id && a.type === 'prestaciones')
                      .reduce((s, a) => s + a.amountVES, 0);

                    const dual = calculateDualSeverance(emp, todayStr, params, empAdvances);

                    return (
                      <tr key={emp.id} className="hover:bg-[#181625] transition-colors">
                        <td className="py-3 px-3 font-sans">
                          <div className="font-bold text-white text-xs">
                            {emp.firstName} {emp.lastName}
                          </div>
                          <div className="text-[10px] text-gray-400 font-mono">{emp.idNumber}</div>
                        </td>
                        <td className="py-3 px-3 font-sans capitalize text-gray-300 text-[11px]">
                          {emp.fideicomisoOption?.replace(/_/g, ' ') || 'Contabilidad'}
                        </td>
                        <td className="py-3 px-3">
                          Bs. {dual.integralSalary.integralSalaryDailyVES.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-amber-300">
                          {dual.garantiaTotalDays} días ({dual.garantiaBaseDays} + {dual.garantiaAdditionalDays} add)
                        </td>
                        <td className="py-3 px-3">Bs. {dual.garantiaPrincipalVES.toFixed(2)}</td>
                        <td className="py-3 px-3 text-amber-400">
                          +Bs. {dual.garantiaInterestVES.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-red-300">
                          {empAdvances > 0 ? `-Bs. ${empAdvances.toFixed(2)}` : 'Bs. 0,00'}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-400 text-sm">
                          Bs. {dual.netSeverancePayableVES.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: UTILIDADES & ANTICIPOS                                  */}
      {/* ============================================================== */}
      {activeTab === 'utilidades' && (
        <div className="space-y-4">
          <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#232034] pb-3">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <Award className="w-5 h-5 text-[#d4af37]" />
                  <span>Utilidades Legales & Control de Anticipos (Art. 131 LOTTT)</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Cálculo anual sobre el salario normal (mínimo 30 días de ley), descuento de anticipos navideños
                  y retención del 0,5% INCES trabajador.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdvForm({
                      employeeId: activeEmployeesList[0]?.id || '',
                      type: 'utilidades',
                      date: new Date().toISOString().split('T')[0],
                      amountVES: 3000,
                      reason: 'Anticipo navideño de utilidades año 2026',
                      voucherReference: '',
                      bankUsed: 'Banco Mercantil',
                    });
                    setIsAdvanceModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Registrar Anticipo de Utilidades</span>
                </button>
              </div>
            </div>

            {/* Utilidades Table per Worker */}
            <div className="overflow-x-auto rounded-xl border border-[#242136]">
              <table className="w-full text-left text-xs text-gray-300">
                <thead className="bg-[#171625] text-gray-400 uppercase text-[10px] tracking-wider border-b border-[#29263c]">
                  <tr>
                    <th className="py-3 px-3">Trabajador</th>
                    <th className="py-3 px-3">Salario Normal</th>
                    <th className="py-3 px-3">Días Utilidades</th>
                    <th className="py-3 px-3">Meses Computados</th>
                    <th className="py-3 px-3">Monto Bruto</th>
                    <th className="py-3 px-3">INCES (0,5%)</th>
                    <th className="py-3 px-3">Anticipos Descontados</th>
                    <th className="py-3 px-3 text-right">Saldo Final a Pagar</th>
                    <th className="py-3 px-3 text-center">Recibo Oficial</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#201e30] font-mono-numbers">
                  {activeEmployeesList.map((emp) => {
                    const currentYear = new Date().getFullYear();
                    const empAdvances = companyAdvances
                      .filter((a) => a.employeeId === emp.id && a.type === 'utilidades')
                      .reduce((s, a) => s + a.amountVES, 0);

                    const util = calculateEmployeeProfitSharing(emp, currentYear, params, empAdvances);

                    return (
                      <tr key={emp.id} className="hover:bg-[#181625] transition-colors">
                        <td className="py-3 px-3 font-sans">
                          <div className="font-bold text-white text-xs">
                            {emp.firstName} {emp.lastName}
                          </div>
                          <div className="text-[10px] text-gray-400 font-mono">{emp.idNumber}</div>
                        </td>
                        <td className="py-3 px-3">Bs. {emp.monthlySalaryVES.toFixed(2)}</td>
                        <td className="py-3 px-3 text-amber-300">{util.daysOfProfitSharing} días</td>
                        <td className="py-3 px-3 text-gray-300">
                          {util.monthsCounted} / 12 meses {util.isFractionalYear && '(Fraccionado)'}
                        </td>
                        <td className="py-3 px-3 font-bold text-white">
                          Bs. {util.grossAmountVES.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-red-300">
                          -Bs. {util.incesWorkerDeductionVES.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-amber-400">
                          {empAdvances > 0 ? `-Bs. ${empAdvances.toFixed(2)}` : 'Bs. 0,00'}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-emerald-400 text-sm">
                          Bs. {util.netPayableVES.toFixed(2)}
                        </td>
                        <td className="py-3 px-3 text-center font-sans">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedProfitSharingReceipt({
                                employee: emp,
                                fiscalYear: currentYear,
                                daysOfProfitSharing: util.daysOfProfitSharing,
                                monthsCounted: util.monthsCounted,
                                isFractionalYear: util.isFractionalYear,
                                grossAmountVES: util.grossAmountVES,
                                incesWorkerRate: util.incesWorkerRate,
                                incesWorkerDeductionVES: util.incesWorkerDeductionVES,
                                advancesDeductedVES: empAdvances,
                                netPayableVES: util.netPayableVES,
                              });
                              setIsProfitSharingReceiptOpen(true);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-[#1f1d2e] hover:bg-[#2c2a3e] text-amber-300 hover:text-white text-xs font-medium border border-[#35324c] whitespace-nowrap"
                          >
                            Ver Recibo
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Advances History Table */}
            {companyAdvances.filter((a) => a.type === 'utilidades').length > 0 && (
              <div className="mt-4 pt-3 border-t border-[#232034] space-y-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>Historial de Anticipos de Utilidades Otorgados:</span>
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {companyAdvances
                    .filter((a) => a.type === 'utilidades')
                    .map((adv) => (
                      <div
                        key={adv.id}
                        className="p-3 rounded-xl bg-[#171625] border border-[#2f2b45] text-xs flex justify-between items-start"
                      >
                        <div>
                          <div className="font-bold text-white">{adv.employeeName}</div>
                          <div className="text-[11px] text-gray-400">{adv.reason}</div>
                          <div className="text-[10px] text-gray-500 font-mono mt-1">
                            Fecha: {adv.date} {adv.voucherReference && `• Ref: ${adv.voucherReference}`}
                          </div>
                        </div>
                        <div className="text-right">
                          <strong className="text-amber-300 font-mono-numbers">
                            Bs. {adv.amountVES.toFixed(2)}
                          </strong>
                          <button
                            type="button"
                            onClick={() => onDeleteBenefitAdvance(adv.id)}
                            className="block text-[10px] text-red-400 hover:text-red-200 mt-1 ml-auto"
                          >
                            Eliminar
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 6: LIQUIDACIONES Y FINIQUITOS POR EGRESO                   */}
      {/* ============================================================== */}
      {activeTab === 'liquidaciones' && (
        <div className="space-y-4">
          <div className="bg-[#12111b] border border-[#2d2a3f] rounded-2xl p-5 shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#232034] pb-3">
              <div>
                <h3 className="font-bold text-white text-base flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-red-400" />
                  <span>Liquidaciones & Finiquitos por Terminación Laboral</span>
                </h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Cálculo definitivo concepto por concepto: prestaciones (sistema dual), vacaciones, bono vacacional,
                  utilidades fraccionadas y generación de documento legal en Google Docs o PDF.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSectionNotice(null);
                  if (activeEmployeesList.length === 0) {
                    setSectionNotice({ type: 'error', text: 'No hay trabajadores activos para liquidar.' });
                    return;
                  }
                  setSettleModalError(null);
                  setSettleForm({
                    employeeId: activeEmployeesList[0]?.id || '',
                    terminationDate: new Date().toISOString().split('T')[0],
                    reason: 'renuncia',
                    advancesSeveranceVES: 0,
                    advancesProfitSharingVES: 0,
                    otherDeductionsVES: 0,
                  });
                  setIsSettlementModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 shadow"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Procesar Nueva Liquidación</span>
              </button>
            </div>

            {/* Settlements Records List */}
            {companySettlements.length === 0 ? (
              <div className="bg-[#0f0e16] border border-[#221f31] rounded-xl p-8 text-center text-gray-400 text-xs">
                No hay liquidaciones de egreso registradas para esta empresa.
              </div>
            ) : (
              <div className="space-y-3">
                {companySettlements.map((settle) => (
                  <div
                    key={settle.id}
                    className="bg-[#161522] border border-[#2c293e] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{settle.employeeName}</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-950/80 text-red-300 border border-red-700/50 uppercase">
                          {settle.terminationReason.replace(/_/g, ' ')}
                        </span>
                      </div>
                      <div className="text-xs text-gray-400 font-mono-numbers mt-1 flex flex-wrap gap-2">
                        <span>C.I. {settle.employeeIdNumber}</span>
                        <span>•</span>
                        <span>Ingreso: {settle.hireDate}</span>
                        <span>•</span>
                        <span>Egreso: {settle.terminationDate}</span>
                        <span>•</span>
                        <span className="text-amber-300">
                          Antigüedad: {settle.yearsServed}a {settle.monthsServed}m {settle.daysServed}d
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-400 mt-1">
                        Prestaciones ({settle.severanceChosenSystem.toUpperCase()}): Bs.{' '}
                        {settle.severancePayableGrossVES.toFixed(2)} • Fecha límite pago:{' '}
                        <strong className="text-white">{settle.paymentDeadlineDate}</strong>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span className="text-[10px] text-gray-400 block">Total Finiquito Neto</span>
                        <div className="text-lg font-black text-emerald-400 font-mono-numbers">
                          Bs. {settle.totalNetSettlementVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSettlementForDoc(settle);
                            setIsSettlementDocOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#201e30] hover:bg-[#2e2a44] text-white text-xs font-medium border border-[#3b3656] flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#d4af37]" />
                          <span>Ver Finiquito</span>
                        </button>

                        {onGenerateSettlementJournalEntry && !settle.journalEntryId && (
                          <button
                            type="button"
                            onClick={() => onGenerateSettlementJournalEntry(settle)}
                            className="px-3 py-1.5 rounded-lg bg-[#231f13] hover:bg-[#332b17] text-[#f5de8f] text-xs font-bold border border-[#d4af37]/50"
                          >
                            Asentar en Diario
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      </div>{/* End printable background wrapper */}

      {/* ============================================================== */}
      {/* MODAL: REGISTRAR / EDITAR TRABAJADOR                           */}
      {/* ============================================================== */}
      {isEmployeeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13121d] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252336] pb-3">
              <div className="flex items-center gap-2.5">
                <Users className="w-5 h-5 text-[#d4af37]" />
                <h3 className="font-bold text-white text-base">
                  {selectedEmployee ? 'Editar Ficha del Trabajador' : 'Registrar Nuevo Trabajador'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsEmployeeModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#201e30] hover:bg-[#2c2940] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployeeSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Nombres: *</label>
                  <input
                    type="text"
                    required
                    value={empForm.firstName || ''}
                    onChange={(e) => setEmpForm({ ...empForm, firstName: e.target.value })}
                    placeholder="Ej. Carlos Eduardo"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Apellidos: *</label>
                  <input
                    type="text"
                    required
                    value={empForm.lastName || ''}
                    onChange={(e) => setEmpForm({ ...empForm, lastName: e.target.value })}
                    placeholder="Ej. Mendoza Pérez"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Cédula de Identidad (Identificador): *
                  </label>
                  <input
                    type="text"
                    required
                    value={empForm.idNumber || ''}
                    onChange={(e) => setEmpForm({ ...empForm, idNumber: e.target.value })}
                    placeholder="Ej. V-18.492.011"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-gray-500">Nunca se interpreta como monto</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Fecha de Ingreso: *</label>
                  <input
                    type="date"
                    required
                    value={empForm.hireDate || ''}
                    onChange={(e) => setEmpForm({ ...empForm, hireDate: e.target.value })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Cargo / Puesto: *</label>
                  <input
                    type="text"
                    required
                    value={empForm.position || ''}
                    onChange={(e) => setEmpForm({ ...empForm, position: e.target.value })}
                    placeholder="Ej. Analista Contable Senior"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Salario Normal Mensual (Bs.): *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    min="1"
                    value={empForm.monthlySalaryVES || ''}
                    onChange={(e) =>
                      setEmpForm({ ...empForm, monthlySalaryVES: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-gray-500">Base para bono vacacional y utilidades</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Tipo de Contrato:</label>
                  <select
                    value={empForm.contractType || 'indeterminado'}
                    onChange={(e) => setEmpForm({ ...empForm, contractType: e.target.value as any })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="indeterminado">Tiempo Indeterminado</option>
                    <option value="determinado">Tiempo Determinado</option>
                    <option value="obra">Para una Obra Determinada</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Banco de Nómina:</label>
                  <input
                    type="text"
                    value={empForm.bankName || ''}
                    onChange={(e) => setEmpForm({ ...empForm, bankName: e.target.value })}
                    placeholder="Ej. Banco Mercantil, Banesco..."
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-gray-300 font-medium mb-1">
                    Número de Cuenta Bancaria (20 dígitos):
                  </label>
                  <input
                    type="text"
                    maxLength={25}
                    value={empForm.bankAccountNumber || ''}
                    onChange={(e) => setEmpForm({ ...empForm, bankAccountNumber: e.target.value })}
                    placeholder="0105-XXXX-XX-XXXXXXXXXX"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-gray-500">Identificador bancario, nunca tratado como monto</span>
                </div>
              </div>

              {empModalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{empModalError}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-[#252336]">
                <button
                  type="button"
                  onClick={() => {
                    setIsEmployeeModalOpen(false);
                    setEmpModalError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#201e30] hover:bg-[#2c2940] text-gray-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black font-bold shadow-lg"
                >
                  {selectedEmployee ? 'Guardar Cambios' : 'Registrar Trabajador'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: REGISTRAR ANTICIPO (PRESTACIONES O UTILIDADES)           */}
      {/* ============================================================== */}
      {isAdvanceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13121d] border border-amber-500/60 rounded-2xl w-full max-w-lg p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between border-b border-[#252336] pb-3">
              <div className="flex items-center gap-2">
                <DollarSign className="w-5 h-5 text-amber-400" />
                <h3 className="font-bold text-white text-base">Registrar Anticipo al Trabajador</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAdvanceModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#201e30] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAdvanceSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block text-gray-300 font-medium mb-1">Trabajador Beneficiario: *</label>
                <select
                  value={advForm.employeeId}
                  onChange={(e) => setAdvForm({ ...advForm, employeeId: e.target.value })}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="">-- Seleccione un trabajador --</option>
                  {activeEmployeesList.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.idNumber}) - Sueldo: Bs. {e.monthlySalaryVES.toFixed(2)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Concepto del Anticipo:</label>
                  <select
                    value={advForm.type}
                    onChange={(e) => setAdvForm({ ...advForm, type: e.target.value as any })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="prestaciones">Prestaciones Sociales (Art. 144)</option>
                    <option value="utilidades">Utilidades Anuales / Navideñas</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Monto del Anticipo (Bs.): *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={advForm.amountVES || ''}
                    onChange={(e) => setAdvForm({ ...advForm, amountVES: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">Fecha de Entrega:</label>
                <input
                  type="date"
                  value={advForm.date}
                  onChange={(e) => setAdvForm({ ...advForm, date: e.target.value })}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">Motivo / Destino Legal:</label>
                <input
                  type="text"
                  value={advForm.reason}
                  onChange={(e) => setAdvForm({ ...advForm, reason: e.target.value })}
                  placeholder="Ej. Vivienda, salud, educación o adelanto navideño..."
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Banco Emisor:</label>
                  <input
                    type="text"
                    value={advForm.bankUsed}
                    onChange={(e) => setAdvForm({ ...advForm, bankUsed: e.target.value })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">N° Comprobante / Ref:</label>
                  <input
                    type="text"
                    value={advForm.voucherReference}
                    onChange={(e) => setAdvForm({ ...advForm, voucherReference: e.target.value })}
                    placeholder="Ej. TRANSF-0105-8839"
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>

              {advModalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{advModalError}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-[#252336]">
                <button
                  type="button"
                  onClick={() => {
                    setIsAdvanceModalOpen(false);
                    setAdvModalError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#201e30] text-gray-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-700 text-black font-bold shadow-lg"
                >
                  Registrar Anticipo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: PROCESAR FINIQUITO DE LIQUIDACIÓN                       */}
      {/* ============================================================== */}
      {isSettlementModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13121d] border border-red-500/60 rounded-2xl w-full max-w-xl p-5 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252336] pb-3">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-red-400" />
                <h3 className="font-bold text-white text-base">Asistente de Liquidación por Egreso</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsSettlementModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#201e30] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProcessSettlementSubmit} className="space-y-3.5 text-xs">
              {settleModalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{settleModalError}</span>
                </div>
              )}
              <div>
                <label className="block text-gray-300 font-medium mb-1">Trabajador a Liquidar: *</label>
                <select
                  value={settleForm.employeeId}
                  onChange={(e) => {
                    const empId = e.target.value;
                    const advSev = companyAdvances
                      .filter((a) => a.employeeId === empId && a.type === 'prestaciones')
                      .reduce((s, a) => s + a.amountVES, 0);
                    const advProf = companyAdvances
                      .filter((a) => a.employeeId === empId && a.type === 'utilidades')
                      .reduce((s, a) => s + a.amountVES, 0);
                    setSettleForm({
                      ...settleForm,
                      employeeId: empId,
                      advancesSeveranceVES: advSev,
                      advancesProfitSharingVES: advProf,
                    });
                  }}
                  className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="">-- Seleccione un trabajador --</option>
                  {activeEmployeesList.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.firstName} {e.lastName} ({e.idNumber}) - Cargo: {e.position}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Fecha de Egreso: *</label>
                  <input
                    type="date"
                    required
                    value={settleForm.terminationDate}
                    onChange={(e) => setSettleForm({ ...settleForm, terminationDate: e.target.value })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Causa de Terminación: *</label>
                  <select
                    value={settleForm.reason}
                    onChange={(e) => setSettleForm({ ...settleForm, reason: e.target.value as any })}
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="renuncia">Renuncia Voluntaria</option>
                    <option value="mutuo_acuerdo">Mutuo Acuerdo</option>
                    <option value="despido_injustificado">Despido Injustificado</option>
                    <option value="despido_justificado">Despido Justificado</option>
                    <option value="fin_contrato">Terminación de Contrato / Obra</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Anticipos Prestaciones a Descontar:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={settleForm.advancesSeveranceVES}
                    onChange={(e) =>
                      setSettleForm({
                        ...settleForm,
                        advancesSeveranceVES: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Anticipos Utilidades a Descontar:
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={settleForm.advancesProfitSharingVES}
                    onChange={(e) =>
                      setSettleForm({
                        ...settleForm,
                        advancesProfitSharingVES: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                </div>
              </div>

              <div className="bg-[#181622] border border-[#2d293f] rounded-xl p-3 text-[11px] text-amber-200">
                <strong>Garantía de Plazo Legal (Art. 142 LOTTT): </strong>
                El patrono tiene 5 días continuos a partir de la fecha de terminación laboral para pagar
                la liquidación sin causar intereses de mora.
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#252336]">
                <button
                  type="button"
                  onClick={() => setIsSettlementModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#201e30] text-gray-300"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 text-white font-bold shadow-lg"
                >
                  Generar Finiquito
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: VISOR DE RECIBO DE PAGO INDIVIDUAL (ART. 106 LOTTT)     */}
      {/* ============================================================== */}
      {isPaySlipViewerOpen && selectedSlip && (() => {
        const matchedEmp = employees.find((e) => e.id === selectedSlip.employeeId);
        const slipHireDate = selectedSlip.hireDate || matchedEmp?.hireDate;
        const islrAmount = selectedSlip.islrWorkerVES || 0;
        const pInfo = selectedSlipPeriodInfo || {
          frequency: payrollFreq,
          periodNumber: payrollNumber,
          startDate: payrollStartDate,
          endDate: payrollEndDate,
          paymentDate: payrollPayDate,
        };
        const periodLabel = `${
          pInfo.frequency === 'quincenal' ? 'Nómina Quincenal' : 'Nómina Mensual'
        } N° ${pInfo.periodNumber} (Del ${pInfo.startDate} al ${pInfo.endDate})`;
        const usdNet = formatMoneyUSD(selectedSlip.netPayVES, bcvRate);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/90 backdrop-blur-md animate-fade-in print-document-modal-backdrop">
            <div className="bg-white text-gray-900 rounded-2xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto print-document-sheet">
              <ReceiptCorporateHeader
                company={activeCompany}
                documentTitle="Recibo de Pago de Nómina"
                legalBasis="Art. 106 LOTTT"
                periodLabel={periodLabel}
                issueDate={pInfo.paymentDate}
              />

              <ReceiptWorkerInfoGrid
                employeeName={selectedSlip.employeeName}
                employeeIdNumber={selectedSlip.employeeIdNumber}
                position={selectedSlip.position}
                hireDate={slipHireDate}
                monthlySalaryVES={selectedSlip.monthlySalaryVES}
                extraItems={[
                  {
                    label: 'Frecuencia',
                    value: pInfo.frequency === 'quincenal' ? 'Quincenal (15 días)' : 'Mensual (30 días)',
                  },
                ]}
              />

              {/* Asignaciones vs Deducciones Table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="border border-gray-300 rounded-xl p-3 space-y-1.5">
                  <span className="font-bold text-emerald-800 uppercase block border-b border-gray-200 pb-1 text-[11px]">
                    Asignaciones
                  </span>
                  <div className="flex justify-between">
                    <span>Sueldo Base del Período:</span>
                    <span className="font-mono">Bs. {formatMoneyVES(selectedSlip.baseSalaryPeriodVES)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Cestaticket Socialista:</span>
                    <span className="font-mono">Bs. {formatMoneyVES(selectedSlip.foodAllowanceVES)}</span>
                  </div>
                  {selectedSlip.overtimeOrBonusesVES > 0 && (
                    <div className="flex justify-between">
                      <span>Bonos / Horas Extras:</span>
                      <span className="font-mono">Bs. {formatMoneyVES(selectedSlip.overtimeOrBonusesVES)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-gray-950">
                    <span>Total Asignaciones:</span>
                    <span className="font-mono">Bs. {formatMoneyVES(selectedSlip.totalEarningsVES)}</span>
                  </div>
                </div>

                <div className="border border-gray-300 rounded-xl p-3 space-y-1.5">
                  <span className="font-bold text-red-800 uppercase block border-b border-gray-200 pb-1 text-[11px]">
                    Deducciones Legales
                  </span>
                  <div className="flex justify-between">
                    <span>IVSS (4%):</span>
                    <span className="font-mono text-red-700">-Bs. {formatMoneyVES(selectedSlip.ivssWorkerVES)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>RPE / Paro Forzoso (0,5%):</span>
                    <span className="font-mono text-red-700">
                      -Bs. {formatMoneyVES(selectedSlip.paroForzosoWorkerVES)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>FAOV / Banavih (1%):</span>
                    <span className="font-mono text-red-700">-Bs. {formatMoneyVES(selectedSlip.faovWorkerVES)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Retención ISLR:</span>
                    <span className="font-mono text-red-700">
                      {islrAmount > 0 ? `-Bs. ${formatMoneyVES(islrAmount)}` : 'Bs. 0,00'}
                    </span>
                  </div>
                  {selectedSlip.otherDeductionsVES > 0 && (
                    <div className="flex justify-between">
                      <span>Otras Deducciones:</span>
                      <span className="font-mono text-red-700">
                        -Bs. {formatMoneyVES(selectedSlip.otherDeductionsVES)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-gray-950">
                    <span>Total Deducciones:</span>
                    <span className="font-mono text-red-700">
                      -Bs. {formatMoneyVES(selectedSlip.totalDeductionsVES)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Net Box (Bs. & USD BCV) */}
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-emerald-900 font-bold block uppercase">
                    Neto a Pagar al Trabajador:
                  </span>
                  <span className="text-[11px] text-emerald-700">
                    Abonado en cuenta nómina bancaria • Tasa BCV:{' '}
                    {bcvRate > 0 ? `Bs. ${formatMoneyVES(bcvRate)}` : 'Sin tasa registrada'}
                  </span>
                </div>
                <div className="sm:text-right">
                  <div className="text-2xl font-black text-emerald-900 font-mono">
                    Bs. {formatMoneyVES(selectedSlip.netPayVES)}
                  </div>
                  <div className="text-xs font-bold text-emerald-700 font-mono">
                    {usdNet ? `≈ $${usdNet} USD` : 'Sin equivalente USD'}
                  </div>
                </div>
              </div>

              <ReceiptSignatureFooter
                employeeName={selectedSlip.employeeName}
                employeeIdNumber={selectedSlip.employeeIdNumber}
                companyName={activeCompany.name}
              />

              {/* Modal Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t text-xs no-print">
                <span className="text-[11px] text-gray-500 italic">
                  Comprobante conforme al Art. 106 de la LOTTT
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const earnings = [
                        { label: 'Sueldo Base del Período', amountVES: selectedSlip.baseSalaryPeriodVES },
                        { label: 'Cestaticket Socialista', amountVES: selectedSlip.foodAllowanceVES },
                      ];
                      if (selectedSlip.overtimeOrBonusesVES > 0) {
                        earnings.push({
                          label: 'Bonos / Horas Extras',
                          amountVES: selectedSlip.overtimeOrBonusesVES,
                        });
                      }
                      const deductions = [
                        { label: 'IVSS (4%)', amountVES: selectedSlip.ivssWorkerVES },
                        { label: 'RPE / Paro Forzoso (0,5%)', amountVES: selectedSlip.paroForzosoWorkerVES },
                        { label: 'FAOV / Banavih (1%)', amountVES: selectedSlip.faovWorkerVES },
                      ];
                      if (islrAmount > 0) {
                        deductions.push({ label: 'Retención ISLR', amountVES: islrAmount });
                      }
                      if (selectedSlip.otherDeductionsVES > 0) {
                        deductions.push({
                          label: 'Otras Deducciones',
                          amountVES: selectedSlip.otherDeductionsVES,
                        });
                      }
                      exportReceiptToWordDoc({
                        fileName: `Recibo_Nomina_${selectedSlip.employeeIdNumber}_${pInfo.endDate}.doc`,
                        company: activeCompany,
                        documentTitle: 'Recibo de Pago de Nómina',
                        legalBasis: 'Art. 106 LOTTT',
                        periodLabel,
                        issueDate: pInfo.paymentDate,
                        employeeName: selectedSlip.employeeName,
                        employeeIdNumber: selectedSlip.employeeIdNumber,
                        position: selectedSlip.position,
                        hireDate: slipHireDate,
                        monthlySalaryVES: selectedSlip.monthlySalaryVES,
                        earnings,
                        deductions,
                        totalEarningsVES: selectedSlip.totalEarningsVES,
                        totalDeductionsVES: selectedSlip.totalDeductionsVES,
                        netPayVES: selectedSlip.netPayVES,
                        bcvRate,
                        notes: 'Abono de nómina conforme al Art. 106 LOTTT',
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar Office (.doc)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white font-bold flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir / PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPaySlipViewerOpen(false)}
                    className="px-4 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: VISOR DE RECIBO DE UTILIDADES (ART. 106 & 131 LOTTT)    */}
      {/* ============================================================== */}
      {isProfitSharingReceiptOpen && selectedProfitSharingReceipt && (() => {
        const r = selectedProfitSharingReceipt;
        const empFullName = `${r.employee.firstName} ${r.employee.lastName}`;
        const periodLabel = `Ejercicio Fiscal ${r.fiscalYear} • ${r.monthsCounted}/12 meses computados (${r.daysOfProfitSharing} días de ley)`;
        const totalDeductionsVES = r.incesWorkerDeductionVES + r.advancesDeductedVES;
        const usdNet = formatMoneyUSD(r.netPayableVES, bcvRate);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/90 backdrop-blur-md animate-fade-in print-document-modal-backdrop">
            <div className="bg-white text-gray-900 rounded-2xl w-full max-w-2xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto print-document-sheet">
              <ReceiptCorporateHeader
                company={activeCompany}
                documentTitle="Recibo de Pago de Utilidades"
                legalBasis="Art. 106 y 131 LOTTT"
                periodLabel={periodLabel}
                issueDate={new Date().toLocaleDateString('es-VE')}
              />

              <ReceiptWorkerInfoGrid
                employeeName={empFullName}
                employeeIdNumber={r.employee.idNumber}
                position={r.employee.position}
                hireDate={r.employee.hireDate}
                monthlySalaryVES={r.employee.monthlySalaryVES}
                extraItems={[
                  {
                    label: 'Días / Proporción',
                    value: `${r.daysOfProfitSharing} días (${r.monthsCounted}/12 m)`,
                  },
                ]}
              />

              {/* Asignaciones vs Deducciones */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="border border-gray-300 rounded-xl p-3 space-y-1.5">
                  <span className="font-bold text-emerald-800 uppercase block border-b border-gray-200 pb-1 text-[11px]">
                    Asignaciones
                  </span>
                  <div className="flex justify-between">
                    <span>
                      Utilidades {r.isFractionalYear ? 'Fraccionadas' : 'Anuales'} ({r.daysOfProfitSharing}d):
                    </span>
                    <span className="font-mono">Bs. {formatMoneyVES(r.grossAmountVES)}</span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-gray-950">
                    <span>Total Asignaciones:</span>
                    <span className="font-mono">Bs. {formatMoneyVES(r.grossAmountVES)}</span>
                  </div>
                </div>

                <div className="border border-gray-300 rounded-xl p-3 space-y-1.5">
                  <span className="font-bold text-red-800 uppercase block border-b border-gray-200 pb-1 text-[11px]">
                    Deducciones y Anticipos
                  </span>
                  <div className="flex justify-between">
                    <span>Retención INCES Trabajador ({r.incesWorkerRate}%):</span>
                    <span className="font-mono text-red-700">
                      -Bs. {formatMoneyVES(r.incesWorkerDeductionVES)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Anticipos de Utilidades Descontados:</span>
                    <span className="font-mono text-red-700">
                      {r.advancesDeductedVES > 0
                        ? `-Bs. ${formatMoneyVES(r.advancesDeductedVES)}`
                        : 'Bs. 0,00'}
                    </span>
                  </div>
                  <div className="flex justify-between font-bold border-t border-gray-300 pt-1.5 text-gray-950">
                    <span>Total Deducciones:</span>
                    <span className="font-mono text-red-700">
                      -Bs. {formatMoneyVES(totalDeductionsVES)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Total Net Box (Bs. & USD BCV) */}
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-emerald-900 font-bold block uppercase">
                    Neto a Pagar por Utilidades:
                  </span>
                  <span className="text-[11px] text-emerald-700">
                    Calculado sobre salario normal mensual • Tasa BCV:{' '}
                    {bcvRate > 0 ? `Bs. ${formatMoneyVES(bcvRate)}` : 'Sin tasa registrada'}
                  </span>
                </div>
                <div className="sm:text-right">
                  <div className="text-2xl font-black text-emerald-900 font-mono">
                    Bs. {formatMoneyVES(r.netPayableVES)}
                  </div>
                  <div className="text-xs font-bold text-emerald-700 font-mono">
                    {usdNet ? `≈ $${usdNet} USD` : 'Sin equivalente USD'}
                  </div>
                </div>
              </div>

              <ReceiptSignatureFooter
                employeeName={empFullName}
                employeeIdNumber={r.employee.idNumber}
                companyName={activeCompany.name}
                conformityNote="Recibí conforme el pago correspondiente a la participación en los beneficios (utilidades) del ejercicio fiscal indicado, conforme a los artículos 106 y 131 de la LOTTT."
              />

              {/* Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t text-xs no-print">
                <span className="text-[11px] text-gray-500 italic">
                  Comprobante conforme al Art. 106 y 131 LOTTT
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const deductions = [
                        {
                          label: `Retención INCES Trabajador (${r.incesWorkerRate}%)`,
                          amountVES: r.incesWorkerDeductionVES,
                        },
                      ];
                      if (r.advancesDeductedVES > 0) {
                        deductions.push({
                          label: 'Anticipos de Utilidades Descontados',
                          amountVES: r.advancesDeductedVES,
                        });
                      }
                      exportReceiptToWordDoc({
                        fileName: `Recibo_Utilidades_${r.employee.idNumber}_${r.fiscalYear}.doc`,
                        company: activeCompany,
                        documentTitle: 'Recibo de Pago de Utilidades',
                        legalBasis: 'Art. 106 y 131 LOTTT',
                        periodLabel,
                        issueDate: new Date().toLocaleDateString('es-VE'),
                        employeeName: empFullName,
                        employeeIdNumber: r.employee.idNumber,
                        position: r.employee.position,
                        hireDate: r.employee.hireDate,
                        monthlySalaryVES: r.employee.monthlySalaryVES,
                        earnings: [
                          {
                            label: `Utilidades ${r.isFractionalYear ? 'Fraccionadas' : 'Anuales'} (${r.daysOfProfitSharing} días)`,
                            amountVES: r.grossAmountVES,
                          },
                        ],
                        deductions,
                        totalEarningsVES: r.grossAmountVES,
                        totalDeductionsVES,
                        netPayVES: r.netPayableVES,
                        bcvRate,
                        notes: 'Utilidades legales Art. 131 LOTTT',
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar Office (.doc)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white font-bold flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir / PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsProfitSharingReceiptOpen(false)}
                    className="px-4 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: VISOR DE FINIQUITO DE LIQUIDACIÓN FORMAL (ART. 106/142) */}
      {/* ============================================================== */}
      {isSettlementDocOpen && selectedSettlementForDoc && (() => {
        const s = selectedSettlementForDoc;
        const usdSettlement = formatMoneyUSD(s.totalNetSettlementVES, bcvRate);
        const settlementPeriodLabel = `Relación Laboral: ${s.hireDate} al ${s.terminationDate} (${s.yearsServed}a ${s.monthsServed}m ${s.daysServed}d)`;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/90 backdrop-blur-md animate-fade-in print-document-modal-backdrop">
            <div className="bg-white text-gray-900 rounded-2xl w-full max-w-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto print-document-sheet">
              <ReceiptCorporateHeader
                company={activeCompany}
                documentTitle="Finiquito de Liquidación Laboral"
                legalBasis="Art. 106 y 142 LOTTT"
                periodLabel={settlementPeriodLabel}
                issueDate={s.terminationDate}
                badgeText={s.terminationReason.replace(/_/g, ' ')}
                badgeVariant="danger"
              />

              <ReceiptWorkerInfoGrid
                employeeName={s.employeeName}
                employeeIdNumber={s.employeeIdNumber}
                position={s.position}
                hireDate={s.hireDate}
                monthlySalaryVES={s.normalSalaryMonthlyVES}
                extraItems={[
                  {
                    label: 'Salario Integral Diario',
                    value: `Bs. ${formatMoneyVES(s.integralSalaryDailyVES)}`,
                  },
                ]}
              />

              {/* Concept breakdown table */}
              <div className="border border-gray-300 rounded-xl overflow-hidden text-xs">
                <table className="w-full text-left">
                  <thead className="bg-gray-100 text-gray-700 uppercase text-[10px] font-bold border-b border-gray-300">
                    <tr>
                      <th className="p-2.5">Concepto Laboral</th>
                      <th className="p-2.5">Base / Días</th>
                      <th className="p-2.5 text-right">Asignación</th>
                      <th className="p-2.5 text-right">Deducción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 font-mono">
                    <tr>
                      <td className="p-2.5 font-sans">
                        <strong>Prestaciones Sociales (Art. 142 LOTTT)</strong>
                        <div className="text-[10px] text-gray-500">
                          {s.severanceComparisonExplanation}
                        </div>
                      </td>
                      <td className="p-2.5">{s.severanceChosenSystem.toUpperCase()}</td>
                      <td className="p-2.5 text-right font-bold text-gray-900">
                        Bs. {formatMoneyVES(s.severancePayableGrossVES)}
                      </td>
                      <td className="p-2.5 text-right text-gray-400">-</td>
                    </tr>

                    <tr>
                      <td className="p-2.5 font-sans">Vacaciones Fraccionadas</td>
                      <td className="p-2.5">{s.vacationPendingDays} días</td>
                      <td className="p-2.5 text-right">
                        Bs. {formatMoneyVES(s.vacationPendingAmountVES)}
                      </td>
                      <td className="p-2.5 text-right text-gray-400">-</td>
                    </tr>

                    <tr>
                      <td className="p-2.5 font-sans">Bono Vacacional Fraccionado</td>
                      <td className="p-2.5">{s.vacationBonusDaysDue} días</td>
                      <td className="p-2.5 text-right">
                        Bs. {formatMoneyVES(s.vacationBonusAmountVES)}
                      </td>
                      <td className="p-2.5 text-right text-gray-400">-</td>
                    </tr>

                    <tr>
                      <td className="p-2.5 font-sans">Utilidades Fraccionadas del Ejercicio</td>
                      <td className="p-2.5">{s.profitSharingMonths} meses</td>
                      <td className="p-2.5 text-right">
                        Bs. {formatMoneyVES(s.profitSharingAmountVES)}
                      </td>
                      <td className="p-2.5 text-right text-gray-400">-</td>
                    </tr>

                    {s.advancesSeveranceDeductedVES > 0 && (
                      <tr className="bg-red-50/50">
                        <td className="p-2.5 font-sans text-red-800">
                          Descuento Anticipos de Prestaciones
                        </td>
                        <td className="p-2.5 text-red-800">Anticipo entregado</td>
                        <td className="p-2.5 text-right text-gray-400">-</td>
                        <td className="p-2.5 text-right font-bold text-red-700">
                          -Bs. {formatMoneyVES(s.advancesSeveranceDeductedVES)}
                        </td>
                      </tr>
                    )}

                    {s.advancesProfitSharingDeductedVES > 0 && (
                      <tr className="bg-red-50/50">
                        <td className="p-2.5 font-sans text-red-800">
                          Descuento Anticipos de Utilidades
                        </td>
                        <td className="p-2.5 text-red-800">Anticipo entregado</td>
                        <td className="p-2.5 text-right text-gray-400">-</td>
                        <td className="p-2.5 text-right font-bold text-red-700">
                          -Bs. {formatMoneyVES(s.advancesProfitSharingDeductedVES)}
                        </td>
                      </tr>
                    )}

                    {s.incesWorkerDeductionUtilidadesVES > 0 && (
                      <tr className="bg-red-50/50">
                        <td className="p-2.5 font-sans text-red-800">
                          Retención INCES Trabajador (0,5% s/ Utilidades)
                        </td>
                        <td className="p-2.5 text-red-800">0,5%</td>
                        <td className="p-2.5 text-right text-gray-400">-</td>
                        <td className="p-2.5 text-right font-bold text-red-700">
                          -Bs. {formatMoneyVES(s.incesWorkerDeductionUtilidadesVES)}
                        </td>
                      </tr>
                    )}

                    {s.otherDeductionsVES > 0 && (
                      <tr className="bg-red-50/50">
                        <td className="p-2.5 font-sans text-red-800">Otras Deducciones</td>
                        <td className="p-2.5 text-red-800">Descuento</td>
                        <td className="p-2.5 text-right text-gray-400">-</td>
                        <td className="p-2.5 text-right font-bold text-red-700">
                          -Bs. {formatMoneyVES(s.otherDeductionsVES)}
                        </td>
                      </tr>
                    )}

                    <tr className="bg-gray-100 font-bold text-gray-950 border-t-2 border-gray-400">
                      <td className="p-2.5 font-sans">TOTALES CONSOLIDADOS:</td>
                      <td className="p-2.5"></td>
                      <td className="p-2.5 text-right">Bs. {formatMoneyVES(s.totalGrossVES)}</td>
                      <td className="p-2.5 text-right text-red-700">
                        -Bs. {formatMoneyVES(s.totalDeductionsVES)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Total Net Box */}
              <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-emerald-900 font-bold block uppercase">
                    Monto Neto a Pagar por Finiquito:
                  </span>
                  <span className="text-[11px] text-emerald-700">
                    Fecha límite de pago legal: <strong>{s.paymentDeadlineDate}</strong> (5 días continuos post-egreso) • Tasa BCV:{' '}
                    {bcvRate > 0 ? `Bs. ${formatMoneyVES(bcvRate)}` : 'Sin tasa registrada'}
                  </span>
                </div>
                <div className="sm:text-right">
                  <div className="text-2xl font-black text-emerald-900 font-mono">
                    Bs. {formatMoneyVES(s.totalNetSettlementVES)}
                  </div>
                  <div className="text-xs font-bold text-emerald-700 font-mono">
                    {usdSettlement ? `≈ $${usdSettlement} USD` : 'Sin equivalente USD'}
                  </div>
                </div>
              </div>

              <ReceiptSignatureFooter
                employeeName={s.employeeName}
                employeeIdNumber={s.employeeIdNumber}
                companyName={activeCompany.name}
                conformityNote="El trabajador manifiesta recibir a su entera satisfacción la cantidad neta indicada, declarando no tener reclamo ulterior alguno por concepto de salarios, prestaciones sociales, utilidades ni vacaciones."
              />

              {docExportNotice && (
                <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs no-print">
                  {docExportNotice}
                </div>
              )}

              {/* Modal Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-4 border-t text-xs no-print">
                <span className="text-[11px] text-gray-500 italic">
                  Valor de referencia: confirmar con la normativa vigente
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const earnings = [
                        {
                          label: `Prestaciones Sociales (${s.severanceChosenSystem.toUpperCase()})`,
                          amountVES: s.severancePayableGrossVES,
                        },
                        {
                          label: `Vacaciones Fraccionadas (${s.vacationPendingDays}d)`,
                          amountVES: s.vacationPendingAmountVES,
                        },
                        {
                          label: `Bono Vacacional Fraccionado (${s.vacationBonusDaysDue}d)`,
                          amountVES: s.vacationBonusAmountVES,
                        },
                        {
                          label: `Utilidades Fraccionadas (${s.profitSharingMonths}m)`,
                          amountVES: s.profitSharingAmountVES,
                        },
                      ];
                      const deductions = [];
                      if (s.advancesSeveranceDeductedVES > 0) {
                        deductions.push({
                          label: 'Anticipos de Prestaciones',
                          amountVES: s.advancesSeveranceDeductedVES,
                        });
                      }
                      if (s.advancesProfitSharingDeductedVES > 0) {
                        deductions.push({
                          label: 'Anticipos de Utilidades',
                          amountVES: s.advancesProfitSharingDeductedVES,
                        });
                      }
                      if (s.incesWorkerDeductionUtilidadesVES > 0) {
                        deductions.push({
                          label: 'INCES Trabajador (0,5% s/ Utilidades)',
                          amountVES: s.incesWorkerDeductionUtilidadesVES,
                        });
                      }
                      if (s.otherDeductionsVES > 0) {
                        deductions.push({
                          label: 'Otras Deducciones',
                          amountVES: s.otherDeductionsVES,
                        });
                      }
                      exportReceiptToWordDoc({
                        fileName: `Finiquito_${s.employeeIdNumber}_${s.terminationDate}.doc`,
                        company: activeCompany,
                        documentTitle: 'Finiquito de Liquidación Laboral',
                        legalBasis: 'Art. 106 y 142 LOTTT',
                        periodLabel: settlementPeriodLabel,
                        issueDate: s.terminationDate,
                        employeeName: s.employeeName,
                        employeeIdNumber: s.employeeIdNumber,
                        position: s.position,
                        hireDate: s.hireDate,
                        monthlySalaryVES: s.normalSalaryMonthlyVES,
                        earnings,
                        deductions,
                        totalEarningsVES: s.totalGrossVES,
                        totalDeductionsVES: s.totalDeductionsVES,
                        netPayVES: s.totalNetSettlementVES,
                        bcvRate,
                        notes: `Fecha límite de pago legal: ${s.paymentDeadlineDate}`,
                      });
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Exportar Office (.doc)</span>
                  </button>

                  <button
                    type="button"
                    disabled={isExportingToDocs}
                    onClick={() => handleExportSettlementToDocs(s)}
                    className="px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{isExportingToDocs ? 'Exportando...' : 'Exportar a Google Docs'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-4 py-2 rounded-xl bg-gray-900 hover:bg-black text-white font-bold flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Imprimir / PDF</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setDocExportNotice(null);
                      setIsSettlementDocOpen(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-gray-200 hover:bg-gray-300 text-gray-800"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ============================================================== */}
      {/* MODAL: CONFIRMACIÓN GENERAL PREVIA DE SEGURIDAD                */}
      {/* ============================================================== */}
      {isConfirmModalOpen && confirmModalData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#141320] border border-[#d4af37]/70 rounded-2xl w-full max-w-md p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-2.5 border-b border-[#2b2742] pb-3">
              <ShieldCheck className="w-6 h-6 text-[#d4af37]" />
              <h3 className="font-bold text-white text-base">{confirmModalData.title}</h3>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">{confirmModalData.message}</p>

            {confirmModalData.details && confirmModalData.details.length > 0 && (
              <div className="bg-[#0e0d16] border border-[#232034] rounded-xl p-3 space-y-1 font-mono-numbers text-xs text-gray-300">
                {confirmModalData.details.map((line, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="text-[11px] text-amber-300/90 italic bg-[#1d1b12] p-2 rounded border border-[#3b3518]">
              Aviso: Todo resultado es un borrador de apoyo sujeto a confirmación por un contador o abogado laboral.
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsConfirmModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#201e30] text-gray-300 text-xs"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmModalData.onConfirm}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold shadow-lg"
              >
                Confirmar & Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: PARÁMETROS LABORALES & LOTTT                            */}
      {/* ============================================================== */}
      {isParamsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#12111b] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-5 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252336] pb-3">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-[#d4af37]" />
                <h3 className="font-bold text-white text-base">Parámetros Laborales & LOTTT</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsParamsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#201e30] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-[#181622] border border-[#2b2742] rounded-xl p-3 text-[11px] text-amber-200">
                <strong>Parámetros Flexibles por Empresa: </strong>
                Ninguna alícuota o tope está quemada en código; puede ajustarla en cualquier momento según
                reformas oficiales.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Salario Mínimo Legal Base (Bs.):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draftParams.minUrbanSalaryVES}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        minUrbanSalaryVES: parseFloat(e.target.value) || 130,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                  <span className="text-[10px] text-gray-500">Tope para IVSS (5 SMU) y Paro (10 SMU)</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Cestaticket Socialista Mensual (Bs.):
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={draftParams.foodAllowanceMonthlyVES}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        foodAllowanceMonthlyVES: parseFloat(e.target.value) || 1800,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                  <span className="text-[10px] text-gray-500">Valor de referencia de alimentación</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Días de Utilidades Anuales (Mínimo LOTTT 30d):
                  </label>
                  <input
                    type="number"
                    min="30"
                    max="180"
                    value={draftParams.profitSharingDaysLOTTT}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        profitSharingDaysLOTTT: parseInt(e.target.value, 10) || 30,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                  <span className="text-[10px] text-gray-500">Configurable para la empresa (30, 60, 90, 120d)</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Días Base Bono Vacacional (Mínimo LOTTT 15d):
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="30"
                    value={draftParams.vacationBonusBaseDaysLOTTT}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        vacationBonusBaseDaysLOTTT: parseInt(e.target.value, 10) || 15,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                  <span className="text-[10px] text-gray-500">+1 día por cada año adicional hasta 30</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Tasa Interés BCV Prestaciones (% Anual):
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={draftParams.bcvInterestRateSeveranceAnnual}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        bcvInterestRateSeveranceAnnual: parseFloat(e.target.value) || 52.5,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white font-mono-numbers"
                  />
                  <span className="text-[10px] text-gray-500">Tasa activa referencial publicada por BCV</span>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Modalidad Fideicomiso Predeterminada:
                  </label>
                  <select
                    value={draftParams.fideicomisoDefaultModality}
                    onChange={(e) =>
                      setDraftParams({
                        ...draftParams,
                        fideicomisoDefaultModality: e.target.value as any,
                      })
                    }
                    className="w-full bg-[#0d0d14] border border-[#312e46] rounded-xl px-3 py-2 text-white"
                  >
                    <option value="contabilidad_empresa">Contabilidad de la Empresa</option>
                    <option value="fideicomiso_banco">Fideicomiso Individual en Banco</option>
                    <option value="fondo_prestaciones">Fondo de Prestaciones</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#252336]">
                <button
                  type="button"
                  onClick={() => setIsParamsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#201e30] text-gray-300"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const updatedCompany: Company = {
                      ...activeCompany,
                      laborMunicipalParams: draftParams,
                    };
                    onUpdateCompany(updatedCompany);
                    setIsParamsModalOpen(false);
                  }}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black font-bold shadow-lg"
                >
                  Guardar Parámetros
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
