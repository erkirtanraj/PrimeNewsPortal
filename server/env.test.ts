import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnvironment } from './env.ts';

test('validateEnvironment succeeds in development with auto-generated ephemeral session secret', () => {
  const res = validateEnvironment({ NODE_ENV: 'development', PORT: '3000' });
  assert.equal(res.ok, true);
  assert.equal(res.config.isProd, false);
  assert.equal(res.config.port, 3000);
  assert.ok(res.config.sessionSecret.length >= 64);
});

test('validateEnvironment fails fast in production when mandatory secrets or HTTPS APP_URL are missing', () => {
  const res = validateEnvironment({
    NODE_ENV: 'production',
    PORT: '3000',
    APP_URL: 'http://localhost:3000',
    SESSION_SECRET: 'short',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('APP_URL')));
  assert.ok(res.errors.some((e) => e.includes('SESSION_SECRET')));
  assert.ok(res.errors.some((e) => e.includes('ADMIN_PASSCODE')));
});

test('validateEnvironment rejects placeholder secrets and non-HTTPS APP_URL in production', () => {
  const res = validateEnvironment({
    NODE_ENV: 'production',
    APP_URL: 'http://samacharsetu.in',
    SESSION_SECRET: 'replace_with_64_char_random_hex',
    ADMIN_PASSCODE: '1234567890',
    CRON_SECRET: 'short',
  });
  assert.equal(res.ok, false);
  assert.ok(res.errors.some((e) => e.includes('https://')));
  assert.ok(res.errors.some((e) => e.includes('SESSION_SECRET')));
  assert.ok(res.errors.some((e) => e.includes('CRON_SECRET')));
});

test('validateEnvironment passes in production when all mandatory values are securely configured', () => {
  const res = validateEnvironment({
    NODE_ENV: 'production',
    PORT: '8080',
    APP_URL: 'https://samacharsetu.in',
    SESSION_SECRET: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    ADMIN_PASSCODE: 'EditorialProdPass#2026',
    CRON_SECRET: 'cron_secret_token_9876543210',
    CORS_ORIGINS: 'https://www.samacharsetu.in',
    DATA_DIR: '/tmp/samacharsetu-test-data',
  });
  assert.equal(res.ok, true, `Unexpected errors: ${res.errors.join('; ')}`);
  assert.equal(res.config.port, 8080);
  assert.equal(res.config.appUrl, 'https://samacharsetu.in');
  assert.ok(res.config.corsOrigins.includes('https://samacharsetu.in'));
  assert.ok(res.config.corsOrigins.includes('https://www.samacharsetu.in'));
});

test('validateEnvironment allows omitting ADMIN_PASSCODE in production if persistent admin credentials already exist', () => {
  const res = validateEnvironment(
    {
      NODE_ENV: 'production',
      APP_URL: 'https://samacharsetu.in',
      SESSION_SECRET: 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2',
    },
    { hasPersistedAdmin: true }
  );
  assert.equal(res.ok, true);
});
