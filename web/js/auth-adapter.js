(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.AIDemoAuthModule = api;
    if (root.location) {
      root.AIDemoAuth = api.createDemoAuth({
        mode: api.parseDemoMode(root.location.search)
      });
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_DELAY_MS = 500;

  function parseDemoMode(search) {
    try {
      var params = new URLSearchParams(search || '');
      var value = params.get('demo');
      if (value === 'fail' || value === 'error') {
        return value;
      }
      return 'success';
    } catch (error) {
      return 'success';
    }
  }

  function createDemoAuth(options) {
    var settings = options || {};
    var mode = settings.mode === 'fail' || settings.mode === 'error' ? settings.mode : 'success';
    var delayMs = typeof settings.delayMs === 'number' && settings.delayMs >= 0
      ? settings.delayMs
      : DEFAULT_DELAY_MS;

    return function login() {
      // Demo placeholder: credentials are intentionally neither validated nor stored.
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (mode === 'error') {
            reject(new Error('demo unavailable'));
          } else if (mode === 'fail') {
            resolve({ ok: false, reason: 'invalid_credentials' });
          } else {
            resolve({ ok: true });
          }
        }, delayMs);
      });
    };
  }

  return {
    DEFAULT_DELAY_MS: DEFAULT_DELAY_MS,
    parseDemoMode: parseDemoMode,
    createDemoAuth: createDemoAuth
  };
});
