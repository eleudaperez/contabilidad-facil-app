/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Bell,
  Mail,
  Smartphone,
  Sliders,
  DollarSign,
  Calendar,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Package,
  Landmark,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Send,
  HelpCircle,
  RefreshCw,
  Sparkles,
  Info,
  Check,
  X,
  Globe,
} from 'lucide-react';
import {
  Company,
  NotificationSettings,
  NotificationChannel,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '../types/accounting';
import { WebNotificationService } from '../services/WebNotificationService';

interface Props {
  company: Company;
  bcvRate: number;
  onUpdateSettings: (newSettings: NotificationSettings) => void;
  showSaveButton?: boolean;
}

export const NotificationSettingsControlPanel: React.FC<Props> = ({
  company,
  bcvRate,
  onUpdateSettings,
  showSaveButton = true,
}) => {
  const [settings, setSettings] = useState<NotificationSettings>(() => {
    return company.notificationSettings
      ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...company.notificationSettings }
      : { ...DEFAULT_NOTIFICATION_SETTINGS };
  });

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showTestEmailModal, setShowTestEmailModal] = useState(false);
  const [testEmailSentToast, setTestEmailSentToast] = useState<string | null>(null);

  // Service Worker and Web Push notification state
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => WebNotificationService.getPermissionStatus());
  const [isEnablingPush, setIsEnablingPush] = useState(false);
  const [isTestingPush, setIsTestingPush] = useState(false);
  const [swStatusMessage, setSwStatusMessage] = useState<string | null>(null);

  const handleEnablePushNotifications = async () => {
    setIsEnablingPush(true);
    try {
      const perm = await WebNotificationService.requestPermission();
      setNotificationPermission(perm);
      if (perm === 'granted') {
        await WebNotificationService.subscribeToPush();
        setSwStatusMessage(
          '¡Notificaciones en segundo plano activadas! El Service Worker enviará alertas aun con la pestaña cerrada.'
        );
      } else {
        setSwStatusMessage('Permiso no concedido. Verifique la configuración de permisos de su navegador.');
      }
    } catch {
      setSwStatusMessage('Error al solicitar permiso en el navegador.');
    } finally {
      setIsEnablingPush(false);
      setTimeout(() => setSwStatusMessage(null), 5000);
    }
  };

  const handleTestServiceWorkerPush = async () => {
    setIsTestingPush(true);
    const sent = await WebNotificationService.sendTestNotification(company.name);
    setIsTestingPush(false);
    if (sent) {
      setSwStatusMessage('¡Alerta de prueba emitida exitosamente por el Service Worker!');
    } else {
      setSwStatusMessage('No se pudo emitir la alerta. Primero autorice las notificaciones en el navegador.');
    }
    setTimeout(() => setSwStatusMessage(null), 5000);
  };

  // RIF terminal calculation for VAT calendar preview
  const rifDigitsOnly = company.rif.replace(/\D/g, '');
  const lastDigit = rifDigitsOnly.length > 0 ? rifDigitsOnly.slice(-1) : '1';
  const vatDeadlineDay = 15 + (parseInt(lastDigit, 10) % 5) * 2;

  const handleToggleGlobal = (key: 'globalInApp' | 'globalEmail') => {
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleChannelToggle = (
    channelField:
      | 'minCashChannels'
      | 'vatDeadlineChannels'
      | 'retentionDeadlineChannels'
      | 'uncollectedRetentionChannels'
      | 'unreconciledBankChannels'
      | 'lowStockChannels',
    type: 'inApp' | 'email'
  ) => {
    const current = settings[channelField];
    const updatedChannels: NotificationChannel = {
      ...current,
      [type]: !current[type],
    };
    const updated = { ...settings, [channelField]: updatedChannels };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleNumericChange = (key: keyof NotificationSettings, value: number) => {
    const num = isNaN(value) ? 0 : Math.max(0, value);
    const updated = { ...settings, [key]: num };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleToggleAlert = (key: keyof NotificationSettings) => {
    const updated = { ...settings, [key]: !settings[key] };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleEmailChange = (email: string) => {
    const updated = { ...settings, notificationEmail: email };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleFrequencyChange = (freq: 'inmediato' | 'diario' | 'semanal') => {
    const updated = { ...settings, emailDigestFrequency: freq };
    setSettings(updated);
    onUpdateSettings(updated);
  };

  const handleResetDefaults = () => {
    const reset = { ...DEFAULT_NOTIFICATION_SETTINGS };
    setSettings(reset);
    onUpdateSettings(reset);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleSaveExplicitly = () => {
    onUpdateSettings(settings);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleSendTestEmail = () => {
    setShowTestEmailModal(true);
  };

  const handleConfirmSendEmail = () => {
    setShowTestEmailModal(false);
    setTestEmailSentToast(
      `Alerta de prueba enviada exitosamente a ${settings.notificationEmail || 'elepe78@gmail.com'}`
    );
    setTimeout(() => setTestEmailSentToast(null), 4000);
  };

  // Count active monitoring rules
  const activeRulesCount = [
    settings.enableMinCashAlert,
    settings.enableVatDeadlineAlert,
    settings.enableRetentionDeadlineAlert,
    settings.enableUncollectedRetentionAlert,
    settings.enableUnreconciledBankAlert,
    settings.enableLowStockAlert,
  ].filter(Boolean).length;

  return (
    <div className="space-y-6 text-white text-xs">
      {/* Top Banner: Global Delivery Channels */}
      <div className="bg-[#171624] border border-[#2e2c44] rounded-2xl p-4.5 space-y-4 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#28263a] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-serif-cpa text-sm font-bold text-[#f5de8f]">
                Canales de Recepción & Notificaciones Inteligentes
              </h4>
              <p className="text-[11px] text-gray-400">
                Elija dónde y con qué anticipación desea ser alertado sobre eventos contables y tributarios.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-gray-400">
              Reglas activas: <strong className="text-[#f5de8f]">{activeRulesCount} de 6</strong>
            </span>
            <button
              type="button"
              onClick={handleResetDefaults}
              className="text-[11px] text-gray-400 hover:text-white flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#201f2e] hover:bg-[#2c2a3e] border border-[#36344d] transition-all"
              title="Restablecer los valores recomendados por colegiados contables"
            >
              <RefreshCw className="w-3 h-3 text-[#d4af37]" />
              <span>Valores por defecto</span>
            </button>
          </div>
        </div>

        {/* Global Channel Switches */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Channel 1: In-App Notifications */}
          <div
            className={`p-3.5 rounded-xl border transition-all ${
              settings.globalInApp
                ? 'bg-[#1b1c2e] border-blue-500/50 shadow-md'
                : 'bg-[#12111b] border-[#292839] opacity-75'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-lg ${
                    settings.globalInApp ? 'bg-blue-950 text-blue-400' : 'bg-gray-800 text-gray-400'
                  }`}
                >
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-white text-xs">
                    Notificaciones en la Propia Aplicación
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Insignias en la campana, avisos en el Dashboard y alertas flotantes.
                  </div>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.globalInApp}
                  onChange={() => handleToggleGlobal('globalInApp')}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>
          </div>

          {/* Channel 2: Email Notifications */}
          <div
            className={`p-3.5 rounded-xl border transition-all ${
              settings.globalEmail
                ? 'bg-[#1e1c25] border-amber-500/50 shadow-md'
                : 'bg-[#12111b] border-[#292839] opacity-75'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-lg ${
                    settings.globalEmail ? 'bg-amber-950 text-amber-400' : 'bg-gray-800 text-gray-400'
                  }`}
                >
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-semibold text-white text-xs">
                    Alertas por Correo Electrónico
                  </div>
                  <div className="text-[10px] text-gray-400">
                    Envío preventivo antes de vencimientos y al cruzar umbrales.
                  </div>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.globalEmail}
                  onChange={() => handleToggleGlobal('globalEmail')}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Channel 3: Service Worker & Web Push Background Notifications */}
        <div className="p-3.5 rounded-xl border border-cyan-500/40 bg-[#121c24] space-y-3 shadow-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-lg bg-cyan-950/80 border border-cyan-500/40 text-cyan-300">
                <Globe className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-white text-xs">
                    Notificaciones en Segundo Plano (Service Worker)
                  </span>
                  {notificationPermission === 'granted' ? (
                    <span className="text-[9px] font-bold bg-emerald-950/80 text-emerald-300 border border-emerald-500/50 px-1.5 py-0.5 rounded-full">
                      ✓ Autorizado en Navegador
                    </span>
                  ) : notificationPermission === 'denied' ? (
                    <span className="text-[9px] font-bold bg-red-950/80 text-red-300 border border-red-500/50 px-1.5 py-0.5 rounded-full">
                      ✕ Bloqueado en Navegador
                    </span>
                  ) : (
                    <span className="text-[9px] font-bold bg-amber-950/80 text-amber-300 border border-amber-500/50 px-1.5 py-0.5 rounded-full">
                      ⚠ Pendiente de Permiso
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-gray-300 mt-0.5">
                  Permite recibir alertas del SENIAT (vencimientos de IVA, retenciones y cierres de mes) incluso cuando la pestaña de la aplicación no esté abierta.
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {notificationPermission !== 'granted' ? (
                <button
                  type="button"
                  onClick={handleEnablePushNotifications}
                  disabled={isEnablingPush}
                  className="py-1.5 px-3 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs transition-all shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{isEnablingPush ? 'Solicitando...' : 'Habilitar en Segundo Plano'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleTestServiceWorkerPush}
                  disabled={isTestingPush}
                  className="py-1.5 px-3 rounded-lg bg-[#182933] hover:bg-[#223947] border border-cyan-500/50 text-cyan-200 hover:text-white font-medium text-xs transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isTestingPush ? 'Enviando...' : 'Probar Notificación Push'}</span>
                </button>
              )}
            </div>
          </div>

          {swStatusMessage && (
            <div className="p-2 rounded-lg bg-cyan-950/70 border border-cyan-500/50 text-cyan-200 text-[11px] flex items-center gap-2 animate-fade-in">
              <Info className="w-3.5 h-3.5 shrink-0 text-cyan-300" />
              <span>{swStatusMessage}</span>
            </div>
          )}
        </div>

        {/* Email Destination & Frequency Settings */}
        {settings.globalEmail && (
          <div className="p-3.5 bg-[#12111a] border border-[#2b293d] rounded-xl grid grid-cols-1 md:grid-cols-3 gap-3 items-end animate-fade-in">
            <div className="md:col-span-2 space-y-1">
              <label className="text-[11px] font-semibold text-gray-300 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#d4af37]" />
                Correo de Destino para las Alertas:
              </label>
              <input
                type="email"
                value={settings.notificationEmail}
                onChange={(e) => handleEmailChange(e.target.value)}
                placeholder="ej: administrador@empresa.com o su correo personal"
                className="w-full bg-[#1b1a27] border border-[#3b3952] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              />
              <span className="text-[10px] text-gray-500">
                Se enviarán las alertas automáticas de vencimiento SENIAT y umbrales a este buzón.
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-300 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-blue-400" />
                Frecuencia de Envío:
              </label>
              <select
                value={settings.emailDigestFrequency}
                onChange={(e) =>
                  handleFrequencyChange(e.target.value as 'inmediato' | 'diario' | 'semanal')
                }
                className="w-full bg-[#1b1a27] border border-[#3b3952] rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="inmediato">Alerta Inmediata (Al detectar el evento)</option>
                <option value="diario">Resumen Diario Matutino (08:00 AM)</option>
                <option value="semanal">Resumen Semanal (Lunes)</option>
              </select>
            </div>

            <div className="md:col-span-3 flex justify-end pt-1">
              <button
                type="button"
                onClick={handleSendTestEmail}
                className="py-1.5 px-3 rounded-lg bg-[#262438] hover:bg-[#34324d] border border-[#44425e] text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 transition-all shadow-sm"
              >
                <Send className="w-3 h-3 text-[#d4af37]" />
                <span>Simular / Probar Envío de Correo</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* DETAILED THRESHOLD SETTINGS (UMBRALES ESPECÍFICOS) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="font-serif-cpa text-sm font-bold text-[#f5de8f] flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#d4af37]" />
            Definición de Umbrales Personalizados
          </h4>
          <span className="text-[11px] text-gray-400">
            Ajuste las cantidades mínimas y días de tolerancia
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* UMBRAL 1: Saldo Mínimo de Caja & Bancos */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableMinCashAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-950 text-emerald-400 border border-emerald-800/40">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Saldo Mínimo de Caja & Tesorería
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Alerta cuando la disponibilidad bancaria sea crítica
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableMinCashAlert}
                  onChange={() => handleToggleAlert('enableMinCashAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] text-gray-300 font-medium">
                Monto Mínimo de Saldo (Bs.):
              </label>
              <div className="relative">
                <span className="absolute left-3 top-2 text-gray-400 text-xs font-mono-numbers">
                  Bs.
                </span>
                <input
                  type="number"
                  disabled={!settings.enableMinCashAlert}
                  value={settings.minCashBalanceVES}
                  onChange={(e) =>
                    handleNumericChange('minCashBalanceVES', parseFloat(e.target.value))
                  }
                  step="500"
                  min="0"
                  className="w-full bg-[#1b1a27] border border-[#323145] rounded-xl pl-9 pr-3 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-emerald-500 disabled:opacity-50"
                />
              </div>
              <div className="flex justify-between text-[10px] text-gray-400 font-mono-numbers">
                <span>
                  Ref. USD al cambio BCV: ${(settings.minCashBalanceVES / bcvRate).toFixed(2)} USD
                </span>
                <span>Tasa: Bs. {bcvRate.toFixed(2)}</span>
              </div>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableMinCashAlert || !settings.globalInApp}
                    checked={settings.minCashChannels.inApp}
                    onChange={() => handleChannelToggle('minCashChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableMinCashAlert || !settings.globalEmail}
                    checked={settings.minCashChannels.email}
                    onChange={() => handleChannelToggle('minCashChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>

          {/* UMBRAL 2: Días antes de vencimiento de IVA (Forma 30 SENIAT) */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableVatDeadlineAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-950 text-amber-400 border border-amber-800/40">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Vencimiento de Declaración IVA (Forma 30)
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Alerta preventiva antes de la fecha límite según RIF
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableVatDeadlineAlert}
                  onChange={() => handleToggleAlert('enableVatDeadlineAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-amber-600"></div>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] text-gray-300 font-medium">
                Días de Anticipación para Alertar:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  disabled={!settings.enableVatDeadlineAlert}
                  value={settings.vatDeadlineDaysBefore}
                  onChange={(e) =>
                    handleNumericChange('vatDeadlineDaysBefore', parseInt(e.target.value, 10))
                  }
                  step="1"
                  min="1"
                  max="15"
                  className="w-24 bg-[#1b1a27] border border-[#323145] rounded-xl px-3 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-amber-500 disabled:opacity-50 text-center font-bold"
                />
                <span className="text-[11px] text-gray-400">días antes de la fecha tope</span>
              </div>
              <div className="p-2 bg-[#12111c] border border-[#252436] rounded-lg text-[10px] text-gray-400 space-y-0.5">
                <div>
                  Terminación RIF:{' '}
                  <strong className="text-amber-300 font-mono-numbers">{lastDigit}</strong> → Vencimiento estimado:{' '}
                  <strong className="text-white">Día {vatDeadlineDay}</strong> del mes siguiente.
                </div>
                <div>
                  Se disparará la notificación el{' '}
                  <strong className="text-emerald-400">
                    día {Math.max(1, vatDeadlineDay - settings.vatDeadlineDaysBefore)}
                  </strong>.
                </div>
              </div>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableVatDeadlineAlert || !settings.globalInApp}
                    checked={settings.vatDeadlineChannels.inApp}
                    onChange={() => handleChannelToggle('vatDeadlineChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableVatDeadlineAlert || !settings.globalEmail}
                    checked={settings.vatDeadlineChannels.email}
                    onChange={() => handleChannelToggle('vatDeadlineChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>

          {/* UMBRAL 3: Días antes para enterar Retenciones de IVA (Quincenal Especiales) */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableRetentionDeadlineAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-950 text-purple-400 border border-purple-800/40">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Enteramiento de Retenciones de IVA (Quincenal)
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Para Contribuyentes Especiales (Plazo quincenal SENIAT)
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableRetentionDeadlineAlert}
                  onChange={() => handleToggleAlert('enableRetentionDeadlineAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] text-gray-300 font-medium">
                Anticipación para Enterar Retenciones:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  disabled={!settings.enableRetentionDeadlineAlert}
                  value={settings.retentionDeadlineDaysBefore}
                  onChange={(e) =>
                    handleNumericChange('retentionDeadlineDaysBefore', parseInt(e.target.value, 10))
                  }
                  step="1"
                  min="1"
                  max="10"
                  className="w-24 bg-[#1b1a27] border border-[#323145] rounded-xl px-3 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-purple-500 disabled:opacity-50 text-center font-bold"
                />
                <span className="text-[11px] text-gray-400">días antes de cerrar la quincena</span>
              </div>
              <div className="text-[10px] text-gray-400">
                {company.isSpecialTaxpayer
                  ? 'Quincena 1 (días 1 al 15) se entera entre el 16 y el 20. Quincena 2 se entera los primeros 5 días.'
                  : 'Nota: Su empresa es Contribuyente Ordinario; no efectúa retenciones pero este umbral rige si es designada especial.'}
              </div>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableRetentionDeadlineAlert || !settings.globalInApp}
                    checked={settings.retentionDeadlineChannels.inApp}
                    onChange={() => handleChannelToggle('retentionDeadlineChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableRetentionDeadlineAlert || !settings.globalEmail}
                    checked={settings.retentionDeadlineChannels.email}
                    onChange={() => handleChannelToggle('retentionDeadlineChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>

          {/* UMBRAL 4: Días máximos sin comprobante de retención de clientes */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableUncollectedRetentionAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-950 text-blue-400 border border-blue-800/40">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Comprobantes de Retención de Clientes
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Facturas emitidas sin comprobante recibido
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableUncollectedRetentionAlert}
                  onChange={() => handleToggleAlert('enableUncollectedRetentionAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <label className="text-[11px] text-gray-300 font-medium">
                Días Máximos Tolerados sin Comprobante:
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  disabled={!settings.enableUncollectedRetentionAlert}
                  value={settings.uncollectedRetentionMaxDays}
                  onChange={(e) =>
                    handleNumericChange(
                      'uncollectedRetentionMaxDays',
                      parseInt(e.target.value, 10)
                    )
                  }
                  step="1"
                  min="2"
                  max="30"
                  className="w-24 bg-[#1b1a27] border border-[#323145] rounded-xl px-3 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-blue-500 disabled:opacity-50 text-center font-bold"
                />
                <span className="text-[11px] text-gray-400">días tras la emisión</span>
              </div>
              <div className="text-[10px] text-gray-400">
                Alerta cuando el cliente Sujeto Pasivo Especial retenga IVA pero no entregue el comprobante dentro del lapso legal.
              </div>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableUncollectedRetentionAlert || !settings.globalInApp}
                    checked={settings.uncollectedRetentionChannels.inApp}
                    onChange={() => handleChannelToggle('uncollectedRetentionChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableUncollectedRetentionAlert || !settings.globalEmail}
                    checked={settings.uncollectedRetentionChannels.email}
                    onChange={() => handleChannelToggle('uncollectedRetentionChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>

          {/* UMBRAL 5: Partidas Bancarias no conciliadas */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableUnreconciledBankAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-950 text-indigo-400 border border-indigo-800/40">
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Partidas en Tránsito sin Conciliar
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Débitos o créditos bancarios pendientes de cotejo
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableUnreconciledBankAlert}
                  onChange={() => handleToggleAlert('enableUnreconciledBankAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="space-y-1">
                <label className="text-[10px] text-gray-300 font-medium">
                  Días sin conciliar:
                </label>
                <input
                  type="number"
                  disabled={!settings.enableUnreconciledBankAlert}
                  value={settings.unreconciledBankMaxDays}
                  onChange={(e) =>
                    handleNumericChange('unreconciledBankMaxDays', parseInt(e.target.value, 10))
                  }
                  step="1"
                  min="1"
                  max="30"
                  className="w-full bg-[#1b1a27] border border-[#323145] rounded-xl px-2.5 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 text-center font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] text-gray-300 font-medium">
                  Monto mín. (Bs.):
                </label>
                <input
                  type="number"
                  disabled={!settings.enableUnreconciledBankAlert}
                  value={settings.unreconciledBankMinAmountVES}
                  onChange={(e) =>
                    handleNumericChange(
                      'unreconciledBankMinAmountVES',
                      parseFloat(e.target.value)
                    )
                  }
                  step="100"
                  min="0"
                  className="w-full bg-[#1b1a27] border border-[#323145] rounded-xl px-2.5 py-1.5 text-xs font-mono-numbers text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50 text-center font-bold"
                />
              </div>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableUnreconciledBankAlert || !settings.globalInApp}
                    checked={settings.unreconciledBankChannels.inApp}
                    onChange={() => handleChannelToggle('unreconciledBankChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableUnreconciledBankAlert || !settings.globalEmail}
                    checked={settings.unreconciledBankChannels.email}
                    onChange={() => handleChannelToggle('unreconciledBankChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>

          {/* UMBRAL 6: Stock Mínimo de Inventario (CPP) */}
          <div
            className={`p-4 rounded-2xl border transition-all space-y-3 ${
              settings.enableLowStockAlert
                ? 'bg-[#151421] border-[#36344d]'
                : 'bg-[#100f18] border-[#22212e] opacity-60'
            }`}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-red-950 text-red-400 border border-red-800/40">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-white text-xs block">
                    Stock Crítico en Inventarios
                  </span>
                  <span className="text-[10px] text-gray-400">
                    Alerta cuando un producto llegue a su nivel mínimo
                  </span>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.enableLowStockAlert}
                  onChange={() => handleToggleAlert('enableLowStockAlert')}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-red-600"></div>
              </label>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[11px] text-gray-300 leading-relaxed">
                Utiliza el umbral de <strong>Stock Mínimo de Seguridad</strong> definido individualmente en el catálogo de productos (Kardex CPP). Disparará alerta inmediata cuando cualquier existencia sea menor o igual al umbral fijado.
              </p>
            </div>

            {/* Channels for this threshold */}
            <div className="pt-2 border-t border-[#222131] flex items-center justify-between text-[11px]">
              <span className="text-gray-400">Canales:</span>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableLowStockAlert || !settings.globalInApp}
                    checked={settings.lowStockChannels.inApp}
                    onChange={() => handleChannelToggle('lowStockChannels', 'inApp')}
                    className="rounded bg-[#201f2e] border-gray-600 text-blue-500 focus:ring-0"
                  />
                  <span>En App</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    disabled={!settings.enableLowStockAlert || !settings.globalEmail}
                    checked={settings.lowStockChannels.email}
                    onChange={() => handleChannelToggle('lowStockChannels', 'email')}
                    className="rounded bg-[#201f2e] border-gray-600 text-amber-500 focus:ring-0"
                  />
                  <span>Correo</span>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Save Button & Feedback */}
      {showSaveButton && (
        <div className="flex items-center justify-between pt-3 border-t border-[#252438]">
          <div className="text-[11px] text-gray-400">
            Los umbrales se guardan vinculados a la empresa <strong>{company.name}</strong>.
          </div>

          <div className="flex items-center gap-2">
            {savedSuccess && (
              <span className="text-emerald-400 flex items-center gap-1 text-xs font-semibold animate-fade-in">
                <Check className="w-4 h-4 text-emerald-400" />
                ¡Umbrales actualizados exitosamente!
              </span>
            )}
            <button
              type="button"
              onClick={handleSaveExplicitly}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:from-[#e5c24d] hover:to-[#c69f2e] text-black font-bold text-xs shadow-lg transition-all"
            >
              Guardar Umbrales de Notificación
            </button>
          </div>
        </div>
      )}

      {/* Toast Feedback for Test Email */}
      {testEmailSentToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#151422] border border-emerald-500 text-emerald-200 px-4 py-3 rounded-xl shadow-2xl text-xs font-medium animate-fade-in flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{testEmailSentToast}</span>
        </div>
      )}

      {/* SIMULATED EMAIL PREVIEW MODAL */}
      {showTestEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
          <div className="bg-[#14131d] border border-[#d4af37]/60 rounded-2xl w-full max-w-2xl p-6 shadow-2xl text-white space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#27263b] pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-[#d4af37]/20 text-[#f5de8f]">
                  <Mail className="w-5 h-5 text-[#d4af37]" />
                </div>
                <div>
                  <h4 className="font-bold text-white text-sm">
                    Simulación de Notificación por Correo Electrónico
                  </h4>
                  <p className="text-[11px] text-gray-400">
                    Así recibirá el usuario las alertas en su bandeja de entrada
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTestEmailModal(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Email Header Metadata */}
            <div className="p-3 bg-[#1a1928] border border-[#2e2d42] rounded-xl text-xs space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span className="text-gray-400">De:</span>
                <span className="text-gray-200">
                  Contabilidad Fácil Alertas &lt;alertas@contabilidadfacil.com&gt;
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Para:</span>
                <span className="text-amber-300 font-bold">
                  {settings.notificationEmail || 'elepe78@gmail.com'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Asunto:</span>
                <span className="text-white font-semibold">
                  ⚠️ [Alerta Contable] Reporte de Umbrales & Vencimientos SENIAT - {company.name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-400">Fecha:</span>
                <span className="text-gray-300">{new Date().toLocaleString('es-VE')}</span>
              </div>
            </div>

            {/* Email Body Preview */}
            <div className="p-5 bg-[#0f0e16] border border-[#262438] rounded-xl space-y-4 font-sans text-xs">
              <div className="flex items-center justify-between border-b border-[#212030] pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#d4af37] flex items-center justify-center text-black font-black font-serif-cpa text-xs">
                    CF
                  </div>
                  <span className="font-serif-cpa font-bold text-white text-sm">
                    Contabilidad Fácil Venezuela
                  </span>
                </div>
                <span className="text-[10px] text-gray-400 font-mono-numbers">
                  RIF: {company.rif}
                </span>
              </div>

              <div>
                <p className="text-gray-300 text-xs">
                  Estimado(a) <strong>{company.name}</strong> / Contador Colegiado:
                </p>
                <p className="text-gray-400 text-[11px] mt-1">
                  Se ha generado este reporte preventivo según los umbrales configurados en su panel de control:
                </p>
              </div>

              {/* Sample simulated alerts */}
              <div className="space-y-2">
                <div className="p-3 bg-[#1d161a] border-l-4 border-amber-500 rounded-r-lg space-y-1">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5 text-xs">
                    <Calendar className="w-3.5 h-3.5" />
                    1. Próximo Vencimiento Forma 30 IVA (SENIAT)
                  </div>
                  <p className="text-[11px] text-gray-300">
                    Faltan <strong>{settings.vatDeadlineDaysBefore} días</strong> para el vencimiento estimado del período {company.fiscalPeriod} (Día {vatDeadlineDay}). El monto estimado a pagar o saldo a favor se encuentra disponible en su borrador digital.
                  </p>
                </div>

                <div className="p-3 bg-[#171a1d] border-l-4 border-emerald-500 rounded-r-lg space-y-1">
                  <div className="font-bold text-emerald-300 flex items-center gap-1.5 text-xs">
                    <Landmark className="w-3.5 h-3.5" />
                    2. Monitoreo de Saldo Mínimo de Caja
                  </div>
                  <p className="text-[11px] text-gray-300">
                    Umbral fijado en <strong>Bs. {settings.minCashBalanceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}</strong> (${(settings.minCashBalanceVES / bcvRate).toFixed(2)} USD). El sistema vigila continuamente sus extractos para evitar descubiertos.
                  </p>
                </div>

                {company.isSpecialTaxpayer && (
                  <div className="p-3 bg-[#1c1626] border-l-4 border-purple-500 rounded-r-lg space-y-1">
                    <div className="font-bold text-purple-300 flex items-center gap-1.5 text-xs">
                      <Clock className="w-3.5 h-3.5" />
                      3. Enterar Retenciones de IVA a Proveedores
                    </div>
                    <p className="text-[11px] text-gray-300">
                      Recordatorio activado a {settings.retentionDeadlineDaysBefore} días antes del cierre de quincena para evitar intereses moratorios del SENIAT.
                    </p>
                  </div>
                )}
              </div>

              <div className="pt-2 text-[10px] text-gray-500 border-t border-[#1e1d2c] flex justify-between items-center">
                <span>Contabilidad Fácil • Sistema de Alertas Inteligentes SENIAT</span>
                <span>Canal activo: {settings.emailDigestFrequency}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-2 border-t border-[#27263b]">
              <button
                type="button"
                onClick={() => setShowTestEmailModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3d] text-gray-300 text-xs font-semibold"
              >
                Cerrar Vista Previa
              </button>
              <button
                type="button"
                onClick={handleConfirmSendEmail}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black font-bold text-xs shadow flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Confirmar Envío de Prueba</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
