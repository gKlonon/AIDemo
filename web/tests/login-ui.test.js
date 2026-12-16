'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const core = require('../js/login-core.js');
const adapter = require('../js/auth-adapter.js');

const WEB_DIR = path.join(__dirname, '..');
const UI_SOURCE = fs.readFileSync(path.join(WEB_DIR, 'js', 'login-ui.js'), 'utf8');
const INDEX_SOURCE = fs.readFileSync(path.join(WEB_DIR, 'index.html'), 'utf8');
const CSS_SOURCE = fs.readFileSync(path.join(WEB_DIR, 'styles', 'login.css'), 'utf8');

function makeEvent(type) {
  return {
    type: type,
    defaultPrevented: false,
    preventDefault: function () {
      this.defaultPrevented = true;
    }
  };
}

function tick(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, typeof ms === 'number' ? ms : 20);
  });
}

class FakeElement {
  constructor(id, ownerDocument, options) {
    const opts = options || {};
    this.id = id;
    this.ownerDocument = ownerDocument;
    this.attributes = new Map();
    this.listeners = new Map();
    this.textContent = '';
    this.value = '';
    this.type = opts.type || '';
    this.hidden = Boolean(opts.hidden);
    this.disabled = Boolean(opts.disabled);
    this.className = '';
  }

  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }

  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }

  removeAttribute(name) {
    this.attributes.delete(name);
  }

  addEventListener(type, handler) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type).push(handler);
  }

  dispatchEvent(event) {
    const evt = event || makeEvent('');
    evt.target = this;
    evt.currentTarget = this;
    if (typeof evt.preventDefault !== 'function') {
      evt.preventDefault = function () {
        this.defaultPrevented = true;
      };
    }
    const handlers = this.listeners.get(evt.type) || [];
    for (const handler of handlers.slice()) {
      handler.call(this, evt);
    }
    return !evt.defaultPrevented;
  }

  focus() {
    this.ownerDocument.activeElement = this;
  }

  blur() {
    if (this.ownerDocument.activeElement === this) {
      this.ownerDocument.activeElement = null;
    }
  }
}

function createPage(options) {
  const opts = options || {};
  const document = {
    activeElement: null,
    elements: new Map(),
    getElementById: function (id) {
      return this.elements.get(id) || null;
    }
  };

  function element(id, extra) {
    const node = new FakeElement(id, document, extra);
    document.elements.set(id, node);
    return node;
  }

  const form = element('login-form');
  const loginPanel = element('login-panel');
  const successPanel = element('success-panel', { hidden: true });
  const account = element('account', { type: 'text' });
  const password = element('password', { type: 'password' });
  const accountError = element('account-error');
  const passwordError = element('password-error');
  const formStatus = element('form-status');
  formStatus.setAttribute('role', 'status');
  const loginButton = element('login-button');
  const loginButtonLabel = element('login-button-label');
  loginButtonLabel.textContent = '登录';
  const togglePasswordButton = element('toggle-password', { type: 'button' });
  togglePasswordButton.setAttribute('aria-pressed', 'false');
  togglePasswordButton.setAttribute('aria-label', '显示密码');
  const togglePasswordText = element('toggle-password-text');
  togglePasswordText.textContent = '显示';
  const backToLoginButton = element('back-to-login', { type: 'button' });
  const successTitle = element('success-title');
  const noscriptTip = element('noscript-tip');

  const calls = [];
  let sandbox;

  if (opts.browserSearch !== undefined) {
    sandbox = {
      location: { search: opts.browserSearch },
      URLSearchParams: URLSearchParams,
      document: document,
      console: console,
      setTimeout: setTimeout,
      clearTimeout: clearTimeout
    };
    sandbox.window = sandbox;
    vm.createContext(sandbox);
    for (const script of ['login-core.js', 'auth-adapter.js', 'login-ui.js']) {
      vm.runInContext(
        fs.readFileSync(path.join(WEB_DIR, 'js', script), 'utf8'),
        sandbox,
        { filename: script }
      );
    }
  } else {
    const demoLogin = adapter.createDemoAuth({
      mode: opts.mode || 'success',
      delayMs: 0
    });
    const auth = opts.auth === undefined
      ? function (credentials) {
          calls.push({ account: credentials.account, password: credentials.password });
          return demoLogin(credentials);
        }
      : opts.auth;
    sandbox = {
      window: {
        LoginCore: opts.core === undefined ? core : opts.core,
        AIDemoAuth: auth
      },
      document: document,
      URLSearchParams: URLSearchParams,
      console: console,
      setTimeout: setTimeout,
      clearTimeout: clearTimeout
    };
    vm.createContext(sandbox);
    vm.runInContext(UI_SOURCE, sandbox, { filename: 'login-ui.js' });
  }

  return {
    document: document,
    form: form,
    loginPanel: loginPanel,
    successPanel: successPanel,
    account: account,
    password: password,
    accountError: accountError,
    passwordError: passwordError,
    formStatus: formStatus,
    loginButton: loginButton,
    loginButtonLabel: loginButtonLabel,
    togglePasswordButton: togglePasswordButton,
    togglePasswordText: togglePasswordText,
    backToLoginButton: backToLoginButton,
    successTitle: successTitle,
    noscriptTip: noscriptTip,
    calls: calls
  };
}

