/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Folder,
  FileSpreadsheet,
  FileText,
  Cloud,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  LogOut,
  Upload,
  ArrowRight,
  ShieldCheck,
  X,
  Copy,
  Lock,
  Download,
  FileJson,
} from 'lucide-react';
import {
  GoogleDriveService,
  DriveFolderInfo,
  GoogleDocTemplate,
} from '../services/GoogleDriveService';
import {
  BankStatementItem,
  CashBox,
  CashMovement,
  Company,
  FiscalInvoice,
  JournalEntry,
  InventoryItem,
  SubscriptionPlanId,
  UserAccount,
} from '../types/accounting';
import { StorageService } from '../services/storageService';
import {
  computeCashFlowStatement,
  resolveCashFlowPeriodRange,
} from '../utils/cashFlowEngine';
import { buildCashFlowReportRows } from '../utils/excelExport';
import { FeatureKey, hasPlanFeature } from '../config/plansConfig';
import { safeCopyToClipboard } from '../utils/safeMath';

interface Props {
  isOpen: boolean;
  activeCompany: Company;
  user: UserAccount;
  invoices: FiscalInvoice[];
  journalEntries: JournalEntry[];
  inventoryItems: InventoryItem[];
  cashBoxes?: CashBox[];
  cashMovements?: CashMovement[];
  bankStatements?: BankStatementItem[];
  bcvRate: number;
  activePlanId?: SubscriptionPlanId;
  isDemoMode?: boolean;
  onRequirePlanFeature?: (feature: FeatureKey, onAllowed?: () => void) => boolean;
  onOpenLocalBackupModal?: (tab: 'export' | 'restore') => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const GoogleWorkspaceModal: React.FC<Props> = ({
  isOpen,
  activeCompany,
  user,
  invoices,
  journalEntries,
  inventoryItems,
  cashBoxes = [],
  cashMovements = [],
  bankStatements = [],
  bcvRate,
  activePlanId = 'firma_contable',
  isDemoMode = false,
  onRequirePlanFeature,
  onOpenLocalBackupModal,
  onClose,
  onToast,
}) => {
  const canUseDocs = isDemoMode || hasPlanFeature(activePlanId, 'office_and_print');
  const [isConnected, setIsConnected] = useState(false);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleUserName, setGoogleUserName] = useState<string | null>(null);
  const [googleUserPhoto, setGoogleUserPhoto] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'carpetas' | 'respaldos' | 'sheets' | 'docs'>('carpetas');

  // Drive Folders State
  const [folderInfo, setFolderInfo] = useState<DriveFolderInfo | null>(null);
  const [isInitializingFolders, setIsInitializingFolders] = useState(false);

  // Backup State
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [lastBackupUrl, setLastBackupUrl] = useState<string | null>(null);

  // Sheets Export State
  const [selectedSheetExport, setSelectedSheetExport] = useState<
    'TODOS' | 'VENTAS' | 'COMPRAS' | 'BALANCE' | 'INVENTARIO' | 'FLUJO_EFECTIVO'
  >('TODOS');
  const [isExportingSheet, setIsExportingSheet] = useState(false);
  const [lastSheetUrl, setLastSheetUrl] = useState<string | null>(null);

  // Docs Generator State
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('acta_asamblea');
  const [docCustomText, setDocCustomText] = useState('');
  const [isGeneratingDoc, setIsGeneratingDoc] = useState(false);
  const [lastDocUrl, setLastDocUrl] = useState<string | null>(null);

  // Selected Template
  const activeTemplate =
    GoogleDriveService.templates.find((t) => t.id === selectedTemplateId) ||
    GoogleDriveService.templates[0];

  useEffect(() => {
    // Check initial connection
    const connected = GoogleDriveService.isConnected();
    setIsConnected(connected);
    if (connected) {
      const u = GoogleDriveService.getCurrentUser();
      setGoogleUserEmail(u?.email || null);
      setGoogleUserName(u?.displayName || null);
      setGoogleUserPhoto(u?.photoURL || null);
    }

    const unsub = GoogleDriveService.initAuth(
      (u) => {
        setIsConnected(true);
        setGoogleUserEmail(u.email);
        setGoogleUserName(u.displayName);
        setGoogleUserPhoto(u.photoURL);
      },
      () => {
        setIsConnected(false);
        setGoogleUserEmail(null);
        setGoogleUserName(null);
        setGoogleUserPhoto(null);
      }
    );

    return () => unsub();
  }, []);

