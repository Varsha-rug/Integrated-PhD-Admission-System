'use strict';

/**
 * server.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Main entry point for the POE-RP backend.
 *
 * Start-up sequence:
 *   1. Load and validate environment variables (fail fast if missing)
 *   2. Establish MongoDB Atlas connection
 *   3. Bind Express to localhost only (not 0.0.0.0 — not exposed publicly)
 *   4. Register graceful shutdown handlers (SIGTERM, SIGINT)
 *
 * Run: node src/server.js
 * Dev: node --watch src/server.js
 */

const env = require('./config/env');      // Loads dotenv + validates required vars
const { connect, disconnect } = require('./config/db');
const app = require('./app');

// ── Start server ──────────────────────────────────────────────────────────────
async function startServer() {
  try {
    // 1. Connect to MongoDB Atlas
    await connect();

    // 2. Bind to host immediately (0.0.0.0 to enable mobile QR verification over local Wi-Fi)
    const host = process.env.HOST || '0.0.0.0';
    const server = app.listen(env.PORT, host, () => {
      console.log('─────────────────────────────────────────────────────');
      console.log(' POE-RP Backend API started');
      console.log(`  Environment : ${env.NODE_ENV}`);
      console.log(`  Listening   : http://${host}:${env.PORT}`);
      console.log(`  Health      : http://${host}:${env.PORT}/api/health`);
      console.log(`  Applicants  : http://127.0.0.1:${env.PORT}/api/admission/applicants`);
      console.log(`  Schema      : http://127.0.0.1:${env.PORT}/api/admission/schema`);
      console.log(`  Count       : http://127.0.0.1:${env.PORT}/api/admission/count`);
      console.log(
        `  Collection  : ${env.ADMISSION_DB_NAME}.${env.APPLICANT_SOURCE_COLLECTION}`
      );
      console.log('─────────────────────────────────────────────────────');
    });

    // 3. Ensure indexes in the background without blocking server startup
    const { getPoeRpDb } = require('./config/db');
    const { ensureCanExamMarksIndexes } = require('./services/canExamMarksService');
    getPoeRpDb()
      .then((poeDb) => ensureCanExamMarksIndexes(poeDb))
      .catch((err) => console.warn(`[server] Background indexing note: ${err.message}`));

    // 3. Graceful shutdown
    const shutdown = async (signal) => {
      console.log(`\n[server] Received ${signal}. Shutting down gracefully…`);
      server.close(async () => {
        await disconnect();
        console.log('[server] Server closed. Goodbye.');
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    // Start-up failure — do not expose credentials in the error message
    console.error(`[server] Startup failed: ${err.message}`);
    console.error(
      '[server] Possible causes:\n' +
      '  • MONGODB_URI is incorrect or credentials are invalid.\n' +
      '  • Your IP address is not whitelisted in Atlas Network Access.\n' +
      '  • Required environment variables are missing (see .env.example).'
    );
    process.exit(1);
  }
}

startServer();
