import { env } from './env.js';

function formatLog(level, message, meta = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    service: 'civiccare-backend',
    env: env.nodeEnv,
    message,
    ...meta,
  };
  return JSON.stringify(entry);
}

export const logger = {
  info(message, meta) {
    if (env.nodeEnv !== 'test') {
      console.log(formatLog('INFO', message, meta));
    }
  },
  warn(message, meta) {
    if (env.nodeEnv !== 'test') {
      console.warn(formatLog('WARN', message, meta));
    }
  },
  error(message, meta) {
    console.error(formatLog('ERROR', message, meta));
  },
};

