/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import {
  Layers,
  Plus,
  Search,
  Filter,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  RotateCcw,
  Download,
  Building2,
  FolderTree,
  FileText,
  ShieldAlert,
  ArrowRight,
  Info,
  ChevronRight,
  X,
  Sparkles,
} from 'lucide-react';
import { Company, AccountCatalogItem, JournalEntry } from '../types/accounting';
import { StorageService } from '../services/storageService';
import { auth } from '../services/firebase';
import { FirestoreStorage } from '../services/firestoreStorageService';

interface Props {
  activeCompany: Company;
  entries: JournalEntry[];
  onAccountsUpdated?: () => void;
}

export const ChartOfAccountsManager: React.FC<Props> = ({
  activeCompany,
  entries,
  onAccountsUpdated,
}) => {
  // Load accounts for this company
  const [accounts, setAccounts] = useState<AccountCatalogItem[]>(() =>
    StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType)
  );

  const [activeTab, setActiveTab] = useState<string>('TODAS');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Modal states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState<AccountCatalogItem | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState<AccountCatalogItem | null>(null);
  const [deleteBlockedInfo, setDeleteBlockedInfo] = useState<{ count: number; message: string } | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [addModalError, setAddModalError] = useState<string | null>(null);
  const [editModalError, setEditModalError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // New account form state
  const [newType, setNewType] = useState<AccountCatalogItem['type']>('GASTOS');
  const [newParentCode, setNewParentCode] = useState<string>('');
  const [newCode, setNewCode] = useState<string>('');
  const [newName, setNewName] = useState<string>('');
  const [newSubType, setNewSubType] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');

  // Refresh account list from storage
  const reloadAccounts = () => {
    const fresh = StorageService.getChartOfAccounts(activeCompany.id, activeCompany.businessType);
    setAccounts(fresh);
    if (onAccountsUpdated) onAccountsUpdated();
  };

  const showNotification = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setFeedbackMsg({ text, type });
    setTimeout(() => setFeedbackMsg(null), 4000);
  };

  // Pre-calculate movements map for fast display
  const accountMovementsMap = useMemo(() => {
    const map = new Map<string, number>();
    const companyEntries = (entries || []).filter((e) => e.companyId === activeCompany.id);
    companyEntries.forEach((entry) => {
      (entry.lines || []).forEach((line) => {
        const code = line.accountCode;
        map.set(code, (map.get(code) || 0) + 1);
        // Also register for parent prefixes
        const parts = code.split('.');
        let running = '';
        parts.forEach((p, i) => {
          running = i === 0 ? p : `${running}.${p}`;
          if (running !== code) {
            map.set(running, (map.get(running) || 0) + 1);
          }
        });
      });
    });
    return map;
  }, [entries, activeCompany.id]);

  // Filtered accounts
  const filteredAccounts = useMemo(() => {
    return accounts.filter((acc) => {
      // Tab filter
      if (activeTab !== 'TODAS' && acc.type.toUpperCase() !== activeTab.toUpperCase()) return false;

      // Status filter
      if (statusFilter === 'active' && acc.isActive === false) return false;
      if (statusFilter === 'inactive' && acc.isActive !== false) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesCode = acc.code.toLowerCase().includes(q);
        const matchesName = acc.name.toLowerCase().includes(q);
        const matchesSubType = acc.subType?.toLowerCase().includes(q);
        return matchesCode || matchesName || matchesSubType;
      }

      return true;
    });
  }, [accounts, activeTab, statusFilter, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    const total = accounts.length;
    const activeCount = accounts.filter((a) => a.isActive !== false).length;
    const inactiveCount = total - activeCount;
    const withMovementsCount = accounts.filter((a) => (accountMovementsMap.get(a.code) || 0) > 0).length;
    return { total, activeCount, inactiveCount, withMovementsCount };
  }, [accounts, accountMovementsMap]);

  // Potential parent accounts filtered by current selected type in the Add Modal
  const parentCandidates = useMemo(() => {
    return accounts
      .filter((a) => a.type.toUpperCase() === newType.toUpperCase() && a.level < 4 && a.isActive !== false)
      .sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }, [accounts, newType]);

  // Suggest next code when parent account is chosen
  const handleParentChange = (parentCode: string) => {
    setNewParentCode(parentCode);
    if (!parentCode) {
      // Suggest root code based on type
      const rootPrefixMap: Record<string, string> = {
        ACTIVO: '1',
        PASIVO: '2',
        PATRIMONIO: '3',
        INGRESOS: '4',
        COSTOS: '5',
        GASTOS: '6',
      };
      setNewCode(rootPrefixMap[newType.toUpperCase()] || '6');
      return;
    }

    // Find siblings under this parent
    const siblings = accounts.filter((a) => a.parentCode === parentCode || a.code.startsWith(`${parentCode}.`));
    const parentAccount = accounts.find((a) => a.code === parentCode);
    const parentLevel = parentAccount?.level || 1;

    // Suggest next child code
    let nextNum = 1;
    const directChildren = accounts.filter((a) => a.parentCode === parentCode);
    if (directChildren.length > 0) {
      const numbers = directChildren.map((c) => {
        const parts = c.code.split('.');
        const lastPart = parts[parts.length - 1];
        return parseInt(lastPart, 10) || 0;
      });
      nextNum = Math.max(...numbers, 0) + 1;
    }

    const padLength = parentLevel >= 2 ? 2 : 1;
    const childSuffix = String(nextNum).padStart(padLength, '0');
    setNewCode(`${parentCode}.${childSuffix}`);
  };

  // Toggle active status
  const handleToggleActive = (code: string, currentStatus?: boolean) => {
    const newStatus = StorageService.toggleAccountActive(activeCompany.id, code);
    if (auth.currentUser) {
      const target = accounts.find((a) => a.code === code);
      if (target) {
        FirestoreStorage.saveAccount(auth.currentUser.uid, activeCompany.id, {
          ...target,
          isActive: newStatus,
        }).catch((e) => console.warn('Could not sync account active toggle to Firestore:', e));
      }
    }
    reloadAccounts();
    showNotification(
      `Cuenta ${code} ${newStatus ? 'activada para nuevas operaciones' : 'desactivada (no aparecerá en nuevos registros pero mantiene su historial)'}`,
      'info'
    );
  };

  // Handle Save New Account
  const handleSaveNewAccount = (e: React.FormEvent) => {
    e.preventDefault();
    setAddModalError(null);
    if (!newCode.trim() || !newName.trim()) {
      setAddModalError('Debe ingresar el código y el nombre de la cuenta.');
      return;
    }

    // Check if code already exists
    const exists = accounts.find((a) => a.code.trim() === newCode.trim());
    if (exists) {
      setAddModalError(`El código contable ${newCode} ya está registrado como "${exists.name}".`);
      return;
    }

    const parentAccount = accounts.find((a) => a.code === newParentCode);
    const level = (newCode.split('.').length as 1 | 2 | 3 | 4 | 5) || (parentAccount ? ((parentAccount.level + 1) as any) : 3);

    const item: AccountCatalogItem = {
      code: newCode.trim(),
      name: newName.trim(),
      type: newType,
      subType: newSubType.trim() || parentAccount?.subType || 'General',
      level,
      parentCode: newParentCode || undefined,
      isActive: true,
      isCustom: true,
      notes: newNotes.trim() || undefined,
      companyId: activeCompany.id,
    };

    StorageService.saveAccount(activeCompany.id, item);
    if (auth.currentUser) {
      FirestoreStorage.saveAccount(auth.currentUser.uid, activeCompany.id, item).catch((e) =>
        console.warn('Could not sync new account to Firestore:', e)
      );
    }
    reloadAccounts();
    setAddModalError(null);
    setShowAddModal(false);
    showNotification(`Subcuenta "${item.code} - ${item.name}" creada exitosamente.`);

    // Reset form
    setNewName('');
    setNewCode('');
    setNewParentCode('');
    setNewSubType('');
    setNewNotes('');
  };

  // Handle Save Edited Account
  const handleSaveEditedAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!showEditModal) return;
    setEditModalError(null);

    if (!showEditModal.name.trim()) {
      setEditModalError('El nombre de la cuenta no puede estar vacío.');
      return;
    }

    StorageService.saveAccount(activeCompany.id, showEditModal);
    if (auth.currentUser) {
      FirestoreStorage.saveAccount(auth.currentUser.uid, activeCompany.id, showEditModal).catch((e) =>
        console.warn('Could not sync edited account to Firestore:', e)
      );
    }
    reloadAccounts();
    setShowEditModal(null);
    showNotification(`Cuenta ${showEditModal.code} actualizada correctamente.`);
  };

  // Handle Delete Request (Checks movements first!)
  const handleRequestDelete = (acc: AccountCatalogItem) => {
    const check = StorageService.checkAccountHasMovements(activeCompany.id, acc.code);
    if (check.hasMovements) {
      setDeleteBlockedInfo({
        count: check.count,
        message: check.reason || 'Esta cuenta tiene movimientos contables registrados en los libros.',
      });
      setShowDeleteModal(acc);
    } else {
      setDeleteBlockedInfo(null);
      setShowDeleteModal(acc);
    }
  };

  // Execute Deletion or Deactivation
  const handleConfirmDelete = () => {
    if (!showDeleteModal) return;

    const res = StorageService.deleteAccount(activeCompany.id, showDeleteModal.code);
    if (res.success) {
      if (auth.currentUser) {
        FirestoreStorage.deleteAccount(auth.currentUser.uid, activeCompany.id, showDeleteModal.code).catch((e: any) =>
          console.warn('Could not delete account in Firestore:', e)
        );
      }
      reloadAccounts();
      setShowDeleteModal(null);
      setDeleteBlockedInfo(null);
      showNotification(`Cuenta ${showDeleteModal.code} eliminada del plan de cuentas.`);
    } else {
      setDeleteBlockedInfo({ count: 1, message: res.message });
    }
  };

  // Switch to deactivate instead when delete is blocked
  const handleDeactivateInstead = () => {
    if (!showDeleteModal) return;
    StorageService.toggleAccountActive(activeCompany.id, showDeleteModal.code);
    if (auth.currentUser) {
      FirestoreStorage.saveAccount(auth.currentUser.uid, activeCompany.id, {
        ...showDeleteModal,
        isActive: false,
      }).catch((e) => console.warn('Could not sync account deactivation to Firestore:', e));
    }
    reloadAccounts();
    setShowDeleteModal(null);
    setDeleteBlockedInfo(null);
    showNotification(
      `Cuenta ${showDeleteModal.code} desactivada con éxito. Ya no aparecerá en nuevos registros pero su historial queda 100% resguardado.`,
      'success'
    );
  };

  // Handle Reset to Default Template
  const handleConfirmReset = () => {
    StorageService.resetChartOfAccounts(activeCompany.id, activeCompany.businessType);
    reloadAccounts();
    setShowResetConfirm(false);
    showNotification(
      `Plan de cuentas restaurado al catálogo estándar para el giro comercial "${activeCompany.businessType}".`,
      'info'
    );
  };

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ['Código', 'Nombre de la Cuenta', 'Tipo', 'Subtipo', 'Nivel', 'Cuenta Padre', 'Estado', 'Movimientos'];
    const rows = filteredAccounts.map((a) => [
      `"${a.code}"`,
      `"${a.name.replace(/"/g, '""')}"`,
      `"${a.type}"`,
      `"${a.subType || ''}"`,
      a.level,
      `"${a.parentCode || ''}"`,
      a.isActive !== false ? 'Activa' : 'Inactiva',
      accountMovementsMap.get(a.code) || 0,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Plan_de_Cuentas_${activeCompany.rif}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const accountTypes: Array<AccountCatalogItem['type']> = [
    'ACTIVO',
    'PASIVO',
    'PATRIMONIO',
    'INGRESOS',
    'COSTOS',
    'GASTOS',
  ];

  return (
    <div className="space-y-6 animate-fade-in text-gray-200">
      {/* Top Banner / Header */}
      <div className="bg-[#12121a] border border-[#d4af37]/40 rounded-2xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-[#d4af37]/10 via-transparent to-transparent pointer-events-none rounded-full blur-2xl" />

        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252538] pb-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30 uppercase tracking-wider">
                Catálogo Oficial Adaptado
              </span>
              <span className="text-xs text-gray-400">
                Giro: <strong className="text-amber-300">{activeCompany.businessType}</strong>
              </span>
            </div>
            <h2 className="text-2xl font-bold text-white font-serif-cpa flex items-center gap-2">
              <FolderTree className="w-6 h-6 text-[#d4af37]" />
              Plan de Cuentas Contable
            </h2>
            <p className="text-xs text-gray-300">
              Personalizado para <strong className="text-white">{activeCompany.name}</strong> (RIF: {activeCompany.rif}). Cada empresa gestiona su propia nomenclatura contable adaptada a su realidad económica.
            </p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleExportCSV}
              className="py-2 px-3 rounded-xl bg-[#1a1926] hover:bg-[#252438] border border-[#383652] text-gray-200 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Exportar plan de cuentas a CSV"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Exportar CSV</span>
            </button>
            <button
              onClick={() => setShowResetConfirm(true)}
              className="py-2 px-3 rounded-xl bg-[#231818] hover:bg-[#331f1f] border border-rose-900/40 text-rose-300 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Restaurar al plan inicial del giro"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restaurar Predeterminado</span>
            </button>
            <button
              onClick={() => {
                setNewType('GASTOS');
                handleParentChange('6.1.01');
                setShowAddModal(true);
              }}
              className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-[#d4af37]/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nueva Cuenta / Subcuenta</span>
            </button>
          </div>
        </div>

        {/* Statistics Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-1">
          <div className="bg-[#171624] p-3 rounded-xl border border-[#262438]">
            <div className="text-[11px] text-gray-400 uppercase tracking-wider font-semibold">Total Cuentas</div>
            <div className="text-xl font-bold text-white font-mono-numbers mt-0.5">{stats.total}</div>
          </div>
          <div className="bg-[#171624] p-3 rounded-xl border border-[#262438]">
            <div className="text-[11px] text-emerald-400 uppercase tracking-wider font-semibold">Activas en Uso</div>
            <div className="text-xl font-bold text-emerald-300 font-mono-numbers mt-0.5">{stats.activeCount}</div>
          </div>
          <div className="bg-[#171624] p-3 rounded-xl border border-[#262438]">
            <div className="text-[11px] text-amber-400 uppercase tracking-wider font-semibold">Desactivadas</div>
            <div className="text-xl font-bold text-amber-300 font-mono-numbers mt-0.5">{stats.inactiveCount}</div>
          </div>
          <div className="bg-[#171624] p-3 rounded-xl border border-[#262438]">
            <div className="text-[11px] text-blue-400 uppercase tracking-wider font-semibold">Con Movimientos</div>
            <div className="text-xl font-bold text-blue-300 font-mono-numbers mt-0.5">{stats.withMovementsCount}</div>
          </div>
        </div>

        {/* Feedback message banner */}
        {feedbackMsg && (
          <div
            className={`mt-4 p-3 rounded-xl text-xs flex items-center gap-2 animate-fade-in ${
              feedbackMsg.type === 'success'
                ? 'bg-emerald-950/60 border border-emerald-500/50 text-emerald-200'
                : feedbackMsg.type === 'error'
                ? 'bg-rose-950/60 border border-rose-500/50 text-rose-200'
                : 'bg-amber-950/60 border border-[#d4af37]/50 text-amber-200'
            }`}
          >
            {feedbackMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : feedbackMsg.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <Info className="w-4 h-4 text-[#d4af37] shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#12121a] border border-[#232135] rounded-2xl p-4 shadow-lg space-y-3">
        {/* Account Class Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[#232135] pb-3">
          {['TODAS', ...accountTypes].map((tab) => {
            const count = tab === 'TODAS' ? accounts.length : accounts.filter((a) => a.type === tab).length;
            const isSelected = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#d4af37] text-black shadow-md'
                    : 'bg-[#181724] text-gray-400 hover:text-white hover:bg-[#201f30]'
                }`}
              >
                <span>{tab}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    isSelected ? 'bg-black/20 text-black font-bold' : 'bg-[#252438] text-gray-300'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search & State Filter */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por código (ej. 6.1.01) o nombre de cuenta..."
              className="w-full bg-[#171624] border border-[#2c2a3f] rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#d4af37]"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                ✕
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">Mostrar:</span>
            <div className="flex bg-[#171624] p-1 rounded-xl border border-[#2c2a3f] text-xs">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 rounded-lg ${
                  statusFilter === 'all' ? 'bg-[#d4af37] text-black font-bold' : 'text-gray-400 hover:text-white'
                }`}
              >
                Todas
              </button>
              <button
                onClick={() => setStatusFilter('active')}
                className={`px-2.5 py-1 rounded-lg ${
                  statusFilter === 'active' ? 'bg-emerald-500 text-black font-bold' : 'text-gray-400 hover:text-white'
                }`}
              >
                Activas
              </button>
              <button
                onClick={() => setStatusFilter('inactive')}
                className={`px-2.5 py-1 rounded-lg ${
                  statusFilter === 'inactive' ? 'bg-amber-500 text-black font-bold' : 'text-gray-400 hover:text-white'
                }`}
              >
                Inactivas
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="bg-[#12121a] border border-[#232135] rounded-2xl overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#171624] text-gray-400 border-b border-[#232135] uppercase tracking-wider text-[11px] font-semibold">
                <th className="py-3 px-4">Código Contable</th>
                <th className="py-3 px-4">Nombre de la Cuenta</th>
                <th className="py-3 px-3">Clase / Tipo</th>
                <th className="py-3 px-3">Subtipo</th>
                <th className="py-3 px-3 text-center">Nivel</th>
                <th className="py-3 px-3 text-center">Movimientos</th>
                <th className="py-3 px-3 text-center">Estado</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e1d2c]">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-gray-400">
                    <FolderTree className="w-8 h-8 text-gray-600 mx-auto mb-2 opacity-50" />
                    <p className="font-medium">No se encontraron cuentas con los filtros actuales.</p>
                    <p className="text-[11px] text-gray-500 mt-1">Pruebe limpiando el buscador o cambiando de pestaña.</p>
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const movementsCount = accountMovementsMap.get(acc.code) || 0;
                  const isDeletable = movementsCount === 0;
                  const isActive = acc.isActive !== false;

                  // Indentation based on level
                  const indentPx = (acc.level - 1) * 16;

                  return (
                    <tr
                      key={acc.code}
                      className={`hover:bg-[#181726] transition-colors ${
                        !isActive ? 'opacity-60 bg-[#14131e]/50' : ''
                      }`}
                    >
                      {/* Code */}
                      <td className="py-2.5 px-4 font-mono-numbers font-semibold text-white whitespace-nowrap">
                        <span className="text-[#d4af37]">{acc.code}</span>
                        {acc.isCustom && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded text-[10px] bg-purple-950/80 text-purple-300 border border-purple-800/40">
                            Personalizada
                          </span>
                        )}
                      </td>

                      {/* Name with indentation */}
                      <td className="py-2.5 px-4 font-medium text-gray-100">
                        <div style={{ paddingLeft: `${indentPx}px` }} className="flex items-center gap-1.5">
                          {acc.level > 1 && <span className="text-gray-500 font-mono">└─</span>}
                          <span className={acc.level <= 2 ? 'font-bold text-white' : ''}>{acc.name}</span>
                          {acc.notes && (
                            <span
                              className="text-gray-500 cursor-help"
                              title={acc.notes}
                            >
                              <Info className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Type badge */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            acc.type.toUpperCase() === 'ACTIVO'
                              ? 'bg-blue-950/60 text-blue-300 border border-blue-800/40'
                              : acc.type.toUpperCase() === 'PASIVO'
                              ? 'bg-amber-950/60 text-amber-300 border border-amber-800/40'
                              : acc.type.toUpperCase() === 'PATRIMONIO'
                              ? 'bg-purple-950/60 text-purple-300 border border-purple-800/40'
                              : acc.type.toUpperCase() === 'INGRESOS'
                              ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/40'
                              : acc.type.toUpperCase() === 'COSTOS'
                              ? 'bg-orange-950/60 text-orange-300 border border-orange-800/40'
                              : 'bg-rose-950/60 text-rose-300 border border-rose-800/40'
                          }`}
                        >
                          {acc.type}
                        </span>
                      </td>

                      {/* Subtype */}
                      <td className="py-2.5 px-3 text-gray-400 text-[11px] whitespace-nowrap">
                        {acc.subType || '—'}
                      </td>

                      {/* Level */}
                      <td className="py-2.5 px-3 text-center text-gray-400 font-mono-numbers text-[11px]">
                        L{acc.level}
                      </td>

                      {/* Movements count */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {movementsCount > 0 ? (
                          <span
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-950/70 text-blue-300 border border-blue-700/40"
                            title={`${movementsCount} líneas registradas en el Libro Diario`}
                          >
                            {movementsCount} mov.
                          </span>
                        ) : (
                          <span className="text-gray-500 text-[10px]">Sin mov.</span>
                        )}
                      </td>

                      {/* Active / Inactive switch */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          onClick={() => handleToggleActive(acc.code, acc.isActive)}
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 mx-auto transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-emerald-950/80 text-emerald-300 border border-emerald-600/40 hover:bg-emerald-900/60'
                              : 'bg-gray-800 text-gray-400 border border-gray-700 hover:bg-gray-700'
                          }`}
                          title={
                            isActive
                              ? 'Cuenta activa para registros. Clic para desactivar.'
                              : 'Cuenta desactivada. Clic para reactivar.'
                          }
                        >
                          {isActive ? <Eye className="w-3 h-3 text-emerald-400" /> : <EyeOff className="w-3 h-3 text-gray-400" />}
                          <span>{isActive ? 'Activa' : 'Inactiva'}</span>
                        </button>
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setShowEditModal({ ...acc })}
                            className="p-1.5 rounded-lg bg-[#201f30] hover:bg-[#2b2a40] text-gray-300 hover:text-[#d4af37] transition-colors"
                            title="Editar nombre y notas"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleRequestDelete(acc)}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isDeletable
                                ? 'bg-[#251818] hover:bg-[#3d1e1e] text-rose-400'
                                : 'bg-[#1b1a26] text-gray-600 hover:text-amber-400 hover:bg-[#252438]'
                            }`}
                            title={
                              isDeletable
                                ? 'Eliminar cuenta (sin movimientos)'
                                : 'Cuenta con movimientos: no se puede eliminar (ofrece desactivar)'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL: Nueva Cuenta */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#15141f] border border-[#d4af37]/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl animate-fade-in relative">
            <button
              onClick={() => setShowAddModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-4 border-b border-[#252538] pb-3">
              <Plus className="w-5 h-5 text-[#d4af37]" />
              <h3 className="text-base font-bold text-white font-serif-cpa">
                Crear Nueva Subcuenta en el Plan
              </h3>
            </div>

            <form onSubmit={handleSaveNewAccount} className="space-y-4 text-xs">
              {/* Type Selection */}
              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  1. Clase Contable / Tipo <span className="text-rose-400">*</span>
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {accountTypes.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setNewType(t);
                        handleParentChange('');
                      }}
                      className={`py-1.5 px-2 rounded-lg font-semibold transition-all ${
                        newType === t
                          ? 'bg-[#d4af37] text-black shadow-sm font-bold'
                          : 'bg-[#1e1d2c] text-gray-400 hover:text-white'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              {/* Parent Account */}
              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  2. Cuenta Padre / Agrupadora (Opcional pero recomendado)
                </label>
                <select
                  value={newParentCode}
                  onChange={(e) => handleParentChange(e.target.value)}
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                >
                  <option value="">(Cuenta Raíz / Principal de {newType})</option>
                  {parentCandidates.map((parent) => (
                    <option key={parent.code} value={parent.code}>
                      {parent.code} — {parent.name} (Nivel {parent.level})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-gray-400 mt-1">
                  Al seleccionar una cuenta padre, el código se autogenera respetando la jerarquía.
                </p>
              </div>

              {/* Account Code & SubType */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">
                    3. Código Numérico <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="Ej. 6.1.01.12"
                    className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white font-mono-numbers focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
                <div>
                  <label className="block text-gray-300 font-semibold mb-1">Subtipo / Categoría</label>
                  <input
                    type="text"
                    value={newSubType}
                    onChange={(e) => setNewSubType(e.target.value)}
                    placeholder="Ej. Operativo, Ventas..."
                    className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                  />
                </div>
              </div>

              {/* Account Name */}
              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  4. Nombre Completo de la Cuenta <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej. Gastos de Alojamiento y Servidores en la Nube"
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="block text-gray-300 font-semibold mb-1">Notas Contables / Justificación</label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Ej. Utilizada para facturas mensuales de hosting, AWS y suscripciones tecnológicas."
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {addModalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{addModalError}</span>
                </div>
              )}

              {/* Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setAddModalError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold shadow-md"
                >
                  Guardar Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Editar Cuenta */}
      {showEditModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#15141f] border border-[#d4af37]/40 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-fade-in relative">
            <button
              onClick={() => setShowEditModal(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 mb-4 border-b border-[#252538] pb-3">
              <Edit2 className="w-5 h-5 text-[#d4af37]" />
              <h3 className="text-base font-bold text-white font-serif-cpa">
                Editar Cuenta {showEditModal.code}
              </h3>
            </div>

            <form onSubmit={handleSaveEditedAccount} className="space-y-4 text-xs">
              <div>
                <label className="block text-gray-400 font-semibold mb-1">Código Contable (Inmutable)</label>
                <input
                  type="text"
                  disabled
                  value={showEditModal.code}
                  className="w-full bg-[#171624] border border-[#2b2a3f] rounded-xl px-3 py-2 text-gray-400 font-mono-numbers cursor-not-allowed"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">
                  Nombre de la Cuenta <span className="text-rose-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={showEditModal.name}
                  onChange={(e) => setShowEditModal({ ...showEditModal, name: e.target.value })}
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white font-medium focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Subtipo / Agrupación</label>
                <input
                  type="text"
                  value={showEditModal.subType || ''}
                  onChange={(e) => setShowEditModal({ ...showEditModal, subType: e.target.value })}
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Notas Contables</label>
                <textarea
                  rows={2}
                  value={showEditModal.notes || ''}
                  onChange={(e) => setShowEditModal({ ...showEditModal, notes: e.target.value })}
                  className="w-full bg-[#1b1a28] border border-[#33314a] rounded-xl px-3 py-2 text-white focus:outline-none focus:border-[#d4af37]"
                />
              </div>

              {editModalError && (
                <div className="p-2.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{editModalError}</span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-3 border-t border-[#252538]">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditModal(null);
                    setEditModalError(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black font-bold shadow-md"
                >
                  Actualizar Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirmar Eliminación / Bloqueo por Movimientos Contables */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#15141f] border border-rose-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-fade-in relative text-xs">
            <button
              onClick={() => {
                setShowDeleteModal(null);
                setDeleteBlockedInfo(null);
              }}
              className="absolute top-4 right-4 text-gray-400 hover:text-white p-1"
            >
              <X className="w-5 h-5" />
            </button>

            {deleteBlockedInfo ? (
              // Case A: Blocked by registered movements
              <div className="space-y-4">
                <div className="flex items-center gap-3 border-b border-[#2d2025] pb-3">
                  <div className="p-2.5 rounded-full bg-rose-950/80 border border-rose-600/50 text-rose-400">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white font-serif-cpa">
                      Integridad Contable: No es Posible Eliminar
                    </h3>
                    <p className="text-rose-300 text-[11px] font-semibold">
                      La cuenta registra {deleteBlockedInfo.count} movimiento(s) en el Libro Diario
                    </p>
                  </div>
                </div>

                <div className="bg-[#1d1419] p-3.5 rounded-xl border border-rose-900/50 text-gray-300 space-y-2">
                  <p>
                    Por normativa SENIAT y principios contables (VEN-NIF), una cuenta con movimientos históricos no puede ser destruida ni eliminada físicamente, ya que rompería la concordancia de los asientos de los Libros Diario y Mayor.
                  </p>
                  <p className="font-semibold text-amber-300">
                    Solución recomendada: <strong>Desactivar la cuenta</strong>.
                  </p>
                  <p className="text-[11px] text-gray-400">
                    Al desactivarla, quedará oculta de los menús y asistentes conversacionales para nuevos registros, pero conservará intactos sus saldos e historial en los balances oficiales.
                  </p>
                </div>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-[#252538]">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteModal(null);
                      setDeleteBlockedInfo(null);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium"
                  >
                    Entendido, Cerrar
                  </button>
                  <button
                    type="button"
                    onClick={handleDeactivateInstead}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold flex items-center gap-1.5 shadow-md"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Desactivar Cuenta en su Lugar</span>
                  </button>
                </div>
              </div>
            ) : (
              // Case B: Allowed to delete (0 movements)
              <div className="space-y-4">
                <div className="flex items-center gap-3 border-b border-[#2d2025] pb-3">
                  <div className="p-2 rounded-full bg-rose-950/80 border border-rose-600/50 text-rose-400">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white font-serif-cpa">
                      ¿Eliminar Cuenta del Catálogo?
                    </h3>
                    <p className="text-gray-400 text-[11px]">
                      Esta cuenta no registra ningún movimiento contable
                    </p>
                  </div>
                </div>

                <p className="text-gray-300">
                  ¿Estás seguro de eliminar la cuenta <strong className="text-white">{showDeleteModal.code} - {showDeleteModal.name}</strong>?
                </p>

                <div className="flex justify-end gap-2.5 pt-2 border-t border-[#252538]">
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(null)}
                    className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold shadow-md"
                  >
                    Eliminar Definitivamente
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL: Confirmar Restauración al Plan de Cuentas Predeterminado */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#15141f] border border-amber-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl animate-fade-in relative text-xs space-y-4">
            <div className="flex items-center gap-3 border-b border-[#2d251a] pb-3">
              <div className="p-2 rounded-full bg-amber-950/80 border border-amber-600/50 text-amber-400">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white font-serif-cpa">
                  Restaurar Catálogo Predeterminado
                </h3>
                <p className="text-amber-300 text-[11px]">
                  Giro: {activeCompany.businessType}
                </p>
              </div>
            </div>

            <p className="text-gray-300">
              Esta acción reestablecerá el plan de cuentas inicial adaptado al giro comercial{' '}
              <strong className="text-white">{activeCompany.businessType}</strong>. Las cuentas creadas manualmente se reiniciarán.
            </p>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReset}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 text-black font-bold shadow-md"
              >
                Sí, Restaurar Plan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