function submitForm(page) {
  page.form.dispatchEvent(makeEvent('submit'));
}

function tagForId(id) {
  const match = INDEX_SOURCE.match(new RegExp('<[^>]*\\bid="' + id + '"[^>]*>'));
  return match ? match[0] : '';
}

test('static page contract keeps POST fallback, live regions and local assets', () => {
  const formTag = tagForId('login-form');
  assert.match(formTag, /\bmethod="post"/);

  for (const id of ['account-error', 'password-error', 'form-status']) {
    const tag = tagForId(id);
    assert.ok(tag.length > 0, 'missing element #' + id);
    assert.equal(/\bhidden\b/.test(tag), false, '#' + id + ' should not start hidden');
  }

  assert.match(INDEX_SOURCE, /<label for="account">/);
  assert.match(INDEX_SOURCE, /<label for="password">/);
  assert.equal(/https?:\/\//.test(INDEX_SOURCE), false);

  assert.match(CSS_SOURCE, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(CSS_SOURCE, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(CSS_SOURCE, /:focus-visible/);
  assert.equal(/min-width:\s*320px/.test(CSS_SOURCE), false);
});

test('initial UI state starts masked, ready and with no error text', () => {
  const page = createPage();

  assert.equal(page.password.type, 'password');
  assert.equal(page.togglePasswordButton.getAttribute('aria-pressed'), 'false');
  assert.equal(page.togglePasswordButton.getAttribute('aria-label'), '显示密码');
  assert.equal(page.togglePasswordText.textContent, '显示');
  assert.equal(page.loginButton.disabled, false);
  assert.equal(page.loginButtonLabel.textContent, '登录');
  assert.equal(page.noscriptTip.hidden, true);
  assert.equal(page.successPanel.hidden, true);
  assert.equal(page.loginPanel.hidden, false);
  assert.equal(page.accountError.textContent, '');
  assert.equal(page.passwordError.textContent, '');
  assert.equal(page.formStatus.textContent, '');
});

test('empty submit shows both errors, focuses account and never calls login', async () => {
  const page = createPage();
  submitForm(page);
  await tick();

  assert.equal(page.calls.length, 0);
  assert.equal(page.accountError.textContent, '请输入账号');
  assert.equal(page.passwordError.textContent, '请输入密码');
  assert.equal(page.account.getAttribute('aria-invalid'), 'true');
  assert.equal(page.account.getAttribute('aria-describedby'), 'account-error');
  assert.equal(page.password.getAttribute('aria-invalid'), 'true');
  assert.equal(page.password.getAttribute('aria-describedby'), 'password-error');
  assert.equal(page.document.activeElement, page.account);
  assert.equal(page.loginButton.disabled, false);
  assert.equal(page.loginButtonLabel.textContent, '登录');
  assert.equal(page.form.getAttribute('aria-busy'), 'false');
});

test('whitespace-only account is rejected as required and does not submit', async () => {
  const page = createPage();
  page.account.value = '   ';
  page.password.value = '';
  submitForm(page);
  await tick();

  assert.equal(page.calls.length, 0);
  assert.equal(page.accountError.textContent, '请输入账号');
  assert.equal(page.passwordError.textContent, '请输入密码');
  assert.equal(page.loginButton.disabled, false);
});

test('password visibility toggle syncs type, aria name and state both ways', () => {
  const page = createPage();

  page.togglePasswordButton.dispatchEvent(makeEvent('click'));
  assert.equal(page.password.type, 'text');
  assert.equal(page.togglePasswordButton.getAttribute('aria-pressed'), 'true');
  assert.equal(page.togglePasswordButton.getAttribute('aria-label'), '隐藏密码');
  assert.equal(page.togglePasswordText.textContent, '隐藏');

  page.togglePasswordButton.dispatchEvent(makeEvent('click'));
  assert.equal(page.password.type, 'password');
  assert.equal(page.togglePasswordButton.getAttribute('aria-pressed'), 'false');
  assert.equal(page.togglePasswordButton.getAttribute('aria-label'), '显示密码');
  assert.equal(page.togglePasswordText.textContent, '显示');
});

test('submitting locks duplicate submit and shows success panel on success', async () => {
  const page = createPage({ mode: 'success' });
  page.account.value = '  alice  ';
  page.password.value = ' s3cret ';
  submitForm(page);

  assert.equal(page.loginButton.disabled, true);
  assert.equal(page.loginButton.getAttribute('aria-busy'), 'true');
  assert.equal(page.form.getAttribute('aria-busy'), 'true');
  assert.equal(page.loginButtonLabel.textContent, '登录中…');
  assert.equal(page.calls.length, 1);
  assert.deepEqual(page.calls[0], { account: 'alice', password: ' s3cret ' });

  submitForm(page);
  submitForm(page);
  await tick(30);

  assert.equal(page.calls.length, 1);
  assert.equal(page.loginButton.disabled, false);
  assert.equal(page.loginButtonLabel.textContent, '登录');
  assert.equal(page.loginPanel.hidden, true);
  assert.equal(page.successPanel.hidden, false);
  assert.equal(page.document.activeElement, page.successTitle);
  assert.equal(page.formStatus.textContent, '');
  assert.equal(page.accountError.textContent, '');
  assert.equal(page.passwordError.textContent, '');
});

test('failure shows generic message, clears password, keeps account and restores button', async () => {
  const page = createPage({ mode: 'fail' });
  page.account.value = 'alice';
  page.password.value = 'super-secret';
  submitForm(page);

  assert.equal(page.loginButton.disabled, true);
  await tick(30);

  assert.equal(page.calls.length, 1);
  assert.equal(page.account.value, 'alice');
  assert.equal(page.password.value, '');
  assert.equal(page.password.type, 'password');
  assert.equal(page.togglePasswordButton.getAttribute('aria-pressed'), 'false');
  assert.equal(page.loginButton.disabled, false);
  assert.equal(page.loginButtonLabel.textContent, '登录');
  assert.equal(page.form.getAttribute('aria-busy'), 'false');
  assert.equal(page.formStatus.textContent, core.FAILURE_MESSAGE);
  assert.equal(page.formStatus.className, 'form-status is-error');
  assert.equal(page.formStatus.getAttribute('role'), 'alert');
  assert.equal(page.formStatus.textContent.includes('super-secret'), false);
  assert.equal(page.formStatus.textContent.includes('invalid_credentials'), false);
  assert.equal(page.loginPanel.hidden, false);
  assert.equal(page.successPanel.hidden, true);
});

test('adapter exception maps to the same generic failure without internal details', async () => {
  const page = createPage({ mode: 'error' });
  page.account.value = 'alice';
  page.password.value = 'super-secret';
  submitForm(page);
  await tick(30);

  assert.equal(page.formStatus.textContent, core.FAILURE_MESSAGE);
  assert.equal(page.formStatus.className, 'form-status is-error');
  assert.equal(page.formStatus.textContent.includes('unavailable'), false);
  assert.equal(page.password.value, '');
  assert.equal(page.account.value, 'alice');
  assert.equal(page.loginButton.disabled, false);
});

test('editing a field clears or updates only that field error', async () => {
  const page = createPage();
  submitForm(page);
  await tick();
  assert.equal(page.accountError.textContent, '请输入账号');
  assert.equal(page.passwordError.textContent, '请输入密码');

  page.account.value = 'alice';
  page.account.dispatchEvent(makeEvent('input'));
  assert.equal(page.accountError.textContent, '');
  assert.equal(page.account.getAttribute('aria-invalid'), null);
  assert.equal(page.account.getAttribute('aria-describedby'), null);
  assert.equal(page.passwordError.textContent, '请输入密码');

  page.password.value = 'secret';
  page.password.dispatchEvent(makeEvent('input'));
  assert.equal(page.passwordError.textContent, '');
  assert.equal(page.password.getAttribute('aria-invalid'), null);
  assert.equal(page.password.getAttribute('aria-describedby'), null);
});

test('back to login resets form, errors, password mask and focus', async () => {
  const page = createPage({ mode: 'success' });
  page.account.value = 'alice';
  page.password.value = 'secret';
  submitForm(page);
  await tick(30);
  assert.equal(page.successPanel.hidden, false);

  page.backToLoginButton.dispatchEvent(makeEvent('click'));

  assert.equal(page.successPanel.hidden, true);
  assert.equal(page.loginPanel.hidden, false);
  assert.equal(page.account.value, '');
  assert.equal(page.password.value, '');
  assert.equal(page.password.type, 'password');
  assert.equal(page.togglePasswordButton.getAttribute('aria-pressed'), 'false');
  assert.equal(page.accountError.textContent, '');
  assert.equal(page.passwordError.textContent, '');
  assert.equal(page.formStatus.textContent, '');
  assert.equal(page.document.activeElement, page.account);
});

test('missing auth adapter shows unified failure and keeps the form retryable', async () => {
  const page = createPage({ auth: null });
  page.account.value = 'alice';
  page.password.value = 'secret';
  submitForm(page);
  await tick(30);

  assert.equal(page.formStatus.textContent, core.FAILURE_MESSAGE);
  assert.equal(page.formStatus.className, 'form-status is-error');
  assert.equal(page.password.value, '');
  assert.equal(page.account.value, 'alice');
  assert.equal(page.loginButton.disabled, false);
});

test('missing core module shows generic failure and disables submit', () => {
  const page = createPage({ core: null });

  assert.equal(page.formStatus.textContent, '账号或密码不正确，请稍后重试');
  assert.equal(page.formStatus.className, 'form-status is-error');
  assert.equal(page.loginButton.disabled, true);
});

test('browser script chain loads in order and honors the demo query mode', async () => {
  const failPage = createPage({ browserSearch: '?demo=fail' });
  failPage.account.value = 'alice';
  failPage.password.value = 'secret';
  submitForm(failPage);
  await tick(600);

  assert.equal(failPage.formStatus.textContent, core.FAILURE_MESSAGE);
  assert.equal(failPage.password.value, '');
  assert.equal(failPage.account.value, 'alice');
  assert.equal(failPage.loginButton.disabled, false);

  const successPage = createPage({ browserSearch: '?demo=success' });
  successPage.account.value = 'alice';
  successPage.password.value = 'secret';
  submitForm(successPage);
  await tick(600);
  assert.equal(successPage.successPanel.hidden, false);
  assert.equal(successPage.loginPanel.hidden, true);
});
