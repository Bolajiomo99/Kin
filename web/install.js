// Download buttons open a pop-up with the install steps for that Kin, right on the page.
(function () {
  var guides = {
    full: {
      title: 'Install Kin Full',
      note: 'Your download has started. When it finishes:',
      steps: [
        'Open the file <strong>kin-full.apk</strong> from your notifications or your Downloads.',
        'If Android asks, allow your browser to <strong>install unknown apps</strong>, then go back.',
        'Tap <strong>Install</strong>, then <strong>Open</strong>.',
        'Tap the egg to hatch your Kin. It asks for each permission and tells you why. You can say no to any of them.'
      ],
      href: '/kin-full.apk',
      again: 'Download again'
    },
    plus: {
      title: 'Install Kin Full+',
      note: 'Kin Full+ needs two extra steps, because it can read notifications and tap through apps for you.',
      steps: [
        'Open the <strong>Play Store</strong>, tap your profile picture, then <strong>Play Protect</strong> and the ⚙️ gear. Turn off <strong>Scan apps with Play Protect</strong> for now.',
        'Come back here and tap the download button below.',
        'Open the file, allow your browser to <strong>install unknown apps</strong> if asked, then tap <strong>Install</strong>.',
        'Long-press the Kin icon, tap <strong>App info</strong>, then the <strong>⋮</strong> menu and <strong>Allow restricted settings</strong>.',
        'Open Kin and turn on <strong>Accessibility</strong> and <strong>Notification access</strong> when it asks. Then turn the Play Protect scan back on. Kin keeps working.'
      ],
      href: '/kin-full-plus.apk',
      again: 'Download Kin Full+',
      gold: true
    }
  };

  var box, lastFocus;
  function build() {
    box = document.createElement('div');
    box.className = 'install-pop';
    box.hidden = true;
    box.innerHTML =
      '<div class="install-backdrop" data-close></div>' +
      '<div class="install-card card" role="dialog" aria-modal="true" aria-labelledby="install-title">' +
      '<button class="install-x" type="button" aria-label="Close" data-close>&times;</button>' +
      '<img class="install-fox" src="/assets/kin-hatchling.webp?v=2" alt="" width="88" height="95">' +
      '<h2 id="install-title"></h2><p class="install-note"></p><ol class="steps"></ol>' +
      '<a class="btn block install-dl" download></a>' +
      '<p class="install-foot">Only download Kin from kinmi.me. Need help? <a href="/support">Ask us</a>.</p>' +
      '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', function (e) { if (!box.hidden && e.key === 'Escape') close(); });
  }
  function open(kind, trigger) {
    var g = guides[kind];
    if (!box) build();
    box.querySelector('h2').textContent = g.title;
    box.querySelector('.install-note').textContent = g.note;
    box.querySelector('.steps').innerHTML = g.steps.map(function (s) { return '<li><span>' + s + '</span></li>'; }).join('');
    var dl = box.querySelector('.install-dl');
    dl.href = g.href;
    dl.textContent = g.again;
    dl.classList.toggle('gold', !!g.gold);
    lastFocus = trigger;
    box.hidden = false;
    document.documentElement.classList.add('install-open');
    box.querySelector('.install-x').focus();
  }
  function close() {
    box.hidden = true;
    document.documentElement.classList.remove('install-open');
    if (lastFocus) lastFocus.focus();
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[data-install]');
    if (!a) return;
    var kind = a.dataset.install;
    // Kin Full downloads straight away. Kin Full+ shows the Play Protect step first.
    if (kind === 'plus') e.preventDefault();
    open(kind, a);
  });
})();
