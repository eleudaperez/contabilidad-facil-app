/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Trash2,
  Sliders,
  ShieldCheck,
  Hash,
  Layers,
  HelpCircle,
  FileCheck,
  Bell,
  FolderTree,
  CreditCard,
  Upload,
} from 'lucide-react';
import {
  Company,
  BillingSeries,
  SubscriptionPaymentConfig,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_LABOR_MUNICIPAL_PARAMS,
} from '../types/accounting';
import { NotificationSettingsControlPanel } from './NotificationSettingsControlPanel';
import { SubscriptionPaymentSettingsPanel } from './SubscriptionPaymentSettingsPanel';
import { BrandLogo } from './BrandLogo';
import {
  getSubscriptionPaymentConfig,
  resetSubscriptionPaymentConfig,
  saveSubscriptionPaymentConfig,
} from '../config/plansConfig';
import {
  DEFAULT_UT_VALUE_VES,
  calculatePnrExemptThresholdVES,
  calculateSustraendoVES,
} from '../utils/islrDecreto1808';

interface Props {
  isOpen: boolean;
  companyToEdit?: Company | null;
  onClose: () => void;
  onSave: (company: Company) => void;
  initialTab?: 'general' | 'series' | 'fiscal_params' | 'notifications' | 'payment_billing';
  bcvRate?: number;
  onOpenPlanCuentas?: () => void;
  onToast?: (msg: string) => void;
}

