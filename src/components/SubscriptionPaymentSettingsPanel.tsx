/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Check,
  Copy,
  CreditCard,
  DollarSign,
  Landmark,
  MessageCircle,
  RotateCcw,
  Save,
  Smartphone,
} from 'lucide-react';
import { SubscriptionPaymentConfig } from '../types/accounting';
import { safeCopyToClipboard } from '../utils/safeMath';

interface Props {
  config: SubscriptionPaymentConfig;
  onChange: (next: SubscriptionPaymentConfig) => void;
  onSave?: () => void;
  onReset?: () => void;
  onCancel?: () => void;
  onToast?: (msg: string) => void;
  showSaveActions?: boolean;
  savedNotice?: boolean;
}

export const SubscriptionPaymentSettingsPanel: React.FC<Props> = ({
  config,
  onChange,
  onSave,
  onReset,
  onCancel,
  onToast,
  showSaveActions = true,
  savedNotice = false,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = async (key: string, value: string, label: string) => {
    const clean = (value || '').trim();
    if (!clean) {
      onToast?.(`El campo "${label}" está vacío.`);
      return;
    }
    const ok = await safeCopyToClipboard(clean);
    if (ok) {
      setCopiedKey(key);
      onToast?.(`${label} copiado al portapapeles.`);
      setTimeout(() => setCopiedKey(null), 2000);
    } else {
      onToast?.(`No se pudo copiar "${label}" automáticamente.`);
    }
  };

  const CopyMiniBtn = ({
    copyKey,
    value,
    label,
  }: {
    copyKey: string;
    value: string;
    label: string;
  }) => {
    const isCopied = copiedKey === copyKey;
    return (
      <button
        type="button"
        onClick={() => handleCopy(copyKey, value, label)}
        title={`Copiar ${label}`}
        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex items-center gap-1 border transition-colors cursor-pointer shrink-0 ${
          isCopied
            ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
            : 'bg-[#1b1b29] hover:bg-[#27273b] border-[#35344d] text-amber-200'
        }`}
      >
        {isCopied ? (
          <>
            <Check className="w-3 h-3" />
            <span>Copiado</span>
          </>
        ) : (
          <>
            <Copy className="w-3 h-3" />
            <span>Copiar</span>
          </>
        )}
      </button>
    );
  };

  const sanitizedWhatsapp = (config.whatsappSupportNumber || '').replace(/[^\d]/g, '');

  return (
    <div className="p-4 rounded-xl bg-[#161623] border border-[#d4af37]/40 space-y-4 text-xs">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#28273b] pb-2.5">
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-[#d4af37] shrink-0" />
          <div>
            <h4 className="font-bold text-[#f5de8f] text-sm">
              Datos Bancarios y Canales de Cobro al Cliente
            </h4>
            <p className="text-[11px] text-gray-400">
              Configure sus cuentas receptoras de pago; se mostrarán automáticamente en Suscripción / Datos de Pago.
            </p>
          </div>
        </div>

        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="text-gray-400 hover:text-amber-300 flex items-center gap-1 text-[11px] cursor-pointer px-2.5 py-1 rounded-lg bg-[#11111a] border border-[#2c2b40]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restaurar predeterminados</span>
          </button>
        )}
      </div>

      {savedNotice && (
        <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-200 flex items-center gap-2 text-xs">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Datos bancarios y canales de cobro guardados correctamente.</span>
        </div>
      )}

      {/* 3 Main Payment Blocks */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Pago Móvil (Bs.) */}
        <div className="space-y-2.5 p-3.5 rounded-xl bg-[#11111a] border border-sky-500/35">
          <div className="flex items-center justify-between gap-2 border-b border-[#232236] pb-2">
            <div className="flex items-center gap-1.5 font-bold text-sky-300">
              <Smartphone className="w-4 h-4" />
              <span>Pago Móvil (Bs.)</span>
            </div>
            <CopyMiniBtn
              copyKey="pm_all"
              value={`Pago Móvil - ${config.pagoMovil.bankName}\nTeléfono: ${config.pagoMovil.phone}\nC.I./RIF: ${config.pagoMovil.documentId}\nTitular: ${config.pagoMovil.holderName}`}
              label="Pago Móvil"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Banco</label>
              <CopyMiniBtn copyKey="pm_bank" value={config.pagoMovil.bankName} label="Banco" />
            </div>
            <input
              type="text"
              value={config.pagoMovil.bankName}
              onChange={(e) =>
                onChange({
                  ...config,
                  pagoMovil: { ...config.pagoMovil, bankName: e.target.value },
                })
              }
              placeholder="Ej. Banesco (0134)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Teléfono</label>
              <CopyMiniBtn copyKey="pm_phone" value={config.pagoMovil.phone} label="Teléfono" />
            </div>
            <input
              type="text"
              value={config.pagoMovil.phone}
              onChange={(e) =>
                onChange({
                  ...config,
                  pagoMovil: { ...config.pagoMovil, phone: e.target.value },
                })
              }
              placeholder="0414-000.00.00"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-amber-200 font-mono-numbers focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Cédula / RIF</label>
              <CopyMiniBtn copyKey="pm_doc" value={config.pagoMovil.documentId} label="Cédula/RIF" />
            </div>
            <input
              type="text"
              value={config.pagoMovil.documentId}
              onChange={(e) =>
                onChange({
                  ...config,
                  pagoMovil: { ...config.pagoMovil, documentId: e.target.value.toUpperCase() },
                })
              }
              placeholder="J-50123456-0"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white font-mono-numbers uppercase focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Titular</label>
              <CopyMiniBtn copyKey="pm_holder" value={config.pagoMovil.holderName} label="Titular" />
            </div>
            <input
              type="text"
              value={config.pagoMovil.holderName}
              onChange={(e) =>
                onChange({
                  ...config,
                  pagoMovil: { ...config.pagoMovil, holderName: e.target.value },
                })
              }
              placeholder="Nombre o Razón Social"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-sky-400"
            />
          </div>
        </div>

        {/* Transferencia Bancaria (Bs.) */}
        <div className="space-y-2.5 p-3.5 rounded-xl bg-[#11111a] border border-[#d4af37]/40">
          <div className="flex items-center justify-between gap-2 border-b border-[#232236] pb-2">
            <div className="flex items-center gap-1.5 font-bold text-[#f5de8f]">
              <Landmark className="w-4 h-4 text-[#d4af37]" />
              <span>Transferencia (Bs.)</span>
            </div>
            <CopyMiniBtn
              copyKey="tb_all"
              value={`Transferencia Bancaria - ${config.bankTransfer.bankName}\nCuenta (${config.bankTransfer.accountType}): ${config.bankTransfer.accountNumber}\nC.I./RIF: ${config.bankTransfer.documentId}\nTitular: ${config.bankTransfer.holderName}`}
              label="Transferencia"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Banco</label>
              <CopyMiniBtn copyKey="tb_bank" value={config.bankTransfer.bankName} label="Banco" />
            </div>
            <input
              type="text"
              value={config.bankTransfer.bankName}
              onChange={(e) =>
                onChange({
                  ...config,
                  bankTransfer: { ...config.bankTransfer, bankName: e.target.value },
                })
              }
              placeholder="Ej. Banco Mercantil (0105)"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Número de Cuenta</label>
              <CopyMiniBtn
                copyKey="tb_acc"
                value={config.bankTransfer.accountNumber}
                label="Número de Cuenta"
              />
            </div>
            <input
              type="text"
              value={config.bankTransfer.accountNumber}
              onChange={(e) =>
                onChange({
                  ...config,
                  bankTransfer: { ...config.bankTransfer, accountNumber: e.target.value },
                })
              }
              placeholder="0105-0000-00-0000000000"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-amber-200 font-mono-numbers focus:outline-none focus:border-[#d4af37]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[11px] text-gray-400 block mb-0.5">Tipo de Cuenta</label>
              <select
                value={config.bankTransfer.accountType}
                onChange={(e) =>
                  onChange({
                    ...config,
                    bankTransfer: {
                      ...config.bankTransfer,
                      accountType: e.target.value as 'Corriente' | 'Ahorro',
                    },
                  })
                }
                className="w-full px-2 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-[#d4af37]"
              >
                <option value="Corriente">Corriente</option>
                <option value="Ahorro">Ahorro</option>
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-0.5">
                <label className="text-[11px] text-gray-400">Cédula / RIF</label>
                <CopyMiniBtn
                  copyKey="tb_doc"
                  value={config.bankTransfer.documentId}
                  label="Cédula/RIF"
                />
              </div>
              <input
                type="text"
                value={config.bankTransfer.documentId}
                onChange={(e) =>
                  onChange({
                    ...config,
                    bankTransfer: {
                      ...config.bankTransfer,
                      documentId: e.target.value.toUpperCase(),
                    },
                  })
                }
                placeholder="J-50123456-0"
                className="w-full px-2 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white font-mono-numbers uppercase focus:outline-none focus:border-[#d4af37]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Titular</label>
              <CopyMiniBtn
                copyKey="tb_holder"
                value={config.bankTransfer.holderName}
                label="Titular"
              />
            </div>
            <input
              type="text"
              value={config.bankTransfer.holderName}
              onChange={(e) =>
                onChange({
                  ...config,
                  bankTransfer: { ...config.bankTransfer, holderName: e.target.value },
                })
              }
              placeholder="Nombre o Razón Social"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-[#d4af37]"
            />
          </div>
        </div>

        {/* Pagos en Divisas (Zelle / Binance Pay / Efectivo) */}
        <div className="space-y-2.5 p-3.5 rounded-xl bg-[#11111a] border border-emerald-500/35">
          <div className="flex items-center justify-between gap-2 border-b border-[#232236] pb-2">
            <div className="flex items-center gap-1.5 font-bold text-emerald-300">
              <DollarSign className="w-4 h-4" />
              <span>Divisas (Zelle / Binance)</span>
            </div>
            <CopyMiniBtn
              copyKey="fx_all"
              value={`Zelle: ${config.foreignCurrency.zelleEmail} (${config.foreignCurrency.zelleHolder})\nBinance Pay: ${config.foreignCurrency.binanceIdOrEmail}\nEfectivo USD: ${config.foreignCurrency.cashNotes}`}
              label="Divisas"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Correo Zelle</label>
              <CopyMiniBtn
                copyKey="fx_zelle"
                value={config.foreignCurrency.zelleEmail}
                label="Correo Zelle"
              />
            </div>
            <input
              type="text"
              value={config.foreignCurrency.zelleEmail}
              onChange={(e) =>
                onChange({
                  ...config,
                  foreignCurrency: {
                    ...config.foreignCurrency,
                    zelleEmail: e.target.value,
                  },
                })
              }
              placeholder="pagos@empresa.com"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Titular Zelle</label>
              <CopyMiniBtn
                copyKey="fx_zelle_holder"
                value={config.foreignCurrency.zelleHolder}
                label="Titular Zelle"
              />
            </div>
            <input
              type="text"
              value={config.foreignCurrency.zelleHolder}
              onChange={(e) =>
                onChange({
                  ...config,
                  foreignCurrency: {
                    ...config.foreignCurrency,
                    zelleHolder: e.target.value,
                  },
                })
              }
              placeholder="Titular de la cuenta Zelle"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-0.5">
              <label className="text-[11px] text-gray-400">Binance Pay (ID / Correo)</label>
              <CopyMiniBtn
                copyKey="fx_binance"
                value={config.foreignCurrency.binanceIdOrEmail}
                label="Binance Pay"
              />
            </div>
            <input
              type="text"
              value={config.foreignCurrency.binanceIdOrEmail}
              onChange={(e) =>
                onChange({
                  ...config,
                  foreignCurrency: {
                    ...config.foreignCurrency,
                    binanceIdOrEmail: e.target.value,
                  },
                })
              }
              placeholder="Pay ID o correo Binance"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-emerald-200 focus:outline-none focus:border-emerald-400"
            />
          </div>

          <div>
            <label className="text-[11px] text-gray-400 block mb-0.5">
              Efectivo USD / Instrucciones
            </label>
            <input
              type="text"
              value={config.foreignCurrency.cashNotes}
              onChange={(e) =>
                onChange({
                  ...config,
                  foreignCurrency: {
                    ...config.foreignCurrency,
                    cashNotes: e.target.value,
                  },
                })
              }
              placeholder="Instrucciones de recepción en efectivo"
              className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-gray-200 focus:outline-none focus:border-emerald-400"
            />
          </div>
        </div>
      </div>

      {/* Telegram / WhatsApp Contact Block */}
      <div className="p-3.5 rounded-xl bg-[#11111a] border border-sky-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-sky-950/70 border border-sky-500/40 text-sky-300 shrink-0">
            <MessageCircle className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-white">
              Contacto para Reporte de Pago y Soporte (Telegram / WhatsApp)
            </div>
            <p className="text-[11px] text-gray-400">
              Número con código de país (ej. +584126539211) donde el cliente enviará su comprobante o consultará planes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:w-80">
          <input
            type="text"
            value={config.whatsappSupportNumber}
            onChange={(e) =>
              onChange({
                ...config,
                whatsappSupportNumber: e.target.value,
              })
            }
            placeholder="584126539211"
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#0b0b11] border border-[#333248] text-white font-mono-numbers focus:outline-none focus:border-sky-400"
          />
          <CopyMiniBtn
            copyKey="wa_num"
            value={sanitizedWhatsapp ? `+${sanitizedWhatsapp}` : config.whatsappSupportNumber}
            label="Telegram / Contacto"
          />
        </div>
      </div>

      {showSaveActions && (onSave || onCancel) && (
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-xl bg-[#222133] hover:bg-[#2c2b42] text-gray-300 font-semibold cursor-pointer"
            >
              Cancelar
            </button>
          )}
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold flex items-center gap-1.5 cursor-pointer shadow"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar Datos de Cobro</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
