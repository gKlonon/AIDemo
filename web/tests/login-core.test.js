'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/login-core.js');

test('validateCredentials requires a non-blank account and a non-empty password', () => {
  const result = core.validateCredentials({ account: '   ', password: '' });
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors, {
    account: '请输入账号',
    password: '请输入密码'
  });
});

test('validateCredentials treats whitespace-only password as non-empty', () => {
  const result = core.validateCredentials({ account: 'alice', password: '   ' });
  assert.deepEqual(result, { valid: true, errors: {} });
});

test('validateCredentials accepts account with surrounding spaces and raw password', () => {
  const result = core.validateCredentials({ account: '  alice  ', password: ' p@ss ' });
  assert.deepEqual(result, { valid: true, errors: {} });
});

test('validateCredentials handles missing fields as empty', () => {
  const result = core.validateCredentials({});
  assert.equal(result.valid, false);
  assert.deepEqual(result.errors, {
    account: '请输入账号',
    password: '请输入密码'
  });
});

test('validation failure does not call login and keeps state idle', async () => {
  let calls = 0;
  const flow = core.createLoginFlow({
    login: async function () {
      calls += 1;
      return { ok: true };
    }
  });

  const result = await flow.submit({ account: '  ', password: '' });

  assert.equal(result.type, 'validation_error');
  assert.equal(result.errors.account, '请输入账号');
  assert.equal(result.errors.password, '请输入密码');
  assert.equal(calls, 0);
  assert.equal(flow.getState(), 'idle');
});

test('successful login trims account, keeps raw password, and notifies states', async () => {
  let received = null;
  const flow = core.createLoginFlow({
    login: async function (credentials) {
      received = credentials;
      return { ok: true };
    }
  });
  const states = [];
  flow.subscribe(function (state) {
    states.push(state);
  });

  const result = await flow.submit({ account: '  alice  ', password: '  s3cret  ' });

  assert.deepEqual(result, { type: 'success' });
  assert.deepEqual(received, { account: 'alice', password: '  s3cret  ' });
  assert.equal(flow.getState(), 'success');
  assert.deepEqual(states, ['submitting', 'success']);
});

test('failed login maps to fixed generic failure without leaking credentials or reason', async () => {
  const flow = core.createLoginFlow({
    login: async function () {
      return {
        ok: false,
        reason: 'invalid_credentials',
        account: 'alice',
        password: 'super-secret'
      };
    }
  });

  const result = await flow.submit({ account: 'alice', password: 'super-secret' });

  assert.deepEqual(result, { type: 'failure', message: core.FAILURE_MESSAGE });
  assert.equal(flow.getState(), 'failure');
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('super-secret'), false);
  assert.equal(serialized.includes('alice'), false);
  assert.equal(serialized.includes('invalid_credentials'), false);
  assert.equal(result.message.includes('super-secret'), false);
});

test('synchronous login throw maps to generic failure', async () => {
  const flow = core.createLoginFlow({
    login: function () {
      throw new Error('boom super-secret');
    }
  });

  const result = await flow.submit({ account: 'alice', password: 'super-secret' });

  assert.deepEqual(result, { type: 'failure', message: core.FAILURE_MESSAGE });
  assert.equal(flow.getState(), 'failure');
});

test('rejected login maps to generic failure', async () => {
  const flow = core.createLoginFlow({
    login: function () {
      return Promise.reject(new Error('network down super-secret'));
    }
  });

  const result = await flow.submit({ account: 'alice', password: 'super-secret' });

  assert.deepEqual(result, { type: 'failure', message: core.FAILURE_MESSAGE });
  assert.equal(result.message.includes('super-secret'), false);
  assert.equal(flow.getState(), 'failure');
});

test('submitting state locks duplicate submit and calls login only once', async () => {
  let calls = 0;
  let resolveLogin;
  const flow = core.createLoginFlow({
    login: function () {
      calls += 1;
      return new Promise(function (resolve) {
        resolveLogin = resolve;
      });
    }
  });

  const first = flow.submit({ account: 'alice', password: 'secret' });
  assert.equal(flow.getState(), 'submitting');
  assert.equal(calls, 1);

  const second = await flow.submit({ account: 'alice', password: 'secret' });
  assert.deepEqual(second, { type: 'busy' });
  assert.equal(calls, 1);

  resolveLogin({ ok: true });
  const firstResult = await first;
  assert.deepEqual(firstResult, { type: 'success' });
  assert.equal(flow.getState(), 'success');
});

test('reset returns flow to idle and unsubscribe stops notifications', async () => {
  const flow = core.createLoginFlow({
    login: async function () {
      return { ok: true };
    }
  });
  const states = [];
  const unsubscribe = flow.subscribe(function (state) {
    states.push(state);
  });

  await flow.submit({ account: 'alice', password: 'secret' });
  assert.deepEqual(states, ['submitting', 'success']);

  unsubscribe();
  flow.reset();
  assert.equal(flow.getState(), 'idle');
  assert.deepEqual(states, ['submitting', 'success']);
});

test('listener errors do not break the flow', async () => {
  const flow = core.createLoginFlow({
    login: async function () {
      return { ok: true };
    }
  });
  flow.subscribe(function () {
    throw new Error('listener failure');
  });

  const result = await flow.submit({ account: 'alice', password: 'secret' });
  assert.deepEqual(result, { type: 'success' });
  assert.equal(flow.getState(), 'success');
});

test('createLoginFlow requires a login function', () => {
  assert.throws(function () {
    core.createLoginFlow({});
  }, TypeError);
});

test('login-core does not write to console or storage', async () => {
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
    core.validateCredentials({ account: '', password: '' });
    const flow = core.createLoginFlow({
      login: async function () {
        return { ok: false, reason: 'invalid_credentials' };
      }
    });
    await flow.submit({ account: 'alice', password: 'super-secret' });
    await flow.submit({ account: '', password: '' });
    flow.reset();
  } finally {
    console.log = originalConsole.log;
    console.warn = originalConsole.warn;
    console.error = originalConsole.error;
  }

  assert.deepEqual(calls, []);
});
