/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Building2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Sliders,
  DollarSign,
  Plus,
  Trash2,
  FileText,
  Upload,
  Eye,
  X,
  ShieldAlert,
  HelpCircle,
  Paperclip,
  Check,
  ChevronRight,
  Sparkles,
  Users,
  Landmark,
  Briefcase,
  Layers,
  Info,
  CalendarDays,
  FileCheck,
} from 'lucide-react';
import {
  Company,
  ObligationItem,
  ObligationEntity,
  ObligationStatus,
  ObligationFrequency,
  LaborMunicipalParams,
  ObligationPaymentReceipt,
  DEFAULT_LABOR_MUNICIPAL_PARAMS,
} from '../types/accounting';
import { calculateObligationEstimates } from '../services/storageService';
import { safeCopyToClipboard } from '../utils/safeMath';

interface Props {
  activeCompany: Company;
  obligations: ObligationItem[];
  bcvRate: number;
  onSaveObligation: (item: ObligationItem) => void;
  onDeleteObligation: (id: string) => void;
  onMarkPaid: (
    id: string,
    data: {
      paidDate: string;
      paymentReference: string;
      paymentAmountVES: number;
      bankUsed?: string;
      receipt?: ObligationPaymentReceipt;
      notes?: string;
    }
  ) => void;
  onUpdateCompany: (company: Company) => void;
  onResetDefaults?: () => void;
  onNavigateToNomina?: () => void;
}

