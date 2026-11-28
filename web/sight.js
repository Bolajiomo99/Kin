// Kin Sight page: text size, high contrast and "read this page to me". Choices are remembered on this browser.
(function () {
  var root = document.documentElement;
  var body = document.body;
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }

  var sizes = document.querySelectorAll('[data-size]');
  function size(v) {
    var m = document.getElementById('main'); if (m) m.style.zoom = v === '1' ? '' : v;
    sizes.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.size === v)); });
  }
  sizes.forEach(function (b) { b.addEventListener('click', function () { size(b.dataset.size); set('kin-ease', b.dataset.size === '1' ? null : b.dataset.size); }); });
  size(get('kin-ease') || '1');

  var hc = document.querySelector('[data-contrast]');
  function contrast(on) { root.classList.toggle('hc', on); hc.setAttribute('aria-pressed', String(on)); }
  hc.addEventListener('click', function () { var on = !root.classList.contains('hc'); contrast(on); set('kin-hc', on ? '1' : null); });
  contrast(get('kin-hc') === '1');

  // Read the page aloud with the browser's own voice, section by section.
  var read = document.querySelector('[data-read]');
  if (!('speechSynthesis' in window) || !read) return;
  read.hidden = false;
  var label = read.querySelector('[data-read-label]');
  var reading = false;
  function stop() { speechSynthesis.cancel(); reading = false; read.setAttribute('aria-pressed', 'false'); label.textContent = 'Read this page to me'; }
  read.addEventListener('click', function () {
    if (reading) return stop();
    var parts = [];
    document.querySelectorAll('main h1, main h2, main h3, main .lead, main .sub, main .how div, main .tile p, main .steps span, main .list span, main .game p, main .anyphone p, main .faq summary, main .faq p').forEach(function (el) {
      if (el.offsetParent !== null || el.closest('details')) parts.push(el.textContent.trim());
    });
    reading = true; read.setAttribute('aria-pressed', 'true'); label.textContent = 'Stop reading';
    parts.forEach(function (text, i) {
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-NG';
      if (i === parts.length - 1) u.onend = stop;
      speechSynthesis.speak(u);
    });
  });
  window.addEventListener('pagehide', stop);

  // "Watch 1 minute" scrolls to the video and starts it.
  document.querySelectorAll('a[href="#video"]').forEach(function (a) {
    a.addEventListener('click', function () {
      var v = document.querySelector('#video video');
      if (v) setTimeout(function () { v.play().catch(function () {}); }, 400);
    });
  });
})();
