import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
const run = env => spawnSync(process.execPath,['src/scripts/checkConfig.js'],{encoding:'utf8',env:{ PATH:process.env.PATH, DOTENV_CONFIG_PATH:'nonexistent-test-env', ...env }});
test('deployment preflight rejects unsafe configuration without printing secrets',()=>{
  const secret='replace-with-a-secret-value-that-should-not-be-printed';
  const result=run({ NODE_ENV:'production', DATABASE_URL:'postgresql://user:private-password@example.com/db',JWT_SECRET:secret,FRONTEND_URL:'*',ALLOW_TEST_OTP:'true'});
  assert.equal(result.status,1); assert.match(result.stderr,/JWT_SECRET/);assert.match(result.stderr,/FRONTEND_URL/);assert.match(result.stderr,/ALLOW_TEST_OTP/);
  assert.ok(!result.stderr.includes(secret));assert.ok(!result.stderr.includes('private-password'));
});
test('valid-looking hosted config passes offline format check',()=>{
  const result=run({NODE_ENV:'production',DATABASE_URL:'postgresql://invoicehub_preview:password@db.example.test/db?sslmode=verify-full',MIGRATION_PREVIEW:'true',JWT_SECRET:'ThisIsAUniqueLongRandomLookingExampleOnly',FRONTEND_URL:'https://app.example.test'});
  assert.equal(result.status,0,result.stderr); assert.match(result.stdout,/does not|require separate verification/);
});

test('hosted checks reject admin URLs, weak TLS, wildcard origins and writable previews', () => {
  const base = {NODE_ENV:'production',VERCEL_ENV:'preview',JWT_SECRET:'ThisIsAUniqueLongRandomLookingExampleOnly',
    FRONTEND_URL:'https://app.example.test',MIGRATION_PREVIEW:'true',
    DATABASE_URL:'postgresql://invoicehub_preview:password@db.example.test/db?sslmode=verify-full'};
  assert.equal(run(base).status,0);
  assert.equal(run({...base,VERCEL_ENV:'production',MIGRATION_PREVIEW:'false', DATABASE_URL:base.DATABASE_URL.replace('invoicehub_preview','invoicehub_api')}).status,0);
  for (const change of [{DATABASE_URL:base.DATABASE_URL.replace('invoicehub_preview','invoicehub_api')},
    {DATABASE_URL:base.DATABASE_URL.replace('invoicehub_preview','postgres')},
    {DATABASE_URL:base.DATABASE_URL.replace('verify-full','require')},
    {FRONTEND_URL:'https://*.example.test'}, {MIGRATION_PREVIEW:'false'}]) {
    assert.equal(run({...base,...change}).status,1);
  }
});
