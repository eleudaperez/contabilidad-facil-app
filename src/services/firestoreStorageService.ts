/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  Company,
  JournalEntry,
  FiscalInvoice,
  InventoryItem,
  BankStatementItem,
  ObligationItem,
  AccountCatalogItem,
  UserAccount,
  Employee,
  PayrollPeriod,
  BenefitAdvance,
  SettlementRecord,
  IslrRetentionRecord,
  CashBox,
  CashMovement,
  CashCountRecord,
} from '../types/accounting';
import { StorageService } from './storageService';
import type { BackupPayload } from '../utils/backupService';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'error';

class FirestoreStorageService {
  private syncListeners: ((status: SyncStatus) => void)[] = [];
  private currentStatus: SyncStatus = 'idle';

  public onSyncStatusChange(cb: (status: SyncStatus) => void): () => void {
    this.syncListeners.push(cb);
    cb(this.currentStatus);
    return () => {
      this.syncListeners = this.syncListeners.filter((l) => l !== cb);
    };
  }

  private setStatus(status: SyncStatus) {
    this.currentStatus = status;
    this.syncListeners.forEach((l) => l(status));
    if (status === 'saved') {
      setTimeout(() => {
        if (this.currentStatus === 'saved') {
          this.setStatus('idle');
        }
      }, 2500);
    }
  }

