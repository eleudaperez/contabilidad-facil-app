/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  BookOpen,
  FileSpreadsheet,
  Landmark,
  Scale,
  Package,
  Calculator,
  Globe,
  FileCheck2,
  Calendar,
  Building2,
  Download,
  AlertTriangle,
  Layers,
  HelpCircle,
  ExternalLink,
  LayoutDashboard,
  FolderTree,
  Users,
  RotateCcw,
  ShieldCheck,
  Receipt,
  Wallet,
  Activity,
  Lock,
  Split,
  Factory,
  Send,
} from 'lucide-react';
import { StorageService } from './services/storageService';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  Company,
  FiscalInvoice,
  JournalEntry,
  InventoryItem,
  BankStatementItem,
  UserAccount,
  DEFAULT_NOTIFICATION_SETTINGS,
  ObligationItem,
  ObligationPaymentReceipt,
  Employee,
  PayrollPeriod,
  BenefitAdvance,
  SettlementRecord,
  InvoiceImportBatch,
  IslrRetentionRecord,
  CashBox,
  CashMovement,
  CashCountRecord,
  SubscriptionPlanId,
  ProductionOrder,
} from './types/accounting';
import { HeaderNav } from './components/HeaderNav';
import { FinancialDashboard } from './components/FinancialDashboard';
import { ConversationalJournal } from './components/ConversationalJournal';
import { GeneralLedgerJournal } from './components/GeneralLedgerJournal';
import { FiscalBooks } from './components/FiscalBooks';
import { BankReconciliation } from './components/BankReconciliation';
import { FinancialStatements } from './components/FinancialStatements';
import { InventoryManager } from './components/InventoryManager';
import { SeniatReferenceCenter } from './components/SeniatReferenceCenter';
import { VatDeclarationClosure } from './components/VatDeclarationClosure';
import { AccountingCalculator } from './components/AccountingCalculator';
import { ObligationsCalendar } from './components/ObligationsCalendar';
import { ChartOfAccountsManager } from './components/ChartOfAccountsManager';
import { PayrollAndBenefitsManager } from './components/PayrollAndBenefitsManager';
import { SmartAuditModule } from './components/SmartAuditModule';
import { IslrRetentionsModule } from './components/IslrRetentionsModule';
import { CashManager } from './components/CashManager';
import { CompanyModal } from './components/CompanyModal';
import { ExcelImportModal } from './components/ExcelImportModal';
import { InvoicePhotoCaptureModal } from './components/InvoicePhotoCaptureModal';
import { UserProfileModal } from './components/UserProfileModal';
import { VoiceAudioModal } from './components/VoiceAudioModal';
import { SmartRemindersModal } from './components/SmartRemindersModal';
import { PlainLanguageExplainerModal } from './components/PlainLanguageExplainerModal';
import { GoogleWorkspaceModal } from './components/GoogleWorkspaceModal';
import { BackupRestoreModal } from './components/BackupRestoreModal';
import { PlanUpgradeModal, SubscriptionModalTab } from './components/PlanUpgradeModal';
import { BrandLogo } from './components/BrandLogo';
import { ProrationModule } from './components/ProrationModule';
import { ProductionAccountingModule } from './components/ProductionAccountingModule';
import { AccountingGuideModule } from './components/AccountingGuideModule';
import { GoogleDriveService } from './services/GoogleDriveService';
import { OfflineSyncService } from './services/offlineSyncService';
import { exportCompleteDossierToExcel } from './utils/excelExport';
import { BcvRateService } from './services/BcvRateService';
import { BcvHistoryModal } from './components/BcvHistoryModal';
import { WebNotificationService } from './services/WebNotificationService';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import { auth } from './services/firebase';
import { FirestoreStorage, SyncStatus } from './services/firestoreStorageService';
import { AuthScreen } from './components/AuthScreen';
import {
  AppModuleId,
  FeatureKey,
  MODULE_FEATURE_MAP,
  PLANS_CATALOG,
  SALES_TELEGRAM_PHONE,
  SALES_TELEGRAM_URL,
  canCreateMoreCompanies,
  getPlanGateMessage,
  hasPlanFeature,
  persistLocalPlan,
  resolveUserPlan,
} from './config/plansConfig';
import {
  BackupPayload,
  applyBackupLocally,
  buildCompleteBackupPayload,
  downloadBackupJsonFile,
} from './utils/backupService';

const DEMO_MODE_STORAGE_KEY = 'cf_demo_mode_v1';

