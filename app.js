const $ = id => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const note = text => { $('note').textContent = text; };
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let code = '';

async function subscription() {
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

// The phone makes the sender key itself, so the computer needs only one code from here.
async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  const old = await reg.pushManager.getSubscription();
  if (old) await old.unsubscribe();
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const key = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d;
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: pub });
  await store.set('key', key);
  await store.set('paired', false);
}

function makeCode(sub, key) {
  const s = sub.toJSON();
  const text = JSON.stringify({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, key });
  return 'ZE1.' + b64(new TextEncoder().encode(text));
}

const day = iso => new Date(iso).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function item(title, text, cls) {
  const li = document.createElement('li');
  const b = document.createElement('b');
  const s = document.createElement('span');
  b.textContent = title;
  s.textContent = text;
  if (cls) li.className = cls;
  li.append(b, s);
  return li;
}

async function lists() {
  const cases = await store.get('cases');
  show('cases', !!cases);
  if (cases) {
    $('when').textContent = 'آخر تحديث ' + day(cases.at);
    $('caseList').replaceChildren(...cases.list.map(([name, doctor, status, due]) => item(name,
      [doctor, status, due && 'التسليم ' + new Date(due + 'T12:00').toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' })]
        .filter(Boolean).join(' · '))));
    const rest = cases.open - cases.list.length;
    $('more').textContent = !cases.open ? 'مفيش حالات مفتوحة.' : rest > 0 ? `باقي الحالات على الكمبيوتر: ${rest}` : '';
  }
  const messages = await store.get('messages') || [];
  show('messages', messages.length > 0);
  $('messageList').replaceChildren(...messages.map(m =>
    item(m.title, `${m.body}\n${day(m.at)}`, m.kind === 'finished' ? 'done' : '')));
}

async function refresh() {
  show('install', !installed);
  show('old', installed && !able);
  if (!installed || !able) return;
  const permission = Notification.permission;
  const sub = permission === 'granted' ? await subscription() : null;
  const key = await store.get('key');
  const paired = await store.get('paired');
  const ready = !!(sub && key);
  code = ready ? makeCode(sub, key) : '';
  show('denied', permission === 'denied');
  show('enable', permission !== 'denied' && !ready);
  show('pair', ready && !paired);
  show('again', ready && !!paired);
  await lists();
}

$('allow').onclick = async () => {
  $('allow').disabled = true;
  note('');
  try {
    // Asked directly in the tap: iOS ignores the request otherwise.
    if (await Notification.requestPermission() === 'granted') await subscribe();
  } catch {
    note('التشغيل ماكملش. اتأكد من النت وجرب تاني.');
  }
  $('allow').disabled = false;
  refresh();
};

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(code);
    note('الكود اتنسخ.');
  } catch {
    note('النسخ ماشتغلش. استخدم زرار المشاركة.');
  }
};

$('share').onclick = () => navigator.share({ text: code }).catch(() => {});
$('again').onclick = async () => { await store.set('paired', false); refresh(); };

if (!navigator.share) $('share').hidden = true;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => note('الصفحة ماكملتش تحميل. افتحها تاني.'));
  navigator.serviceWorker.addEventListener('message', () => { note(''); refresh(); });
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
refresh();
