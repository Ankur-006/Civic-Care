import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { listOfflineComplaints, removeOfflineComplaint } from '../services/offlineDb';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';

export function useOfflineSync() {
  const { user } = useAuth();
  const { pushToast } = useNotifications();
  const [online, setOnline] = useState(() => navigator.onLine);
  const [pendingDrafts, setPendingDrafts] = useState([]);
  const [syncing, setSyncing] = useState(false);

  const refreshQueue = useCallback(async () => {
    const list = await listOfflineComplaints();
    setPendingDrafts(list);
  }, []);

  const syncNow = useCallback(async () => {
    if (!navigator.onLine || !user || syncing) return;
    const queue = await listOfflineComplaints();
    if (queue.length === 0) return;

    setSyncing(true);
    let syncedCount = 0;

    for (const item of queue) {
      try {
        const res = await api.post('/complaints', {
          ...item.payload,
          idempotencyKey: item.idempotencyKey,
        });
        const complaintId = res.complaint?.id;
        if (complaintId && item.images?.length) {
          const form = new FormData();
          form.append('stage', 'initial');
          form.append('captureSource', item.captureSource || 'camera');
          for (const blobData of item.images) {
            const blob = await fetch(blobData.dataUrl).then((r) => r.blob());
            form.append('files', new File([blob], blobData.name || 'offline.jpg', { type: 'image/jpeg' }));
          }
          await api.post(`/complaints/${complaintId}/media`, form);
        }
        await removeOfflineComplaint(item.localId);
        syncedCount++;
      } catch {
        // Keep in IndexedDB for next retry
      }
    }

    setSyncing(false);
    await refreshQueue();
    if (syncedCount > 0) {
      pushToast({
        title: 'Offline Complaints Synced',
        message: `${syncedCount} offline report(s) uploaded successfully.`,
        type: 'success',
      });
    }
  }, [user, syncing, refreshQueue, pushToast]);

  useEffect(() => {
    refreshQueue();
    const onOnline = () => {
      setOnline(true);
      syncNow();
    };
    const onOffline = () => setOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshQueue, syncNow]);

  return { online, pendingDrafts, syncing, refreshQueue, syncNow };
}