  // Sync template text when template or company changes
  useEffect(() => {
    if (activeTemplate) {
      const text = activeTemplate.generateText(
        {
          name: activeCompany.name,
          rif: activeCompany.rif,
          address: activeCompany.address,
          fiscalPeriod: activeCompany.fiscalPeriod,
          phone: activeCompany.phone,
          email: activeCompany.email,
          businessType: activeCompany.businessType,
          cpcName: user.name,
          cpcNumber: user.cpcNumber,
        },
        {
          fecha: new Date().toLocaleDateString('es-VE'),
          itemsCount: inventoryItems.length.toString(),
          valorTotal: inventoryItems
            .reduce((sum, item) => sum + item.currentStock * item.weightedAverageCostVES, 0)
            .toFixed(2),
        }
      );
      setDocCustomText(text);
    }
  }, [selectedTemplateId, activeCompany, user, inventoryItems]);

  if (!isOpen) return null;

  // Handle Google Login
  const handleConnectGoogle = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { user: u } = await GoogleDriveService.signIn();
      setIsConnected(true);
      setGoogleUserEmail(u.email);
      setGoogleUserName(u.displayName);
      setGoogleUserPhoto(u.photoURL);
      onToast('¡Cuenta de Google conectada exitosamente!');
      // Automatically initialize folder structure
      await handleInitializeFolders();
    } catch (err: any) {
      console.error(err);
      setErrorMsg(
        err.message || 'No se pudo completar la autenticación con Google. Verifique los permisos de ventana emergente.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setIsLoading(true);
    try {
      await GoogleDriveService.signOut();
      setIsConnected(false);
      setFolderInfo(null);
      setLastBackupUrl(null);
      setLastSheetUrl(null);
      setLastDocUrl(null);
      onToast('Sesión de Google desconectada.');
    } catch (err: any) {
      setErrorMsg(err.message || 'Error al desconectar');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Folder Initialization
  const handleInitializeFolders = async () => {
    setIsInitializingFolders(true);
    setErrorMsg(null);
    try {
      const info = await GoogleDriveService.initializeDriveStorage(activeCompany.name);
      setFolderInfo(info);
      onToast(`Estructura de carpetas verificada en Google Drive para ${activeCompany.name}.`);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error al crear la estructura de carpetas en Google Drive');
    } finally {
      setIsInitializingFolders(false);
    }
  };

  // Handle Backup to Drive
  const handleSaveBackup = async () => {
    setIsBackingUp(true);
    setErrorMsg(null);
    try {
      const jsonStr = StorageService.exportAllDataJson();
      const fileName = `Respaldo_ContabilidadFacil_${activeCompany.rif}_${new Date()
        .toISOString()
        .slice(0, 10)}.json`;

      const result = await GoogleDriveService.saveBackupToDrive(
        jsonStr,
        fileName,
        activeCompany.name
      );
      setLastBackupUrl(result.webViewLink);
      onToast(`¡Copia de respaldo guardada en Drive / Respaldos!`);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error al guardar respaldo en Google Drive');
    } finally {
      setIsBackingUp(false);
    }
  };

  // Handle Export to Google Sheets
  const handleExportSheet = async () => {
    setIsExportingSheet(true);
    setErrorMsg(null);
    try {
      const sheetsData: Array<{ title: string; rows: (string | number)[][] }> = [];

      // 1. Libro de Ventas
      if (selectedSheetExport === 'TODOS' || selectedSheetExport === 'VENTAS') {
        const salesInvoices = invoices.filter(
          (i) => i.companyId === activeCompany.id && i.book === 'VENTAS'
        );
        const headers = [
          'Operación',
          'Fecha',
          'RIF Cliente',
          'Razón Social',
          'N° Factura',
          'N° Control',
          'Serie',
          'Total con IVA (Bs.)',
          'Exento (Bs.)',
          'Base 16% (Bs.)',
          'IVA 16% (Bs.)',
          'Retención IVA (Bs.)',
          'N° Comprobante Ret.',
          'Ref USD',
        ];
        const rows: (string | number)[][] = [
          headers,
          ...salesInvoices.map((inv) => [
            inv.operationNumber,
            inv.operationDate,
            inv.partyRif,
            inv.partyName,
            inv.invoiceNumber,
            inv.controlNumber,
            inv.series,
            inv.totalWithVat,
            inv.exemptAmount,
            inv.baseGeneral,
            inv.vatGeneral,
            inv.vatRetained,
            inv.retentionVoucherNumber || '',
            inv.usdReferenceAmount || 0,
          ]),
        ];
        sheetsData.push({ title: 'Libro de Ventas', rows });
      }

      // 2. Libro de Compras
      if (selectedSheetExport === 'TODOS' || selectedSheetExport === 'COMPRAS') {
        const purchaseInvoices = invoices.filter(
          (i) => i.companyId === activeCompany.id && i.book === 'COMPRAS'
        );
        const headers = [
          'Operación',
          'Fecha',
          'RIF Proveedor',
          'Razón Social',
          'N° Factura',
          'N° Control',
          'Total con IVA (Bs.)',
          'Exento (Bs.)',
          'Base 16% (Bs.)',
          'IVA 16% (Bs.)',
          'Retención IVA (Bs.)',
          'N° Comprobante',
          'Ref USD',
        ];
        const rows: (string | number)[][] = [
          headers,
          ...purchaseInvoices.map((inv) => [
            inv.operationNumber,
            inv.operationDate,
            inv.partyRif,
            inv.partyName,
            inv.invoiceNumber,
            inv.controlNumber,
            inv.totalWithVat,
            inv.exemptAmount,
            inv.baseGeneral,
            inv.vatGeneral,
            inv.vatRetained,
            inv.retentionVoucherNumber || '',
            inv.usdReferenceAmount || 0,
          ]),
        ];
        sheetsData.push({ title: 'Libro de Compras', rows });
      }

      // 3. Inventarios
      if (selectedSheetExport === 'TODOS' || selectedSheetExport === 'INVENTARIO') {
        const compItems = inventoryItems.filter((i) => i.companyId === activeCompany.id);
        const headers = [
          'Código SKU',
          'Nombre Producto',
          'Categoría',
          'Unidad',
          'Existencia',
          'Costo Promedio CPP (Bs.)',
          'Valor Total Inventario (Bs.)',
          'Precio Venta (Bs.)',
          'Exento IVA',
        ];
        const rows: (string | number)[][] = [
          headers,
          ...compItems.map((item) => [
            item.sku,
            item.name,
            item.category,
            item.unit,
            item.currentStock,
            item.weightedAverageCostVES,
            item.currentStock * item.weightedAverageCostVES,
            item.salePriceVES,
            item.isVatExempt ? 'SI' : 'NO',
          ]),
        ];
        sheetsData.push({ title: 'Inventario CPP', rows });
      }

      // 4. Libro Diario
      if (selectedSheetExport === 'TODOS' || selectedSheetExport === 'BALANCE') {
        const compEntries = journalEntries.filter((e) => e.companyId === activeCompany.id);
        const headers = [
          'Asiento N°',
          'Fecha',
          'Descripción',
          'Doc Ref',
          'Código Cuenta',
          'Nombre Cuenta',
          'Debe (Bs.)',
          'Haber (Bs.)',
        ];
        const rows: (string | number)[][] = [headers];
        compEntries.forEach((entry) => {
          entry.lines.forEach((line) => {
            rows.push([
              entry.entryNumber,
              entry.date,
              entry.description,
              entry.referenceDoc,
              line.accountCode,
              line.accountName,
              line.debit,
              line.credit,
            ]);
          });
        });
        sheetsData.push({ title: 'Libro Diario', rows });
      }

      // 5. Estado de Flujos de Efectivo (VEN-NIF PYME Sección 7)
      if (selectedSheetExport === 'TODOS' || selectedSheetExport === 'FLUJO_EFECTIVO') {
        const fpParts = (activeCompany.fiscalPeriod || '').split('-');
        const now = new Date();
        const fpYear = parseInt(fpParts[0], 10) || now.getFullYear();
        const fpMonth = parseInt(fpParts[1], 10) || now.getMonth() + 1;
        const { startDate, endDate, periodLabel } = resolveCashFlowPeriodRange({
          preset: 'mensual',
          year: fpYear,
          month: fpMonth,
          quarter: (Math.floor((fpMonth - 1) / 3) + 1) as 1 | 2 | 3 | 4,
          semester: fpMonth <= 6 ? 1 : 2,
          customStart: `${fpYear}-${String(fpMonth).padStart(2, '0')}-01`,
          customEnd: `${fpYear}-${String(fpMonth).padStart(2, '0')}-28`,
        });

        const cfResult = computeCashFlowStatement({
          company: activeCompany,
          journalEntries,
          cashBoxes,
          cashMovements,
          bankStatements,
          bcvRate,
          startDate,
          endDate,
          periodLabel,
          preset: 'mensual',
        });

        const { summaryRows, accountsRows, detailRows } = buildCashFlowReportRows(
          activeCompany,
          cfResult,
          bcvRate
        );

        sheetsData.push({ title: 'Flujo Efectivo (Secc 7)', rows: summaryRows });
        if (selectedSheetExport === 'FLUJO_EFECTIVO') {
          sheetsData.push({ title: 'Saldos Caja y Bancos', rows: accountsRows });
          sheetsData.push({ title: 'Detalle Flujo Efectivo', rows: detailRows });
        }
      }

      const res = await GoogleDriveService.exportReportToGoogleSheet(
        `Reporte Fiscal ${selectedSheetExport}`,
        sheetsData,
        activeCompany.name
      );

      setLastSheetUrl(res.spreadsheetUrl);
      onToast('¡Hoja de cálculo creada exitosamente en Google Sheets y guardada en su Drive!');
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error al exportar a Google Sheets');
    } finally {
      setIsExportingSheet(false);
    }
  };

  // Handle Document Generation in Google Docs
  const handleGenerateDoc = async () => {
    if (onRequirePlanFeature && !onRequirePlanFeature('office_and_print')) {
      return;
    }
    setIsGeneratingDoc(true);
    setErrorMsg(null);
    try {
      const res = await GoogleDriveService.generateDocumentInGoogleDocs(
        activeTemplate.title,
        docCustomText,
        activeTemplate.category,
        activeCompany.name
      );

      setLastDocUrl(res.documentUrl);
      onToast(`¡Documento '${activeTemplate.title}' creado exitosamente en Google Docs!`);
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error al generar documento en Google Docs');
    } finally {
      setIsGeneratingDoc(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#12121a] border border-[#d4af37]/60 rounded-2xl w-full max-w-4xl p-6 shadow-2xl text-white space-y-5 max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#272639] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 via-emerald-500 to-amber-500 p-0.5 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <div className="w-full h-full bg-[#12121a] rounded-[10px] flex items-center justify-center">
                <Cloud className="w-5 h-5 text-blue-400" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-serif-cpa text-lg font-bold text-white">
                  Integración con Google Drive, Sheets & Docs
                </h3>
                <span className="text-[10px] bg-blue-950/80 text-blue-300 border border-blue-600/40 px-2 py-0.5 rounded-full font-bold">
                  Gratuito • Sin Office
                </span>
              </div>
              <p className="text-xs text-gray-400">
                Respaldo en la nube, reportes en hojas de cálculo y actas legales automáticas para{' '}
                <strong className="text-amber-300">{activeCompany.name}</strong>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Auth Status Banner */}
        <div className="bg-[#181824] border border-[#2b2a40] rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          {isConnected ? (
            <div className="flex items-center gap-3">
              {googleUserPhoto ? (
                <img
                  src={googleUserPhoto}
                  alt={googleUserName || 'Google User'}
                  className="w-10 h-10 rounded-full border border-emerald-500"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-emerald-950 border border-emerald-600 flex items-center justify-center text-emerald-300 font-bold text-sm">
                  {googleUserName?.slice(0, 2).toUpperCase() || 'GD'}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-white">
                    {googleUserName || 'Cuenta de Google Conectada'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] bg-emerald-950/80 text-emerald-300 border border-emerald-600/40 px-1.5 py-0.2 rounded font-bold">
                    <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                    Conectado
                  </span>
                </div>
                <div className="text-[11px] text-gray-400 font-mono-numbers">
                  {googleUserEmail}
                </div>
              </div>
            </div>
          ) : (
            <div>
              <div className="text-xs font-semibold text-amber-200">
                Conecte su cuenta personal de Google (Gmail / Workspace)
              </div>
              <div className="text-[11px] text-gray-400">
                Permite crear automáticamente las carpetas de su empresa en Drive y exportar sin necesidad de tener Microsoft Office instalado.
              </div>
            </div>
          )}

          <div>
            {isConnected ? (
              <button
                onClick={handleDisconnectGoogle}
                disabled={isLoading}
                className="py-1.5 px-3 rounded-lg bg-[#272639] hover:bg-[#383750] text-gray-300 hover:text-red-300 text-xs font-medium flex items-center gap-1.5 transition-colors border border-[#3b3a55]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Desconectar Cuenta</span>
              </button>
            ) : (
              <button
                onClick={handleConnectGoogle}
                disabled={isLoading}
                className="py-2 px-4 rounded-xl bg-white hover:bg-gray-100 text-gray-800 text-xs font-bold flex items-center gap-2 shadow-lg transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                </svg>
                <span>{isLoading ? 'Conectando...' : 'Conectar con Google'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Error Notification */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 text-red-200 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Feature Tabs */}
        {isConnected ? (
          <div>
            <div className="flex border-b border-[#252438] space-x-2 text-xs font-semibold mb-4">
              <button
                onClick={() => setActiveTab('carpetas')}
                className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'carpetas'
                    ? 'border-[#d4af37] text-[#f5de8f]'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>1. Carpetas en Drive</span>
              </button>
              <button
                onClick={() => setActiveTab('respaldos')}
                className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'respaldos'
                    ? 'border-[#d4af37] text-[#f5de8f]'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>2. Copia de Respaldo</span>
              </button>
              <button
                onClick={() => setActiveTab('sheets')}
                className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'sheets'
                    ? 'border-[#d4af37] text-[#f5de8f]'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>3. Exportar Google Sheets</span>
              </button>
              <button
                onClick={() => {
                  if (!canUseDocs && onRequirePlanFeature) {
                    onRequirePlanFeature('office_and_print', () => setActiveTab('docs'));
                    return;
                  }
                  setActiveTab('docs');
                }}
                className={`pb-2.5 px-3 border-b-2 flex items-center gap-1.5 transition-colors ${
                  activeTab === 'docs'
                    ? 'border-[#d4af37] text-[#f5de8f]'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-blue-400" />
                <span>4. Generar Google Docs (Actas & SENIAT)</span>
                {!canUseDocs && <Lock className="w-3 h-3 text-amber-400" />}
              </button>
            </div>

            {/* TAB 1: Carpetas en Google Drive */}
            {activeTab === 'carpetas' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-gray-300">
                    Estructura automática creada en la unidad personal de Google Drive para la empresa{' '}
                    <strong className="text-amber-300">{activeCompany.name}</strong>:
                  </div>
                  <button
                    onClick={handleInitializeFolders}
                    disabled={isInitializingFolders}
                    className="py-1 px-2.5 rounded-lg bg-[#1f1e2c] hover:bg-[#2c2b3e] text-[11px] font-medium text-amber-300 flex items-center gap-1 transition-colors border border-[#37354d]"
                  >
                    <RefreshCw className={`w-3 h-3 ${isInitializingFolders ? 'animate-spin' : ''}`} />
                    <span>Verificar / Crear Carpetas</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {/* Root Company Folder */}
                  <div className="p-3.5 rounded-xl bg-[#171626] border border-[#2e2d42] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Folder className="w-4 h-4 text-[#d4af37]" />
                        <span className="font-bold text-white">Carpeta Principal</span>
                      </div>
                      <span className="text-[10px] bg-amber-950 text-amber-300 px-1.5 py-0.5 rounded">
                        Raíz
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 font-mono-numbers">
                      Contabilidad Fácil / {activeCompany.name}
                    </p>
                    {folderInfo?.rootFolderUrl && (
                      <a
                        href={folderInfo.rootFolderUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
                      >
                        <span>Abrir carpeta en Google Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Subfolder 1: Libros y Reportes */}
                  <div className="p-3.5 rounded-xl bg-[#171626] border border-[#2e2d42] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                        <span className="font-bold text-white">Libros y Reportes</span>
                      </div>
                      <span className="text-[10px] bg-emerald-950 text-emerald-300 px-1.5 py-0.5 rounded">
                        Subcarpeta
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Hojas de cálculo de Libros de Compras, Ventas, Balances e Inventarios.
                    </p>
                    {folderInfo?.subfolders.librosReportesUrl && (
                      <a
                        href={folderInfo.subfolders.librosReportesUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        <span>Ver archivos en Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Subfolder 2: Actas */}
                  <div className="p-3.5 rounded-xl bg-[#171626] border border-[#2e2d42] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-purple-400" />
                        <span className="font-bold text-white">Actas</span>
                      </div>
                      <span className="text-[10px] bg-purple-950 text-purple-300 px-1.5 py-0.5 rounded">
                        Subcarpeta
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Actas de asambleas de accionistas, tomas de inventario físico y juntas.
                    </p>
                    {folderInfo?.subfolders.actasUrl && (
                      <a
                        href={folderInfo.subfolders.actasUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-purple-400 hover:underline flex items-center gap-1"
                      >
                        <span>Ver actas en Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Subfolder 3: Cartas SENIAT */}
                  <div className="p-3.5 rounded-xl bg-[#171626] border border-[#2e2d42] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-cyan-400" />
                        <span className="font-bold text-white">Cartas SENIAT</span>
                      </div>
                      <span className="text-[10px] bg-cyan-950 text-cyan-300 px-1.5 py-0.5 rounded">
                        Subcarpeta
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Comunicaciones formales al SENIAT, constancias de ingresos y descargos.
                    </p>
                    {folderInfo?.subfolders.cartasSeniatUrl && (
                      <a
                        href={folderInfo.subfolders.cartasSeniatUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-cyan-400 hover:underline flex items-center gap-1"
                      >
                        <span>Ver cartas en Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>

                  {/* Subfolder 4: Respaldos */}
                  <div className="p-3.5 rounded-xl bg-[#171626] border border-[#2e2d42] space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Cloud className="w-4 h-4 text-amber-400" />
                        <span className="font-bold text-white">Respaldos</span>
                      </div>
                      <span className="text-[10px] bg-amber-950 text-amber-300 px-1.5 py-0.5 rounded">
                        Subcarpeta
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Archivos de seguridad con toda la base de datos contable de la empresa.
                    </p>
                    {folderInfo?.subfolders.respaldosUrl && (
                      <a
                        href={folderInfo.subfolders.respaldosUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[11px] text-amber-400 hover:underline flex items-center gap-1"
                      >
                        <span>Ver respaldos en Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Respaldos Automáticos */}
            {activeTab === 'respaldos' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#161624] border border-[#2e2d42] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-white text-sm">
                        Copia de Seguridad en su Google Drive
                      </h4>
                      <p className="text-xs text-gray-400">
                        Guarda una instantánea completa de la contabilidad (facturas, asientos, inventario y configuración) en la subcarpeta{' '}
                        <strong className="text-amber-300">Contabilidad Fácil / {activeCompany.name} / Respaldos</strong>.
                      </p>
                    </div>
                    <button
                      onClick={handleSaveBackup}
                      disabled={isBackingUp}
                      className="py-2 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold flex items-center gap-1.5 shadow-lg transition-all"
                    >
                      <Upload className="w-4 h-4" />
                      <span>{isBackingUp ? 'Subiendo...' : 'Guardar Respaldo en Drive'}</span>
                    </button>
                  </div>

                  {lastBackupUrl && (
                    <div className="p-3 bg-emerald-950/40 border border-emerald-600/50 rounded-xl text-xs text-emerald-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>¡Respaldo resguardado con éxito en su Google Drive!</span>
                      </div>
                      <a
                        href={lastBackupUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline text-white hover:text-emerald-300 flex items-center gap-1"
                      >
                        <span>Abrir archivo</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>

                {onOpenLocalBackupModal && (
                  <div className="p-4 rounded-xl bg-[#161624] border border-[#2e2d42] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-semibold text-white text-sm flex items-center gap-1.5">
                        <FileJson className="w-4 h-4 text-[#d4af37]" />
                        <span>Respaldo y Restauración en Archivo JSON Local</span>
                      </h4>
                      <p className="text-xs text-gray-400">
                        Descarga o restaura un archivo JSON completo en tu dispositivo con validación previa.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLocalBackupModal('export');
                        }}
                        className="py-2 px-3 rounded-xl bg-[#252336] hover:bg-[#322f49] border border-[#d4af37]/50 text-[#f5de8f] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Respaldar JSON</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenLocalBackupModal('restore');
                        }}
                        className="py-2 px-3 rounded-xl bg-[#1b2b20] hover:bg-[#253d2d] border border-emerald-500/50 text-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Restaurar JSON</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: Exportar a Google Sheets */}
            {activeTab === 'sheets' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#161624] border border-[#2e2d42] space-y-3">
                  <div>
                    <h4 className="font-semibold text-white text-sm flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                      Exportación Directa a Hoja de Google Sheets
                    </h4>
                    <p className="text-xs text-gray-400">
                      Crea un documento de hoja de cálculo en su Google Drive, totalmente formateado y listo para compartir o auditar, sin necesitar software de escritorio.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <label className="text-xs text-gray-300 font-medium">Contenido a exportar:</label>
                    <select
                      value={selectedSheetExport}
                      onChange={(e: any) => setSelectedSheetExport(e.target.value)}
                      className="bg-black text-[#f5de8f] text-xs px-3 py-1.5 rounded-lg border border-[#3b3a55] focus:border-[#d4af37]"
                    >
                      <option value="TODOS">Dossier Completo (Ventas, Compras, Diario, Flujo e Inventarios)</option>
                      <option value="FLUJO_EFECTIVO">Solo Flujo de Efectivo (VEN-NIF Sección 7)</option>
                      <option value="VENTAS">Solo Libro de Ventas SENIAT</option>
                      <option value="COMPRAS">Solo Libro de Compras SENIAT</option>
                      <option value="BALANCE">Solo Libro Diario & Movimientos</option>
                      <option value="INVENTARIO">Solo Inventario y Costo Promedio (CPP)</option>
                    </select>

                    <button
                      onClick={handleExportSheet}
                      disabled={isExportingSheet}
                      className="py-2 px-4 rounded-xl bg-[#1b3323] hover:bg-[#254932] border border-emerald-500 text-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-md"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                      <span>{isExportingSheet ? 'Generando Sheet...' : 'Crear Google Sheet'}</span>
                    </button>
                  </div>

                  {lastSheetUrl && (
                    <div className="p-3 bg-emerald-950/40 border border-emerald-600/50 rounded-xl text-xs text-emerald-200 flex items-center justify-between mt-3">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>¡Hoja de cálculo generada y archivada en 'Libros y Reportes'!</span>
                      </div>
                      <a
                        href={lastSheetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline text-white hover:text-emerald-300 flex items-center gap-1"
                      >
                        <span>Abrir en Google Sheets</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: Generar Documentos Google Docs */}
            {activeTab === 'docs' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-[#161624] border border-[#2e2d42] space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h4 className="font-semibold text-white text-sm flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-blue-400" />
                        Redactor de Actas, Cartas SENIAT y Constancias en Google Docs
                      </h4>
                      <p className="text-xs text-gray-400">
                        Seleccione una plantilla legal o tributaria venezolana, adáptela y genere el documento oficial directamente en su cuenta de Google Docs.
                      </p>
                    </div>

                    <button
                      onClick={handleGenerateDoc}
                      disabled={isGeneratingDoc}
                      className="py-2 px-4 rounded-xl bg-[#1b253b] hover:bg-[#263756] border border-blue-500 text-blue-200 text-xs font-bold flex items-center gap-1.5 transition-all shadow-md"
                    >
                      <FileText className="w-4 h-4 text-blue-400" />
                      <span>{isGeneratingDoc ? 'Creando Doc...' : 'Generar en Google Docs'}</span>
                    </button>
                  </div>

                  {/* Template Picker */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                    {GoogleDriveService.templates.map((tmpl) => (
                      <button
                        key={tmpl.id}
                        onClick={() => setSelectedTemplateId(tmpl.id)}
                        className={`p-2.5 rounded-xl text-left border transition-all text-xs ${
                          selectedTemplateId === tmpl.id
                            ? 'bg-[#212338] border-[#d4af37] text-white shadow-md'
                            : 'bg-[#181826] border-[#2b2a40] text-gray-400 hover:text-white hover:bg-[#1e1d30]'
                        }`}
                      >
                        <div className="font-bold truncate text-[11px] text-amber-200">
                          {tmpl.title}
                        </div>
                        <div className="text-[10px] text-gray-400 mt-1 line-clamp-2">
                          {tmpl.description}
                        </div>
                        <div className="mt-2 text-[9px] uppercase font-bold text-gray-500">
                          Destino: {tmpl.category}
                        </div>
                      </button>
                    ))}
                  </div>

                  {/* Editor / Live Preview */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center text-xs text-gray-400">
                      <span>Vista previa y editor del texto a transferir a Google Docs:</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await safeCopyToClipboard(docCustomText);
                          onToast(
                            ok
                              ? 'Texto copiado al portapapeles.'
                              : 'No se pudo copiar automáticamente. Seleccione el texto manualmente.'
                          );
                        }}
                        className="text-[11px] text-amber-300 hover:underline flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copiar texto</span>
                      </button>
                    </div>
                    <textarea
                      rows={9}
                      value={docCustomText}
                      onChange={(e) => setDocCustomText(e.target.value)}
                      className="w-full bg-black text-gray-200 p-3 rounded-xl border border-[#3b3a55] font-mono-numbers text-xs leading-relaxed focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  {lastDocUrl && (
                    <div className="p-3 bg-blue-950/40 border border-blue-600/50 rounded-xl text-xs text-blue-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-blue-400" />
                        <span>¡Documento creado y clasificado en la carpeta '{activeTemplate.category}'!</span>
                      </div>
                      <a
                        href={lastDocUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-bold underline text-white hover:text-blue-300 flex items-center gap-1"
                      >
                        <span>Abrir y Editar en Google Docs</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* When NOT connected: Explanation and Benefits */
          <div className="p-6 rounded-2xl bg-[#161624] border border-[#2a293d] text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-blue-500/20 via-emerald-500/20 to-amber-500/20 border border-[#d4af37]/40 flex items-center justify-center">
              <Cloud className="w-6 h-6 text-[#d4af37]" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h4 className="font-serif-cpa text-base font-bold text-white">
                Vincule su cuenta de Google en 1 Clic
              </h4>
              <p className="text-xs text-gray-400 leading-relaxed">
                No requiere configurar servidores ni instalar suites ofimáticas. Al conectar su cuenta:
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-left max-w-2xl mx-auto text-xs">
              <div className="p-3 bg-[#1d1c2d] rounded-xl border border-[#333149] space-y-1">
                <span className="font-bold text-white block">📁 Carpetas Automáticas</span>
                <span className="text-gray-400 text-[11px] block">
                  Organización en carpetas: Libros y Reportes, Actas, Cartas SENIAT y Respaldos.
                </span>
              </div>
              <div className="p-3 bg-[#1d1c2d] rounded-xl border border-[#333149] space-y-1">
                <span className="font-bold text-emerald-300 block">📊 Google Sheets</span>
                <span className="text-gray-400 text-[11px] block">
                  Exportación directa de libros fiscales de compras y ventas sin necesitar Excel.
                </span>
              </div>
              <div className="p-3 bg-[#1d1c2d] rounded-xl border border-[#333149] space-y-1">
                <span className="font-bold text-blue-300 block">📝 Google Docs</span>
                <span className="text-gray-400 text-[11px] block">
                  Generación de actas de asamblea, descargos al SENIAT y constancias de ingresos.
                </span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleConnectGoogle}
                disabled={isLoading}
                className="py-2.5 px-6 rounded-xl bg-white hover:bg-gray-100 text-gray-800 text-xs font-bold inline-flex items-center gap-2 shadow-xl hover:shadow-2xl transition-all cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                </svg>
                <span>{isLoading ? 'Conectando con Google...' : 'Autorizar y Conectar Cuenta de Google'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#252438]">
          {onOpenLocalBackupModal ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLocalBackupModal('export');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#1d1c2b] hover:bg-[#2a283e] border border-[#d4af37]/40 text-[#f5de8f] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Respaldar Datos (JSON)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLocalBackupModal('restore');
                }}
                className="px-3 py-1.5 rounded-xl bg-[#192820] hover:bg-[#233a2d] border border-emerald-500/40 text-emerald-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restaurar Respaldo (JSON)</span>
              </button>
            </div>
          ) : (
            <span />
          )}
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#222131] hover:bg-[#2d2c40] text-gray-300 text-xs font-semibold transition-colors"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
