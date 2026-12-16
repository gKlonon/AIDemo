'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const adapter = require('../js/auth-adapter.js');

test('parseDemoMode supports success, fail, error and falls back to success', () => {
  assert.equal(adapter.parseDemoMode(''), 'success');
  assert.equal(adapter.parseDemoMode('?demo=success'), 'success');
  assert.equal(adapter.parseDemoMode('?demo=fail'), 'fail');
  assert.equal(adapter.parseDemoMode('?demo=error'), 'error');
  assert.equal(adapter.parseDemoMode('?demo=unexpected'), 'success');
  assert.equal(adapter.parseDemoMode('?foo=bar'), 'success');
});

test('default demo adapter resolves with success and ignores credentials', async () => {
  const login = adapter.createDemoAuth({ delayMs: 0 });
  const result = await login({ account: 'alice', password: 'super-secret' });

  assert.deepEqual(result, { ok: true });
  assert.equal(JSON.stringify(result).includes('super-secret'), false);
  assert.equal(JSON.stringify(result).includes('alice'), false);
});

test('fail mode resolves with invalid_credentials without credentials', async () => {
  const login = adapter.createDemoAuth({ mode: 'fail', delayMs: 0 });
  const result = await login({ account: 'alice', password: 'super-secret' });

  assert.deepEqual(result, { ok: false, reason: 'invalid_credentials' });
  assert.equal(JSON.stringify(result).includes('super-secret'), false);
});

test('error mode rejects without credentials or internal details leaking from input', async () => {
  const login = adapter.createDemoAuth({ mode: 'error', delayMs: 0 });
  let caught = null;
  try {
    await login({ account: 'alice', password: 'super-secret' });
  } catch (error) {
    caught = error;
  }

  assert.ok(caught instanceof Error);
  assert.equal(caught.message, 'demo unavailable');
  assert.equal(caught.message.includes('super-secret'), false);
  assert.equal(caught.message.includes('alice'), false);
});

test('demo adapter does not validate or require credentials', async () => {
  const login = adapter.createDemoAuth({ delayMs: 0 });
  const result = await login({ account: '', password: '' });
  assert.deepEqual(result, { ok: true });
});

test('demo adapter produces no console output for credential calls', async () => {
  const originalConsole = {
    log: console.log,
    warn: console.warn,
    error: console.error
  };
  const calls = [];
  console.log = function () {
    calls.push(['log'].concat(Array.prototype.slice.call(arguments)));
  };
  console.warn = function () {
    calls.push(['warn'].concat(Array.prototype.slice.call(arguments)));
  };
  console.error = function () {
    calls.push(['error'].concat(Array.prototype.slice.call(arguments)));
  };

  try {
    const successLogin = adapter.createDemoAuth({ delayMs: 0 });
    await successLogin({ account: 'alice', password: 'super-secret' });

    const failLogin = adapter.createDemoAuth({ mode: 'fail', delayMs: 0 });
    await failLogin({ account: 'alice', password: 'super-secret' });

    const errorLogin = adapter.createDemoAuth({ mode: 'error', delayMs: 0 });
    try {
      await errorLogin({ account: 'alice', password: 'super-secret' });
    } catch (error) {
      // Expected rejection for the error mode demo.
    }
  } finally {
    console.log = originalConsole.log;
    console.warn = originalConsole.warn;
    console.error = originalConsole.error;
  }

  assert.deepEqual(calls, []);
});

test('default delay constant is a positive number', () => {
  assert.equal(typeof adapter.DEFAULT_DELAY_MS, 'number');
  assert.ok(adapter.DEFAULT_DELAY_MS > 0);
});
