(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LoginCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var FAILURE_MESSAGE = '账号或密码不正确，请稍后重试';
  var VALIDATION_MESSAGES = {
    account: '请输入账号',
    password: '请输入密码'
  };

  function normalizeText(value) {
    return typeof value === 'string' ? value : '';
  }

  function validateCredentials(credentials) {
    var source = credentials || {};
    var account = normalizeText(source.account);
    var password = normalizeText(source.password);
    var errors = {};

    if (account.trim() === '') {
      errors.account = VALIDATION_MESSAGES.account;
    }
    if (password === '') {
      errors.password = VALIDATION_MESSAGES.password;
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors: errors
    };
  }

  function createLoginFlow(options) {
    var settings = options || {};
    var login = settings.login;
    if (typeof login !== 'function') {
      throw new TypeError('createLoginFlow requires a login function');
    }

    var state = 'idle';
    var listeners = [];

    function notify() {
      listeners.slice().forEach(function (listener) {
        try {
          listener(state);
        } catch (error) {
          // A faulty listener must not break the login flow.
        }
      });
    }

    function setState(next) {
      if (state === next) {
        return;
      }
      state = next;
      notify();
    }

    function getState() {
      return state;
    }

    function subscribe(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('listener must be a function');
      }
      listeners.push(listener);
      return function unsubscribe() {
        var index = listeners.indexOf(listener);
        if (index >= 0) {
          listeners.splice(index, 1);
        }
      };
    }

    function submit(credentials) {
      var source = credentials || {};
      var account = normalizeText(source.account);
      var password = normalizeText(source.password);

      var validation = validateCredentials({ account: account, password: password });
      if (!validation.valid) {
        return Promise.resolve({ type: 'validation_error', errors: validation.errors });
      }

      if (state === 'submitting') {
        return Promise.resolve({ type: 'busy' });
      }

      setState('submitting');

      var pending;
      try {
        pending = Promise.resolve(login({ account: account.trim(), password: password }));
      } catch (error) {
        pending = Promise.reject(error);
      }

      return pending.then(
        function (result) {
          if (result && result.ok === true) {
            setState('success');
            return { type: 'success' };
          }
          setState('failure');
          return { type: 'failure', message: FAILURE_MESSAGE };
        },
        function () {
          setState('failure');
          return { type: 'failure', message: FAILURE_MESSAGE };
        }
      );
    }

    function reset() {
      setState('idle');
    }

    return {
      getState: getState,
      subscribe: subscribe,
      submit: submit,
      reset: reset
    };
  }

  return {
    FAILURE_MESSAGE: FAILURE_MESSAGE,
    VALIDATION_MESSAGES: VALIDATION_MESSAGES,
    validateCredentials: validateCredentials,
    createLoginFlow: createLoginFlow
  };
});
