/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Bell,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  FileText,
  Landmark,
  Package,
  ArrowRight,
  X,
  ShieldCheck,
  Sliders,
  Mail,
  Smartphone,
} from 'lucide-react';
import {
  Company,
  FiscalInvoice,
  BankStatementItem,
  InventoryItem,
  DEFAULT_NOTIFICATION_SETTINGS,
} from '../types/accounting';
import { checkInvoicingRegimeStatus } from '../utils/seniatNorms';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  invoices: FiscalInvoice[];
  bankStatements: BankStatementItem[];
  inventoryItems: InventoryItem[];
  onClose: () => void;
  onNavigateToModule: (module: any) => void;
  onOpenNotificationConfig?: () => void;
}

export const SmartRemindersModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  invoices,
  bankStatements,
  inventoryItems,
  onClose,
  onNavigateToModule,
  onOpenNotificationConfig,
}) => {
  if (!isOpen) return null;

  const regimeStatus = checkInvoicingRegimeStatus();

  // Threshold settings for active company
  const settings = activeCompany.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS;

  // Extract last digit of RIF (e.g. J-40192837-1 -> last digit before dash is 7, or check digit 1)
  const rifDigitsOnly = activeCompany.rif.replace(/\D/g, '');
  const lastDigit = rifDigitsOnly.length > 0 ? rifDigitsOnly.slice(-1) : '1';

  // 1. Minimum Cash Balance threshold evaluation
  const currentBankBalance = bankStatements
    .filter((b) => b.companyId === activeCompany.id && b.isReconciled)
    .reduce((s, b) => s + b.amount, 0);

  const isCashCritical =
    settings.enableMinCashAlert && currentBankBalance < settings.minCashBalanceVES;

  // 2. Pending retentions: Sales invoices to special taxpayers without retention voucher
  const companyInvoices = invoices.filter((i) => i.companyId === activeCompany.id);
  const pendingVoucherSales = companyInvoices.filter(
    (i) => i.book === 'VENTAS' && i.partyType === 'Sujeto Pasivo Especial' && !i.retentionVoucherNumber
  );

  // 3. Unreconciled bank items
  const unreconciledBankItems = bankStatements.filter(
    (b) =>
      b.companyId === activeCompany.id &&
      !b.isReconciled &&
      (settings.enableUnreconciledBankAlert
        ? Math.abs(b.amount) >= (settings.unreconciledBankMinAmountVES || 0)
        : true)
  );

  // 4. Low stock inventory items
  const lowStockItems = settings.enableLowStockAlert
    ? inventoryItems.filter(
        (i) => i.companyId === activeCompany.id && i.currentStock <= i.minStockAlert
      )
    : [];

  // Simulated SENIAT calendar calculation
  const vatDeadlineDay = 15 + (parseInt(lastDigit, 10) % 5) * 2; // e.g. 15 to 25 of next month
  const alertTriggerDay = Math.max(1, vatDeadlineDay - settings.vatDeadlineDaysBefore);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#252538] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#d4af37] to-[#997d24] text-black">
              <Bell className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                Centro de Recordatorios Inteligentes & Vencimientos SENIAT
              </h3>
              <p className="text-xs text-gray-400">
                Contribuyente: <strong className="text-white">{activeCompany.name}</strong> • RIF:{' '}
                <strong className="text-amber-300 font-mono-numbers">{activeCompany.rif}</strong> (Terminación: {lastDigit})
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {onOpenNotificationConfig && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNotificationConfig();
                }}
                className="px-3 py-1.5 rounded-xl bg-[#201f2e] hover:bg-[#2b2a3f] border border-[#d4af37]/40 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 transition-all shadow"
                title="Personalizar umbrales de saldo mínimo, días de anticipación de IVA y canales de recepción"
              >
                <Sliders className="w-3.5 h-3.5 text-[#d4af37]" />
                <span className="hidden sm:inline">Configurar Umbrales</span>
              </button>
            )}
            <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Channel Status Strip */}
        <div className="p-2.5 bg-[#171624] border border-[#2d2b40] rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-3">
            <span className="text-gray-400">Canales configurados:</span>
            <span
              className={`flex items-center gap-1 font-semibold ${
                settings.globalInApp ? 'text-blue-300' : 'text-gray-500 line-through'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>In-App {settings.globalInApp ? 'Activo' : 'Pausado'}</span>
            </span>
            <span
              className={`flex items-center gap-1 font-semibold ${
                settings.globalEmail ? 'text-amber-300' : 'text-gray-500 line-through'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>
                Correo: {settings.globalEmail ? settings.notificationEmail || 'Activo' : 'Desactivado'}
              </span>
            </span>
          </div>

          {onOpenNotificationConfig && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNotificationConfig();
              }}
              className="text-amber-400 hover:text-amber-300 text-[10px] underline"
            >
              Cambiar preferencias
            </button>
          )}
        </div>

        {/* Critical Cash Threshold Warning (if active & triggered) */}
        {isCashCritical && (
          <div className="p-3.5 bg-red-950/40 border border-red-500/60 rounded-xl flex items-start gap-3 animate-fade-in">
            <div className="p-2 rounded-lg bg-red-900/60 text-red-300 mt-0.5">
              <Landmark className="w-4 h-4" />
            </div>
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-red-200 text-xs flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
                  Alerta de Saldo Mínimo de Tesorería Superado
                </span>
                <span className="text-[10px] bg-red-900 text-red-200 px-2 py-0.5 rounded-full font-bold">
                  Crítico
                </span>
              </div>
              <p className="text-[11px] text-gray-300 leading-relaxed">
                El saldo disponible en bancos conciliados es de{' '}
                <strong className="text-red-300 font-mono-numbers">
                  Bs. {currentBankBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>
                , el cual se encuentra por debajo del umbral mínimo de seguridad establecido en{' '}
                <strong className="text-white font-mono-numbers">
                  Bs. {settings.minCashBalanceVES.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </strong>.
              </p>
              <div className="flex items-center gap-2 pt-1 text-[10px] text-gray-400">
                <span>Canales activos:</span>
                {settings.minCashChannels.inApp && (
                  <span className="text-blue-300 bg-blue-950 px-1.5 py-0.2 rounded border border-blue-900">
                    App
                  </span>
                )}
                {settings.minCashChannels.email && (
                  <span className="text-amber-300 bg-amber-950 px-1.5 py-0.2 rounded border border-amber-900">
                    Email ({settings.notificationEmail})
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Section 1: Official SENIAT Deadlines */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#f5de8f] uppercase tracking-wider flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-[#d4af37]" />
            Calendario de Obligaciones Fiscales del Contribuyente
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            {/* Monthly VAT Return */}
            <div className="p-3.5 bg-[#171626] border border-[#2d2c42] rounded-xl space-y-2">
              <div className="flex justify-between items-start">
                <span className="font-semibold text-white">Declaración Mensual de IVA (Forma 30)</span>
                <span className="bg-amber-950 text-amber-300 border border-amber-600/50 text-[10px] px-1.5 py-0.5 rounded font-bold">
                  Próxima
                </span>
              </div>
              <p className="text-gray-300 text-[11px] leading-relaxed">
                Para terminal de RIF en <strong>{lastDigit}</strong>, el plazo legal de presentación del período{' '}
                {activeCompany.fiscalPeriod} vence aproximadamente el{' '}
                <strong className="text-amber-200">
                  {vatDeadlineDay} de noviembre de 2026
                </strong>.
              </p>
              <div className="text-[10px] text-[#f5de8f] bg-[#1f1e2f] p-1.5 rounded-lg border border-[#35334c]">
                🔔 Alerta configurada a <strong>{settings.vatDeadlineDaysBefore} días</strong> de anticipación (notificando a partir del día {alertTriggerDay}).
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToModule('declaracion_iva');
                }}
                className="text-[11px] text-amber-400 hover:text-amber-300 flex items-center gap-1 font-semibold pt-1"
              >
                <span>Generar Borrador Forma 30</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {/* Special Taxpayer Fortnightly Retentions */}
            <div className="p-3.5 bg-[#171626] border border-[#2d2c42] rounded-xl space-y-2">
              <div className="flex justify-between items-start">
                <span className="font-semibold text-white">
                  Enteramiento de Retenciones de IVA (Quincenal)
                </span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                    activeCompany.isSpecialTaxpayer
                      ? 'bg-amber-950 text-amber-300 border border-amber-600/50'
                      : 'bg-gray-800 text-gray-400'
                  }`}
                >
                  {activeCompany.isSpecialTaxpayer ? 'Contribuyente Especial' : 'No Aplica (Ordinario)'}
                </span>
              </div>
              <p className="text-gray-300 text-[11px] leading-relaxed">
                {activeCompany.isSpecialTaxpayer
                  ? 'Las retenciones practicadas del 1 al 15 deben enterarse entre el 16 y 20; las del 16 al 31 se enteran entre el 1 y el 5 del mes siguiente.'
                  : 'Su empresa no está notificada como Sujeto Pasivo Especial, por lo que no retiene IVA a proveedores.'}
              </p>
            </div>

            {/* Invoicing Transition Window */}
            <div className="p-3.5 bg-[#1c1810] border border-[#d4af37]/40 rounded-xl space-y-2 md:col-span-2">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-amber-200 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#d4af37]" />
                  Transición Providencia SNAT/2026/00093 (Gaceta 43.484)
                </span>
                <span className="text-[11px] font-mono-numbers text-amber-300 font-bold">
                  {regimeStatus.diffDays} días restantes
                </span>
              </div>
              <p className="text-gray-300 text-[11px] leading-relaxed">
                El <strong>19 de abril de 2027</strong> entra en vigencia plena el nuevo régimen de facturación.
                Recuerde que ya no estará obligado a comprar o mantener costosas máquinas fiscales; podrá facturar
                por la App/Portal del SENIAT o imprenta digital.
              </p>
            </div>
          </div>
        </div>

        {/* Section 2: Internal Accounting Pendings & Audits */}
        <div className="space-y-3 pt-2">
          <div className="text-xs font-bold text-[#f5de8f] uppercase tracking-wider flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#d4af37]" />
            Auditoría de Tareas y Facturas Pendientes
          </div>

          <div className="space-y-2.5 text-xs">
            {/* Pending Retentions Vouchers */}
            <div className="p-3 bg-[#171626] border border-[#2d2c42] rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${pendingVoucherSales.length > 0 ? 'bg-amber-950 text-amber-400' : 'bg-emerald-950 text-emerald-400'}`}>
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-semibold text-white block">
                    Comprobantes de Retención de Clientes Especiales
                  </span>
                  <span className="text-[11px] text-gray-400 block">
                    {pendingVoucherSales.length > 0
                      ? `${pendingVoucherSales.length} factura(s) a clientes especiales aún no tienen número de comprobante cargado.`
                      : 'Todos los comprobantes de retención de ventas están al día.'}
                  </span>
                </div>
              </div>
              {pendingVoucherSales.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToModule('libros_iva');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#252438] hover:bg-[#34324d] text-amber-300 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <span>Revisar Libro</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Unreconciled Bank Entries */}
            <div className="p-3 bg-[#171626] border border-[#2d2c42] rounded-xl flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className={`p-2 rounded-lg ${unreconciledBankItems.length > 0 ? 'bg-amber-950 text-amber-400' : 'bg-emerald-950 text-emerald-400'}`}>
                  <Landmark className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-semibold text-white block">
                    Conciliación Bancaria Mensual
                  </span>
                  <span className="text-[11px] text-gray-400 block">
                    {unreconciledBankItems.length > 0
                      ? `${unreconciledBankItems.length} partida(s) bancaria(s) pendientes de cotejar contra el extracto.`
                      : 'Todas las partidas bancarias del mes están conciliadas conforme.'}
                  </span>
                </div>
              </div>
              {unreconciledBankItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToModule('conciliacion');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#252438] hover:bg-[#34324d] text-amber-300 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <span>Conciliar</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Low Inventory Stock */}
            {lowStockItems.length > 0 && (
              <div className="p-3 bg-[#171626] border border-[#2d2c42] rounded-xl flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-red-950 text-red-400">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-semibold text-white block">
                      Alerta de Stock Mínimo en Inventario
                    </span>
                    <span className="text-[11px] text-gray-400 block">
                      {lowStockItems.length} producto(s) por debajo del stock mínimo de seguridad (reposición sugerida).
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNavigateToModule('inventarios');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#252438] hover:bg-[#34324d] text-red-300 text-[11px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <span>Ver Kardex</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-3 border-t border-[#252538]">
          <button
            type="button"
            onClick={() => {
              onClose();
              onNavigateToModule('obligaciones');
            }}
            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#241f12] hover:bg-[#382f18] text-[#f5de8f] border border-[#d4af37]/40 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Calendar className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>Ver Calendario de Obligaciones (Laborales & Municipales)</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3d] text-gray-300 text-xs font-medium"
          >
            Entendido / Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
