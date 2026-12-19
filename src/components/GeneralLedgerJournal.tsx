/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  BookOpen,
  Plus,
  Edit2,
  Trash2,
  Printer,
  Search,
  Filter,
  AlertTriangle,
  ArrowRight,
  Layers,
  Calendar,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { Company, JournalEntry, JournalLine } from '../types/accounting';
import { standardChartOfAccounts } from '../data/chartOfAccounts';
import { StorageService } from '../services/storageService';
import { exportJournalToExcel } from '../utils/excelExport';
import { BcvRateService } from '../services/BcvRateService';
import { BrandLogo } from './BrandLogo';

interface Props {
  activeCompany: Company;
  entries: JournalEntry[];
  bcvRate: number;
  onSaveEntry: (entry: JournalEntry) => void;
  onDeleteEntry: (id: string) => void;
  onOpenImportModal: () => void;
}

export const GeneralLedgerJournal: React.FC<Props> = ({
  activeCompany,
  entries,
  bcvRate,
  onSaveEntry,
  onDeleteEntry,
  onOpenImportModal,
}) => {
  const [activeTab, setActiveTab] = useState<'diario' | 'mayor'>('diario');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMayorAccount, setSelectedMayorAccount] = useState('1.1.01.03'); // Banesco default
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [entryToDelete, setEntryToDelete] = useState<JournalEntry | null>(null);
  const [showManualModal, setShowManualModal] = useState(false);
  const [quickRateEntry, setQuickRateEntry] = useState<JournalEntry | null>(null);
  const [quickRateValue, setQuickRateValue] = useState<string>('');
  const [quickRateIsManual, setQuickRateIsManual] = useState<boolean>(true);
  const [quickRateWarningConfirm, setQuickRateWarningConfirm] = useState<{
    rate: number;
    warning: string;
  } | null>(null);
  const [manualEntryError, setManualEntryError] = useState<string | null>(null);

  const handleOpenQuickRateEdit = (entry: JournalEntry) => {
    setQuickRateEntry(entry);
    setQuickRateValue((entry.bcvRate || bcvRate || 1).toString());
    setQuickRateIsManual(entry.bcvRateSource === 'MANUAL');
    setQuickRateWarningConfirm(null);
  };

  const persistQuickRate = (num: number) => {
    if (!quickRateEntry || !Number.isFinite(num) || num <= 0) return;
    const updated: JournalEntry = {
      ...quickRateEntry,
      bcvRate: num,
      bcvRateDate: quickRateEntry.bcvRateDate || quickRateEntry.date,
      bcvRateSource: quickRateIsManual ? 'MANUAL' : 'AUTO',
      bcvRateNotes: quickRateIsManual ? 'Tasa manual' : 'Tasa oficial BCV',
      amountUSD: Number(((Number(quickRateEntry.amountVES) || 0) / num).toFixed(2)),
    };
    onSaveEntry(updated);
    setQuickRateWarningConfirm(null);
    setQuickRateEntry(null);
  };

  const handleSaveQuickRate = () => {
    if (!quickRateEntry) return;
    const num = parseFloat(quickRateValue);
    if (!Number.isFinite(num) || num <= 0) {
      setQuickRateWarningConfirm({
        rate: 0,
        warning: 'Ingrese una tasa numérica válida mayor a Bs. 0,00.',
      });
      return;
    }

    // Common sense validation: if rate differs by > 20% from nearest date rate, warn user
    const validation = BcvRateService.validateRateAgainstHistory(num, quickRateEntry.date);
    if (!validation.isValid) {
      setQuickRateWarningConfirm({
        rate: num,
        warning: validation.warning || 'La tasa ingresada difiere del histórico cercano.',
      });
      return;
    }

    persistQuickRate(num);
  };

  // Load custom and active chart of accounts for this company
  const companyAccounts = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);

  // Filter entries for active company
  const companyEntries = (entries || []).filter((e) => e.companyId === activeCompany.id);

  // Search filter
  const filteredEntries = companyEntries.filter((e) => {
    const text = `${e.description || ''} ${e.referenceDoc || ''} ${e.entryNumber || ''}`.toLowerCase();
    return text.includes(searchTerm.toLowerCase());
  });

  // Calculate totals
  const totalDebit = filteredEntries.reduce(
    (sum, e) => sum + (e.lines || []).reduce((lSum, l) => lSum + (Number(l.debit) || 0), 0),
    0
  );
  const totalCredit = filteredEntries.reduce(
    (sum, e) => sum + (e.lines || []).reduce((lSum, l) => lSum + (Number(l.credit) || 0), 0),
    0
  );

  const handleExportJournalXLSX = () => {
    try {
      exportJournalToExcel(activeCompany, filteredEntries, bcvRate);
    } catch (err) {
      console.error('Error exportando Diario a Excel:', err);
    }
  };

  // Ledger calculation for the selected account in "Libro Mayor"
  const mayorLines: {
    date: string;
    entryNumber: number;
    description: string;
    debit: number;
    credit: number;
    balance: number;
  }[] = [];

  let runningBalance = 0;
  // Sort chronologically
  const sortedEntries = [...companyEntries].sort(
    (a, b) => (new Date(a.date).getTime() || 0) - (new Date(b.date).getTime() || 0)
  );

  sortedEntries.forEach((entry) => {
    (entry.lines || []).forEach((line) => {
      if ((line.accountCode || '').startsWith(selectedMayorAccount) || (line.accountName || '').includes(selectedMayorAccount)) {
        const d = Number(line.debit) || 0;
        const c = Number(line.credit) || 0;
        runningBalance += d - c;
        mayorLines.push({
          date: entry.date,
          entryNumber: entry.entryNumber,
          description: entry.description,
          debit: line.debit,
          credit: line.credit,
          balance: runningBalance,
        });
      }
    });
  });

  const selectedAccountInfo =
    selectedMayorAccount === '1.1.01'
      ? {
          code: '1.1.01',
          name: 'Efectivo y Bancos Consolidado (Todas las 1.1.01.*)',
        }
      : companyAccounts.find((a) => a.code === selectedMayorAccount) ||
        standardChartOfAccounts.find((a) => a.code === selectedMayorAccount) || {
          code: selectedMayorAccount,
          name: 'Cuenta Contable Seleccionada',
        };

  // Manual Entry Form state
  const handleOpenManualNew = () => {
    const today = new Date().toISOString().split('T')[0];
    const rateLookup = BcvRateService.getRateForDate(today);
    const entryBcvRate = rateLookup.rate > 0 ? rateLookup.rate : bcvRate;

    setEditingEntry({
      id: 'je-' + Date.now(),
      companyId: activeCompany.id,
      entryNumber: companyEntries.length + 1,
      date: today,
      description: '',
      referenceDoc: 'Asiento Manual',
      currencyOrigin: 'VES',
      amountVES: 0,
      bcvRate: entryBcvRate,
      bcvRateDate: rateLookup.date,
      bcvRateSource: rateLookup.source,
      bcvRateNotes: rateLookup.notes,
      isSampleData: false,
      createdAt: new Date().toISOString(),
      lines: [
        {
          id: 'jl-1',
          accountCode: '1.1.01.01',
          accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
          debit: 0,
          credit: 0,
        },
        {
          id: 'jl-2',
          accountCode: '4.1.01.01',
          accountName: '4.1.01.01 - Ventas de Mercancías Gravadas (16%)',
          debit: 0,
          credit: 0,
        },
      ],
    });
    setManualEntryError(null);
    setShowManualModal(true);
  };

  const handleSaveModalEntry = () => {
    if (!editingEntry) return;
    setManualEntryError(null);
    const lines = editingEntry.lines || [];
    const sumD = lines.reduce((s, l) => s + (Number(l.debit) || 0), 0);
    const sumC = lines.reduce((s, l) => s + (Number(l.credit) || 0), 0);
    if (sumD <= 0 && sumC <= 0) {
      setManualEntryError('Debe ingresar al menos un monto mayor a cero en el Debe y en el Haber.');
      return;
    }
    if (Math.abs(sumD - sumC) > 0.05) {
      setManualEntryError(
        `El asiento está descuadrado: Total Debe = Bs. ${sumD.toFixed(2)}, Total Haber = Bs. ${sumC.toFixed(2)}. La diferencia debe ser cero.`
      );
      return;
    }
    const finalRate = editingEntry.bcvRate > 0 ? editingEntry.bcvRate : bcvRate > 0 ? bcvRate : 1;
    const finalEntry = {
      ...editingEntry,
      amountVES: sumD,
      bcvRate: finalRate,
      bcvRateDate: editingEntry.bcvRateDate || editingEntry.date,
      bcvRateSource: editingEntry.bcvRateSource || 'AUTO',
      amountUSD: finalRate > 0 ? Number((sumD / finalRate).toFixed(2)) : 0,
    };
    onSaveEntry(finalEntry);
    setShowManualModal(false);
    setEditingEntry(null);
    setManualEntryError(null);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Report Header (for screen and print) */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl print-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={activeCompany.name || 'Contabilidad Fácil'}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-widest text-[#d4af37] font-bold">
                República Bolivariana de Venezuela • Normativa SENIAT
              </div>
              <h2 className="text-xl font-bold text-white font-serif-cpa">
                {activeTab === 'diario' ? 'Libro Diario Legal' : 'Libro Mayor Analítico'}
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers">
                <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                {activeCompany.rif} • <strong>Período:</strong> {activeCompany.fiscalPeriod}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              onClick={handleExportJournalXLSX}
              className="py-2 px-3 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-600/50 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              title="Descargar libro diario en formato Excel (.xlsx)"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Descargar Excel (.xlsx)</span>
            </button>
            <button
              onClick={onOpenImportModal}
              className="py-2 px-3 rounded-xl bg-[#232014] hover:bg-[#38311a] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-sm"
              title="Importar asientos contables desde Excel"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#d4af37]" />
              <span>Importar Excel</span>
            </button>
            <button
              onClick={handlePrint}
              className="py-2 px-3 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Imprimir / PDF</span>
            </button>
            <button
              onClick={handleOpenManualNew}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo Asiento</span>
            </button>
          </div>
        </div>

        {/* Tab switch & Search */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 no-print">
          <div className="flex bg-[#191924] p-1 rounded-xl border border-[#2c2b3e]">
            <button
              onClick={() => setActiveTab('diario')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'diario'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro Diario ({companyEntries.length} Asientos)
            </button>
            <button
              onClick={() => setActiveTab('mayor')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'mayor'
                  ? 'bg-[#d4af37] text-black shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              Libro Mayor por Cuentas
            </button>
          </div>

          {activeTab === 'diario' ? (
            <div className="relative w-full sm:w-64">
              <input
                type="text"
                placeholder="Buscar asiento o documento..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-1.5 pl-8 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
              />
              <Search className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-2.5" />
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <span className="text-xs text-gray-400">Ver Cuenta:</span>
              <select
                value={selectedMayorAccount}
                onChange={(e) => setSelectedMayorAccount(e.target.value)}
                className="w-full sm:w-auto bg-[#161622] border border-[#2f2e42] rounded-xl px-3 py-1.5 text-xs text-amber-200 focus:outline-none focus:border-[#d4af37]"
              >
                <option value="1.1.01">
                  1.1.01 - Efectivo y Bancos Consolidado (Todas las 1.1.01.*)
                </option>
                {companyAccounts
                  .filter((a) => a.level >= 3)
                  .map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.code} - {a.name}
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: LIBRO DIARIO */}
      {activeTab === 'diario' && (
        <div className="space-y-4">
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center bg-[#12121a] rounded-2xl border border-[#252538] text-gray-400">
              No hay asientos registrados para este período. Escriba en el Registro Conversacional o cree un nuevo asiento manual.
            </div>
          ) : (
            filteredEntries.map((entry) => {
              const entryTotalDebit = entry.lines.reduce((s, l) => s + l.debit, 0);
              const entryTotalCredit = entry.lines.reduce((s, l) => s + l.credit, 0);

              return (
                <div
                  key={entry.id}
                  className="bg-[#12121a] border border-[#27263b] hover:border-[#d4af37]/40 rounded-xl overflow-hidden shadow-lg transition-colors print-card"
                >
                  {/* Entry Header */}
                  <div className="bg-[#181726] px-4 py-2.5 border-b border-[#252438] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#f5de8f] text-xs font-mono-numbers font-bold px-2 py-0.5 rounded">
                        Asiento N° {entry.entryNumber}
                      </span>
                      {entry.isSampleData && (
                        <span className="bg-amber-500/20 text-amber-300 border border-amber-500/50 text-[10px] font-bold px-1.5 py-0.5 rounded tracking-wider uppercase">
                          DATOS DE EJEMPLO
                        </span>
                      )}
                      <span className="text-xs text-gray-400 font-mono-numbers flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-amber-400" />
                        {entry.date}
                      </span>
                      <span className="text-xs font-medium text-white max-w-md truncate">
                        {entry.description}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-[11px] text-gray-400">
                        Doc: <strong className="text-amber-200">{entry.referenceDoc}</strong>
                      </span>

                      {/* BCV Rate Indicator & Quick Edit */}
                      {entry.bcvRate && entry.bcvRate > 0 ? (
                        <div className="inline-flex items-center gap-1.5 bg-[#13131e] border border-[#2d2c42] px-2 py-0.5 rounded-lg text-[11px]">
                          <span className="text-gray-400 text-[10px]">Tasa:</span>
                          <span className="font-mono-numbers font-bold text-amber-300">
                            Bs. {entry.bcvRate.toFixed(2)}
                          </span>
                          <span className="text-[10px] text-gray-400 font-mono">
                            ({entry.bcvRateDate || entry.date})
                          </span>
                          {entry.bcvRateSource === 'MANUAL' ? (
                            <span
                              className="text-[9px] bg-amber-950/90 text-amber-300 border border-amber-600/60 px-1 py-0.2 rounded font-bold"
                              title="Tasa fijada manualmente para este asiento"
                            >
                              Tasa manual
                            </span>
                          ) : (
                            <span
                              className="text-[9px] bg-emerald-950/80 text-emerald-300 border border-emerald-600/50 px-1 py-0.2 rounded font-bold"
                              title={entry.bcvRateNotes || 'Tasa oficial BCV para la fecha'}
                            >
                              Oficial
                            </span>
                          )}
                          {(() => {
                            const notesLower = (entry.bcvRateNotes || '').toLowerCase();
                            const isFallbackText =
                              notesLower.includes('anterior') ||
                              notesLower.includes('previa') ||
                              notesLower.includes('última publicada') ||
                              notesLower.includes('vigente');
                            const isConfirmed = notesLower.includes('confirmada');

                            if (!isFallbackText) return null;

                            if (isConfirmed) {
                              return (
                                <span
                                  className="text-[9px] bg-emerald-950/70 text-emerald-300 border border-emerald-600/50 px-1.5 py-0.2 rounded"
                                  title={entry.bcvRateNotes}
                                >
                                  ✓ tasa vigente confirmada
                                </span>
                              );
                            }

                            return (
                              <span className="inline-flex items-center gap-1 flex-wrap">
                                <span
                                  className="text-[9px] bg-blue-950/80 text-blue-300 border border-blue-600/50 px-1.5 py-0.2 rounded"
                                  title={entry.bcvRateNotes}
                                >
                                  tasa vigente (última publicada)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!entry.bcvRate) return;
                                    BcvRateService.confirmFallbackRateForDate(
                                      entry.date,
                                      entry.bcvRate,
                                      entry.bcvRateSource || 'AUTO',
                                      entry.bcvRateDate || entry.date
                                    );
                                    onSaveEntry({
                                      ...entry,
                                      bcvRateNotes: `Tasa vigente confirmada (última publicada${
                                        entry.bcvRateDate ? ` del ${entry.bcvRateDate}` : ''
                                      })`,
                                    });
                                  }}
                                  className="text-[9px] bg-emerald-700 hover:bg-emerald-600 text-white px-1.5 py-0.2 rounded font-semibold no-print"
                                  title="Confirmar tasa vigente publicada para esta fecha"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenQuickRateEdit(entry)}
                                  className="text-[9px] bg-amber-950 hover:bg-amber-900 text-amber-300 border border-amber-600/50 px-1.5 py-0.2 rounded font-semibold no-print"
                                  title="Cambiar tasa para esta fecha"
                                >
                                  Cambiar
                                </button>
                              </span>
                            );
                          })()}
                          <button
                            onClick={() => handleOpenQuickRateEdit(entry)}
                            className="p-0.5 text-gray-400 hover:text-amber-300 transition-colors ml-0.5 no-print"
                            title="Modificar tasa BCV para este asiento"
                          >
                            <Edit2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 bg-[#1a1412] border border-amber-600/40 px-2 py-0.5 rounded-lg text-[11px]">
                          <span className="text-[10px] text-amber-300 font-semibold">
                            Sin tasa, pendiente
                          </span>
                          <button
                            onClick={() => handleOpenQuickRateEdit(entry)}
                            className="text-[10px] text-amber-400 underline hover:text-amber-200 ml-1"
                          >
                            Asignar tasa bcv.org.ve
                          </button>
                        </div>
                      )}

                      {/* USD Equivalent calculated with this entry's specific BCV rate */}
                      {entry.bcvRate && entry.bcvRate > 0 && entry.amountUSD && entry.amountUSD > 0 ? (
                        <span className="text-[11px] text-emerald-400 font-mono-numbers font-semibold">
                          (${entry.amountUSD.toFixed(2)} USD)
                        </span>
                      ) : (
                        <span className="text-[10px] text-gray-500 italic">
                          (USD pendiente)
                        </span>
                      )}

                      {/* Edit & Delete Action Buttons */}
                      <div className="flex items-center gap-1 no-print border-l border-[#333149] pl-2">
                        <button
                          onClick={() => {
                            setEditingEntry(entry);
                            setShowManualModal(true);
                          }}
                          className="p-1 rounded text-gray-400 hover:text-amber-300 hover:bg-white/5 transition-colors"
                          title="Editar este asiento contable"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setEntryToDelete(entry)}
                          className="p-1 rounded text-gray-400 hover:text-red-400 hover:bg-red-950/40 transition-colors"
                          title="Eliminar este asiento contable"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Lines Table */}
                  <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-[540px]">
                    <thead>
                      <tr className="text-gray-400 bg-[#14141f] border-b border-[#201f30]">
                        <th className="py-2 px-3 text-left w-28">Código</th>
                        <th className="py-2 px-3 text-left">Cuenta Contable / Concepto</th>
                        <th className="py-2 px-3 text-right w-36">Debe (Bs.)</th>
                        <th className="py-2 px-3 text-right w-36">Haber (Bs.)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e1d2e]">
                      {entry.lines.map((l) => (
                        <tr key={l.id} className="hover:bg-[#161624]">
                          <td className="py-2 px-3 font-mono-numbers text-gray-400">
                            {l.accountCode}
                          </td>
                          <td className="py-2 px-3">
                            <span className="text-white font-medium">{l.accountName}</span>
                            {l.memo && (
                              <span className="text-[11px] text-gray-500 block italic">
                                {l.memo}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-numbers text-emerald-300">
                            {l.debit > 0
                              ? `Bs. ${l.debit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                              : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-numbers text-amber-300">
                            {l.credit > 0
                              ? `Bs. ${l.credit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                              : '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#171624] text-[11px] font-semibold border-t border-[#2d2b40]">
                        <td colSpan={2} className="py-2 px-3 text-right text-gray-400">
                          Total Asiento N° {entry.entryNumber}:
                        </td>
                        <td className="py-2 px-3 text-right font-mono-numbers text-emerald-300">
                          Bs. {entryTotalDebit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3 text-right font-mono-numbers text-amber-300">
                          Bs. {entryTotalCredit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                  </div>
                </div>
              );
            })
          )}

          {/* Grand Totals */}
          <div className="bg-[#161522] border-2 border-[#d4af37]/40 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-semibold print-card">
            <span className="text-gray-300">
              TOTALES GENERALES DEL LIBRO DIARIO ({filteredEntries.length} ASIENTOS):
            </span>
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 font-mono-numbers text-sm">
              <div>
                <span className="text-gray-400 text-xs mr-2">DEBE:</span>
                <span className="text-emerald-300">
                  Bs. {totalDebit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-gray-400 text-xs mr-2">HABER:</span>
                <span className="text-amber-300">
                  Bs. {totalCredit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-gray-400 text-xs mr-2">DIFERENCIA:</span>
                <span
                  className={
                    Math.abs(totalDebit - totalCredit) < 0.05
                      ? 'text-emerald-400 font-bold'
                      : 'text-red-400 font-bold'
                  }
                >
                  Bs. {(totalDebit - totalCredit).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LIBRO MAYOR */}
      {activeTab === 'mayor' && (
        <div className="space-y-4">
          <div className="bg-[#12121a] border border-[#2a293f] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs print-card">
            <div>
              <span className="text-gray-400">Cuenta Analizada: </span>
              <strong className="text-amber-300 font-mono-numbers text-sm">
                {selectedAccountInfo.code} - {selectedAccountInfo.name}
              </strong>
            </div>
            <div className="sm:text-right">
              <span className="text-gray-400">Saldo Final Acumulado: </span>
              <strong
                className={`font-mono-numbers text-sm ${
                  runningBalance >= 0 ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                Bs. {runningBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
            </div>
          </div>

          {selectedMayorAccount.startsWith('1.1.01') && runningBalance < 0 && (
            <div className="bg-red-950/40 border border-red-500/50 rounded-xl p-3 flex items-center gap-2.5 text-xs text-red-200">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>
                <strong>Saldo negativo:</strong> puede faltar registrar cobros o depósitos.
              </span>
            </div>
          )}

          <div className="bg-[#12121a] border border-[#27263b] rounded-xl overflow-hidden shadow-lg print-card">
            <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[600px]">
              <thead>
                <tr className="text-gray-400 bg-[#161524] border-b border-[#252438]">
                  <th className="py-2.5 px-3 text-left w-24">Fecha</th>
                  <th className="py-2.5 px-3 text-left w-20">Asiento</th>
                  <th className="py-2.5 px-3 text-left">Explicación / Detalle</th>
                  <th className="py-2.5 px-3 text-right w-32">Debe (Bs.)</th>
                  <th className="py-2.5 px-3 text-right w-32">Haber (Bs.)</th>
                  <th className="py-2.5 px-3 text-right w-36">Saldo Deudor/Acreedor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1e1d2e]">
                {mayorLines.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-gray-500">
                      No hay movimientos registrados para esta cuenta en el período.
                    </td>
                  </tr>
                ) : (
                  mayorLines.map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#161624]">
                      <td className="py-2.5 px-3 font-mono-numbers text-gray-400">{row.date}</td>
                      <td className="py-2.5 px-3 font-mono-numbers text-[#d4af37]">
                        N° {row.entryNumber}
                      </td>
                      <td className="py-2.5 px-3 text-white">{row.description}</td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers text-emerald-300">
                        {row.debit > 0
                          ? `Bs. ${row.debit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers text-amber-300">
                        {row.credit > 0
                          ? `Bs. ${row.credit.toLocaleString('es-VE', { minimumFractionDigits: 2 })}`
                          : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-numbers font-semibold text-[#f5de8f]">
                        Bs. {row.balance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </div>
          </div>
        </div>
      )}

      {/* Delete Entry Confirmation Modal */}
      {entryToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-red-600/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertTriangle className="w-6 h-6 text-red-400" />
              <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                Confirmar Eliminación de Asiento
              </h3>
            </div>
            <p className="text-sm text-gray-300">
              ¿Desea eliminar el Asiento N° {entryToDelete.entryNumber} (
              <strong className="text-white">{entryToDelete.description}</strong>)?
            </p>
            <div className="p-3 bg-red-950/30 rounded-xl border border-red-900/60 text-xs text-red-200">
              Al eliminar este registro, la app recalculará automáticamente el Libro Mayor, el
              Balance de Comprobación y los Estados Financieros.
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setEntryToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteEntry(entryToDelete.id);
                  setEntryToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Eliminar y Recalcular
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Entry Edit/Create Modal */}
      {showManualModal && editingEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-3xl p-6 shadow-2xl text-white space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                {editingEntry.id.startsWith('je-') ? 'Crear / Editar Asiento Contable' : 'Editar Asiento'}
              </h3>
              <button
                onClick={() => setShowManualModal(false)}
                className="text-gray-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Fecha:</label>
                <input
                  type="date"
                  value={editingEntry.date}
                  onChange={(e) => {
                    const newDate = e.target.value;
                    const lookup = BcvRateService.getRateForDate(newDate);
                    const newRate = lookup.rate > 0 ? lookup.rate : editingEntry.bcvRate;
                    setEditingEntry({
                      ...editingEntry,
                      date: newDate,
                      bcvRate: newRate,
                    });
                  }}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
                <div className="text-[10px] text-amber-300/90 font-mono-numbers mt-1 flex items-center justify-between">
                  <span>Tasa: Bs. {editingEntry.bcvRate.toFixed(2)}</span>
                  <span className="text-gray-400">
                    {BcvRateService.getRateForDate(editingEntry.date).source === 'AUTO' ? 'Oficial' : 'Manual'}
                  </span>
                </div>
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Número Asiento:</label>
                <input
                  type="number"
                  value={editingEntry.entryNumber}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, entryNumber: parseInt(e.target.value) || 1 })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                />
              </div>
              <div>
                <label className="text-gray-400 block mb-1">Documento Ref.:</label>
                <input
                  type="text"
                  value={editingEntry.referenceDoc}
                  onChange={(e) =>
                    setEditingEntry({ ...editingEntry, referenceDoc: e.target.value })
                  }
                  placeholder="ej. Factura A-0001"
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="text-gray-400 block mb-1">Descripción / Concepto:</label>
              <input
                type="text"
                value={editingEntry.description}
                onChange={(e) =>
                  setEditingEntry({ ...editingEntry, description: e.target.value })
                }
                placeholder="Explicación clara del hecho contable"
                className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white focus:outline-none focus:border-[#d4af37]"
              />
            </div>

            {/* Lines editor */}
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs text-gray-300">
                <span className="font-semibold">Líneas de Cuentas (Debe y Haber en Bolívares):</span>
                <button
                  type="button"
                  onClick={() => {
                    const newLines = [
                      ...editingEntry.lines,
                      {
                        id: 'jl-' + Date.now(),
                        accountCode: '1.1.01.01',
                        accountName: '1.1.01.01 - Caja Principal (Moneda Nacional)',
                        debit: 0,
                        credit: 0,
                      },
                    ];
                    setEditingEntry({ ...editingEntry, lines: newLines });
                  }}
                  className="text-amber-400 hover:text-amber-300 flex items-center gap-1 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Agregar Línea
                </button>
              </div>

              <div className="space-y-2 max-h-56 overflow-y-auto">
                {editingEntry.lines.map((line, idx) => (
                  <div
                    key={line.id}
                    className="flex flex-wrap sm:flex-nowrap items-center gap-2 p-2 bg-[#171624] rounded-lg border border-[#2a283e] text-xs"
                  >
                    <select
                      value={line.accountCode}
                      onChange={(e) => {
                        const matched = companyAccounts.find((a) => a.code === e.target.value);
                        const updated = [...editingEntry.lines];
                        updated[idx].accountCode = e.target.value;
                        updated[idx].accountName = matched ? `${matched.code} - ${matched.name}` : e.target.value;
                        setEditingEntry({ ...editingEntry, lines: updated });
                      }}
                      className="bg-[#0e0e14] border border-[#383652] rounded px-2 py-1 text-white flex-1 min-w-[200px]"
                    >
                      {companyAccounts
                        .filter((a) => a.isActive !== false && a.level >= 3)
                        .map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.code} - {a.name}
                          </option>
                        ))}
                    </select>

                    <input
                      type="number"
                      step="0.01"
                      placeholder="Debe (Bs.)"
                      value={line.debit || ''}
                      onChange={(e) => {
                        const updated = [...editingEntry.lines];
                        updated[idx].debit = parseFloat(e.target.value) || 0;
                        setEditingEntry({ ...editingEntry, lines: updated });
                      }}
                      className="w-28 bg-[#0e0e14] border border-[#383652] rounded px-2 py-1 text-emerald-300 font-mono-numbers text-right"
                    />

                    <input
                      type="number"
                      step="0.01"
                      placeholder="Haber (Bs.)"
                      value={line.credit || ''}
                      onChange={(e) => {
                        const updated = [...editingEntry.lines];
                        updated[idx].credit = parseFloat(e.target.value) || 0;
                        setEditingEntry({ ...editingEntry, lines: updated });
                      }}
                      className="w-28 bg-[#0e0e14] border border-[#383652] rounded px-2 py-1 text-amber-300 font-mono-numbers text-right"
                    />

                    {editingEntry.lines.length > 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          const updated = editingEntry.lines.filter((_, i) => i !== idx);
                          setEditingEntry({ ...editingEntry, lines: updated });
                        }}
                        className="text-red-400 hover:text-red-300 p-1"
                        title="Quitar línea"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Balance footer */}
              {(() => {
                const modalD = editingEntry.lines.reduce((s, l) => s + l.debit, 0);
                const modalC = editingEntry.lines.reduce((s, l) => s + l.credit, 0);
                const diff = modalD - modalC;
                return (
                  <div className="p-3 bg-[#171624] rounded-xl flex justify-between items-center text-xs border border-[#2d2b42] font-mono-numbers">
                    <div>
                      Debe: <span className="text-emerald-300 font-bold">Bs. {modalD.toFixed(2)}</span> | Haber: <span className="text-amber-300 font-bold">Bs. {modalC.toFixed(2)}</span>
                    </div>
                    <div className={Math.abs(diff) < 0.05 ? 'text-emerald-400 font-bold' : 'text-red-400 font-bold'}>
                      {Math.abs(diff) < 0.05 ? '✓ Cuadrado' : `Diferencia: Bs. ${diff.toFixed(2)}`}
                    </div>
                  </div>
                );
              })()}
            </div>

            {manualEntryError && (
              <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{manualEntryError}</span>
              </div>
            )}

            <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => {
                  setShowManualModal(false);
                  setManualEntryError(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveModalEntry}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold"
              >
                Guardar Asiento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick BCV Rate Editing Modal for this specific entry */}
      {quickRateEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-amber-500/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between border-b border-[#26253a] pb-3">
              <div>
                <h3 className="font-serif-cpa text-base font-bold text-amber-300">
                  Ajustar Tasa BCV del Asiento N° {quickRateEntry.entryNumber}
                </h3>
                <p className="text-xs text-gray-400 font-mono-numbers">
                  Fecha de la operación: <strong>{quickRateEntry.date}</strong>
                </p>
              </div>
              <button
                onClick={() => setQuickRateEntry(null)}
                className="text-gray-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            {/* Official rate information */}
            {(() => {
              const lookup = BcvRateService.getRateForDate(quickRateEntry.date);
              return (
                <div className="p-3 bg-[#1b1a29] rounded-xl border border-[#33314d] space-y-2 text-xs">
                  <div className="flex justify-between items-center text-gray-300">
                    <span>Tasa oficial de la fecha:</span>
                    <span className="font-mono-numbers font-bold text-emerald-400">
                      Bs. {lookup.rate.toFixed(2)}
                    </span>
                  </div>
                  <p className="text-[11px] text-gray-400 italic">{lookup.notes || 'Fuente BCV Oficial'}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickRateValue(lookup.rate.toString());
                      setQuickRateIsManual(false);
                    }}
                    className="w-full py-1.5 px-2 bg-emerald-950/40 hover:bg-emerald-900/60 border border-emerald-600/40 text-emerald-300 rounded-lg text-xs font-medium transition-colors"
                  >
                    Usar Tasa Oficial BCV ({lookup.rate.toFixed(2)} Bs/$)
                  </button>
                </div>
              );
            })()}

            <div className="space-y-1.5 text-xs">
              <label className="text-gray-300 font-semibold block">
                Tasa de cambio personalizada (Bs./USD):
              </label>
              <input
                type="number"
                step="0.01"
                value={quickRateValue}
                onChange={(e) => {
                  setQuickRateValue(e.target.value);
                  setQuickRateIsManual(true);
                }}
                className="w-full bg-[#0e0e15] border border-amber-500/60 rounded-xl px-3 py-2 text-sm text-amber-200 font-mono-numbers focus:outline-none"
              />
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chkManual"
                  checked={quickRateIsManual}
                  onChange={(e) => setQuickRateIsManual(e.target.checked)}
                  className="rounded border-gray-700 text-amber-500 focus:ring-0"
                />
                <label htmlFor="chkManual" className="text-xs text-gray-400 cursor-pointer">
                  Marcar explícitamente como <strong className="text-amber-300">tasa manual</strong>
                </label>
              </div>
            </div>

            {/* Preview of recalculation */}
            {(() => {
              const parsedRate = parseFloat(quickRateValue);
              const previewUsd = parsedRate > 0 ? (quickRateEntry.amountVES / parsedRate).toFixed(2) : '0.00';
              return (
                <div className="p-2.5 bg-black/40 rounded-xl border border-gray-800 text-xs font-mono-numbers flex justify-between items-center text-gray-300">
                  <span>Monto: Bs. {quickRateEntry.amountVES.toFixed(2)}</span>
                  <span className="text-emerald-400 font-bold">≈ ${previewUsd} USD</span>
                </div>
              );
            })()}

            {quickRateWarningConfirm && (
              <div className="p-3 rounded-xl bg-amber-950/50 border border-amber-500/50 text-amber-200 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    {quickRateWarningConfirm.warning}
                    {quickRateWarningConfirm.rate > 0 && ' ¿Desea asignar esta tasa al asiento?'}
                  </span>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickRateWarningConfirm(null)}
                    className="px-3 py-1 rounded-lg bg-[#222131] text-gray-300 font-medium"
                  >
                    Corregir
                  </button>
                  {quickRateWarningConfirm.rate > 0 && (
                    <button
                      type="button"
                      onClick={() => persistQuickRate(quickRateWarningConfirm.rate)}
                      className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-bold"
                    >
                      Sí, Asignar Tasa
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-[#26253a]">
              <button
                type="button"
                onClick={() => {
                  setQuickRateEntry(null);
                  setQuickRateWarningConfirm(null);
                }}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveQuickRate}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-black text-xs font-bold shadow-md shadow-amber-500/20"
              >
                Guardar y Recalcular
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
