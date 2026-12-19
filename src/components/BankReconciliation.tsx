/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Landmark,
  Plus,
  CheckCircle,
  XCircle,
  Trash2,
  Edit2,
  Printer,
  AlertCircle,
  ArrowRightLeft,
  Check,
} from 'lucide-react';
import { Company, BankStatementItem, JournalEntry } from '../types/accounting';
import { safeNumber } from '../utils/safeMath';
import { BrandLogo } from './BrandLogo';

interface Props {
  activeCompany: Company;
  bankStatements: BankStatementItem[];
  journalEntries: JournalEntry[];
  onSaveBankStatement: (item: BankStatementItem) => void;
  onDeleteBankStatement: (id: string) => void;
}

const BANK_ACCOUNT_MAP: Record<string, { code: string; keyword: string }> = {
  'Banco Banesco Cuenta Corriente': { code: '1.1.01.03', keyword: 'banesco' },
  'Banco de Venezuela Cuenta Corriente': { code: '1.1.01.04', keyword: 'venezuela' },
  'Banco Mercantil Cuenta Corriente': { code: '1.1.01.05', keyword: 'mercantil' },
  'Bancos Custodia Divisas': { code: '1.1.01.06', keyword: 'custodia' },
};

export const BankReconciliation: React.FC<Props> = ({
  activeCompany,
  bankStatements,
  journalEntries,
  onSaveBankStatement,
  onDeleteBankStatement,
}) => {
  const [selectedBank, setSelectedBank] = useState('Banco Banesco Cuenta Corriente');
  const [bankBalanceInput, setBankBalanceInput] = useState<number>(0);
  const [editingItem, setEditingItem] = useState<BankStatementItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<BankStatementItem | null>(null);
  const [showModal, setShowModal] = useState(false);

  // Filter for company and bank
  const statements = (bankStatements || []).filter(
    (b) => b && b.companyId === activeCompany.id && b.bankName === selectedBank
  );

  // Dynamic closing balance calculated from bank statement items (0 when empty)
  const computedStatementBalance = Number(
    statements.reduce((s, item) => s + safeNumber(item.amount), 0).toFixed(2)
  );

  useEffect(() => {
    setBankBalanceInput(computedStatementBalance);
  }, [activeCompany.id, selectedBank, computedStatementBalance]);

  const targetBankInfo = BANK_ACCOUNT_MAP[selectedBank] || {
    code: '1.1.01.03',
    keyword: selectedBank.toLowerCase(),
  };

  // Ledger bank balance from journal entries (debits minus credits on this selected bank account)
  const ledgerBankBalance = (journalEntries || [])
    .filter((e) => e && e.companyId === activeCompany.id)
    .reduce((sum, e) => {
      let bDelta = 0;
      (e.lines || []).forEach((l) => {
        if (
          l.accountCode === targetBankInfo.code ||
          (l.accountName || '').toLowerCase().includes(targetBankInfo.keyword)
        ) {
          bDelta += safeNumber(l.debit) - safeNumber(l.credit);
        }
      });
      return sum + bDelta;
    }, 0);

  // Unreconciled bank items
  const unreconciledItems = statements.filter((s) => !s.isReconciled);
  const unreconciledSum = unreconciledItems.reduce((s, i) => s + safeNumber(i.amount), 0);

  // Reconciled adjusted balance: bank statement items not yet booked in ledger are already in bankBalanceInput,
  // so subtracting unreconciledSum yields the bank-side balance that should equal ledgerBankBalance.
  const round2 = (v: number) => Math.round(((Number(v) || 0) + Number.EPSILON) * 100) / 100;
  const roundedLedgerBalance = round2(ledgerBankBalance);
  const roundedUnreconciledSum = round2(unreconciledSum);
  const adjustedBalance = round2(safeNumber(bankBalanceInput) - roundedUnreconciledSum);
  const discrepancy = Math.abs(round2(adjustedBalance - roundedLedgerBalance));

  const handleToggleReconcile = (item: BankStatementItem) => {
    onSaveBankStatement({
      ...item,
      isReconciled: !item.isReconciled,
    });
  };

  const handleOpenNew = () => {
    setEditingItem({
      id: 'bs-' + Date.now(),
      companyId: activeCompany.id,
      bankName: selectedBank,
      date: new Date().toISOString().split('T')[0],
      reference: 'REF-' + Math.floor(Math.random() * 900000 + 100000),
      description: '',
      amount: 0,
      isReconciled: false,
      notes: '',
    });
    setShowModal(true);
  };

  const handleSaveModal = () => {
    if (!editingItem) return;
    onSaveBankStatement(editingItem);
    setShowModal(false);
    setEditingItem(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl print-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-4">
          <div className="flex items-start gap-3">
            <BrandLogo
              logoUrl={activeCompany.logoUrl}
              size="lg"
              alt={`Logotipo de ${activeCompany.name}`}
              className="mt-0.5"
            />
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-widest text-[#d4af37] font-bold">
                Auditoría y Control Interno
              </div>
              <h2 className="text-xl font-bold text-white font-serif-cpa flex items-center gap-2">
                <Landmark className="w-5 h-5 text-amber-400" />
                Conciliación Bancaria Mensual
              </h2>
              <div className="text-xs text-gray-300 font-mono-numbers">
                <strong>Contribuyente:</strong> {activeCompany.name} • <strong>RIF:</strong>{' '}
                {activeCompany.rif} • <strong>Período:</strong> {activeCompany.fiscalPeriod}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 no-print">
            <button
              onClick={() => window.print()}
              className="py-2 px-3 rounded-xl bg-[#1e1d2c] hover:bg-[#2a293d] border border-[#37354d] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Imprimir Conciliación</span>
            </button>
            <button
              onClick={handleOpenNew}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Movimiento de Extracto</span>
            </button>
          </div>
        </div>

        {/* Bank Selector & Statement Balance */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="text-gray-400 block mb-1">Entidad Bancaria:</label>
            <select
              value={selectedBank}
              onChange={(e) => setSelectedBank(e.target.value)}
              className="w-full bg-[#181824] border border-[#333148] rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-[#d4af37]"
            >
              <option value="Banco Banesco Cuenta Corriente">Banco Banesco Cuenta Corriente (1.1.01.03)</option>
              <option value="Banco de Venezuela Cuenta Corriente">Banco de Venezuela Cuenta Corriente (1.1.01.04)</option>
              <option value="Banco Mercantil Cuenta Corriente">Banco Mercantil Cuenta Corriente (1.1.01.05)</option>
              <option value="Bancos Custodia Divisas">Bancos Custodia Divisas Convenio 20 (1.1.01.06)</option>
            </select>
          </div>

          <div>
            <label className="text-gray-400 block mb-1">
              Saldo según Estado de Cuenta del Banco al Cierre (Bs.):
            </label>
            <input
              type="number"
              step="0.01"
              value={bankBalanceInput}
              onChange={(e) => setBankBalanceInput(parseFloat(e.target.value) || 0)}
              className="w-full bg-[#181824] border border-[#333148] focus:border-[#d4af37] rounded-xl px-3 py-2 text-[#f3d98b] font-mono-numbers font-bold text-sm"
            />
          </div>
        </div>
      </div>

      {/* Negative Bank Balance Warning */}
      {ledgerBankBalance < 0 && (
        <div className="bg-red-950/40 border border-red-500/50 rounded-2xl p-4 flex items-start gap-3 text-xs text-red-200 shadow-lg">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-red-300">
              Saldo negativo: puede faltar registrar cobros o depósitos
            </div>
            <p className="text-[11px] text-red-200/80">
              El saldo contable de {selectedBank} ({targetBankInfo.code}) es{' '}
              <strong className="font-mono-numbers">
                Bs. {ledgerBankBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
              </strong>
              . Verifique en "3. Libros Compras & Ventas" si existen facturas de venta pendientes de cobro o depósitos sin registrar en el Libro Diario.
            </p>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
        <div className="bg-[#14141c] border border-[#2b2a3d] p-4 rounded-xl">
          <span className="text-gray-400 block mb-1">Saldo en Libros Contables (Mayor {targetBankInfo.code}):</span>
          <span
            className={`text-lg font-mono-numbers font-bold ${
              ledgerBankBalance >= 0 ? 'text-white' : 'text-red-400'
            }`}
          >
            Bs. {ledgerBankBalance.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-gray-500 block mt-1">
            Calculado de los asientos en cuentas de banco
          </span>
        </div>

        <div className="bg-[#14141c] border border-[#2b2a3d] p-4 rounded-xl">
          <span className="text-gray-400 block mb-1">Partidas en Tránsito / No Conciliadas:</span>
          <span
            className={`text-lg font-mono-numbers font-bold ${
              unreconciledSum === 0 ? 'text-emerald-400' : 'text-amber-300'
            }`}
          >
            Bs. {unreconciledSum.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-gray-500 block mt-1">
            {unreconciledItems.length} partida(s) pendiente(s) de cotejo
          </span>
        </div>

        <div
          className={`p-4 rounded-xl border ${
            discrepancy < 0.05
              ? 'bg-emerald-950/20 border-emerald-600/40 text-emerald-200'
              : 'bg-amber-950/20 border-amber-600/40 text-amber-200'
          }`}
        >
          <span className="text-gray-300 block mb-1">Estado de Conciliación:</span>
          <span className="text-lg font-mono-numbers font-bold">
            {discrepancy < 0.05
              ? unreconciledItems.length === 0
                ? '✓ CUADRADA'
                : '✓ CONCILIADA (CON PARTIDAS EN TRÁNSITO)'
              : `Diferencia: Bs. ${discrepancy.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          </span>
          <span className="text-[11px] block mt-1">
            {discrepancy < 0.05
              ? unreconciledItems.length === 0
                ? 'Saldo banco ajustado coincide exactamente con libros'
                : `Diferencia de Bs. ${Math.abs(roundedUnreconciledSum).toLocaleString('es-VE', { minimumFractionDigits: 2 })} explicada por ${unreconciledItems.length} partida(s) en tránsito`
              : 'Saldo ajustado no coincide con el Mayor; revise movimientos o saldo de cierre'}
          </span>
        </div>
      </div>

      {/* Statement Movements Table */}
      <div className="bg-[#12121a] border border-[#27263b] rounded-2xl overflow-hidden shadow-2xl print-card">
        <div className="p-4 bg-[#161524] border-b border-[#252438] flex items-center justify-between text-xs">
          <span className="font-semibold text-gray-200">
            Movimientos del Estado de Cuenta ({statements.length} Registros)
          </span>
          <span className="text-gray-400">
            Haga clic en el estado para marcar como Conciliado o En Tránsito
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#14141f] text-gray-400 border-b border-[#222131]">
                <th className="py-2.5 px-3 text-left w-24">Fecha</th>
                <th className="py-2.5 px-3 text-left w-28">Referencia</th>
                <th className="py-2.5 px-3 text-left">Concepto / Descripción</th>
                <th className="py-2.5 px-3 text-right w-36">Monto (Bs.)</th>
                <th className="py-2.5 px-3 text-center w-32">Estado</th>
                <th className="py-2.5 px-3 text-center w-20 no-print">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2e]">
              {statements.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-gray-500">
                    No hay movimientos cargados para esta cuenta bancaria.
                  </td>
                </tr>
              ) : (
                statements.map((item) => (
                  <tr key={item.id} className="hover:bg-[#161625] transition-colors">
                    <td className="py-2.5 px-3 font-mono-numbers text-gray-300">{item.date}</td>
                    <td className="py-2.5 px-3 font-mono-numbers text-amber-200 font-semibold">
                      {item.reference}
                    </td>
                    <td className="py-2.5 px-3 text-white">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span>{item.description}</span>
                        {item.isSampleData && (
                          <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/40 px-1.5 py-0.2 rounded font-bold uppercase">
                            DATOS DE EJEMPLO
                          </span>
                        )}
                      </div>
                      {item.notes && (
                        <div className="text-[10px] text-gray-500 italic">{item.notes}</div>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono-numbers font-semibold ${
                        item.amount >= 0 ? 'text-emerald-300' : 'text-red-400'
                      }`}
                    >
                      {item.amount >= 0 ? '+' : ''}
                      Bs. {item.amount.toLocaleString('es-VE', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        onClick={() => handleToggleReconcile(item)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                          item.isReconciled
                            ? 'bg-emerald-950/60 border border-emerald-600/50 text-emerald-300 hover:bg-emerald-900/60'
                            : 'bg-amber-950/60 border border-amber-600/50 text-amber-300 hover:bg-amber-900/60'
                        }`}
                      >
                        {item.isReconciled ? (
                          <>
                            <CheckCircle className="w-3 h-3 text-emerald-400" />
                            <span>Conciliado</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-amber-400" />
                            <span>En Tránsito</span>
                          </>
                        )}
                      </button>
                    </td>

                    {/* Edit & Delete */}
                    <td className="py-2.5 px-3 text-center no-print">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => {
                            setEditingItem(item);
                            setShowModal(true);
                          }}
                          className="p-1 text-gray-400 hover:text-amber-300 hover:bg-white/5 rounded"
                          title="Editar línea bancaria"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setItemToDelete(item)}
                          className="p-1 text-gray-400 hover:text-red-400 hover:bg-red-950/40 rounded"
                          title="Eliminar línea bancaria"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Item Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#14141d] border border-red-600/50 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-red-400">
              <AlertCircle className="w-6 h-6 text-red-400" />
              <h3 className="font-serif-cpa text-lg font-bold text-red-200">
                Eliminar Línea Bancaria
              </h3>
            </div>
            <p className="text-sm text-gray-300">
              ¿Desea eliminar la partida con referencia{' '}
              <strong className="text-white">{itemToDelete.reference}</strong> ({itemToDelete.description}) por monto de Bs. {itemToDelete.amount.toFixed(2)}?
            </p>
            <div className="p-3 bg-red-950/30 rounded-xl border border-red-900/60 text-xs text-red-200">
              Esta eliminación recalculará automáticamente la conciliación bancaria.
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 rounded-xl bg-[#232330] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onDeleteBankStatement(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Eliminar Registro
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Statement Modal */}
      {showModal && editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
          <div className="bg-[#13131c] border border-[#d4af37]/60 rounded-2xl w-full max-w-md p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center justify-between border-b border-[#252538] pb-3">
              <h3 className="font-serif-cpa text-lg font-bold text-[#f5de8f]">
                {editingItem.id.startsWith('bs-') ? 'Cargar Partida Bancaria' : 'Editar Partida'}
              </h3>
              <button onClick={() => setShowModal(false)} className="text-gray-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="text-gray-400 block mb-1">Fecha Operación:</label>
                <input
                  type="date"
                  value={editingItem.date}
                  onChange={(e) => setEditingItem({ ...editingItem, date: e.target.value })}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">Referencia Bancaria:</label>
                <input
                  type="text"
                  value={editingItem.reference}
                  onChange={(e) => setEditingItem({ ...editingItem, reference: e.target.value })}
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-amber-200 font-mono-numbers"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">Concepto / Descripción:</label>
                <input
                  type="text"
                  value={editingItem.description}
                  onChange={(e) => setEditingItem({ ...editingItem, description: e.target.value })}
                  placeholder="ej. Transferencia cliente, comisión, etc."
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-white"
                />
              </div>

              <div>
                <label className="text-gray-400 block mb-1">
                  Monto (Bs.) - Positivo abono, Negativo cargo/débito:
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={editingItem.amount}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, amount: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full bg-[#181824] border border-[#333148] rounded-lg px-3 py-1.5 text-[#f5de8f] font-mono-numbers font-bold"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="chkReconciled"
                  checked={editingItem.isReconciled}
                  onChange={(e) =>
                    setEditingItem({ ...editingItem, isReconciled: e.target.checked })
                  }
                  className="rounded border-[#333148] text-[#d4af37]"
                />
                <label htmlFor="chkReconciled" className="text-gray-300 font-medium">
                  Marcar como ya conciliado contra libros
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black text-xs font-bold"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
