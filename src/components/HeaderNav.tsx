/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Building2,
  ChevronDown,
  Plus,
  Trash2,
  Settings,
  Calculator,
  UserCheck,
  RefreshCw,
  AlertTriangle,
  Calendar,
  DollarSign,
  Download,
  Upload,
  CheckCircle2,
  FileSpreadsheet,
  Camera,
  Mic,
  Bell,
  HelpCircle,
  Wifi,
  WifiOff,
  Cloud,
  X,
  FolderTree,
  LogOut,
  RotateCcw,
  Pencil,
  Lock,
  Sparkles,
  FileJson,
} from 'lucide-react';
import { Company, SubscriptionPlanId, UserAccount } from '../types/accounting';
import { checkInvoicingRegimeStatus } from '../utils/seniatNorms';
import {
  FeatureKey,
  PLANS_CATALOG,
  canCreateMoreCompanies,
  hasPlanFeature,
} from '../config/plansConfig';
import { BrandLogo } from './BrandLogo';

interface Props {
  activeCompany: Company;
  companies: Company[];
  user: UserAccount;
  bcvRate: number;
  activePlanId?: SubscriptionPlanId;
  onSelectCompany: (id: string) => void;
  onOpenNewCompanyModal: () => void;
  onOpenEditCompanyModal: (company?: Company) => void;
  onDeleteCompany: (companyId: string) => void;
  onToggleUserRole: () => void;
  onUpdateBcvRate: (newRate: number) => void;
  onOpenCalculator: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => void;
  onOpenBackupModal?: (tab: 'export' | 'restore', initialFileContent?: string | null) => void;
  onOpenPlanModal?: () => void;
  onRequirePlanFeature?: (feature: FeatureKey, onAllowed?: () => void) => boolean;
  onExportDossier?: () => void;
  onOpenImportModal?: () => void;
  onOpenPhotoCapture?: () => void;
  onOpenVoiceRecord?: () => void;
  onOpenReminders?: () => void;
  onOpenExplainer?: () => void;
  pendingAlertsCount?: number;
  isOnline?: boolean;
  onToggleSimulatedOffline?: () => void;
  isGoogleConnected?: boolean;
  googleUserEmail?: string | null;
  onOpenGoogleWorkspaceModal?: () => void;
  rateSource?: 'AUTO' | 'MANUAL';
  onOpenBcvHistory?: () => void;
  onSyncBcv?: () => void;
  isSyncingBcv?: boolean;
  onOpenNotificationSettings?: () => void;
  onOpenPlanCuentas?: () => void;
  syncStatus?: 'idle' | 'saving' | 'saved' | 'error';
  firebaseUserEmail?: string | null;
  onSignOut?: () => void;
  isDemoMode?: boolean;
  onExitDemoMode?: () => void;
  onOpenUserProfile?: () => void;
  onOpenDeleteSampleData?: () => void;
  onOpenRestoreSampleData?: () => void;
}

