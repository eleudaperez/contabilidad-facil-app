/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  DollarSign,
  Edit3,
  KeyRound,
  Landmark,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ActiveLicenseRecord,
  PaymentReportRecord,
  SubscriptionPaymentConfig,
  SubscriptionPaymentMethodType,
  SubscriptionPlanId,
} from '../types/accounting';
import {
  FeatureKey,
  PLANS_CATALOG,
  PLANS_LIST,
  PLAN_ORDER,
  SALES_TELEGRAM_DIGITS,
  SALES_TELEGRAM_PHONE,
  SALES_TELEGRAM_URL,
  clearActiveLicense,
  getActiveLicense,
  getPaymentReports,
  getPlanGateMessage,
  getSubscriptionPaymentConfig,
  resetSubscriptionPaymentConfig,
  saveActiveLicense,
  savePaymentReport,
  saveSubscriptionPaymentConfig,
  validateLicenseCode,
} from '../config/plansConfig';
import { SubscriptionPaymentSettingsPanel } from './SubscriptionPaymentSettingsPanel';
import { safeCopyToClipboard } from '../utils/safeMath';

export type SubscriptionModalTab = 'planes' | 'pago' | 'reportar' | 'licencia';

interface Props {
  isOpen: boolean;
  currentPlanId: SubscriptionPlanId;
  bcvRate: number;
  blockedFeature?: FeatureKey | null;
  initialTab?: SubscriptionModalTab;
  activeCompanyName?: string;
  userName?: string;
  userEmail?: string;
  onClose: () => void;
  onSelectPlan: (planId: SubscriptionPlanId) => Promise<void> | void;
  onToast?: (msg: string) => void;
}

const METHOD_LABELS: Record<SubscriptionPaymentMethodType, string> = {
  pago_movil: 'Pago Móvil (Bs.)',
  transferencia_ves: 'Transferencia Bancaria Nacional (Bs.)',
  zelle: 'Zelle (USD)',
  binance_pay: 'Binance Pay (USDT)',
  efectivo_usd: 'Efectivo en Divisas (USD)',
};

