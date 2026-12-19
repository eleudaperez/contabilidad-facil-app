/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  X,
  RefreshCw,
  Calendar,
  DollarSign,
  CheckCircle2,
  AlertTriangle,
  Clock,
  ArrowRightLeft,
  Plus,
  Trash2,
  Edit2,
  Info,
  ShieldCheck,
  Check,
  Search,
} from 'lucide-react';
import { BcvRateRecord } from '../types/accounting';
import { BcvRateService, RateLookupResult } from '../services/BcvRateService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  currentRate: number;
  rateSource: 'AUTO' | 'MANUAL';
  onRateUpdated: (newRate: number, source: 'AUTO' | 'MANUAL') => void;
}

export const BcvHistoryModal: React.FC<Props> = ({
  isOpen,
  onClose,
  currentRate,
  rateSource,
  onRateUpdated,
}) => {
  const [historyList, setHistoryList] = useState<BcvRateRecord[]>([]);
  const [activeRecord, setActiveRecord] = useState<BcvRateRecord>(
    BcvRateService.getCurrentRateRecord()
  );
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Quick Date Simulator State
  const [simDate, setSimDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [simLookup, setSimLookup] = useState<RateLookupResult | null>(null);
  const [simAmountUsd, setSimAmountUsd] = useState<string>('100.00');

  // Add / Edit Record Form State
  const [isAddingRate, setIsAddingRate] = useState(false);
  const [editDate, setEditDate] = useState(new Date().toISOString().split('T')[0]);
  const [editRate, setEditRate] = useState(currentRate.toString());
  const [editNotes, setEditNotes] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDeviationConfirm, setPendingDeviationConfirm] = useState<{
    rate: number;
    warning: string;
  } | null>(null);
  const [dateToDeleteConfirm, setDateToDeleteConfirm] = useState<string | null>(null);

  // Load data
  const refreshModalData = () => {
    const list = BcvRateService.getHistoryList();
    const curr = BcvRateService.getCurrentRateRecord();
    setHistoryList(list);
    setActiveRecord(curr);

    const lookup = BcvRateService.getRateForDate(simDate);
    setSimLookup(lookup);
  };

  useEffect(() => {
    if (isOpen) {
      refreshModalData();
    }
  }, [isOpen, simDate]);

  if (!isOpen) return null;

  // Handle live re-sync with BCV official API
  const handleForceSync = async () => {
    setIsRefreshing(true);
    setSyncFeedback(null);
    try {
      const res = await BcvRateService.fetchOfficialTodayRate({ force: true });
      if (res.success) {
        setSyncFeedback({
          type: 'success',
          text: `Sincronización exitosa: Bs. ${res.rate.toFixed(2)} (${res.record.provider || 'BCV Oficial'})`,
        });
        onRateUpdated(res.rate, 'AUTO');
        refreshModalData();
      } else {
        setSyncFeedback({
          type: 'error',
          text: `${res.message}. Puede seguir usando la tasa manual de respaldo.`,
        });
      }
    } catch {
      setSyncFeedback({
        type: 'error',
        text: 'Error inesperado al contactar la API. Modo de respaldo manual activo.',
      });
    } finally {
      setIsRefreshing(false);
      setTimeout(() => setSyncFeedback(null), 6000);
    }
  };

  const persistCustomRate = (val: number) => {
    const saved = BcvRateService.saveRateForDate(
      editDate,
      val,
      'MANUAL',
      editNotes.trim() || 'Ajuste manual del usuario',
      'Usuario (Manual)'
    );

    const today = new Date().toISOString().split('T')[0];
    if (saved.date === today) {
      onRateUpdated(saved.rate, 'MANUAL');
    }

    setSyncFeedback({
      type: 'info',
      text: `Tasa para el ${saved.date} guardada como Bs. ${saved.rate.toFixed(2)} (Manual).`,
    });

    setFormError(null);
    setPendingDeviationConfirm(null);
    setIsAddingRate(false);
    setEditNotes('');
    refreshModalData();
  };

  // Handle saving new or edited date rate with 20% common-sense validation
  const handleSaveCustomRate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const val = parseFloat(editRate);
    if (!Number.isFinite(val) || val <= 0) {
      setFormError('Por favor ingrese un valor de tasa válido mayor a cero.');
      return;
    }

    // Common sense validation: if rate differs by > 20% from nearest date rate, warn user
    const validation = BcvRateService.validateRateAgainstHistory(val, editDate);
    if (!validation.isValid) {
      setPendingDeviationConfirm({
        rate: val,
        warning: validation.warning || 'La tasa ingresada difiere más de 20% del histórico cercano.',
      });
      return;
    }

    persistCustomRate(val);
  };

  // Sync entire authentic BCV history from API
  const handleSyncFullHistory = async () => {
    setIsRefreshing(true);
    setSyncFeedback(null);
    try {
      const res = await BcvRateService.syncHistoricalRates();
      setSyncFeedback({
        type: res.success ? 'success' : 'info',
        text: res.message,
      });
      refreshModalData();
    } catch {
      setSyncFeedback({
        type: 'error',
        text: 'Error al contactar el servicio de histórico BCV.',
      });
    } finally {
      setIsRefreshing(false);
      setTimeout(() => setSyncFeedback(null), 6000);
    }
  };

  const handleDeleteRate = (dateToDelete: string) => {
    setDateToDeleteConfirm(dateToDelete);
  };

  const confirmDeleteRate = () => {
    if (!dateToDeleteConfirm) return;
    BcvRateService.deleteRateForDate(dateToDeleteConfirm);
    setSyncFeedback({
      type: 'info',
      text: `Registro histórico de tasa del ${dateToDeleteConfirm} eliminado.`,
    });
    setDateToDeleteConfirm(null);
    refreshModalData();
  };

  const filteredHistory = historyList.filter(
    (item) =>
      item.date.includes(tableSearch) ||
      (item.notes && item.notes.toLowerCase().includes(tableSearch.toLowerCase())) ||
      (item.provider && item.provider.toLowerCase().includes(tableSearch.toLowerCase()))
  );

  const parsedSimUsd = parseFloat(simAmountUsd) || 0;
  const simConvertedVes = simLookup ? (parsedSimUsd * simLookup.rate).toFixed(2) : '0.00';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-[#12121a] border border-[#d4af37]/60 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col shadow-2xl text-white overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#242232] flex items-center justify-between bg-[#161522]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-[#d4af37]/20 border border-[#d4af37]/40 flex items-center justify-center text-[#e9cf85]">
              <DollarSign className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h2 className="font-serif-cpa text-base sm:text-lg font-bold text-white flex items-center gap-2">
                Tasa Oficial BCV & Histórico Diario
                <span className="text-[10px] bg-[#d4af37]/15 text-[#f1d78a] border border-[#d4af37]/30 px-2 py-0.5 rounded font-mono font-medium">
                  bcv.org.ve
                </span>
              </h2>
              <p className="text-xs text-gray-400">
                Sincronización automática en tiempo real con respaldo manual e historial por fecha de operación
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-[#252336] transition-colors"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1 text-xs">
          {/* Feedback Toast */}
          {syncFeedback && (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between gap-3 animate-in slide-in-from-top-2 duration-200 ${
                syncFeedback.type === 'success'
                  ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-200'
                  : syncFeedback.type === 'error'
                  ? 'bg-red-950/70 border-red-500/60 text-red-200'
                  : 'bg-amber-950/70 border-amber-500/60 text-amber-200'
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                {syncFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : syncFeedback.type === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <span>{syncFeedback.text}</span>
              </div>
              <button
                onClick={() => setSyncFeedback(null)}
                className="text-xs underline hover:no-underline text-gray-300"
              >
                Ocultar
              </button>
            </div>
          )}

          {/* Top Hero Card: Current Rate Status */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Rate display */}
            <div className="md:col-span-2 bg-[#181726] border border-[#2e2c42] rounded-xl p-4 flex flex-col justify-between relative overflow-hidden">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold block mb-1">
                    Tasa Oficial del Día (USD / VES)
                  </span>
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-black font-mono-numbers text-[#f7e096]">
                      Bs. {activeRecord.rate.toFixed(2)}
                    </span>
                    <span className="text-xs text-gray-400 font-mono-numbers">VES / 1 USD</span>
                  </div>
                </div>

                {/* Badge: Automatic vs Manual */}
                <div className="flex flex-col items-end gap-1">
                  {activeRecord.source === 'AUTO' ? (
                    <span className="inline-flex items-center gap-1.5 bg-emerald-950/80 border border-emerald-500/50 text-emerald-300 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                      BCV Oficial (Automático)
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 bg-amber-950/80 border border-amber-500/60 text-amber-300 px-2.5 py-1 rounded-full text-[11px] font-bold shadow-sm">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                      Tasa Manual (Usuario)
                    </span>
                  )}
                  <span className="text-[10px] text-gray-400 font-mono">
                    Fecha: {activeRecord.date}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#29273c] flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>
                    Fuente:{' '}
                    <strong className="text-white">
                      {activeRecord.provider || 'Banco Central de Venezuela'}
                    </strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-gray-400" />
                  <span>
                    Actualizado:{' '}
                    {new Date(activeRecord.lastUpdated).toLocaleDateString('es-VE', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="bg-[#181726] border border-[#2e2c42] rounded-xl p-4 flex flex-col justify-between gap-3">
              <div>
                <span className="text-[11px] uppercase tracking-wider text-gray-400 font-semibold block mb-2">
                  Control de Sincronización
                </span>
                <p className="text-[11px] text-gray-300 leading-relaxed">
                  Si el BCV emitió una nueva tasa o desea forzar la consulta en vivo:
                </p>
              </div>

              <div className="space-y-2">
                <button
                  onClick={handleForceSync}
                  disabled={isRefreshing}
                  className="w-full py-2 px-3 rounded-lg bg-emerald-900/40 hover:bg-emerald-800/60 border border-emerald-500/50 text-emerald-200 hover:text-white font-semibold flex items-center justify-center gap-2 transition-all shadow"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-emerald-400 ${isRefreshing ? 'animate-spin' : ''}`}
                  />
                  <span>{isRefreshing ? 'Consultando BCV...' : 'Sincronizar con BCV Ahora'}</span>
                </button>

                <button
                  onClick={handleSyncFullHistory}
                  disabled={isRefreshing}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#201f30] hover:bg-[#2c2b42] border border-[#3b3855] text-cyan-300 hover:text-white font-medium flex items-center justify-center gap-2 transition-all text-xs"
                  title="Descargar y sincronizar todas las cotizaciones históricas oficiales publicadas por el BCV"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${isRefreshing ? 'animate-spin' : ''}`} />
                  <span>Sincronizar Histórico Completo BCV</span>
                </button>

                <button
                  onClick={() => {
                    setEditDate(new Date().toISOString().split('T')[0]);
                    setEditRate(activeRecord.rate.toString());
                    setEditNotes('Ajuste manual del usuario para hoy');
                    setIsAddingRate(true);
                  }}
                  className="w-full py-2 px-3 rounded-lg bg-[#252336] hover:bg-[#322f48] border border-[#3b3855] text-amber-200 hover:text-white font-medium flex items-center justify-center gap-2 transition-all"
                >
                  <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ingresar Tasa Manual para Hoy</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Date Simulator: "Consulta de Tasa por Fecha de Operación" */}
          <div className="bg-[#161524] border border-[#d4af37]/30 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#d4af37]" />
                <h3 className="font-semibold text-white text-xs sm:text-sm">
                  Simulador de Conversión por Fecha de Documento
                </h3>
              </div>
              <span className="text-[11px] text-amber-300/80 bg-amber-950/40 border border-amber-600/30 px-2 py-0.5 rounded font-mono">
                Regla Fiscal SENIAT / COT
              </span>
            </div>

            <p className="text-gray-300 text-[11px] leading-relaxed">
              Las facturas de compra/venta y asientos de meses anteriores deben convertirse con la
              tasa oficial vigente en <strong>su propia fecha de emisión</strong>, no con la del día de hoy.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="text-gray-400 block mb-1 font-medium">
                  Fecha de la Operación / Factura:
                </label>
                <input
                  type="date"
                  value={simDate}
                  onChange={(e) => setSimDate(e.target.value)}
                  className="w-full bg-[#0e0e15] border border-[#3a3752] rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1 font-medium">Monto a Convertir (USD $):</label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-gray-500 font-mono">$</span>
                  <input
                    type="number"
                    step="0.01"
                    value={simAmountUsd}
                    onChange={(e) => setSimAmountUsd(e.target.value)}
                    className="w-full bg-[#0e0e15] border border-[#3a3752] rounded-lg pl-7 pr-3 py-1.5 text-emerald-300 font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              <div>
                <label className="text-gray-400 block mb-1 font-medium">Equivalente en Bolívares (VES):</label>
                <div className="w-full bg-[#0e0e15] border border-[#d4af37]/50 rounded-lg px-3 py-1.5 text-[#f5de8f] font-mono font-bold flex items-center justify-between">
                  {simLookup && simLookup.hasRate && simLookup.rate > 0 ? (
                    <>
                      <span>Bs. {Number(simConvertedVes).toLocaleString('es-VE', { minimumFractionDigits: 2 })}</span>
                      <span className="text-[10px] text-gray-400 font-normal">
                        @ {simLookup.rate.toFixed(2)}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-amber-300 font-normal">
                      Sin tasa, pendiente
                    </span>
                  )}
                </div>
              </div>
            </div>

            {simLookup && (
              <div className="text-[11px] rounded-lg border p-2.5 bg-[#1c1b2c]">
                {simLookup.hasRate && simLookup.rate > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-gray-300">
                    <div className="flex items-start sm:items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5 sm:mt-0" />
                      <span>
                        {simLookup.isExact ? (
                          <>
                            Tasa registrada para el <strong>{simLookup.date}</strong>:{' '}
                            <strong className="text-emerald-300 font-mono">
                              Bs. {simLookup.rate.toFixed(2)}
                            </strong>{' '}
                            <span
                              className={`px-1.5 py-0.2 rounded font-sans text-[10px] font-bold ${
                                simLookup.source === 'AUTO'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-500/50'
                                  : 'bg-amber-950 text-amber-300 border border-amber-500/50'
                              }`}
                            >
                              {simLookup.isFallbackPreviousPublished
                                ? 'tasa vigente (última publicada) • Confirmada'
                                : simLookup.source === 'AUTO'
                                ? 'Oficial'
                                : 'Manual'}
                            </span>
                          </>
                        ) : (
                          <>
                            No hubo cotización publicada el {simLookup.targetDate} (fin de semana o feriado). Se usa la del{' '}
                            <strong>{simLookup.date}</strong>:{' '}
                            <strong className="text-amber-300 font-mono">
                              Bs. {simLookup.rate.toFixed(2)}
                            </strong>{' '}
                            <span className="bg-amber-950/90 text-amber-300 border border-amber-500/60 px-1.5 py-0.2 rounded font-sans text-[10px] font-bold">
                              tasa vigente (última publicada)
                            </span>
                          </>
                        )}
                      </span>
                    </div>

                    {!simLookup.isExact && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            BcvRateService.confirmFallbackRateForDate(
                              simLookup.targetDate,
                              simLookup.rate,
                              simLookup.source,
                              simLookup.date
                            );
                            const today = new Date().toISOString().split('T')[0];
                            if (simLookup.targetDate === today) {
                              onRateUpdated(simLookup.rate, simLookup.source);
                            }
                            setSyncFeedback({
                              type: 'success',
                              text: `Tasa vigente (última publicada del ${simLookup.date}: Bs. ${simLookup.rate.toFixed(2)}) confirmada para el ${simLookup.targetDate}.`,
                            });
                            refreshModalData();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center gap-1 transition-colors"
                        >
                          <Check className="w-3 h-3" />
                          <span>Confirmar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditDate(simLookup.targetDate);
                            setEditRate(simLookup.rate.toString());
                            setEditNotes(`Tasa manual ajustada para fin de semana/feriado (${simLookup.targetDate})`);
                            setIsAddingRate(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#2a283d] hover:bg-[#383552] border border-[#4a4668] text-amber-200 font-semibold text-[11px] flex items-center gap-1 transition-colors"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Cambiar</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-amber-200">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        Sin tasa oficial registrada para el <strong>{simLookup.targetDate}</strong>. No se calcula equivalente en dólares.
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setEditDate(simLookup.targetDate);
                        setEditRate('');
                        setEditNotes('Tasa consultada en bcv.org.ve');
                        setIsAddingRate(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs cursor-pointer shadow"
                    >
                      Ingresar Tasa de bcv.org.ve
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Manual Entry Form (collapsible) */}
          {isAddingRate && (
            <form
              onSubmit={handleSaveCustomRate}
              className="bg-[#1b1928] border border-amber-500/50 rounded-xl p-4 space-y-3 animate-in fade-in"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-amber-300 text-xs flex items-center gap-1.5">
                  <Edit2 className="w-3.5 h-3.5" />
                  Registrar o Modificar Tasa para Fecha Específica
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddingRate(false)}
                  className="text-gray-400 hover:text-white"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-gray-400 block mb-1">Fecha (YYYY-MM-DD):</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => {
                      setEditDate(e.target.value);
                      setFormError(null);
                      setPendingDeviationConfirm(null);
                    }}
                    className="w-full bg-[#0f0e17] border border-[#3c3954] rounded-lg px-3 py-1.5 text-white font-mono focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Tasa de Cambio (Bs./USD):</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    placeholder="ej. 887.30"
                    value={editRate}
                    onChange={(e) => {
                      setEditRate(e.target.value);
                      setFormError(null);
                      setPendingDeviationConfirm(null);
                    }}
                    className="w-full bg-[#0f0e17] border border-[#3c3954] rounded-lg px-3 py-1.5 text-[#f5de8f] font-mono font-bold focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="text-gray-400 block mb-1">Nota u Origen:</label>
                  <input
                    type="text"
                    placeholder="ej. Tasa según gaceta o acuerdo comercial"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full bg-[#0f0e17] border border-[#3c3954] rounded-lg px-3 py-1.5 text-gray-200 focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              {formError && (
                <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {pendingDeviationConfirm && (
                <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/50 text-amber-200 text-xs space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>{pendingDeviationConfirm.warning} ¿Desea guardar esta tasa de todas formas?</span>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setPendingDeviationConfirm(null)}
                      className="px-3 py-1 rounded-lg bg-[#262438] text-gray-300 font-medium"
                    >
                      Corregir
                    </button>
                    <button
                      type="button"
                      onClick={() => persistCustomRate(pendingDeviationConfirm.rate)}
                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold"
                    >
                      Sí, Guardar de Todas Formas
                    </button>
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddingRate(false);
                    setFormError(null);
                    setPendingDeviationConfirm(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#262438] hover:bg-[#322f48] text-gray-300 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  Guardar Tasa Manual
                </button>
              </div>
            </form>
          )}

          {dateToDeleteConfirm && (
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/50 text-xs text-rose-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>¿Desea eliminar el registro histórico de tasa del <strong>{dateToDeleteConfirm}</strong>?</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 justify-end">
                <button
                  type="button"
                  onClick={() => setDateToDeleteConfirm(null)}
                  className="px-3 py-1 rounded-lg bg-[#262438] text-gray-300 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteRate}
                  className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold"
                >
                  Sí, Eliminar
                </button>
              </div>
            </div>
          )}

          {/* History Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-gray-400" />
                <h3 className="font-semibold text-white text-xs sm:text-sm">
                  Histórico de Tasas Registradas ({historyList.length} fechas)
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {/* Search */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Buscar fecha..."
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    className="pl-8 pr-3 py-1 rounded-lg bg-[#181726] border border-[#322f46] text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37] w-36 sm:w-48"
                  />
                </div>

                {!isAddingRate && (
                  <button
                    onClick={() => {
                      setEditDate(new Date().toISOString().split('T')[0]);
                      setEditRate(currentRate.toString());
                      setEditNotes('');
                      setIsAddingRate(true);
                    }}
                    className="py-1 px-2.5 rounded-lg bg-[#211f32] hover:bg-[#2e2a44] border border-[#3c3856] text-[#f1d78a] hover:text-white flex items-center gap-1 font-medium transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Agregar Fecha</span>
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[#151422] border border-[#27253a] rounded-xl overflow-hidden shadow-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#1b192c] border-b border-[#2d2b42] text-[11px] text-gray-400 uppercase tracking-wider font-semibold">
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3 text-right">Tasa Oficial (Bs.)</th>
                    <th className="py-2.5 px-3 text-center">Tipo de Entrada</th>
                    <th className="py-2.5 px-3 hidden sm:table-cell">Fuente / Observaciones</th>
                    <th className="py-2.5 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222033] text-xs font-mono-numbers">
                  {filteredHistory.map((item) => {
                    const isToday = item.date === new Date().toISOString().split('T')[0];
                    return (
                      <tr
                        key={item.date}
                        className={`hover:bg-[#1c1a2d] transition-colors ${
                          isToday ? 'bg-[#1e1c31]/60' : ''
                        }`}
                      >
                        <td className="py-2 px-3 font-semibold text-white flex items-center gap-1.5">
                          <span>{item.date}</span>
                          {isToday && (
                            <span className="text-[9px] bg-[#d4af37]/20 text-[#f5de8f] border border-[#d4af37]/40 px-1 rounded font-sans uppercase">
                              Hoy
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#f7e29c]">
                          Bs. {item.rate.toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-center">
                          {item.source === 'AUTO' ? (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-950/70 border border-emerald-600/40 text-emerald-300 px-2 py-0.5 rounded font-sans font-bold">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                              Oficial
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] bg-amber-950/70 border border-amber-600/40 text-amber-300 px-2 py-0.5 rounded font-sans font-bold">
                              <AlertTriangle className="w-2.5 h-2.5 text-amber-400" />
                              Manual
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-3 text-gray-300 font-sans text-[11px] hidden sm:table-cell truncate max-w-[200px]">
                          {item.notes || item.provider || 'Oficial BCV'}
                        </td>
                        <td className="py-2 px-3 text-right font-sans">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => {
                                setEditDate(item.date);
                                setEditRate(item.rate.toString());
                                setEditNotes(item.notes || '');
                                setIsAddingRate(true);
                              }}
                              className="p-1 rounded hover:bg-[#2c2944] text-gray-400 hover:text-amber-300 transition-colors"
                              title="Modificar tasa para esta fecha"
                            >
                              <Edit2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => handleDeleteRate(item.date)}
                              className="p-1 rounded hover:bg-[#2c2944] text-gray-400 hover:text-red-400 transition-colors"
                              title="Eliminar este registro"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredHistory.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-gray-500 font-sans">
                        No se encontraron tasas para el criterio de búsqueda.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#242232] bg-[#161522] flex items-center justify-between text-xs">
          <div className="text-gray-400 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#d4af37]" />
            <span>
              Si la API externa no está disponible, el sistema preserva la última tasa de respaldo y
              continúa operando con normalidad.
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#262438] hover:bg-[#34314c] text-white font-medium transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
