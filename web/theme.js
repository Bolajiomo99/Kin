// Day, night or match the phone. The choice is remembered on this browser.
// "Match my phone" follows the phone live, so Kin's garden turns to night when the phone does.
(function () {
  var root = document.documentElement;
  var buttons = document.querySelectorAll('.theme [data-set]');
  var media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;

  function saved() {
    try { return localStorage.getItem('kin-theme') || 'system'; } catch (e) { return 'system'; }
  }

  function apply(mode) {
    var look = mode === 'system' ? (media && media.matches ? 'light' : 'dark') : mode;
    root.dataset.theme = look;
    root.dataset.mode = mode;
    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.set === mode)); });
    document.dispatchEvent(new CustomEvent('kin-theme', { detail: look }));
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

  if (media) {
    var follow = function () { if (saved() === 'system') apply('system'); };
    if (media.addEventListener) media.addEventListener('change', follow); else if (media.addListener) media.addListener(follow);
  }

  apply(saved());

  // Phone menu.
  var menu = document.querySelector('.menu-btn');
  var drawer = document.getElementById('drawer');
  if (menu && drawer) {
    menu.addEventListener('click', function () {
      var open = drawer.hidden;
      drawer.hidden = !open;
      menu.setAttribute('aria-expanded', String(open));
    });
    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) { drawer.hidden = true; menu.setAttribute('aria-expanded', 'false'); }
    });
  }
})();