const formatBs = (val: number): string =>
  val.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const PlanUpgradeModal: React.FC<Props> = ({
  isOpen,
  currentPlanId,
  bcvRate,
  blockedFeature = null,
  initialTab = 'planes',
  activeCompanyName = '',
  userName = '',
  userEmail = '',
  onClose,
  onSelectPlan,
  onToast,
}) => {
  const safeRate = Number.isFinite(bcvRate) && bcvRate > 0 ? bcvRate : 1;
  const [activeTab, setActiveTab] = useState<SubscriptionModalTab>(initialTab);
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] =
    useState<SubscriptionPlanId>('empresa_pro');

  // Configurable payment channels
  const [paymentConfig, setPaymentConfig] = useState<SubscriptionPaymentConfig>(() =>
    getSubscriptionPaymentConfig()
  );
  const [draftConfig, setDraftConfig] = useState<SubscriptionPaymentConfig>(() =>
    getSubscriptionPaymentConfig()
  );
  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [copiedCard, setCopiedCard] = useState<string | null>(null);

  // Payment report form
  const [reportMethod, setReportMethod] =
    useState<SubscriptionPaymentMethodType>('pago_movil');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [paymentDate, setPaymentDate] = useState(
    () => new Date().toISOString().split('T')[0]
  );
  const [customerName, setCustomerName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [reportError, setReportError] = useState('');
  const [reportSuccessMsg, setReportSuccessMsg] = useState('');
  const [paymentReports, setPaymentReports] = useState<PaymentReportRecord[]>(() =>
    getPaymentReports()
  );

  // License activation
  const [licenseInput, setLicenseInput] = useState('');
  const [licenseError, setLicenseError] = useState('');
  const [licenseSuccess, setLicenseSuccess] = useState('');
  const [activeLicense, setActiveLicense] = useState<ActiveLicenseRecord | null>(() =>
    getActiveLicense()
  );

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    const recommendedPlan = blockedFeature
      ? getPlanGateMessage(currentPlanId, blockedFeature).requiredPlan.id
      : currentPlanId === 'emprendedor'
      ? 'empresa_pro'
      : currentPlanId;
    setSelectedPlanForCheckout(recommendedPlan);
    const cfg = getSubscriptionPaymentConfig();
    setPaymentConfig(cfg);
    setDraftConfig(cfg);
    setIsEditingConfig(false);
    setPaymentReports(getPaymentReports());
    setActiveLicense(getActiveLicense());
    setReportError('');
    setReportSuccessMsg('');
    setLicenseError('');
    setLicenseSuccess('');

    if (!customerName && (activeCompanyName || userName)) {
      setCustomerName(
        activeCompanyName && userName
          ? `${userName} (${activeCompanyName})`
          : activeCompanyName || userName
      );
    }
    if (!contactInfo && userEmail) {
      setContactInfo(userEmail);
    }
  }, [isOpen, initialTab, blockedFeature, currentPlanId, activeCompanyName, userName, userEmail]);

  const checkoutPlan = PLANS_CATALOG[selectedPlanForCheckout];
  const checkoutAmountVES = useMemo(
    () => Number((checkoutPlan.priceUSD * safeRate).toFixed(2)),
    [checkoutPlan.priceUSD, safeRate]
  );

  if (!isOpen) return null;

  const gateInfo = blockedFeature ? getPlanGateMessage(currentPlanId, blockedFeature) : null;
  const activePlan = PLANS_CATALOG[currentPlanId];

  const handleChoosePlanDirect = async (planId: SubscriptionPlanId) => {
    try {
      await onSelectPlan(planId);
      onClose();
    } catch {
      onToast?.('No se pudo actualizar el plan en este momento. Intente nuevamente.');
    }
  };

  const handleGoToPayment = (planId: SubscriptionPlanId) => {
    setSelectedPlanForCheckout(planId);
    setActiveTab('pago');
  };

  const handleCopyText = async (cardKey: string, textToCopy: string, label: string) => {
    const ok = await safeCopyToClipboard(textToCopy);
    if (ok) {
      setCopiedCard(cardKey);
      onToast?.(`${label} copiado al portapapeles.`);
      setTimeout(() => setCopiedCard(null), 2200);
    } else {
      onToast?.(`No se pudo copiar automáticamente. Copie los datos manualmente.`);
    }
  };

  const handleSavePaymentConfig = () => {
    saveSubscriptionPaymentConfig(draftConfig);
    setPaymentConfig(draftConfig);
    setIsEditingConfig(false);
    onToast?.('Datos de cobro actualizados correctamente.');
  };

  const handleResetPaymentConfig = () => {
    const restored = resetSubscriptionPaymentConfig();
    setPaymentConfig(restored);
    setDraftConfig(restored);
    setIsEditingConfig(false);
    onToast?.('Datos de cobro restaurados a valores predeterminados.');
  };

  const buildReportObject = (): PaymentReportRecord => ({
    id: `pay_${Date.now()}`,
    planId: checkoutPlan.id,
    planName: checkoutPlan.name,
    amountUSD: checkoutPlan.priceUSD,
    amountVES: checkoutAmountVES,
    bcvRateUsed: safeRate,
    method: reportMethod,
    referenceNumber: referenceNumber.trim() || 'Por confirmar',
    paymentDate: paymentDate || new Date().toISOString().split('T')[0],
    customerName: customerName.trim() || activeCompanyName || 'Cliente Contabilidad Fácil',
    contactInfo: contactInfo.trim() || userEmail || 'Sin especificar',
    notes: reportNotes.trim() || undefined,
    createdAt: new Date().toISOString(),
  });

  const handleSavePaymentReport = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setReportError('');
    setReportSuccessMsg('');

    if (!referenceNumber.trim()) {
      setReportError('Ingrese el número de referencia o comprobante de pago.');
      return false;
    }
    if (!customerName.trim()) {
      setReportError('Ingrese el nombre del titular o empresa solicitante.');
      return false;
    }
    if (!contactInfo.trim()) {
      setReportError('Ingrese un número de WhatsApp o correo de contacto.');
      return false;
    }

    const record = buildReportObject();
    const updated = savePaymentReport(record);
    setPaymentReports(updated);
    setReportSuccessMsg(
      `Solicitud registrada (${record.planName} · Ref: ${record.referenceNumber}). Nuestro equipo verificará su pago y le enviará su código de licencia.`
    );
    onToast?.(`Pago reportado para Plan ${record.planName}.`);
    setReferenceNumber('');
    setReportNotes('');
    return true;
  };

  const sanitizedSupportPhone = (
    paymentConfig.whatsappSupportNumber || SALES_TELEGRAM_DIGITS
  ).replace(/[^\d]/g, '') || SALES_TELEGRAM_DIGITS;

  const formattedSupportPhone = sanitizedSupportPhone.startsWith('+')
    ? sanitizedSupportPhone
    : `+${sanitizedSupportPhone}`;

  const supportReportMessage = [
    '*REPORTE DE PAGO - CONTABILIDAD FÁCIL*',
    `• Plan seleccionado: ${checkoutPlan.name} ($${checkoutPlan.priceUSD.toFixed(2)}/mes)`,
    `• Equivalente Bs. (Tasa BCV ${formatBs(safeRate)}): Bs. ${formatBs(checkoutAmountVES)}`,
    `• Método de pago: ${METHOD_LABELS[reportMethod]}`,
    `• N° Referencia: ${referenceNumber.trim() || '(Adjunto en imagen)'}`,
    `• Fecha de pago: ${paymentDate}`,
    `• Nombre / Empresa: ${customerName.trim() || activeCompanyName || 'N/A'}`,
    `• Contacto: ${contactInfo.trim() || userEmail || 'N/A'}`,
    reportNotes.trim() ? `• Notas: ${reportNotes.trim()}` : '',
    '',
    'Adjunto comprobante para activación de licencia.',
  ]
    .filter(Boolean)
    .join('\n');

  const telegramDirectUrl = `https://t.me/+${sanitizedSupportPhone}?text=${encodeURIComponent(
    supportReportMessage
  )}`;
  const whatsappUrl = `https://wa.me/${sanitizedSupportPhone}?text=${encodeURIComponent(
    supportReportMessage
  )}`;

  const handleRegisterBeforeContact = (channelName: 'Telegram' | 'WhatsApp') => {
    if (referenceNumber.trim() && customerName.trim() && contactInfo.trim()) {
      const record = buildReportObject();
      const updated = savePaymentReport(record);
      setPaymentReports(updated);
      setReportSuccessMsg(
        `Solicitud registrada y lista para envío por ${channelName} (Ref: ${record.referenceNumber}).`
      );
      onToast?.(`Solicitud registrada para envío por ${channelName}.`);
    }
  };

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    setLicenseError('');
    setLicenseSuccess('');

    const result = validateLicenseCode(licenseInput);
    if (!result.valid) {
      setLicenseError(result.error);
      return;
    }

    const newLicense: ActiveLicenseRecord = {
      code: result.normalizedCode,
      planId: result.planId,
      activatedAt: new Date().toISOString(),
    };
    saveActiveLicense(newLicense);
    setActiveLicense(newLicense);
    await onSelectPlan(result.planId);
    const unlockedPlan = PLANS_CATALOG[result.planId];
    setLicenseSuccess(
      `¡Licencia ${result.normalizedCode} activada! Plan "${unlockedPlan.name}" desbloqueado inmediatamente.`
    );
    setLicenseInput('');
  };

  const handleClearLicense = () => {
    clearActiveLicense();
    setActiveLicense(null);
    setLicenseSuccess('');
    onToast?.('Registro de licencia local desvinculado.');
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Suscripción, Datos de Pago y Activación de Licencia"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden text-white flex flex-col max-h-[92dvh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#181724] border-b border-[#28273a] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-cpa text-base sm:text-lg font-bold text-[#f5de8f] truncate">
                Suscripción, Datos de Pago y Activación de Licencia
              </h3>
              <p className="text-xs text-gray-400 truncate">
                Plan activo: <strong className="text-white">{activePlan.name}</strong> · Tasa BCV
                vigente: <strong className="text-amber-300 font-mono-numbers">Bs. {formatBs(safeRate)}</strong>
                {activeLicense ? (
                  <span className="ml-2 text-emerald-300 font-mono-numbers">
                    · Licencia: {activeLicense.code}
                  </span>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 pt-3 bg-[#151420] border-b border-[#262538] flex flex-wrap gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('planes')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-b-2 ${
              activeTab === 'planes'
                ? 'bg-[#1c1b29] text-[#f5de8f] border-[#d4af37]'
                : 'text-gray-400 hover:text-white border-transparent'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Planes y Tarifas</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pago')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-b-2 ${
              activeTab === 'pago'
                ? 'bg-[#1c1b29] text-[#f5de8f] border-[#d4af37]'
                : 'text-gray-400 hover:text-white border-transparent'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Datos de Pago</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reportar')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-b-2 ${
              activeTab === 'reportar'
                ? 'bg-[#1c1b29] text-[#f5de8f] border-[#d4af37]'
                : 'text-gray-400 hover:text-white border-transparent'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Reportar Pago</span>
            {paymentReports.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#2a2414] text-[#f5de8f] border border-[#d4af37]/40 font-mono-numbers">
                {paymentReports.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('licencia')}
            className={`px-3.5 py-2 rounded-t-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-b-2 ${
              activeTab === 'licencia'
                ? 'bg-[#1c1b29] text-[#f5de8f] border-[#d4af37]'
                : 'text-gray-400 hover:text-white border-transparent'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Activar Licencia</span>
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Blocked Feature Banner */}
          {gateInfo && (
            <div className="p-4 rounded-xl bg-amber-950/35 border border-amber-500/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-amber-200">{gateInfo.title}</div>
                  <p className="text-xs text-gray-200 leading-relaxed">{gateInfo.message}</p>
                  <p className="text-[11px] text-gray-400">{gateInfo.featureDescription}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={SALES_TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Telegram ({SALES_TELEGRAM_PHONE})</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleGoToPayment(gateInfo.requiredPlan.id)}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg whitespace-nowrap cursor-pointer"
                >
                  <span>Suscribirse ({gateInfo.requiredPlan.name})</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('licencia')}
                  className="px-3 py-2 rounded-xl bg-[#222133] hover:bg-[#2d2b42] border border-[#3a3854] text-amber-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  Tengo Código
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: PLANES Y TARIFAS */}
          {activeTab === 'planes' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161622] border border-[#28273b] rounded-xl px-4 py-2.5 text-xs">
                <span className="text-gray-300">
                  Precios calculados automáticamente a la tasa BCV activa:{' '}
                  <strong className="text-[#f5de8f] font-mono-numbers">
                    1 USD = Bs. {formatBs(safeRate)}
                  </strong>
                  <span className="text-gray-500 mx-2">·</span>
                  <span className="text-sky-300">
                    Soporte y contratación directa por Telegram:{' '}
                    <a
                      href={SALES_TELEGRAM_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono-numbers font-bold underline hover:text-sky-200"
                    >
                      {SALES_TELEGRAM_PHONE}
                    </a>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('licencia')}
                  className="text-[#f5de8f] hover:underline font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>¿Ya tienes código de licencia? Actívalo aquí</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {PLANS_LIST.map((plan) => {
                  const isCurrent = plan.id === currentPlanId;
                  const isRecommendedUpgrade =
                    gateInfo && gateInfo.requiredPlan.id === plan.id && !isCurrent;
                  const isDowngrade = PLAN_ORDER[plan.id] < PLAN_ORDER[currentPlanId];
                  const equivalentVES = plan.priceUSD * safeRate;

                  return (
                    <div
                      key={plan.id}
                      className={`rounded-xl p-4 flex flex-col justify-between border transition-colors ${
                        isCurrent
                          ? 'bg-[#1c1a12] border-[#d4af37]'
                          : isRecommendedUpgrade
                          ? 'bg-[#181726] border-amber-400/80'
                          : 'bg-[#161622] border-[#29283c]'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className={`text-base font-bold ${plan.accentTextClass}`}>
                              {plan.name}
                            </h4>
                            <p className="text-[11px] text-gray-400 mt-0.5">{plan.audience}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-sm font-mono-numbers font-bold text-white block whitespace-nowrap">
                              {plan.priceLabel}
                            </span>
                            <span className="text-[11px] font-mono-numbers text-amber-300 block whitespace-nowrap">
                              Bs. {formatBs(equivalentVES)}
                            </span>
                          </div>
                        </div>

                        <div className="text-[11px] text-gray-300 leading-relaxed border-t border-[#262538] pt-2.5">
                          {plan.summary}
                        </div>

                        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-200 font-mono-numbers">
                          <Building2 className="w-3.5 h-3.5 text-[#d4af37] shrink-0" />
                          <span>{plan.maxCompaniesLabel}</span>
                        </div>

                        <ul className="space-y-1.5 pt-1 text-[11px] text-gray-300">
                          {plan.highlights.map((item) => (
                            <li key={item} className="flex items-start gap-2">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="pt-4 mt-4 border-t border-[#262538] space-y-2">
                        <button
                          type="button"
                          onClick={() => handleGoToPayment(plan.id)}
                          className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold shadow transition-all cursor-pointer whitespace-nowrap"
                        >
                          {isCurrent ? 'Renovar / Ver Datos de Pago' : `Contratar ${plan.name}`}
                        </button>

                        <a
                          href={`https://t.me/+${sanitizedSupportPhone}?text=${encodeURIComponent(
                            `Hola, quiero información o contratar el plan ${plan.name} (${plan.priceLabel}) de Contabilidad Fácil.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1.5 px-3 rounded-xl bg-sky-950/60 hover:bg-sky-900/70 border border-sky-500/40 text-sky-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" />
                          <span>Consultar por Telegram ({formattedSupportPhone})</span>
                        </a>

                        {isCurrent ? (
                          <div className="w-full py-1.5 px-3 rounded-xl bg-[#2a2312] border border-[#d4af37]/60 text-[#f5de8f] text-[11px] font-bold text-center">
                            Plan Activo en Sesión
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleChoosePlanDirect(plan.id)}
                            className="w-full py-1.5 px-3 rounded-xl bg-[#201f30] hover:bg-[#2a2940] text-gray-300 border border-[#34324c] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                          >
                            {isDowngrade ? `Probar vista ${plan.name}` : `Activar Prueba ${plan.name}`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-gray-400 text-center">
                En <strong className="text-[#f5de8f]">Modo Demo</strong> todos los módulos permanecen abiertos para que explores libremente. Para activar una licencia en tu negocio real, contáctanos por Telegram al{' '}
                <a
                  href={SALES_TELEGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sky-300 font-mono-numbers font-bold underline hover:text-sky-200"
                >
                  {SALES_TELEGRAM_PHONE}
                </a>.
              </p>
            </div>
          )}

          {/* TAB 2: DATOS DE PAGO CONFIGURABLES */}
          {activeTab === 'pago' && (
            <div className="space-y-4">
              {/* Plan selector summary bar */}
              <div className="p-4 rounded-xl bg-[#181725] border border-[#d4af37]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#f5de8f] uppercase tracking-wider">
                    Plan Seleccionado para Pago
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {PLANS_LIST.map((p) => {
                      const active = p.id === selectedPlanForCheckout;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setSelectedPlanForCheckout(p.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#d4af37] text-black border-[#d4af37]'
                              : 'bg-[#12121b] text-gray-300 border-[#2e2d42] hover:border-[#d4af37]/50'
                          }`}
                        >
                          {p.name} (${p.priceUSD.toFixed(2)})
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="px-3.5 py-2 rounded-xl bg-[#111119] border border-[#2a293c] text-right">
                    <div className="text-[10px] text-gray-400 uppercase">Total a Transferir</div>
                    <div className="text-sm font-bold font-mono-numbers text-white">
                      ${checkoutPlan.priceUSD.toFixed(2)} USD{' '}
                      <span className="text-amber-300">/ Bs. {formatBs(checkoutAmountVES)}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (isEditingConfig) {
                        setDraftConfig(paymentConfig);
                      }
                      setIsEditingConfig(!isEditingConfig);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#212032] hover:bg-[#2d2b44] border border-[#3a3854] text-xs font-semibold text-amber-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{isEditingConfig ? 'Cancelar Edición' : 'Editar datos de cobro'}</span>
                  </button>
                </div>
              </div>

              {isEditingConfig ? (
                <SubscriptionPaymentSettingsPanel
                  config={draftConfig}
                  onChange={setDraftConfig}
                  onSave={handleSavePaymentConfig}
                  onReset={handleResetPaymentConfig}
                  onCancel={() => {
                    setDraftConfig(paymentConfig);
                    setIsEditingConfig(false);
                  }}
                  onToast={onToast}
                  showSaveActions={true}
                />
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Card 1: Pago Móvil */}
                    <div className="rounded-xl bg-[#161622] border border-sky-500/40 p-4 flex flex-col justify-between space-y-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sky-300 font-bold text-sm">
                            <Smartphone className="w-4 h-4" />
                            <span>Pago Móvil (Bs.)</span>
                          </div>
                          <span className="text-[10px] font-mono-numbers bg-sky-950/80 text-sky-200 border border-sky-500/40 px-2 py-0.5 rounded">
                            Bs. {formatBs(checkoutAmountVES)}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs border-t border-[#262538] pt-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Banco:</span>
                            <span className="text-white font-semibold text-right">
                              {paymentConfig.pagoMovil.bankName}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Cédula / RIF:</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-white font-mono-numbers font-semibold">
                                {paymentConfig.pagoMovil.documentId}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('pm_rif', paymentConfig.pagoMovil.documentId, 'Cédula / RIF Pago Móvil')
                                }
                                title="Copiar Cédula/RIF"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-sky-300 cursor-pointer"
                              >
                                {copiedCard === 'pm_rif' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Teléfono:</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-amber-300 font-mono-numbers font-bold">
                                {paymentConfig.pagoMovil.phone}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('pm_phone', paymentConfig.pagoMovil.phone, 'Teléfono Pago Móvil')
                                }
                                title="Copiar Teléfono"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-amber-300 cursor-pointer"
                              >
                                {copiedCard === 'pm_phone' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Titular:</span>
                            <span className="text-gray-200 text-right">
                              {paymentConfig.pagoMovil.holderName}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'pago_movil',
                            `Pago Móvil - ${paymentConfig.pagoMovil.bankName}\nC.I./RIF: ${paymentConfig.pagoMovil.documentId}\nTeléfono: ${paymentConfig.pagoMovil.phone}\nTitular: ${paymentConfig.pagoMovil.holderName}\nMonto: Bs. ${formatBs(checkoutAmountVES)}`,
                            'Datos Pago Móvil'
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl bg-sky-950/60 hover:bg-sky-900/70 border border-sky-500/50 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedCard === 'pago_movil' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Datos Copiados</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Pago Móvil</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Card 2: Transferencia Bancaria Nacional */}
                    <div className="rounded-xl bg-[#161622] border border-[#d4af37]/50 p-4 flex flex-col justify-between space-y-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-[#f5de8f] font-bold text-sm">
                            <Landmark className="w-4 h-4 text-[#d4af37]" />
                            <span>Transferencia Bancaria (Bs.)</span>
                          </div>
                          <span className="text-[10px] font-mono-numbers bg-[#2a2210] text-[#f5de8f] border border-[#d4af37]/40 px-2 py-0.5 rounded">
                            Bs. {formatBs(checkoutAmountVES)}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs border-t border-[#262538] pt-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Banco:</span>
                            <span className="text-white font-semibold text-right">
                              {paymentConfig.bankTransfer.bankName}
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-gray-400">Número de Cuenta:</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('tb_acc', paymentConfig.bankTransfer.accountNumber, 'Número de Cuenta')
                                }
                                title="Copiar N° de Cuenta"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-amber-300 cursor-pointer"
                              >
                                {copiedCard === 'tb_acc' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                            <span className="text-amber-300 font-mono-numbers font-bold text-[11px] break-all block">
                              {paymentConfig.bankTransfer.accountNumber}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Tipo:</span>
                            <span className="text-white font-semibold">
                              {paymentConfig.bankTransfer.accountType}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-gray-400">Titular / RIF:</span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-gray-200 text-right">
                                {paymentConfig.bankTransfer.holderName} ({paymentConfig.bankTransfer.documentId})
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('tb_rif', paymentConfig.bankTransfer.documentId, 'Cédula / RIF Bancario')
                                }
                                title="Copiar Cédula/RIF"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-amber-200 cursor-pointer shrink-0"
                              >
                                {copiedCard === 'tb_rif' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'transferencia',
                            `Transferencia Bancaria - ${paymentConfig.bankTransfer.bankName}\nCuenta (${paymentConfig.bankTransfer.accountType}): ${paymentConfig.bankTransfer.accountNumber}\nTitular: ${paymentConfig.bankTransfer.holderName}\nC.I./RIF: ${paymentConfig.bankTransfer.documentId}\nMonto: Bs. ${formatBs(checkoutAmountVES)}`,
                            'Transferencia Bancaria'
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl bg-[#262010] hover:bg-[#362d16] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedCard === 'transferencia' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span className="text-emerald-300">Datos Copiados</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Transferencia</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Card 3: Pagos en Divisas */}
                    <div className="rounded-xl bg-[#161622] border border-emerald-500/40 p-4 flex flex-col justify-between space-y-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                            <DollarSign className="w-4 h-4" />
                            <span>Pagos en Divisas (USD)</span>
                          </div>
                          <span className="text-[10px] font-mono-numbers bg-emerald-950/80 text-emerald-200 border border-emerald-500/40 px-2 py-0.5 rounded">
                            ${checkoutPlan.priceUSD.toFixed(2)}
                          </span>
                        </div>

                        <div className="space-y-2 text-xs border-t border-[#262538] pt-2.5">
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-gray-400">Zelle (Correo / Titular):</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('fx_zelle', paymentConfig.foreignCurrency.zelleEmail, 'Correo Zelle')
                                }
                                title="Copiar Correo Zelle"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-emerald-300 cursor-pointer"
                              >
                                {copiedCard === 'fx_zelle' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                            <span className="text-white font-semibold break-all block">
                              {paymentConfig.foreignCurrency.zelleEmail}
                            </span>
                            <span className="text-[11px] text-gray-300 block">
                              Titular: {paymentConfig.foreignCurrency.zelleHolder}
                            </span>
                          </div>
                          <div>
                            <div className="flex items-center justify-between">
                              <span className="text-gray-400">Binance Pay (ID / Correo):</span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText('fx_binance', paymentConfig.foreignCurrency.binanceIdOrEmail, 'Binance Pay')
                                }
                                title="Copiar Binance Pay"
                                className="p-1 rounded bg-[#212034] hover:bg-[#2c2b44] text-emerald-300 cursor-pointer"
                              >
                                {copiedCard === 'fx_binance' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              </button>
                            </div>
                            <span className="text-emerald-300 font-semibold break-all block">
                              {paymentConfig.foreignCurrency.binanceIdOrEmail}
                            </span>
                          </div>
                          <div>
                            <span className="text-gray-400 block">Efectivo USD:</span>
                            <span className="text-[11px] text-gray-300">
                              {paymentConfig.foreignCurrency.cashNotes}
                            </span>
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'divisas',
                            `Pagos en Divisas ($${checkoutPlan.priceUSD.toFixed(2)} USD)\nZelle: ${paymentConfig.foreignCurrency.zelleEmail} (${paymentConfig.foreignCurrency.zelleHolder})\nBinance Pay: ${paymentConfig.foreignCurrency.binanceIdOrEmail}\nEfectivo: ${paymentConfig.foreignCurrency.cashNotes}`,
                            'Pagos en Divisas'
                          )
                        }
                        className="w-full py-2 px-3 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedCard === 'divisas' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Datos Copiados</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Divisas</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Telegram & WhatsApp Support Bar for Payment Reporting */}
                  <div className="p-3.5 rounded-xl bg-[#151520] border border-sky-500/35 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <Send className="w-4 h-4 text-sky-400 shrink-0" />
                      <div>
                        <span className="text-gray-300 font-semibold">
                          Contacto directo Telegram / Soporte para Reporte de Pago:{' '}
                        </span>
                        <strong className="text-sky-300 font-mono-numbers">
                          {formattedSupportPhone}
                        </strong>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`https://t.me/+${sanitizedSupportPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Abrir Telegram</span>
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            'wa_contact',
                            formattedSupportPhone,
                            'Número Telegram / Soporte'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#1d2336] hover:bg-[#283049] border border-sky-500/40 text-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedCard === 'wa_contact' ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar Número</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-gray-400">
                  Luego de transferir o realizar el pago, registre su referencia para recibir su
                  código de licencia.
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('reportar')}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow cursor-pointer"
                >
                  <span>Ir a Reportar Pago</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: REPORTAR PAGO */}
          {activeTab === 'reportar' && (
            <div className="space-y-5">
              <form
                onSubmit={handleSavePaymentReport}
                className="p-4 sm:p-5 rounded-xl bg-[#161622] border border-[#2c2b40] space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#28273b] pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#f5de8f]">
                      Reportar Pago y Solicitar Activación
                    </h4>
                    <p className="text-[11px] text-gray-400">
                      Complete los datos de su operación para validar el pago y emitir su licencia.
                    </p>
                  </div>
                  <div className="text-right font-mono-numbers">
                    <span className="text-white font-bold block">
                      ${checkoutPlan.priceUSD.toFixed(2)} USD
                    </span>
                    <span className="text-amber-300 text-[11px]">
                      Bs. {formatBs(checkoutAmountVES)} (Tasa {formatBs(safeRate)})
                    </span>
                  </div>
                </div>

                {reportError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/60 text-red-200">
                    {reportError}
                  </div>
                )}

                {reportSuccessMsg && (
                  <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/60 text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{reportSuccessMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      Plan Elegido
                    </label>
                    <select
                      value={selectedPlanForCheckout}
                      onChange={(e) =>
                        setSelectedPlanForCheckout(e.target.value as SubscriptionPlanId)
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      {PLANS_LIST.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — ${p.priceUSD.toFixed(2)}/mes (Bs. {formatBs(p.priceUSD * safeRate)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      Método de Pago
                    </label>
                    <select
                      value={reportMethod}
                      onChange={(e) =>
                        setReportMethod(e.target.value as SubscriptionPaymentMethodType)
                      }
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white focus:outline-none focus:border-[#d4af37]"
                    >
                      <option value="pago_movil">Pago Móvil (Bs.)</option>
                      <option value="transferencia_ves">Transferencia Bancaria (Bs.)</option>
                      <option value="zelle">Zelle (USD)</option>
                      <option value="binance_pay">Binance Pay (USDT)</option>
                      <option value="efectivo_usd">Efectivo en Divisas (USD)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      Número de Referencia
                    </label>
                    <input
                      type="text"
                      value={referenceNumber}
                      onChange={(e) => setReferenceNumber(e.target.value)}
                      placeholder="Ej. 00491827 o Confirmación Zelle"
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white font-mono-numbers placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      Fecha del Pago
                    </label>
                    <input
                      type="date"
                      value={paymentDate}
                      onChange={(e) => setPaymentDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      Nombre / Empresa
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Ej. Inversiones El Ávila, C.A."
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                      WhatsApp o Correo de Contacto
                    </label>
                    <input
                      type="text"
                      value={contactInfo}
                      onChange={(e) => setContactInfo(e.target.value)}
                      placeholder="Ej. 0414-123.45.67 o correo@empresa.com"
                      className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-gray-300 mb-1">
                    Observaciones adicionales (opcional)
                  </label>
                  <input
                    type="text"
                    value={reportNotes}
                    onChange={(e) => setReportNotes(e.target.value)}
                    placeholder="Banco emisor, RIF para facturación o detalle de entrega"
                    className="w-full px-3 py-2 rounded-xl bg-[#0e0e16] border border-[#323149] text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-[#28273b]">
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-[#252438] hover:bg-[#312f4a] border border-[#3d3b5c] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#d4af37]" />
                    <span>Registrar Solicitud</span>
                  </button>

                  <a
                    href={telegramDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleRegisterBeforeContact('Telegram')}
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center gap-1.5 shadow-lg transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>Enviar por Telegram ({formattedSupportPhone})</span>
                  </a>

                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleRegisterBeforeContact('WhatsApp')}
                    className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-bold flex items-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Enviar por WhatsApp</span>
                  </a>
                </div>
              </form>

              {/* Submitted Payment Reports History */}
              {paymentReports.length > 0 && (
                <div className="p-4 rounded-xl bg-[#14141e] border border-[#28273b] space-y-2.5 text-xs">
                  <h5 className="font-bold text-gray-200">
                    Solicitudes de Pago Registradas ({paymentReports.length})
                  </h5>
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {paymentReports.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-2.5 rounded-lg bg-[#101018] border border-[#252438] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-[#f5de8f]">{rep.planName}</span>
                          <span className="text-gray-400 mx-1.5">•</span>
                          <span className="text-white">{METHOD_LABELS[rep.method]}</span>
                          <span className="text-gray-400 mx-1.5">•</span>
                          <span className="font-mono-numbers text-amber-300">
                            Ref: {rep.referenceNumber}
                          </span>
                          <div className="text-[11px] text-gray-400 mt-0.5">
                            {rep.customerName} · {rep.contactInfo} · Fecha: {rep.paymentDate}
                          </div>
                        </div>
                        <div className="text-right font-mono-numbers">
                          <div className="text-white font-bold">${rep.amountUSD.toFixed(2)}</div>
                          <div className="text-[11px] text-gray-400">
                            Bs. {formatBs(rep.amountVES)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: ACTIVAR LICENCIA */}
          {activeTab === 'licencia' && (
            <div className="space-y-4">
              <form
                onSubmit={handleActivateLicense}
                className="p-5 rounded-xl bg-[#161622] border border-[#d4af37]/40 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="p-2.5 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#f5de8f]">
                      Ingresar Código de Licencia
                    </h4>
                    <p className="text-xs text-gray-300 mt-0.5 leading-relaxed">
                      Introduzca el código de activación suministrado tras confirmar su pago para
                      desbloquear inmediatamente las funciones de su plan en esta sesión.
                    </p>
                  </div>
                </div>

                {licenseError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/60 text-xs text-red-200">
                    {licenseError}
                  </div>
                )}

                {licenseSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/60 text-xs text-emerald-200 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{licenseSuccess}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={licenseInput}
                    onChange={(e) => setLicenseInput(e.target.value.toUpperCase())}
                    placeholder="Ej. CF-PRO-2026A1"
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#0d0d14] border border-[#393752] focus:border-[#d4af37] text-sm font-mono-numbers tracking-wider text-white placeholder-gray-500 focus:outline-none uppercase"
                  />
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    Activar Licencia
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 text-[11px]">
                  <div className="p-3 rounded-xl bg-[#11111a] border border-sky-500/30 space-y-1">
                    <div className="font-bold text-sky-300 font-mono-numbers">CF-EMP-...</div>
                    <div className="text-gray-300">
                      Desbloquea el plan <strong className="text-white">{PLANS_CATALOG.emprendedor.name}</strong>{' '}
                      <span className="font-mono-numbers text-sky-200">({PLANS_CATALOG.emprendedor.priceLabel})</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#11111a] border border-[#d4af37]/40 space-y-1">
                    <div className="font-bold text-[#f5de8f] font-mono-numbers">CF-PRO-...</div>
                    <div className="text-gray-300">
                      Desbloquea el plan <strong className="text-white">{PLANS_CATALOG.empresa_pro.name}</strong>{' '}
                      <span className="font-mono-numbers text-[#f5de8f]">({PLANS_CATALOG.empresa_pro.priceLabel})</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#11111a] border border-emerald-500/35 space-y-1">
                    <div className="font-bold text-emerald-300 font-mono-numbers">CF-FIRMA-...</div>
                    <div className="text-gray-300">
                      Desbloquea el plan <strong className="text-white">{PLANS_CATALOG.firma_contable.name}</strong>{' '}
                      <span className="font-mono-numbers text-emerald-200">({PLANS_CATALOG.firma_contable.priceLabel})</span>
                    </div>
                  </div>
                </div>
              </form>

              {activeLicense && (
                <div className="p-4 rounded-xl bg-[#122019] border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <div className="text-emerald-300 font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Licencia Activa Registrada</span>
                    </div>
                    <div className="text-gray-200 font-mono-numbers">
                      Código: <strong>{activeLicense.code}</strong> · Plan:{' '}
                      <strong>{PLANS_CATALOG[activeLicense.planId]?.name}</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearLicense}
                    className="px-3 py-1.5 rounded-lg bg-[#1d2c25] hover:bg-red-950/60 border border-emerald-500/30 hover:border-red-500/40 text-gray-300 hover:text-red-200 text-[11px] font-semibold cursor-pointer"
                  >
                    Desvincular Código
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
