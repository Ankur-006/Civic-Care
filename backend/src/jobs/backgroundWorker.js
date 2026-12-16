import { runSlaEscalationSweep } from '../services/slaService.js';
import { retryFailedNotifications } from '../services/notificationService.js';
import { logger } from '../config/logger.js';

let intervalHandle = null;

export function startBackgroundWorker(intervalMs = 60000) {
  if (intervalHandle) return;
  intervalHandle = setInterval(async () => {
    try {
      await runSlaEscalationSweep();
      await retryFailedNotifications();
    } catch (err) {
      logger.warn('Background worker cycle error', { error: err.message });
    }
  }, intervalMs);
  if (intervalHandle.unref) intervalHandle.unref();
}

export function stopBackgroundWorker() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}