export const CompanyModal: React.FC<Props> = ({
  isOpen,
  companyToEdit,
  onClose,
  onSave,
  initialTab = 'general',
  bcvRate = 0,
  onOpenPlanCuentas,
  onToast,
}) => {
  const isEditing = Boolean(companyToEdit);

  const zeroLaborMunicipalDefaults = {
    ...DEFAULT_LABOR_MUNICIPAL_PARAMS,
    hasEmployees: false,
    employeesCount: 0,
    monthlyPayrollBaseVES: 0,
    quarterlyPayrollBaseVES: 0,
    municipalityGrossIncomeEstimateVES: 0,
  };

  const createFreshCompany = (): Company => ({
    id: 'comp-' + Date.now(),
    name: '',
    rif: 'J-',
    address: '',
    phone: '',
    email: '',
    businessType: 'Comercial',
    isSpecialTaxpayer: false,
    retentionRate: 75,
    isSampleData: false,
    defaultInvoicingMethod: 'portal_app_seniat',
    activeSeriesId: 'series-default',
    fiscalPeriod: new Date().toISOString().slice(0, 7),
    fiscalParams: {
      vatGeneral: 16,
      vatReduced: 8,
      vatAdditional: 31,
      igtfRate: 3,
      specialRetentionDefault: 75,
      utValueVES: DEFAULT_UT_VALUE_VES,
      islrCorrelativeNext: 1,
      allowManualOverrides: true,
      notes: 'Normativa vigente SENIAT Venezuela.',
    },
    notificationSettings: { ...DEFAULT_NOTIFICATION_SETTINGS },
    laborMunicipalParams: { ...zeroLaborMunicipalDefaults },
    series: [
      {
        id: 'series-default',
        name: 'Serie A - Matriz',
        prefix: 'A-',
        nextInvoiceNumber: 1,
        nextControlNumber: 1,
        description: 'Facturación Principal',
        invoicingMethod: 'portal_app_seniat',
      },
    ],
    createdAt: new Date().toISOString(),
  });

  const [formData, setFormData] = useState<Company>(() => {
    if (companyToEdit) {
      const baseLabor = companyToEdit.isSampleData
        ? DEFAULT_LABOR_MUNICIPAL_PARAMS
        : zeroLaborMunicipalDefaults;
      return {
        ...companyToEdit,
        fiscalParams: {
          ...companyToEdit.fiscalParams,
          utValueVES: companyToEdit.fiscalParams?.utValueVES ?? DEFAULT_UT_VALUE_VES,
          islrCorrelativeNext: companyToEdit.fiscalParams?.islrCorrelativeNext ?? 1,
        },
        notificationSettings: companyToEdit.notificationSettings
          ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...companyToEdit.notificationSettings }
          : { ...DEFAULT_NOTIFICATION_SETTINGS },
        laborMunicipalParams: companyToEdit.laborMunicipalParams
          ? { ...baseLabor, ...companyToEdit.laborMunicipalParams }
          : { ...baseLabor },
      };
    }
    return createFreshCompany();
  });

  const [activeTab, setActiveTab] = useState<
    'general' | 'series' | 'fiscal_params' | 'notifications' | 'payment_billing'
  >(initialTab);
  const [formError, setFormError] = useState<string | null>(null);
  const [paymentConfig, setPaymentConfig] = useState<SubscriptionPaymentConfig>(() =>
    getSubscriptionPaymentConfig()
  );
  const [paymentSavedNotice, setPaymentSavedNotice] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    setPaymentConfig(getSubscriptionPaymentConfig());
    setPaymentSavedNotice(false);
    if (companyToEdit) {
      const baseLabor = companyToEdit.isSampleData
        ? DEFAULT_LABOR_MUNICIPAL_PARAMS
        : zeroLaborMunicipalDefaults;
      setFormData({
        ...companyToEdit,
        fiscalParams: {
          ...companyToEdit.fiscalParams,
          utValueVES: companyToEdit.fiscalParams?.utValueVES ?? DEFAULT_UT_VALUE_VES,
          islrCorrelativeNext: companyToEdit.fiscalParams?.islrCorrelativeNext ?? 1,
        },
        notificationSettings: companyToEdit.notificationSettings
          ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...companyToEdit.notificationSettings }
          : { ...DEFAULT_NOTIFICATION_SETTINGS },
        laborMunicipalParams: companyToEdit.laborMunicipalParams
          ? { ...baseLabor, ...companyToEdit.laborMunicipalParams }
          : { ...baseLabor },
      });
    } else {
      setFormData(createFreshCompany());
    }
  }, [companyToEdit, isOpen]);

  if (!isOpen) return null;

  const handleAddSeries = () => {
    const letter = String.fromCharCode(65 + formData.series.length); // A, B, C, D
    const newSeries: BillingSeries = {
      id: 'series-' + Date.now(),
      name: `Serie ${letter} - Sucursal / Punto de Emisión`,
      prefix: `${letter}-`,
      nextInvoiceNumber: 1,
      nextControlNumber: 1,
      description: 'Punto de facturación adicional',
      invoicingMethod: formData.defaultInvoicingMethod,
    };
    setFormData({
      ...formData,
      series: [...formData.series, newSeries],
    });
  };

  const handleRemoveSeries = (id: string) => {
    if (formData.series.length <= 1) {
      setFormError('Debe existir al menos una serie de facturación para la empresa.');
      return;
    }
    setFormError(null);
    const filtered = formData.series.filter((s) => s.id !== id);
    setFormData({
      ...formData,
      series: filtered,
      activeSeriesId: formData.activeSeriesId === id ? filtered[0].id : formData.activeSeriesId,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    const cleanRif = formData.rif.trim().toUpperCase();
    if (!cleanName || cleanRif.length < 4) {
      setFormError('La Razón Social y un número de RIF válido (ej. J-40192837-1) son obligatorios.');
      setActiveTab('general');
      return;
    }
    setFormError(null);
    saveSubscriptionPaymentConfig(paymentConfig);
    onSave({
      ...formData,
      name: cleanName,
      rif: cleanRif,
      address: formData.address.trim(),
      logoUrl: formData.logoUrl?.trim() ? formData.logoUrl.trim() : undefined,
      retentionRate: formData.isSpecialTaxpayer ? (formData.retentionRate || 75) : 0,
    });
    onClose();
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setFormError('El archivo del logo no debe superar los 512 KB. Use una imagen PNG, JPG o WebP liviana.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (result) {
        setFormError(null);
        setFormData((prev) => ({ ...prev, logoUrl: result }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-4xl p-4 sm:p-6 shadow-2xl text-white space-y-4 sm:space-y-5 max-h-[92dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252538] pb-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo
              logoUrl={formData.logoUrl}
              size="sm"
              alt={formData.name ? `Logotipo de ${formData.name}` : 'Logotipo oficial de Contabilidad Fácil'}
            />
            <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
              {isEditing ? 'Configuración de Empresa & Parámetros Fiscales' : 'Registrar Nueva Empresa Contable'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-[#222131] transition-colors"
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        {formError && (
          <div className="bg-red-950/60 border border-red-500/60 text-red-200 text-xs rounded-xl px-3.5 py-2.5">
            {formError}
          </div>
        )}

        {/* Tab Switcher */}
        <div className="flex bg-[#181824] p-1 rounded-xl border border-[#2c2b3e] overflow-x-auto gap-1 whitespace-nowrap">
          <button
            type="button"
            onClick={() => setActiveTab('general')}
            className={`px-3 sm:flex-1 py-2 text-xs font-semibold rounded-lg transition-all shrink-0 ${
              activeTab === 'general' ? 'bg-[#d4af37] text-black shadow-md' : 'text-gray-400 hover:text-white'
            }`}
          >
            1. Datos del Contribuyente
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('series')}
            className={`px-3 sm:flex-1 py-2 text-xs font-semibold rounded-lg transition-all shrink-0 ${
              activeTab === 'series' ? 'bg-[#d4af37] text-black shadow-md' : 'text-gray-400 hover:text-white'
            }`}
          >
            2. Series de Facturación ({formData.series.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('fiscal_params')}
            className={`px-3 sm:flex-1 py-2 text-xs font-semibold rounded-lg transition-all shrink-0 ${
              activeTab === 'fiscal_params' ? 'bg-[#d4af37] text-black shadow-md' : 'text-gray-400 hover:text-white'
            }`}
          >
            3. Parámetros SENIAT
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('notifications')}
            className={`px-3 sm:flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'notifications' ? 'bg-[#d4af37] text-black shadow-md' : 'text-gray-400 hover:text-white'
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            <span>4. Alertas & Umbrales</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('payment_billing')}
            className={`px-3 sm:flex-1 py-2 text-xs font-semibold rounded-lg transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer ${
              activeTab === 'payment_billing' ? 'bg-[#d4af37] text-black shadow-md' : 'text-gray-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>5. Datos de Cobro</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* TAB 1: GENERAL */}
          {activeTab === 'general' && (
            <div className="space-y-4 text-xs">
              {onOpenPlanCuentas && isEditing && (
                <div className="bg-[#191726] border border-purple-500/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-purple-950/70 border border-purple-500/40 text-purple-300 shrink-0">
                      <FolderTree className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        <span>Plan de Cuentas de la Empresa</span>
                        <span className="text-[10px] bg-purple-900/50 text-purple-300 px-1.5 py-0.2 rounded font-mono">
                          {formData.businessType}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-400">
                        Visualiza, agrega subcuentas o desactiva cuentas del catálogo contable.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPlanCuentas();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shrink-0 shadow"
                  >
                    <FolderTree className="w-3.5 h-3.5" />
                    <span>Personalizar Cuentas</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-gray-300 block mb-1 font-medium">Razón Social o Nombre Legal:</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="ej. Distribuidora El Sol, C.A."
                    className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div>
                  <label className="text-gray-300 block mb-1 font-medium">
                    Número de RIF Digital (V, J, E, G, P):
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.rif}
                    onChange={(e) => setFormData({ ...formData, rif: e.target.value.toUpperCase() })}
                    placeholder="ej. J-40192837-1"
                    className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-amber-200 font-mono-numbers font-semibold uppercase focus:outline-none focus:border-[#d4af37]"
                  />
                  <span className="text-[10px] text-gray-500 block mt-1">
                    Conforme a la normativa 2026, el RIF es 100% digital y no exige comprobante físico en papel.
                  </span>
                </div>
              </div>

              <div>
                <label className="text-gray-300 block mb-1 font-medium">Dirección Fiscal:</label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  placeholder="ej. Av. Francisco de Miranda, Edif. Parque Cristal, Chacao, Caracas"
                  className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
                <span className="text-[10px] text-gray-500 block mt-1">
                  Se mostrará automáticamente en los encabezados corporativos de recibos LOTTT, libros fiscales y auditorías.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-gray-300 block mb-1 font-medium">Tipo de Actividad / Negocio:</label>
                  <select
                    value={formData.businessType}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        businessType: e.target.value as any,
                      })
                    }
                    className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  >
                    <option value="Comercial">Comercial (Compra/Venta de mercancías)</option>
                    <option value="Servicios">Servicios Profesionales / Técnicos</option>
                    <option value="Alimentos">Alimentos y Cesta Básica (Exentos & Gravados)</option>
                    <option value="Farmacia/Salud">Farmacia, Salud y Medicamentos</option>
                    <option value="Manufactura">Manufactura e Industria</option>
                  </select>
                </div>

                <div>
                  <label className="text-gray-300 block mb-1 font-medium">Período Fiscal Activo:</label>
                  <input
                    type="month"
                    value={formData.fiscalPeriod}
                    onChange={(e) => setFormData({ ...formData, fiscalPeriod: e.target.value })}
                    className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              {/* Tipo de Contribuyente (Ordinario / Especial) */}
              <div className="bg-[#181726] p-4 rounded-xl border border-[#302e45] space-y-3">
                <div>
                  <span className="text-white font-semibold block">
                    Tipo de Contribuyente SENIAT:
                  </span>
                  <span className="text-[11px] text-gray-400 block mt-0.5">
                    En 2026 el padrón de Especiales se redujo a 40.000 sujetos. Solo si fue notificado expresamente actúa como Agente de Retención de IVA e IGTF.
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({ ...formData, isSpecialTaxpayer: false, retentionRate: 0 })
                    }
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      !formData.isSpecialTaxpayer
                        ? 'bg-[#d4af37] text-black border-[#d4af37] shadow-md'
                        : 'bg-[#12121a] text-gray-300 border-[#323048] hover:border-[#d4af37]/50'
                    }`}
                  >
                    Contribuyente Ordinario
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        isSpecialTaxpayer: true,
                        retentionRate: formData.retentionRate || 75,
                      })
                    }
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-all ${
                      formData.isSpecialTaxpayer
                        ? 'bg-amber-500 text-black border-amber-400 shadow-md'
                        : 'bg-[#12121a] text-gray-300 border-[#323048] hover:border-amber-500/50'
                    }`}
                  >
                    Contribuyente Especial
                  </button>
                </div>

                {formData.isSpecialTaxpayer && (
                  <div className="pt-2 border-t border-[#2a293d] flex flex-wrap items-center gap-3">
                    <span className="text-amber-300">Porcentaje de Retención aplicable a proveedores:</span>
                    <select
                      value={formData.retentionRate || 75}
                      onChange={(e) =>
                        setFormData({ ...formData, retentionRate: parseInt(e.target.value, 10) || 75 })
                      }
                      className="bg-[#0e0e14] border border-[#383652] rounded-lg px-2.5 py-1.5 text-white font-semibold"
                    >
                      <option value={75}>75% (General para Contribuyentes Especiales)</option>
                      <option value={100}>100% (Proveedores no localizados o sin RIF actualizado)</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Invoicing Method (Providencia SNAT/2026/00093) */}
              <div className="bg-[#181726] p-4 rounded-xl border border-[#302e45] space-y-2">
                <label className="text-white font-semibold block">
                  Medio de Emisión de Facturas Utilizado (Providencia SNAT/2026/00093):
                </label>
                <select
                  value={formData.defaultInvoicingMethod}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      defaultInvoicingMethod: e.target.value as any,
                    })
                  }
                  className="w-full bg-[#0e0e14] border border-[#383652] rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="portal_app_seniat">
                    Portal Web o Aplicación Móvil del SENIAT (Libre elección)
                  </option>
                  <option value="proveedor_tecnologico">
                    Proveedor Tecnológico / Imprenta Digital Autorizada
                  </option>
                  <option value="maquina_fiscal">
                    Máquina Fiscal (Opcional, ya no obligatoria bajo nueva norma)
                  </option>
                  <option value="forma_libre">
                    Formas Libres / Talonarios Pre-impresos (Régimen anterior en transición)
                  </option>
                </select>
                <span className="text-[10px] text-gray-400 block">
                  La norma de libre elección entra plenamente en vigor el 19/04/2027 (180 días tras Gaceta 43.484).
                </span>
              </div>

              {/* Logo Corporativo Opcional */}
              <div className="bg-[#181726] p-4 rounded-xl border border-[#302e45] flex flex-col sm:flex-row sm:items-center gap-4">
                <BrandLogo logoUrl={formData.logoUrl} size="xl" alt={formData.name || 'Contabilidad Fácil'} />
                <div className="flex-1 space-y-2">
                  <div>
                    <span className="text-white font-semibold block">
                      Logo Corporativo para Recibos y Reportes (Opcional)
                    </span>
                    <span className="text-[11px] text-gray-400 block">
                      Si no carga un logo de empresa, los recibos y reportes mostrarán automáticamente el logo oficial de Contabilidad Fácil.
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 rounded-lg bg-[#222034] hover:bg-[#2e2b45] border border-[#d4af37]/40 text-[#f5de8f] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Subir Imagen (PNG/JPG)</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    <input
                      type="url"
                      value={formData.logoUrl && !formData.logoUrl.startsWith('data:') ? formData.logoUrl : ''}
                      onChange={(e) => setFormData({ ...formData, logoUrl: e.target.value })}
                      placeholder="O pegue URL de imagen (https://...)"
                      className="flex-1 min-w-[180px] bg-[#0e0e14] border border-[#383652] rounded-lg px-2.5 py-1.5 text-[11px] text-white focus:outline-none focus:border-[#d4af37]"
                    />
                    {formData.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setFormData({ ...formData, logoUrl: undefined })}
                        className="px-2.5 py-1.5 rounded-lg bg-red-950/50 hover:bg-red-900/60 border border-red-600/40 text-red-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Usar Logo Oficial
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Chart of Accounts notice */}
              <div className="bg-[#181628] p-3.5 rounded-xl border border-purple-500/30 flex items-center justify-between gap-3 text-xs">
                <div>
                  <div className="font-semibold text-purple-200">
                    Plan de Cuentas Contable Personalizado
                  </div>
                  <div className="text-[11px] text-gray-300">
                    Adaptado automáticamente al giro <strong>"{formData.businessType}"</strong>. Puedes agregar subcuentas, editar nombres, desactivar o consultar movimientos desde la sección <strong>12. Plan de Cuentas</strong>.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SERIES DE FACTURACIÓN */}
          {activeTab === 'series' && (
            <div className="space-y-4 text-xs">
              <div className="flex justify-between items-center text-gray-300">
                <p className="text-gray-400 max-w-md">
                  Configure una o varias series consecutivas (ej. "A", "B", una por sucursal o por medio de emisión). Cada serie mantiene su propia numeración consecutiva y número de control independiente sin cruzarse.
                </p>
                <button
                  type="button"
                  onClick={handleAddSeries}
                  className="py-1.5 px-3 rounded-lg bg-[#252216] hover:bg-[#38311b] border border-[#d4af37]/40 text-[#f5de8f] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar Serie
                </button>
              </div>

              <div className="space-y-3 max-h-72 overflow-y-auto">
                {formData.series.map((s, idx) => (
                  <div
                    key={s.id}
                    className="p-3.5 bg-[#171626] rounded-xl border border-[#2d2c42] space-y-2"
                  >
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#d4af37]/20 text-[#f5de8f] border border-[#d4af37]/40 px-2 py-0.5 rounded font-mono-numbers font-bold">
                          {s.prefix || `S${idx + 1}-`}
                        </span>
                        <input
                          type="text"
                          value={s.name}
                          onChange={(e) => {
                            const updated = [...formData.series];
                            updated[idx].name = e.target.value;
                            setFormData({ ...formData, series: updated });
                          }}
                          className="bg-transparent border-b border-[#3b3855] text-white font-semibold px-1 py-0.5"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <label className="flex items-center gap-1 text-[11px] text-gray-400">
                          <input
                            type="radio"
                            name="activeSeries"
                            checked={formData.activeSeriesId === s.id}
                            onChange={() => setFormData({ ...formData, activeSeriesId: s.id })}
                            className="text-[#d4af37]"
                          />
                          Serie Predeterminada
                        </label>
                        {formData.series.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSeries(s.id)}
                            className="text-red-400 hover:text-red-300 p-1"
                            title="Eliminar serie"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <div>
                        <label className="text-gray-400 block mb-0.5">Prefijo Serie:</label>
                        <input
                          type="text"
                          value={s.prefix}
                          onChange={(e) => {
                            const updated = [...formData.series];
                            updated[idx].prefix = e.target.value.toUpperCase();
                            setFormData({ ...formData, series: updated });
                          }}
                          placeholder="A-, B-, S1-"
                          className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1 text-amber-200 font-mono-numbers uppercase"
                        />
                      </div>
                      <div>
                        <label className="text-gray-400 block mb-0.5">Próxima Factura N°:</label>
                        <input
                          type="number"
                          value={s.nextInvoiceNumber}
                          onChange={(e) => {
                            const updated = [...formData.series];
                            updated[idx].nextInvoiceNumber = parseInt(e.target.value) || 1;
                            setFormData({ ...formData, series: updated });
                          }}
                          className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1 text-white font-mono-numbers"
                        />
                      </div>
                      <div>
                        <label className="text-gray-400 block mb-0.5">Próximo N° de Control:</label>
                        <input
                          type="number"
                          value={s.nextControlNumber}
                          onChange={(e) => {
                            const updated = [...formData.series];
                            updated[idx].nextControlNumber = parseInt(e.target.value) || 1;
                            setFormData({ ...formData, series: updated });
                          }}
                          className="w-full bg-[#0d0d14] border border-[#3b3855] rounded px-2.5 py-1 text-white font-mono-numbers"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: PARÁMETROS FISCALES EDITABLES */}
          {activeTab === 'fiscal_params' && (
            <div className="space-y-4 text-xs">
              <div className="p-3 bg-[#1e1b10] border border-[#d4af37]/40 rounded-xl text-amber-200 text-xs">
                <p className="font-semibold text-white mb-0.5">
                  Mecanismo de Parámetros Fiscales Editables
                </p>
                <p>
                  Permite actualizar alícuotas y retenciones al publicarse en Gaceta Oficial reformas del COT, Ley del IVA o ISLR, sin tener que reprogramar la aplicación.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-gray-300 block mb-1">IVA Alícuota General (%):</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formData.fiscalParams.vatGeneral}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        fiscalParams: {
                          ...formData.fiscalParams,
                          vatGeneral: parseFloat(e.target.value) || 16,
                        },
                      })
                    }
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers font-semibold"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">IVA Alícuota Reducida (%):</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formData.fiscalParams.vatReduced}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        fiscalParams: {
                          ...formData.fiscalParams,
                          vatReduced: parseFloat(e.target.value) || 8,
                        },
                      })
                    }
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers font-semibold"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">IVA Alícuota Adicional (%):</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formData.fiscalParams.vatAdditional}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        fiscalParams: {
                          ...formData.fiscalParams,
                          vatAdditional: parseFloat(e.target.value) || 31,
                        },
                      })
                    }
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers font-semibold"
                  />
                </div>
                <div>
                  <label className="text-gray-300 block mb-1">Alícuota IGTF Divisas (%):</label>
                  <input
                    type="number"
                    step="0.5"
                    value={formData.fiscalParams.igtfRate}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        fiscalParams: {
                          ...formData.fiscalParams,
                          igtfRate: parseFloat(e.target.value) || 3,
                        },
                      })
                    }
                    className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers font-semibold"
                  />
                </div>
              </div>

              {/* Parámetros ISLR & Unidad Tributaria (Decreto 1.808) */}
              <div className="bg-[#181726] p-4 rounded-xl border border-[#302e45] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-white font-semibold block">
                      Retenciones de ISLR y Unidad Tributaria (Decreto 1.808 SENIAT)
                    </span>
                    <span className="text-[11px] text-gray-400 block">
                      Controla el valor vigente de la U.T. para el cálculo automático de sustraendo y umbral exento en Personas Naturales Residentes.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFormData({
                        ...formData,
                        fiscalParams: {
                          ...formData.fiscalParams,
                          utValueVES: DEFAULT_UT_VALUE_VES,
                        },
                      })
                    }
                    className="px-2.5 py-1 rounded-lg bg-[#252216] hover:bg-[#38311b] border border-[#d4af37]/40 text-[#f5de8f] text-[11px] font-semibold"
                  >
                    Restaurar U.T. Bs. {DEFAULT_UT_VALUE_VES.toFixed(2)}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-gray-300 block mb-1 font-medium">
                      Valor Unidad Tributaria Vigente (U.T. - Bs.):
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      value={formData.fiscalParams.utValueVES ?? DEFAULT_UT_VALUE_VES}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setFormData({
                          ...formData,
                          fiscalParams: {
                            ...formData.fiscalParams,
                            utValueVES: !isNaN(val) && val > 0 ? val : DEFAULT_UT_VALUE_VES,
                          },
                        });
                      }}
                      className="w-full bg-[#0e0e15] border border-[#383652] rounded-lg px-3 py-2 text-amber-200 font-mono-numbers font-bold focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="text-gray-300 block mb-1 font-medium">
                      Próximo Correlativo Comprobante ISLR:
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={formData.fiscalParams.islrCorrelativeNext ?? 1}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setFormData({
                          ...formData,
                          fiscalParams: {
                            ...formData.fiscalParams,
                            islrCorrelativeNext: !isNaN(val) && val >= 1 ? val : 1,
                          },
                        });
                      }}
                      className="w-full bg-[#0e0e15] border border-[#383652] rounded-lg px-3 py-2 text-white font-mono-numbers font-semibold focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>

                {(() => {
                  const activeUt = formData.fiscalParams.utValueVES ?? DEFAULT_UT_VALUE_VES;
                  const threshold = calculatePnrExemptThresholdVES(activeUt);
                  const sub1 = calculateSustraendoVES(activeUt, 1);
                  const sub3 = calculateSustraendoVES(activeUt, 3);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1 font-mono-numbers text-[11px]">
                      <div className="p-2.5 rounded-lg bg-[#12121a] border border-[#2c2a40]">
                        <span className="text-gray-400 block font-sans">Umbral Exento PNR (83,3334 U.T.)</span>
                        <strong className="text-[#f5de8f] text-xs">
                          Bs. {threshold.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#12121a] border border-[#2c2a40]">
                        <span className="text-gray-400 block font-sans">Sustraendo PNR (1%)</span>
                        <strong className="text-emerald-300 text-xs">
                          Bs. {sub1.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>
                      <div className="p-2.5 rounded-lg bg-[#12121a] border border-[#2c2a40]">
                        <span className="text-gray-400 block font-sans">Sustraendo PNR (3%)</span>
                        <strong className="text-emerald-300 text-xs">
                          Bs. {sub3.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="text-gray-300 block mb-1">Notas de Control Fiscal / Normativa:</label>
                <textarea
                  rows={2}
                  value={formData.fiscalParams.notes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      fiscalParams: {
                        ...formData.fiscalParams,
                        notes: e.target.value,
                      },
                    })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg p-2 text-white text-xs resize-none"
                />
              </div>
            </div>
          )}

          {/* TAB 4: NOTIFICACIONES & UMBRALES */}
          {activeTab === 'notifications' && (
            <div className="pt-1">
              <NotificationSettingsControlPanel
                company={formData}
                bcvRate={bcvRate}
                onUpdateSettings={(newSettings) => {
                  setFormData({
                    ...formData,
                    notificationSettings: newSettings,
                  });
                }}
                showSaveButton={false}
              />
            </div>
          )}

          {/* TAB 5: DATOS BANCARIOS DE COBRO AL CLIENTE */}
          {activeTab === 'payment_billing' && (
            <div className="pt-1">
              <SubscriptionPaymentSettingsPanel
                config={paymentConfig}
                onChange={(next) => {
                  setPaymentConfig(next);
                  setPaymentSavedNotice(false);
                }}
                onSave={() => {
                  saveSubscriptionPaymentConfig(paymentConfig);
                  setPaymentSavedNotice(true);
                  onToast?.('Datos bancarios y canales de cobro actualizados.');
                }}
                onReset={() => {
                  const restored = resetSubscriptionPaymentConfig();
                  setPaymentConfig(restored);
                  setPaymentSavedNotice(true);
                  onToast?.('Datos de cobro restaurados a valores predeterminados.');
                }}
                onToast={onToast}
                savedNotice={paymentSavedNotice}
                showSaveActions={true}
              />
            </div>
          )}

          {/* Form Actions */}
          <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold shadow-lg shadow-[#d4af37]/30"
            >
              Guardar Configuración
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
