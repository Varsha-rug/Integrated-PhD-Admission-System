'use strict';

/**
 * scripts/test-connection-with-dns.js
 * ─────────────────────────────────────────────────────────────────────────────
 * TEMPORARY TEST-ONLY DNS WORKAROUND
 *
 * Purpose:
 *   Node.js on this machine resolves DNS through 127.0.0.1 (loopback), which
 *   has no listener on port 53. This causes `querySrv ECONNREFUSED` when the
 *   MongoDB driver tries to expand the mongodb+srv:// URI.
 *
 *   192.168.73.66 is the confirmed working network DNS server on this machine
 *   (verified during diagnosis — resolves the Atlas SRV record successfully).
 *
 * What this script does:
 *   1. Overrides Node.js DNS resolver to 192.168.73.66 BEFORE any network
 *      activity begins (including dotenv loading, which has no network I/O,
 *      but placed first so the resolver is correct for all subsequent code).
 *   2. Delegates entirely to the existing test-connection.js via require().
 *      No test logic, no database config, no env loading is duplicated here.
 *
 * What this script does NOT do:
 *   - Does not disable TLS or certificate verification.
 *   - Does not print credentials, URIs, or applicant data.
 *   - Does not modify the database, collections, or permissions.
 *   - Does not change any existing file.
 *
 * Scope:
 *   This DNS override applies only to this Node.js process. It does not
 *   affect your OS network settings, other processes, or the browser.
 *
 * Usage:
 *   cd C:\Users\raman\Desktop\Varsha\MP\server
 *   node scripts/test-connection-with-dns.js
 *
 * When to remove this script:
 *   Once the OS-level DNS is corrected (Windows adapter DNS set to
 *   192.168.73.66 or an equivalent public resolver), this workaround
 *   is no longer needed and this file can be deleted.
 */

// ── Step 1: Override DNS resolver BEFORE any require that triggers network I/O ──
const dns = require('dns');

const CONFIRMED_DNS_SERVER = '192.168.73.66'; // Verified to resolve Atlas SRV records
dns.setServers([CONFIRMED_DNS_SERVER]);

// Confirm the override is active (does not print credentials or data)
console.log(`[dns-fix] DNS resolver overridden to: ${CONFIRMED_DNS_SERVER}`);
console.log('[dns-fix] TLS and certificate verification remain fully enabled.\n');

// ── Step 2: Hand off to existing test — zero duplication ────────────────────────
require('./test-connection');