export const HeaderNav: React.FC<Props> = ({
  activeCompany,
  companies,
  user,
  bcvRate,
  activePlanId = 'firma_contable',
  onSelectCompany,
  onOpenNewCompanyModal,
  onOpenEditCompanyModal,
  onDeleteCompany,
  onToggleUserRole,
  onUpdateBcvRate,
  onOpenCalculator,
  onExportBackup,
  onImportBackup,
  onOpenBackupModal,
  onOpenPlanModal,
  onRequirePlanFeature,
  onExportDossier,
  onOpenImportModal,
  onOpenPhotoCapture,
  onOpenVoiceRecord,
  onOpenReminders,
  onOpenExplainer,
  pendingAlertsCount = 0,
  isOnline = true,
  onToggleSimulatedOffline,
  isGoogleConnected = false,
  googleUserEmail = null,
  onOpenGoogleWorkspaceModal,
  rateSource = 'AUTO',
  onOpenBcvHistory,
  onSyncBcv,
  isSyncingBcv = false,
  onOpenNotificationSettings,
  onOpenPlanCuentas,
  syncStatus = 'idle',
  firebaseUserEmail = null,
  onSignOut,
  isDemoMode = false,
  onExitDemoMode,
  onOpenUserProfile,
  onOpenDeleteSampleData,
  onOpenRestoreSampleData,
}) => {
  const activePlan = PLANS_CATALOG[activePlanId] || PLANS_CATALOG.firma_contable;
  const isMultiCompanyAllowed = isDemoMode || hasPlanFeature(activePlanId, 'multi_company');
  const canCreateNewCompany = isDemoMode || canCreateMoreCompanies(activePlanId, companies.length);
  const canExportOffice = isDemoMode || hasPlanFeature(activePlanId, 'office_and_print');
  const canUseChartAccounts = isDemoMode || hasPlanFeature(activePlanId, 'general_ledger');

  const gateAction = (feature: FeatureKey, fn?: () => void) => {
    if (onRequirePlanFeature) {
      onRequirePlanFeature(feature, fn);
      return;
    }
    fn?.();
  };
  const [showCompanyMenu, setShowCompanyMenu] = useState(false);
  const [isEditingBcv, setIsEditingBcv] = useState(false);
  const [tempBcv, setTempBcv] = useState(bcvRate.toString());
  const [companyToDelete, setCompanyToDelete] = useState<Company | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowCompanyMenu(false);
        setIsEditingBcv(false);
        setCompanyToDelete(null);
      }
    };
    if (showCompanyMenu || isEditingBcv || companyToDelete) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [showCompanyMenu, isEditingBcv, companyToDelete]);

  const regimeStatus = checkInvoicingRegimeStatus();
  const nowDate = new Date();
  const currentMonthRaw = nowDate.toLocaleDateString('es-VE', { month: 'long' });
  const currentMonthCap = currentMonthRaw.charAt(0).toUpperCase() + currentMonthRaw.slice(1);
  const currentPeriodBadgeLabel = `SENIAT ${currentMonthCap} ${nowDate.getFullYear()}`;
  const currentVersionTag = `v${nowDate.getFullYear()}.${String(nowDate.getMonth() + 1).padStart(2, '0')}`;

  const handleSaveBcv = () => {
    const val = parseFloat(tempBcv);
    if (!isNaN(val) && val > 0) {
      onUpdateBcvRate(val);
    }
    setIsEditingBcv(false);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        onImportBackup(content);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <>
      <header className="bg-[#0e0e13] border-b border-[#252533] sticky top-0 z-40 shadow-xl">
        {/* Top Legal & Normative Banner */}
        <div className="bg-[#141208] border-b border-[#3b3211] px-4 py-1.5 text-[11px] flex flex-wrap items-center justify-between gap-2 text-amber-200/90">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#f6de8e] px-2 py-0.5 rounded font-medium">
              <Calendar className="w-3 h-3 text-[#d4af37]" />
              {currentPeriodBadgeLabel}
            </span>
            <span className="hidden sm:inline text-gray-300">
              Providencia SNAT/2026/00093 (Gaceta 43.484):
            </span>
            <span className="font-semibold text-amber-300">
              {regimeStatus.isEffective
                ? 'Nuevo régimen vigente (Máquinas fiscales opcionales)'
                : `Transición de 180 días (${regimeStatus.diffDays} días restantes para abril 2027)`}
            </span>

            {/* Offline / Online connection status badge */}
            <button
              onClick={onToggleSimulatedOffline}
              title={
                isOnline
                  ? 'Sistema en línea activo. Clic para simular modo sin conexión/contingencia.'
                  : 'Modo sin conexión o señal intermitente: guardado local en cola. Clic para reactivar conexión.'
              }
              className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-all ${
                isOnline
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300 hover:bg-emerald-900/60'
                  : 'bg-amber-950/80 border-amber-500/70 text-amber-300 hover:bg-amber-900/70 animate-pulse'
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="w-3 h-3 text-emerald-400" />
                  <span>Sistema en Línea</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-amber-400" />
                  <span>Modo Sin Conexión (Local)</span>
                </>
              )}
            </button>

            {/* Firestore Cloud Sync Status Badge */}
            {syncStatus === 'saving' && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-950/80 border border-amber-500/70 text-amber-300 animate-pulse">
                <RefreshCw className="w-3 h-3 text-amber-400 animate-spin" />
                <span>Guardando en la nube...</span>
              </span>
            )}
            {syncStatus === 'saved' && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-950/70 border border-emerald-500/50 text-emerald-300">
                <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                <span>Guardado</span>
              </span>
            )}
            {syncStatus === 'error' && (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-950/80 border border-red-500/70 text-red-300">
                <AlertTriangle className="w-3 h-3 text-red-400" />
                <span>Error de guardado</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* User Profile trigger - Never show fake or mock accountant names */}
            <button
              onClick={onOpenUserProfile || onToggleUserRole}
              className="flex items-center gap-1.5 hover:text-white transition-colors bg-[#1d1b24] hover:bg-[#282633] px-2.5 py-0.5 rounded-lg border border-[#333044] text-[11px]"
              title={
                user?.name
                  ? `Perfil: ${user.name}${user.cpcNumber ? ` (${user.cpcNumber})` : ''}. Clic para editar perfil profesional.`
                  : 'Clic para ingresar sus datos reales de Contador Público Colegiado o Representante'
              }
            >
              <UserCheck className="w-3.5 h-3.5 text-[#d4af37]" />
              {user?.name ? (
                <span className="font-medium text-slate-200">
                  {user.name} {user.cpcNumber && <span className="text-[#f5d77f] font-mono text-[10px]">({user.cpcNumber})</span>}
                </span>
              ) : (
                <span className="text-amber-400 font-semibold flex items-center gap-1">
                  <span>Configurar Perfil Profesional</span>
                </span>
              )}
              {user?.role && (
                <span className="text-[9px] bg-[#d4af37]/20 text-[#d4af37] px-1 py-0.2 rounded font-bold uppercase ml-0.5">
                  {user.role}
                </span>
              )}
            </button>

            {/* Active SaaS Plan Trigger */}
            {onOpenPlanModal && (
              <button
                type="button"
                onClick={onOpenPlanModal}
                className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${activePlan.badgeClass}`}
                title={
                  isDemoMode
                    ? `Modo Demo con todos los módulos desbloqueados (vista previa del plan: ${activePlan.name}). Clic para ver planes o contactar por Telegram.`
                    : `Plan activo: ${activePlan.name}. Clic para suscribirse, ver datos de pago o activar licencia.`
                }
              >
                <Sparkles className="w-3 h-3 shrink-0" />
                <span>
                  {isDemoMode
                    ? `Demo Abierto · Plan ${activePlan.name}`
                    : `Plan: ${activePlan.name} · Licencia`}
                </span>
              </button>
            )}

            {/* Backup export/import */}
            <div className="flex items-center gap-1.5 border-l border-[#333044] pl-2">
              <button
                type="button"
                onClick={() => (onOpenBackupModal ? onOpenBackupModal('export') : onExportBackup())}
                title="Respaldar Datos (Exportar JSON)"
                className="hover:text-amber-300 flex items-center gap-1 text-[11px] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3 h-3" />
                <span className="hidden md:inline">Respaldar</span>
              </button>
              {onOpenBackupModal ? (
                <button
                  type="button"
                  onClick={() => onOpenBackupModal('restore')}
                  title="Restaurar Respaldo (Importar JSON)"
                  className="hover:text-emerald-300 flex items-center gap-1 text-[11px] cursor-pointer ml-1 whitespace-nowrap"
                >
                  <Upload className="w-3 h-3" />
                  <span className="hidden md:inline">Restaurar</span>
                </button>
              ) : (
                <label
                  title="Cargar copia de seguridad JSON"
                  className="hover:text-amber-300 flex items-center gap-1 text-[11px] cursor-pointer ml-1"
                >
                  <Upload className="w-3 h-3" />
                  <span className="hidden md:inline">Restaurar</span>
                  <input type="file" accept=".json" onChange={handleFileImport} className="hidden" />
                </label>
              )}
            </div>

            {/* Firebase Auth Account & Logout OR Demo Mode Exit */}
            {firebaseUserEmail ? (
              <div className="flex items-center gap-2 border-l border-[#333044] pl-2">
                <span
                  className="text-[11px] text-gray-400 font-mono hidden md:inline truncate max-w-[140px]"
                  title={`Sesión iniciada como ${firebaseUserEmail}`}
                >
                  {firebaseUserEmail}
                </span>
                {onSignOut && (
                  <button
                    onClick={onSignOut}
                    title={`Cerrar sesión (${firebaseUserEmail})`}
                    className="hover:text-red-400 text-gray-400 flex items-center gap-1 text-[11px] transition-colors bg-[#18161f] hover:bg-red-950/40 px-2 py-0.5 rounded border border-[#333044] hover:border-red-700/50"
                  >
                    <LogOut className="w-3 h-3 text-red-400" />
                    <span className="hidden sm:inline">Cerrar Sesión</span>
                  </button>
                )}
              </div>
            ) : isDemoMode && onExitDemoMode ? (
              <div className="flex items-center gap-2 border-l border-[#333044] pl-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 bg-amber-950/50 border border-[#d4af37]/40 px-2 py-0.5 rounded whitespace-nowrap">
                  Modo Demo
                </span>
                <button
                  type="button"
                  onClick={onExitDemoMode}
                  title="Salir del Modo Demo para iniciar sesión o registrarse"
                  className="hover:text-[#f5de8f] text-gray-200 flex items-center gap-1 text-[11px] transition-colors bg-[#18161f] hover:bg-[#252230] px-2 py-0.5 rounded border border-[#333044] hover:border-[#d4af37]/50 cursor-pointer whitespace-nowrap"
                >
                  <LogOut className="w-3 h-3 text-amber-400" />
                  <span className="hidden sm:inline">Iniciar Sesión</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Main Bar */}
        <div className="max-w-7xl mx-auto px-3 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          {/* Logo & Brand */}
          <div className="flex items-center gap-3">
            <BrandLogo size="md" alt="Logotipo oficial de Contabilidad Fácil" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-wide font-serif-cpa">
                  Contabilidad Fácil
                </h1>
                <span className="text-[10px] bg-[#221f14] text-[#e7c76b] border border-[#d4af37]/30 px-1.5 py-0.5 rounded font-mono-numbers">
                  {currentVersionTag}
                </span>
              </div>
              <p className="text-xs text-gray-400 hidden sm:block">
                Motor Contable & Fiscal SENIAT Venezuela
              </p>
            </div>
          </div>

          {/* Center: Company Switcher Dropdown (desktop/tablet >= 640px) */}
          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setShowCompanyMenu(!showCompanyMenu)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#171720] border border-[#d4af37]/40 hover:border-[#d4af37] text-left transition-all shadow-md group min-w-[230px] max-w-[380px] cursor-pointer min-h-[44px]"
              aria-label="Cambiar empresa o ver opciones"
            >
              <BrandLogo
                logoUrl={activeCompany.logoUrl}
                size="sm"
                alt={`Logotipo de ${activeCompany.name}`}
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white group-hover:text-[#f3d98b] truncate">
                  {activeCompany.name}
                </div>
                <div className="text-[11px] text-gray-400 font-mono-numbers flex items-center gap-1.5 flex-wrap">
                  <span>RIF: {activeCompany.rif}</span>
                  {activeCompany.isSpecialTaxpayer ? (
                    <span className="bg-amber-950/70 text-amber-300 border border-amber-600/40 text-[9px] px-1 rounded font-sans font-bold">
                      ESPECIAL
                    </span>
                  ) : (
                    <span className="bg-slate-800/80 text-slate-300 border border-slate-600/40 text-[9px] px-1 rounded font-sans font-bold">
                      ORDINARIO
                    </span>
                  )}
                  {activeCompany.isSampleData && (
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/50 text-[9px] px-1.5 py-0.2 rounded font-sans font-bold tracking-wider">
                      DATOS DE EJEMPLO
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1 text-amber-400/90 group-hover:text-amber-300 shrink-0 pl-1">
                <span className="text-[10px] font-semibold">Cambiar</span>
                <ChevronDown className="w-4 h-4 transition-transform" />
              </div>
            </button>

            {/* Desktop Anchored Dropdown (>= 640px) */}
            {showCompanyMenu && (
              <>
                <div
                  className="hidden sm:block fixed inset-0 z-40"
                  onClick={() => setShowCompanyMenu(false)}
                />
                <div className="hidden sm:block absolute right-0 mt-2 w-96 bg-[#14141c] border border-[#d4af37]/50 rounded-xl shadow-2xl p-2.5 z-50 animate-fade-in">
                  <div className="px-2.5 py-2 text-xs font-semibold text-gray-300 border-b border-[#252533] flex justify-between items-center">
                    <span>Mis Empresas / Clientes</span>
                    <span className="text-[10px] text-amber-400 font-mono-numbers">
                      {companies.length} registrada(s)
                    </span>
                  </div>

                  <div className="max-h-72 overflow-y-auto py-1.5 space-y-1.5 pr-0.5">
                    {companies.map((c) => {
                      const isActive = c.id === activeCompany.id;
                      const canDelete = companies.length > 1;
                      return (
                        <div
                          key={c.id}
                          className={`rounded-xl flex items-center gap-1.5 p-1.5 transition-colors border ${
                            isActive
                              ? 'bg-[#2a2414] border-[#d4af37]/60 text-[#f5df9a]'
                              : 'bg-[#171722] hover:bg-[#1f1f2d] border-[#252535] text-gray-300'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setShowCompanyMenu(false);
                              if (!isActive && !isMultiCompanyAllowed) {
                                gateAction('multi_company');
                                return;
                              }
                              onSelectCompany(c.id);
                            }}
                            className="flex-1 min-w-0 text-left px-1.5 py-1 rounded-lg cursor-pointer"
                          >
                            <div className="font-semibold text-white text-xs flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{c.name}</span>
                              {isActive && (
                                <span className="text-[9px] bg-emerald-950/90 text-emerald-300 border border-emerald-500/50 px-1.5 py-0.2 rounded-full font-sans font-bold shrink-0">
                                  Activa
                                </span>
                              )}
                              {!isActive && !isMultiCompanyAllowed && (
                                <span className="text-[9px] text-amber-300 inline-flex items-center gap-0.5 font-sans font-semibold shrink-0">
                                  <Lock className="w-2.5 h-2.5" />
                                  Firma Contable
                                </span>
                              )}
                              {c.isSampleData && (
                                <span className="text-[8px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1 py-0.2 rounded font-sans font-bold shrink-0">
                                  EJEMPLO
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-gray-400 font-mono-numbers mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span className="text-amber-300/90 font-semibold">RIF: {c.rif}</span>
                              <span>•</span>
                              <span>{c.isSpecialTaxpayer ? 'Especial' : 'Ordinario'}</span>
                              <span>•</span>
                              <span>{c.businessType}</span>
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setShowCompanyMenu(false);
                                onOpenEditCompanyModal(c);
                              }}
                              className="p-1.5 rounded-lg bg-[#222232] hover:bg-[#313148] text-amber-300 hover:text-amber-200 border border-[#34344c] transition-colors cursor-pointer"
                              title={`Editar datos de ${c.name}`}
                              aria-label={`Editar ${c.name}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={!canDelete}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!canDelete) return;
                                setShowCompanyMenu(false);
                                setCompanyToDelete(c);
                              }}
                              className={`p-1.5 rounded-lg border transition-colors ${
                                canDelete
                                  ? 'bg-red-950/40 hover:bg-red-900/60 text-red-300 hover:text-white border-red-800/40 cursor-pointer'
                                  : 'bg-[#1a1a24] text-gray-600 border-[#282838] cursor-not-allowed opacity-50'
                              }`}
                              title={
                                canDelete
                                  ? `Eliminar ${c.name}`
                                  : 'Debe mantener al menos una empresa activa'
                              }
                              aria-label={`Eliminar ${c.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-[#252533] space-y-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowCompanyMenu(false);
                        if (!canCreateNewCompany) {
                          gateAction('multi_company');
                          return;
                        }
                        onOpenNewCompanyModal();
                      }}
                      className={`w-full py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow transition-all cursor-pointer ${
                        canCreateNewCompany
                          ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black'
                          : 'bg-[#221f16] border border-[#d4af37]/40 text-amber-200 hover:bg-[#2d271a]'
                      }`}
                    >
                      {canCreateNewCompany ? (
                        <Plus className="w-3.5 h-3.5" />
                      ) : (
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>
                        {canCreateNewCompany
                          ? 'Registrar Nueva Empresa'
                          : 'Registrar Nueva Empresa (Firma Contable)'}
                      </span>
                    </button>

                    <div className="grid grid-cols-2 gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          onOpenEditCompanyModal(activeCompany);
                        }}
                        className="py-1.5 px-2 rounded-lg bg-[#1a1a24] hover:bg-[#252533] text-gray-300 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors border border-[#2b2b3a] cursor-pointer"
                      >
                        <Settings className="w-3 h-3 text-amber-400" />
                        Empresa & Series
                      </button>

                      {onOpenNotificationSettings && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCompanyMenu(false);
                            onOpenNotificationSettings();
                          }}
                          className="py-1.5 px-2 rounded-lg bg-[#1e1c28] hover:bg-[#2a2638] text-[#f5de8f] hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors border border-[#d4af37]/40 cursor-pointer"
                          title="Definir umbrales de saldo mínimo, días de vencimiento IVA y canales de recepción"
                        >
                          <Bell className="w-3 h-3 text-[#d4af37]" />
                          Umbrales Alertas
                        </button>
                      )}
                    </div>

                    {onOpenPlanCuentas && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          gateAction('general_ledger', onOpenPlanCuentas);
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-[#1e1c28] hover:bg-[#2a2638] text-purple-200 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1 transition-colors border border-purple-500/40 cursor-pointer"
                        title="Ver y personalizar el Plan de Cuentas de esta empresa"
                      >
                        {!canUseChartAccounts ? (
                          <Lock className="w-3.5 h-3.5 text-amber-400" />
                        ) : (
                          <FolderTree className="w-3.5 h-3.5 text-purple-400" />
                        )}
                        <span>Plan de Cuentas de la Empresa</span>
                      </button>
                    )}

                    {onOpenBackupModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          onOpenBackupModal('export');
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-[#18222c] hover:bg-[#22303e] text-sky-200 hover:text-white text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors border border-sky-500/40 cursor-pointer"
                        title="Exportar o restaurar copia de seguridad completa en formato JSON"
                      >
                        <FileJson className="w-3.5 h-3.5 text-sky-400" />
                        <span>Respaldar / Restaurar (JSON)</span>
                      </button>
                    )}

                    {onOpenRestoreSampleData && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          onOpenRestoreSampleData();
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 hover:text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors border border-emerald-500/40 cursor-pointer"
                        title="Restaurar las 3 empresas de demostración, trabajadores de nómina y datos de ejemplo"
                      >
                        <RotateCcw className="w-3 h-3 text-emerald-400" />
                        Restaurar datos de ejemplo
                      </button>
                    )}

                    {onOpenDeleteSampleData && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          onOpenDeleteSampleData();
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 hover:text-emerald-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors border border-amber-500/40 cursor-pointer"
                        title="Eliminar empresas, facturas y asientos de ejemplo generados por la app"
                      >
                        <Trash2 className="w-3 h-3 text-amber-400" />
                        Eliminar datos de ejemplo
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={companies.length <= 1}
                      onClick={() => {
                        if (companies.length <= 1) return;
                        setShowCompanyMenu(false);
                        setCompanyToDelete(activeCompany);
                      }}
                      className={`w-full mt-1 py-1.5 px-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1 transition-colors border ${
                        companies.length > 1
                          ? 'bg-red-950/40 hover:bg-red-900/60 text-red-300 hover:text-red-100 border-red-800/40 cursor-pointer'
                          : 'bg-[#1a1a24] text-gray-500 border-[#282838] cursor-not-allowed opacity-60'
                      }`}
                      title={
                        companies.length > 1
                          ? 'Eliminar esta empresa y todos sus registros contables'
                          : 'Debe quedar al menos una empresa activa registrada'
                      }
                    >
                      <Trash2 className="w-3 h-3" />
                      Eliminar Empresa Activa
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Manual BCV Rate & Quick Tools */}
          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 w-full sm:w-auto">
            {/* BCV Rate Widget with Automatic / Manual Indicator & History Trigger */}
            <div className="bg-[#15151e] border border-[#302e3d] hover:border-[#d4af37]/40 rounded-xl px-2.5 py-1.5 flex items-center gap-2 transition-all shadow-md">
              <div className="flex items-center gap-1.5">
                <DollarSign className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <div className="flex flex-col">
                  <div className="flex items-center gap-1">
                    <span className="text-[9px] text-gray-400 font-bold uppercase tracking-wider hidden sm:inline">
                      BCV:
                    </span>
                    {/* Status Badge: Auto vs Manual */}
                    {rateSource === 'AUTO' ? (
                      <span
                        className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-500/40 px-1.5 py-0.2 rounded-full cursor-pointer hover:bg-emerald-900/60"
                        onClick={onOpenBcvHistory}
                        title="Tasa obtenida automáticamente de la API oficial del Banco Central de Venezuela. Clic para ver historial y detalles."
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                        <span className="hidden md:inline">Oficial</span>
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-300 bg-amber-950/80 border border-amber-500/50 px-1.5 py-0.2 rounded-full cursor-pointer hover:bg-amber-900/60"
                        onClick={onOpenBcvHistory}
                        title="Tasa fijada manualmente por el usuario. Clic para consultar API oficial o ver historial."
                      >
                        <AlertTriangle className="w-2.5 h-2.5 text-amber-400" />
                        <span className="hidden md:inline">Manual</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {isEditingBcv ? (
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    step="0.01"
                    value={tempBcv}
                    onChange={(e) => setTempBcv(e.target.value)}
                    className="w-20 bg-black text-[#f5d77f] font-mono-numbers text-xs px-1.5 py-0.5 rounded border border-[#d4af37] focus:outline-none"
                    autoFocus
                  />
                  <button
                    onClick={handleSaveBcv}
                    className="text-xs bg-[#d4af37] text-black px-1.5 py-0.5 rounded font-bold"
                  >
                    OK
                  </button>
                  <button
                    onClick={() => setIsEditingBcv(false)}
                    className="text-xs text-gray-400 hover:text-white px-1"
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => {
                      setTempBcv(bcvRate.toString());
                      setIsEditingBcv(true);
                    }}
                    className="text-xs font-mono-numbers font-bold text-[#f5d77f] hover:underline cursor-pointer flex items-center gap-1"
                    title={`Tasa: Bs. ${bcvRate.toFixed(4)} por USD (${rateSource === 'AUTO' ? 'Automática' : 'Manual'}). Clic para modificar a mano.`}
                  >
                    <span>Bs. {bcvRate.toFixed(2)}</span>
                  </button>

                  {/* Force Re-Sync Button */}
                  {onSyncBcv && (
                    <button
                      onClick={onSyncBcv}
                      disabled={isSyncingBcv}
                      className="p-1 rounded hover:bg-[#252538] text-gray-400 hover:text-emerald-300 transition-colors"
                      title="Sincronizar en tiempo real con datos de bcv.org.ve"
                    >
                      <RefreshCw className={`w-3 h-3 ${isSyncingBcv ? 'animate-spin text-emerald-400' : ''}`} />
                    </button>
                  )}

                  {/* History & Date Simulator Trigger */}
                  {onOpenBcvHistory && (
                    <button
                      onClick={onOpenBcvHistory}
                      className="p-1 rounded hover:bg-[#252538] text-gray-400 hover:text-[#f5d77f] transition-colors"
                      title="Ver histórico de tasas BCV por fecha y simular conversiones"
                    >
                      <Calendar className="w-3 h-3 text-[#d4af37]" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Complete Dossier Excel Export Button */}
            {onExportDossier && (
              <button
                onClick={() => gateAction('office_and_print', onExportDossier)}
                className={`p-2 rounded-xl border transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                  canExportOffice
                    ? 'bg-[#17251c] hover:bg-[#203627] border-emerald-600/50 text-emerald-300 hover:text-white'
                    : 'bg-[#1a1a22] hover:bg-[#232230] border-[#343248] text-gray-400'
                }`}
                title={
                  canExportOffice
                    ? 'Descargar Dossier Completo en un solo Excel con hojas de Ventas, Compras, Diario e Inventarios'
                    : 'Exportación Office (.xlsx) disponible desde el Plan Empresa Pro'
                }
              >
                {canExportOffice ? (
                  <Download className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                )}
                <span className="hidden lg:inline">Dossier (.xlsx)</span>
              </button>
            )}

            {/* Import Excel Modal Button */}
            {onOpenImportModal && (
              <button
                onClick={onOpenImportModal}
                className="p-2 rounded-xl bg-[#201d14] hover:bg-[#312b18] border border-[#d4af37]/50 text-[#f5de8f] hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold"
                title="Subir archivo Excel para interpretar e importar registros automáticamente"
              >
                <FileSpreadsheet className="w-4 h-4 text-[#d4af37]" />
                <span className="hidden lg:inline">Subir Excel</span>
              </button>
            )}

            {/* Photo / PDF Invoice Capture button */}
            {onOpenPhotoCapture && (
              <button
                onClick={onOpenPhotoCapture}
                className="p-2 rounded-xl bg-[#1c1c28] hover:bg-[#28283a] border border-[#3e3c54] text-amber-300 hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold"
                title="Escanear factura física o PDF con lectura óptica para extraer RIF, fecha, montos e IVA"
              >
                <Camera className="w-4 h-4 text-amber-400" />
                <span className="hidden xl:inline">Foto/PDF</span>
              </button>
            )}

            {/* Voice Dictation button */}
            {onOpenVoiceRecord && (
              <button
                onClick={onOpenVoiceRecord}
                className="p-2 rounded-xl bg-[#211729] hover:bg-[#322340] border border-purple-500/40 text-purple-200 hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold"
                title="Grabar nota de voz describiendo una operación contable para convertirla en asiento"
              >
                <Mic className="w-4 h-4 text-purple-400" />
                <span className="hidden xl:inline">Voz</span>
              </button>
            )}

            {/* Smart Reminders button */}
            {onOpenReminders && (
              <button
                onClick={onOpenReminders}
                className="relative p-2 rounded-xl bg-[#181a24] hover:bg-[#252838] border border-blue-500/40 text-blue-200 hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold"
                title="Ver calendario fiscal SENIAT, vencimientos según RIF y alertas de retenciones/conciliación"
              >
                <Bell className="w-4 h-4 text-blue-400" />
                <span className="hidden xl:inline">Alertas</span>
                {pendingAlertsCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white font-bold text-[9px] px-1.5 py-0.2 rounded-full border border-black shadow">
                    {pendingAlertsCount}
                  </span>
                )}
              </button>
            )}

            {/* Plain Language Explainer button */}
            {onOpenExplainer && (
              <button
                onClick={onOpenExplainer}
                className="p-2 rounded-xl bg-[#1a2327] hover:bg-[#233238] border border-cyan-500/40 text-cyan-200 hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-semibold"
                title="Pregúntale a la Contadora: explicaciones tributarias y contables en lenguaje sencillo sin tecnicismos"
              >
                <HelpCircle className="w-4 h-4 text-cyan-400" />
                <span className="hidden xl:inline">Preguntar CPA</span>
              </button>
            )}

            {/* Google Drive, Sheets & Docs Button */}
            {onOpenGoogleWorkspaceModal && (
              <button
                onClick={onOpenGoogleWorkspaceModal}
                className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md ${
                  isGoogleConnected
                    ? 'bg-[#15242b] hover:bg-[#1f3742] border-blue-500/50 text-blue-200 hover:text-white'
                    : 'bg-[#191924] hover:bg-[#252538] border-[#36354d] text-gray-300 hover:text-white'
                }`}
                title={
                  isGoogleConnected
                    ? `Google Drive conectado (${googleUserEmail || 'Activo'}). Clic para ver carpetas, respaldos, Sheets y Docs.`
                    : 'Conectar Google Drive para respaldos en la nube, exportar a Google Sheets y actas en Google Docs.'
                }
              >
                <div className="relative flex items-center justify-center">
                  <Cloud className={`w-4 h-4 ${isGoogleConnected ? 'text-blue-400' : 'text-gray-400'}`} />
                  {isGoogleConnected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 absolute -top-0.5 -right-0.5" />
                  )}
                </div>
                <span className="hidden xl:inline">
                  {isGoogleConnected ? 'Drive Conectado' : 'Google Drive'}
                </span>
              </button>
            )}

            {/* Calculator button */}
            <button
              onClick={onOpenCalculator}
              className="p-2.5 rounded-xl bg-[#221f14] hover:bg-[#332b17] border border-[#d4af37]/40 text-[#f3d98b] hover:text-white transition-all shadow-md flex items-center gap-1.5 text-xs font-medium"
              title="Abrir Calculadora Contable SENIAT (IVA, IGTF, Retenciones)"
            >
              <Calculator className="w-4 h-4 text-[#d4af37]" />
              <span className="hidden md:inline">Calculadora</span>
            </button>
          </div>
        </div>

        {/* Mobile Dedicated Company Selector Row (< 640px) */}
        <div className="sm:hidden px-3.5 pb-2.5 pt-1 bg-[#101018] border-t border-[#20202e]">
          <button
            type="button"
            onClick={() => setShowCompanyMenu(true)}
            className="w-full p-2.5 rounded-xl bg-[#161622] hover:bg-[#1d1d2b] border border-[#d4af37]/50 text-left transition-all shadow-md flex items-center justify-between gap-2.5 group active:scale-[0.99] cursor-pointer min-h-[48px] pointer-events-auto"
            aria-label="Cambiar empresa o ver opciones"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <BrandLogo
                logoUrl={activeCompany.logoUrl}
                size="sm"
                alt={`Logotipo de ${activeCompany.name}`}
                className="mt-0.5"
              />
              <div className="min-w-0 flex-1">
                {/* Full company name - wraps cleanly to second line, never truncated */}
                <div className="text-xs font-bold text-white group-hover:text-[#f3d98b] leading-snug break-words">
                  {activeCompany.name}
                </div>
                {/* Full RIF and Badges without truncation */}
                <div className="text-[11px] text-gray-300 font-mono-numbers mt-1 flex items-center gap-1.5 flex-wrap">
                  <span className="font-semibold text-amber-200/90">RIF: {activeCompany.rif}</span>
                  {activeCompany.isSpecialTaxpayer ? (
                    <span className="bg-amber-950/90 text-amber-300 border border-amber-500/60 text-[9px] px-1.5 py-0.2 rounded font-sans font-bold">
                      ESPECIAL
                    </span>
                  ) : (
                    <span className="bg-slate-800/90 text-slate-300 border border-slate-600/60 text-[9px] px-1.5 py-0.2 rounded font-sans font-bold">
                      ORDINARIO
                    </span>
                  )}
                  {activeCompany.isSampleData && (
                    <span className="bg-amber-500/20 text-amber-300 border border-amber-500/60 text-[9px] px-1.5 py-0.2 rounded font-sans font-bold tracking-wider">
                      DATOS DE EJEMPLO
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 text-amber-400 group-hover:text-amber-300 shrink-0 self-center pl-1.5 pr-0.5 py-1.5 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/30">
              <span className="text-[11px] font-bold">Cambiar</span>
              <ChevronDown className="w-4 h-4 transition-transform" />
            </div>
          </button>
        </div>
      </header>

      {/* Mobile Company Selector Bottom Sheet (< 640px) — rendered outside hidden desktop container */}
      {showCompanyMenu && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm sm:hidden flex items-end justify-center p-3 animate-fade-in pointer-events-auto"
          onClick={() => setShowCompanyMenu(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Mis Empresas / Clientes"
        >
          <div
            className="w-[calc(100vw-24px)] max-w-md bg-[#14141c] border border-[#d4af37]/60 rounded-2xl shadow-2xl p-4 max-h-[88vh] flex flex-col overflow-hidden text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Sheet Header with Close Button */}
            <div className="flex items-center justify-between pb-3 border-b border-[#252533]">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white font-serif-cpa">Mis Empresas / Clientes</h3>
                  <p className="text-[11px] text-amber-300 font-mono-numbers">
                    {companies.length} empresa(s) registrada(s)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompanyMenu(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl bg-[#20202e] hover:bg-[#2c2c3e] text-gray-300 hover:text-white transition-colors border border-[#333348]"
                aria-label="Cerrar panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Company List - Full width and readable on any narrow phone */}
            <div className="overflow-y-auto max-h-[44vh] py-2.5 space-y-2 flex-1 pr-1">
              {companies.map((c) => {
                const isActive = c.id === activeCompany.id;
                const canDelete = companies.length > 1;
                return (
                  <div
                    key={c.id}
                    className={`rounded-xl flex items-center gap-2 p-2.5 transition-all border ${
                      isActive
                        ? 'bg-[#2a2414] border-[#d4af37]/70 text-[#f5df9a] shadow-md'
                        : 'bg-[#181824] hover:bg-[#20202e] border-[#28283a] text-gray-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setShowCompanyMenu(false);
                        if (!isActive && !isMultiCompanyAllowed) {
                          gateAction('multi_company');
                          return;
                        }
                        onSelectCompany(c.id);
                      }}
                      className="min-w-0 flex-1 text-left min-h-[44px] flex flex-col justify-center"
                    >
                      <div className="font-semibold text-white break-words text-xs flex items-center gap-1.5 flex-wrap">
                        <span>{c.name}</span>
                        {isActive && (
                          <span className="text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 px-1.5 py-0.2 rounded-full font-sans font-medium">
                            Activa
                          </span>
                        )}
                        {!isActive && !isMultiCompanyAllowed && (
                          <span className="text-[10px] text-amber-300 inline-flex items-center gap-1 font-sans font-semibold">
                            <Lock className="w-3 h-3" />
                            Firma Contable
                          </span>
                        )}
                        {c.isSampleData && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.2 rounded font-sans font-bold">
                            EJEMPLO
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-gray-400 font-mono-numbers mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span className="font-bold text-amber-300/90">RIF: {c.rif}</span>
                        <span className="text-gray-500">•</span>
                        <span className={c.isSpecialTaxpayer ? 'text-amber-300 font-semibold' : 'text-gray-300'}>
                          {c.isSpecialTaxpayer ? 'Especial' : 'Ordinario'}
                        </span>
                        <span className="text-gray-500">•</span>
                        <span className="text-gray-300">{c.businessType}</span>
                      </div>
                    </button>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCompanyMenu(false);
                          onOpenEditCompanyModal(c);
                        }}
                        className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg bg-[#222232] hover:bg-[#313148] text-amber-300 border border-[#34344c]"
                        aria-label={`Editar ${c.name}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!canDelete}
                        onClick={() => {
                          if (!canDelete) return;
                          setShowCompanyMenu(false);
                          setCompanyToDelete(c);
                        }}
                        className={`min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border ${
                          canDelete
                            ? 'bg-red-950/40 hover:bg-red-900/60 text-red-300 border-red-800/40'
                            : 'bg-[#1a1a24] text-gray-600 border-[#282838] opacity-50 cursor-not-allowed'
                        }`}
                        aria-label={`Eliminar ${c.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Actions Section in Mobile Sheet */}
            <div className="pt-3 border-t border-[#252533] space-y-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setShowCompanyMenu(false);
                  if (!canCreateNewCompany) {
                    gateAction('multi_company');
                    return;
                  }
                  onOpenNewCompanyModal();
                }}
                className={`w-full min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer ${
                  canCreateNewCompany
                    ? 'bg-gradient-to-r from-[#d4af37] to-[#aa851d] hover:brightness-110 text-black'
                    : 'bg-[#221f16] border border-[#d4af37]/40 text-amber-200'
                }`}
              >
                {canCreateNewCompany ? (
                  <Plus className="w-4 h-4 text-black" />
                ) : (
                  <Lock className="w-4 h-4 text-amber-400" />
                )}
                <span>
                  {canCreateNewCompany
                    ? 'Registrar Nueva Empresa'
                    : 'Registrar Nueva Empresa (Firma Contable)'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    onOpenEditCompanyModal(activeCompany);
                  }}
                  className="min-h-[40px] py-2 px-2 rounded-xl bg-[#1d1d2b] hover:bg-[#27273a] text-gray-200 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 border border-[#303046] transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Empresa & Series</span>
                </button>

                {onOpenNotificationSettings && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCompanyMenu(false);
                      onOpenNotificationSettings();
                    }}
                    className="min-h-[40px] py-2 px-2 rounded-xl bg-[#221f14] hover:bg-[#332b17] text-[#f5de8f] hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 border border-[#d4af37]/40 transition-colors"
                    title="Definir umbrales de saldo mínimo, días de vencimiento IVA y canales de recepción"
                  >
                    <Bell className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                    <span>Umbrales Alertas</span>
                  </button>
                )}
              </div>

              {onOpenPlanCuentas && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    gateAction('general_ledger', onOpenPlanCuentas);
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#1e1c28] hover:bg-[#2c273a] text-purple-200 hover:text-white text-xs font-medium flex items-center justify-center gap-1.5 border border-purple-500/40 transition-colors"
                  title="Ver y personalizar el Plan de Cuentas de la Empresa"
                >
                  {!canUseChartAccounts ? (
                    <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  ) : (
                    <FolderTree className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                  )}
                  <span>Plan de Cuentas de la Empresa</span>
                </button>
              )}

              {onOpenPlanModal && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    onOpenPlanModal();
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#241e10] hover:bg-[#332a15] text-[#f5de8f] text-xs font-semibold flex items-center justify-center gap-2 border border-[#d4af37]/50 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                  <span>Suscripción, Pagos y Licencia ({activePlan.name})</span>
                </button>
              )}

              {onOpenBackupModal && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    onOpenBackupModal('export');
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-[#18222c] hover:bg-[#22303e] text-sky-200 text-xs font-semibold flex items-center justify-center gap-2 border border-sky-500/40 transition-colors"
                >
                  <FileJson className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Respaldar / Restaurar (JSON)</span>
                </button>
              )}

              {onOpenRestoreSampleData && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    onOpenRestoreSampleData();
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 border border-emerald-500/40 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Restaurar datos de ejemplo</span>
                </button>
              )}

              {onOpenDeleteSampleData && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCompanyMenu(false);
                    onOpenDeleteSampleData();
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 border border-amber-500/40 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Eliminar datos de ejemplo</span>
                </button>
              )}

              <button
                type="button"
                disabled={companies.length <= 1}
                onClick={() => {
                  if (companies.length <= 1) return;
                  setShowCompanyMenu(false);
                  setCompanyToDelete(activeCompany);
                }}
                className={`w-full min-h-[40px] py-2 px-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-colors border ${
                  companies.length > 1
                    ? 'bg-red-950/40 hover:bg-red-900/60 text-red-300 hover:text-red-100 border-red-800/40'
                    : 'bg-[#1a1a24] text-gray-500 border-[#282838] cursor-not-allowed opacity-60'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Eliminar Empresa Activa</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Company Confirmation Modal */}
      {companyToDelete && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141c] border border-red-600/60 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 rounded-xl bg-red-950/60 border border-red-800">
                <AlertTriangle className="w-6 h-6 text-red-400" />
              </div>
              <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                ¿Eliminar empresa por completo?
              </h3>
            </div>

            <p className="text-sm text-gray-300 leading-relaxed">
              Está a punto de eliminar definitivamente a{' '}
              <strong className="text-amber-300">{companyToDelete.name}</strong> (RIF:{' '}
              {companyToDelete.rif}).
            </p>

            <div className="bg-red-950/30 border border-red-900/60 rounded-xl p-3 text-xs text-red-200 space-y-1">
              <p className="font-semibold text-red-300">¡Advertencia irreversible!</p>
              <p>
                Se borrarán todos sus Libros de Compras, Libros de Ventas, Asientos del Libro
                Diario, Nómina, Conciliaciones Bancarias e Inventarios asociados. Esta acción no se puede
                deshacer.
              </p>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCompanyToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#232330] hover:bg-[#2e2e3f] text-gray-300 text-xs font-medium transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = companyToDelete.id;
                  setCompanyToDelete(null);
                  onDeleteCompany(targetId);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-lg shadow-red-900/30 transition-colors"
              >
                Sí, Eliminar Empresa y Registros
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
