// Operator-only provisioning of a separate synthetic demo. Never run at API startup.
import { randomBytes } from 'node:crypto';
import { open, realpath } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { database, closePostgres } from '../config/postgres.js';
import { installDemo, makeDemoCredentials } from './demo.js';

async function main() {
  if (process.argv.length !== 3 || process.argv[2] !== '--install-isolated-demo') {
    throw new Error('Pass --install-isolated-demo to create the isolated synthetic demo.');
  }
  const file = process.env.INVOICEHUB_DEMO_CREDENTIALS_FILE;
  if (!file || !isAbsolute(file)) throw new Error('Set INVOICEHUB_DEMO_CREDENTIALS_FILE to a new absolute path outside the repository.');
  const root = await realpath(fileURLToPath(new URL('../../../', import.meta.url)));
  const target = resolve(await realpath(dirname(file)), basename(file));
  const fromRoot = relative(root, target);
  if (!fromRoot.startsWith('..') || isAbsolute(fromRoot)) throw new Error('Credential file must be outside the repository.');
  const url = new URL(process.env.DATABASE_URL || '');
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.searchParams.get('sslmode') !== 'verify-full' || process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') {
    throw new Error('The operator DATABASE_URL must use TLS with sslmode=verify-full.');
  }
  const credentials = makeDemoCredentials();
  const runtimePassword = randomBytes(32).toString('hex');
  // Write before provisioning so a successful commit cannot leave inaccessible accounts.
  // Never overwrite existing credentials. Keep this file out of git and backups shared with others.
  const handle = await open(file, 'wx', 0o600);
  try {
    await handle.writeFile(JSON.stringify({
      notice: 'PRIVATE DEMONSTRATION SECRETS. The plan records are synthetic, not payments.',
      databaseRuntimeRole: 'invoicehub_demo_api', databaseRuntimePassword: runtimePassword,
      accounts: credentials.accounts, invitations: credentials.invites,
    }, null, 2) + '\n');
  } finally { await handle.close(); }
  const owner = await database().connect();
  try {
    const counts = await installDemo(owner, runtimePassword, credentials);
    console.log('Isolated demo installed. Credential file:', file);
    console.log('Synthetic records:', JSON.stringify(counts));
  } finally { owner.release(); await closePostgres(); }
}

main().catch(async err => {
  console.error('Demo installation failed:', err.message);
  console.error('If the credential file was written, keep it private. Check the database before retrying.');
  await closePostgres().catch(() => {});
  process.exitCode = 1;
});
