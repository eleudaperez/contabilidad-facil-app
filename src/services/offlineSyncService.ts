/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SyncItem {
  id: string;
  type: 'INVOICE' | 'JOURNAL_ENTRY' | 'INVENTORY' | 'BANK';
  action: 'CREATE' | 'UPDATE' | 'DELETE';
  payload: any;
  timestamp: string;
}

const OFFLINE_QUEUE_KEY = 'cf_offline_sync_queue_v1';
const SIMULATED_OFFLINE_KEY = 'cf_simulated_offline_v1';

export const OfflineSyncService = {
  // Check if browser is online and not simulated offline
  isOnline(): boolean {
    if (localStorage.getItem(SIMULATED_OFFLINE_KEY) === 'true') {
      return false;
    }
    return navigator.onLine;
  },

  setSimulatedOffline(val: boolean) {
    localStorage.setItem(SIMULATED_OFFLINE_KEY, val ? 'true' : 'false');
  },

  isSimulatedOffline(): boolean {
    return localStorage.getItem(SIMULATED_OFFLINE_KEY) === 'true';
  },

  // Queue an item for later sync
  queueItem(item: Omit<SyncItem, 'timestamp'>) {
    const queue = this.getQueue();
    queue.push({
      ...item,
      timestamp: new Date().toISOString(),
    });
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queue));
  },

  getQueue(): SyncItem[] {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  clearQueue() {
    localStorage.removeItem(OFFLINE_QUEUE_KEY);
  },

  // Ping backend server to verify actual connectivity (returns false cleanly in static SPA hosting)
  async checkServerHealth(): Promise<boolean> {
    if (this.isSimulatedOffline()) return false;
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);
      const res = await fetch('/api/health', { signal: controller.signal });
      clearTimeout(timeoutId);

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !contentType.includes('application/json')) {
        return false;
      }

      const json = await res.json();
      return Boolean(json && json.status === 'ok');
    } catch {
      return false;
    }
  },
};
