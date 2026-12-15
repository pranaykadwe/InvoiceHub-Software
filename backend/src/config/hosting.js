export const viewerEmail = 'viewer@invoicehub.example';

// A demo session is possible only on a Preview with the isolated fixture role.
export function showcase(env = process.env) {
  if (env.VERCEL_ENV !== 'preview' || env.MIGRATION_PREVIEW !== 'true') return false;
  try { return new URL(env.DATABASE_URL).username.split('.')[0] === 'invoicehub_showcase'; }
  catch { return false; }
}

export const hosted = () => process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL_ENV);

export function hostedErrors(env = process.env) {
  const errors = [];
  const expectedRole = showcase(env) ? 'invoicehub_showcase' : env.MIGRATION_PREVIEW === 'true' ? 'invoicehub_preview' : 'invoicehub_api';
  try {
    const url = new URL(env.DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2 ||
        !url.password || url.username.split('.')[0] !== expectedRole || !/^invoicehub_(api|preview|showcase)(?:\.[a-z0-9]+)?$/.test(url.username) ||
        url.searchParams.get('sslmode') !== 'verify-full' ||
        [...url.searchParams].some(([key]) => key !== 'sslmode') ||
        url.searchParams.getAll('sslmode').length !== 1 || env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error();
  } catch {
    errors.push('DATABASE_URL must use the ' + expectedRole + ' login, a password, a database name and only ?sslmode=verify-full.');
  }
  if (env.DATABASE_CA_PEM && !env.DATABASE_CA_PEM.includes('BEGIN CERTIFICATE')) {
    errors.push('DATABASE_CA_PEM must be the public database CA certificate.');
  }
  const jwt = env.JWT_SECRET || '';
  if (jwt.trim().length < 32 || /change.?this|replace.?with|invoicehub_super_secret|password123/i.test(jwt)) {
    errors.push('JWT_SECRET must be a unique random secret of at least 32 characters.');
  }
  for (const value of (env.FRONTEND_URL || '').split(',')) {
    const origin = value.trim();
    try {
      const u = new URL(origin);
      if (u.protocol !== 'https:' || u.origin !== origin.replace(/\/$/, '') || u.username || u.password || origin.includes('*')) throw new Error();
    } catch {
      errors.push('FRONTEND_URL must list exact HTTPS origins without paths, credentials or wildcards.');
      break;
    }
  }
  if (env.NODE_ENV !== 'production') errors.push('NODE_ENV must be production on hosted deployments.');
  if (env.ALLOW_TEST_OTP && env.ALLOW_TEST_OTP !== 'false') errors.push('ALLOW_TEST_OTP must be disabled.');
  if (!['true', 'false'].includes(env.MIGRATION_PREVIEW)) errors.push('Explicitly set MIGRATION_PREVIEW to true or false.');
  if (env.VERCEL_ENV === 'preview' && env.MIGRATION_PREVIEW !== 'true') errors.push('Vercel previews must be read-only.');
  return errors;
}

export function accountEnabled(user) {
  return Boolean(user?.isActive) && !(hosted() && user.email?.toLowerCase() === 'admin@invoicehub.in');
}

// Keep a local checkout pointed at a remote database read-only by default.
export function readOnlyPreview() {
  if (process.env.MIGRATION_PREVIEW === 'true') return true;
  if (hosted() || process.env.MIGRATION_PREVIEW === 'false') return false;
  try {
    return !['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname);
  } catch { return true; }
}
