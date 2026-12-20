/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { SubscriptionPlanId, UserAccount } from '../types/accounting';
import { StorageService } from '../services/storageService';
import {
  PLANS_CATALOG,
  PLANS_LIST,
  persistLocalPlan,
  resolveUserPlan,
} from '../config/plansConfig';
import { BrandLogo } from './BrandLogo';

interface UserProfileModalProps {
  isOpen: boolean;
  user?: UserAccount | null;
  firebaseUid?: string;
  activePlanId?: SubscriptionPlanId;
  onSelectPlan?: (planId: SubscriptionPlanId) => Promise<void> | void;
  onOpenPlanModal?: (tab?: 'planes' | 'pago' | 'reportar' | 'licencia') => void;
  onOpenBackupModal?: (tab: 'export' | 'restore') => void;
  onClose: () => void;
  onUserSaved: (user: UserAccount) => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  user,
  activePlanId,
  onSelectPlan,
  onOpenPlanModal,
  onOpenBackupModal,
  onClose,
  onUserSaved,
}) => {
  const [currentUser, setCurrentUser] = useState<UserAccount>(() => StorageService.getUser());
  const [name, setName] = useState('');
  const [cpcNumber, setCpcNumber] = useState('');
  const [rif, setRif] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'contador' | 'cliente'>('contador');
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('firma_contable');
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const storedUser = user || StorageService.getUser();
      setCurrentUser(storedUser);
      setName(storedUser.name || '');
      setCpcNumber(storedUser.cpcNumber || '');
      setRif(storedUser.rif || '');
      setEmail(storedUser.email || '');
      setPhone(storedUser.phone || '');
      setRole(storedUser.role || 'contador');
      setSelectedPlan(activePlanId || resolveUserPlan(storedUser));
      setSavedSuccess(false);
    }
  }, [isOpen, user, activePlanId]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    const updated: UserAccount = {
      ...currentUser,
      name: name.trim(),
      cpcNumber: cpcNumber.trim(),
      rif: rif.trim().toUpperCase(),
      email: email.trim(),
      phone: phone.trim(),
      role,
      planId: selectedPlan,
    };

    StorageService.setUser(updated);
    persistLocalPlan(selectedPlan);
    if (onSelectPlan) {
      await onSelectPlan(selectedPlan);
    }
    onUserSaved(updated);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      onClose();
    }, 900);
  };

  const handleClear = () => {
    setName('');
    setCpcNumber('');
    setRif('');
    setEmail('');
    setPhone('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-slate-900 via-amber-950/20 to-slate-900 border-b border-slate-800 shrink-0">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-3">
              <BrandLogo size="md" alt="Logotipo oficial de Contabilidad Fácil" />
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-100">
                  Perfil Profesional, Plan y Respaldo
                </h3>
                <p className="text-xs text-slate-400">
                  Datos del Contador/Responsable, control de plan SaaS y copias de seguridad
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-200 transition-colors p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              title="Cerrar"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {savedSuccess && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-300 text-xs sm:text-sm font-medium flex items-center space-x-2">
              <svg
                className="w-5 h-5 text-emerald-400 shrink-0"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M5 13l4 4L19 7"
                />
              </svg>
              <span>¡Perfil y plan guardados exitosamente!</span>
            </div>
          )}

          {/* Plan Selection / Simulation Block */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-amber-500/35 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300 block">
                  Plan Contratado / Simulador de Niveles
                </span>
                <span className="text-[11px] text-slate-400">
                  Cambia de plan para probar o activar funciones inmediatamente
                </span>
              </div>
              <span className="text-[11px] font-semibold text-white font-mono tabular-nums">
                Activo: {PLANS_CATALOG[selectedPlan].name} ({PLANS_CATALOG[selectedPlan].priceLabel})
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {PLANS_LIST.map((plan) => {
                const isActive = selectedPlan === plan.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlan(plan.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isActive
                        ? 'bg-amber-500/15 border-amber-400 text-white shadow'
                        : 'bg-slate-900 hover:bg-slate-800/80 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold">{plan.name}</span>
                      <span className="text-[10px] font-mono tabular-nums text-amber-300 whitespace-nowrap">
                        {plan.priceLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1">
                      {plan.maxCompaniesLabel}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300 leading-snug">
                {PLANS_CATALOG[selectedPlan].summary}
              </p>
              {onOpenPlanModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPlanModal('licencia');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-xs font-semibold text-amber-200 cursor-pointer whitespace-nowrap"
                >
                  Suscribirse / Activar Licencia
                </button>
              )}
            </div>
          </div>

          {/* Backup Shortcut Block */}
          {onOpenBackupModal && (
            <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-slate-300">
                <strong className="text-white block">Respaldo y Restauración (JSON)</strong>
                <span className="text-[11px] text-slate-400">
                  Descarga o recupera una copia completa de tu contabilidad.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBackupModal('export');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  Respaldar JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenBackupModal('restore');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-semibold text-emerald-300 cursor-pointer whitespace-nowrap"
                >
                  Restaurar JSON
                </button>
              </div>
            </div>
          )}

          {/* Profile Info */}
          <div className="px-3 py-2 bg-amber-500/5 border border-amber-500/20 rounded-xl text-[11px] text-amber-300/90">
            <strong>Sin datos ficticios:</strong> Si no ingresa sus datos personales, la aplicación no
            inventará nombres ni números de CPC en los estados financieros oficiales.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Nombre y Apellidos
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Lic. Carlos Mendoza Pérez"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Rol de Acceso
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as 'contador' | 'cliente')}
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-amber-500"
              >
                <option value="contador">Contador Colegiado</option>
                <option value="cliente">Cliente / Gerente</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Número de CPC
              </label>
              <input
                type="text"
                value={cpcNumber}
                onChange={(e) => setCpcNumber(e.target.value)}
                placeholder="Ej. CPC N° 84.192"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                RIF Personal / Profesional
              </label>
              <input
                type="text"
                value={rif}
                onChange={(e) => setRif(e.target.value)}
                placeholder="Ej. V-14892301-5"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Correo Electrónico
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contador@despacho.com"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1">
                Teléfono de Contacto
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ej. 0414-123.45.67"
                className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="pt-3 border-t border-slate-800 flex flex-col-reverse sm:flex-row items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={handleClear}
              className="w-full sm:w-auto px-3.5 py-2 text-xs font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl border border-transparent transition-colors text-center cursor-pointer"
            >
              Limpiar campos personales
            </button>

            <div className="w-full sm:w-auto flex items-center space-x-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-none px-4 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 rounded-xl border border-slate-700 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 sm:flex-none px-5 py-2.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 rounded-xl shadow-lg shadow-amber-500/20 transition-all cursor-pointer"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
