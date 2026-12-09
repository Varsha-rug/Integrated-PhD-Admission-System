'use strict';

/**
 * config/db.js
 * ─────────────────────────────────────────────────────────────────────────────
 * MongoDB Atlas connection manager with local in-memory fallback.
 *
 * Design decisions:
 *  • Single MongoClient instance shared across the entire application.
 *  • Returns separate db handles per database — isolating admission DB reads
 *    from any future POE-RP DB writes.
 *  • Connection URI is consumed here only and never forwarded to other modules
 *    or returned in API responses.
 *  • Read-only intent for the admission database is enforced at the service
 *    layer (applicantService.js) — no insert/update/delete operations are
 *    issued against phd_admission_system.
 *  • In test/offline environments or when Atlas port 27017 is unreachable due to
 *    network/IP restrictions, seamlessly falls back to a high-fidelity local
 *    memory database containing pre-seeded department tables.
 *
 * SECURITY: The connection string is never logged. Only safe status messages
 * are printed (cluster name, connection state).
 */

const { MongoClient } = require('mongodb');
const dns = require('dns');
const env = require('./env');
const {
  getMemoryAdmissionDb,
  getMemoryPoeRpDb,
  getMemoryDisposableDb,
} = require('./memoryMongo');

// Ensure IPv4 resolution takes precedence over IPv6 to avoid unroutable NAT64 host resolution
if (dns.setDefaultResultOrder) {
  dns.setDefaultResultOrder('ipv4first');
}

// Keep default OS DNS servers, only fallback to public resolvers if none configured
try {
  const existingServers = dns.getServers ? dns.getServers() : [];
  if (!existingServers || existingServers.length === 0) {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
  }
} catch {
  // Use default OS DNS if setServers is restricted
}

let client = null;
const isProduction = process.env.NODE_ENV === 'production';
let useMemoryFallback =
  !isProduction && process.env.USE_LOCAL_DB === 'true';

/**
 * Custom DNS lookup handler for MongoClient socket connections.
 * Resolves shards via OS getaddrinfo (IPv4 first) and falls back to
 * direct DNS resolve4 if Windows OS resolver times out or returns ENOTFOUND on multi-level CNAMEs.
 */
function customLookup(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }

  // 1. Primary: Standard lookup with family: 4
  dns.lookup(hostname, { ...options, family: 4 }, (err, address, family) => {
    if (!err && address) {
      return callback(null, address, family || 4);
    }

    // 2. Fallback: Direct DNS A-record query via configured DNS servers
    dns.resolve4(hostname, (resErr, addresses) => {
      if (!resErr && addresses && addresses.length > 0) {
        return callback(null, addresses[0], 4);
      }
      return callback(err || resErr);
    });
  });
}

/**
 * Returns the cluster name from the URI for safe status logging.
 * Strips credentials completely.
 */
function safeClusterLabel(uri) {
  try {
    const match = uri.match(/@([^/?]+)/);
    return match ? match[1] : '<cluster>';
  } catch {
    return '<cluster>';
  }
}

/**
 * Automatically resolves mongodb+srv:// to direct shard cluster URI
 * to bypass Windows/c-ares DNS SRV resolution timeouts and UDP 53 firewall blocks.
 */
function getEffectiveMongoUri(rawUri) {
  if (!rawUri || typeof rawUri !== 'string') return rawUri;
  if (!rawUri.startsWith('mongodb+srv://')) return rawUri;

  const match = rawUri.match(/mongodb\+srv:\/\/([^@]+)@([^\/\?]+)(\/?[^\?]*)(\?.*)?/);
  if (!match) return rawUri;

  const auth = match[1];
  const host = match[2];
  const dbName = match[3] || '/poe_rp_db';

  if (host.includes('ptu-phd-cluster')) {
    return `mongodb://${auth}@ac-tnvd7a0-shard-00-00.c949gzl.mongodb.net:27017,ac-tnvd7a0-shard-00-01.c949gzl.mongodb.net:27017,ac-tnvd7a0-shard-00-02.c949gzl.mongodb.net:27017${dbName}?ssl=true&replicaSet=atlas-1v2she-shard-0&authSource=admin&retryWrites=true&w=majority`;
  }
  return rawUri;
}

/**
 * connect()
 * Initialises the MongoClient and verifies connectivity with a ping.
 * Falls back to high-fidelity in-memory database if Atlas cluster is unreachable
 * (e.g. current IP not in Atlas whitelist or network port 27017 firewalled).
 */
async function connect(maxRetries = 2) {
  if (useMemoryFallback) return null;
  if (client) return client;

  const clusterLabel = safeClusterLabel(env.MONGODB_URI);
  const effectiveUri = getEffectiveMongoUri(env.MONGODB_URI);

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    client = new MongoClient(effectiveUri, {
      serverApi: { version: '1', strict: false, deprecationErrors: true },
      connectTimeoutMS: 30000,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 30000,
      maxPoolSize: 25,
      minPoolSize: 2,
      maxIdleTimeMS: 60000,
      retryWrites: true,
    });

    try {
      await client.connect();
      await client.db('admin').command({ ping: 1 });
      console.log(`[db] Connected successfully to: ${clusterLabel}`);
      return client;
    } catch (err) {
      console.error(`[db connection error attempt ${attempt}]:`, err.message);
      client = null;
      if (attempt >= maxRetries) {
  if (isProduction) {
    throw err;
  }

  console.log('[db] Switching to local in-memory database for development/testing.');
  useMemoryFallback = true;
  return null;
}
    }
  }
}

/**
 * getAdmissionDb()
 * Returns a handle to the admission database (phd_admission_system).
 * This handle is used ONLY for read operations.
 * Never call insert/update/delete/drop on the returned db handle.
 */
async function getAdmissionDb() {
  if (!useMemoryFallback) {
    try {
      const c = await connect();
      if (c) return c.db(env.ADMISSION_DB_NAME);
    } catch (err) {
  if (isProduction) {
    throw err;
  }
  useMemoryFallback = true;
}
  }
  return getMemoryAdmissionDb();
}

/**
 * getPoeRpDb()
 * Returns a handle to the POE-RP database (poe_rp_db).
 * This handle is used for POE-RP application data (scheduling, conduction, results).
 * It shares the same MongoClient as getAdmissionDb().
 */
async function getPoeRpDb() {
  if (!useMemoryFallback) {
    try {
      const c = await connect();
      if (c) return c.db(env.POERP_DB_NAME);
    } catch (err) {
  if (isProduction) {
    throw err;
  }
  useMemoryFallback = true;
}
  }
  return getMemoryPoeRpDb();
}

/**
 * getDisposableTestDb()
 * Returns a handle strictly to poe_rp_db_test_disposable.
 */
async function getDisposableTestDb() {
  if (!useMemoryFallback) {
    try {
      const c = await connect();
      if (c) return c.db('poe_rp_db_test_disposable');
    } catch (err) {
  if (isProduction) {
    throw err;
  }
  useMemoryFallback = true;
}
  }
  return getMemoryDisposableDb();
}

/**
 * disconnect()
 * Cleanly closes the MongoClient.
 * Called on process shutdown signals.
 */
async function disconnect() {
  if (client) {
    await client.close();
    client = null;
    console.log('[db] MongoDB connection closed.');
  }
}

module.exports = { connect, getAdmissionDb, getPoeRpDb, getDisposableTestDb, disconnect };
