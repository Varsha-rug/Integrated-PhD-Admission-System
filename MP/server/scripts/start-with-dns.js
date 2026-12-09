'use strict';

/**
 * scripts/start-with-dns.js
 * ─────────────────────────────────────────────────────────────────────────────
 * DNS Workaround Server Entry Point
 *
 * Overrides Node.js DNS resolver to 192.168.73.66 before starting the server.
 * This resolves the Windows loopback (127.0.0.1) querySrv ECONNREFUSED issue.
 * TLS and certificate verification remain strictly enabled.
 */

const dns = require('dns');

const DNS_SERVERS = ['8.8.8.8', '1.1.1.1', '192.168.1.1'];
dns.setServers(DNS_SERVERS);

console.log(`[dns-fix] DNS resolvers set to: ${DNS_SERVERS.join(', ')}`);
console.log('[dns-fix] Starting POE-RP Express server...\n');

require('../src/server');
