// Light, dark or match the device. The choice is remembered on this browser.
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('.theme [data-set]');

  function saved() {
    try { return localStorage.getItem('kin-theme') || 'system'; } catch (e) { return 'system'; }
  }

  function apply(mode) {
    if (mode === 'light' || mode === 'dark') root.dataset.theme = mode;
    else delete root.dataset.theme;
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.set === mode)); });
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      var mode = b.dataset.set;
      try {
        if (mode === 'system') localStorage.removeItem('kin-theme');
        else localStorage.setItem('kin-theme', mode);
      } catch (e) {}
      apply(mode);
    });
  });

  apply(saved());
})();
