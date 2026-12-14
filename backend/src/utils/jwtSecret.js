/**
 * Returns JWT_SECRET from environment variables.
 * Falls back to a local development secret only when not running on Vercel or in production.
 */
export const getJwtSecret = () => {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.VERCEL || process.env.NODE_ENV === 'production' ||
      (process.env.DATABASE_URL && !['localhost','127.0.0.1','[::1]'].includes(new URL(process.env.DATABASE_URL).hostname))) {
    throw new Error('JWT_SECRET environment variable is required for hosted databases and production');
  }
  return 'invoicehub_super_secret_jwt_key_2026';
};
