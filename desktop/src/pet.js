// The fox and its menu. Everything real happens in main.js through window.kin.
const $ = (id) => document.getElementById(id);
let hideTimer = null;
let linked = false;

$('fox').addEventListener('click', () => window.kin.click());
$('x').addEventListener('click', () => window.kin.close());
document.addEventListener('keydown', (e) => e.key === 'Escape' && window.kin.close());

function showBubble({ text, busy, copied }) {
  const b = $('bubble');
  b.textContent = text + (copied ? '\n\n(Copied.)' : '');
  b.style.display = 'block';
  clearTimeout(hideTimer);
  if (!busy) hideTimer = setTimeout(() => (b.style.display = 'none'), Math.min(30000, 6000 + text.length * 50));
}
$('bubble').addEventListener('click', () => ($('bubble').style.display = 'none'));

window.kin.on('bubble', showBubble);
window.kin.on('state', (s) => {
  $('dot').className = s === 'online' ? 'online' : s === 'offline' ? 'offline' : '';
  $('dot').title = s === 'online' ? 'Linked to your phone' : s === 'offline' ? 'Offline' : 'Not linked';
});
window.kin.on('panel', (p) => {
  document.body.classList.toggle('open', p.open);
  linked = p.linked;
  $('linkView').classList.toggle('hidden', p.linked);
  $('mainView').classList.toggle('hidden', !p.linked);
  $('sync').checked = !!p.clipSync;
  if (p.open) setTimeout(() => (p.linked ? $('ask') : $('code')).focus(), 50);
});

for (const b of document.querySelectorAll('[data-k]')) {
  b.addEventListener('click', () => {
    const k = b.dataset.k;
    const typed = $('ask').value.trim();
    if (k === 'do' && !typed) {
      $('ask').placeholder = 'Type what to do on the screen first…';
      $('ask').focus();
      return;
    }
    window.kin.helper(k, typed);
    $('ask').value = '';
  });
}
const askNow = () => {
  const t = $('ask').value.trim();
  if (!t) return;
  window.kin.helper('ask', t);
  $('ask').value = '';
};
$('askGo').addEventListener('click', askNow);
$('ask').addEventListener('keydown', (e) => e.key === 'Enter' && askNow());
$('sync').addEventListener('change', (e) => window.kin.clipSync(e.target.checked));
$('hide').addEventListener('click', () => window.kin.hide());

async function doLink() {
  $('err').textContent = '';
  const r = await window.kin.link($('code').value);
  if (r.ok) {
    $('code').value = '';
    window.kin.close();
    showBubble({ text: `Linked! Your phone can reach ${r.name} now.` });
  } else $('err').textContent = r.error;
}
$('linkGo').addEventListener('click', doLink);
$('code').addEventListener('keydown', (e) => e.key === 'Enter' && doLink());