  // User Profile
  async getUserProfile(uid: string): Promise<UserAccount | null> {
    const path = `users/${uid}`;
    try {
      const snap = await getDoc(doc(db, 'users', uid));
      if (!snap.exists()) return null;
      return snap.data() as UserAccount;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, path);
    }
  }

  async saveUserProfile(uid: string, profile: Partial<UserAccount>): Promise<void> {
    const path = `users/${uid}`;
    this.setStatus('saving');
    try {
      await setDoc(
        doc(db, 'users', uid),
        {
          ...profile,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  // Check if first-time migration is needed
  async checkNeedsMigration(uid: string): Promise<boolean> {
    const path = `users/${uid}/companies`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies'));
      return snap.empty;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  // Migrate local data to Firestore
  async migrateFromLocalStorage(
    uid: string,
    email: string,
    displayName?: string
  ): Promise<{ success: boolean; companiesCount: number; entriesCount: number }> {
    this.setStatus('saving');
    const localCompanies = StorageService.getCompanies();
    const localInvoices = StorageService.getInvoices();
    const localEntries = StorageService.getJournalEntries();
    const localInventory = StorageService.getInventoryItems();
    const localBank = StorageService.getBankStatements();
    const localObs = StorageService.getObligations();

    const now = new Date().toISOString();

    try {
      // 1. Create User Document
      await setDoc(doc(db, 'users', uid), {
        uid,
        email,
        displayName: displayName || email.split('@')[0],
        role: 'contador',
        migratedAt: now,
        createdAt: now,
        updatedAt: now,
      });

      // 2. Write Companies & Nested collections
      for (const comp of localCompanies) {
        // Save company
        await setDoc(doc(db, 'users', uid, 'companies', comp.id), {
          ...comp,
          createdAt: comp.createdAt || now,
          updatedAt: now,
        });

        // Save Invoices for this company
        const compInvoices = localInvoices.filter((i) => i.companyId === comp.id);
        for (const inv of compInvoices) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'invoices', inv.id), {
            ...inv,
            createdAt: now,
            updatedAt: now,
          });
        }

        // Save Journal Entries for this company
        const compEntries = localEntries.filter((e) => e.companyId === comp.id);
        for (const entry of compEntries) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'journalEntries', entry.id), {
            ...entry,
            createdAt: entry.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Inventory for this company
        const compInventory = localInventory.filter((item) => item.companyId === comp.id);
        for (const item of compInventory) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'inventory', item.id), {
            ...item,
            createdAt: now,
            updatedAt: now,
          });
        }

        // Save Bank statements for this company
        const compBank = localBank.filter((b) => b.companyId === comp.id);
        for (const b of compBank) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'bankStatements', b.id), {
            ...b,
            createdAt: now,
            updatedAt: now,
          });
        }

        // Save Obligations for this company
        const compObs = localObs.filter((o) => o.companyId === comp.id);
        for (const o of compObs) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'obligations', o.id), {
            ...o,
            createdAt: o.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Custom Accounts for this company
        const compAccounts = StorageService.getChartOfAccounts(comp.id);
        for (const acc of compAccounts) {
          const docKey = acc.code.replace(/\./g, '_');
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'accounts', docKey), {
            ...acc,
            createdAt: now,
            updatedAt: now,
          });
        }

        // Save Employees for this company
        const compEmployees = StorageService.getEmployees(comp.id);
        for (const emp of compEmployees) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'employees', emp.id), {
            ...emp,
            createdAt: emp.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Benefit Advances for this company
        const compAdvances = StorageService.getBenefitAdvances(comp.id);
        for (const adv of compAdvances) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'advances', adv.id), {
            ...adv,
            createdAt: adv.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Payroll Periods for this company
        const compPayrolls = StorageService.getPayrollPeriods(comp.id);
        for (const pay of compPayrolls) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'payrolls', pay.id), {
            ...pay,
            createdAt: pay.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Settlements for this company
        const compSettlements = StorageService.getSettlements(comp.id);
        for (const settle of compSettlements) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'settlements', settle.id), {
            ...settle,
            createdAt: settle.createdAt || now,
            updatedAt: now,
          });
        }

        // Save ISLR Retentions for this company
        const compIslr = StorageService.getIslrRetentions(comp.id);
        for (const islr of compIslr) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'islrRetentions', islr.id), {
            ...islr,
            createdAt: islr.createdAt || now,
            updatedAt: now,
          });
        }

        // Save Cash Boxes, Movements & Counts for this company
        const compCashBoxes = StorageService.getCashBoxes(comp.id);
        for (const cb of compCashBoxes) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashBoxes', cb.id), {
            ...cb,
            createdAt: cb.createdAt || now,
            updatedAt: now,
          });
        }
        const compCashMovements = StorageService.getCashMovements(comp.id);
        for (const cm of compCashMovements) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashMovements', cm.id), {
            ...cm,
            createdAt: cm.createdAt || now,
            updatedAt: now,
          });
        }
        const compCashCounts = StorageService.getCashCounts(comp.id);
        for (const cc of compCashCounts) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashCounts', cc.id), {
            ...cc,
            createdAt: cc.createdAt || now,
            updatedAt: now,
          });
        }
      }

      this.setStatus('saved');
      return {
        success: true,
        companiesCount: localCompanies.length,
        entriesCount: localEntries.length,
      };
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  }

  // Companies
  async getCompanies(uid: string): Promise<Company[]> {
    const path = `users/${uid}/companies`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies'));
      const list: Company[] = [];
      snap.forEach((d) => list.push(d.data() as Company));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveCompany(uid: string, company: Company): Promise<void> {
    const path = `users/${uid}/companies/${company.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', company.id),
        {
          ...company,
          updatedAt: now,
          createdAt: company.createdAt || now,
        },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteCompany(uid: string, companyId: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}`;
    this.setStatus('saving');
    try {
      const subcollections = [
        'invoices',
        'journalEntries',
        'inventory',
        'bankStatements',
        'obligations',
        'accounts',
        'employees',
        'advances',
        'payrolls',
        'settlements',
        'islrRetentions',
        'cashBoxes',
        'cashMovements',
        'cashCounts',
      ];
      for (const sub of subcollections) {
        const subSnap = await getDocs(collection(db, 'users', uid, 'companies', companyId, sub));
        for (const d of subSnap.docs) {
          await deleteDoc(d.ref);
        }
      }
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Invoices (Libros Fiscales de Compras / Ventas)
  async getInvoices(uid: string, companyId: string): Promise<FiscalInvoice[]> {
    const path = `users/${uid}/companies/${companyId}/invoices`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'invoices'));
      const list: FiscalInvoice[] = [];
      snap.forEach((d) => list.push(d.data() as FiscalInvoice));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveInvoice(uid: string, companyId: string, invoice: FiscalInvoice): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/invoices/${invoice.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      const payload = JSON.parse(
        JSON.stringify({
          ...invoice,
          updatedAt: now,
          createdAt: (invoice as any).createdAt || now,
        })
      );
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'invoices', invoice.id),
        payload,
        { merge: true }
      );

      // Bidirectional sync to linked journal entry if exists
      if (invoice.journalEntryId) {
        const entryRef = doc(db, 'users', uid, 'companies', companyId, 'journalEntries', invoice.journalEntryId);
        const entrySnap = await getDoc(entryRef);
        if (entrySnap.exists()) {
          await setDoc(
            entryRef,
            {
              date: invoice.operationDate,
              amountVES: invoice.totalWithVat,
              referenceDoc: `Factura ${invoice.invoiceNumber}`,
              updatedAt: now,
            },
            { merge: true }
          );
        }
      }

      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteInvoice(uid: string, companyId: string, invoiceId: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/invoices/${invoiceId}`;
    this.setStatus('saving');
    try {
      const invRef = doc(db, 'users', uid, 'companies', companyId, 'invoices', invoiceId);
      const invSnap = await getDoc(invRef);
      const invData = invSnap.exists() ? (invSnap.data() as FiscalInvoice) : null;

      await deleteDoc(invRef);

      // CASCADE DELETE / UNLINK TO JOURNAL
      if (invData && invData.journalEntryId) {
        const entryRef = doc(db, 'users', uid, 'companies', companyId, 'journalEntries', invData.journalEntryId);
        await deleteDoc(entryRef);
      }

      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Journal Entries (Libro Diario)
  async getJournalEntries(uid: string, companyId: string): Promise<JournalEntry[]> {
    const path = `users/${uid}/companies/${companyId}/journalEntries`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'journalEntries'));
      const list: JournalEntry[] = [];
      snap.forEach((d) => list.push(d.data() as JournalEntry));
      return list.sort((a, b) => a.entryNumber - b.entryNumber);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveJournalEntry(uid: string, companyId: string, entry: JournalEntry): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/journalEntries/${entry.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'journalEntries', entry.id),
        {
          ...entry,
          updatedAt: now,
          createdAt: entry.createdAt || now,
        },
        { merge: true }
      );

      // Bidirectional sync to linked fiscal invoice ONLY for accrual/main entry (never overwrite invoice totals on partial payment/collection entries)
      if (entry.linkedInvoiceId && !entry.paymentType) {
        const invRef = doc(db, 'users', uid, 'companies', companyId, 'invoices', entry.linkedInvoiceId);
        const invSnap = await getDoc(invRef);
        if (invSnap.exists()) {
          const invData = invSnap.data() as FiscalInvoice;
          if (!invData.journalEntryId || invData.journalEntryId === entry.id) {
            await setDoc(
              invRef,
              {
                operationDate: entry.date,
                totalWithVat: entry.amountVES,
                bcvRate: entry.bcvRate,
                updatedAt: now,
              },
              { merge: true }
            );
          }
        }
      }

      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteJournalEntry(uid: string, companyId: string, entryId: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/journalEntries/${entryId}`;
    this.setStatus('saving');
    try {
      const entryRef = doc(db, 'users', uid, 'companies', companyId, 'journalEntries', entryId);
      const entrySnap = await getDoc(entryRef);
      const entryData = entrySnap.exists() ? (entrySnap.data() as JournalEntry) : null;

      await deleteDoc(entryRef);

      // CASCADE DELETE TO FISCAL INVOICES ONLY IF MAIN ACCRUAL ENTRY (never delete invoice when deleting a cobro/pago entry):
      if (entryData && !entryData.paymentType) {
        if (entryData.linkedInvoiceId) {
          const invRef = doc(db, 'users', uid, 'companies', companyId, 'invoices', entryData.linkedInvoiceId);
          await deleteDoc(invRef);
        } else {
          // Match by invoice number if linked
          const invMatch = entryData.referenceDoc.match(/\b(?:facturas?|fac\.?)\s*([A-Za-z0-9-]+)/i);
          if (invMatch) {
            const invsSnap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'invoices'));
            invsSnap.forEach(async (invDoc) => {
              const iData = invDoc.data() as FiscalInvoice;
              if (
                iData.invoiceNumber.toLowerCase() === invMatch[1].toLowerCase() ||
                iData.journalEntryId === entryId
              ) {
                await deleteDoc(invDoc.ref);
              }
            });
          }
        }
      }

      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Inventory
  async getInventory(uid: string, companyId: string): Promise<InventoryItem[]> {
    const path = `users/${uid}/companies/${companyId}/inventory`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'inventory'));
      const list: InventoryItem[] = [];
      snap.forEach((d) => list.push(d.data() as InventoryItem));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async getInventoryItems(uid: string, companyId: string): Promise<InventoryItem[]> {
    return this.getInventory(uid, companyId);
  }

  async saveInventoryItem(uid: string, companyId: string, item: InventoryItem): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/inventory/${item.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      const payload = JSON.parse(
        JSON.stringify({ ...item, updatedAt: now, createdAt: (item as any).createdAt || now })
      );
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'inventory', item.id),
        payload,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteInventoryItem(uid: string, companyId: string, itemId: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/inventory/${itemId}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'inventory', itemId));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Bank Statements
  async getBankStatements(uid: string, companyId: string): Promise<BankStatementItem[]> {
    const path = `users/${uid}/companies/${companyId}/bankStatements`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'bankStatements'));
      const list: BankStatementItem[] = [];
      snap.forEach((d) => list.push(d.data() as BankStatementItem));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveBankStatement(uid: string, companyId: string, item: BankStatementItem): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/bankStatements/${item.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'bankStatements', item.id),
        { ...item, updatedAt: now, createdAt: (item as any).createdAt || now },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteBankStatement(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/bankStatements/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'bankStatements', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Obligations
  async getObligations(uid: string, companyId: string): Promise<ObligationItem[]> {
    const path = `users/${uid}/companies/${companyId}/obligations`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'obligations'));
      const list: ObligationItem[] = [];
      snap.forEach((d) => list.push(d.data() as ObligationItem));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveObligation(uid: string, companyId: string, item: ObligationItem): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/obligations/${item.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'obligations', item.id),
        { ...item, updatedAt: now, createdAt: item.createdAt || now },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteObligation(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/obligations/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'obligations', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Chart of Accounts
  async getAccounts(uid: string, companyId: string): Promise<AccountCatalogItem[]> {
    const path = `users/${uid}/companies/${companyId}/accounts`;
    try {
      const snap = await getDocs(collection(db, 'users', uid, 'companies', companyId, 'accounts'));
      const list: AccountCatalogItem[] = [];
      snap.forEach((d) => list.push(d.data() as AccountCatalogItem));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveAccount(uid: string, companyId: string, account: AccountCatalogItem): Promise<void> {
    const docKey = account.code.replace(/\./g, '_');
    const path = `users/${uid}/companies/${companyId}/accounts/${docKey}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'accounts', docKey),
        { ...account, updatedAt: now, createdAt: (account as any).createdAt || now },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteAccount(uid: string, companyId: string, accountCode: string): Promise<void> {
    const docKey = accountCode.replace(/\./g, '_');
    const path = `users/${uid}/companies/${companyId}/accounts/${docKey}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'accounts', docKey));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // =============================================================
  // BLOQUE 2: EMPLOYEES, PAYROLLS, BENEFIT ADVANCES, SETTLEMENTS
  // =============================================================

  // Employees
  async getEmployees(uid: string, companyId: string): Promise<Employee[]> {
    const path = `users/${uid}/companies/${companyId}/employees`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'employees')
      );
      const list: Employee[] = [];
      snap.forEach((d) => list.push(d.data() as Employee));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveEmployee(uid: string, companyId: string, employee: Employee): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/employees/${employee.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'employees', employee.id),
        { ...employee, updatedAt: now, createdAt: employee.createdAt || now },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteEmployee(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/employees/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'employees', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Payroll Periods
  async getPayrollPeriods(uid: string, companyId: string): Promise<PayrollPeriod[]> {
    const path = `users/${uid}/companies/${companyId}/payrolls`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'payrolls')
      );
      const list: PayrollPeriod[] = [];
      snap.forEach((d) => list.push(d.data() as PayrollPeriod));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async savePayrollPeriod(uid: string, companyId: string, period: PayrollPeriod): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/payrolls/${period.id}`;
    this.setStatus('saving');
    try {
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'payrolls', period.id),
        period,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  // Benefit Advances
  async getBenefitAdvances(uid: string, companyId: string): Promise<BenefitAdvance[]> {
    const path = `users/${uid}/companies/${companyId}/advances`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'advances')
      );
      const list: BenefitAdvance[] = [];
      snap.forEach((d) => list.push(d.data() as BenefitAdvance));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveBenefitAdvance(uid: string, companyId: string, advance: BenefitAdvance): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/advances/${advance.id}`;
    this.setStatus('saving');
    try {
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'advances', advance.id),
        advance,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteBenefitAdvance(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/advances/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'advances', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Settlements (Finiquitos)
  async getSettlements(uid: string, companyId: string): Promise<SettlementRecord[]> {
    const path = `users/${uid}/companies/${companyId}/settlements`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'settlements')
      );
      const list: SettlementRecord[] = [];
      snap.forEach((d) => list.push(d.data() as SettlementRecord));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveSettlement(uid: string, companyId: string, settlement: SettlementRecord): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/settlements/${settlement.id}`;
    this.setStatus('saving');
    try {
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'settlements', settlement.id),
        settlement,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  // Retenciones de ISLR (Decreto 1.808)
  async getIslrRetentions(uid: string, companyId: string): Promise<IslrRetentionRecord[]> {
    const path = `users/${uid}/companies/${companyId}/islrRetentions`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'islrRetentions')
      );
      const list: IslrRetentionRecord[] = [];
      snap.forEach((d) => list.push(d.data() as IslrRetentionRecord));
      return list.sort((a, b) =>
        (b.issueDate || '').localeCompare(a.issueDate || '') ||
        (b.voucherNumber || '').localeCompare(a.voucherNumber || '')
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveIslrRetention(
    uid: string,
    companyId: string,
    record: IslrRetentionRecord
  ): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/islrRetentions/${record.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'islrRetentions', record.id),
        { ...record, updatedAt: now, createdAt: record.createdAt || now },
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteIslrRetention(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/islrRetentions/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'islrRetentions', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // ==========================================
  // MÓDULO DE CAJA (GENERAL, CHICA Y DIVISAS)
  // ==========================================
  async getCashBoxes(uid: string, companyId: string): Promise<CashBox[]> {
    const path = `users/${uid}/companies/${companyId}/cashBoxes`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'cashBoxes')
      );
      const list: CashBox[] = [];
      snap.forEach((d) => list.push(d.data() as CashBox));
      return list;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveCashBox(uid: string, companyId: string, box: CashBox): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashBoxes/${box.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      const payload = JSON.parse(
        JSON.stringify({ ...box, updatedAt: now, createdAt: box.createdAt || now })
      );
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'cashBoxes', box.id),
        payload,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteCashBox(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashBoxes/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'cashBoxes', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async getCashMovements(uid: string, companyId: string): Promise<CashMovement[]> {
    const path = `users/${uid}/companies/${companyId}/cashMovements`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'cashMovements')
      );
      const list: CashMovement[] = [];
      snap.forEach((d) => list.push(d.data() as CashMovement));
      return list.sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveCashMovement(uid: string, companyId: string, movement: CashMovement): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashMovements/${movement.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      const payload = JSON.parse(
        JSON.stringify({ ...movement, updatedAt: now, createdAt: movement.createdAt || now })
      );
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'cashMovements', movement.id),
        payload,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteCashMovement(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashMovements/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'cashMovements', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  async getCashCounts(uid: string, companyId: string): Promise<CashCountRecord[]> {
    const path = `users/${uid}/companies/${companyId}/cashCounts`;
    try {
      const snap = await getDocs(
        collection(db, 'users', uid, 'companies', companyId, 'cashCounts')
      );
      const list: CashCountRecord[] = [];
      snap.forEach((d) => list.push(d.data() as CashCountRecord));
      return list.sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt || '').localeCompare(a.createdAt || '')
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  }

  async saveCashCount(uid: string, companyId: string, countRecord: CashCountRecord): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashCounts/${countRecord.id}`;
    this.setStatus('saving');
    try {
      const now = new Date().toISOString();
      const payload = JSON.parse(
        JSON.stringify({ ...countRecord, updatedAt: now, createdAt: countRecord.createdAt || now })
      );
      await setDoc(
        doc(db, 'users', uid, 'companies', companyId, 'cashCounts', countRecord.id),
        payload,
        { merge: true }
      );
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }

  async deleteCashCount(uid: string, companyId: string, id: string): Promise<void> {
    const path = `users/${uid}/companies/${companyId}/cashCounts/${id}`;
    this.setStatus('saving');
    try {
      await deleteDoc(doc(db, 'users', uid, 'companies', companyId, 'cashCounts', id));
      this.setStatus('saved');
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }

  // Purge all sample data from Firestore while strictly preserving all user-created records
  async purgeSampleData(uid: string): Promise<{ deletedCount: number }> {
    const SAMPLE_COMPANY_IDS = new Set(['comp-1', 'comp-2', 'comp-3']);
    const SAMPLE_INVOICE_IDS = new Set([
      'inv-v-1', 'inv-v-2', 'inv-v-3', 'inv-c-1', 'inv-c-2',
      'inv-v-201', 'inv-c-201', 'inv-v-301', 'inv-c-301',
    ]);
    const SAMPLE_ENTRY_IDS = new Set([
      'je-0', 'je-1', 'je-2', 'je-3', 'je-4', 'je-5', 'je-6', 'je-7', 'je-8', 'je-9', 'je-10', 'je-11',
      'je-201', 'je-202', 'je-301', 'je-302',
    ]);
    const SAMPLE_EMPLOYEE_IDS = new Set([
      'emp-101', 'emp-102', 'emp-103',
      'emp-201', 'emp-202', 'emp-301', 'emp-302',
    ]);
    const SAMPLE_ADVANCE_IDS = new Set(['adv-101', 'adv-102']);
    const SAMPLE_INVENTORY_IDS = new Set([
      'inv-item-1', 'inv-item-2', 'inv-item-3', 'inv-item-4', 'inv-item-5',
      'inv-item-201', 'inv-item-202',
    ]);
    const SAMPLE_BANK_IDS = new Set([
      'bs-0', 'bs-1', 'bs-2', 'bs-3', 'bs-4', 'bs-5', 'bs-6',
      'bs-201', 'bs-202', 'bs-301', 'bs-302',
    ]);
    const SAMPLE_OBLIGATION_IDS = new Set([
      'ob-1', 'ob-2', 'ob-3', 'ob-4', 'ob-5', 'ob-6', 'ob-7', 'ob-8', 'ob-9', 'ob-10',
      'ob-201', 'ob-202', 'ob-203', 'ob-204', 'ob-205', 'ob-206', 'ob-207', 'ob-208',
      'ob-301', 'ob-302', 'ob-303', 'ob-304',
    ]);

    const SAMPLE_ISLR_IDS = new Set(['islr-sample-1', 'islr-sample-2']);
    const SAMPLE_CASH_BOX_IDS = new Set(['cb-1', 'cb-2', 'cb-3']);
    const SAMPLE_CASH_MOVEMENT_IDS = new Set(['cm-1', 'cm-2-out', 'cm-2', 'cm-3', 'cm-4']);
    const SAMPLE_CASH_COUNT_IDS = new Set(['cc-1']);

    this.setStatus('saving');
    let deletedCount = 0;

    try {
      const compSnap = await getDocs(collection(db, 'users', uid, 'companies'));

      for (const compDoc of compSnap.docs) {
        const compData = compDoc.data() as Company;
        const compId = compDoc.id;
        const isSampleCompany = Boolean(compData.isSampleData) || SAMPLE_COMPANY_IDS.has(compId);

        const subcollections: Array<{
          name: string;
          sampleIds?: Set<string>;
        }> = [
          { name: 'invoices', sampleIds: SAMPLE_INVOICE_IDS },
          { name: 'journalEntries', sampleIds: SAMPLE_ENTRY_IDS },
          { name: 'inventory', sampleIds: SAMPLE_INVENTORY_IDS },
          { name: 'bankStatements', sampleIds: SAMPLE_BANK_IDS },
          { name: 'obligations', sampleIds: SAMPLE_OBLIGATION_IDS },
          { name: 'employees', sampleIds: SAMPLE_EMPLOYEE_IDS },
          { name: 'advances', sampleIds: SAMPLE_ADVANCE_IDS },
          { name: 'islrRetentions', sampleIds: SAMPLE_ISLR_IDS },
          { name: 'cashBoxes', sampleIds: SAMPLE_CASH_BOX_IDS },
          { name: 'cashMovements', sampleIds: SAMPLE_CASH_MOVEMENT_IDS },
          { name: 'cashCounts', sampleIds: SAMPLE_CASH_COUNT_IDS },
          { name: 'payrolls' },
          { name: 'settlements' },
        ];

        for (const sub of subcollections) {
          const subSnap = await getDocs(collection(db, 'users', uid, 'companies', compId, sub.name));
          for (const d of subSnap.docs) {
            const data = d.data() as { isSampleData?: boolean };
            if (isSampleCompany || data.isSampleData === true || (sub.sampleIds && sub.sampleIds.has(d.id))) {
              await deleteDoc(d.ref);
              deletedCount++;
            }
          }
        }

        if (isSampleCompany) {
          // Also delete accounts subcollection for deleted sample company
          const accSnap = await getDocs(collection(db, 'users', uid, 'companies', compId, 'accounts'));
          for (const a of accSnap.docs) {
            await deleteDoc(a.ref);
          }
          await deleteDoc(compDoc.ref);
          deletedCount++;
        }
      }

      // Ensure at least one clean user company exists in Firestore
      const remainingComps = await getDocs(collection(db, 'users', uid, 'companies'));
      if (remainingComps.empty) {
        const localCompanies = StorageService.getCompanies();
        for (const comp of localCompanies) {
          await this.saveCompany(uid, comp);
        }
      }

      this.setStatus('saved');
      return { deletedCount };
    } catch (err) {
      this.setStatus('error');
      console.error('Error purging sample data in Firestore:', err);
      return { deletedCount };
    }
  }

  // Restore demo companies and sample datasets in Firestore while preserving all user-created records
  async restoreSampleData(uid: string): Promise<{ restoredCount: number }> {
    const seeds = StorageService.getSampleSeeds();
    const now = new Date().toISOString();
    this.setStatus('saving');
    let restoredCount = 0;

    try {
      for (const comp of seeds.companies) {
        await setDoc(doc(db, 'users', uid, 'companies', comp.id), {
          ...comp,
          createdAt: comp.createdAt || now,
          updatedAt: now,
        });
        restoredCount++;

        const compInvoices = seeds.invoices.filter((i) => i.companyId === comp.id);
        for (const inv of compInvoices) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'invoices', inv.id), {
            ...inv,
            createdAt: now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compEntries = seeds.journalEntries.filter((e) => e.companyId === comp.id);
        for (const entry of compEntries) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'journalEntries', entry.id), {
            ...entry,
            createdAt: entry.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compInventory = seeds.inventory.filter((item) => item.companyId === comp.id);
        for (const item of compInventory) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'inventory', item.id), {
            ...item,
            createdAt: now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compBank = seeds.bankStatements.filter((b) => b.companyId === comp.id);
        for (const b of compBank) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'bankStatements', b.id), {
            ...b,
            createdAt: now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compObs = seeds.obligations.filter((o) => o.companyId === comp.id);
        for (const o of compObs) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'obligations', o.id), {
            ...o,
            createdAt: o.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compEmployees = seeds.employees.filter((emp) => emp.companyId === comp.id);
        for (const emp of compEmployees) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'employees', emp.id), {
            ...emp,
            createdAt: emp.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compAdvances = seeds.benefitAdvances.filter((adv) => adv.companyId === comp.id);
        for (const adv of compAdvances) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'advances', adv.id), {
            ...adv,
            createdAt: adv.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compAccounts = StorageService.getChartOfAccounts(comp.id);
        for (const acc of compAccounts) {
          const docKey = acc.code.replace(/\./g, '_');
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'accounts', docKey), {
            ...acc,
            createdAt: now,
            updatedAt: now,
          });
        }

        const compIslr = (seeds.islrRetentions || []).filter((r) => r.companyId === comp.id);
        for (const islr of compIslr) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'islrRetentions', islr.id), {
            ...islr,
            createdAt: islr.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compCashBoxes = (seeds.cashBoxes || []).filter((cb) => cb.companyId === comp.id);
        for (const cb of compCashBoxes) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashBoxes', cb.id), {
            ...cb,
            createdAt: cb.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compCashMovements = (seeds.cashMovements || []).filter((cm) => cm.companyId === comp.id);
        for (const cm of compCashMovements) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashMovements', cm.id), {
            ...cm,
            createdAt: cm.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }

        const compCashCounts = (seeds.cashCounts || []).filter((cc) => cc.companyId === comp.id);
        for (const cc of compCashCounts) {
          await setDoc(doc(db, 'users', uid, 'companies', comp.id, 'cashCounts', cc.id), {
            ...cc,
            createdAt: cc.createdAt || now,
            updatedAt: now,
          });
          restoredCount++;
        }
      }

      this.setStatus('saved');
      return { restoredCount };
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/companies`);
    }
  }

  async restoreFromBackup(
    uid: string,
    payload: BackupPayload
  ): Promise<{ companiesCount: number; recordsCount: number }> {
    const path = `users/${uid}`;
    this.setStatus('saving');
    const now = new Date().toISOString();
    let recordsCount = 0;

    const sanitize = <T,>(obj: T): T => JSON.parse(JSON.stringify(obj));

    try {
      if (payload.user || payload.planId) {
        const profilePayload = sanitize({
          ...(payload.user || {}),
          ...(payload.planId ? { planId: payload.planId } : {}),
          updatedAt: now,
        });
        await setDoc(doc(db, 'users', uid), profilePayload, { merge: true });
      }

      // Remove companies not present in restored backup so restore matches snapshot
      const existingCompsSnap = await getDocs(collection(db, 'users', uid, 'companies'));
      const restoredIds = new Set(payload.companies.map((c) => c.id));
      for (const compDoc of existingCompsSnap.docs) {
        if (!restoredIds.has(compDoc.id)) {
          await this.deleteCompany(uid, compDoc.id);
        }
      }

      const subcollections = [
        'invoices',
        'journalEntries',
        'inventory',
        'bankStatements',
        'obligations',
        'accounts',
        'employees',
        'payrolls',
        'advances',
        'settlements',
        'islrRetentions',
        'cashBoxes',
        'cashMovements',
        'cashCounts',
      ];

      for (const comp of payload.companies) {
        // Clear existing subcollections for this company before writing snapshot
        for (const sub of subcollections) {
          const subSnap = await getDocs(
            collection(db, 'users', uid, 'companies', comp.id, sub)
          );
          for (const d of subSnap.docs) {
            await deleteDoc(d.ref);
          }
        }

        await setDoc(
          doc(db, 'users', uid, 'companies', comp.id),
          sanitize({
            ...comp,
            createdAt: comp.createdAt || now,
            updatedAt: now,
          })
        );

        const writeSubCollection = async <T extends { id: string }>(
          subName: string,
          items: T[]
        ) => {
          for (const item of items) {
            await setDoc(
              doc(db, 'users', uid, 'companies', comp.id, subName, item.id),
              sanitize({
                ...item,
                createdAt: (item as any).createdAt || now,
                updatedAt: now,
              })
            );
            recordsCount++;
          }
        };

        await writeSubCollection(
          'invoices',
          payload.invoices.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'journalEntries',
          payload.journalEntries.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'inventory',
          payload.inventory.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'bankStatements',
          payload.bankStatements.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'obligations',
          payload.obligations.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'employees',
          payload.employees.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'payrolls',
          payload.payrollPeriods.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'advances',
          payload.benefitAdvances.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'settlements',
          payload.settlements.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'islrRetentions',
          payload.islrRetentions.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'cashBoxes',
          payload.cashBoxes.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'cashMovements',
          payload.cashMovements.filter((x) => x.companyId === comp.id)
        );
        await writeSubCollection(
          'cashCounts',
          payload.cashCounts.filter((x) => x.companyId === comp.id)
        );

        const compAccounts = payload.chartOfAccounts?.[comp.id];
        if (Array.isArray(compAccounts)) {
          for (const acc of compAccounts) {
            const docKey = String(acc.code || acc.id || Date.now()).replace(/\./g, '_');
            await setDoc(
              doc(db, 'users', uid, 'companies', comp.id, 'accounts', docKey),
              sanitize({ ...acc, createdAt: now, updatedAt: now })
            );
          }
        }
      }

      this.setStatus('saved');
      return { companiesCount: payload.companies.length, recordsCount };
    } catch (err) {
      this.setStatus('error');
      handleFirestoreError(err, OperationType.WRITE, path);
    }
  }
}

export const FirestoreStorage = new FirestoreStorageService();
