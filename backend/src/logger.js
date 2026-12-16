// Minimal structured (JSON) logger. Never pass secrets, tokens or request bodies to it.
function write(level, message, fields) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, message, ...fields });
  (level === 'error' ? console.error : console.log)(line);
}

export const logger = {
  debug: (message, fields) => process.env.LOG_LEVEL === 'debug' && write('debug', message, fields),
  info: (message, fields) => write('info', message, fields),
  warn: (message, fields) => write('warn', message, fields),
  error: (message, fields) => write('error', message, fields),
};
