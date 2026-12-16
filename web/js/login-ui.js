(function () {
  'use strict';

  var core = window.LoginCore;
  var auth = window.AIDemoAuth;

  var form = document.getElementById('login-form');
  var loginPanel = document.getElementById('login-panel');
  var successPanel = document.getElementById('success-panel');
  var accountInput = document.getElementById('account');
  var passwordInput = document.getElementById('password');
  var accountError = document.getElementById('account-error');
  var passwordError = document.getElementById('password-error');
  var formStatus = document.getElementById('form-status');
  var loginButton = document.getElementById('login-button');
  var loginButtonLabel = document.getElementById('login-button-label');
  var togglePasswordButton = document.getElementById('toggle-password');
  var togglePasswordText = document.getElementById('toggle-password-text');
  var backToLoginButton = document.getElementById('back-to-login');
  var successTitle = document.getElementById('success-title');
  var noscriptTip = document.getElementById('noscript-tip');

  if (!form || !accountInput || !passwordInput || !loginButton) {
    return;
  }

  if (noscriptTip) {
    noscriptTip.hidden = true;
  }

  if (!core || typeof core.createLoginFlow !== 'function') {
    showFormStatus(
      (core && core.FAILURE_MESSAGE) || '账号或密码不正确，请稍后重试',
      'error'
    );
    loginButton.disabled = true;
    return;
  }

  var loginHandler = typeof auth === 'function'
    ? auth
    : function () {
        return Promise.reject(new Error('login unavailable'));
      };

  var passwordVisible = false;
  var flow = core.createLoginFlow({ login: loginHandler });

  flow.subscribe(function (state) {
    renderSubmitting(state === 'submitting');
  });

  function renderSubmitting(isSubmitting) {
    loginButton.disabled = isSubmitting;
    form.setAttribute('aria-busy', isSubmitting ? 'true' : 'false');
    loginButton.setAttribute('aria-busy', isSubmitting ? 'true' : 'false');
    loginButtonLabel.textContent = isSubmitting ? '登录中…' : '登录';
  }

  function setFieldError(field, message) {
    var input = field === 'account' ? accountInput : passwordInput;
    var errorElement = field === 'account' ? accountError : passwordError;
    if (!input || !errorElement) {
      return;
    }

    if (message) {
      errorElement.textContent = message;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', errorElement.id);
    } else {
      errorElement.textContent = '';
      input.removeAttribute('aria-invalid');
      input.removeAttribute('aria-describedby');
    }
  }

  function clearFieldErrors() {
    setFieldError('account', '');
    setFieldError('password', '');
  }

  function showFormStatus(message, kind) {
    if (!formStatus) {
      return;
    }
    formStatus.textContent = message;
    formStatus.className = 'form-status ' + (kind === 'error' ? 'is-error' : 'is-success');
    formStatus.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  }

  function clearFormStatus() {
    if (!formStatus) {
      return;
    }
    formStatus.textContent = '';
    formStatus.className = 'form-status';
    formStatus.setAttribute('role', 'status');
  }

  function setPasswordVisible(visible) {
    passwordVisible = visible;
    passwordInput.type = visible ? 'text' : 'password';
    togglePasswordButton.setAttribute('aria-pressed', visible ? 'true' : 'false');
    togglePasswordButton.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
    if (togglePasswordText) {
      togglePasswordText.textContent = visible ? '隐藏' : '显示';
    }
  }

  function validateField(field) {
    var result = core.validateCredentials({
      account: accountInput.value,
      password: passwordInput.value
    });
    var message = result.errors[field] || '';
    setFieldError(field, message);
    return !message;
  }

  function handleFieldInput(field) {
    var input = field === 'account' ? accountInput : passwordInput;
    if (input.getAttribute('aria-invalid') === 'true') {
      validateField(field);
    }
    if (formStatus && formStatus.textContent !== '') {
      clearFormStatus();
    }
  }

  function focusFirstInvalidField(errors) {
    if (errors.account) {
      accountInput.focus();
    } else if (errors.password) {
      passwordInput.focus();
    }
  }

  function showSuccess() {
    clearFormStatus();
    clearFieldErrors();
    accountInput.value = '';
    passwordInput.value = '';
    setPasswordVisible(false);
    renderSubmitting(false);
    loginPanel.hidden = true;
    successPanel.hidden = false;
    if (successTitle && typeof successTitle.focus === 'function') {
      successTitle.focus();
    }
  }

  function showFailure(message) {
    passwordInput.value = '';
    setPasswordVisible(false);
    showFormStatus(message, 'error');
  }

  function resetToLogin() {
    flow.reset();
    clearFieldErrors();
    clearFormStatus();
    accountInput.value = '';
    passwordInput.value = '';
    setPasswordVisible(false);
    renderSubmitting(false);
    successPanel.hidden = true;
    loginPanel.hidden = false;
    accountInput.focus();
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    if (flow.getState() === 'submitting') {
      return;
    }

    clearFormStatus();
    clearFieldErrors();
    flow.submit({
      account: accountInput.value,
      password: passwordInput.value
    }).then(function (result) {
      if (result.type === 'validation_error') {
        setFieldError('account', result.errors.account || '');
        setFieldError('password', result.errors.password || '');
        focusFirstInvalidField(result.errors);
        return;
      }
      if (result.type === 'success') {
        showSuccess();
        return;
      }
      if (result.type === 'failure') {
        showFailure(result.message);
      }
    });
  });

  accountInput.addEventListener('input', function () {
    handleFieldInput('account');
  });
  passwordInput.addEventListener('input', function () {
    handleFieldInput('password');
  });

  accountInput.addEventListener('blur', function () {
    if (accountInput.getAttribute('aria-invalid') === 'true') {
      validateField('account');
    }
  });
  passwordInput.addEventListener('blur', function () {
    if (passwordInput.getAttribute('aria-invalid') === 'true') {
      validateField('password');
    }
  });

  togglePasswordButton.addEventListener('click', function (event) {
    event.preventDefault();
    setPasswordVisible(!passwordVisible);
  });

  backToLoginButton.addEventListener('click', function () {
    resetToLogin();
  });

  setPasswordVisible(false);
  renderSubmitting(false);
})();
