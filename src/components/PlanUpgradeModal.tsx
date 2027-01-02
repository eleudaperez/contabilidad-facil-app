/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Edit3,
  KeyRound,
  Lock,
  MessageCircle,
  Send,
  ShieldCheck,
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
  /** Solo true en Modo Demo: permite alternar planes sin código de licencia. En producción debe ser false. */
  allowPlanPreview?: boolean;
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

const toRoundedMoney = (val: number): number =>
  Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;

export const PlanUpgradeModal: React.FC<Props> = ({
  isOpen,
  currentPlanId,
  bcvRate,
  blockedFeature = null,
  initialTab = 'planes',
  activeCompanyName = '',
  userName = '',
  userEmail = '',
  allowPlanPreview = false,
  onClose,
  onSelectPlan,
  onToast,
}) => {
  const safeRate = Number.isFinite(bcvRate) && bcvRate > 0 ? bcvRate : 1;
  const [activeTab, setActiveTab] = useState<SubscriptionModalTab>(initialTab);
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] =
    useState<SubscriptionPlanId>('empresa_pro');

  const [paymentConfig, setPaymentConfig] = useState<SubscriptionPaymentConfig>(() =>
    getSubscriptionPaymentConfig()
  );
  const [draftConfig, setDraftConfig] = useState<SubscriptionPaymentConfig>(() =>
    getSubscriptionPaymentConfig()
  );
  const [isEditingConfig, setIsEditingConfig] = useState(false);
  const [copiedCard, setCopiedCard] = useState<string | null>(null);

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

  const [licenseInput, setLicenseInput] = useState('');
  const [licenseError, setLicenseError] = useState('');
  const [licenseSuccess, setLicenseSuccess] = useState('');
  const [activeLicense, setActiveLicense] = useState<ActiveLicenseRecord | null>(() =>
    getActiveLicense()
  );

  const initializedForOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      initializedForOpenRef.current = false;
      return;
    }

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

    if (!initializedForOpenRef.current) {
      initializedForOpenRef.current = true;
      const defaultCustomer =
        activeCompanyName && userName
          ? `${userName} (${activeCompanyName})`
          : activeCompanyName || userName || '';
      setCustomerName((prev) => prev || defaultCustomer);
      setContactInfo((prev) => prev || userEmail || '');
    }
  }, [isOpen, initialTab, blockedFeature, currentPlanId, activeCompanyName, userName, userEmail]);

  const checkoutPlan = PLANS_CATALOG[selectedPlanForCheckout] ?? PLANS_CATALOG.empresa_pro;
  const checkoutAmountVES = useMemo(
    () => toRoundedMoney(checkoutPlan.priceUSD * safeRate),
    [checkoutPlan.priceUSD, safeRate]
  );

  if (!isOpen) return null;

  const gateInfo = blockedFeature ? getPlanGateMessage(currentPlanId, blockedFeature) : null;
  const activePlan = PLANS_CATALOG[currentPlanId] ?? PLANS_CATALOG.emprendedor;

  const handleChoosePlanDirect = async (planId: SubscriptionPlanId) => {
    if (!allowPlanPreview) return;
    try {
      await onSelectPlan(planId);
      onClose();
    } catch {
      onToast?.('No se pudo actualizar la vista previa del plan. Intente nuevamente.');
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
      onToast?.('No se pudo copiar automáticamente. Copie los datos manualmente.');
    }
  };

  const handleSavePaymentConfig = () => {
    saveSubscriptionPaymentConfig(draftConfig);
    setPaymentConfig(draftConfig);
    setIsEditingConfig(false);
    onToast?.('Configuración de soporte y cobro actualizada.');
  };

  const handleResetPaymentConfig = () => {
    const restored = resetSubscriptionPaymentConfig();
    setPaymentConfig(restored);
    setDraftConfig(restored);
    setIsEditingConfig(false);
    onToast?.('Configuración restaurada a valores predeterminados.');
  };

  const buildReportObject = (): PaymentReportRecord => ({
    id: `pay_${Date.now()}`,
    planId: checkoutPlan.id,
    planName: checkoutPlan.name,
    amountUSD: toRoundedMoney(checkoutPlan.priceUSD),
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
      setReportError('Ingrese un usuario de Telegram, WhatsApp o correo.');
      return false;
    }

    const record = buildReportObject();
    const updated = savePaymentReport(record);
    setPaymentReports(updated);
    setReportSuccessMsg(
      `Solicitud registrada (${record.planName} · Ref: ${record.referenceNumber}). Envíe el comprobante por Telegram para activar su licencia.`
    );
    onToast?.(`Pago reportado para Plan ${record.planName}.`);
    setReferenceNumber('');
    setReportNotes('');
    return true;
  };

  const sanitizedSupportPhone =
    (paymentConfig.whatsappSupportNumber || SALES_TELEGRAM_DIGITS).replace(/[^\d]/g, '') ||
    SALES_TELEGRAM_DIGITS;

  const formattedSupportPhone = sanitizedSupportPhone.startsWith('+')
    ? sanitizedSupportPhone
    : `+${sanitizedSupportPhone}`;

  const supportRequestMessage = [
    '*SOLICITUD DE PLAN Y DATOS DE PAGO - CONTABILIDAD FÁCIL*',
    `• Plan seleccionado: ${checkoutPlan.name} ($${checkoutPlan.priceUSD.toFixed(2)}/mes)`,
    `• Equivalente Bs. (Tasa BCV ${formatBs(safeRate)}): Bs. ${formatBs(checkoutAmountVES)}`,
    `• Método preferido: ${METHOD_LABELS[reportMethod]}`,
    referenceNumber.trim() ? `• N° Referencia: ${referenceNumber.trim()}` : '',
    `• Fecha: ${paymentDate}`,
    `• Nombre / Empresa: ${customerName.trim() || activeCompanyName || 'N/A'}`,
    `• Contacto: ${contactInfo.trim() || userEmail || 'N/A'}`,
    reportNotes.trim() ? `• Notas: ${reportNotes.trim()}` : '',
    '',
    'Solicito los datos vigentes verificados para realizar el pago y activar mi licencia.',
  ]
    .filter(Boolean)
    .join('\n');

  const telegramSeparator = SALES_TELEGRAM_URL.includes('?') ? '&' : '?';
  const telegramDirectUrl = `${SALES_TELEGRAM_URL}${telegramSeparator}text=${encodeURIComponent(
    supportRequestMessage
  )}`;
  const whatsappUrl = `https://wa.me/${sanitizedSupportPhone}?text=${encodeURIComponent(
    supportRequestMessage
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
      aria-label="Suscripción, Coordinación por Telegram y Activación de Licencia"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden text-white flex flex-col max-h-[92dvh]">
        <div className="px-5 py-4 bg-[#181724] border-b border-[#28273a] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-cpa text-base sm:text-lg font-bold text-[#f5de8f] truncate">
                Suscripción, Coordinación por Telegram y Licencia
              </h3>
              <p className="text-xs text-gray-400 truncate">
                Plan activo: <strong className="text-white">{activePlan.name}</strong> · Tasa BCV
                vigente:{' '}
                <strong className="text-amber-300 font-mono-numbers">
                  Bs. {formatBs(safeRate)}
                </strong>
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

        <div className="px-5 pt-3 bg-[#151420] border-b border-[#262538] flex flex-wrap gap-1.5 shrink-0">
          {(
            [
              ['planes', 'Planes y Tarifas', Sparkles],
              ['pago', 'Datos de Pago', CreditCard],
              ['reportar', 'Reportar Pago', Send],
              ['licencia', 'Activar Licencia', KeyRound],
            ] as const
          ).map(([tabKey, label, Icon]) => (
            <button
              key={tabKey}
              type="button"
              onClick={() => setActiveTab(tabKey)}
              className={`px-3.5 py-2 rounded-t-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer border-b-2 ${
                activeTab === tabKey
                  ? 'bg-[#1c1b29] text-[#f5de8f] border-[#d4af37]'
                  : 'text-gray-400 hover:text-white border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              {tabKey === 'reportar' && paymentReports.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-[#2a2414] text-[#f5de8f] border border-[#d4af37]/40 font-mono-numbers">
                  {paymentReports.length}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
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
                  <span>Solicitar {gateInfo.requiredPlan.name}</span>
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

          {activeTab === 'planes' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#161622] border border-[#28273b] rounded-xl px-4 py-2.5 text-xs">
                <span className="text-gray-300">
                  Todos los planes están abiertos a emprendedores · Tasa BCV:{' '}
                  <strong className="text-[#f5de8f] font-mono-numbers">
                    1 USD = Bs. {formatBs(safeRate)}
                  </strong>
                  <span className="text-gray-500 mx-2">·</span>
                  <span className="text-sky-300">
                    Contratación directa por Telegram:{' '}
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
                  <span>¿Ya tienes código? Actívalo aquí</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                {PLANS_LIST.map((plan) => {
                  const isCurrent = plan.id === currentPlanId;
                  const isRecommendedUpgrade =
                    gateInfo && gateInfo.requiredPlan.id === plan.id && !isCurrent;
                  const isDowngrade = PLAN_ORDER[plan.id] < PLAN_ORDER[currentPlanId];
                  const equivalentVES = toRoundedMoney(plan.priceUSD * safeRate);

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
                          {isCurrent ? 'Coordinar Renovación' : `Solicitar ${plan.name}`}
                        </button>

                        <a
                          href={`${SALES_TELEGRAM_URL}${telegramSeparator}text=${encodeURIComponent(
                            `Hola, quiero información o contratar el plan ${plan.name} (${plan.priceLabel}) de Contabilidad Fácil.`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-1.5 px-3 rounded-xl bg-sky-950/60 hover:bg-sky-900/70 border border-sky-500/40 text-sky-200 text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" />
                          <span>Telegram ({SALES_TELEGRAM_PHONE})</span>
                        </a>

                        {isCurrent ? (
                          <div className="w-full py-1.5 px-3 rounded-xl bg-[#2a2312] border border-[#d4af37]/60 text-[#f5de8f] text-[11px] font-bold text-center">
                            Plan Activo en Sesión
                          </div>
                        ) : allowPlanPreview ? (
                          <button
                            type="button"
                            onClick={() => void handleChoosePlanDirect(plan.id)}
                            className="w-full py-1.5 px-3 rounded-xl bg-[#201f30] hover:bg-[#2a2940] text-gray-300 border border-[#34324c] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                          >
                            {isDowngrade ? `Probar vista ${plan.name}` : `Activar Prueba ${plan.name}`}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveTab('licencia')}
                            className="w-full py-1.5 px-3 rounded-xl bg-[#1a1927] hover:bg-[#232236] text-amber-200 border border-[#34324c] text-[11px] font-semibold transition-all cursor-pointer whitespace-nowrap"
                          >
                            Requiere Licencia ({plan.name})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'pago' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#181725] border border-[#d4af37]/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold text-[#f5de8f] uppercase tracking-wider">
                    Plan Seleccionado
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
                    <div className="text-[10px] text-gray-400 uppercase">Referencia</div>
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
                    <span>{isEditingConfig ? 'Cancelar Edición' : 'Ajustes de Soporte'}</span>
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
                <div className="rounded-2xl bg-[#161622] border border-sky-500/40 p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 text-sky-300 font-bold text-sm">
                        <Send className="w-4 h-4" />
                        <span>Datos de Pago Entregados y Verificados por Telegram</span>
                      </div>
                      <p className="text-xs text-gray-300 leading-relaxed max-w-2xl">
                        Para evitar confusiones de razón social, RIF o cuentas desactualizadas,
                        no mostramos cuentas bancarias fijas en el código. Solicita los datos
                        vigentes por Telegram, envía tu comprobante y recibe tu código de
                        licencia.
                      </p>
                    </div>
                    <span className="text-[11px] font-mono-numbers px-2.5 py-1 rounded-lg bg-sky-950/70 border border-sky-500/40 text-sky-200 shrink-0">
                      Canal: {SALES_TELEGRAM_PHONE}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <a
                      href={telegramDirectUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => handleRegisterBeforeContact('Telegram')}
                      className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow"
                    >
                      <Send className="w-4 h-4" />
                      <span>Pedir Datos de Pago en Telegram</span>
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyText(
                          'telegram_request',
                          supportRequestMessage,
                          'Mensaje de solicitud'
                        )
                      }
                      className="px-3.5 py-2.5 rounded-xl bg-[#222133] hover:bg-[#2c2b42] border border-[#3a3854] text-gray-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedCard === 'telegram_request' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>Copiar Solicitud</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveTab('reportar')}
                      className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Ya Pagué · Reportar Referencia</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="text-[11px] text-gray-400 pt-2 border-t border-[#262538]">
                    Soporte alterno configurado:{' '}
                    <strong className="text-gray-200">{formattedSupportPhone}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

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
                      Registra tu referencia y envíala por Telegram para recibir tu código.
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
                          {p.name} — ${p.priceUSD.toFixed(2)}/mes (Bs.{' '}
                          {formatBs(toRoundedMoney(p.priceUSD * safeRate))})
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
                      {Object.entries(METHOD_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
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
                      placeholder="Ej. 00491827 o Confirmación"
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
