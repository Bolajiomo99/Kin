// Home page: tap Kin to change its mood, play the videos, and show credit prices in the visitor's own money.
(function () {
  // Tap the fox in the garden and it does something new, like in the app.
  var moods = [
    { pose: 'happy', say: 'Good evening! Want me to read your new email?' },
    { pose: 'thinking', say: 'Hmm… you have a bill on Friday. Shall I remind you on Thursday?' },
    { pose: 'listening', say: 'I’m listening. Just say “Hey Kin”.' },
    { pose: 'sleepy', say: 'Zzz… five more minutes… okay, I’m up!' },
    { pose: 'flying', say: 'Wheee! Moon Flight later? I bet I can beat your score.' },
    { pose: 'sit', say: 'Day 23 together. That’s my favourite number.' }
  ];
  var fox = document.querySelector('[data-fox]');
  var bubble = document.querySelector('[data-bubble]');
  if (fox && bubble) {
    var i = 0;
    fox.addEventListener('click', function () {
      i = (i + 1) % moods.length;
      var m = moods[i];
      fox.querySelectorAll('img').forEach(function (img) {
        img.src = '/assets/garden/pet-' + m.pose + (img.classList.contains('night') ? '-night' : '') + '.webp';
      });
      bubble.style.opacity = 0;
      setTimeout(function () { bubble.textContent = m.say; bubble.style.opacity = 1; }, 150);
    });
  }

  // Videos load only when someone presses play.
  document.querySelectorAll('[data-video]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var v = document.createElement('video');
      v.src = btn.dataset.video;
      v.poster = btn.dataset.poster;
      v.controls = true;
      v.playsInline = true;
      v.preload = 'auto';
      var track = btn.dataset.track;
      if (track) {
        var t = document.createElement('track');
        t.kind = 'captions'; t.srclang = 'en'; t.label = 'English'; t.src = track; t.default = true;
        v.appendChild(t);
      }
      btn.replaceWith(v);
      v.play().catch(function () {});
    });
  });

  // Show credit prices in the visitor's own money, next to the naira price.
  var byRegion = { US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', CN: 'CNY', TW: 'TWD', HK: 'HKD', JP: 'JPY', KR: 'KRW', IN: 'INR',
    SA: 'SAR', AE: 'AED', EG: 'EGP', QA: 'QAR', KW: 'KWD', MA: 'MAD', GH: 'GHS', KE: 'KES', ZA: 'ZAR', SN: 'XOF', CI: 'XOF', CM: 'XAF',
    BR: 'BRL', PT: 'EUR', TR: 'TRY', RU: 'RUB', UA: 'UAH', KZ: 'KZT', KG: 'KGS', UZ: 'UZS', TM: 'TMT', AZ: 'AZN', VN: 'VND', MX: 'MXN',
    DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR', BE: 'EUR', AT: 'EUR', IE: 'EUR', FI: 'EUR', GR: 'EUR' };
  var force = new URLSearchParams(location.search).get('currency');
  var cur = force && /^[A-Za-z]{3}$/.test(force) ? force.toUpperCase() : null;
  if (!cur) {
    var tags = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var k = 0; k < tags.length && !cur; k++) {
      var m = /[-_]([A-Za-z]{2})\b/.exec(tags[k]);
      if (m) cur = byRegion[m[1].toUpperCase()] || null;
    }
  }
  if (!cur || cur === 'NGN') return;
  fetch('https://api.kinmi.me/credits/prices?currency=' + cur)
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (!j || !j.packs) return;
      var shown = false;
      j.packs.forEach(function (p) {
        var el = document.querySelector('[data-pack="' + p.id + '"] .local');
        if (!el || !p.local || p.local.currency === 'NGN') return;
        el.textContent = 'about ' + new Intl.NumberFormat('en', { style: 'currency', currency: p.local.currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: p.local.amount >= 100 ? 0 : 2 }).format(p.local.amount);
        el.hidden = false;
        shown = true;
      });
      var note = document.querySelector('.local-note');
      if (shown && note) note.hidden = false;
    })
    .catch(function () {});
})();