export default function App() {
  // Firebase Auth & Cloud Firestore State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  // App state
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [user, setUser] = useState<UserAccount | null>(null);
  const initialBcvRecord = BcvRateService.getCurrentRateRecord();
  const [bcvRate, setBcvRate] = useState<number>(initialBcvRecord.rate);
  const [rateSource, setRateSource] = useState<'AUTO' | 'MANUAL'>(initialBcvRecord.source);
  const [isBcvHistoryOpen, setIsBcvHistoryOpen] = useState(false);
  const [isSyncingBcv, setIsSyncingBcv] = useState(false);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [invoices, setInvoices] = useState<FiscalInvoice[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [bankStatements, setBankStatements] = useState<BankStatementItem[]>([]);
  const [obligations, setObligations] = useState<ObligationItem[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [payrollPeriods, setPayrollPeriods] = useState<PayrollPeriod[]>([]);
  const [benefitAdvances, setBenefitAdvances] = useState<BenefitAdvance[]>([]);
  const [settlements, setSettlements] = useState<SettlementRecord[]>([]);
  const [islrRetentions, setIslrRetentions] = useState<IslrRetentionRecord[]>([]);
  const [cashBoxes, setCashBoxes] = useState<CashBox[]>([]);
  const [cashMovements, setCashMovements] = useState<CashMovement[]>([]);
  const [cashCounts, setCashCounts] = useState<CashCountRecord[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);

  // Navigation tab
  const [activeModule, setActiveModule] = useState<AppModuleId>('dashboard');

  // Modals
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isCompanyModalOpen, setIsCompanyModalOpen] = useState(false);
  const [companyToEdit, setCompanyToEdit] = useState<Company | null>(null);
  const [companyModalInitialTab, setCompanyModalInitialTab] = useState<
    'general' | 'series' | 'fiscal_params' | 'notifications' | 'payment_billing'
  >('general');
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importTarget, setImportTarget] = useState<'VENTAS' | 'COMPRAS' | 'INVENTARIO' | 'DIARIO'>('VENTAS');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [showDeleteSampleModal, setShowDeleteSampleModal] = useState(false);
  const [showRestoreSampleModal, setShowRestoreSampleModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Modals de Herramientas y Sincronización
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isRemindersModalOpen, setIsRemindersModalOpen] = useState(false);
  const [isExplainerModalOpen, setIsExplainerModalOpen] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(OfflineSyncService.isOnline());

  // Google Workspace (Drive, Sheets & Docs) State
  const [isGoogleModalOpen, setIsGoogleModalOpen] = useState(false);
  const [isGoogleConnected, setIsGoogleConnected] = useState(GoogleDriveService.isConnected());
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(
    GoogleDriveService.getCurrentUser()?.email || null
  );

  // SaaS Plan & Backup/Restore State
  const [activePlanId, setActivePlanId] = useState<SubscriptionPlanId>(() => resolveUserPlan());
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [planModalTab, setPlanModalTab] = useState<SubscriptionModalTab>('planes');
  const [planBlockedFeature, setPlanBlockedFeature] = useState<FeatureKey | null>(null);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [backupModalTab, setBackupModalTab] = useState<'export' | 'restore'>('export');
  const [backupInitialContent, setBackupInitialContent] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const openPlanModalWithTab = (
    tab: SubscriptionModalTab = 'planes',
    blocked: FeatureKey | null = null
  ) => {
    setPlanBlockedFeature(blocked);
    setPlanModalTab(tab);
    setIsPlanModalOpen(true);
  };

  const handleSelectPlan = async (planId: SubscriptionPlanId) => {
    setActivePlanId(planId);
    persistLocalPlan(planId);
    if (user) {
      const updatedUser: UserAccount = { ...user, planId };
      setUser(updatedUser);
      StorageService.setUser(updatedUser);
    }
    if (firebaseUser) {
      try {
        await FirestoreStorage.saveUserProfile(firebaseUser.uid, { planId });
      } catch (err) {
        console.error('Error saving planId to Firestore:', err);
      }
    }
    showToast(`Plan activo actualizado a: ${PLANS_CATALOG[planId].name}`);
  };

  const isDemoSession = isDemoMode && !firebaseUser;

  const effectiveHasFeature = (feature: FeatureKey): boolean => {
    return isDemoSession || hasPlanFeature(activePlanId, feature);
  };

  const requirePlanFeature = (feature: FeatureKey, onAllowed?: () => void): boolean => {
    if (effectiveHasFeature(feature)) {
      onAllowed?.();
      return true;
    }
    openPlanModalWithTab('planes', feature);
    return false;
  };

  const handleNavigateModule = (mod: AppModuleId) => {
    const feature = MODULE_FEATURE_MAP[mod];
    requirePlanFeature(feature, () => setActiveModule(mod));
  };

  const handleOpenBackupModal = (
    tab: 'export' | 'restore' = 'export',
    initialContent: string | null = null
  ) => {
    requirePlanFeature('backup_restore', () => {
      setBackupModalTab(tab);
      setBackupInitialContent(initialContent);
      setIsBackupModalOpen(true);
    });
  };

  // Helper to load complete Firestore data tree for authenticated user
  const loadUserDataFromFirestore = async (uid: string, preferredCompanyId?: string) => {
    try {
      let comps = await FirestoreStorage.getCompanies(uid);
      if (!comps || comps.length === 0) {
        // Create an initial default company in Firestore for new user
        const defaultComp: Company = {
          id: 'comp_' + Date.now(),
          name: 'Mi Empresa C.A.',
          rif: 'J-12345678-9',
          address: 'Caracas, Distrito Capital, Venezuela',
          phone: '+58 212-0000000',
          email: firebaseUser?.email || 'empresa@correo.com',
          businessType: 'Comercial',
          isSpecialTaxpayer: false,
          retentionRate: 75,
          defaultInvoicingMethod: 'portal_app_seniat',
          series: [
            {
              id: 'ser_01',
              name: 'Serie A',
              prefix: 'A-',
              description: 'Serie Principal Facturación',
              nextInvoiceNumber: 1,
              nextControlNumber: 1,
              invoicingMethod: 'portal_app_seniat',
            },
          ],
          activeSeriesId: 'ser_01',
          fiscalPeriod: new Date().toISOString().slice(0, 7),
          fiscalParams: {
            vatGeneral: 16,
            vatReduced: 8,
            vatAdditional: 31,
            igtfRate: 3,
            specialRetentionDefault: 75,
            allowManualOverrides: true,
            notes: 'Normativa vigente SENIAT',
          },
          laborMunicipalParams: {
            hasEmployees: false,
            minUrbanSalaryVES: 0,
            monthlyPayrollBaseVES: 0,
            quarterlyPayrollBaseVES: 0,
            employeesCount: 0,
            ivssRiskClass: 1,
            ivssWorkerRate: 4,
            ivssCapSalaries: 5,
            paroForzosoWorkerRate: 0.5,
            paroForzosoEmployerRate: 2,
            paroForzosoCapSalaries: 10,
            faovWorkerRate: 1,
            faovEmployerRate: 2,
            incesEmployerRate: 2,
            incesWorkerRate: 0.5,
            municipalityName: '',
            municipalityDueDay: 15,
            municipalityActivityRate: 0,
            municipalityGrossIncomeEstimateVES: 0,
            rnetSolvencyExpirationDate: '',
            advanceReminderDays: 5,
            foodAllowanceMonthlyVES: 0,
            profitSharingDaysLOTTT: 30,
            vacationBonusBaseDaysLOTTT: 15,
            bcvInterestRateSeveranceAnnual: 0,
            settlementPaymentDaysLimit: 5,
            fideicomisoDefaultModality: 'contabilidad_empresa',
          },
          isSampleData: false,
          createdAt: new Date().toISOString(),
        };
        await FirestoreStorage.saveCompany(uid, defaultComp);
        comps = [defaultComp];
      }

      // Normalize & softly merge any missing sample companies if sample data wasn't deleted
      const sampleDeletedFlag = StorageService.isSampleDataDeleted();
      const seeds = StorageService.getSampleSeeds();
      let normalizedComps = comps.map((c) => {
        if (c.id === 'comp-2' && c.name === 'Distribuidora Los Próceres, S.R.L.' && (c.isSampleData ?? true) && !sampleDeletedFlag) {
          const updatedSample = seeds.companies.find((sc) => sc.id === 'comp-2');
          if (updatedSample) {
            FirestoreStorage.saveCompany(uid, updatedSample).catch(console.error);
            return updatedSample;
          }
        }
        if ((c.id === 'comp-1' || c.id === 'comp-2' || c.id === 'comp-3') && c.isSampleData === undefined) {
          return { ...c, isSampleData: true };
        }
        return c;
      });

      if (!sampleDeletedFlag) {
        for (const sc of seeds.companies) {
          if (!normalizedComps.some((c) => c.id === sc.id)) {
            normalizedComps.push(sc);
            FirestoreStorage.saveCompany(uid, sc).catch(console.error);
          }
        }
      }
      comps = normalizedComps;

      setCompanies(comps);

      // Determine active company
      const storedActiveId = localStorage.getItem('cf_active_company_id_v1')?.replace(/"/g, '');
      const activeId = preferredCompanyId || storedActiveId || comps[0]?.id;
      const active = comps.find((c) => c.id === activeId) || comps[0];
      setActiveCompany(active);
      StorageService.setActiveCompany(active.id);

      // Load user profile (REGLA 2: sin nombres ni números de CPC inventados)
      const userProfile = await FirestoreStorage.getUserProfile(uid);
      const resolvedPlan = resolveUserPlan(
        userProfile ? ({ ...userProfile, id: uid } as UserAccount) : null
      );
      const appUser: UserAccount = {
        id: uid,
        name: userProfile?.name || firebaseUser?.displayName || '',
        email: userProfile?.email || firebaseUser?.email || '',
        role: userProfile?.role || 'contador',
        cpcNumber: userProfile?.cpcNumber || '',
        rif: userProfile?.rif || '',
        phone: userProfile?.phone || '',
        planId: resolvedPlan,
        assignedCompanyIds: comps.map((c) => c.id),
      };
      setUser(appUser);
      setActivePlanId(resolvedPlan);
      persistLocalPlan(resolvedPlan);
      StorageService.setUser(appUser);

      // Load subcollections for active company
      if (active) {
        const [entries, invs, invItems, bank, obs, emps, payrolls, advs, settles, islrList, cBoxes, cMovs, cCounts] = await Promise.all([
          FirestoreStorage.getJournalEntries(uid, active.id),
          FirestoreStorage.getInvoices(uid, active.id),
          FirestoreStorage.getInventoryItems(uid, active.id),
          FirestoreStorage.getBankStatements(uid, active.id),
          FirestoreStorage.getObligations(uid, active.id),
          FirestoreStorage.getEmployees(uid, active.id),
          FirestoreStorage.getPayrollPeriods(uid, active.id),
          FirestoreStorage.getBenefitAdvances(uid, active.id),
          FirestoreStorage.getSettlements(uid, active.id),
          FirestoreStorage.getIslrRetentions(uid, active.id),
          FirestoreStorage.getCashBoxes(uid, active.id),
          FirestoreStorage.getCashMovements(uid, active.id),
          FirestoreStorage.getCashCounts(uid, active.id),
        ]);

        let resolvedEntries = entries || [];
        let resolvedInvoices = invs || [];
        let resolvedInventory = invItems || [];
        let resolvedBank = bank || [];
        let resolvedObs = obs || [];
        let resolvedEmployees = emps || [];
        let resolvedAdvances = advs || [];
        let resolvedIslr = islrList || [];
        let resolvedCashBoxes = cBoxes || [];
        let resolvedCashMovements = cMovs || [];
        let resolvedCashCounts = cCounts || [];

        const isSampleActive =
          Boolean(active.isSampleData) ||
          active.id === 'comp-1' ||
          active.id === 'comp-2' ||
          active.id === 'comp-3';

        if (isSampleActive && !sampleDeletedFlag) {
          if (resolvedEntries.length === 0) {
            resolvedEntries = seeds.journalEntries.filter((x) => x.companyId === active.id);
            resolvedEntries.forEach((x) => FirestoreStorage.saveJournalEntry(uid, active.id, x).catch(console.error));
          } else if (resolvedEntries.every((e) => e.isSampleData)) {
            const missingSeedEntries = seeds.journalEntries.filter(
              (x) => x.companyId === active.id && !resolvedEntries.some((e) => e.id === x.id)
            );
            if (missingSeedEntries.length > 0) {
              resolvedEntries = [...resolvedEntries, ...missingSeedEntries];
              missingSeedEntries.forEach((x) => FirestoreStorage.saveJournalEntry(uid, active.id, x).catch(console.error));
            }
          }
          if (resolvedInvoices.length === 0) {
            resolvedInvoices = seeds.invoices.filter((x) => x.companyId === active.id);
            resolvedInvoices.forEach((x) => FirestoreStorage.saveInvoice(uid, active.id, x).catch(console.error));
          }
          if (resolvedInventory.length === 0) {
            resolvedInventory = seeds.inventory.filter((x) => x.companyId === active.id);
            resolvedInventory.forEach((x) => FirestoreStorage.saveInventoryItem(uid, active.id, x).catch(console.error));
          } else if (resolvedInventory.every((item) => item.isSampleData)) {
            const missingSeedInventory = seeds.inventory.filter(
              (x) => x.companyId === active.id && !resolvedInventory.some((item) => item.id === x.id)
            );
            if (missingSeedInventory.length > 0) {
              resolvedInventory = [...resolvedInventory, ...missingSeedInventory];
              missingSeedInventory.forEach((x) => FirestoreStorage.saveInventoryItem(uid, active.id, x).catch(console.error));
            }
          }
          if (resolvedBank.length === 0) {
            resolvedBank = seeds.bankStatements.filter((x) => x.companyId === active.id);
            resolvedBank.forEach((x) => FirestoreStorage.saveBankStatement(uid, active.id, x).catch(console.error));
          } else if (resolvedBank.every((b) => b.isSampleData)) {
            const missingSeedBanks = seeds.bankStatements.filter(
              (x) => x.companyId === active.id && !resolvedBank.some((b) => b.id === x.id)
            );
            if (missingSeedBanks.length > 0) {
              resolvedBank = [...resolvedBank, ...missingSeedBanks];
              missingSeedBanks.forEach((x) => FirestoreStorage.saveBankStatement(uid, active.id, x).catch(console.error));
            }
          }
          if (resolvedObs.length === 0) {
            resolvedObs = seeds.obligations.filter((x) => x.companyId === active.id);
            resolvedObs.forEach((x) => FirestoreStorage.saveObligation(uid, active.id, x).catch(console.error));
          }
          if (resolvedEmployees.length === 0) {
            resolvedEmployees = seeds.employees.filter((x) => x.companyId === active.id);
            resolvedEmployees.forEach((x) => FirestoreStorage.saveEmployee(uid, active.id, x).catch(console.error));
          }
          if (resolvedAdvances.length === 0) {
            resolvedAdvances = seeds.benefitAdvances.filter((x) => x.companyId === active.id);
            resolvedAdvances.forEach((x) => FirestoreStorage.saveBenefitAdvance(uid, active.id, x).catch(console.error));
          }
          if (resolvedIslr.length === 0 && seeds.islrRetentions) {
            resolvedIslr = seeds.islrRetentions.filter((x) => x.companyId === active.id);
            resolvedIslr.forEach((x) => FirestoreStorage.saveIslrRetention(uid, active.id, x).catch(console.error));
          }
          if (resolvedCashBoxes.length === 0 && seeds.cashBoxes) {
            resolvedCashBoxes = seeds.cashBoxes.filter((x) => x.companyId === active.id);
            resolvedCashBoxes.forEach((x) => FirestoreStorage.saveCashBox(uid, active.id, x).catch(console.error));
          }
          if (resolvedCashMovements.length === 0 && seeds.cashMovements) {
            resolvedCashMovements = seeds.cashMovements.filter((x) => x.companyId === active.id);
            resolvedCashMovements.forEach((x) => FirestoreStorage.saveCashMovement(uid, active.id, x).catch(console.error));
          }
          if (resolvedCashCounts.length === 0 && seeds.cashCounts) {
            resolvedCashCounts = seeds.cashCounts.filter((x) => x.companyId === active.id);
            resolvedCashCounts.forEach((x) => FirestoreStorage.saveCashCount(uid, active.id, x).catch(console.error));
          }
        }

        // Normalize legacy 2026 rates < 100 or old 1288.88 artifacts on loaded Firestore entries/invoices
        const normalizedEntries = resolvedEntries.map((e) => {
          const isBad2026Rate = e.date?.startsWith('2026-') && (e.bcvRate > 0 && e.bcvRate < 100);
          const isBadSeedUsd = e.id === 'je-1' && e.amountUSD === 1288.88;
          if (isBad2026Rate || isBadSeedUsd) {
            const lookup = BcvRateService.getRateForDate(e.date);
            if (lookup.hasRate && lookup.rate > 0) {
              return {
                ...e,
                bcvRate: lookup.rate,
                bcvRateDate: lookup.date,
                bcvRateSource: lookup.source,
                bcvRateNotes: lookup.notes,
                amountUSD: Number((e.amountVES / lookup.rate).toFixed(2)),
                isSampleData: e.isSampleData ?? e.id.startsWith('je-'),
              };
            }
          }
          return e;
        });

        const normalizedInvoices = resolvedInvoices.map((inv) => {
          const isBad2026Rate = inv.operationDate?.startsWith('2026-') && (inv.bcvRate > 0 && inv.bcvRate < 100);
          if (isBad2026Rate) {
            const lookup = BcvRateService.getRateForDate(inv.operationDate);
            if (lookup.hasRate && lookup.rate > 0) {
              return {
                ...inv,
                bcvRate: lookup.rate,
                usdReferenceAmount: Number((inv.totalWithVat / lookup.rate).toFixed(2)),
              };
            }
          }
          return inv;
        });

        setJournalEntries(normalizedEntries);
        setInvoices(normalizedInvoices);
        setInventoryItems(resolvedInventory);
        setBankStatements(resolvedBank);
        setObligations(resolvedObs);
        setEmployees(resolvedEmployees);
        setPayrollPeriods(payrolls || []);
        setBenefitAdvances(resolvedAdvances);
        setSettlements(settles || []);
        setIslrRetentions(resolvedIslr);
        setCashBoxes(resolvedCashBoxes);
        setCashMovements(resolvedCashMovements);
        setCashCounts(resolvedCashCounts);
        setProductionOrders(StorageService.getProductionOrders(active.id));
      }
    } catch (err) {
      console.error('Error loading Firestore data:', err);
    }
  };

  // Listen to Firestore Sync Status & Firebase Auth lifecycle
  useEffect(() => {
    StorageService.init();

    // 1. Subscribe to Firestore sync status updates
    const unsubSync = FirestoreStorage.onSyncStatusChange((st) => {
      setSyncStatus(st);
    });

    // 2. Real Firebase Auth listener
    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        try {
          localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
        } catch {
          // ignore storage error
        }
        setIsDemoMode(false);
        setFirebaseUser(fbUser);
        try {
          // Check if user requires initial migration from localStorage
          const needsMigration = await FirestoreStorage.checkNeedsMigration(fbUser.uid);
          if (needsMigration) {
            const localComps = StorageService.getCompanies();
            if (localComps && localComps.length > 0) {
              showToast('Detectados datos previos en el navegador. Migrando a Cloud Firestore...');
              const migRes = await FirestoreStorage.migrateFromLocalStorage(
                fbUser.uid,
                fbUser.email || 'usuario@contabilidadfacil.com',
                fbUser.displayName || undefined
              );
              showToast(
                `¡Migración completada exitosamente! ${migRes.companiesCount} empresa(s) y ${migRes.entriesCount} asiento(s) respaldados en Firestore.`
              );
            }
          }
          await loadUserDataFromFirestore(fbUser.uid);
        } catch (err) {
          console.error('Error in auth setup/migration:', err);
        } finally {
          setIsAuthLoading(false);
        }
      } else {
        setFirebaseUser(null);
        setIsAuthLoading(false);
        let demoPersisted = false;
        try {
          demoPersisted = localStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
        } catch {
          demoPersisted = false;
        }
        if (demoPersisted) {
          if (StorageService.getCompanies().length === 0) {
            StorageService.restoreSampleData();
          }
          setIsDemoMode(true);
          refreshAllData();
        } else {
          setIsDemoMode(false);
          setCompanies([]);
          setActiveCompany(null);
          setUser(null);
          setJournalEntries([]);
          setInvoices([]);
          setInventoryItems([]);
          setBankStatements([]);
          setObligations([]);
          setEmployees([]);
          setPayrollPeriods([]);
          setBenefitAdvances([]);
          setSettlements([]);
          setIslrRetentions([]);
          setCashBoxes([]);
          setCashMovements([]);
          setCashCounts([]);
          setProductionOrders([]);
        }
      }
    });

    // Google Workspace Auth listener
    const unsubGoogle = GoogleDriveService.initAuth(
      (u) => {
        setIsGoogleConnected(true);
        setGoogleUserEmail(u.email);
      },
      () => {
        setIsGoogleConnected(false);
        setGoogleUserEmail(null);
      }
    );

    // BCV Rate automatic listener & background official sync
    BcvRateService.ensureInitialized();
    const unsubBcv = BcvRateService.subscribe((rec) => {
      setBcvRate(rec.rate);
      setRateSource(rec.source);
    });

    // Auto-fetch today's official BCV rate (non-blocking)
    BcvRateService.fetchOfficialTodayRate().then((res) => {
      if (res.success && res.source === 'AUTO') {
        setBcvRate(res.rate);
        setRateSource('AUTO');
      }
    }).catch((err) => {
      console.warn('Background BCV sync skipped:', err);
    });

    // Register Service Worker for background tax alerts & web push
    WebNotificationService.init().catch((err) => {
      console.warn('Service Worker init skipped:', err);
    });

    const handleOnline = () => {
      if (!OfflineSyncService.isSimulatedOffline()) {
        setIsOnline(true);
        showToast('Conexión reestablecida. Sistema en línea.');
        BcvRateService.fetchOfficialTodayRate();
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      showToast('Sin conexión a internet. Modo fuera de línea activado.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unsubSync();
      unsubAuth();
      unsubGoogle();
      unsubBcv();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Background evaluation of SENIAT deadlines & monthly close notifications via Service Worker
  useEffect(() => {
    if (activeCompany) {
      WebNotificationService.evaluateAndTriggerBackgroundAlerts(
        activeCompany,
        invoices,
        journalEntries,
        bankStatements
      );
    }
  }, [activeCompany?.id, invoices.length, journalEntries.length]);

  const handleToggleSimulatedOffline = () => {
    const currentlySim = OfflineSyncService.isSimulatedOffline();
    OfflineSyncService.setSimulatedOffline(!currentlySim);
    const newOnline = OfflineSyncService.isOnline();
    setIsOnline(newOnline);
    showToast(
      newOnline
        ? 'Sistema en Línea reactivado.'
        : 'Modo Sin Conexión (Local) activado para simulación de contingencia.'
    );
  };

  const refreshAllData = () => {
    const comps = StorageService.getCompanies();
    const activeComp = StorageService.getActiveCompany();
    const u = StorageService.getUser();
    const bcvRec = BcvRateService.getCurrentRateRecord();
    const entries = StorageService.getJournalEntries(activeComp?.id);
    const invs = StorageService.getInvoices(activeComp?.id);
    const invItems = StorageService.getInventoryItems(activeComp?.id);
    const bank = StorageService.getBankStatements(activeComp?.id);
    const obs = StorageService.getObligations(activeComp?.id);
    const emps = StorageService.getEmployees(activeComp?.id);
    const periods = StorageService.getPayrollPeriods(activeComp?.id);
    const advs = StorageService.getBenefitAdvances(activeComp?.id);
    const settles = StorageService.getSettlements(activeComp?.id);
    const islrList = StorageService.getIslrRetentions(activeComp?.id);
    const cBoxes = StorageService.getCashBoxes(activeComp?.id);
    const cMovs = StorageService.getCashMovements(activeComp?.id);
    const cCounts = StorageService.getCashCounts(activeComp?.id);
    const prodOrders = StorageService.getProductionOrders(activeComp?.id);

    setCompanies(comps);
    setActiveCompany(activeComp);
    setUser(u);
    setActivePlanId(resolveUserPlan(u));
    setBcvRate(bcvRec.rate);
    setRateSource(bcvRec.source);
    setJournalEntries(entries);
    setInvoices(invs);
    setInventoryItems(invItems);
    setBankStatements(bank);
    setObligations(obs);
    setEmployees(emps);
    setPayrollPeriods(periods);
    setBenefitAdvances(advs);
    setSettlements(settles);
    setIslrRetentions(islrList);
    setCashBoxes(cBoxes);
    setCashMovements(cMovs);
    setCashCounts(cCounts);
    setProductionOrders(prodOrders);
  };

  // Pending alerts calculation (using company's custom notification thresholds & inApp preferences)
  const notificationSettings = activeCompany?.notificationSettings || DEFAULT_NOTIFICATION_SETTINGS;

  let pendingAlertsCount = 0;
  if (notificationSettings.globalInApp) {
    // 1. Min Cash Balance threshold
    if (notificationSettings.enableMinCashAlert && notificationSettings.minCashChannels.inApp) {
      const currentBankBalance = bankStatements
        .filter((b) => b.companyId === activeCompany?.id && b.isReconciled)
        .reduce((s, b) => s + b.amount, 0);
      if (currentBankBalance < notificationSettings.minCashBalanceVES) {
        pendingAlertsCount += 1;
      }
    }

    // 2. VAT Deadline anticipation
    if (notificationSettings.enableVatDeadlineAlert && notificationSettings.vatDeadlineChannels.inApp && activeCompany) {
      const rifDigitsOnly = activeCompany.rif.replace(/\D/g, '');
      const lastDigit = rifDigitsOnly.length > 0 ? rifDigitsOnly.slice(-1) : '1';
      const vatDeadlineDay = 15 + (parseInt(lastDigit, 10) % 5) * 2;
      const todayDay = new Date().getDate();
      const daysUntilDeadline = vatDeadlineDay - todayDay;
      if (daysUntilDeadline > 0 && daysUntilDeadline <= notificationSettings.vatDeadlineDaysBefore) {
        pendingAlertsCount += 1;
      }
    }

    // 3. Fortnightly retention enterar (if special taxpayer)
    if (
      activeCompany?.isSpecialTaxpayer &&
      notificationSettings.enableRetentionDeadlineAlert &&
      notificationSettings.retentionDeadlineChannels.inApp
    ) {
      const todayDay = new Date().getDate();
      if (
        (15 - todayDay > 0 && 15 - todayDay <= notificationSettings.retentionDeadlineDaysBefore) ||
        (30 - todayDay > 0 && 30 - todayDay <= notificationSettings.retentionDeadlineDaysBefore)
      ) {
        pendingAlertsCount += 1;
      }
    }

    // 4. Pending client retentions
    if (
      notificationSettings.enableUncollectedRetentionAlert &&
      notificationSettings.uncollectedRetentionChannels.inApp
    ) {
      const pendingRetentions = invoices.filter(
        (inv) =>
          inv.companyId === activeCompany?.id &&
          inv.vatRetained > 0 &&
          (!inv.retentionVoucherNumber || inv.retentionVoucherNumber.trim() === '')
      ).length;
      pendingAlertsCount += pendingRetentions;
    }

    // 5. Unreconciled bank items
    if (
      notificationSettings.enableUnreconciledBankAlert &&
      notificationSettings.unreconciledBankChannels.inApp
    ) {
      const pendingBank = bankStatements.filter(
        (item) =>
          item.companyId === activeCompany?.id &&
          !item.isReconciled &&
          Math.abs(item.amount) >= (notificationSettings.unreconciledBankMinAmountVES || 0)
      ).length;
      pendingAlertsCount += pendingBank;
    }

    // 6. Low stock items
    if (
      notificationSettings.enableLowStockAlert &&
      notificationSettings.lowStockChannels.inApp
    ) {
      const pendingLowStock = inventoryItems.filter(
        (item) =>
          item.companyId === activeCompany?.id &&
          item.minStockAlert !== undefined &&
          item.currentStock <= item.minStockAlert
      ).length;
      pendingAlertsCount += pendingLowStock;
    }
  }

  // 7. Obligations: Overdue & Upcoming (Parafiscales, Laborales, Alcaldía, SENIAT)
  const todayDateStr = new Date().toISOString().split('T')[0];
  const advanceThreshold = activeCompany?.laborMunicipalParams?.advanceReminderDays || 5;
  const hasEmployees = activeCompany?.laborMunicipalParams?.hasEmployees ?? true;

  const companyObs = obligations.filter((o) => {
    if (o.companyId !== activeCompany?.id) return false;
    if (!hasEmployees && o.isLaborObligation) return false;
    return true;
  });

  const overdueObligationsCount = companyObs.filter((o) => o.status === 'vencida').length;
  const upcomingObligationsCount = companyObs.filter((o) => {
    if (o.status !== 'pendiente') return false;
    const diff = Math.ceil(
      (new Date(o.dueDate).getTime() - new Date(todayDateStr).getTime()) / 86400000
    );
    return diff >= 0 && diff <= advanceThreshold;
  }).length;

  if (notificationSettings.globalInApp) {
    pendingAlertsCount += overdueObligationsCount + upcomingObligationsCount;
  }

  // Company and Notification Management Handlers
  const handleOpenNotificationSettings = () => {
    setCompanyToEdit(activeCompany);
    setCompanyModalInitialTab('notifications');
    setIsCompanyModalOpen(true);
  };

  const handleOpenCompanyEdit = (targetCompany?: Company) => {
    setCompanyToEdit(targetCompany || activeCompany);
    setCompanyModalInitialTab('general');
    setIsCompanyModalOpen(true);
  };

  const handleOpenNewCompany = () => {
    if (!isDemoSession && !canCreateMoreCompanies(activePlanId, companies.length)) {
      requirePlanFeature('multi_company');
      return;
    }
    setCompanyToEdit(null);
    setCompanyModalInitialTab('general');
    setIsCompanyModalOpen(true);
  };

  // Company management
  const handleSelectCompany = async (id: string) => {
    if (activeCompany && id !== activeCompany.id && !effectiveHasFeature('multi_company')) {
      requirePlanFeature('multi_company');
      return;
    }
    StorageService.setActiveCompany(id);
    const selected = companies.find((c) => c.id === id) || StorageService.getCompanies().find((c) => c.id === id);
    if (selected) {
      setActiveCompany(selected);
      if (firebaseUser) {
        const [entries, invs, invItems, bank, obs, emps, payrolls, advs, settles, islrList, cBoxes, cMovs, cCounts] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, selected.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, selected.id),
          FirestoreStorage.getInventoryItems(firebaseUser.uid, selected.id),
          FirestoreStorage.getBankStatements(firebaseUser.uid, selected.id),
          FirestoreStorage.getObligations(firebaseUser.uid, selected.id),
          FirestoreStorage.getEmployees(firebaseUser.uid, selected.id),
          FirestoreStorage.getPayrollPeriods(firebaseUser.uid, selected.id),
          FirestoreStorage.getBenefitAdvances(firebaseUser.uid, selected.id),
          FirestoreStorage.getSettlements(firebaseUser.uid, selected.id),
          FirestoreStorage.getIslrRetentions(firebaseUser.uid, selected.id),
          FirestoreStorage.getCashBoxes(firebaseUser.uid, selected.id),
          FirestoreStorage.getCashMovements(firebaseUser.uid, selected.id),
          FirestoreStorage.getCashCounts(firebaseUser.uid, selected.id),
        ]);

        let resolvedEntries = entries || [];
        let resolvedInvoices = invs || [];
        let resolvedInventory = invItems || [];
        let resolvedBank = bank || [];
        let resolvedObs = obs || [];
        let resolvedEmployees = emps || [];
        let resolvedAdvances = advs || [];
        let resolvedIslr = islrList || [];
        let resolvedCashBoxes = cBoxes || [];
        let resolvedCashMovements = cMovs || [];
        let resolvedCashCounts = cCounts || [];

        const isSampleSelected =
          Boolean(selected.isSampleData) ||
          selected.id === 'comp-1' ||
          selected.id === 'comp-2' ||
          selected.id === 'comp-3';

        if (isSampleSelected && !StorageService.isSampleDataDeleted()) {
          const seeds = StorageService.getSampleSeeds();
          if (resolvedEntries.length === 0) {
            resolvedEntries = seeds.journalEntries.filter((x) => x.companyId === selected.id);
            resolvedEntries.forEach((x) => FirestoreStorage.saveJournalEntry(firebaseUser.uid, selected.id, x).catch(console.error));
          } else if (resolvedEntries.every((e) => e.isSampleData)) {
            const missingSeedEntries = seeds.journalEntries.filter(
              (x) => x.companyId === selected.id && !resolvedEntries.some((e) => e.id === x.id)
            );
            if (missingSeedEntries.length > 0) {
              resolvedEntries = [...resolvedEntries, ...missingSeedEntries];
              missingSeedEntries.forEach((x) => FirestoreStorage.saveJournalEntry(firebaseUser.uid, selected.id, x).catch(console.error));
            }
          }
          if (resolvedInvoices.length === 0) {
            resolvedInvoices = seeds.invoices.filter((x) => x.companyId === selected.id);
            resolvedInvoices.forEach((x) => FirestoreStorage.saveInvoice(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedInventory.length === 0) {
            resolvedInventory = seeds.inventory.filter((x) => x.companyId === selected.id);
            resolvedInventory.forEach((x) => FirestoreStorage.saveInventoryItem(firebaseUser.uid, selected.id, x).catch(console.error));
          } else if (resolvedInventory.every((item) => item.isSampleData)) {
            const missingSeedInventory = seeds.inventory.filter(
              (x) => x.companyId === selected.id && !resolvedInventory.some((item) => item.id === x.id)
            );
            if (missingSeedInventory.length > 0) {
              resolvedInventory = [...resolvedInventory, ...missingSeedInventory];
              missingSeedInventory.forEach((x) => FirestoreStorage.saveInventoryItem(firebaseUser.uid, selected.id, x).catch(console.error));
            }
          }
          if (resolvedBank.length === 0) {
            resolvedBank = seeds.bankStatements.filter((x) => x.companyId === selected.id);
            resolvedBank.forEach((x) => FirestoreStorage.saveBankStatement(firebaseUser.uid, selected.id, x).catch(console.error));
          } else if (resolvedBank.every((b) => b.isSampleData)) {
            const missingSeedBanks = seeds.bankStatements.filter(
              (x) => x.companyId === selected.id && !resolvedBank.some((b) => b.id === x.id)
            );
            if (missingSeedBanks.length > 0) {
              resolvedBank = [...resolvedBank, ...missingSeedBanks];
              missingSeedBanks.forEach((x) => FirestoreStorage.saveBankStatement(firebaseUser.uid, selected.id, x).catch(console.error));
            }
          }
          if (resolvedObs.length === 0) {
            resolvedObs = seeds.obligations.filter((x) => x.companyId === selected.id);
            resolvedObs.forEach((x) => FirestoreStorage.saveObligation(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedEmployees.length === 0) {
            resolvedEmployees = seeds.employees.filter((x) => x.companyId === selected.id);
            resolvedEmployees.forEach((x) => FirestoreStorage.saveEmployee(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedAdvances.length === 0) {
            resolvedAdvances = seeds.benefitAdvances.filter((x) => x.companyId === selected.id);
            resolvedAdvances.forEach((x) => FirestoreStorage.saveBenefitAdvance(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedIslr.length === 0 && seeds.islrRetentions) {
            resolvedIslr = seeds.islrRetentions.filter((x) => x.companyId === selected.id);
            resolvedIslr.forEach((x) => FirestoreStorage.saveIslrRetention(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedCashBoxes.length === 0 && seeds.cashBoxes) {
            resolvedCashBoxes = seeds.cashBoxes.filter((x) => x.companyId === selected.id);
            resolvedCashBoxes.forEach((x) => FirestoreStorage.saveCashBox(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedCashMovements.length === 0 && seeds.cashMovements) {
            resolvedCashMovements = seeds.cashMovements.filter((x) => x.companyId === selected.id);
            resolvedCashMovements.forEach((x) => FirestoreStorage.saveCashMovement(firebaseUser.uid, selected.id, x).catch(console.error));
          }
          if (resolvedCashCounts.length === 0 && seeds.cashCounts) {
            resolvedCashCounts = seeds.cashCounts.filter((x) => x.companyId === selected.id);
            resolvedCashCounts.forEach((x) => FirestoreStorage.saveCashCount(firebaseUser.uid, selected.id, x).catch(console.error));
          }
        }

        setJournalEntries(resolvedEntries);
        setInvoices(resolvedInvoices);
        setInventoryItems(resolvedInventory);
        setBankStatements(resolvedBank);
        setObligations(resolvedObs);
        setEmployees(resolvedEmployees);
        setPayrollPeriods(payrolls || []);
        setBenefitAdvances(resolvedAdvances);
        setSettlements(settles || []);
        setIslrRetentions(resolvedIslr);
        setCashBoxes(resolvedCashBoxes);
        setCashMovements(resolvedCashMovements);
        setCashCounts(resolvedCashCounts);
      } else {
        refreshAllData();
      }
      showToast(`Empresa activa: ${selected.name}`);
    }
  };

  const handleSaveCompany = async (company: Company) => {
    const isNewCompany = !companies.some((c) => c.id === company.id);
    StorageService.saveCompany(company);
    if (isNewCompany) {
      StorageService.setActiveCompany(company.id);
      StorageService.resetCompanyObligationsToDefaults(company);
    }

    if (firebaseUser) {
      try {
        await FirestoreStorage.saveCompany(firebaseUser.uid, company);
        if (isNewCompany) {
          const defaultObs = StorageService.generateDefaultObligationsForCompany(company);
          for (const ob of defaultObs) {
            await FirestoreStorage.saveObligation(firebaseUser.uid, company.id, ob);
          }
          await loadUserDataFromFirestore(firebaseUser.uid, company.id);
        } else {
          const updatedComps = await FirestoreStorage.getCompanies(firebaseUser.uid);
          const mergedComps = updatedComps.length > 0 ? updatedComps : StorageService.getCompanies();
          setCompanies(mergedComps);
          if (activeCompany?.id === company.id) {
            const currentActive = mergedComps.find((c) => c.id === company.id) || company;
            setActiveCompany(currentActive);
          }
        }
      } catch (err) {
        console.error('Error saving company to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(
      isNewCompany
        ? `Empresa "${company.name}" creada y activada.`
        : `Configuración de ${company.name} guardada.`
    );
  };

  const handleDeleteCompany = async (companyId: string) => {
    if (companies.length <= 1) {
      showToast('Debe quedar al menos una empresa activa registrada.');
      return;
    }
    const result = StorageService.deleteCompany(companyId);
    if (!result.success) {
      showToast(result.message);
      return;
    }
    const remainingLocal = StorageService.getCompanies();
    const nextPreferredId =
      activeCompany?.id === companyId
        ? remainingLocal[0]?.id
        : activeCompany?.id;

    if (firebaseUser) {
      try {
        await FirestoreStorage.deleteCompany(firebaseUser.uid, companyId);
        await loadUserDataFromFirestore(firebaseUser.uid, nextPreferredId);
      } catch (err) {
        console.error('Error deleting company from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(result.message);
  };

  const handleToggleUserRole = () => {
    if (!user) return;
    const nextRole = user.role === 'contador' ? 'cliente' : 'contador';
    const updated: UserAccount = { ...user, role: nextRole };
    StorageService.setUser(updated);
    setUser(updated);
    if (firebaseUser) {
      FirestoreStorage.saveUserProfile(firebaseUser.uid, { role: nextRole });
    }
    showToast(`Modo cambiado a: ${nextRole === 'contador' ? 'Contador Colegiado' : 'Cliente'}`);
  };

  const handleUpdateBcvRate = (rate: number, source: 'AUTO' | 'MANUAL' = 'MANUAL') => {
    const today = new Date().toISOString().split('T')[0];
    const updated = BcvRateService.saveRateForDate(
      today,
      rate,
      source,
      source === 'MANUAL' ? 'Ajustada manualmente por el usuario' : 'Oficial BCV'
    );
    setBcvRate(updated.rate);
    setRateSource(updated.source);
    showToast(
      `Tasa BCV fijada en Bs. ${rate.toFixed(2)} (${source === 'AUTO' ? 'Oficial Automática' : 'Manual de Respaldo'})`
    );
  };

  const handleSyncBcvRate = async () => {
    setIsSyncingBcv(true);
    try {
      const res = await BcvRateService.fetchOfficialTodayRate({ force: true });
      if (res.success) {
        setBcvRate(res.rate);
        setRateSource('AUTO');
        showToast(`¡Tasa oficial BCV sincronizada en tiempo real! Bs. ${res.rate.toFixed(2)}/USD`);
      } else {
        showToast(`Aviso: ${res.message}`);
      }
    } catch {
      showToast('No se pudo conectar con la API BCV. Se mantiene tasa local de respaldo.');
    } finally {
      setIsSyncingBcv(false);
    }
  };

  // Journal entry handlers
  const handleSaveJournalEntry = async (entry: JournalEntry, linkedInvoice?: FiscalInvoice) => {
    StorageService.saveJournalEntry(entry);
    if (linkedInvoice) {
      StorageService.saveInvoice(linkedInvoice);
    }
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, entry);
        if (linkedInvoice) {
          await FirestoreStorage.saveInvoice(firebaseUser.uid, activeCompany.id, linkedInvoice);
        }
        const [updatedEntries, updatedInvs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setInvoices(updatedInvs || []);
      } catch (err) {
        console.error('Error saving journal entry to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Asiento contable guardado exitosamente.');
  };

  const handleDeleteJournalEntry = async (id: string) => {
    StorageService.deleteJournalEntry(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteJournalEntry(firebaseUser.uid, activeCompany.id, id);
        const [updatedEntries, updatedInvs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setInvoices(updatedInvs || []);
      } catch (err) {
        console.error('Error deleting entry from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Asiento eliminado. Saldos contables recalculados automáticamente.');
  };

  // Invoice handlers
  const handleSaveInvoice = async (inv: FiscalInvoice) => {
    StorageService.saveInvoice(inv);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveInvoice(firebaseUser.uid, activeCompany.id, inv);
        const [updatedEntries, updatedInvs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setInvoices(updatedInvs || []);
      } catch (err) {
        console.error('Error saving invoice to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Comprobante registrado en el Libro de ${inv.book}.`);
  };

  const handleDeleteInvoice = async (id: string) => {
    StorageService.deleteInvoice(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteInvoice(firebaseUser.uid, activeCompany.id, id);
        const [updatedEntries, updatedInvs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setInvoices(updatedInvs || []);
      } catch (err) {
        console.error('Error deleting invoice from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Factura eliminada. Totales del Libro e IVA recalculados.');
  };

  // Bank handlers
  const handleSaveBankStatement = async (item: BankStatementItem) => {
    StorageService.saveBankStatement(item);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveBankStatement(firebaseUser.uid, activeCompany.id, item);
        const updated = await FirestoreStorage.getBankStatements(firebaseUser.uid, activeCompany.id);
        setBankStatements(updated || []);
      } catch (err) {
        console.error('Error saving bank item to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
  };

  const handleDeleteBankStatement = async (id: string) => {
    StorageService.deleteBankStatement(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteBankStatement(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getBankStatements(firebaseUser.uid, activeCompany.id);
        setBankStatements(updated || []);
      } catch (err) {
        console.error('Error deleting bank item from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Partida eliminada. Conciliación bancaria recalculada.');
  };

  // Inventory handlers
  const handleSaveInventoryItem = async (item: InventoryItem) => {
    StorageService.saveInventoryItem(item);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveInventoryItem(firebaseUser.uid, activeCompany.id, item);
        const updated = await FirestoreStorage.getInventoryItems(firebaseUser.uid, activeCompany.id);
        setInventoryItems(updated || []);
      } catch (err) {
        console.error('Error saving inventory to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Producto ${item.name} actualizado.`);
  };

  const handleBulkSaveInventoryItems = async (items: InventoryItem[]) => {
    if (items.length === 0) return;
    items.forEach((item) => StorageService.saveInventoryItem(item));
    if (firebaseUser && activeCompany) {
      try {
        await Promise.all(
          items.map((item) =>
            FirestoreStorage.saveInventoryItem(firebaseUser.uid, activeCompany.id, item)
          )
        );
        const updated = await FirestoreStorage.getInventoryItems(firebaseUser.uid, activeCompany.id);
        setInventoryItems(updated || []);
      } catch (err) {
        console.error('Error bulk saving inventory to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(`¡${items.length} producto(s) importado(s) al catálogo exitosamente!`);
  };

  const handleDeleteInventoryItem = async (id: string) => {
    StorageService.deleteInventoryItem(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteInventoryItem(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getInventoryItems(firebaseUser.uid, activeCompany.id);
        setInventoryItems(updated || []);
      } catch (err) {
        console.error('Error deleting inventory item from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Producto eliminado del inventario.');
  };

  // Obligations handlers
  const handleSaveObligation = async (ob: ObligationItem) => {
    StorageService.saveObligation(ob);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, ob);
        const updated = await FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id);
        setObligations(updated || []);
      } catch (err) {
        console.error('Error saving obligation to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Obligación "${ob.name}" guardada.`);
  };

  const handleDeleteObligation = async (id: string) => {
    StorageService.deleteObligation(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteObligation(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id);
        setObligations(updated || []);
      } catch (err) {
        console.error('Error deleting obligation from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Obligación eliminada.');
  };

  const handleMarkObligationPaid = async (
    id: string,
    data: {
      paidDate: string;
      paymentReference: string;
      paymentAmountVES: number;
      bankUsed?: string;
      receipt?: ObligationPaymentReceipt;
      notes?: string;
    }
  ) => {
    StorageService.markObligationPaid(id, data);
    if (firebaseUser && activeCompany) {
      try {
        const item = obligations.find((o) => o.id === id);
        if (item) {
          const updatedItem: ObligationItem = {
            ...item,
            status: 'pagada',
            paidDate: data.paidDate,
            paymentReference: data.paymentReference,
            paymentAmountVES: data.paymentAmountVES,
            bankUsed: data.bankUsed,
            receipt: data.receipt,
            notes: data.notes ? `${item.notes || ''} [Pago: ${data.notes}]` : item.notes,
          };
          await FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, updatedItem);
          const updated = await FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id);
          setObligations(updated || []);
        }
      } catch (err) {
        console.error('Error updating obligation payment in Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('¡Pago de obligación registrado exitosamente!');
  };

  const handleResetObligationsDefaults = () => {
    if (activeCompany) {
      StorageService.resetCompanyObligationsToDefaults(activeCompany);
      refreshAllData();
      showToast('Obligaciones restauradas a los valores oficiales de referencia.');
    }
  };

  // Labor & Benefits Handlers (LOTTT)
  const handleSaveEmployee = async (emp: Employee) => {
    StorageService.saveEmployee(emp);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveEmployee(firebaseUser.uid, activeCompany.id, emp);
        const updated = await FirestoreStorage.getEmployees(firebaseUser.uid, activeCompany.id);
        setEmployees(updated || []);
      } catch (err) {
        console.error('Error saving employee to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Ficha de trabajador "${emp.firstName} ${emp.lastName}" guardada.`);
  };

  const handleDeleteEmployee = async (id: string) => {
    StorageService.deleteEmployee(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteEmployee(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getEmployees(firebaseUser.uid, activeCompany.id);
        setEmployees(updated || []);
      } catch (err) {
        console.error('Error deleting employee from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Ficha de trabajador eliminada.');
  };

  const handleSavePayrollPeriod = async (period: PayrollPeriod) => {
    StorageService.savePayrollPeriod(period);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.savePayrollPeriod(firebaseUser.uid, activeCompany.id, period);
        const updated = await FirestoreStorage.getPayrollPeriods(firebaseUser.uid, activeCompany.id);
        setPayrollPeriods(updated || []);
      } catch (err) {
        console.error('Error saving payroll period to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Nómina N° ${period.periodNumber} guardada exitosamente.`);
  };

  const handleSaveBenefitAdvance = async (adv: BenefitAdvance) => {
    StorageService.saveBenefitAdvance(adv);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveBenefitAdvance(firebaseUser.uid, activeCompany.id, adv);
        const updated = await FirestoreStorage.getBenefitAdvances(firebaseUser.uid, activeCompany.id);
        setBenefitAdvances(updated || []);
      } catch (err) {
        console.error('Error saving advance to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Anticipo registrado para trabajador.`);
  };

  const handleDeleteBenefitAdvance = async (id: string) => {
    StorageService.deleteBenefitAdvance(id);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.deleteBenefitAdvance(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getBenefitAdvances(firebaseUser.uid, activeCompany.id);
        setBenefitAdvances(updated || []);
      } catch (err) {
        console.error('Error deleting advance from Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast('Anticipo eliminado.');
  };

  const handleSaveSettlement = async (settlement: SettlementRecord) => {
    StorageService.saveSettlement(settlement);
    if (firebaseUser && activeCompany) {
      try {
        await FirestoreStorage.saveSettlement(firebaseUser.uid, activeCompany.id, settlement);
        const updated = await FirestoreStorage.getSettlements(firebaseUser.uid, activeCompany.id);
        setSettlements(updated || []);
      } catch (err) {
        console.error('Error saving settlement to Firestore:', err);
      }
    } else {
      refreshAllData();
    }
    showToast(`Finiquito registrado para ${settlement.employeeName}.`);
  };

  const handleGeneratePayrollJournalEntry = (period: PayrollPeriod) => {
    if (!activeCompany) return;
    const entry = StorageService.createPayrollJournalEntry(activeCompany, period, bcvRate);
    if (entry) {
      handleSaveJournalEntry(entry);
      showToast(`¡Asiento contable de Nómina N° ${period.periodNumber} generado en el Libro Diario!`);
    }
  };

  const handleGenerateSettlementJournalEntry = (settlement: SettlementRecord) => {
    if (!activeCompany) return;
    const entry = StorageService.createSettlementJournalEntry(activeCompany, settlement, bcvRate);
    if (entry) {
      handleSaveJournalEntry(entry);
      showToast(`¡Asiento contable de Finiquito generado para ${settlement.employeeName}!`);
    }
  };

  const handleFeedPayrollToObligations = (period: PayrollPeriod) => {
    if (!activeCompany) return;
    StorageService.feedPayrollToObligations(activeCompany, period);
    const updated = StorageService.getObligations(activeCompany.id);
    setObligations(updated);
    if (firebaseUser) {
      updated.forEach((ob) => {
        FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, ob).catch(console.error);
      });
    }
    showToast('¡Calendario de Obligaciones (IVSS, BANAVIH, INCES) actualizado con los aportes calculados!');
  };

  // ISLR Retentions Handlers (Decreto 1.808 SENIAT)
  const handleSaveIslrRetention = async (
    record: IslrRetentionRecord,
    nextCorrelativeSeq?: number
  ) => {
    if (!activeCompany) return;
    const saved = StorageService.saveIslrRetention(record);
    let updatedComp: Company | null = null;
    if (nextCorrelativeSeq && nextCorrelativeSeq > (activeCompany.fiscalParams?.islrCorrelativeNext || 1)) {
      updatedComp = {
        ...activeCompany,
        fiscalParams: {
          ...activeCompany.fiscalParams,
          islrCorrelativeNext: nextCorrelativeSeq,
        },
      };
      StorageService.saveCompany(updatedComp);
      setActiveCompany(updatedComp);
    }
    const syncedOb = StorageService.syncIslrPendingToObligations(activeCompany.id);

    if (firebaseUser) {
      try {
        await FirestoreStorage.saveIslrRetention(firebaseUser.uid, activeCompany.id, saved);
        if (updatedComp) {
          await FirestoreStorage.saveCompany(firebaseUser.uid, updatedComp);
        }
        if (syncedOb) {
          await FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, syncedOb);
        }
        const [updatedIslr, updatedObs] = await Promise.all([
          FirestoreStorage.getIslrRetentions(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id),
        ]);
        setIslrRetentions(updatedIslr || []);
        setObligations(updatedObs || []);
      } catch (err) {
        console.error('Error saving ISLR retention to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
  };

  const handleDeleteIslrRetention = async (id: string) => {
    if (!activeCompany) return;
    StorageService.deleteIslrRetention(id);
    const syncedOb = StorageService.syncIslrPendingToObligations(activeCompany.id);
    if (firebaseUser) {
      try {
        await FirestoreStorage.deleteIslrRetention(firebaseUser.uid, activeCompany.id, id);
        if (syncedOb) {
          await FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, syncedOb);
        }
        const [updatedIslr, updatedObs] = await Promise.all([
          FirestoreStorage.getIslrRetentions(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id),
        ]);
        setIslrRetentions(updatedIslr || []);
        setObligations(updatedObs || []);
      } catch (err) {
        console.error('Error deleting ISLR retention from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast('Comprobante de retención ISLR eliminado.');
  };

  const handleGenerateIslrJournalEntry = async (
    record: IslrRetentionRecord,
    mode: 'cxp' | 'gasto_banco',
    bankAccountCode: string,
    bankAccountName: string
  ) => {
    if (!activeCompany) return;
    const entry = StorageService.createIslrRetentionJournalEntry(
      activeCompany,
      record,
      mode,
      bankAccountCode,
      bankAccountName,
      bcvRate
    );
    const updatedRecord = StorageService.getIslrRetentions(activeCompany.id).find(
      (r) => r.id === record.id
    );
    if (firebaseUser) {
      try {
        await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, entry);
        if (updatedRecord) {
          await FirestoreStorage.saveIslrRetention(firebaseUser.uid, activeCompany.id, updatedRecord);
        }
        const [updatedEntries, updatedIslr] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getIslrRetentions(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setIslrRetentions(updatedIslr || []);
      } catch (err) {
        console.error('Error saving ISLR journal entry to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(`Asiento N° ${entry.entryNumber} contabilizado en Libro Diario (2.1.03.05).`);
  };

  const handleMarkIslrRemitted = async (
    ids: string[],
    remittedDate: string,
    remittanceReference: string,
    postBankEntry: boolean,
    bankAccountCode: string,
    bankAccountName: string
  ) => {
    if (!activeCompany) return;
    const updatedRecords = StorageService.markIslrRetentionsRemitted(
      ids,
      remittedDate,
      remittanceReference
    );
    let createdEntry: JournalEntry | null = null;
    if (postBankEntry && updatedRecords.length > 0) {
      createdEntry = StorageService.createIslrRemittanceJournalEntry(
        activeCompany,
        updatedRecords,
        remittedDate,
        remittanceReference,
        bankAccountCode,
        bankAccountName,
        bcvRate
      );
    }
    const syncedOb = StorageService.syncIslrPendingToObligations(activeCompany.id);

    if (firebaseUser) {
      try {
        for (const rec of updatedRecords) {
          await FirestoreStorage.saveIslrRetention(firebaseUser.uid, activeCompany.id, rec);
        }
        if (createdEntry) {
          await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, createdEntry);
        }
        if (syncedOb) {
          await FirestoreStorage.saveObligation(firebaseUser.uid, activeCompany.id, syncedOb);
        }
        const [updatedIslr, updatedEntries, updatedObs] = await Promise.all([
          FirestoreStorage.getIslrRetentions(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getObligations(firebaseUser.uid, activeCompany.id),
        ]);
        setIslrRetentions(updatedIslr || []);
        setJournalEntries(updatedEntries || []);
        setObligations(updatedObs || []);
      } catch (err) {
        console.error('Error marking ISLR retentions remitted in Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(
      `¡${updatedRecords.length} comprobante(s) ISLR marcados como enterados al SENIAT!`
    );
  };

  // Cash Boxes, Movements & Counts Handlers (Caja)
  const handleSaveCashBox = async (box: CashBox) => {
    if (!activeCompany) return;
    const saved = StorageService.saveCashBox(box);
    if (firebaseUser) {
      try {
        await FirestoreStorage.saveCashBox(firebaseUser.uid, activeCompany.id, saved);
        const updated = await FirestoreStorage.getCashBoxes(firebaseUser.uid, activeCompany.id);
        setCashBoxes(updated || []);
      } catch (err) {
        console.error('Error saving cash box to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(`Caja "${saved.name}" guardada correctamente.`);
  };

  const handleDeleteCashBox = async (id: string) => {
    if (!activeCompany) return;
    StorageService.deleteCashBox(id);
    if (firebaseUser) {
      try {
        await FirestoreStorage.deleteCashBox(firebaseUser.uid, activeCompany.id, id);
        const [updatedBoxes, updatedMovs, updatedCounts] = await Promise.all([
          FirestoreStorage.getCashBoxes(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getCashMovements(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getCashCounts(firebaseUser.uid, activeCompany.id),
        ]);
        setCashBoxes(updatedBoxes || []);
        setCashMovements(updatedMovs || []);
        setCashCounts(updatedCounts || []);
      } catch (err) {
        console.error('Error deleting cash box from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast('Caja eliminada.');
  };

  const handleRegisterCashMovement = async (
    movement: CashMovement,
    postToJournal: boolean
  ) => {
    if (!activeCompany) return;
    let savedMov = StorageService.saveCashMovement(movement);
    let createdEntry: JournalEntry | null = null;
    if (postToJournal) {
      const targetBox =
        cashBoxes.find((b) => b.id === movement.cashBoxId) ||
        StorageService.getCashBoxes(activeCompany.id).find((b) => b.id === movement.cashBoxId);
      if (targetBox) {
        createdEntry = StorageService.createCashMovementJournalEntry(
          activeCompany,
          targetBox,
          savedMov,
          bcvRate
        );
        const refreshedMov = StorageService.getCashMovements(activeCompany.id).find(
          (m) => m.id === savedMov.id
        );
        if (refreshedMov) savedMov = refreshedMov;
      }
    }

    if (firebaseUser) {
      try {
        if (createdEntry) {
          await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, createdEntry);
        }
        await FirestoreStorage.saveCashMovement(firebaseUser.uid, activeCompany.id, savedMov);
        const [updatedMovs, updatedEntries] = await Promise.all([
          FirestoreStorage.getCashMovements(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
        ]);
        setCashMovements(updatedMovs || []);
        setJournalEntries(updatedEntries || []);
      } catch (err) {
        console.error('Error saving cash movement to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(
      createdEntry
        ? `Movimiento registrado y contabilizado en Asiento N° ${createdEntry.entryNumber}.`
        : 'Movimiento de caja registrado exitosamente.'
    );
  };

  const handleDeleteCashMovement = async (id: string) => {
    if (!activeCompany) return;
    StorageService.deleteCashMovement(id);
    if (firebaseUser) {
      try {
        await FirestoreStorage.deleteCashMovement(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getCashMovements(firebaseUser.uid, activeCompany.id);
        setCashMovements(updated || []);
      } catch (err) {
        console.error('Error deleting cash movement from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast('Movimiento de caja eliminado.');
  };

  const handlePostCashMovementEntry = async (movement: CashMovement) => {
    if (!activeCompany) return;
    const targetBox =
      cashBoxes.find((b) => b.id === movement.cashBoxId) ||
      StorageService.getCashBoxes(activeCompany.id).find((b) => b.id === movement.cashBoxId);
    if (!targetBox) return;

    const entry = StorageService.createCashMovementJournalEntry(
      activeCompany,
      targetBox,
      movement,
      bcvRate
    );
    const updatedMov =
      StorageService.getCashMovements(activeCompany.id).find((m) => m.id === movement.id) || {
        ...movement,
        journalEntryId: entry.id,
      };

    if (firebaseUser) {
      try {
        await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, entry);
        await FirestoreStorage.saveCashMovement(firebaseUser.uid, activeCompany.id, updatedMov);
        const [updatedEntries, updatedMovs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getCashMovements(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setCashMovements(updatedMovs || []);
      } catch (err) {
        console.error('Error posting cash movement journal entry to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(`Asiento N° ${entry.entryNumber} generado en Libro Diario.`);
  };

  const handleSaveCashCount = async (countRecord: CashCountRecord) => {
    if (!activeCompany) return;
    const saved = StorageService.saveCashCount(countRecord);
    if (firebaseUser) {
      try {
        await FirestoreStorage.saveCashCount(firebaseUser.uid, activeCompany.id, saved);
        const updated = await FirestoreStorage.getCashCounts(firebaseUser.uid, activeCompany.id);
        setCashCounts(updated || []);
      } catch (err) {
        console.error('Error saving cash count to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(`Arqueo de caja guardado (${saved.status.toUpperCase()}).`);
  };

  const handleDeleteCashCount = async (id: string) => {
    if (!activeCompany) return;
    StorageService.deleteCashCount(id);
    if (firebaseUser) {
      try {
        await FirestoreStorage.deleteCashCount(firebaseUser.uid, activeCompany.id, id);
        const updated = await FirestoreStorage.getCashCounts(firebaseUser.uid, activeCompany.id);
        setCashCounts(updated || []);
      } catch (err) {
        console.error('Error deleting cash count from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast('Registro de arqueo eliminado.');
  };

  const handlePostCashCountAdjustment = async (countRecord: CashCountRecord) => {
    if (!activeCompany) return;
    const targetBox =
      cashBoxes.find((b) => b.id === countRecord.cashBoxId) ||
      StorageService.getCashBoxes(activeCompany.id).find((b) => b.id === countRecord.cashBoxId);
    if (!targetBox) return;

    const result = StorageService.createCashCountAdjustmentEntry(
      activeCompany,
      targetBox,
      countRecord,
      bcvRate
    );
    if (!result) return;

    if (firebaseUser) {
      try {
        await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, result.entry);
        await FirestoreStorage.saveCashMovement(firebaseUser.uid, activeCompany.id, result.movement);
        await FirestoreStorage.saveCashCount(firebaseUser.uid, activeCompany.id, result.updatedCount);
        const [updatedEntries, updatedMovs, updatedCounts] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getCashMovements(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getCashCounts(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setCashMovements(updatedMovs || []);
        setCashCounts(updatedCounts || []);
      } catch (err) {
        console.error('Error posting cash count adjustment to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    showToast(
      `Ajuste por arqueo contabilizado en Asiento N° ${result.entry.entryNumber} y saldo de caja actualizado.`
    );
  };

  // Production Accounting handlers (100% localStorage-first & static-compatible)
  const handleSaveProductionOrder = (order: ProductionOrder) => {
    StorageService.saveProductionOrder(order);
    if (activeCompany) {
      setProductionOrders(StorageService.getProductionOrders(activeCompany.id));
    } else {
      refreshAllData();
    }
  };

  const handleDeleteProductionOrder = (id: string) => {
    StorageService.deleteProductionOrder(id);
    if (activeCompany) {
      setProductionOrders(StorageService.getProductionOrders(activeCompany.id));
    } else {
      refreshAllData();
    }
  };

  // Sign out handler
  const handleSignOut = async () => {
    try {
      await signOut(auth);
      try {
        localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
      } catch {
        // ignore storage error
      }
      setIsDemoMode(false);
      setFirebaseUser(null);
      setCompanies([]);
      setActiveCompany(null);
      setUser(null);
      setJournalEntries([]);
      setInvoices([]);
      setInventoryItems([]);
      setBankStatements([]);
      setObligations([]);
      setEmployees([]);
      setPayrollPeriods([]);
      setBenefitAdvances([]);
      setSettlements([]);
      setIslrRetentions([]);
      setCashBoxes([]);
      setCashMovements([]);
      setCashCounts([]);
      setProductionOrders([]);
      showToast('Sesión de usuario cerrada con éxito.');
    } catch (err) {
      console.error('Error signing out:', err);
    }
  };

  // Demo Mode handlers (quick access without registration)
  const handleEnterDemoMode = () => {
    StorageService.init();
    StorageService.restoreSampleData();
    const demoCompanies = StorageService.getCompanies();
    const currentUser = StorageService.getUser();
    const demoPlan: SubscriptionPlanId = currentUser?.planId || 'firma_contable';
    const demoUser: UserAccount = {
      ...currentUser,
      id: currentUser?.id || 'usr-demo',
      role: currentUser?.role || 'contador',
      planId: demoPlan,
      assignedCompanyIds: demoCompanies.map((c) => c.id),
    };
    StorageService.setUser(demoUser);
    persistLocalPlan(demoPlan);
    try {
      localStorage.setItem(DEMO_MODE_STORAGE_KEY, 'true');
    } catch {
      // ignore storage error
    }
    setIsDemoMode(true);
    setActiveModule('dashboard');
    refreshAllData();
    showToast('Modo Demo activado con datos contables y administrativos de prueba.');
  };

  const handleResetDemoData = () => {
    StorageService.restoreSampleData();
    refreshAllData();
    showToast('Datos de prueba del Modo Demo restablecidos.');
  };

  const handleExitDemoMode = () => {
    try {
      localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
    } catch {
      // ignore storage error
    }
    setIsDemoMode(false);
    setCompanies([]);
    setActiveCompany(null);
    setUser(null);
    setJournalEntries([]);
    setInvoices([]);
    setInventoryItems([]);
    setBankStatements([]);
    setObligations([]);
    setEmployees([]);
    setPayrollPeriods([]);
    setBenefitAdvances([]);
    setSettlements([]);
    setIslrRetentions([]);
    setCashBoxes([]);
    setCashMovements([]);
    setCashCounts([]);
    setProductionOrders([]);
  };

  // Advance fiscal period
  const handleAdvanceFiscalPeriod = (nextPeriod: string) => {
    if (!activeCompany) return;
    const updatedCompany: Company = {
      ...activeCompany,
      fiscalPeriod: nextPeriod,
    };
    handleSaveCompany(updatedCompany);
    showToast(`Período cerrado. Período activo ahora: ${nextPeriod}`);
  };

  // Backup Export / Import
  const handleExportBackup = () => {
    const payload = buildCompleteBackupPayload({
      activeCompany,
      companies,
      user,
      bcvRate,
      planId: activePlanId,
      journalEntries,
      invoices,
      inventoryItems,
      bankStatements,
      obligations,
      employees,
      payrollPeriods,
      benefitAdvances,
      settlements,
      islrRetentions,
      cashBoxes,
      cashMovements,
      cashCounts,
      productionOrders,
    });
    const fileName = downloadBackupJsonFile(payload);
    showToast(`Respaldo JSON descargado: ${fileName}`);
    return fileName;
  };

  const handleImportBackup = (jsonStr: string) => {
    handleOpenBackupModal('restore', jsonStr);
  };

  const handleConfirmRestoreBackup = async (payload: BackupPayload) => {
    applyBackupLocally(payload);
    const restoredPlan: SubscriptionPlanId = payload.planId || resolveUserPlan(payload.user || user);
    setActivePlanId(restoredPlan);
    persistLocalPlan(restoredPlan);

    if (firebaseUser) {
      const res = await FirestoreStorage.restoreFromBackup(firebaseUser.uid, payload);
      await loadUserDataFromFirestore(firebaseUser.uid, payload.activeCompanyId);
      showToast(
        `¡Respaldo restaurado y sincronizado en la nube! ${res.companiesCount} empresa(s) y ${res.recordsCount} registros.`
      );
    } else {
      refreshAllData();
      showToast('Copia de seguridad restaurada con éxito.');
    }
  };

  // Excel Import & Dossier Handlers
  const openImportWithTarget = (targetType: 'VENTAS' | 'COMPRAS' | 'INVENTARIO' | 'DIARIO') => {
    requirePlanFeature('office_and_print', () => {
      setImportTarget(targetType);
      setIsImportModalOpen(true);
    });
  };

  const handleImportInvoices = (newInvoices: FiscalInvoice[], batch?: InvoiceImportBatch) => {
    newInvoices.forEach((inv) => StorageService.saveInvoice(inv));
    refreshAllData();
    if (firebaseUser && activeCompany) {
      newInvoices.forEach((inv) => {
        FirestoreStorage.saveInvoice(firebaseUser.uid, activeCompany.id, inv).catch(console.error);
      });
      const updatedEntries = StorageService.getJournalEntries(activeCompany.id);
      setJournalEntries(updatedEntries);
    }
    showToast(`¡${newInvoices.length} facturas importadas! Libros fiscales, IVA y Asientos actualizados.`);
  };

  const handleDeleteSampleData = async () => {
    const res = StorageService.deleteSampleData();
    if (firebaseUser) {
      try {
        await FirestoreStorage.purgeSampleData(firebaseUser.uid);
        await loadUserDataFromFirestore(firebaseUser.uid);
      } catch (err) {
        console.error('Error purging sample data from Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    setShowDeleteSampleModal(false);
    showToast(res.message);
  };

  const handleRestoreSampleData = async () => {
    const res = StorageService.restoreSampleData();
    if (firebaseUser) {
      try {
        await FirestoreStorage.restoreSampleData(firebaseUser.uid);
        await loadUserDataFromFirestore(firebaseUser.uid);
      } catch (err) {
        console.error('Error restoring sample data in Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    setShowRestoreSampleModal(false);
    showToast(res.message);
  };

  const handleRegisterInvoicePayment = async (payload: {
    invoice: FiscalInvoice;
    date: string;
    amountVES: number;
    bankAccountCode: string;
    bankAccountName: string;
    retentionAmountVES?: number;
    retentionVoucherNumber?: string;
    reference?: string;
    notes?: string;
  }) => {
    const result = StorageService.createInvoicePaymentJournalEntry(payload);
    if (firebaseUser && activeCompany) {
      try {
        if (result.accrualEntry) {
          await FirestoreStorage.saveJournalEntry(
            firebaseUser.uid,
            activeCompany.id,
            result.accrualEntry
          );
        }
        await FirestoreStorage.saveJournalEntry(
          firebaseUser.uid,
          activeCompany.id,
          result.entry
        );
        await FirestoreStorage.saveInvoice(
          firebaseUser.uid,
          activeCompany.id,
          result.updatedInvoice
        );
        const [updatedEntries, updatedInvs] = await Promise.all([
          FirestoreStorage.getJournalEntries(firebaseUser.uid, activeCompany.id),
          FirestoreStorage.getInvoices(firebaseUser.uid, activeCompany.id),
        ]);
        setJournalEntries(updatedEntries || []);
        setInvoices(updatedInvs || []);
      } catch (err) {
        console.error('Error saving invoice payment to Firestore:', err);
        refreshAllData();
      }
    } else {
      refreshAllData();
    }
    const opLabel = payload.invoice.book === 'VENTAS' ? 'Cobro' : 'Pago';
    showToast(`${opLabel} registrado y asiento N° ${result.entry.entryNumber} generado en Libro Diario.`);
  };

  const handleGenerateJournalEntry = async (invoiceId: string) => {
    const entry = StorageService.generateJournalEntryForInvoice(invoiceId);
    if (entry) {
      if (firebaseUser && activeCompany) {
        await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, entry);
        const inv = invoices.find((i) => i.id === invoiceId);
        if (inv) {
          inv.journalEntryId = entry.id;
          await FirestoreStorage.saveInvoice(firebaseUser.uid, activeCompany.id, inv);
        }
      }
      refreshAllData();
      showToast(`¡Asiento contable N° ${entry.entryNumber} generado y vinculado a la factura!`);
    }
  };

  const handleImportInventory = (newItems: InventoryItem[]) => {
    newItems.forEach((item) => StorageService.saveInventoryItem(item));
    refreshAllData();
    showToast(`¡${newItems.length} productos de inventario cargados exitosamente!`);
  };

  const handleImportJournalEntries = (newEntries: JournalEntry[]) => {
    newEntries.forEach((entry) => StorageService.saveJournalEntry(entry));
    refreshAllData();
    showToast(`¡${newEntries.length} asientos contables importados exitosamente!`);
  };

  const handleExportCompleteDossier = () => {
    if (!activeCompany) return;
    requirePlanFeature('office_and_print', () => {
      exportCompleteDossierToExcel(activeCompany, invoices, journalEntries, inventoryItems, bcvRate);
      showToast('Dossier contable multi-hoja descargado en Excel (.xlsx)');
    });
  };

  // Auth & Company Loading State Guards
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-[#0b0b0e] flex flex-col items-center justify-center text-white gap-4">
        <BrandLogo size="xl" alt="Contabilidad Fácil" />
        <div className="w-8 h-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin"></div>
        <p className="text-sm font-semibold text-[#f5de8f] font-serif-cpa tracking-wide">
          Verificando sesión segura en Contabilidad Fácil...
        </p>
      </div>
    );
  }

  // Without an active session or Demo Mode, no financial data is visible
  if (!firebaseUser && !isDemoMode) {
    return <AuthScreen onExportBackup={handleExportBackup} onEnterDemoMode={handleEnterDemoMode} />;
  }

  if (!activeCompany || !user) {
    return (
      <div className="min-h-screen bg-[#0b0b0e] flex flex-col items-center justify-center text-white gap-3">
        <BrandLogo size="lg" alt="Contabilidad Fácil" />
        <div className="w-8 h-8 rounded-full border-2 border-[#d4af37] border-t-transparent animate-spin"></div>
        <p className="text-sm text-gray-400">Cargando empresa contable...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b0b0e] text-gray-200 flex flex-col font-sans selection:bg-[#d4af37] selection:text-black">
      {/* Top Header & Navigation */}
      <HeaderNav
        activeCompany={activeCompany}
        companies={companies}
        user={user}
        bcvRate={bcvRate}
        activePlanId={activePlanId}
        onSelectCompany={handleSelectCompany}
        onOpenNewCompanyModal={handleOpenNewCompany}
        onOpenEditCompanyModal={handleOpenCompanyEdit}
        onOpenNotificationSettings={handleOpenNotificationSettings}
        onDeleteCompany={handleDeleteCompany}
        onToggleUserRole={handleToggleUserRole}
        onUpdateBcvRate={handleUpdateBcvRate}
        onOpenCalculator={() => setIsCalculatorOpen(true)}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onOpenBackupModal={handleOpenBackupModal}
        onOpenPlanModal={() => openPlanModalWithTab('planes', null)}
        onRequirePlanFeature={requirePlanFeature}
        onExportDossier={handleExportCompleteDossier}
        onOpenImportModal={() => openImportWithTarget('VENTAS')}
        onOpenPhotoCapture={() => setIsPhotoModalOpen(true)}
        onOpenVoiceRecord={() => setIsVoiceModalOpen(true)}
        onOpenReminders={() => setIsRemindersModalOpen(true)}
        onOpenExplainer={() => setIsExplainerModalOpen(true)}
        pendingAlertsCount={pendingAlertsCount}
        isOnline={isOnline}
        onToggleSimulatedOffline={handleToggleSimulatedOffline}
        isGoogleConnected={isGoogleConnected}
        googleUserEmail={googleUserEmail}
        onOpenGoogleWorkspaceModal={() => setIsGoogleModalOpen(true)}
        rateSource={rateSource}
        onOpenBcvHistory={() => setIsBcvHistoryOpen(true)}
        onSyncBcv={handleSyncBcvRate}
        isSyncingBcv={isSyncingBcv}
        onOpenPlanCuentas={() => handleNavigateModule('plan_cuentas')}
        syncStatus={syncStatus}
        firebaseUserEmail={firebaseUser?.email || null}
        onSignOut={handleSignOut}
        isDemoMode={isDemoMode && !firebaseUser}
        onExitDemoMode={handleExitDemoMode}
        onOpenUserProfile={() => setIsProfileModalOpen(true)}
        onOpenDeleteSampleData={() => setShowDeleteSampleModal(true)}
        onOpenRestoreSampleData={() => setShowRestoreSampleModal(true)}
      />

      {/* Discreet Demo Mode Banner */}
      {isDemoSession && (
        <div className="bg-[#14131c] border-b border-[#d4af37]/30 px-4 py-1.5 text-xs text-gray-300 no-print">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-[#d4af37]/15 text-[#f5de8f] border border-[#d4af37]/40 px-2 py-0.5 rounded shrink-0">
                Modo Demo Abierto
              </span>
              <span className="text-[11px] sm:text-xs text-gray-300 leading-snug">
                Todos los módulos (incluyendo Producción Completa, Libro Diario, Fiscal SENIAT, Nómina y Estados Financieros) operan localmente en tu navegador con el motor real.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openPlanModalWithTab('planes', null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-950/50 hover:bg-sky-900/60 border border-sky-500/40 text-sky-200 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                title="Explorar planes y soporte directo por Telegram"
              >
                <Send className="w-3 h-3 text-sky-300" />
                <span>Planes / Telegram</span>
              </button>
              <button
                type="button"
                onClick={handleResetDemoData}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1d1c28] hover:bg-[#272536] border border-[#35334a] text-gray-200 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap"
                title="Restablecer los registros de ejemplo iniciales"
              >
                <RotateCcw className="w-3 h-3 text-amber-400" />
                <span>Reiniciar datos</span>
              </button>
              <button
                type="button"
                onClick={handleExitDemoMode}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#241e12] hover:bg-[#332a17] border border-[#d4af37]/45 text-[#f5de8f] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>Iniciar Sesión / Registrarse</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Module Navigation Tabs */}
      <nav className="bg-[#101016] border-b border-[#22212f] md:sticky md:top-[98px] z-30 shadow-md no-print">
        <div className="max-w-7xl mx-auto px-4 overflow-x-auto">
          <div className="flex space-x-1 py-2 text-xs font-semibold whitespace-nowrap">
            <button
              onClick={() => handleNavigateModule('dashboard')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'dashboard'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>0. Tablero Principal</span>
            </button>

            <button
              onClick={() => handleNavigateModule('conversational')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'conversational'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>1. Registro Rápido / Asistente Contable</span>
            </button>

            <button
              onClick={() => handleNavigateModule('diario_mayor')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'diario_mayor'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>2. Libro Diario & Mayor</span>
              {!effectiveHasFeature('general_ledger') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('libros_iva')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'libros_iva'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>3. Libros Compras & Ventas</span>
              {!effectiveHasFeature('fiscal_books') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('conciliacion')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'conciliacion'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" />
              <span>4. Conciliación Bancaria</span>
              {!effectiveHasFeature('bank_reconciliation') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('estados_financieros')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'estados_financieros'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>5-7. Estados Financieros</span>
              {!effectiveHasFeature('financial_statements') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('inventarios')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'inventarios'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>8. Inventarios (CPP)</span>
            </button>

            <button
              onClick={() => handleNavigateModule('declaracion_iva')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'declaracion_iva'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>11. Cierre & Forma 30 IVA</span>
              {!effectiveHasFeature('vat_closure_forma30') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('obligaciones')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'obligaciones'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>9. Calendario de Obligaciones</span>
              {overdueObligationsCount + upcomingObligationsCount > 0 && (
                <span className="bg-red-500 text-white font-bold text-[9px] px-1.5 py-0.2 rounded-full border border-black shadow">
                  {overdueObligationsCount + upcomingObligationsCount}
                </span>
              )}
              {!effectiveHasFeature('obligations_calendar') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('seniat_ref')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'seniat_ref'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>10. Centro SENIAT</span>
            </button>

            <button
              onClick={() => handleNavigateModule('plan_cuentas')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'plan_cuentas'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <FolderTree className="w-3.5 h-3.5" />
              <span>12. Plan de Cuentas</span>
              {!effectiveHasFeature('general_ledger') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('nomina')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'nomina'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>13. Nómina & Prestaciones</span>
              {employees.length > 0 && (
                <span className="bg-[#1e1c2e] text-[#f5de8f] text-[10px] px-1.5 py-0.2 rounded-full border border-[#d4af37]/30">
                  {employees.length}
                </span>
              )}
              {!effectiveHasFeature('payroll_benefits') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('retenciones_islr')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'retenciones_islr'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>14. Retenciones ISLR</span>
              {islrRetentions.filter((r) => r.status === 'pendiente_enterar').length > 0 && (
                <span className="bg-amber-500 text-black font-bold text-[9px] px-1.5 py-0.2 rounded-full border border-black shadow">
                  {islrRetentions.filter((r) => r.status === 'pendiente_enterar').length}
                </span>
              )}
              {!effectiveHasFeature('islr_retentions') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('caja')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'caja'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>15. Caja</span>
              {cashBoxes.filter((b) => b.isActive).length > 0 && (
                <span className="bg-[#1e1c2e] text-[#f5de8f] text-[10px] px-1.5 py-0.2 rounded-full border border-[#d4af37]/30">
                  {cashBoxes.filter((b) => b.isActive).length}
                </span>
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('flujo_efectivo')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'flujo_efectivo'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>16. Flujo de Efectivo</span>
              {!effectiveHasFeature('cash_flow') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('prorrateo')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                activeModule === 'prorrateo'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Split className="w-3.5 h-3.5" />
              <span>17. Prorrateo</span>
            </button>

            <button
              onClick={() => handleNavigateModule('produccion')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                activeModule === 'produccion'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <Factory className="w-3.5 h-3.5" />
              <span>18. Producción</span>
              {!effectiveHasFeature('production_accounting') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>

            <button
              onClick={() => handleNavigateModule('guia_contable')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer ${
                activeModule === 'guia_contable'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-gray-400 hover:text-white hover:bg-[#1a1926]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>19. Guía Contable · Declaraciones · SENIAT</span>
            </button>

            <button
              onClick={() => handleNavigateModule('auditoria')}
              className={`px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
                activeModule === 'auditoria'
                  ? 'bg-gradient-to-r from-[#d4af37] to-[#b38f24] text-black shadow-md font-bold'
                  : 'text-[#f5de8f] hover:text-white bg-[#1a1710] border border-[#d4af37]/35 hover:bg-[#241f14]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Auditor Contable & Fiscal</span>
              {!effectiveHasFeature('smart_audit') && (
                <Lock className="w-3 h-3 text-amber-400" />
              )}
            </button>
          </div>
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {!effectiveHasFeature(MODULE_FEATURE_MAP[activeModule]) ? (
          (() => {
            const gate = getPlanGateMessage(activePlanId, MODULE_FEATURE_MAP[activeModule]);
            return (
              <div className="bg-[#12121a] border border-amber-500/50 rounded-2xl p-6 sm:p-8 text-center max-w-2xl mx-auto my-8 space-y-4 shadow-2xl">
                <div className="w-12 h-12 rounded-2xl bg-amber-950/60 border border-amber-500/50 flex items-center justify-center mx-auto text-amber-300">
                  <Lock className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="font-serif-cpa text-xl font-bold text-[#f5de8f]">
                    {gate.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-gray-200 leading-relaxed">
                    {gate.message}
                  </p>
                  <p className="text-xs text-gray-400">{gate.featureDescription}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() =>
                      openPlanModalWithTab('planes', MODULE_FEATURE_MAP[activeModule])
                    }
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#d4af37] to-[#b38f24] hover:brightness-110 text-black text-xs font-bold shadow-lg cursor-pointer"
                  >
                    Mejorar Plan / Suscribirse ({gate.requiredPlan.name} · {gate.requiredPlan.priceLabel})
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      openPlanModalWithTab('licencia', MODULE_FEATURE_MAP[activeModule])
                    }
                    className="px-4 py-2.5 rounded-xl bg-[#1d1c2b] hover:bg-[#2a283e] border border-[#d4af37]/40 text-amber-200 text-xs font-semibold cursor-pointer"
                  >
                    Activar Licencia
                  </button>
                  <a
                    href={SALES_TELEGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-400/40 text-sky-200 text-xs font-semibold transition-colors"
                  >
                    <Send className="w-3.5 h-3.5 text-sky-300" />
                    <span>Telegram {SALES_TELEGRAM_PHONE}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setActiveModule('dashboard')}
                    className="px-4 py-2.5 rounded-xl bg-[#161522] hover:bg-[#222131] text-gray-300 text-xs font-medium cursor-pointer"
                  >
                    Volver al Tablero Principal
                  </button>
                </div>
              </div>
            );
          })()
        ) : (
          <>
        <ErrorBoundary
          key={`${activeModule}-${activeCompany?.id || 'none'}`}
          moduleName={
            ({
              dashboard: 'Tablero Financiero',
              conversational: 'Asistente Contable',
              diario_mayor: 'Libro Diario & Mayor',
              libros_iva: 'Libros Compras & Ventas',
              conciliacion: 'Conciliación Bancaria',
              estados_financieros: 'Estados Financieros',
              inventarios: 'Inventario y Productos',
              declaracion_iva: 'Declaración IVA (Forma 30)',
              retenciones_islr: 'Retenciones ISLR',
              seniat_ref: 'Referencias SENIAT',
              obligaciones: 'Calendario de Obligaciones',
              plan_cuentas: 'Plan de Cuentas',
              nomina: 'Nómina y Prestaciones',
              caja: 'Módulo de Caja',
              flujo_efectivo: 'Flujo de Efectivo',
              prorrateo: 'Módulo de Prorrateo',
              produccion: 'Contabilidad de Producción',
              guia_contable: 'Guía Contable, Declaraciones (IVA/ISLR/Retenciones) y SENIAT',
              auditoria: 'Auditor Contable y Fiscal',
            } as Record<string, string>)[activeModule] || 'Módulo Contable'
          }
          onReturnDashboard={() => setActiveModule('dashboard')}
        >
        {/* Module Content */}
        {activeModule === 'dashboard' && activeCompany && (
          <FinancialDashboard
            activeCompany={activeCompany}
            invoices={invoices}
            journalEntries={journalEntries}
            bankStatements={bankStatements}
            inventoryItems={inventoryItems}
            obligations={obligations}
            cashBoxes={cashBoxes}
            cashMovements={cashMovements}
            bcvRate={bcvRate}
            onNavigate={(mod) => handleNavigateModule(mod)}
            onOpenCalculator={() => setIsCalculatorOpen(true)}
            onOpenBcvHistory={() => setIsBcvHistoryOpen(true)}
            onOpenNotificationSettings={handleOpenNotificationSettings}
          />
        )}

        {activeModule === 'conversational' && (
          <ConversationalJournal
            activeCompany={activeCompany}
            bcvRate={bcvRate}
            entries={journalEntries}
            inventoryItems={inventoryItems}
            onSaveEntry={handleSaveJournalEntry}
            onDeleteEntry={handleDeleteJournalEntry}
            onSaveInventoryItem={handleSaveInventoryItem}
            onOpenVoiceModal={() => setIsVoiceModalOpen(true)}
            onNavigateToModule={(mod) => handleNavigateModule(mod as AppModuleId)}
          />
        )}

        {activeModule === 'diario_mayor' && (
          <GeneralLedgerJournal
            activeCompany={activeCompany}
            entries={journalEntries}
            bcvRate={bcvRate}
            onSaveEntry={handleSaveJournalEntry}
            onDeleteEntry={handleDeleteJournalEntry}
            onOpenImportModal={() => openImportWithTarget('DIARIO')}
          />
        )}

        {activeModule === 'libros_iva' && (
          <FiscalBooks
            activeCompany={activeCompany}
            invoices={invoices}
            journalEntries={journalEntries}
            inventoryItems={inventoryItems}
            bcvRate={bcvRate}
            onSaveInvoice={handleSaveInvoice}
            onDeleteInvoice={handleDeleteInvoice}
            onSaveInventoryItem={handleSaveInventoryItem}
            onSaveJournalEntry={handleSaveJournalEntry}
            onOpenImportModal={(target) => openImportWithTarget(target)}
            onOpenPhotoCapture={() => setIsPhotoModalOpen(true)}
            onOpenGoogleSheets={() => setIsGoogleModalOpen(true)}
            onGenerateJournalEntry={handleGenerateJournalEntry}
            onRegisterInvoicePayment={handleRegisterInvoicePayment}
            onToast={showToast}
          />
        )}

        {activeModule === 'conciliacion' && (
          <BankReconciliation
            activeCompany={activeCompany}
            bankStatements={bankStatements}
            journalEntries={journalEntries}
            onSaveBankStatement={handleSaveBankStatement}
            onDeleteBankStatement={handleDeleteBankStatement}
          />
        )}

        {(activeModule === 'estados_financieros' || activeModule === 'flujo_efectivo') && (
          <FinancialStatements
            activeCompany={activeCompany}
            journalEntries={journalEntries}
            inventoryItems={inventoryItems}
            cashBoxes={cashBoxes}
            cashMovements={cashMovements}
            cashCounts={cashCounts}
            bankStatements={bankStatements}
            bcvRate={bcvRate}
            initialReport={activeModule === 'flujo_efectivo' ? 'flujo_efectivo' : 'comprobacion'}
            isGoogleConnected={isGoogleConnected}
            onOpenGoogleSheets={() => setIsGoogleModalOpen(true)}
            onNavigateToModule={(mod) => setActiveModule(mod)}
            onToast={showToast}
          />
        )}

        {activeModule === 'inventarios' && (
          <InventoryManager
            activeCompany={activeCompany}
            inventoryItems={inventoryItems}
            journalEntries={journalEntries}
            bcvRate={bcvRate}
            canExportOfficeAndPrint={effectiveHasFeature('office_and_print')}
            onRequirePlanFeature={requirePlanFeature}
            onSaveItem={handleSaveInventoryItem}
            onBulkSaveItems={handleBulkSaveInventoryItems}
            onDeleteItem={handleDeleteInventoryItem}
            onOpenImportModal={() => openImportWithTarget('INVENTARIO')}
            onSavePurchaseEntry={(entry) => handleSaveJournalEntry(entry)}
            onToast={showToast}
          />
        )}

        {activeModule === 'declaracion_iva' && (
          <VatDeclarationClosure
            activeCompany={activeCompany}
            invoices={invoices}
            bcvRate={bcvRate}
            onAdvanceFiscalPeriod={handleAdvanceFiscalPeriod}
          />
        )}

        {activeModule === 'obligaciones' && activeCompany && (
          <ObligationsCalendar
            activeCompany={activeCompany}
            obligations={obligations}
            bcvRate={bcvRate}
            onSaveObligation={handleSaveObligation}
            onDeleteObligation={handleDeleteObligation}
            onMarkPaid={handleMarkObligationPaid}
            onUpdateCompany={handleSaveCompany}
            onResetDefaults={handleResetObligationsDefaults}
            onNavigateToNomina={() => setActiveModule('nomina')}
          />
        )}

        {activeModule === 'seniat_ref' && <SeniatReferenceCenter />}

        {activeModule === 'plan_cuentas' && activeCompany && (
          <ChartOfAccountsManager
            activeCompany={activeCompany}
            entries={journalEntries}
            onAccountsUpdated={async () => {
              if (firebaseUser && activeCompany) {
                const customAccounts = StorageService.getChartOfAccounts(activeCompany.id);
                for (const acc of customAccounts) {
                  await FirestoreStorage.saveAccount(firebaseUser.uid, activeCompany.id, acc);
                }
              }
              showToast('Plan de cuentas actualizado para ' + activeCompany.name);
            }}
          />
        )}

        {activeModule === 'nomina' && activeCompany && (
          <PayrollAndBenefitsManager
            activeCompany={activeCompany}
            bcvRate={bcvRate}
            employees={employees}
            payrollPeriods={payrollPeriods}
            benefitAdvances={benefitAdvances}
            settlements={settlements}
            onSaveEmployee={handleSaveEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onSavePayrollPeriod={handleSavePayrollPeriod}
            onSaveBenefitAdvance={handleSaveBenefitAdvance}
            onDeleteBenefitAdvance={handleDeleteBenefitAdvance}
            onSaveSettlement={handleSaveSettlement}
            onGeneratePayrollJournalEntry={handleGeneratePayrollJournalEntry}
            onGenerateSettlementJournalEntry={handleGenerateSettlementJournalEntry}
            onFeedPayrollToObligations={handleFeedPayrollToObligations}
            onUpdateCompany={handleSaveCompany}
            onNavigateToObligations={() => setActiveModule('obligaciones')}
            onNavigateToDiario={() => setActiveModule('diario_mayor')}
          />
        )}

        {activeModule === 'retenciones_islr' && activeCompany && (
          <IslrRetentionsModule
            activeCompany={activeCompany}
            retentions={islrRetentions}
            invoices={invoices}
            bcvRate={bcvRate}
            onSaveRetention={handleSaveIslrRetention}
            onDeleteRetention={handleDeleteIslrRetention}
            onMarkRemitted={handleMarkIslrRemitted}
            onGenerateJournalEntry={handleGenerateIslrJournalEntry}
            onOpenCompanyFiscalParams={() => {
              setCompanyToEdit(activeCompany);
              setCompanyModalInitialTab('fiscal_params');
              setIsCompanyModalOpen(true);
            }}
            onUpdateCompany={handleSaveCompany}
            onToast={showToast}
          />
        )}

        {activeModule === 'caja' && activeCompany && (
          <CashManager
            activeCompany={activeCompany}
            cashBoxes={cashBoxes}
            cashMovements={cashMovements}
            cashCounts={cashCounts}
            journalEntries={journalEntries}
            bcvRate={bcvRate}
            canExportOfficeAndPrint={effectiveHasFeature('office_and_print')}
            onRequirePlanFeature={requirePlanFeature}
            onSaveCashBox={handleSaveCashBox}
            onDeleteCashBox={handleDeleteCashBox}
            onRegisterMovement={handleRegisterCashMovement}
            onDeleteMovement={handleDeleteCashMovement}
            onPostMovementJournalEntry={handlePostCashMovementEntry}
            onSaveCashCount={handleSaveCashCount}
            onDeleteCashCount={handleDeleteCashCount}
            onPostCashCountAdjustment={handlePostCashCountAdjustment}
            onNavigateToDiario={() => handleNavigateModule('diario_mayor')}
            onToast={showToast}
          />
        )}

        {activeModule === 'prorrateo' && activeCompany && (
          <ProrationModule
            activeCompany={activeCompany}
            bcvRate={bcvRate}
            canAccessGeneralLedger={effectiveHasFeature('general_ledger')}
            onSaveEntry={(entry) => handleSaveJournalEntry(entry)}
            onNavigateToDiario={() => handleNavigateModule('diario_mayor')}
            onNavigateToProduction={() => handleNavigateModule('produccion')}
            onNavigateToGuide={() => handleNavigateModule('guia_contable')}
            onToast={showToast}
          />
        )}

        {activeModule === 'produccion' && activeCompany && (
          <ProductionAccountingModule
            activeCompany={activeCompany}
            orders={productionOrders}
            inventoryItems={inventoryItems}
            invoices={invoices}
            journalEntries={journalEntries}
            bcvRate={bcvRate}
            canAccessGeneralLedger={effectiveHasFeature('general_ledger')}
            canAccessFullProduction={effectiveHasFeature('general_ledger')}
            isDemoMode={isDemoSession}
            onOpenPlanModal={(tab) => openPlanModalWithTab(tab || 'planes', 'general_ledger')}
            onSaveOrder={handleSaveProductionOrder}
            onDeleteOrder={handleDeleteProductionOrder}
            onSaveJournalEntry={(entry) => handleSaveJournalEntry(entry)}
            onSaveInventoryItem={(item) => handleSaveInventoryItem(item)}
            onNavigateToDiario={() => handleNavigateModule('diario_mayor')}
            onNavigateToProration={() => handleNavigateModule('prorrateo')}
            onNavigateToGuide={() => handleNavigateModule('guia_contable')}
            onToast={showToast}
          />
        )}

        {activeModule === 'guia_contable' && (
          <AccountingGuideModule onNavigate={(mod) => handleNavigateModule(mod)} />
        )}

        {activeModule === 'auditoria' && activeCompany && user && (
          <SmartAuditModule
            activeCompany={activeCompany}
            allCompanies={companies}
            activePlanId={activePlanId}
            isDemoMode={isDemoSession}
            onRequirePlanFeature={requirePlanFeature}
            onSelectCompany={handleSelectCompany}
            user={user}
            bcvRate={bcvRate}
            journalEntries={journalEntries}
            invoices={invoices}
            bankStatements={bankStatements}
            obligations={obligations}
            employees={employees}
            payrollPeriods={payrollPeriods}
            benefitAdvances={benefitAdvances}
            settlements={settlements}
            islrRetentions={islrRetentions}
            cashBoxes={cashBoxes}
            cashMovements={cashMovements}
            cashCounts={cashCounts}
            chartOfAccounts={StorageService.getChartOfAccounts(
              activeCompany.id,
              activeCompany.businessType
            )}
            isGoogleConnected={isGoogleConnected}
            onOpenGoogleWorkspaceModal={() => setIsGoogleModalOpen(true)}
            onNavigate={(mod) => handleNavigateModule(mod)}
            onToast={showToast}
          />
        )}
        </ErrorBoundary>
          </>
        )}
      </main>

      {/* Floating Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#171626] border border-[#d4af37] text-[#f5de8f] px-4 py-2.5 rounded-xl shadow-2xl text-xs font-medium animate-fade-in flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#d4af37]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Integrated Calculator Modal (Module 9) */}
      <AccountingCalculator
        isOpen={isCalculatorOpen}
        onClose={() => setIsCalculatorOpen(false)}
        bcvRate={bcvRate}
      />

      {/* Company Configuration Modal */}
      <CompanyModal
        isOpen={isCompanyModalOpen}
        companyToEdit={companyToEdit}
        onClose={() => setIsCompanyModalOpen(false)}
        onSave={handleSaveCompany}
        initialTab={companyModalInitialTab}
        bcvRate={bcvRate}
        onOpenPlanCuentas={() => setActiveModule('plan_cuentas')}
        onToast={showToast}
      />

      {/* Excel Import Modal with Column Mapping */}
      <ExcelImportModal
        isOpen={isImportModalOpen}
        activeCompany={activeCompany}
        bcvRate={bcvRate}
        initialTarget={importTarget}
        existingInvoices={invoices}
        onClose={() => setIsImportModalOpen(false)}
        onImportInvoices={handleImportInvoices}
        onImportInventory={handleImportInventory}
        onImportJournalEntries={handleImportJournalEntries}
        onUndoBatch={() => {
          refreshAllData();
          showToast('Lote de facturas revertido exitosamente.');
        }}
      />

      {/* Mi Perfil Profesional Modal (REGLA 2) */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        user={user}
        firebaseUid={firebaseUser?.uid}
        activePlanId={activePlanId}
        onSelectPlan={handleSelectPlan}
        onOpenPlanModal={(tab) => openPlanModalWithTab(tab || 'planes', null)}
        onOpenBackupModal={(tab) => handleOpenBackupModal(tab)}
        onClose={() => setIsProfileModalOpen(false)}
        onUserSaved={(updatedUser) => {
          setUser(updatedUser);
          showToast('Perfil profesional de contador actualizado.');
        }}
      />

      {/* Modal Confirmación Eliminar Datos de Ejemplo (REGLA 3) */}
      {showDeleteSampleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDeleteSampleModal(false);
          }}
        >
          <div className="bg-[#14141d] border border-amber-600/60 rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-amber-400">
              <AlertTriangle className="w-6 h-6 text-amber-400 shrink-0" />
              <h3 className="font-serif-cpa text-lg font-bold text-amber-200">
                Eliminar Datos de Ejemplo
              </h3>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Esta acción eliminará todas las empresas, facturas, asientos y personal que fueron precargados automáticamente por la aplicación con la marca <strong className="text-amber-300">DATOS DE EJEMPLO</strong>.
            </p>
            <p className="text-xs text-gray-400 leading-relaxed">
              Los registros reales creados por usted se conservarán intactos. Si no tiene ninguna empresa propia, se creará una nueva empresa en blanco lista para su uso.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowDeleteSampleModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleDeleteSampleData}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-lg shadow-red-950/40 cursor-pointer"
              >
                Sí, Eliminar Datos de Ejemplo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Confirmación Restaurar Datos de Ejemplo */}
      {showRestoreSampleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRestoreSampleModal(false);
          }}
        >
          <div className="bg-[#14141d] border border-emerald-500/60 rounded-2xl w-full max-w-md max-h-[92dvh] overflow-y-auto p-6 shadow-2xl text-white space-y-4">
            <div className="flex items-center gap-3 text-emerald-400">
              <RotateCcw className="w-6 h-6 text-emerald-400 shrink-0" />
              <h3 className="font-serif-cpa text-lg font-bold text-emerald-200">
                Restaurar Datos de Ejemplo
              </h3>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Esta acción restaurará las 3 empresas de demostración (<strong className="text-[#f5de8f]">Inversiones El Ávila, C.A.</strong>, <strong className="text-[#f5de8f]">Distribuidora Andina, C.A.</strong> y <strong className="text-[#f5de8f]">Servicios Integrales Táchira, S.R.L.</strong>), incluyendo trabajadores de nómina, obligaciones parafiscales, facturas, bancos y asientos de ejemplo.
            </p>
            <p className="text-xs text-gray-400 leading-relaxed">
              Tus empresas reales y registros contables creados por usted permanecerán intactos.
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#252538]">
              <button
                type="button"
                onClick={() => setShowRestoreSampleModal(false)}
                className="px-4 py-2 rounded-xl bg-[#222131] hover:bg-[#2c2b3e] text-gray-300 text-xs font-medium"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleRestoreSampleData}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-lg shadow-emerald-950/40 cursor-pointer"
              >
                Sí, Restaurar Ejemplo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Photo & PDF OCR Capture Modal */}
      <InvoicePhotoCaptureModal
        isOpen={isPhotoModalOpen}
        activeCompany={activeCompany}
        bcvRate={bcvRate}
        inventoryItems={inventoryItems}
        onClose={() => setIsPhotoModalOpen(false)}
        onSaveInventoryItem={handleSaveInventoryItem}
        onOpenManualBook={() => {
          setIsPhotoModalOpen(false);
          handleNavigateModule('libros_iva');
        }}
        onSaveInvoiceAndEntry={async (inv, entry) => {
          StorageService.saveInvoice(inv);
          if (entry) {
            StorageService.saveJournalEntry(entry);
          }
          if (firebaseUser && activeCompany) {
            try {
              await FirestoreStorage.saveInvoice(firebaseUser.uid, activeCompany.id, inv);
              if (entry) {
                await FirestoreStorage.saveJournalEntry(firebaseUser.uid, activeCompany.id, entry);
              }
            } catch (err) {
              console.error('Error syncing captured invoice to Firestore:', err);
            }
          }
          refreshAllData();
          showToast(`Factura ${inv.invoiceNumber} guardada en el Libro de ${inv.book}.`);
        }}
      />

      {/* Voice Audio Recording & Journal Entry Modal (Feature b) */}
      <VoiceAudioModal
        isOpen={isVoiceModalOpen}
        activeCompany={activeCompany}
        bcvRate={bcvRate}
        inventoryItems={inventoryItems}
        onClose={() => setIsVoiceModalOpen(false)}
        onSaveInventoryItem={handleSaveInventoryItem}
        onOpenManualEntry={() => {
          setIsVoiceModalOpen(false);
          handleNavigateModule('conversational');
        }}
        onSaveEntry={(entry, inv) => {
          handleSaveJournalEntry(entry, inv);
        }}
      />

      {/* Smart Tax Calendar & Pending Reminders Modal (Feature c) */}
      <SmartRemindersModal
        isOpen={isRemindersModalOpen}
        activeCompany={activeCompany}
        invoices={invoices}
        bankStatements={bankStatements}
        inventoryItems={inventoryItems}
        onClose={() => setIsRemindersModalOpen(false)}
        onNavigateToModule={(mod) => {
          setIsRemindersModalOpen(false);
          handleNavigateModule(mod as AppModuleId);
        }}
        onOpenNotificationConfig={handleOpenNotificationSettings}
      />

      {/* Plain Language Explainer Q&A Modal (Feature d) */}
      <PlainLanguageExplainerModal
        isOpen={isExplainerModalOpen}
        activeCompany={activeCompany}
        onClose={() => setIsExplainerModalOpen(false)}
      />

      {/* Google Workspace (Drive, Sheets & Docs) Integration Modal */}
      <GoogleWorkspaceModal
        isOpen={isGoogleModalOpen}
        activeCompany={activeCompany}
        user={user}
        invoices={invoices}
        journalEntries={journalEntries}
        inventoryItems={inventoryItems}
        cashBoxes={cashBoxes}
        cashMovements={cashMovements}
        bankStatements={bankStatements}
        bcvRate={bcvRate}
        activePlanId={activePlanId}
        isDemoMode={isDemoSession}
        onRequirePlanFeature={requirePlanFeature}
        onOpenLocalBackupModal={(tab) => handleOpenBackupModal(tab)}
        onClose={() => setIsGoogleModalOpen(false)}
        onToast={showToast}
      />

      {/* Respaldo y Restauración Completa en JSON */}
      <BackupRestoreModal
        isOpen={isBackupModalOpen}
        initialTab={backupModalTab}
        initialFileContent={backupInitialContent}
        activeCompanyName={activeCompany.name}
        activeCompanyRif={activeCompany.rif}
        fiscalPeriod={activeCompany.fiscalPeriod}
        bcvRate={bcvRate}
        stats={{
          companiesCount: companies.length,
          entriesCount: journalEntries.length,
          invoicesCount: invoices.length,
          inventoryCount: inventoryItems.length,
          employeesCount: employees.length,
          cashBoxesCount: cashBoxes.length,
          productionOrdersCount: productionOrders.length,
        }}
        onClose={() => {
          setIsBackupModalOpen(false);
          setBackupInitialContent(null);
        }}
        onExportBackup={handleExportBackup}
        onConfirmRestore={handleConfirmRestoreBackup}
      />

      {/* Suscripción, Datos de Pago y Activación de Licencia */}
      <PlanUpgradeModal
        isOpen={isPlanModalOpen}
        currentPlanId={activePlanId}
        bcvRate={bcvRate}
        blockedFeature={planBlockedFeature}
        initialTab={planModalTab}
        activeCompanyName={activeCompany.name}
        userName={user?.name}
        userEmail={user?.email || firebaseUser?.email || undefined}
        onClose={() => {
          setIsPlanModalOpen(false);
          setPlanBlockedFeature(null);
        }}
        onSelectPlan={handleSelectPlan}
        onToast={showToast}
      />

      {/* BCV Official Rates History & Simulator Modal */}
      <BcvHistoryModal
        isOpen={isBcvHistoryOpen}
        onClose={() => setIsBcvHistoryOpen(false)}
        currentRate={bcvRate}
        rateSource={rateSource}
        onRateUpdated={(newRate, source) => {
          handleUpdateBcvRate(newRate, source);
        }}
      />

      {/* Footer with Copyright and Legal Disclaimer */}
      <footer className="bg-[#09090c] border-t border-[#1d1d28] py-6 px-4 text-xs text-gray-500 text-center space-y-2">
        <div className="flex flex-wrap items-center justify-center gap-4 text-gray-400">
          <span>
            <strong>Contribuyente Activo:</strong> {activeCompany.name} ({activeCompany.rif})
          </span>
          <span>•</span>
          <span>
            <strong>Período Fiscal:</strong> {activeCompany.fiscalPeriod}
          </span>
          <span>•</span>
          <span>
            <strong>Normativa SENIAT:</strong> Providencia SNAT/2026/00093 & Providencia 0071
          </span>
        </div>
        <p className="text-gray-400">
          © Contabilidad Fácil 2026. Todos los derechos reservados.
        </p>
        <p className="text-[11px] text-gray-600 max-w-2xl mx-auto">
          Aviso de alcance: Todo reporte o cálculo generado es un borrador de apoyo contable y no una declaración presentada ante el SENIAT.
          Consulte siempre con su Contador Público Colegiado (CPC) antes de cualquier presentación formal o pago tributario.
        </p>
      </footer>
    </div>
  );
}
