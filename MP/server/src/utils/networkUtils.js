'use strict';

/**
 * utils/networkUtils.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Network utility to resolve active LAN IPv4 address for cross-device mobile
 * QR verification over local Wi-Fi / network.
 */

const os = require('os');

function getLocalLanIp() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        if (!iface.address.startsWith('169.254.')) {
          return iface.address;
        }
      }
    }
  }
  return 'localhost';
}

function resolvePortalUrl(configuredUrl, { forExternal = false } = {}) {
  // If configuredUrl is a path (e.g. '/candidate/login'), determine the base URL first
  const isPathOnly = configuredUrl && configuredUrl.startsWith('/');
  const inputPath = isPathOnly ? configuredUrl : '';
  const urlToCheck = isPathOnly ? '' : (configuredUrl || '');

  // 1. Explicit public HTTPS deployment URL takes highest precedence
  const publicEnvUrl = process.env.PUBLIC_FRONTEND_URL || process.env.PUBLIC_URL;
  if (publicEnvUrl && publicEnvUrl.trim() !== '') {
    const base = publicEnvUrl.trim().replace(/\/+$/, '');
    return inputPath ? `${base}${inputPath}` : base;
  }

  // 2. For links sent externally to candidates (e.g. emails, WhatsApp):
  // STRICT REQUIREMENT: Must NEVER contain localhost, 127.0.0.1, or private network IP.
  // Defaults strictly to production Render URL https://poe-rp-new.onrender.com.
  if (forExternal) {
    let externalBase = 'https://poe-rp-new.onrender.com';
    const envBase = process.env.FRONTEND_BASE_URL;
    if (
      envBase &&
      !envBase.includes('localhost') &&
      !envBase.includes('127.0.0.1') &&
      !/^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(envBase)
    ) {
      externalBase = envBase.trim().replace(/\/+$/, '');
    } else if (
      urlToCheck &&
      !urlToCheck.includes('localhost') &&
      !urlToCheck.includes('127.0.0.1') &&
      !/^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(urlToCheck)
    ) {
      externalBase = urlToCheck.trim().replace(/\/+$/, '');
    }
    return inputPath ? `${externalBase}${inputPath}` : externalBase;
  }

  // 3. If caller provided an absolute public/external URL (not localhost, 127.0.0.1, or private LAN)
  if (
    urlToCheck &&
    !urlToCheck.includes('localhost') &&
    !urlToCheck.includes('127.0.0.1') &&
    !/^https?:\/\/(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)/.test(urlToCheck)
  ) {
    return urlToCheck.trim().replace(/\/+$/, '');
  }

  // 4. For local testing & on-premise Wi-Fi QR scanning (when testing with mobile on same Wi-Fi)
  const lanIp = getLocalLanIp();
  const localBase = lanIp && lanIp !== 'localhost'
    ? `http://${lanIp}:5173`
    : (process.env.FRONTEND_BASE_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');

  return inputPath ? `${localBase}${inputPath}` : (urlToCheck || localBase);
}

module.exports = {
  getLocalLanIp,
  resolvePortalUrl,
};