export const ObligationsCalendar: React.FC<Props> = ({
  activeCompany,
  obligations,
  bcvRate,
  onSaveObligation,
  onDeleteObligation,
  onMarkPaid,
  onUpdateCompany,
  onResetDefaults,
  onNavigateToNomina,
}) => {
  // Filters & Tabs
  const [selectedEntityFilter, setSelectedEntityFilter] = useState<string>('TODAS');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('TODAS');

  // Modals state
  const [isParamsModalOpen, setIsParamsModalOpen] = useState(false);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isNewObligationModalOpen, setIsNewObligationModalOpen] = useState(false);
  const [isReceiptViewerOpen, setIsReceiptViewerOpen] = useState(false);
  const [selectedObligation, setSelectedObligation] = useState<ObligationItem | null>(null);

  // Visor Interno modal state
  const [activePortalViewer, setActivePortalViewer] = useState<{
    name: string;
    entity: ObligationEntity;
    url: string;
    instructions: string;
    suggestedAmountVES?: number;
  } | null>(null);
  const [copiedRif, setCopiedRif] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  // Editable parameters local draft
  const currentParams: LaborMunicipalParams =
    activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS;
  const [draftParams, setDraftParams] = useState<LaborMunicipalParams>({ ...currentParams });

  // Payment registration form state
  const [payDate, setPayDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [payAmount, setPayAmount] = useState<string>('');
  const [payRef, setPayRef] = useState<string>('');
  const [payBank, setPayBank] = useState<string>('Banco Mercantil');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payReceipt, setPayReceipt] = useState<ObligationPaymentReceipt | undefined>(undefined);
  const [payReceiptError, setPayReceiptError] = useState<string | null>(null);
  const [obligationToDeleteConfirm, setObligationToDeleteConfirm] = useState<ObligationItem | null>(null);
  const [showResetDefaultsConfirm, setShowResetDefaultsConfirm] = useState(false);

  // New Obligation form state
  const [newEntity, setNewEntity] = useState<ObligationEntity>('ALCALDIA');
  const [newName, setNewName] = useState<string>('');
  const [newDesc, setNewDesc] = useState<string>('');
  const [newFreq, setNewFreq] = useState<ObligationFrequency>('mensual');
  const [newDueDate, setNewDueDate] = useState<string>(
    new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0]
  );
  const [newAmount, setNewAmount] = useState<string>('1500');
  const [newPortalUrl, setNewPortalUrl] = useState<string>('');
  const [newIsLabor, setNewIsLabor] = useState<boolean>(false);

  // Dynamic calculations preview based on current parameters
  const calculatedEstimates = useMemo(
    () => calculateObligationEstimates(draftParams),
    [draftParams]
  );

  // All obligations for active company
  const allCompanyObs = useMemo(() => {
    return obligations.filter((item) => item.companyId === activeCompany.id);
  }, [obligations, activeCompany.id]);

  // Entity counters for filter tabs (REGLA 4: IVSS y demás obligaciones)
  const entityCounts = useMemo(() => {
    return {
      TODAS: allCompanyObs.length,
      IVSS: allCompanyObs.filter((o) => o.entity === 'IVSS').length,
      INCES: allCompanyObs.filter((o) => o.entity === 'INCES').length,
      BANAVIH: allCompanyObs.filter((o) => o.entity === 'BANAVIH').length,
      ISSO: allCompanyObs.filter((o) => o.entity === 'ISSO').length,
      SENIAT: allCompanyObs.filter((o) => o.entity === 'SENIAT').length,
      ALCALDIA: allCompanyObs.filter((o) => o.entity === 'ALCALDIA').length,
      MINPPTRASS: allCompanyObs.filter((o) => o.entity === 'MINPPTRASS').length,
    };
  }, [allCompanyObs]);

  // Filtered obligations for active company
  const companyObligations = useMemo(() => {
    return allCompanyObs.filter((item) => {
      if (selectedEntityFilter !== 'TODAS' && item.entity !== selectedEntityFilter) {
        return false;
      }
      if (selectedStatusFilter !== 'TODAS' && item.status !== selectedStatusFilter) {
        return false;
      }
      return true;
    });
  }, [allCompanyObs, selectedEntityFilter, selectedStatusFilter]);

  // Totals & KPI metrics
  const todayStr = new Date().toISOString().split('T')[0];
  const advanceThresholdDays = currentParams.advanceReminderDays || 5;

  const totalEstimatedVES = companyObligations.reduce((sum, o) => {
    return sum + (o.status === 'pagada' ? (o.paymentAmountVES || o.estimatedAmountVES) : o.estimatedAmountVES);
  }, 0);

  const pendingCount = companyObligations.filter((o) => o.status === 'pendiente').length;
  const overdueCount = companyObligations.filter((o) => o.status === 'vencida').length;
  const paidCount = companyObligations.filter((o) => o.status === 'pagada').length;

  const upcomingCount = companyObligations.filter((o) => {
    if (o.status !== 'pendiente') return false;
    const diffTime = new Date(o.dueDate).getTime() - new Date(todayStr).getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays >= 0 && diffDays <= advanceThresholdDays;
  }).length;

  // Open Payment Modal
  const handleOpenPayModal = (ob: ObligationItem) => {
    setSelectedObligation(ob);
    setPayDate(new Date().toISOString().split('T')[0]);
    setPayAmount(ob.estimatedAmountVES.toString());
    setPayRef(ob.paymentReference || '');
    setPayBank(ob.bankUsed || 'Banco Mercantil');
    setPayNotes(ob.notes || '');
    setPayReceipt(ob.receipt);
    setIsPayModalOpen(true);
  };

  // Submit Payment
  const handleSubmitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedObligation) return;
    const amountVal = parseFloat(payAmount) || selectedObligation.estimatedAmountVES;
    onMarkPaid(selectedObligation.id, {
      paidDate: payDate,
      paymentReference: payRef.trim() || `PAGO-${Date.now().toString().slice(-6)}`,
      paymentAmountVES: amountVal,
      bankUsed: payBank,
      receipt: payReceipt,
      notes: payNotes.trim(),
    });
    setIsPayModalOpen(false);
    setSelectedObligation(null);
  };

  // Handle receipt file upload (Image or PDF)
  const handleReceiptUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPayReceiptError(null);

    if (file.size > 5 * 1024 * 1024) {
      setPayReceiptError('El archivo no debe exceder los 5 MB.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      if (dataUrl) {
        setPayReceipt({
          fileName: file.name,
          fileSize: file.size,
          fileType: file.type,
          dataUrl,
          uploadedAt: new Date().toISOString(),
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Save company parameters
  const handleSaveParams = () => {
    const updatedCompany: Company = {
      ...activeCompany,
      laborMunicipalParams: draftParams,
    };
    onUpdateCompany(updatedCompany);
    setIsParamsModalOpen(false);
  };

  // Open internal viewer with preloaded entity guidelines
  const handleOpenInternalViewer = (
    entity: ObligationEntity,
    name: string,
    url: string,
    amountVES?: number
  ) => {
    let instructions = 'Portal oficial para declarar y liquidar tributos y parafiscales.';
    if (entity === 'IVSS') {
      instructions =
        'Sistema Tiuna: Carga de altas y bajas de trabajadores (Forma 14-02 / 14-03), consulta y descarga de factura mensual para pago por taquilla o banca en línea.';
    } else if (entity === 'BANAVIH') {
      instructions =
        'Portal FAOV: Carga de nómina mensual de trabajadores y generación de planilla de pago (depósito dentro de los primeros 5 días hábiles del mes).';
    } else if (entity === 'INCES') {
      instructions =
        'Sistema Tributos INCES: Declaración trimestral del aporte patronal del 2% sobre remuneraciones y retención del 0,5% a utilidades de trabajadores al liquidarse.';
    } else if (entity === 'ISSO') {
      instructions =
        'INPSASEL / LOPCYMAT (ISSO): Registro de Delegados de Prevención, Comité de Seguridad y Salud Laboral (CSSL), declaración de accidentes de trabajo y gestión preventiva LOPCYMAT.';
    } else if (entity === 'MINPPTRASS') {
      instructions =
        'MPPT / MINPPTRASS (RNET): Declaración periódica obligatoria de condiciones de trabajo y solicitud / renovación de Solvencia Laboral.';
    } else if (entity === 'ALCALDIA') {
      instructions = `Rentas Municipales (${currentParams.municipalityName}): Declaración mensual de ingresos brutos por actividades económicas y liquidación de patente.`;
    } else if (entity === 'SENIAT') {
      instructions =
        'Portal Fiscal SENIAT: Declaración y pago de IVA (Forma 30), retenciones de IVA/ISLR y anticipos quincenales según calendario de sujetos pasivos especiales.';
    }

    setActivePortalViewer({
      name,
      entity,
      url: url || 'http://declaraciones.seniat.gob.ve/',
      instructions,
      suggestedAmountVES: amountVES,
    });
  };

  // Copy helpers
  const handleCopyText = async (text: string, type: 'rif' | 'amount') => {
    await safeCopyToClipboard(text);
    if (type === 'rif') {
      setCopiedRif(true);
      setTimeout(() => setCopiedRif(false), 2000);
    } else {
      setCopiedAmount(true);
      setTimeout(() => setCopiedAmount(false), 2000);
    }
  };

  // Create new custom obligation
  const handleCreateNewObligation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    const newOb: ObligationItem = {
      id: `ob-cust-${Date.now()}`,
      companyId: activeCompany.id,
      entity: newEntity,
      name: newName.trim(),
      description: newDesc.trim() || 'Obligación registrada manualmente',
      frequency: newFreq,
      dueDate: newDueDate,
      estimatedAmountVES: parseFloat(newAmount) || 0,
      status: newDueDate < todayStr ? 'vencida' : 'pendiente',
      officialPortalUrl: newPortalUrl.trim() || 'http://declaraciones.seniat.gob.ve/',
      isLaborObligation: newIsLabor,
      createdAt: new Date().toISOString(),
    };

    onSaveObligation(newOb);
    setIsNewObligationModalOpen(false);
    setNewName('');
    setNewDesc('');
  };

  // Colors & badges per entity
  const getEntityBadge = (entity: ObligationEntity) => {
    switch (entity) {
      case 'IVSS':
        return {
          bg: 'bg-blue-950/70 border-blue-600/50 text-blue-300',
          dot: 'bg-blue-400',
          label: 'IVSS (Seguro Social)',
        };
      case 'BANAVIH':
        return {
          bg: 'bg-amber-950/70 border-amber-600/50 text-amber-300',
          dot: 'bg-amber-400',
          label: 'BANAVIH (FAOV)',
        };
      case 'INCES':
        return {
          bg: 'bg-purple-950/70 border-purple-600/50 text-purple-300',
          dot: 'bg-purple-400',
          label: 'INCES (Aporte Patronal)',
        };
      case 'ISSO':
        return {
          bg: 'bg-teal-950/70 border-teal-600/50 text-teal-300',
          dot: 'bg-teal-400',
          label: 'ISSO (INPSASEL / LOPCYMAT)',
        };
      case 'MINPPTRASS':
        return {
          bg: 'bg-cyan-950/70 border-cyan-600/50 text-cyan-300',
          dot: 'bg-cyan-400',
          label: 'MPPT (MINPPTRASS / RNET)',
        };
      case 'ALCALDIA':
        return {
          bg: 'bg-emerald-950/70 border-emerald-600/50 text-emerald-300',
          dot: 'bg-emerald-400',
          label: 'Alcaldía (Patente)',
        };
      case 'SENIAT':
        return {
          bg: 'bg-rose-950/70 border-rose-600/50 text-rose-300',
          dot: 'bg-rose-400',
          label: 'SENIAT (IVA / ISLR)',
        };
      default:
        return {
          bg: 'bg-gray-800 border-gray-600 text-gray-300',
          dot: 'bg-gray-400',
          label: entity,
        };
    }
  };

  // Status badge styling
  const getStatusBadge = (status: ObligationStatus, dueDate: string) => {
    if (status === 'pagada') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/50">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          <span>Pagada</span>
        </span>
      );
    }
    if (status === 'vencida') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-red-950/90 text-red-300 border border-red-500/60 animate-pulse">
          <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
          <span>Vencida</span>
        </span>
      );
    }

    // Pendiente: check if upcoming within configured threshold
    const diffDays = Math.ceil(
      (new Date(dueDate).getTime() - new Date(todayStr).getTime()) / (1000 * 60 * 60 * 24)
    );
    if (diffDays <= advanceThresholdDays) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-[#33250a] text-amber-300 border border-amber-500/60">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span>Por Vencer ({diffDays}d)</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-gray-900 text-gray-300 border border-gray-700">
        <Clock className="w-3.5 h-3.5 text-gray-400" />
        <span>Pendiente</span>
      </span>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Disclaimer Mandatory Legal Header */}
      <div className="bg-[#181307] border-l-4 border-amber-500 border border-amber-600/40 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-amber-200/90 shadow-md">
        <div className="flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed">
            <span className="font-bold text-amber-300">AVISO LEGAL & NORMATIVO: </span>
            <span className="text-gray-200 font-medium">
              Todo monto calculado es un borrador de apoyo y referencia. Se recomienda la revisión
              y validación por un Contador Público Colegiado antes de enterar, pagar o declarar ante
              los organismos respectivos.
            </span>
            <p className="text-[11px] text-amber-400/90 mt-1">
              Topes legales de referencia: IVSS (5 salarios mínimos urbanos) • Paro Forzoso (10
              salarios mínimos urbanos) • Gaceta Oficial vigente.
            </p>
          </div>
        </div>

        <button
          onClick={() => {
            setDraftParams({ ...(activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS) });
            setIsParamsModalOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-[#2a220e] hover:bg-[#3d3113] border border-amber-500/50 text-amber-300 hover:text-white text-xs font-bold flex items-center gap-2 transition-all shadow-md shrink-0 cursor-pointer"
        >
          <Sliders className="w-3.5 h-3.5 text-amber-400" />
          <span>Parámetros & Nómina</span>
        </button>
      </div>

      {/* Main Top Header Card */}
      <div className="bg-[#12121a] border border-[#252538] rounded-2xl p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#222233] pb-4">
          <div className="flex items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#8f741c] text-black shadow-lg shadow-[#d4af37]/20">
              <CalendarDays className="w-7 h-7" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-white font-serif-cpa tracking-wide">
                  Calendario de Obligaciones
                </h2>
                <span className="text-xs bg-[#1f1b2d] text-amber-300 border border-[#d4af37]/40 px-2 py-0.5 rounded-md font-mono-numbers">
                  SENIAT • IVSS • BANAVIH • INCES • ALCALDÍA
                </span>
              </div>
              <p className="text-xs text-gray-400 mt-1 flex items-center gap-2 flex-wrap">
                <span>
                  Empresa: <strong className="text-white">{activeCompany.name}</strong>
                </span>
                <span>•</span>
                <span>
                  RIF: <strong className="text-amber-300 font-mono-numbers">{activeCompany.rif}</strong>
                </span>
                <span>•</span>
                <span>
                  Alcaldía:{' '}
                  <strong className="text-emerald-400">
                    {currentParams.municipalityName} (Día {currentParams.municipalityDueDay})
                  </strong>
                </span>
                <span>•</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    currentParams.hasEmployees
                      ? 'bg-blue-950/80 text-blue-300 border border-blue-500/40'
                      : 'bg-gray-800 text-gray-400 border border-gray-600'
                  }`}
                >
                  {currentParams.hasEmployees
                    ? `Nómina Activa (${currentParams.employeesCount} trabajadores)`
                    : 'Sin Trabajadores en Nómina'}
                </span>
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 flex-wrap">
            {onNavigateToNomina && (
              <button
                onClick={onNavigateToNomina}
                className="px-3.5 py-2 rounded-xl bg-[#182236] hover:bg-[#22304d] border border-blue-500/40 text-blue-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md"
              >
                <Users className="w-3.5 h-3.5 text-blue-400" />
                <span>Módulo Nómina & Prestaciones</span>
              </button>
            )}

            <button
              onClick={() => setIsNewObligationModalOpen(true)}
              className="px-3.5 py-2 rounded-xl bg-[#1c1b26] hover:bg-[#272636] border border-[#3d3c52] text-gray-200 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md"
            >
              <Plus className="w-3.5 h-3.5 text-[#d4af37]" />
              <span>Registrar Obligación</span>
            </button>

            <button
              onClick={() => {
                setDraftParams({ ...(activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS) });
                setIsParamsModalOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 transition-all shadow-lg shadow-[#d4af37]/20"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Configurar Parámetros</span>
            </button>
          </div>
        </div>

        {/* Quick KPI Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4">
          <div className="bg-[#171722] border border-[#262638] rounded-xl p-3.5">
            <div className="text-[11px] font-medium text-gray-400 flex items-center justify-between">
              <span>Total Estimado del Mes</span>
              <DollarSign className="w-3.5 h-3.5 text-[#d4af37]" />
            </div>
            <div className="text-lg font-bold text-white font-mono-numbers mt-1.5">
              Bs. {totalEstimatedVES.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-gray-400 font-mono-numbers mt-0.5">
              ≈ ${(totalEstimatedVES / (bcvRate || 1)).toFixed(2)} USD (Tasa Bs. {bcvRate.toFixed(2)})
            </div>
          </div>

          <div className="bg-[#171722] border border-[#262638] rounded-xl p-3.5">
            <div className="text-[11px] font-medium text-amber-300 flex items-center justify-between">
              <span>Pendientes & Por Vencer</span>
              <Clock className="w-3.5 h-3.5 text-amber-400" />
            </div>
            <div className="text-lg font-bold text-amber-300 font-mono-numbers mt-1.5">
              {pendingCount}{' '}
              <span className="text-xs font-normal text-gray-400">
                ({upcomingCount} en los próx. {advanceThresholdDays} días)
              </span>
            </div>
            <div className="text-[11px] text-gray-400 mt-0.5">Alertas activas en panel</div>
          </div>

          <div
            className={`border rounded-xl p-3.5 ${
              overdueCount > 0
                ? 'bg-red-950/40 border-red-800/60 text-red-200'
                : 'bg-[#171722] border-[#262638]'
            }`}
          >
            <div className="text-[11px] font-medium flex items-center justify-between">
              <span className={overdueCount > 0 ? 'text-red-300 font-bold' : 'text-gray-400'}>
                Vencidas Sin Pagar
              </span>
              <AlertTriangle className={`w-3.5 h-3.5 ${overdueCount > 0 ? 'text-red-400' : 'text-gray-500'}`} />
            </div>
            <div
              className={`text-lg font-bold font-mono-numbers mt-1.5 ${
                overdueCount > 0 ? 'text-red-400 animate-pulse' : 'text-white'
              }`}
            >
              {overdueCount}
            </div>
            <div className="text-[11px] text-gray-400 mt-0.5">
              {overdueCount > 0 ? '¡Riesgo de multas y recargos!' : 'Al día, sin atrasos'}
            </div>
          </div>

          <div className="bg-[#171722] border border-[#262638] rounded-xl p-3.5">
            <div className="text-[11px] font-medium text-emerald-400 flex items-center justify-between">
              <span>Solventadas / Pagadas</span>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-lg font-bold text-emerald-400 font-mono-numbers mt-1.5">{paidCount}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">Con comprobante o referencia</div>
          </div>
        </div>
      </div>

      {/* Official Portals Quick Launcher Bar */}
      <div className="bg-[#14141e] border border-[#242436] rounded-2xl p-4 shadow-md">
        <div className="flex items-center justify-between mb-3 border-b border-[#222233] pb-2">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-300">
            <Eye className="w-4 h-4 text-[#d4af37]" />
            <span>Portales Oficiales con Visor Interno (Venezuela)</span>
          </div>
          <span className="text-[10px] text-gray-400 hidden sm:inline">
            Abra directamente en la app o en nueva pestaña
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer(
                'SENIAT',
                'SENIAT - Portal Fiscal',
                'http://declaraciones.seniat.gob.ve/'
              )
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-rose-300 group-hover:text-rose-200">SENIAT</span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-400" />
            </div>
            <span className="text-[10px] text-gray-400">IVA, ISLR y Retenciones</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer('IVSS', 'IVSS - Sistema Tiuna', 'http://tiuna.ivss.gob.ve/')
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-blue-300 group-hover:text-blue-200">IVSS Tiuna</span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-blue-400" />
            </div>
            <span className="text-[10px] text-gray-400">Seguro Social y Paro</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer(
                'BANAVIH',
                'BANAVIH - FAOV en Línea',
                'https://faov.banavih.gob.ve/'
              )
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-amber-300 group-hover:text-amber-200">BANAVIH</span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-amber-400" />
            </div>
            <span className="text-[10px] text-gray-400">FAOV Política Habitacional</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer(
                'INCES',
                'INCES - Tributos en Línea',
                'https://tributos.inces.gob.ve/'
              )
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-purple-300 group-hover:text-purple-200">INCES</span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-purple-400" />
            </div>
            <span className="text-[10px] text-gray-400">Aporte Patronal 2%</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer(
                'MINPPTRASS',
                'MINPPTRASS - Sistema RNET',
                'https://rnet.mpppst.gob.ve/'
              )
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-cyan-300 group-hover:text-cyan-200">MINPPTRASS</span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-cyan-400" />
            </div>
            <span className="text-[10px] text-gray-400">RNET Solvencia Laboral</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleOpenInternalViewer(
                'ALCALDIA',
                `Alcaldía - ${currentParams.municipalityName}`,
                currentParams.municipalityPortalUrl || 'https://sedat.chacao.gob.ve/'
              )
            }
            className="p-2.5 rounded-xl bg-[#1b1924] hover:bg-[#252233] border border-[#332f48] text-gray-300 hover:text-white text-xs flex flex-col gap-1 transition-all group text-left"
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-emerald-300 group-hover:text-emerald-200">
                Alcaldía
              </span>
              <Eye className="w-3.5 h-3.5 text-gray-400 group-hover:text-emerald-400" />
            </div>
            <span className="text-[10px] text-gray-400 truncate">
              {currentParams.municipalityName.replace(/Municipio\s*/i, '')}
            </span>
          </button>
        </div>
      </div>

      {/* Filters & Tabs Row (REGLA 4: IVSS y demás obligaciones con contadores visibles) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#111118] border border-[#242436] p-3 rounded-2xl">
        {/* Entity Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          {[
            { id: 'TODAS', label: `TODAS (${entityCounts.TODAS})` },
            { id: 'IVSS', label: `IVSS (${entityCounts.IVSS})` },
            { id: 'INCES', label: `INCES (${entityCounts.INCES})` },
            { id: 'BANAVIH', label: `BANAVIH (${entityCounts.BANAVIH})` },
            { id: 'ISSO', label: `ISSO / INPSASEL (${entityCounts.ISSO})` },
            { id: 'SENIAT', label: `SENIAT (${entityCounts.SENIAT})` },
            { id: 'ALCALDIA', label: `ALCALDÍA (${entityCounts.ALCALDIA})` },
            { id: 'MINPPTRASS', label: `MPPT / RNET (${entityCounts.MINPPTRASS})` },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setSelectedEntityFilter(item.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                selectedEntityFilter === item.id
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b08d24] text-black shadow-md font-bold'
                  : 'bg-[#181824] hover:bg-[#222232] text-gray-300 border border-[#2d2d3e]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Status Filters */}
        <div className="flex items-center gap-1.5 shrink-0">
          {['TODAS', 'pendiente', 'vencida', 'pagada'].map((st) => (
            <button
              key={st}
              onClick={() => setSelectedStatusFilter(st)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                selectedStatusFilter === st
                  ? 'bg-white/10 text-white border border-white/20'
                  : 'text-gray-400 hover:text-gray-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Obligations List / Cards View */}
      {companyObligations.length === 0 ? (
        <div className="bg-[#12121a] border border-[#232334] rounded-2xl p-12 text-center text-gray-400 space-y-3">
          <Calendar className="w-10 h-10 text-gray-600 mx-auto" />
          <h4 className="text-base font-bold text-white">No hay obligaciones para este filtro</h4>
          <p className="text-xs text-gray-400 max-w-md mx-auto">
            {currentParams.hasEmployees === false
              ? 'Esta empresa está configurada como "Sin Trabajadores en Nómina", por lo que las obligaciones laborales parafiscales (IVSS, BANAVIH, INCES, RNET) están ocultas.'
              : 'Verifique los filtros seleccionados o agregue una nueva obligación personalizada.'}
          </p>
          {currentParams.hasEmployees === false && (
            <button
              onClick={() => {
                setDraftParams({ ...(activeCompany.laborMunicipalParams || DEFAULT_LABOR_MUNICIPAL_PARAMS) });
                setIsParamsModalOpen(true);
              }}
              className="mt-2 px-4 py-2 rounded-xl bg-[#221f14] border border-[#d4af37]/40 text-[#f5de8f] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#322b17]"
            >
              <Users className="w-4 h-4 text-[#d4af37]" />
              <span>Activar Nómina de Trabajadores</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {companyObligations.map((ob) => {
            const badge = getEntityBadge(ob.entity);
            const isDueSoon =
              ob.status === 'pendiente' &&
              Math.ceil((new Date(ob.dueDate).getTime() - new Date(todayStr).getTime()) / 86400000) <=
                advanceThresholdDays;

            return (
              <div
                key={ob.id}
                className={`rounded-2xl border transition-all p-5 flex flex-col justify-between space-y-4 shadow-lg ${
                  ob.status === 'pagada'
                    ? 'bg-[#121516]/90 border-emerald-900/40 hover:border-emerald-600/50'
                    : ob.status === 'vencida'
                    ? 'bg-[#1a1214]/90 border-red-900/50 hover:border-red-600/60'
                    : isDueSoon
                    ? 'bg-[#191612]/90 border-amber-900/60 hover:border-amber-500/70'
                    : 'bg-[#14141d] border-[#262638] hover:border-[#38384f]'
                }`}
              >
                {/* Card Top: Entity Tag, Freq & Status */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border ${badge.bg}`}
                      >
                        <span className={`w-2 h-2 rounded-full ${badge.dot}`} />
                        <span>{badge.label}</span>
                      </span>
                      <span className="text-[11px] text-gray-400 font-mono uppercase bg-[#1d1d29] px-2 py-0.5 rounded border border-[#2d2d3e]">
                        {ob.frequency}
                      </span>
                    </div>

                    {getStatusBadge(ob.status, ob.dueDate)}
                  </div>

                  {/* Name and Description */}
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-white text-sm leading-snug">{ob.name}</h3>
                    {ob.isSampleData && (
                      <span className="bg-amber-500/20 text-amber-300 border border-amber-500/50 text-[9px] px-1.5 py-0.2 rounded font-bold tracking-wider">
                        DATOS DE EJEMPLO
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1 leading-relaxed">{ob.description}</p>
                </div>

                {/* Card Middle: Due Date, Amounts & Proof info */}
                <div className="bg-[#0e0e14] border border-[#1f1f2e] rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-400 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      <span>Vencimiento:</span>
                    </span>
                    <span
                      className={`font-mono-numbers font-bold ${
                        ob.status === 'vencida'
                          ? 'text-red-400'
                          : isDueSoon
                          ? 'text-amber-400'
                          : 'text-gray-200'
                      }`}
                    >
                      {ob.dueDate}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs border-t border-[#1a1a26] pt-2">
                    <span className="text-gray-400">
                      {ob.status === 'pagada' ? 'Monto Pagado:' : 'Monto Estimado:'}
                    </span>
                    <div className="text-right">
                      <div className="font-mono-numbers font-bold text-white text-sm">
                        Bs.{' '}
                        {(ob.status === 'pagada' && ob.paymentAmountVES
                          ? ob.paymentAmountVES
                          : ob.isLaborObligation && (!currentParams.hasEmployees || currentParams.employeesCount <= 0)
                          ? 0
                          : ob.estimatedAmountVES
                        ).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-[10px] text-gray-400 font-mono-numbers">
                        ≈ ${(
                          (ob.status === 'pagada' && ob.paymentAmountVES
                            ? ob.paymentAmountVES
                            : ob.isLaborObligation && (!currentParams.hasEmployees || currentParams.employeesCount <= 0)
                            ? 0
                            : ob.estimatedAmountVES) / (bcvRate || 1)
                        ).toFixed(2)}{' '}
                        USD
                      </div>
                    </div>
                  </div>

                  {/* Warning if lack of required data (0 employees) (REGLA 4) */}
                  {ob.isLaborObligation && (!currentParams.hasEmployees || currentParams.employeesCount <= 0) && (
                    <div className="p-2.5 rounded-lg bg-[#24170a] border border-amber-600/50 text-[11px] text-amber-200/90 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>Requiere registrar nómina / personal</span>
                      </div>
                      <p className="text-[10px] text-gray-300 leading-relaxed">
                        Esta empresa está configurada sin trabajadores activos en nómina (0 empleados). El monto estimado permanece en Bs. 0,00 hasta registrar personal en Nómina o Parámetros Laborales.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (onNavigateToNomina) {
                            onNavigateToNomina();
                          } else {
                            setIsParamsModalOpen(true);
                          }
                        }}
                        className="px-2 py-1 rounded bg-[#3d2a0c] hover:bg-[#523810] border border-amber-500/40 text-[10px] text-amber-200 font-bold transition-colors cursor-pointer"
                      >
                        Registrar Trabajadores →
                      </button>
                    </div>
                  )}

                  {ob.status !== 'pagada' && (
                    <div className="text-[10px] text-amber-400/90 italic flex items-center justify-end gap-1 pt-0.5 border-t border-[#161622]">
                      <Info className="w-3 h-3 text-amber-400 shrink-0" />
                      <span>Valor de referencia: confirmar con el organismo o con su contador</span>
                    </div>
                  )}

                  {/* If paid, show payment details and voucher link */}
                  {ob.status === 'pagada' && (
                    <div className="border-t border-[#1a1a26] pt-2 text-[11px] text-emerald-300/90 flex flex-wrap items-center justify-between gap-1">
                      <div>
                        <span>Ref: {ob.paymentReference || 'S/N'}</span>
                        {ob.bankUsed && <span> • {ob.bankUsed}</span>}
                        {ob.paidDate && <span> • {ob.paidDate}</span>}
                      </div>

                      {ob.receipt && (
                        <button
                          onClick={() => {
                            setSelectedObligation(ob);
                            setIsReceiptViewerOpen(true);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 hover:text-white font-medium hover:bg-emerald-900/60 transition-colors"
                        >
                          <Paperclip className="w-3 h-3 text-emerald-400" />
                          <span>Ver Comprobante</span>
                        </button>
                      )}
                    </div>
                  )}

                  {ob.notes && (
                    <div className="text-[10px] text-amber-300/80 bg-[#1e1b12] p-1.5 rounded border border-[#3b3318]">
                      {ob.notes}
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#20202e]">
                  <div className="flex items-center gap-1.5">
                    {ob.officialPortalUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenInternalViewer(
                              ob.entity,
                              ob.name,
                              ob.officialPortalUrl,
                              ob.status === 'pagada' ? ob.paymentAmountVES : ob.estimatedAmountVES
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-[#1a1a26] hover:bg-[#252538] text-amber-300 hover:text-white text-xs font-medium flex items-center gap-1.5 transition-colors border border-[#2d2d40]"
                          title="Abrir en el visor interno de la app"
                        >
                          <Eye className="w-3.5 h-3.5 text-amber-400" />
                          <span>Visor Interno</span>
                        </button>
                        <a
                          href={ob.officialPortalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg bg-[#1a1a26] hover:bg-[#252538] text-gray-400 hover:text-white transition-colors border border-[#2d2d40]"
                          title="Abrir en pestaña nueva"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {ob.status !== 'pagada' ? (
                      <button
                        onClick={() => handleOpenPayModal(ob)}
                        className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-md shadow-emerald-950/40"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Registrar Pago</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => handleOpenPayModal(ob)}
                        className="px-3 py-1.5 rounded-lg bg-[#1c1c28] hover:bg-[#28283a] text-gray-300 text-xs font-medium flex items-center gap-1 border border-[#303046]"
                      >
                        <span>Editar Pago</span>
                      </button>
                    )}

                    <button
                      onClick={() => setObligationToDeleteConfirm(ob)}
                      className="p-1.5 rounded-lg bg-[#1c1c24] hover:bg-red-950/60 text-gray-400 hover:text-red-300 border border-[#2e2e3d] hover:border-red-800/40 transition-colors"
                      title="Eliminar obligación"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL 1: Parámetros Laborales y Municipales por Empresa */}
      {isParamsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-5 sm:p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#8c711a] text-black">
                  <Sliders className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-serif-cpa text-lg font-bold text-white">
                    Parámetros Laborales & Municipales
                  </h3>
                  <p className="text-xs text-gray-400">
                    Empresa: <strong className="text-amber-300">{activeCompany.name}</strong> • RIF:{' '}
                    <strong className="text-white font-mono-numbers">{activeCompany.rif}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsParamsModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#20202e] hover:bg-[#2c2c3e] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Warning / Legal Banner inside Params */}
            <div className="bg-[#1b170c] border border-amber-600/40 rounded-xl p-3 text-xs text-amber-200/90 leading-relaxed">
              <strong className="text-amber-300">Valores de Referencia Flexibles: </strong>
              Los porcentajes, topes y montos son completamente configurables según la realidad de su
              empresa. El sistema recalcula los borradores de apoyo en tiempo real.
            </div>

            <div className="space-y-5">
              {/* Toggle: Has Employees */}
              <div className="bg-[#181824] border border-[#2e2e42] rounded-xl p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-white text-sm flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#d4af37]" />
                    <span>¿La empresa tiene trabajadores en nómina?</span>
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Si se desactiva, se ocultan las obligaciones de IVSS, Paro Forzoso, FAOV, INCES y
                    Solvencia Laboral, mostrando únicamente SENIAT y Alcaldía.
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={draftParams.hasEmployees}
                    onChange={(e) =>
                      setDraftParams({ ...draftParams, hasEmployees: e.target.checked })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#d4af37]"></div>
                </label>
              </div>

              {/* Labor Section (Only if has employees) */}
              {draftParams.hasEmployees && (
                <div className="bg-[#151522] border border-[#2b2b3e] rounded-xl p-4 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#252538] pb-2">
                    <span className="text-xs font-bold text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5 text-[#d4af37]" />
                      Nómina, Salarios y Parafiscales
                    </span>
                    <span className="text-[11px] text-gray-400 font-mono-numbers">
                      {draftParams.employeesCount} trabajador(es)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        Número de Trabajadores:
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={draftParams.employeesCount}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            employeesCount: parseInt(e.target.value, 10) || 1,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                      />
                    </div>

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
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                      />
                      <span className="text-[10px] text-gray-400">Referencia de cálculo para topes</span>
                    </div>

                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        Nómina Base Total Mensual (Bs.):
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={draftParams.monthlyPayrollBaseVES}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            monthlyPayrollBaseVES: parseFloat(e.target.value) || 0,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                      />
                      <span className="text-[10px] text-gray-400">Masa salarial gravable mensual</span>
                    </div>
                  </div>

                  {/* IVSS Risk Class & Rates */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-[#222234]">
                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        Clase de Riesgo IVSS (Patrono):
                      </label>
                      <select
                        value={draftParams.ivssRiskClass}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            ivssRiskClass: parseInt(e.target.value, 10) as 1 | 2 | 3,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none cursor-pointer"
                      >
                        <option value={1}>Clase I - Riesgo Mínimo (9% patrono)</option>
                        <option value={2}>Clase II - Riesgo Medio (10% patrono)</option>
                        <option value={3}>Clase III - Riesgo Máximo (11% patrono)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        Aporte Trabajador IVSS (%):
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={draftParams.ivssWorkerRate}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            ivssWorkerRate: parseFloat(e.target.value) || 4,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                      />
                      <span className="text-[10px] text-gray-400">Tope: {draftParams.ivssCapSalaries} SMU</span>
                    </div>

                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        FAOV Total (% trabajador + patrono):
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="0.1"
                          value={draftParams.faovWorkerRate}
                          title="Aporte trabajador FAOV"
                          onChange={(e) =>
                            setDraftParams({
                              ...draftParams,
                              faovWorkerRate: parseFloat(e.target.value) || 1,
                            })
                          }
                          className="w-1/2 bg-[#0d0d14] border border-[#333348] rounded-xl px-2.5 py-2 text-white font-mono-numbers text-center"
                        />
                        <input
                          type="number"
                          step="0.1"
                          value={draftParams.faovEmployerRate}
                          title="Aporte patronal FAOV"
                          onChange={(e) =>
                            setDraftParams({
                              ...draftParams,
                              faovEmployerRate: parseFloat(e.target.value) || 2,
                            })
                          }
                          className="w-1/2 bg-[#0d0d14] border border-[#333348] rounded-xl px-2.5 py-2 text-white font-mono-numbers text-center"
                        />
                      </div>
                      <span className="text-[10px] text-gray-400">1% trab. + 2% pat. = 3%</span>
                    </div>
                  </div>

                  {/* INCES & MINPPTRASS */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#222234]">
                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        INCES Patronal Trimestral (%):
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={draftParams.incesEmployerRate}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            incesEmployerRate: parseFloat(e.target.value) || 2,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                      />
                      <span className="text-[10px] text-gray-400">2% sobre nómina integral trimestral</span>
                    </div>

                    <div>
                      <label className="block text-gray-300 font-medium mb-1">
                        Vencimiento Solvencia Laboral (RNET):
                      </label>
                      <input
                        type="date"
                        value={draftParams.rnetSolvencyExpirationDate}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            rnetSolvencyExpirationDate: e.target.value,
                          })
                        }
                        className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Municipal Section */}
              <div className="bg-[#151522] border border-[#2b2b3e] rounded-xl p-4 space-y-3">
                <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-[#252538] pb-2">
                  <Landmark className="w-3.5 h-3.5 text-emerald-400" />
                  Alcaldía & Tributos Municipales
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-gray-300 font-medium mb-1">Nombre del Municipio:</label>
                    <input
                      type="text"
                      value={draftParams.municipalityName}
                      onChange={(e) =>
                        setDraftParams({ ...draftParams, municipalityName: e.target.value })
                      }
                      placeholder="Ej. Municipio Chacao, Sucre, Libertador..."
                      className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-gray-300 font-medium mb-1">
                      Día del Mes para Vencimiento (1 al 31):
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="31"
                      value={draftParams.municipalityDueDay}
                      onChange={(e) =>
                        setDraftParams({
                          ...draftParams,
                          municipalityDueDay: parseInt(e.target.value, 10) || 15,
                        })
                      }
                      className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                    />
                    <span className="text-[10px] text-gray-400">Cada municipio fija su fecha límite</span>
                  </div>

                  <div>
                    <label className="block text-gray-300 font-medium mb-1">
                      Alícuota Patente Actividades Económicas (%):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={draftParams.municipalityActivityRate}
                      onChange={(e) =>
                        setDraftParams({
                          ...draftParams,
                          municipalityActivityRate: parseFloat(e.target.value) || 1.5,
                        })
                      }
                      className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                    />
                    <span className="text-[10px] text-gray-400">Porcentaje sobre ventas brutas</span>
                  </div>

                  <div>
                    <label className="block text-gray-300 font-medium mb-1">
                      Base de Ingresos Brutos Estimada (Bs.):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={draftParams.municipalityGrossIncomeEstimateVES}
                      onChange={(e) =>
                        setDraftParams({
                          ...draftParams,
                          municipalityGrossIncomeEstimateVES: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                    />
                    <span className="text-[10px] text-gray-400">Para calcular el monto estimado</span>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-gray-300 font-medium mb-1">
                      URL del Portal de la Alcaldía (Opcional):
                    </label>
                    <input
                      type="url"
                      value={draftParams.municipalityPortalUrl || ''}
                      onChange={(e) =>
                        setDraftParams({ ...draftParams, municipalityPortalUrl: e.target.value })
                      }
                      placeholder="https://..."
                      className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white text-xs font-mono focus:border-[#d4af37] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Notification Advance Threshold */}
              <div className="bg-[#151522] border border-[#2b2b3e] rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-white text-xs flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-amber-400" />
                      <span>Anticipación de Recordatorios y Alertas de Vencimiento:</span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Destaca las obligaciones como "Por Vencer" en el Tablero Principal y en este calendario.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[7, 3, 1].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDraftParams({ ...draftParams, advanceReminderDays: d })}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                          draftParams.advanceReminderDays === d
                            ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md'
                            : 'bg-[#1c1c28] hover:bg-[#28283a] text-gray-300 border border-[#33334a]'
                        }`}
                      >
                        {d} {d === 1 ? 'día antes' : 'días antes'}
                      </button>
                    ))}
                    <div className="flex items-center gap-1 bg-[#0d0d14] border border-[#333348] rounded-lg px-2 py-1">
                      <span className="text-[10px] text-gray-400">Otro:</span>
                      <input
                        type="number"
                        min="1"
                        max="30"
                        value={draftParams.advanceReminderDays}
                        onChange={(e) =>
                          setDraftParams({
                            ...draftParams,
                            advanceReminderDays: parseInt(e.target.value, 10) || 1,
                          })
                        }
                        className="w-12 bg-transparent text-white font-mono-numbers text-xs text-center focus:outline-none"
                      />
                      <span className="text-[10px] text-gray-400">días</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Preview of Calculated Monthly Estimates */}
              <div className="bg-[#101018] border border-[#232338] rounded-xl p-3.5 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#f5de8f] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#d4af37]" />
                    Estimación Mensual Recalculada en Tiempo Real:
                  </span>
                  <span className="text-[10px] text-amber-300/90 italic flex items-center gap-1">
                    <Info className="w-3 h-3 text-amber-400" />
                    Valor de referencia: confirmar con el organismo o con su contador
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono-numbers">
                  <div className="bg-[#171724] p-2 rounded-lg">
                    <span className="text-gray-400 block text-[10px]">IVSS Total:</span>
                    <strong className="text-white">Bs. {calculatedEstimates.ivssTotalVES.toFixed(2)}</strong>
                  </div>
                  <div className="bg-[#171724] p-2 rounded-lg">
                    <span className="text-gray-400 block text-[10px]">FAOV (3%):</span>
                    <strong className="text-white">Bs. {calculatedEstimates.faovTotalVES.toFixed(2)}</strong>
                  </div>
                  <div className="bg-[#171724] p-2 rounded-lg">
                    <span className="text-gray-400 block text-[10px]">Paro Forzoso:</span>
                    <strong className="text-white">Bs. {calculatedEstimates.paroForzosoTotalVES.toFixed(2)}</strong>
                  </div>
                  <div className="bg-[#171724] p-2 rounded-lg">
                    <span className="text-gray-400 block text-[10px]">Alcaldía Patente:</span>
                    <strong className="text-emerald-400">Bs. {calculatedEstimates.alcaldiaVES.toFixed(2)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="space-y-3 pt-3 border-t border-[#252538]">
              {showResetDefaultsConfirm && onResetDefaults && (
                <div className="p-2.5 rounded-xl bg-amber-950/50 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                  <span>¿Restaurar los parámetros laborales a los valores oficiales de referencia?</span>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setShowResetDefaultsConfirm(false)}
                      className="px-3 py-1 rounded-lg bg-[#20202e] text-gray-300 font-medium"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftParams({ ...DEFAULT_LABOR_MUNICIPAL_PARAMS });
                        onResetDefaults();
                        setShowResetDefaultsConfirm(false);
                      }}
                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold"
                    >
                      Sí, Restaurar
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                {onResetDefaults && !showResetDefaultsConfirm && (
                  <button
                    type="button"
                    onClick={() => setShowResetDefaultsConfirm(true)}
                    className="text-xs text-gray-400 hover:text-amber-300 transition-colors"
                  >
                    Restaurar Valores por Defecto
                  </button>
                )}

                <div className="flex items-center gap-3 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      setIsParamsModalOpen(false);
                      setShowResetDefaultsConfirm(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#20202e] hover:bg-[#2b2b3e] text-gray-300 text-xs font-medium"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveParams}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black text-xs font-bold shadow-lg hover:brightness-110"
                  >
                    Guardar Parámetros
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: Registrar Pago & Adjuntar Comprobante */}
      {isPayModalOpen && selectedObligation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13131c] border border-emerald-500/60 rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-500/40">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-serif-cpa">
                    Registrar Pago de Obligación
                  </h3>
                  <p className="text-xs text-gray-400 truncate max-w-xs">{selectedObligation.name}</p>
                </div>
              </div>
              <button
                onClick={() => setIsPayModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#20202e] hover:bg-[#2c2c3e] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPayment} className="space-y-4 text-xs">
              <div className="bg-[#181824] p-3 rounded-xl border border-[#2b2b3e] space-y-1">
                <div className="flex justify-between text-gray-300">
                  <span>Ente Recaudador:</span>
                  <strong className="text-white">{selectedObligation.entity}</strong>
                </div>
                <div className="flex justify-between text-gray-300">
                  <span>Vencimiento Oficial:</span>
                  <strong className="font-mono-numbers text-amber-300">{selectedObligation.dueDate}</strong>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Fecha Real de Pago:</label>
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Monto Pagado en Bs.:</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers font-bold focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">
                    Nro. de Referencia / Transferencia:
                  </label>
                  <input
                    type="text"
                    required
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="Ej. REF-984021"
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Banco Emisor:</label>
                  <select
                    value={payBank}
                    onChange={(e) => setPayBank(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                  >
                    <option value="Banco Mercantil">Banco Mercantil</option>
                    <option value="Banesco Banco Universal">Banesco Banco Universal</option>
                    <option value="Banco de Venezuela (BDV)">Banco de Venezuela (BDV)</option>
                    <option value="BBVA Banco Provincial">BBVA Banco Provincial</option>
                    <option value="Banco Nacional de Crédito (BNC)">Banco Nacional de Crédito (BNC)</option>
                    <option value="Bancaribe">Bancaribe</option>
                    <option value="Banplus">Banplus</option>
                    <option value="Portal Oficial (Débito Directo)">Portal Oficial (Débito Directo)</option>
                  </select>
                </div>
              </div>

              {/* Receipt File Upload */}
              <div>
                <label className="block text-gray-300 font-medium mb-1">
                  Comprobante de Pago / Recibo Digital (Foto o PDF):
                </label>
                <div className="border-2 border-dashed border-[#34344c] hover:border-emerald-500/60 rounded-xl p-3 text-center transition-colors">
                  {payReceipt ? (
                    <div className="flex items-center justify-between bg-emerald-950/40 p-2.5 rounded-lg border border-emerald-600/40">
                      <div className="flex items-center gap-2 truncate">
                        <Paperclip className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span className="text-white font-medium truncate">{payReceipt.fileName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPayReceipt(undefined)}
                        className="text-red-400 hover:text-red-200 text-xs px-2 py-0.5"
                      >
                        Quitar
                      </button>
                    </div>
                  ) : (
                    <label className="cursor-pointer block space-y-1">
                      <Upload className="w-6 h-6 text-gray-400 mx-auto" />
                      <div className="text-gray-300 font-medium">Adjuntar imagen o comprobante PDF</div>
                      <div className="text-[10px] text-gray-500">Máximo 5 MB (se almacena localmente)</div>
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleReceiptUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
                {payReceiptError && (
                  <p className="text-[11px] text-rose-300 mt-1.5 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span>{payReceiptError}</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">Notas u Observaciones:</label>
                <textarea
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                  placeholder="Comentarios adicionales para el archivo contable..."
                  rows={2}
                  className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl p-2.5 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-[#222233]">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#20202e] hover:bg-[#2b2b3e] text-gray-300 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-110 text-white text-xs font-bold shadow-lg shadow-emerald-900/40"
                >
                  Guardar Pago y Marcar Solvente
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Registrar Nueva Obligación Personalizada */}
      {isNewObligationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-lg p-5 sm:p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#d4af37]/20 text-[#d4af37]">
                  <Plus className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white font-serif-cpa">
                  Registrar Nueva Obligación
                </h3>
              </div>
              <button
                onClick={() => setIsNewObligationModalOpen(false)}
                className="p-1.5 rounded-lg bg-[#20202e] hover:bg-[#2c2c3e] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateNewObligation} className="space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Ente / Organismo:</label>
                  <select
                    value={newEntity}
                    onChange={(e) => setNewEntity(e.target.value as ObligationEntity)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="ALCALDIA">Alcaldía (Tributos Municipales)</option>
                    <option value="SENIAT">SENIAT (Tributos Nacionales)</option>
                    <option value="IVSS">IVSS (Seguro Social)</option>
                    <option value="BANAVIH">BANAVIH (FAOV)</option>
                    <option value="INCES">INCES</option>
                    <option value="ISSO">ISSO (INPSASEL / LOPCYMAT)</option>
                    <option value="MINPPTRASS">MPPT (MINPPTRASS)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Frecuencia:</label>
                  <select
                    value={newFreq}
                    onChange={(e) => setNewFreq(e.target.value as ObligationFrequency)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                  >
                    <option value="mensual">Mensual</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="trimestral">Trimestral</option>
                    <option value="anual">Anual</option>
                    <option value="eventual">Eventual</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">Nombre de la Obligación:</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Tasa de Aseo Urbano y Domiciliario"
                  className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">Descripción / Período:</label>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Detalles sobre base o comprobante requerido..."
                  className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-medium mb-1">Fecha de Vencimiento:</label>
                  <input
                    type="date"
                    required
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white focus:border-[#d4af37] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-gray-300 font-medium mb-1">Monto Estimado (Bs.):</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white font-mono-numbers focus:border-[#d4af37] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-gray-300 font-medium mb-1">
                  Enlace al Portal Oficial (Opcional):
                </label>
                <input
                  type="url"
                  value={newPortalUrl}
                  onChange={(e) => setNewPortalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full bg-[#0d0d14] border border-[#333348] rounded-xl px-3 py-2 text-white text-xs font-mono focus:border-[#d4af37] focus:outline-none"
                />
              </div>

              <div className="pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    checked={newIsLabor}
                    onChange={(e) => setNewIsLabor(e.target.checked)}
                    className="w-4 h-4 rounded text-[#d4af37] bg-[#0d0d14] border-gray-600 focus:ring-0"
                  />
                  <span>Es una obligación ligada a nómina de trabajadores</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#222233]">
                <button
                  type="button"
                  onClick={() => setIsNewObligationModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[#20202e] hover:bg-[#2b2b3e] text-gray-300 text-xs font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#aa851d] text-black text-xs font-bold shadow-lg"
                >
                  Crear Obligación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Visor de Comprobante Adjunto */}
      {isReceiptViewerOpen && selectedObligation?.receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/90 backdrop-blur-md animate-fade-in">
          <div className="bg-[#13131c] border border-emerald-500/60 rounded-2xl w-full max-w-2xl p-5 shadow-2xl text-white space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <div className="flex items-center gap-2.5">
                <Paperclip className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">Comprobante de Pago Adjunto</h3>
                  <p className="text-xs text-gray-400">{selectedObligation.receipt.fileName}</p>
                </div>
              </div>
              <button
                onClick={() => setIsReceiptViewerOpen(false)}
                className="p-1.5 rounded-lg bg-[#20202e] hover:bg-[#2c2c3e] text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-[#0a0a0f] rounded-xl p-2 border border-[#222233] flex items-center justify-center">
              {selectedObligation.receipt.fileType?.includes('pdf') ||
              selectedObligation.receipt.dataUrl.startsWith('data:application/pdf') ? (
                <iframe
                  src={selectedObligation.receipt.dataUrl}
                  title="Comprobante PDF"
                  className="w-full h-[60vh] rounded-lg"
                />
              ) : (
                <img
                  src={selectedObligation.receipt.dataUrl}
                  alt="Comprobante"
                  className="max-h-[60vh] max-w-full rounded-lg object-contain shadow-md"
                />
              )}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#222233] text-xs">
              <div className="text-gray-400">
                Subido el: {new Date(selectedObligation.receipt.uploadedAt).toLocaleString('es-VE')}
              </div>
              <a
                href={selectedObligation.receipt.dataUrl}
                download={selectedObligation.receipt.fileName}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-medium flex items-center gap-1.5 transition-colors"
              >
                <span>Descargar Archivo</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Visor Interno de Portales Oficiales (Venezuela) */}
      {activePortalViewer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-md animate-fade-in">
          <div className="bg-[#12111a] border border-[#d4af37]/60 rounded-2xl w-full max-w-5xl h-[92vh] p-4 sm:p-5 shadow-2xl text-white flex flex-col space-y-3">
            {/* Modal Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252538] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#8c711a] text-black shrink-0">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-bold border ${
                        getEntityBadge(activePortalViewer.entity).bg
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          getEntityBadge(activePortalViewer.entity).dot
                        }`}
                      />
                      <span>{getEntityBadge(activePortalViewer.entity).label}</span>
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-white truncate max-w-xs sm:max-w-md">
                      {activePortalViewer.name}
                    </h3>
                  </div>
                  <p className="text-[11px] text-gray-400 font-mono truncate mt-0.5 max-w-sm sm:max-w-xl">
                    {activePortalViewer.url}
                  </p>
                </div>
              </div>

              {/* Fast Copy & External Actions */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleCopyText(activeCompany.rif, 'rif')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-mono font-medium transition-all flex items-center gap-1.5 border ${
                    copiedRif
                      ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                      : 'bg-[#1a1926] hover:bg-[#252438] border-[#38374e] text-gray-200'
                  }`}
                  title="Copiar RIF de la empresa para pegar en el portal"
                >
                  <FileText className="w-3.5 h-3.5 text-[#d4af37]" />
                  <span>{copiedRif ? '¡RIF Copiado!' : `RIF: ${activeCompany.rif}`}</span>
                </button>

                {activePortalViewer.suggestedAmountVES !== undefined && activePortalViewer.suggestedAmountVES > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        activePortalViewer.suggestedAmountVES!.toFixed(2),
                        'amount'
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl text-xs font-mono-numbers font-medium transition-all flex items-center gap-1.5 border ${
                      copiedAmount
                        ? 'bg-emerald-950 border-emerald-500 text-emerald-300'
                        : 'bg-[#1a1926] hover:bg-[#252438] border-[#38374e] text-amber-300'
                    }`}
                    title="Copiar monto en bolívares para declarar"
                  >
                    <DollarSign className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {copiedAmount
                        ? '¡Monto Copiado!'
                        : `Bs. ${activePortalViewer.suggestedAmountVES.toLocaleString('es-VE', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`}
                    </span>
                  </button>
                )}

                <a
                  href={activePortalViewer.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-700 to-teal-800 hover:brightness-110 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow"
                  title="Abrir directamente en una nueva pestaña"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Pestaña Nueva</span>
                </a>

                <button
                  type="button"
                  onClick={() => setActivePortalViewer(null)}
                  className="p-1.5 rounded-lg bg-[#20202e] hover:bg-[#2c2c3e] text-gray-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Entity Guide & Security Frame Notice */}
            <div className="bg-[#181622] border border-[#2d2a3f] rounded-xl p-3 text-xs space-y-1.5 shrink-0">
              <div className="flex items-start gap-2 text-amber-200">
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-amber-300">Paso a seguir: </strong>
                  <span>{activePortalViewer.instructions}</span>
                </div>
              </div>
              <div className="text-[11px] text-gray-400 pl-6 leading-relaxed">
                <span className="text-gray-300 font-semibold">Nota técnica:</span> Algunos servidores
                del Estado venezolano (como el SENIAT o IVSS) configuran políticas de cabecera{' '}
                <code className="text-[#f5de8f] bg-[#0f0e16] px-1 py-0.5 rounded font-mono text-[10px]">
                  X-Frame-Options: SAMEORIGIN
                </code>{' '}
                que pueden restringir la carga embebida dentro de navegadores modernos. Si el recuadro inferior
                permanece en blanco, use el botón verde superior{' '}
                <strong className="text-emerald-300">"Pestaña Nueva"</strong> para ingresar directamente con sus datos copiados.
              </div>
            </div>

            {/* Embedded Iframe Container */}
            <div className="flex-1 w-full bg-[#0a0a0f] rounded-xl overflow-hidden border border-[#2b2b3e] relative">
              <iframe
                src={activePortalViewer.url}
                title={`Visor Interno - ${activePortalViewer.name}`}
                className="w-full h-full border-0 bg-white"
                sandbox="allow-same-origin allow-scripts allow-forms allow-popups"
                referrerPolicy="no-referrer"
              />
            </div>

            {/* Footer with CPA Reference Warning */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#222233] text-[11px] text-gray-400">
              <span className="flex items-center gap-1.5 text-amber-400/90 italic">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Valor de referencia: confirmar con el organismo o con su contador</span>
              </span>
              <button
                type="button"
                onClick={() => setActivePortalViewer(null)}
                className="px-4 py-1.5 rounded-lg bg-[#20202e] hover:bg-[#2d2d3e] text-gray-300 hover:text-white text-xs font-medium ml-auto"
              >
                Cerrar Visor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CONFIRM: Eliminar Obligación */}
      {obligationToDeleteConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setObligationToDeleteConfirm(null);
          }}
        >
          <div className="bg-[#13131c] border border-rose-500/50 rounded-2xl w-full max-w-md p-5 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Eliminar Obligación</h3>
                <p className="text-xs text-gray-400">Esta acción removerá la obligación del calendario.</p>
              </div>
            </div>
            <p className="text-xs text-gray-200 bg-[#1a1927] p-3 rounded-xl border border-[#2c2a3e]">
              ¿Está seguro de eliminar <strong className="text-white">"{obligationToDeleteConfirm.name}"</strong>?
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setObligationToDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl bg-[#20202e] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteObligation(obligationToDeleteConfirm.id);
                  setObligationToDeleteConfirm(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold"
              >
                Sí, Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
