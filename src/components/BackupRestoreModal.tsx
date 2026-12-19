/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Download,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  X,
  FileJson,
  RefreshCw,
} from 'lucide-react';
import {
  BackupPayload,
  BackupSummary,
  parseAndValidateBackup,
} from '../utils/backupService';
import { PLANS_CATALOG } from '../config/plansConfig';

interface Props {
  isOpen: boolean;
  initialTab?: 'export' | 'restore';
  initialFileContent?: string | null;
  activeCompanyName: string;
  activeCompanyRif: string;
  fiscalPeriod: string;
  bcvRate: number;
  stats: {
    companiesCount: number;
    entriesCount: number;
    invoicesCount: number;
    inventoryCount: number;
    employeesCount: number;
    cashBoxesCount: number;
    productionOrdersCount?: number;
  };
  onClose: () => void;
  onExportBackup: () => string | void;
  onConfirmRestore: (payload: BackupPayload) => Promise<void> | void;
}

export const BackupRestoreModal: React.FC<Props> = ({
  isOpen,
  initialTab = 'export',
  initialFileContent = null,
  activeCompanyName,
  activeCompanyRif,
  fiscalPeriod,
  bcvRate,
  stats,
  onClose,
  onExportBackup,
  onConfirmRestore,
}) => {
  const [activeTab, setActiveTab] = useState<'export' | 'restore'>(initialTab);
  const [pendingPayload, setPendingPayload] = useState<BackupPayload | null>(null);
  const [pendingSummary, setPendingSummary] = useState<BackupSummary | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [exportSuccessName, setExportSuccessName] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setParseError(null);
    setExportSuccessName(null);
    if (initialFileContent) {
      const res = parseAndValidateBackup(initialFileContent);
      if (res.valid) {
        setPendingPayload(res.payload);
        setPendingSummary(res.summary);
        setSelectedFileName('Archivo de respaldo seleccionado');
        setActiveTab('restore');
      } else {
        setPendingPayload(null);
        setPendingSummary(null);
        setParseError(res.error);
        setActiveTab('restore');
      }
    } else {
      setPendingPayload(null);
      setPendingSummary(null);
      setSelectedFileName('');
    }
  }, [isOpen, initialTab, initialFileContent]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFileName(file.name);
    setParseError(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const res = parseAndValidateBackup(text || '');
      if (res.valid) {
        setPendingPayload(res.payload);
        setPendingSummary(res.summary);
      } else {
        setPendingPayload(null);
        setPendingSummary(null);
        setParseError(res.error);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleTriggerExport = () => {
    const fileName = onExportBackup();
    setExportSuccessName(
      typeof fileName === 'string' && fileName
        ? fileName
        : `ContabilidadFacil_Respaldo_${activeCompanyRif}.json`
    );
  };

  const handleExecuteRestore = async () => {
    if (!pendingPayload) return;
    setIsRestoring(true);
    setParseError(null);
    try {
      await onConfirmRestore(pendingPayload);
      onClose();
    } catch (err: any) {
      setParseError(
        err?.message || 'Ocurrió un error al restaurar el respaldo. Intente nuevamente.'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Respaldo y Restauración de Datos"
    >
      <div className="bg-[#12121a] border border-[#d4af37]/50 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden text-white flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#181724] border-b border-[#28273a] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 shrink-0">
              <FileJson className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-serif-cpa text-base sm:text-lg font-bold text-[#f5de8f] truncate">
                Respaldo y Restauración de Datos
              </h3>
              <p className="text-xs text-gray-400 truncate">
                Copia de seguridad completa en formato JSON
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

        {/* Segmented Tabs */}
        <div className="px-5 pt-4 shrink-0">
          <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#181822] border border-[#2a293d] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('export')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'export'
                  ? 'bg-[#d4af37] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Respaldar (Exportar JSON)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('restore')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'restore'
                  ? 'bg-[#d4af37] text-black shadow'
                  : 'text-gray-300 hover:text-white'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Restaurar (Importar JSON)</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {activeTab === 'export' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-[#181824] border border-[#2a293d] space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Instantánea de la sesión actual
                    </div>
                    <p className="text-gray-400 mt-0.5">
                      Incluye empresas, asientos contables, facturas fiscales, inventario CPP,
                      nómina, cajas, terceros, configuraciones, plan, tasa BCV y período.
                    </p>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#252438] font-mono-numbers">
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">Empresa Activa</span>
                    <span className="font-semibold text-amber-200 truncate block">
                      {activeCompanyName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">Período / Tasa BCV</span>
                    <span className="font-semibold text-white">
                      {fiscalPeriod} · Bs. {bcvRate.toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">Empresas</span>
                    <span className="font-semibold text-white">{stats.companiesCount}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">Asientos Diario</span>
                    <span className="font-semibold text-emerald-300">{stats.entriesCount}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">Facturas IVA</span>
                    <span className="font-semibold text-white">{stats.invoicesCount}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-gray-400 block font-sans">
                      Inventario / Nómina / Producción
                    </span>
                    <span className="font-semibold text-white">
                      {stats.inventoryCount} prod. · {stats.employeesCount} trab. ·{' '}
                      {stats.productionOrdersCount ?? 0} órd.
                    </span>
                  </div>
                </div>
              </div>

              {exportSuccessName && (
                <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-600/50 text-emerald-200 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    Archivo descargado: <strong className="font-mono">{exportSuccessName}</strong>
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="button"
                  onClick={handleTriggerExport}
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold flex items-center gap-2 shadow-lg shadow-[#d4af37]/20 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Respaldar Datos (Exportar JSON)</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* File selector */}
              <label className="block p-5 rounded-xl border border-dashed border-[#d4af37]/50 bg-[#171622] hover:bg-[#1e1d2d] text-center cursor-pointer transition-colors">
                <Upload className="w-7 h-7 text-[#d4af37] mx-auto mb-2" />
                <div className="text-sm font-semibold text-white">
                  {selectedFileName || 'Seleccionar archivo de respaldo (.json)'}
                </div>
                <p className="text-[11px] text-gray-400 mt-1">
                  Podrás revisar el contenido del respaldo antes de confirmar la sobrescritura.
                </p>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              {parseError && (
                <div className="p-3 rounded-xl bg-red-950/40 border border-red-600/50 text-red-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}

              {pendingSummary && pendingPayload && (
                <div className="p-4 rounded-xl bg-[#181824] border border-amber-500/50 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="font-bold text-amber-200 text-sm">
                        Confirmación requerida antes de restaurar
                      </h4>
                      <p className="text-gray-300 mt-0.5">
                        Al confirmar, se sobrescribirán los datos actuales de tu sesión local y en
                        la nube con la copia seleccionada.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-[#2a293d] font-mono-numbers">
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">Fecha Respaldo</span>
                      <span className="text-white font-semibold">
                        {new Date(pendingSummary.exportedAt).toLocaleString('es-VE')}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">Empresa Activa</span>
                      <span className="text-amber-200 font-semibold truncate block">
                        {pendingSummary.activeCompanyName}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">Período / Tasa</span>
                      <span className="text-white font-semibold">
                        {pendingSummary.fiscalPeriod} · Bs. {pendingSummary.bcvRate.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">Empresas</span>
                      <span className="text-white font-semibold">{pendingSummary.companiesCount}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">Asientos / Facturas</span>
                      <span className="text-emerald-300 font-semibold">
                        {pendingSummary.entriesCount} / {pendingSummary.invoicesCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-[11px] text-gray-400 block font-sans">
                        Inventario / Nómina / Producción
                      </span>
                      <span className="text-white font-semibold">
                        {pendingSummary.inventoryCount} / {pendingSummary.employeesCount} /{' '}
                        {pendingSummary.productionOrdersCount ?? 0}
                      </span>
                    </div>
                  </div>

                  {pendingSummary.planId && PLANS_CATALOG[pendingSummary.planId] && (
                    <div className="text-[11px] text-gray-300 pt-1">
                      Plan guardado en el respaldo:{' '}
                      <strong className="text-[#f5de8f]">
                        {PLANS_CATALOG[pendingSummary.planId].name}
                      </strong>
                    </div>
                  )}

                  {pendingSummary.companyNames.length > 0 && (
                    <div className="text-[11px] text-gray-400">
                      Entidades incluidas: {pendingSummary.companyNames.join(' · ')}
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-[#2a293d]">
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={() => {
                        setPendingPayload(null);
                        setPendingSummary(null);
                        setSelectedFileName('');
                      }}
                      className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isRestoring}
                      onClick={handleExecuteRestore}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-bold flex items-center gap-2 shadow-lg cursor-pointer whitespace-nowrap"
                    >
                      {isRestoring ? (
                        <RefreshCw className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {isRestoring ? 'Restaurando...' : 'Confirmar y Restaurar Respaldo'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
