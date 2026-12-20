/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Contabilidad Fácil - Web Push & Service Worker Notification Service
 */

import { Company, FiscalInvoice, JournalEntry, BankStatementItem, NotificationSettings } from '../types/accounting';
import { StorageService } from './storageService';

export interface PushSubscriptionInfo {
  endpoint: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

class WebNotificationServiceClass {
  private swRegistration: ServiceWorkerRegistration | null = null;
  private isRegistering = false;

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'Notification' in window;
  }

  public getPermissionStatus(): NotificationPermission | 'unsupported' {
    if (!this.isSupported()) return 'unsupported';
    return Notification.permission;
  }

  /**
   * Initializes and registers the service worker at /sw.js
   */
  public async init(): Promise<ServiceWorkerRegistration | null> {
    if (!this.isSupported()) {
      return null;
    }

    if (this.swRegistration) {
      return this.swRegistration;
    }

    if (this.isRegistering) {
      return null;
    }

    this.isRegistering = true;
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      this.swRegistration = reg;
      console.log('Contabilidad Fácil: Service Worker registrado exitosamente con scope:', reg.scope);

      // Listen for updates
      reg.onupdatefound = () => {
        const installingWorker = reg.installing;
        if (installingWorker) {
          installingWorker.onstatechange = () => {
            if (installingWorker.state === 'installed') {
              if (navigator.serviceWorker.controller) {
                console.log('Contabilidad Fácil: Nueva versión del Service Worker disponible.');
              }
            }
          };
        }
      };

      return reg;
    } catch (error) {
      console.warn('Contabilidad Fácil: No se pudo registrar el Service Worker:', error);
      return null;
    } finally {
      this.isRegistering = false;
    }
  }

  /**
   * Requests permission to display notifications from the user
   */
  public async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported()) {
      return 'denied';
    }

    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        await this.init();
      }
      return permission;
    } catch (err) {
      console.error('Error al solicitar permiso de notificaciones:', err);
      return 'denied';
    }
  }

  /**
   * Subscribes to Web Push notifications if pushManager is supported
   */
  public async subscribeToPush(): Promise<PushSubscriptionInfo | null> {
    if (!this.isSupported()) return null;

    try {
      const reg = await this.init();
      if (!reg || !reg.pushManager) {
        return null;
      }

      // Check existing subscription
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        // For demonstration/offline push, userVisibleOnly allows background system prompts
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          // Simulated or placeholder applicationServerKey
          applicationServerKey: new Uint8Array([
            4, 15, 23, 42, 108, 233, 91, 14, 82, 11, 204, 88, 19, 73, 21, 65, 87, 43, 99, 12, 54, 76,
            88, 90, 12, 44, 55, 66, 77, 88, 99, 11, 22, 33, 44, 55, 66, 77, 88, 99, 0, 1, 2, 3, 4,
            5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24,
          ]),
        });
      }

      const p256dh = sub.getKey ? sub.getKey('p256dh') : null;
      const auth = sub.getKey ? sub.getKey('auth') : null;

      const subInfo: PushSubscriptionInfo = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: p256dh ? btoa(String.fromCharCode(...new Uint8Array(p256dh))) : undefined,
          auth: auth ? btoa(String.fromCharCode(...new Uint8Array(auth))) : undefined,
        },
      };

      localStorage.setItem('cf_push_subscription', JSON.stringify(subInfo));
      return subInfo;
    } catch (error) {
      console.warn('Suscripción a Web Push no completada en este navegador (se usará Service Worker local):', error);
      return null;
    }
  }

  /**
   * Sends a notification either via the Service Worker (works in background) or native fallback
   */
  public async sendNotification(
    title: string,
    options: {
      body: string;
      tag?: string;
      data?: any;
      icon?: string;
      badge?: string;
      vibrate?: number[];
    }
  ): Promise<boolean> {
    if (!this.isSupported() || Notification.permission !== 'granted') {
      return false;
    }

    try {
      const reg = await this.init();
      if (reg && reg.showNotification) {
        await reg.showNotification(title, {
          icon: options.icon || '/favicon.svg',
          badge: options.badge || '/favicon.svg',
          body: options.body,
          tag: options.tag || 'contabilidad-facil-tax',
          data: options.data || { url: '/' },
          ...({ vibrate: options.vibrate || [200, 100, 200] } as any),
        });
        return true;
      }

      // Fallback to standard Window Notification
      new Notification(title, {
        body: options.body,
        icon: options.icon || '/favicon.svg',
        tag: options.tag || 'contabilidad-facil-tax',
      });
      return true;
    } catch (err) {
      console.warn('Error al mostrar notificación:', err);
      return false;
    }
  }

  /**
   * Sends a test alert to prove Service Worker notifications are operating
   */
  public async sendTestNotification(companyName: string = 'Mi Empresa'): Promise<boolean> {
    return this.sendNotification(
      'Contabilidad Fácil • Prueba de Alerta Fiscal',
      {
        body: `¡Notificaciones en segundo plano activas para ${companyName}! Recibirás avisos de IVA y cierres de mes del SENIAT.`,
        tag: 'test-tax-alert',
        data: { url: '/', test: true },
      }
    );
  }

  /**
   * Evaluates company thresholds (IVA deadlines, month-end close, low cash)
   * and triggers background Service Worker notifications if conditions are met.
   */
  public async evaluateAndTriggerBackgroundAlerts(
    company: Company,
    invoices: FiscalInvoice[],
    journalEntries: JournalEntry[],
    bankStatements: BankStatementItem[]
  ): Promise<void> {
    if (!this.isSupported() || Notification.permission !== 'granted') {
      return;
    }

    const settings: NotificationSettings = company.notificationSettings || {
      globalInApp: true,
      globalEmail: true,
      notificationEmail: 'elepe78@gmail.com',
      emailDigestFrequency: 'inmediato',
      minCashBalanceVES: 15000,
      enableMinCashAlert: true,
      minCashChannels: { inApp: true, email: true },
      vatDeadlineDaysBefore: 5,
      enableVatDeadlineAlert: true,
      vatDeadlineChannels: { inApp: true, email: true },
      retentionDeadlineDaysBefore: 3,
      enableRetentionDeadlineAlert: true,
      retentionDeadlineChannels: { inApp: true, email: true },
      uncollectedRetentionMaxDays: 7,
      enableUncollectedRetentionAlert: true,
      uncollectedRetentionChannels: { inApp: true, email: false },
      unreconciledBankMaxDays: 5,
      unreconciledBankMinAmountVES: 500,
      enableUnreconciledBankAlert: true,
      unreconciledBankChannels: { inApp: true, email: false },
      enableLowStockAlert: true,
      lowStockChannels: { inApp: true, email: false },
    };

    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    // Helper to prevent showing duplicate notifications multiple times per day
    const hasAlreadyAlertedToday = (alertKey: string): boolean => {
      const storageKey = `cf_alert_sent_${company.id}_${alertKey}_${todayStr}`;
      if (localStorage.getItem(storageKey)) {
        return true;
      }
      localStorage.setItem(storageKey, 'true');
      return false;
    };

    // 1. VAT Deadline Notification (Forma 30 SENIAT)
    if (settings.enableVatDeadlineAlert && settings.vatDeadlineChannels.inApp) {
      const rifDigitsOnly = company.rif.replace(/\D/g, '');
      const lastDigit = rifDigitsOnly.length > 0 ? rifDigitsOnly.slice(-1) : '0';
      // Venezuelan SENIAT calendar rule: terminal digit 0-1 (15th), 2-3 (17th), 4-5 (19th), 6-7 (21st), 8-9 (23rd)
      const vatDeadlineDay = 15 + (parseInt(lastDigit, 10) % 5) * 2;
      const currentDay = now.getDate();
      const daysUntilVat = vatDeadlineDay - currentDay;

      if (daysUntilVat >= 0 && daysUntilVat <= (settings.vatDeadlineDaysBefore ?? 3)) {
        if (!hasAlreadyAlertedToday('vat_deadline')) {
          await this.sendNotification(
            `⚠️ SENIAT: Vencimiento IVA en ${daysUntilVat === 0 ? '¡HOY!' : `${daysUntilVat} día(s)`}`,
            {
              body: `${company.name} (RIF: ${company.rif}): La declaración de IVA (Forma 30) vence el día ${vatDeadlineDay}. Cierre sus libros de ventas y compras a tiempo.`,
              tag: `vat-deadline-${company.id}`,
              data: { url: '/', module: 'declaracion_iva' },
            }
          );
        }
      }
    }

    // 2. Month-End Close Notification
    const daysInCurrentMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const currentDay = now.getDate();
    const daysUntilMonthEnd = daysInCurrentMonth - currentDay;

    if (daysUntilMonthEnd <= 3 && daysUntilMonthEnd >= 0) {
      if (!hasAlreadyAlertedToday('month_end_close')) {
        await this.sendNotification(
          `📅 Cierre de Mes Contable: Faltan ${daysUntilMonthEnd === 0 ? '¡Hoy es el último día!' : `${daysUntilMonthEnd} días`}`,
          {
            body: `Período fiscal en curso por culminar para ${company.name}. Verifique asientos en borrador, conciliaciones bancarias e inventario de fin de mes.`,
            tag: `month-close-${company.id}`,
            data: { url: '/', module: 'diario_mayor' },
          }
        );
      }
    }

    // 3. Low Cash Minimum Threshold Alert
    if (settings.enableMinCashAlert && settings.minCashChannels.inApp) {
      // Calculate cash balance in USD
      let cashTotalVES = 0;
      journalEntries.forEach((entry) => {
        entry.lines.forEach((line) => {
          if (line.accountCode.startsWith('1.1.01') || line.accountCode.startsWith('1.1.02')) {
            cashTotalVES += (line.debit || 0) - (line.credit || 0);
          }
        });
      });
      const fallbackBcv = StorageService.getBcvRate() || 896.1225;
      const currentCashUSD = fallbackBcv > 0 ? cashTotalVES / fallbackBcv : 0;
      if (cashTotalVES < settings.minCashBalanceVES && !hasAlreadyAlertedToday('min_cash')) {
        await this.sendNotification(
          `💰 Alerta de Saldo Mínimo de Caja`,
          {
            body: `${company.name}: La liquidez en caja y bancos (Bs. ${cashTotalVES.toLocaleString('es-VE')} ≈ $${currentCashUSD.toFixed(2)} USD) está por debajo del umbral mínimo configurado (Bs. ${settings.minCashBalanceVES.toLocaleString('es-VE')}).`,
            tag: `min-cash-${company.id}`,
            data: { url: '/', module: 'dashboard' },
          }
        );
      }
    }
  }
}

export const WebNotificationService = new WebNotificationServiceClass();
