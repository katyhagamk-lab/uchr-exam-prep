(function () {
'use strict';

/* ── данные ──────────────────────────────────────── */
const TOPICS = window.TOPICS;
const DEF_P = { single: 1, multi: 2, match: 3, order: 2, fill: 1, open: 3 };
/* Время показа задания на экране и частичные баллы — по правилам экзамена. */
const SLOT = { single: 60, fill: 60, multi: 90, match: 180, order: 90, open: 360 };
function slotOf(q) { return SLOT[q.t] || 60; }
function slotTxt(q) { const m = slotOf(q) / 60; return String(m).replace('.', ',') + ' мин'; }
function examMin(qs) { return Math.round(qs.reduce(function (a, q) { return a + slotOf(q); }, 0) / 60); }
function ptsTxt(n) { return fmt(n) + ' ' + plural(n, 'балл', 'балла', 'баллов'); }
const SRC = { leak: 'Слив экзамена', past: 'Слив прошлых лет', list: 'Вопрос к экзамену', mine: 'Не слив', case: 'Мини-кейс', test: 'Тест группы', twin: 'Похоже на слив' };
const SRC_LONG = {
  leak: 'Задание с экзамена другой группы (фото экрана). Ответ проверен по материалам курса',
  past: 'Слив прошлых лет: вопрос из тестов прошлых лет с засчитанным ответом. Где ключ не подтверждён — это сказано в разборе',
  list: 'Вопрос из официального списка вопросов к экзамену',
  mine: 'Не слив: составлено по материалам курса в формате экзамена',
  case: 'Мини-кейс в формате экзамена. Не слив: составлен по материалам курса',
  test: 'Вопрос из теста, который собрала группа. Ответ проверен по материалам курса',
  twin: 'Похоже на задание слива: та же теория, другой пример. Не слив: составлено по материалам курса'
};
const TYPE_NAME = { single: 'Один ответ', multi: 'Несколько ответов', match: 'Соответствие', order: 'Порядок', fill: 'Впишите термин', open: 'Открытый' };
const TYPE_HINT = {
  single: 'Выберите один ответ.', multi: 'Выберите все правильные ответы.', match: 'Подберите пару к каждому пункту. Лишние варианты бывают.',
  order: 'Расставьте пункты по порядку стрелками.', fill: 'Впишите пропущенные слова.', open: 'Ответьте своими словами, как на экзамене.'
};
TOPICS.sort(function (a, b) { return a.n - b.n; });
/* Слив экзамена (LEAK) и тест группы (GROUPTEST) лежат отдельными файлами и вливаются в свои темы. */
[].concat(window.LEAK || [], window.GROUPTEST || [], window.PAST || [], window.TWIN || []).forEach(function (q) { const t = TOPICS.find(function (x) { return x.id === q.topic; }); if (t) t.qs.push(q); });
/* id задания не зависит от порядка: прогресс не съедет, если в тему добавятся задания. */
function hid(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
const ALLQ = [];
TOPICS.forEach(function (t, ti) {
  t.n = ti + 1; const seen = {};
  t.qs.forEach(function (q) {
    let id = t.id + ':' + q.src + ':' + hid(q.t + '|' + q.q); while (seen[id]) id += '+'; seen[id] = 1;
    q.id = id; q.topic = t; q.pts = q.p || DEF_P[q.t]; ALLQ.push(q);
  });
  const ls = t.qs.filter(function (q) { return q.list; }).map(function (q) { return q.list; }).sort(function (a, b) { return a - b; });
  const rg = []; for (let k = 0; k < ls.length; k++) { let j = k; while (j + 1 < ls.length && ls[j + 1] === ls[j] + 1) j++; rg.push(j > k ? ls[k] + '–' + ls[j] : String(ls[k])); k = j; }
  t.lectures = ls.length ? (ls.length > 1 ? 'вопросы ' : 'вопрос ') + rg.join(', ') : 'тема курса';
});
/* Пояснения к каждому варианту ответа (data/ox-*.js): ключ — текст вопроса. */
const OX = window.OX || {};
ALLQ.forEach(function (q) { if (!q.ox && q.o && OX[q.q] && OX[q.q].length === q.o.length) q.ox = OX[q.q]; });
/* Привязка задания к разделу теории (data/th-*.js): текст задания → часть заголовка раздела. */
const TH = window.TH || {};
ALLQ.forEach(function (q) { if (TH[q.q]) q.th = TH[q.q]; });
const PASTQ = ALLQ.filter(function (q) { return q.src === 'past'; }).sort(function (a, b) { return a.test - b.test || a.num - b.num; });
const LEAKQ = ALLQ.filter(function (q) { return q.src === 'leak'; }).sort(function (a, b) { return a.ex - b.ex; });
const TWINQ = ALLQ.filter(function (q) { return q.src === 'twin'; }).sort(function (a, b) { return a.of - b.of; });
const LISTQ = ALLQ.filter(function (q) { return q.src === 'list'; }).sort(function (a, b) { return a.list - b.list; });
const QBY = {}; ALLQ.forEach(function (q) { QBY[q.id] = q; });
window.__uchr = { ALLQ: ALLQ, TOPICS: TOPICS, renderQ: renderQ, ex: function () { return EX; } }; // для автопроверки платформы
const TBY = {}; TOPICS.forEach(function (t) { TBY[t.id] = t; });

/* ── состояние (localStorage) ────────────────────── */
const KEY = 'uchr-prep-v1';
function fresh() { return { v: 1, q: {}, box: {}, read: {}, exams: [], cards: {}, plan: {}, log: {}, pos: {}, exam: null, theme: null, sprint: null, short: false }; }
let S = fresh();
let storageOK = true;
try { localStorage.setItem(KEY + ':t', '1'); storageOK = localStorage.getItem(KEY + ':t') === '1'; localStorage.removeItem(KEY + ':t'); } catch (e) { storageOK = false; }
function load() { try { const raw = localStorage.getItem(KEY); if (raw) { const o = JSON.parse(raw); if (o && typeof o === 'object') S = Object.assign(fresh(), o); } } catch (e) {} }
function save() {
  try {
    // Слить с тем, что уже лежит в хранилище: ответы из другой вкладки не пропадут.
    const raw = localStorage.getItem(KEY);
    if (raw) { const o = JSON.parse(raw); if (o && o.q) Object.keys(o.q).forEach(function (k) { if (!S.q[k]) S.q[k] = o.q[k]; }); if (o && o.read) Object.keys(o.read).forEach(function (k) { if (!S.read[k] && !wiping) S.read[k] = o.read[k]; }); }
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch (e) { storageOK = false; }
  hubSum();
}
let wiping = false;
load();
/* Итог для общей страницы «Учёба» (../ucheba/): она читает его и показывает прогресс по предмету. */
const HUB_URL = /(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname) ? '../ucheba/' : 'https://katyhagamk-lab.github.io/ucheba/';
function hubSum() {
  try {
    const read = TOPICS.filter(function (t) { return S.read[t.id]; }).length; const cur = curStep();
    localStorage.setItem('ucheba:sum:hrm', JSON.stringify({ pct: courseProgress(), stat: 'тем прочитано ' + read + ' из ' + TOPICS.length + ' · заданий решено ' + solved(ALLQ) + ' из ' + ALLQ.length, next: (function () { const n = courseNext(); return n ? n.title + ': ' + n.sub : ''; })(), exam: '2026-12-22', at: Date.now() }));
  } catch (e) {}
}
// Другая вкладка сохранила прогресс — подхватываем его, чтобы эта вкладка не затёрла его старой копией.
window.addEventListener('storage', function (e) { if (e.key === KEY) { const th = S.theme; load(); S.theme = S.theme || th; if (typeof route === 'function' && !(EX && !EX.done)) route(); } });
function applyTheme() { document.documentElement.setAttribute('data-theme', S.theme === 'dark' ? 'dark' : 'light'); }
applyTheme();
function today() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

function record(q, ok, fromBox) {
  const r = S.q[q.id] || { c: 0, w: 0 };
  if (ok) { r.c++; if (!r.last) S.log[today()] = (S.log[today()] || 0) + 1; } else r.w++;
  r.last = ok ? 1 : 0; S.q[q.id] = r;
  if (!ok) S.box[q.id] = 0;
  else if (S.box[q.id] != null) { S.box[q.id]++; if (S.box[q.id] >= 2) delete S.box[q.id]; }
  save();
}
function topicStat(t) { let ok = 0, seen = 0; t.qs.forEach(function (q) { const r = S.q[q.id]; if (r) { seen++; if (r.last) ok++; } }); return { ok: ok, seen: seen, n: t.qs.length }; }
function boxIds() { return Object.keys(S.box).filter(function (id) { return QBY[id]; }); }
function solved(list) { return list.filter(function (q) { const r = S.q[q.id]; return r && r.last; }).length; }
function courseProgress() { return Math.round(coursePct() * 0.5 + solved(ALLQ) / ALLQ.length * 50); }
function topicDone(t) { const s = topicStat(t); return S.read[t.id] && s.ok >= Math.ceil(s.n * 0.7); }
function nextTopic() { return TOPICS.find(function (t) { return !topicDone(t); }) || TOPICS[0]; }

/* ── утилиты ─────────────────────────────────────── */
const esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
function shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»"'.,;:!?()\-–—]/g, ' ').replace(/\s+/g, ' ').trim(); }
function fmt(n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); }
function plural(n, a, b, c) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return a; if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return b; return c; }
function toast(msg) { const t = document.querySelector('.toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 2200); }
function srcChip(q) { return '<span class="chip ' + q.src + '" title="' + esc(SRC_LONG[q.src]) + '"><span class="dot"></span>' + SRC[q.src] + '</span>'; }
function rightOf(p) { return p[1].trim(); }
/* Раздел теории, который объясняет задание: по пересечению основ слов. */
const plainOf = function (html) { const d = document.createElement('div'); d.innerHTML = html; return d.textContent; };
function stems(t) { return String(t).toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter(function (w) { return w.length >= 4; }).map(function (w) { return w.slice(0, 5); }); }
function answerText(q) {
  if (q.t === 'single') return q.o[q.a];
  if (q.t === 'multi') return q.a.map(function (k) { return q.o[k]; }).join(' ');
  if (q.t === 'match') return q.pairs.map(function (p) { return p[0] + ' ' + p[1]; }).join(' ');
  if (q.t === 'order') return q.order.join(' ');
  if (q.t === 'fill') return q.fill.map(function (f) { return f[0]; }).join(' ');
  return q.model || '';
}
function theoryFor(q) {
  if (q._th !== undefined) return q._th;
  if (q.th) { const fi = q.topic.sections.findIndex(function (x) { return x.h.indexOf(q.th) >= 0; }); if (fi >= 0) return (q._th = fi); }
  const want = {}; stems(q.q + ' ' + answerText(q) + ' ' + (q.x || '')).forEach(function (w) { want[w] = 1; });
  let best = null, bestSc = 0;
  q.topic.sections.forEach(function (sec, i) {
    if (!sec._st) { sec._st = {}; stems(sec.h + ' ' + sec.simple + ' ' + plainOf(sec.body) + ' ' + plainOf([].concat(sec.fig || []).join(' '))).forEach(function (w) { sec._st[w] = (sec._st[w] || 0) + 1; }); sec._hs = stems(sec.h); }
    let sc = 0; Object.keys(want).forEach(function (w) { if (sec._st[w]) sc += 1 + Math.min(2, sec._st[w] / 4); });
    sec._hs.forEach(function (w) { if (want[w]) sc += 3; });
    if (sc > bestSc) { bestSc = sc; best = i; }
  });
  q._th = best; return best;
}
function theoryBox(q) {
  const i = theoryFor(q); if (i == null) return '';
  const sec = q.topic.sections[i]; const f = [].concat(sec.fig || []).filter(function (x) { return x.indexOf('class="fig"') >= 0; })[0];
  return '<div class="thbox"><div class="thhead"><span class="chip lime">Теория</span><b>' + esc(sec.h) + '</b><span class="faint">тема ' + q.topic.n + ' · ' + esc(q.topic.short) + '</span></div>' +
    '<div class="simple"><b>Суть</b><span>' + esc(sec.simple) + '</span></div>' + secVis(q.topic, i) + fixTables(f || '') +
    '<details class="more"><summary>Полный текст раздела</summary><div class="body">' + fixTables(sec.body) + '</div></details>' +
    '<a class="btn ghost" href="#t/' + q.topic.id + '/s' + i + '">Открыть раздел в теме ' + ico('arrow') + '</a></div>';
}
function correctHtml(q) {
  if (q.t === 'single') return '<div class="right-ans"><b>Верный ответ:</b> ' + esc(q.o[q.a]) + '</div>';
  if (q.t === 'multi') return '<div class="right-ans"><b>Верные ответы:</b><ul>' + q.a.map(function (k) { return '<li>' + esc(q.o[k]) + '</li>'; }).join('') + '</ul></div>';
  if (q.t === 'match') return '<div class="right-ans"><b>Верные пары:</b><ul>' + q.pairs.map(function (p) { return '<li>' + esc(p[0]) + ' → <b>' + esc(rightOf(p)) + '</b>' + (p[2] ? ' (или ' + esc(p[2].join(', ')) + ')' : '') + '</li>'; }).join('') + '</ul>' + (q.extra ? '<span class="faint">Лишний вариант: ' + esc(q.extra.join('; ')) + '</span>' : '') + '</div>';
  if (q.t === 'order') return '<div class="right-ans"><b>Верный порядок:</b><ol>' + q.order.map(function (o) { return '<li>' + esc(o) + '</li>'; }).join('') + '</ol></div>';
  if (q.t === 'fill') return '<div class="right-ans"><b>Верно:</b> ' + q.fill.map(function (f) { return esc(f[0]); }).join(' · ') + (q.fill.some(function (f) { return f.length > 1; }) ? '<br><span class="faint">Засчитываются и варианты: ' + q.fill.map(function (f) { return esc(f.slice(1).join(', ')); }).filter(Boolean).join(' · ') + '</span>' : '') + '</div>';
  return '';
}
function matchOk(p, v) { return v === rightOf(p) || (p[2] || []).indexOf(v) >= 0; }

const ICO = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.8-3.8"/>', user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.2-3.3 3.9-5 7-5s5.8 1.7 7 5"/>', gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  hub: '<circle cx="7.5" cy="7.5" r="3"/><circle cx="16.5" cy="7.5" r="3"/><circle cx="7.5" cy="16.5" r="3"/><circle cx="16.5" cy="16.5" r="3"/>',
  home: '<path d="M4 10.5 12 4l8 6.5"/><path d="M6 9v9.5A1.5 1.5 0 0 0 7.5 20H10v-5.5h4V20h2.5a1.5 1.5 0 0 0 1.5-1.5V9"/>',
  leak: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.8"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  teacher: '<path d="M3 9l9-4.5L21 9l-9 4.5z"/><path d="M7 11v4.5c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V11"/><path d="M21 9v5"/>',
  spark: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 16.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  redo: '<path d="M19.5 11a7.5 7.5 0 0 0-13.4-4.4L4.5 8.5"/><path d="M4.5 4v4.5H9"/><path d="M4.5 13a7.5 7.5 0 0 0 13.4 4.4l1.6-1.9"/><path d="M19.5 20v-4.5H15"/>',
  exam: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5"/><path d="M9.5 2.5h5"/>',
  cards: '<rect x="3.5" y="7" width="13" height="13.5" rx="2.5"/><path d="M8 3.5h10a2.5 2.5 0 0 1 2.5 2.5v11"/>',
  sheet: '<path d="M6.5 3.5h11a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
  book: '<path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5z"/><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5z"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  sync: '<path d="M4.5 8h14l-3.5-3.5M19.5 16h-14l3.5 3.5"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'
};
function ico(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[k] + '</svg>'; }
function go() { return '<span class="go" aria-hidden="true">' + ico('arrow') + '</span>'; }

/* точечные цифры 5×7 */
const DOT = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11111', '00010', '00100', '00010', '00001', '10001', '01110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  '%': ['11000', '11001', '00010', '00100', '01000', '10011', '00011'], '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  ':': ['00000', '00100', '00000', '00000', '00000', '00100', '00000'], ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000']
};
function dots(str, label, still) {
  let x = 0, out = '', k = 0;
  String(str).split('').forEach(function (ch) {
    const g = DOT[ch] || DOT[' '];
    for (let r = 0; r < 7; r++) for (let c = 0; c < 5; c++) {
      const on = g[r][c] === '1';
      out += '<circle cx="' + (x + c + .5) + '" cy="' + (r + .5) + '" r=".36" class="' + (on ? 'on' : 'off') + '"' + (on ? (still ? ' style="animation:none"' : ' style="animation-delay:' + (k++ * 9) + 'ms"') : '') + '/>';
    }
    x += 6;
  });
  return '<svg class="dm" viewBox="0 0 ' + (x - 1) + ' 7" role="img" aria-label="' + esc(label || str) + '">' + out + '</svg>';
}

/* ── каркас ──────────────────────────────────────── */
const app = document.getElementById('app');
const NAV = [
  ['home', '#home', 'Домой'], ['leak', '#bank/leak', 'Слив'], ['book', '#list', 'Вопросы'], ['redo', '#mistakes', 'Ошибки'], ['exam', '#exam', 'Пробный экзамен'],
  ['cards', '#cards', 'Карточки'], ['sheet', '#cheat', 'Шпаргалка']
];
const SEG = [['home', '#home', 'Главная'], ['course', '#course', 'Курс'], ['leak', '#bank/leak', 'Слив'], ['book', '#list', 'Вопросы'], ['exam', '#exam', 'Экзамен'], ['cards', '#cards', 'Карточки'], ['redo', '#mistakes', 'Ошибки'], ['sheet', '#cheat', 'Шпаргалка']];
const QLINK = 'q';
function shell() {
  app.innerHTML =
    '<div class="shell">' +
      '<header class="top"><a class="hub-btn" href="' + HUB_URL + '" title="Все предметы" aria-label="Все предметы">' + ico('hub') + '<span>Все предметы</span></a>' +
        '<a class="brand" href="#home" aria-label="Главная"><i aria-hidden="true"></i><span>Человеческие ресурсы</span></a>' +
        '<nav class="nav-seg" aria-label="Разделы"></nav>' +
        '<div class="tools"><button class="round" type="button" data-hdr="search" title="Поиск" aria-label="Поиск">' + ico('search') + '</button>' +
          '<a class="round tool" data-k="sync" href="#sync" title="Профиль: прогресс и перенос" aria-label="Профиль: прогресс и перенос">' + ico('user') + '</a>' +
          '<button class="round" id="theme" type="button"></button>' +
          '<button class="round" type="button" data-hdr="settings" title="Настройки" aria-label="Настройки">' + ico('gear') + '</button></div></header>' +
      (storageOK ? '' : '<div class="storage-warn" role="alert">Этот браузер не даёт сохранять данные (например, приватный режим). Прогресс пропадёт после закрытия вкладки — открой платформу в обычном окне.</div>') +
      '<main id="main" tabindex="-1"></main>' +
      '<nav class="bottombar" aria-label="Разделы"></nav>' +
    '</div><div class="toast" role="status" aria-live="polite"></div>';
  app.querySelector('[data-hdr="search"]').onclick = openSearch;
  app.querySelector('[data-hdr="settings"]').onclick = openSettings;
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'л')) { e.preventDefault(); openSearch(); } else if (e.key === 'Escape') closeOv(); });
  window.addEventListener('hashchange', closeOv);
  document.getElementById('theme').onclick = function () { S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); applyTheme(); paintTheme(); };
  paintTheme();
}
function paintTheme() { const b = document.getElementById('theme'); b.innerHTML = ico(S.theme === 'dark' ? 'sun' : 'moon'); b.setAttribute('aria-label', S.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема'); }
function paintNav(cur) {
  const nb = errCount();
  const h = SEG.map(function (n) { return '<a href="' + n[1] + '"' + (cur === n[0] ? ' class="on" aria-current="page"' : '') + '>' + n[2] + (n[0] === 'redo' && nb ? '<span class="cnt">' + (nb > 99 ? '99+' : nb) + '</span>' : '') + (n[0] === 'exam' && S.exam ? '<i class="live" title="идёт попытка"></i>' : '') + '</a>'; }).join('');
  document.querySelector('.top .nav-seg').innerHTML = h; const bb = document.querySelector('.bottombar'); bb.innerHTML = h;
  const on = bb.querySelector('.on'); if (on && bb.scrollWidth > bb.clientWidth) bb.scrollLeft = Math.max(0, on.offsetLeft - (bb.clientWidth - on.offsetWidth) / 2);
  document.querySelectorAll('.tools .tool').forEach(function (a) { const o = a.dataset.k === cur; a.classList.toggle('on', o); if (o) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}
function paintRail() {}
function crumbs(h) {
  const L = function (href, t) { return '<a href="' + href + '">' + esc(t) + '</a><span>/</span>'; }, C = function (t) { return '<b>' + esc(t) + '</b>'; };
  const home = L('#home', 'Главная');
  if (h === 'home' || h.indexOf('sync=') === 0) return '';
  if (h === 'topics') return home + L('#course', 'Курс') + C('Полная теория по темам');
  if (h === 'course') return home + C('Курс');
  if (h === 'fast') return home + L('#course', 'Курс') + C('Быстрый маршрут');
  if (h.indexOf('c/') === 0) { const p = h.split('/'); const t = TBY[p[1]]; if (!t) return ''; if (!p[2]) return home + L('#course', 'Курс') + C(t.n + '. ' + t.short); return home + L('#course', 'Курс') + L('#c/' + t.id, t.n + '. ' + t.short) + C(p[2] === 'train' ? 'Тренажёр темы' : p[2] === 'leak' ? 'Слив по теме' : p[2] === 'case' ? 'Мини-кейс' : 'Урок ' + (+p[2] + 1)); }
  if (h.indexOf('drill/') === 0) { const d = DRILL.find(function (x) { return x[0] === h.slice(6); }); return home + L('#course', 'Курс') + C('Тренажёр: ' + (d ? d[1] : '')); }
  if (h.indexOf('mistakes') === 0) return home + C('Ошибки');
  if (h.indexOf('list') === 0) return home + C('Вопросы к экзамену');
  if (h.indexOf('t/') === 0) { const p = h.split('/'); const t = TBY[p[1]]; if (!t) return ''; return home + L('#topics', 'Теория по темам') + (p[2] === 'q' ? L('#t/' + t.id, t.n + '. ' + t.short) + C('Задания') : C(t.n + '. ' + t.short)); }
  if (h.indexOf('bank') === 0) { const f = parseBank(h); return home + C(f.src === 'leak' ? 'Слив экзамена' : f.src === 'twin' ? 'Похоже на слив' : f.src === 'past' ? 'Слив прошлых лет' : f.src === 'list' ? 'Вопросы к экзамену' : 'Банк заданий'); }
  if (h === 'list') return home + C('Вопросы к экзамену');
  if (h.indexOf('q/') === 0) { const q = QBY[h.slice(2)]; if (!q) return ''; return home + (q.src === 'list' ? L('#list', 'Вопросы к экзамену') + C('Вопрос № ' + q.list) : q.src === 'leak' ? L('#bank/leak', 'Слив экзамена') + C('Задание ' + (q.ex || '')) : q.src === 'past' ? L('#bank/past', 'Слив прошлых лет') + C('Тест ' + q.test + ', вопрос ' + q.num) : L('#topics', 'Темы') + L('#t/' + q.topic.id, q.topic.n + '. ' + q.topic.short) + C('Задание')); }
  const one = { mistakes: 'Ошибки', exam: 'Пробный экзамен', cards: 'Карточки', cheat: 'Шпаргалка', materials: 'Материалы', sync: 'Профиль', reset: 'Сброс прогресса' }[h];
  return one ? home + C(one) : '';
}
/* ── шапка: поиск и настройки (как в финучёте) ───── */
function closeOv() { const o = document.querySelector('.overlay'); if (o) o.remove(); }
function stripH(x) { return String(x || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(); }
let SIDX = null;
function searchIndex() {
  if (SIDX) return SIDX; SIDX = [];
  TOPICS.forEach(function (t) { (t.sections || []).forEach(function (s, si) { SIDX.push({ t: s.h, sub: 'Теория · ' + t.n + '. ' + t.title, x: stripH((s.simple || '') + ' ' + (s.body || '')), href: '#t/' + t.id + '/s' + si }); }); });
  (window.CARDS || []).forEach(function (c) { SIDX.push({ t: c[0], sub: 'Термин', x: stripH(c[1]), href: '#cards', full: 1 }); });
  ALLQ.forEach(function (q) { SIDX.push({ t: stripH(q.q).replace(/\{\d\}/g, '…').slice(0, 150), sub: (q.src === 'leak' || q.src === 'past' || q.src === 'twin' ? SRC[q.src] : 'Задание') + ' · ' + q.topic.title, x: stripH(q.x || q.model || ''), href: QLINK === 'q' ? '#q/' + encodeURIComponent(q.id) : '#t/' + q.topic.id + '/q' }); });
  return SIDX;
}
function openSearch() {
  closeOv();
  const ov = el('<div class="overlay"><div class="modal" role="dialog" aria-modal="true" aria-label="Поиск"><input class="search" id="search-in" placeholder="Что найти: адаптация, модель Ульриха, бренд работодателя" autocomplete="off" spellcheck="false"><div class="results" id="search-res"><p class="sr-note">Ищет по теории, терминам и заданиям. Открыть поиск можно и сочетанием Cmd+K.</p></div></div></div>');
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('.res')) setTimeout(closeOv, 0); });
  document.body.appendChild(ov);
  const inp = ov.querySelector('#search-in'); inp.focus();
  inp.oninput = function () { runSearch(inp.value); };
  inp.onkeydown = function (e) { if (e.key === 'Enter') { const a = ov.querySelector('.res'); if (a) { location.hash = a.getAttribute('href'); closeOv(); } } };
}
function runSearch(raw) {
  const res = document.getElementById('search-res'); const q = raw.trim().toLowerCase().replace(/ё/g, 'е');
  if (q.length < 2) { res.innerHTML = '<p class="sr-note">Введи хотя бы две буквы.</p>'; return; }
  const low = function (s) { return s.toLowerCase().replace(/ё/g, 'е'); };
  const hits = searchIndex().map(function (e) { const inT = low(e.t).indexOf(q) >= 0, i = low(e.x).indexOf(q); return inT || i >= 0 ? { e: e, i: i, sc: inT ? 0 : 1 } : null; }).filter(Boolean).sort(function (a, b) { return a.sc - b.sc; }).slice(0, 30);
  if (!hits.length) { res.innerHTML = '<p class="sr-note">Ничего не найдено. Попробуй другое слово или начало слова.</p>'; return; }
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
  const mk = function (s) { return esc(s).replace(re, function (m) { return '<mark>' + m + '</mark>'; }); };
  res.innerHTML = hits.map(function (h, k) { const e = h.e; const sn = e.full ? e.x : h.i >= 0 ? (h.i > 50 ? '…' : '') + e.x.slice(Math.max(0, h.i - 50), h.i + 110) + '…' : e.x.slice(0, 140);
    return '<a class="res' + (k ? '' : ' on') + '" href="' + e.href + '"><b>' + mk(e.t) + '</b><small>' + esc(e.sub) + '</small>' + (sn ? '<span>' + mk(sn) + '</span>' : '') + '</a>'; }).join('');
}
function openSettings() {
  closeOv();
  const row = function (a, b, c) { return '<div class="settings-row"><div><div>' + a + '</div>' + (b ? '<div class="sr-sub">' + b + '</div>' : '') + '</div>' + c + '</div>'; };
  const ov = el('<div class="overlay"><div class="modal" role="dialog" aria-modal="true" aria-label="Настройки"><div class="modal-body"><div class="mhead"><h2>Настройки</h2><button type="button" class="round sm" data-x aria-label="Закрыть">' + ico('x') + '</button></div>' +
    row('Тема оформления', '', '<div class="mini-seg"><button type="button" data-th="light">Светлая</button><button type="button" data-th="dark">Тёмная</button></div>') +
    row('Теория по умолчанию', 'Как открывать темы: только суть или полный текст.', '<div class="mini-seg"><button type="button" data-sh="1">Кратко</button><button type="button" data-sh="0">Полностью</button></div>') +
    row('Где хранится прогресс', 'В этом браузере: сохраняется сам при каждом ответе.', '<a class="btn" href="#sync">Профиль и перенос</a>') +
    row('Стереть весь прогресс', 'Ответы, ошибки, попытки экзамена и отметки плана на этом устройстве.', '<a class="btn danger" href="#reset">Стереть</a>') +
    '</div></div></div>');
  ov.addEventListener('click', function (e) { if (e.target === ov || e.target.closest('[data-x]')) closeOv(); });
  const paint = function () { ov.querySelectorAll('[data-th]').forEach(function (b) { b.classList.toggle('on', (S.theme === 'dark' ? 'dark' : 'light') === b.dataset.th); }); ov.querySelectorAll('[data-sh]').forEach(function (b) { b.classList.toggle('on', (S.short === true ? '1' : '0') === b.dataset.sh); }); };
  ov.querySelectorAll('[data-th]').forEach(function (b) { b.onclick = function () { S.theme = b.dataset.th; save(); applyTheme(); paintTheme(); paint(); }; });
  ov.querySelectorAll('[data-sh]').forEach(function (b) { b.onclick = function () { S.short = b.dataset.sh === '1'; save(); paint(); if (/^#t\//.test(location.hash)) route(); }; });
  paint(); document.body.appendChild(ov); ov.querySelector('[data-x]').focus();
}
function profileHead() {
  const solvedN = ALLQ.filter(function (q) { const r = S.q[q.id]; return r && r.last; }).length;
  const readN = TOPICS.filter(function (t) { return S.read[t.id]; }).length;
  const ex = S.exams || []; const best = ex.reduce(function (m, e) { return Math.max(m, e.pct || 0); }, 0);
  const tile = function (n, t) { return '<div class="ptile"><b class="num">' + n + '</b><span>' + t + '</span></div>'; };
  return '<header class="thero"><div><h1>Профиль</h1><p class="lead">Прогресс хранится в этом браузере и сохраняется сам при каждом ответе. Чтобы продолжить на другом устройстве, перенеси его кодом ниже.</p></div></header>' +
    '<div class="pstats">' + tile(solvedN + ' / ' + ALLQ.length, 'заданий решено верно') + tile(readN + ' / ' + TOPICS.length, 'тем прочитано') + tile(ex.length, ex.length ? 'пробных, лучший ' + best + '%' : 'пробных экзаменов') + tile(errCount(), 'ошибок исправить') + '</div>';
}

/* ── главная ───────────────────────────────────────── */
/* План подготовки: сначала весь слив, потом темы — сначала те, по которым больше заданий в сливе. */
const SPRINT = (function () {
  const out = []; let at = 0; const add = function (o) { o.id = 'p' + (out.length + 1); o.at = at; at += o.min; out.push(o); };
  const order = courseOrder();
  order.forEach(function (t, k) {
    const n = leakN(t);
    add({ min: Math.max(20, Math.round(t.min * 0.9)), title: t.n + '. ' + t.short, note: (n ? 'слив экзамена ' + n + ' · ' : '') + (pastN(t) ? 'прошлых лет ' + pastN(t) : 'в тестах прошлых лет почти не было') + ' · уроки → слив → ' + (twinOf(t).length ? 'похожие → ' : '') + 'тренажёр', href: '#c/' + t.id, topics: [t.id] });
    if (k % 4 === 3) add({ min: 15, title: 'Перерыв и «Ошибки»', note: 'Встать, вода, потом 5 минут на ошибки', href: '#mistakes', brk: true });
  });
  add({ min: 30, title: 'Весь слив экзамена подряд', note: LEAKQ.length + ' заданий другой группы', href: '#bank/leak' });
  add({ min: 40, title: 'Слив прошлых лет подряд', note: PASTQ.length + ' вопросов тестов прошлых лет', href: '#bank/past' });
  add({ min: 45, title: 'Пробный экзамен: вариант другой группы', note: 'Цель — от 9 из 10', href: '#exam' });
  add({ min: 45, title: 'Пробный экзамен: новый вариант', note: 'Проверка, что знаешь тему, а не ответы', href: '#exam' });
  add({ min: 40, title: 'Ошибки до нуля и вопросы к экзамену вслух', note: 'Потом шпаргалка и карточки', href: '#list' });
  return out;
})();
const SPRINT_MIN = SPRINT[SPRINT.length - 1].at + SPRINT[SPRINT.length - 1].min;
/* Приоритет темы = сколько вопросов по ней было в сливах. */
function leakN(t) { return t.qs.filter(function (q) { return q.src === 'leak'; }).length; }
function priority(t) { const r = tierOf(t); return r === 1 ? 'top' : r === 2 ? 'mid' : 'low'; }
const PRI_NAME = { top: 'главное', mid: 'важно', low: 'быстро' };
function priChip(t) { const p = priority(t); return '<span class="chip pri-' + p + '">' + PRI_NAME[p] + '</span>'; }
function hm(m) { m = Math.max(0, Math.round(m)); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); }
function planDone(s) { return !!S.plan[s.id] || !!(s.topics && topicCourse(TBY[s.topics[0]]).all); }
function curStep() { return SPRINT.find(function (s) { return !planDone(s); }) || null; }
function srcCard(k, cls, icon, name) {
  const list = ALLQ.filter(function (q) { return q.src === k; });
  const ok = solved(list); const wrong = list.filter(function (q) { const r = S.q[q.id]; return r && r.w > 0 && !r.last; }).length;
  return '<a class="src paper ' + cls + '" href="#bank/' + k + '">' +
    '<div class="head"><div><span class="ic">' + ico(icon) + '</span><div class="name">' + name + '</div></div>' + go() + '</div>' +
    '<div><div class="lbl muted">Решено верно</div><div class="amt thin">' + ok + '<small> / ' + list.length + '</small></div></div>' +
    '<div class="foot"><span class="dots" aria-hidden="true">' + list.map(function (q) { const r = S.q[q.id]; return '<i class="' + (r && r.last ? 'on' : '') + '"></i>'; }).join('') + '</span><span class="muted">' + (wrong ? 'исправить ' + wrong : 'ошибок нет') + '</span></div></a>';
}
function barsChart(nt) {
  return '<div class="bars" style="--n:' + TOPICS.length + '">' + TOPICS.map(function (t) {
    const s = topicStat(t); const p = Math.round(s.ok / s.n * 100); const h = Math.max(6, p);
    return '<a class="b' + (t === nt ? ' hi' : '') + '" href="#t/' + t.id + '" style="--h:' + h + '%" title="' + t.n + '. ' + esc(t.title) + ': ' + p + '%" aria-label="Тема ' + t.n + ', ' + p + '% верно"><span class="v">' + p + '%</span><i style="height:' + h + '%"></i></a>';
  }).join('') + '</div><div class="bars-x" style="--n:' + TOPICS.length + '">' + TOPICS.map(function (t) { return '<span>' + t.n + '</span>'; }).join('') + '</div>';
}
function lineChart() {
  const ex = S.exams.slice(-8);
  if (!ex.length) return '<p class="muted" style="margin:10px 0 14px">Попыток пока нет. Первая попытка до конца теории — нормально: ошибки покажут, куда смотреть.</p><a class="btn pri" href="#exam">Начать пробный экзамен ' + ico('arrow') + '</a>';
  const W = 320, H = 150, L = 26, R = 14, T = 16, B = 16;
  const x = function (i) { return ex.length === 1 ? (L + W - R) / 2 : L + i * (W - L - R) / (ex.length - 1); };
  const y = function (v) { return T + (100 - v) / 100 * (H - T - B); };
  let s = '<svg class="lc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Результаты пробных экзаменов">';
  [40, 60, 80].forEach(function (v) { s += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text class="ax" x="0" y="' + (y(v) + 3) + '">' + v + '%</text>'; });
  s += '<polyline class="path" points="' + ex.map(function (e, i) { return x(i) + ',' + y(e.pct); }).join(' ') + '"/>';
  ex.forEach(function (e, i) { if (i < ex.length - 1) s += '<circle class="pt" r="3" cx="' + x(i) + '" cy="' + y(e.pct) + '"/>'; });
  const l = ex[ex.length - 1];
  s += '<circle class="last" r="14" cx="' + x(ex.length - 1) + '" cy="' + y(l.pct) + '"/><text class="lastlbl" text-anchor="middle" x="' + x(ex.length - 1) + '" y="' + (y(l.pct) + 3.5) + '">' + l.pct + '</text>';
  return s + '</svg>';
}
function sprintMin() { const s = S.sprint; if (!s) return 0; return ((s.acc || 0) + (s.t0 ? Date.now() - s.t0 : 0)) / 60000; }
function sprintAway() { const s = S.sprint; if (s && s.t0 && s.seen && Date.now() - s.seen > 15 * 60000) { s.acc = (s.acc || 0) + (s.seen - s.t0); s.t0 = 0; save(); return true; } return false; }
function sprintBeat() { const s = S.sprint; if (s && s.t0) { s.seen = Date.now(); save(); } }
function sprintCard(where) {
  const cur = curStep(); const done = SPRINT.filter(planDone).length;
  const run = !!(S.sprint && S.sprint.t0), t0 = !!S.sprint; const el = sprintMin();
  const planned = cur ? cur.at : SPRINT_MIN; const lag = t0 ? Math.round(el - planned) : 0;
  let status = '';
  if (t0 && cur) status = lag > 20 ? '<span class="chip pri-top">отстаёшь на ' + hm(lag) + '</span>' : lag < -20 ? '<span class="chip lime">опережаешь на ' + hm(-lag) + '</span>' : '<span class="chip lime">идёшь по плану</span>';
  return '<section class="card sprint ' + (where || '') + '" aria-label="Спринт">' +
    '<div class="head"><div class="ttl"><span class="ic">' + ico('cal') + '</span><div><h2>План до экзамена</h2><div class="faint" style="font-size:12.5px">порядок — по числу заданий в сливе; таймер встаёт на паузу, если уйти больше чем на 15 минут</div></div></div>' +
    '<div class="btns sprint-btns">' + (run ? '<button type="button" class="btn sprint-pause">Пауза</button>' : '<button type="button" class="btn pri sprint-start">' + (t0 ? 'Продолжить' : 'Старт') + ' ' + ico('arrow') + '</button>') + (t0 ? '<button type="button" class="btn ghost sprint-reset">Сбросить</button>' : '') + '</div></div>' +
    '<div class="sprint-meter"><div class="nums"><span class="thin big">' + (t0 ? hm(el) : '0:00') + '</span><span class="faint">из ~' + hm(SPRINT_MIN) + (t0 && !run ? ' · на паузе' : '') + '</span></div><div class="chips">' + status + '<span class="chip out">шагов ' + done + ' из ' + SPRINT.length + '</span></div></div>' +
    '<div class="bar sbar"><i style="width:' + Math.min(100, Math.round((t0 ? el : 0) / SPRINT_MIN * 100)) + '%"></i><b style="left:' + Math.round(planned / SPRINT_MIN * 100) + '%" title="где по плану нужно быть сейчас"></b></div>' +
    '<ol class="tl">' + SPRINT.map(function (s) {
      const on = planDone(s); const isCur = cur && cur.id === s.id;
      return '<li class="tli' + (on ? ' done' : '') + (isCur ? ' now' : '') + (s.brk ? ' brk' : '') + '"><span class="at num">' + hm(s.at) + '</span><span class="dotline" aria-hidden="true"></span>' +
        '<a class="what" href="' + s.href + '"><b>' + s.title + '</b><span>' + s.note + ' · ' + s.min + ' мин' + (s.skip ? ' · <em>если осталось 6 часов — пропусти</em>' : '') + '</span></a>' +
        '<button type="button" class="chk" data-step="' + s.id + '" aria-pressed="' + on + '" aria-label="Шаг «' + s.title + '» выполнен"></button></li>';
    }).join('') + '</ol></section>';
}
function fastCard() {
  const it = fastItems(); const nx = fastNext(it); const d = it.filter(function (f) { return f.done; }).length; const left = it.reduce(function (a, f) { return a + f.min; }, 0);
  return (nx ? '<a class="card glow green now-card" href="' + nx.href + '"' + (nx.kind === 'exam' ? ' data-exmode="leak"' : '') + '><div class="head"><span class="chip lime">быстрый маршрут · ' + d + ' из ' + it.length + '</span>' + go() + '</div><div><h2>' + esc(fastLabel(nx)) + '</h2><p class="muted">' + esc(nx.t ? nx.t.short + ': ' + (nx.kind === 'leak' ? 'слив экзамена и прошлых лет' : nx.kind === 'twin' ? 'похоже на слив — та же теория на других примерах' : nx.title.replace(/^Урок \d+ · /, '')) : nx.sub) + '</p></div><div class="row"><span class="muted" style="font-size:14px">только главные темы · осталось ≈ ' + hm(left) + '</span><span class="btn pri" aria-hidden="true">Продолжить ' + ico('arrow') + '</span></div></a>'
    : '<div class="card glow green now-card"><h2>Быстрый маршрут пройден</h2><p class="muted">Дальше по желанию: темы части 2 в <a href="#course">«Курсе»</a>, утром <a href="#cheat">шпаргалка</a> и сон.</p></div>') +
    '<p class="routesw"><a href="#fast">Весь маршрут</a> · главные темы: ' + fastTopics().map(function (t) { return t.short.toLowerCase(); }).join(', ') + ' · <button type="button" class="linkbtn" data-route="full">вести по всему курсу</button></p>';
}
function viewHome() {
  const p = courseProgress(); const nb = errCount(); const cur = curStep(); const cn = courseNext();
  const read = TOPICS.filter(function (t) { return S.read[t.id]; }).length;
  const td = S.log[today()] || 0;
  const zone = p >= 80 ? 'Уровень «8 и выше»' : p >= 60 ? 'Уровень «6 и выше»' : p >= 40 ? 'Уровень «4 и выше»' : 'Пока ниже порога 40%';
  return '<div class="view dash"><div class="col">' +
    '<div class="greet"><h1>Привет!<span>Экзамен по управлению человеческими ресурсами — 22 декабря, 13:00</span></h1></div>' +
    (fastOn() ? fastCard() : (cn ? '<a class="card glow green now-card" href="' + cn.href + '"><div class="head"><span class="chip lime">курс · ' + coursePct() + '% пройдено</span>' + go() + '</div><div><h2>' + esc(cn.title) + '</h2><p class="muted">' + esc(cn.sub) + '</p></div><div class="row"><span class="muted" style="font-size:14px">короткая теория → сразу задания</span><span class="btn pri" aria-hidden="true">Продолжить ' + ico('arrow') + '</span></div></a>'
      : '<div class="card glow green now-card"><h2>Курс пройден</h2><p class="muted">Последний круг: <a href="#exam">пробный экзамен</a>, <a href="#mistakes">ошибки</a>, <a href="#cheat">шпаргалка</a> и сон.</p></div>') + '<p class="routesw">Ведёт по всем 14 темам · <button type="button" class="linkbtn" data-route="fast">только главные темы</button></p>') +
    sprintCard('only-narrow') +
    '<section class="score" aria-label="Готовность">' +
      '<span class="label">' + ico('trend') + 'Готовность к экзамену</span>' +
      '<div class="score-row"><div class="score-big thin">' + p + '<small>%</small></div>' +
      '<div class="score-side">' + (td ? '<span class="up">+' + td + '</span> верных сегодня<br>' : '') + '<b>' + zone + '</b><br>курс пройден на ' + coursePct() + '% · решено ' + solved(ALLQ) + ' из ' + ALLQ.length + '</div></div>' +
      '<div><div class="scale"><div class="seg"></div><div class="seg"></div><div class="seg"></div><div class="seg"></div><span class="marker" style="left:' + p + '%" aria-hidden="true"></span></div>' +
      '<div class="scale-lbl"><span>0 · не сдано</span><span>40 · «4»</span><span>60 · «6»</span><span>80 · «8»</span></div></div>' +
    '</section>' +
    '<section><h2 class="srch">Задания по источнику <span class="badge">' + ALLQ.length + '</span></h2>' +
      '<div class="srcs">' + srcCard('leak', 'olive', 'leak', 'Слив экзамена') + (TWINQ.length ? srcCard('twin', 'sea', 'redo', 'Похоже на слив') : '') + (PASTQ.length ? srcCard('past', 'rose', 'leak', 'Слив прошлых лет') : srcCard('list', 'rose', 'teacher', 'Вопросы к экзамену')) + srcCard('mine', 'amber', 'spark', 'Задания по темам (не слив)') + '</div></section>' +
    '<section class="card listcard"><div class="head"><h2>Темы курса</h2><span class="faint" style="font-size:12.5px">«главное» — 3 и больше заданий в сливе</span></div>' +
      TOPICS.map(function (t) {
        const s = topicStat(t); const nl = t.qs.filter(function (q) { return q.src === 'leak'; }).length;
        return '<a class="lrow' + (topicCourse(t).all ? ' done' : '') + '" href="#c/' + t.id + '"><span class="n">' + t.n + '</span><span><div class="t">' + esc(t.title) + ' ' + priChip(t) + '</div><div class="m">' + t.lectures + ' · кратко ~' + Math.round(t.min / 2) + ' мин' + (nl ? ' · ' + nl + ' в сливе' : '') + (S.read[t.id] ? ' · прочитано' : '') + '</div></span><span class="r">' + s.ok + '/' + s.n + '<small>верно</small></span></a>';
      }).join('') +
    '</section></div>' +
    '<div class="col">' +
      sprintCard('only-wide') +
      '<div class="tiles">' +
        '<a class="tile" href="#mistakes"><div class="head"><span class="ic">' + ico('redo') + (nb ? '<span class="alert"></span>' : '') + '</span>' + go() + '</div><h3>Ошибки исправить</h3><div class="row"><div class="big thin">' + nb + '</div>' + dots(String(nb), nb + ' на повтор') + '</div></a>' +
        '<a class="tile" href="#exam"><div class="head"><span class="ic">' + ico('exam') + '</span>' + go() + '</div><h3>Оценка за пробный</h3><div class="row"><div class="big thin">' + (S.exams.length ? gradeOf(S.exams[S.exams.length - 1].pct).n + '<small>/10</small>' : '—') + '</div>' + (S.exams.length ? '<span class="faint" style="font-size:12.5px;text-align:right">' + fmt(S.exams[S.exams.length - 1].score) + ' из ' + S.exams[S.exams.length - 1].max + ' баллов<br>лучшая ' + Math.max.apply(null, S.exams.map(function (e) { return gradeOf(e.pct).n; })) + '/10</span>' : '') + '</div></a>' +
      '</div>' +
      '<section class="card chartcard"><div class="head"><div class="ttl"><span class="ic">' + ico('chart') + '</span><h2>Верно по темам</h2></div><span class="chip out">% решённых</span></div>' + barsChart(TBY[(cur && cur.topics) ? cur.topics[0] : nextTopic().id] || nextTopic()) + '</section>' +
      '<section class="card chartcard line"><div class="head"><div class="ttl"><span class="ic">' + ico('exam') + '</span><h2>Пробные экзамены</h2></div>' + (S.exams.length ? '<a class="btn ghost" href="#exam">Ещё попытка</a>' : '') + '</div>' + lineChart() + '</section>' +
      '<section class="card glow green"><h2>Как устроен экзамен</h2><div class="mini-tbl"><span>Когда</span><span>22 декабря, 13:00 · 45 минут</span><span>Где</span><span>4309 — группы 1, 2 · 5105 — группы 3–5</span><span>Вес в итоговой оценке</span><span>40%, блокирующий</span><span>У другой группы</span><span>' + LEAKQ.length + ' заданий · ' + LEAKQ.reduce(function (a, q) { return a + q.pts; }, 0) + ' баллов</span></div>' +
        '<div class="tbl-wrap"><table class="tbl"><tr><th>Тип задания</th><th>На экране</th><th>Баллы</th></tr><tr><td>Один ответ</td><td>1 мин</td><td>1</td></tr><tr><td>Краткий ответ словосочетанием</td><td>1 мин</td><td>1</td></tr><tr><td>Несколько ответов</td><td>1,5 мин</td><td>2; одна ошибка или пропуск — 1</td></tr><tr><td>Соответствие</td><td>3 мин</td><td>3; одна ошибка — 2, две — 1, три — 0</td></tr><tr><td>Мини-кейс, всего один</td><td>6 мин</td><td>до 3, по полноте и точности</td></tr></table></div>' +
        '<p class="muted" style="font-size:13px;margin:0">Задание показывают на экране один раз, без повтора. Без материалов и телефонов (closed book), за нарушение — 0 за экзамен. С собой одна ручка и вода, ответы пишут в выданный бланк, черновик не нужен. При входе — карточка-пропуск, верхняя одежда — в гардероб. Запускают за 10 минут до начала, опоздавшим время не продлевают.</p>' +
        '<p class="faint" style="font-size:12.5px;margin:10px 0 0">Слив — задания другой группы с фото экрана, их ответы проверены по материалам. Всё остальное на платформе — не слив: составлено по материалам курса в том же формате.</p></section>' +
    '</div></div>';
}
let sprintTick;
function bindHome() {
  document.querySelectorAll('[data-step]').forEach(function (b) {
    b.onclick = function () { const k = b.dataset.step; const on = !S.plan[k]; if (on) S.plan[k] = 1; else delete S.plan[k]; if (on && !S.sprint) S.sprint = { t0: Date.now(), seen: Date.now() }; save(); const y = scrollY; route(); window.scrollTo(0, y); };
  });
  document.querySelectorAll('.sprint-start').forEach(function (b) { b.onclick = function () { S.sprint = S.sprint || {}; S.sprint.t0 = Date.now(); S.sprint.seen = Date.now(); save(); const y = scrollY; route(); window.scrollTo(0, y); }; });
  document.querySelectorAll('.sprint-pause').forEach(function (b) { b.onclick = function () { const s = S.sprint; s.acc = (s.acc || 0) + (Date.now() - s.t0); s.t0 = 0; save(); const y = scrollY; route(); window.scrollTo(0, y); }; });
  document.querySelectorAll('.sprint-reset').forEach(function (b) { b.onclick = function () { S.sprint = null; save(); const y = scrollY; route(); window.scrollTo(0, y); }; });
  clearInterval(sprintTick);
  if (S.sprint && S.sprint.t0) sprintTick = setInterval(function () { if (location.hash.slice(1) !== 'home' && location.hash) return clearInterval(sprintTick); document.querySelectorAll('.sprint-meter .big').forEach(function (n) { n.textContent = hm(sprintMin()); }); }, 30000);
}
function viewTopicsList() {
  return '<div class="view"><div class="card listcard"><div class="head"><h2>Темы курса</h2></div>' + TOPICS.map(function (t) { const s = topicStat(t); return '<a class="lrow' + (topicDone(t) ? ' done' : '') + '" href="#t/' + t.id + '"><span class="n">' + t.n + '</span><span><div class="t">' + esc(t.title) + '</div><div class="m">' + t.lectures + '</div></span><span class="r">' + s.ok + '/' + s.n + '</span></a>'; }).join('') + '</div></div>';
}

/* ── тема ───────────────────────────────────────── */
const GLOWS = ['green', 'orange', 'pink', 'violet'];
function topicHead(t, tab) {
  const s = topicStat(t); const nl = t.qs.filter(function (q) { return q.src === 'leak'; }).length;
  return '<header class="card glow ' + GLOWS[(t.n - 1) % 4] + ' thero topic' + (tab === 'q' ? ' qtab' : '') + '"><div><h1>' + esc(t.title) + '</h1><p class="lead">' + esc(t.lead) + '</p>' +
    '<div class="chips">' + priChip(t) + '<span class="chip out">' + t.lectures + '</span><span class="chip out">кратко ~' + Math.round(t.min / 2) + ' мин · полностью ~' + t.min + '</span><span class="chip out">' + t.qs.length + ' ' + plural(t.qs.length, 'задание', 'задания', 'заданий') + '</span>' + (nl ? '<span class="chip leak"><span class="dot"></span>' + nl + ' из сливов</span>' : '') + '<span class="chip lime num">' + s.ok + ' из ' + s.n + ' верно</span>' + (S.read[t.id] ? '<span class="chip mine">теория прочитана</span>' : '') + '</div></div>' +
    '<div class="no thin" aria-hidden="true">' + String(t.n).padStart(2, '0') + '</div></header>' +
    '<div class="tabbar"><nav class="tabs" aria-label="Режим"><a href="#t/' + t.id + '"' + (tab === 'th' ? ' aria-current="page"' : '') + '>Теория</a><a href="#t/' + t.id + '/q"' + (tab === 'q' ? ' aria-current="page"' : '') + '>Задания <span class="count">' + t.qs.length + '</span></a></nav>' +
    (tab === 'th' ? '<div class="seg2" role="group" aria-label="Объём теории"><button type="button" data-brief="1" aria-pressed="' + (S.short === true) + '">Кратко</button><button type="button" data-brief="0" aria-pressed="' + (S.short !== true) + '">Полностью</button></div>' : '') + '</div>';
}
function viewTheory(t) {
  const nx = TOPICS[TOPICS.indexOf(t) + 1]; const brief = S.short === true;
  const st = topicStat(t);
  const toc = '<aside class="toc"><div class="card"><div class="toc-h">В этой теме</div><ol>' + t.sections.map(function (s, si) { return '<li><a href="#t/' + t.id + '/s' + si + '">' + esc(s.h) + '</a></li>'; }).join('') + '<li><a href="#t/' + t.id + '/q">Задания по теме</a></li></ol>' +
    '<div class="toc-f">Верно ' + st.ok + ' из ' + t.qs.length + ' заданий</div><a class="btn pri" href="#t/' + t.id + '/q">К заданиям ' + ico('arrow') + '</a></div></aside>';
  return '<div class="view">' + topicHead(t, 'th') + '<div class="lesson"><div class="theory' + (brief ? ' brief' : '') + '">' +
    (brief ? '<p class="faint" style="margin:0 4px;font-size:13.5px">Режим «Кратко»: суть и схемы каждого раздела, ловушки и запоминалка. Определения и таблицы — по кнопке «Подробнее».</p>' : '') +
    t.sections.map(function (s, si) {
      return '<section class="card tsec" id="sec-' + si + '"><h2>' + esc(s.h) + '</h2><div class="simple"><b>Проще</b><span>' + esc(s.simple) + '</span></div>' + secVis(t, si) + (s.fig ? '<div class="figs">' + fixTables([].concat(s.fig).join('')) + '</div>' : '') +
        (brief ? '<details class="more"><summary>Подробнее для экзамена</summary><div class="body">' + fixTables(s.body) + '</div></details>' : '<div class="body">' + fixTables(s.body) + '</div>') + '</section>';
    }).join('') +
    '<div class="traps"><div class="card"><h2>Ловушки</h2><ul>' + t.traps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' +
    '<div class="card paper olive"><h2>Запоминалка</h2><p class="mnemo">' + esc(t.mnemonic) + '</p></div></div>' +
    '<div class="card endbar"><div><h3>' + (S.read[t.id] ? 'Тема прочитана' : 'Дочитала до конца?') + '</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Сразу проверь себя: вспоминание закрепляет лучше перечитывания.</p></div>' +
      '<div class="btns"><a class="btn pri" href="#t/' + t.id + '/q" data-read="' + t.id + '">Отметить и перейти к заданиям ' + ico('arrow') + '</a>' + (nx ? '<a class="btn ghost" href="#t/' + nx.id + '">Следующая тема</a>' : '') + '</div></div>' +
  '</div>' + toc + '</div></div>';
}

/* ── виджет вопроса ──────────────────────────────── */
function renderQ(host, q, opts) {
  opts = opts || {};
  const exam = !!opts.exam;
  const prev = S.q[q.id];
  const card = el('<article class="card qcard"><div class="qmeta">' + srcChip(q) + '<span class="chip">' + TYPE_NAME[q.t] + '</span><span class="chip out num">' + q.pts + ' ' + plural(q.pts, 'балл', 'балла', 'баллов') + '</span>' +
    (!exam && !opts.review && prev ? '<span class="chip ' + (prev.last ? 'lime' : '') + '">' + (prev.last ? 'раньше: верно' : 'раньше: ошибка') + '</span>' : '') + (q.ex && !exam ? '<span class="chip out">задание ' + q.ex + ' экзамена</span>' : '') + (q.list && !exam ? '<span class="chip out">вопрос № ' + q.list + '</span>' : '') + '</div>' +
    '<p class="qtext"></p><div class="qhint">' + TYPE_HINT[q.t] + '</div><div class="body"></div><div class="fbh" aria-live="polite"></div><div class="qfoot"><div class="btns l"></div><div class="btns r"></div></div></article>');
  card.querySelector('.qtext').textContent = q.q;
  if (q.t === 'fill') card.querySelector('.qtext').style.display = 'none';
  if (opts.theoryFirst && !exam) { const tb = theoryBox(q); if (tb) card.querySelector('.qhint').insertAdjacentHTML('afterend', '<div class="pretheory">' + tb + '</div>'); }
  host.innerHTML = ''; host.appendChild(card);
  const body = card.querySelector('.body'), fbh = card.querySelector('.fbh'), L = card.querySelector('.l'), R = card.querySelector('.r');
  let checked = false, getRes, reveal, ready;
  const prior = opts.prior;

  if (q.t === 'single' || q.t === 'multi') {
    const multi = q.t === 'multi'; const ans = multi ? q.a : [q.a];
    const order = prior && prior.order ? prior.order : q.src === 'leak' || q.src === 'past' ? q.o.map(function (_, i) { return i; }) : shuffle(q.o.map(function (_, i) { return i; }));
    const sel = new Set(prior && prior.sel ? prior.sel : []);
    const wrap = el('<div class="opts" role="' + (multi ? 'group' : 'radiogroup') + '"></div>'); body.appendChild(wrap);
    const btns = order.map(function (oi, k) {
      const b = el('<button type="button" class="opt' + (multi ? '' : ' radio') + '" role="' + (multi ? 'checkbox' : 'radio') + '" aria-checked="false"><span class="mk">' + (k + 1) + '</span><span class="otx"></span></button>');
      b.querySelector('.otx').textContent = q.o[oi];
      b.onclick = function () { if (checked) { b.classList.toggle('showx'); return; } if (multi) { sel.has(oi) ? sel.delete(oi) : sel.add(oi); } else { sel.clear(); sel.add(oi); } paint(); upd(); };
      wrap.appendChild(b); return b;
    });
    function paint() { btns.forEach(function (x, k) { const on = sel.has(order[k]); x.classList.toggle('sel', on); x.setAttribute('aria-checked', on); }); }
    paint();
    ready = function () { return sel.size > 0; };
    getRes = function () {
      let err = 0; sel.forEach(function (x) { if (ans.indexOf(x) < 0) err++; }); ans.forEach(function (a) { if (!sel.has(a)) err++; });
      const ok = !err; const sc = ok ? q.pts : multi ? Math.max(0, q.pts - err) : 0;
      return { ok: ok, score: sc, part: multi && !ok ? (err === 1 ? 'одна ошибка' : 'ошибок: ' + err) + ' · ' + ptsTxt(sc) + ' из ' + q.pts : '', state: { order: order, sel: Array.from(sel) } };
    };
    reveal = function () {
      btns.forEach(function (x, k) {
        const oi = order[k]; const isA = ans.indexOf(oi) >= 0; const mine = sel.has(oi);
        x.classList.add('locked'); x.setAttribute('aria-disabled', 'true'); x.classList.remove('sel');
        if (isA) { x.classList.add('right'); if (!mine) x.classList.add('missed'); }
        else if (mine) x.classList.add('wrong');
        if (x.querySelector('.oexp')) return;
        const tip = el('<span class="oexp ' + (isA ? 'ok' : 'bad') + '"><b></b><span></span></span>');
        tip.firstChild.textContent = (isA ? 'Верный вариант' : 'Неверный вариант') + (mine ? ' · твой ответ' : isA && multi ? ' · ты его не отметила' : '');
        tip.lastChild.textContent = (q.ox && q.ox[oi]) || (isA ? (q.x || '') : 'Не подходит. Верно: ' + ans.map(function (a) { return q.o[a]; }).join('; ') + '.');
        x.appendChild(tip);
      });
    };
  } else if (q.t === 'match') {
    const rights = []; q.pairs.forEach(function (p) { if (rights.indexOf(rightOf(p)) < 0) rights.push(rightOf(p)); }); (q.extra || []).forEach(function (e) { if (rights.indexOf(e) < 0) rights.push(e); });
    const ropts = prior && prior.ropts ? prior.ropts : shuffle(rights);
    const vals = prior && prior.vals ? prior.vals.slice() : q.pairs.map(function () { return ''; });
    let pick = null;
    const hint = el('<p class="faint" style="font-size:13px;margin:0">Нажми вариант ответа, затем ячейку. Нажатие на заполненную ячейку очищает её.</p>');
    body.appendChild(hint);
    const rows = q.pairs.map(function (p, i) {
      const r = el('<div class="mrow"><div class="l"></div><button type="button" class="slot"></button></div>');
      r.querySelector('.l').textContent = p[0];
      r.querySelector('.slot').onclick = function () { if (checked) return; if (pick != null) { vals[i] = pick; pick = null; } else vals[i] = ''; paintM(); upd(); };
      body.appendChild(r); return r;
    });
    const pool = el('<div class="pool" role="group" aria-label="Варианты ответов"></div>'); body.appendChild(pool);
    const chips = ropts.map(function (o) {
      const c = el('<button type="button" class="mchip" aria-pressed="false"></button>'); c.textContent = o;
      c.onclick = function () { if (checked) return; pick = pick === o ? null : o; paintM(); };
      pool.appendChild(c); return c;
    });
    function paintM() {
      rows.forEach(function (r, i) { const b = r.querySelector('.slot'); b.textContent = vals[i] || (pick != null ? 'Поставить сюда' : '— пусто —'); b.classList.toggle('filled', !!vals[i]); b.classList.toggle('target', pick != null); });
      chips.forEach(function (c) { c.setAttribute('aria-pressed', pick === c.textContent); c.classList.toggle('used', vals.indexOf(c.textContent) >= 0); });
    }
    paintM();
    ready = function () { return vals.every(Boolean); };
    getRes = function () {
      const hits = vals.filter(function (v, i) { return matchOk(q.pairs[i], v); }).length; const ok = hits === q.pairs.length;
      const sc = Math.max(0, q.pts - (q.pairs.length - hits));
      return { ok: ok, score: sc, part: hits + ' из ' + q.pairs.length + ' пар' + (ok ? '' : ' · ' + ptsTxt(sc) + ' из ' + q.pts), state: { ropts: ropts, vals: vals.slice() } };
    };
    reveal = function () {
      hint.remove(); pool.remove();
      rows.forEach(function (r, i) { const b = r.querySelector('.slot'); b.disabled = true; b.textContent = vals[i] || '— без ответа —'; const good = matchOk(q.pairs[i], vals[i]); r.classList.add(good ? 'right' : 'wrong'); if (!good) { const f = el('<div class="fix"></div>'); f.textContent = 'Верно: ' + rightOf(q.pairs[i]) + (q.pairs[i][2] ? ' (или ' + q.pairs[i][2].join(', ') + ')' : ''); r.appendChild(f); } });
    };
  } else if (q.t === 'order') {
    const cur = prior && prior.cur ? prior.cur.slice() : (function () { let s; do { s = shuffle(q.order.map(function (_, i) { return i; })); } while (q.order.length > 1 && s.every(function (v, i) { return v === i; })); return s; })();
    const list = el('<div class="olist"></div>'); body.appendChild(list);
    function draw(focusIdx, dir) {
      list.innerHTML = '';
      cur.forEach(function (oi, k) {
        const it = el('<div class="oitem"><span class="pos num">' + (k + 1) + '</span><span></span><span class="mv"><button type="button" aria-label="Выше">' + ico('up') + '</button><button type="button" aria-label="Ниже">' + ico('down') + '</button></span></div>');
        it.children[1].textContent = q.order[oi];
        const bu = it.querySelectorAll('button');
        bu[0].disabled = checked || k === 0; bu[1].disabled = checked || k === cur.length - 1;
        bu[0].onclick = function () { const x = cur[k - 1]; cur[k - 1] = cur[k]; cur[k] = x; draw(k - 1, 0); upd(); };
        bu[1].onclick = function () { const x = cur[k + 1]; cur[k + 1] = cur[k]; cur[k] = x; draw(k + 1, 1); upd(); };
        if (checked) it.classList.add(oi === k ? 'right' : 'wrong');
        list.appendChild(it);
        if (focusIdx === k) { const b = bu[dir]; (b.disabled ? bu[1 - dir] : b).focus(); }
      });
    }
    draw();
    ready = function () { return true; };
    getRes = function () { const hits = cur.filter(function (v, i) { return v === i; }).length; const ok = hits === cur.length; return { ok: ok, score: ok ? q.pts : 0, part: hits + ' из ' + cur.length + ' на своём месте', state: { cur: cur.slice() } }; };
    reveal = function () { draw(); };
  } else if (q.t === 'fill') {
    const wrap = el('<p class="fill-text"></p>'); body.appendChild(wrap);
    const inputs = [];
    q.q.split(/(\{\d\})/).forEach(function (p) {
      const m = p.match(/^\{(\d)\}$/);
      if (m) { const i = el('<input type="text" autocomplete="off" spellcheck="false" aria-label="Пропуск ' + m[1] + '">'); i.dataset.k = m[1] - 1; if (prior && prior.vals) i.value = prior.vals[inputs.length] || ''; i.oninput = upd; i.onkeydown = function (e) { if (e.key === 'Enter') checkBtn.click(); }; inputs.push(i); wrap.appendChild(i); }
      else wrap.appendChild(document.createTextNode(p));
    });
    const good = function (i) { return q.fill[+i.dataset.k].some(function (a) { return norm(a) === norm(i.value); }); };
    ready = function () { return inputs.every(function (i) { return i.value.trim(); }); };
    getRes = function () { const ok = inputs.every(good); return { ok: ok, score: ok ? q.pts : 0, state: { vals: inputs.map(function (i) { return i.value; }) } }; };
    reveal = function () { inputs.forEach(function (i) { i.disabled = true; i.classList.add(good(i) ? 'right' : 'wrong'); }); };
  } else if (q.t === 'open') {
    const ta = el('<textarea placeholder="Ответ своими словами. Сомневаешься — всё равно попробуй: попытка вспомнить укрепляет память." aria-label="Ваш ответ"></textarea>');
    if (prior && prior.text) ta.value = prior.text; ta.oninput = upd; body.appendChild(ta);
    const keys = q.keys.map(function (k) { const p = k.split('|'); return { t: p[0], st: p[1].split(',').map(norm).filter(Boolean) }; });
    ready = function () { return ta.value.trim().length > 0; };
    getRes = function () {
      const wc = ta.value.trim().split(/\s+/).filter(Boolean).length;
      if (wc < 6) return { ok: false, score: 0, part: 'слишком коротко: напиши хотя бы два предложения', hits: keys.map(function () { return false; }), state: { text: ta.value } };
      const v = norm(ta.value); const hits = keys.map(function (k) { return k.st.some(function (s) { return v.indexOf(s) >= 0; }); });
      const n = hits.filter(Boolean).length; const need = Math.max(1, Math.ceil(keys.length * 0.8));
      const sc = Math.round(q.pts * Math.min(1, n / need) * 2) / 2;
      return { ok: sc >= q.pts, score: sc, part: n + ' из ' + keys.length + ' ключевых мыслей', hits: hits, state: { text: ta.value } };
    };
    reveal = function () { ta.disabled = true; };
    card._keysHtml = function (h) { return '<ul class="keys">' + keys.map(function (k, i) { return '<li class="' + (h && h[i] ? 'hit' : '') + '">' + esc(k.t) + '</li>'; }).join('') + '</ul>'; };
  }

  const checkBtn = el('<button type="button" class="btn pri">' + (exam ? 'Ответить' : 'Проверить') + '</button>');
  const skipBtn = el('<button type="button" class="btn ghost">' + (exam ? 'Пропустить' : 'Не знаю, покажи ответ') + '</button>');
  function upd() { checkBtn.disabled = !ready(); if (exam && opts.onDraft) opts.onDraft(getRes().state); }
  R.appendChild(checkBtn); L.appendChild(skipBtn);
  if (opts.prev) { const pb = el('<button type="button" class="btn ghost">' + ico('back') + 'Назад</button>'); pb.onclick = opts.prev; L.insertBefore(pb, skipBtn); }
  checkBtn.disabled = !ready();

  function feedback(res, skipped) {
    const cls = skipped ? 'info' : res.ok ? 'ok' : (res.score > 0 ? 'part' : 'bad');
    const st = skipped ? 'Правильный ответ' : res.ok ? 'Верно' : (res.score > 0 ? 'Частично' : 'Неверно');
    let h = '<div class="fb ' + cls + '"><div class="fbtop"><div class="st">' + st + (res.part && !skipped ? ' · ' + res.part : '') + (q.t === 'open' && !skipped ? ' · ' + fmt(res.score) + ' из ' + q.pts : '') + '</div></div>';
    if (q.t === 'open') {
      h += '<div>Ключевые мысли, которые ждёт проверяющий:</div>' + card._keysHtml(skipped ? null : res.hits) + '<div class="model"><b>Образцовый ответ.</b> ' + esc(q.model) + '</div>';
      if (!skipped) h += '<div class="selfgrade"><span class="faint" style="font-size:13px">Проверка ищет ключевые слова. Оцени себя честно:</span><button type="button" class="btn" data-g="1">Полностью</button><button type="button" class="btn" data-g="0.5">Наполовину</button><button type="button" class="btn" data-g="0">Ноль</button></div>';
    } else h += correctHtml(q);
    if (q.t === 'single' || q.t === 'multi') h += '<div class="ohint">Наведи курсор на любой вариант (на телефоне — нажми на него): покажу, почему он верный или неверный.</div>';
    if (q.x) h += '<div class="why"><b>Почему так.</b> ' + esc(q.x) + '</div>';
    if (q.doubt) h += '<div class="doubt"><b>Спорный момент.</b> ' + esc(q.doubt) + '</div>';
    if (!opts.noTheory && !opts.theoryFirst) h += theoryBox(q);
    fbh.innerHTML = h + '</div>';
    fbh.querySelectorAll('[data-g]').forEach(function (b) {
      b.onclick = function () {
        const g = +b.dataset.g; res.score = q.pts * g; res.ok = g === 1; res.self = true;
        fbh.querySelectorAll('[data-g]').forEach(function (x) { x.classList.toggle('pri', x === b); });
        const fb = fbh.querySelector('.fb'); fb.className = 'fb ' + (g === 1 ? 'ok' : g > 0 ? 'part' : 'bad');
        fb.querySelector('.st').textContent = (g === 1 ? 'Верно' : g > 0 ? 'Частично' : 'Неверно') + ' · твоя оценка · ' + fmt(res.score) + ' из ' + q.pts;
        if (opts.onRegrade) opts.onRegrade(res);
      };
    });
  }
  function nextBtn() {
    if (!opts.next) return;
    const nb = el('<button type="button" class="btn pri">' + opts.nextLabel + ' ' + ico('arrow') + '</button>'); nb.onclick = opts.next; R.appendChild(nb);
    const top = fbh.querySelector('.fbtop');
    if (top) { const tb = el('<button type="button" class="btn pri nx">' + opts.nextLabel + ' ' + ico('arrow') + '</button>'); tb.onclick = opts.next; top.appendChild(tb); tb.focus({ preventScroll: true }); }
    const r = fbh.getBoundingClientRect(); if (r.top > innerHeight * 0.5) window.scrollTo({ top: scrollY + r.top - 96, behavior: 'smooth' });
  }
  checkBtn.onclick = function () {
    if (checked || !ready()) return;
    const res = getRes();
    if (exam) { opts.onAnswer && opts.onAnswer(res); return; }
    checked = true; reveal(); feedback(res, false); L.innerHTML = ''; checkBtn.remove();
    opts.onAnswer && opts.onAnswer(res); nextBtn();
  };
  skipBtn.onclick = function () {
    if (exam) { opts.onSkip && opts.onSkip(); return; }
    if (checked) return; checked = true;
    const res = { ok: false, score: 0 };
    reveal(); feedback(res, true); L.innerHTML = ''; checkBtn.remove();
    opts.onAnswer && opts.onAnswer(res, true); nextBtn();
  };
  return {
    reveal: function (res) { checked = true; reveal(); feedback(res, false); L.innerHTML = ''; R.innerHTML = ''; },
    timeUp: function () { if (checked) return; checked = true; const r = getRes(); if (ready() || r.score > 0) opts.onAnswer && opts.onAnswer(r); else opts.onSkip && opts.onSkip(); }
  };
}

document.addEventListener('keydown', function (e) {
  const t = e.target, tag = t && t.tagName;
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && (tag === 'TEXTAREA' || tag === 'INPUT')) { const c = t.closest('.qcard'); const b = c && c.querySelector('.qfoot .btns.r .btn.pri'); if (b && !b.disabled) { e.preventDefault(); b.click(); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey || tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
  const cards = document.querySelectorAll('#main .qcard'); if (cards.length !== 1) return; const c = cards[0];
  if (/^[1-9]$/.test(e.key)) { const o = c.querySelectorAll('.opts .opt')[+e.key - 1]; if (o && !o.disabled && !o.classList.contains('locked')) { e.preventDefault(); o.click(); } return; }
  if (e.key === 'Enter' && !(t.closest && t.closest('button, a, summary, .opt'))) { const b = c.querySelector('.fbtop .nx') || c.querySelector('.qfoot .btns.r .btn.pri'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
});

/* ── прогон заданий (позиция и отметки сохраняются) ── */
function runner(host, list, o) {
  o = o || {};
  const key = o.key;
  function status(q) { const r = S.q[q.id]; return r ? (r.last ? 'ok' : 'bad') : ''; }
  let i = key && S.pos[key] != null && S.pos[key] < list.length ? S.pos[key] : list.findIndex(function (q) { return status(q) !== 'ok'; });
  if (i < 0) i = 0;
  function dotsHtml() {
    if (list.length < 2) return '';
    const d = '<div class="progress-dots" aria-label="Задания">' + list.map(function (q, k) {
      return '<button type="button" data-k="' + k + '" class="' + status(q) + (k === i ? ' cur' : '') + '" aria-label="Задание ' + (k + 1) + '">' + (k + 1) + '</button>';
    }).join('') + '</div>';
    return list.length > 40 ? '<details class="dots-fold"><summary>Перейти к заданию по номеру</summary>' + d + '</details>' : d;
  }
  function toTop() { const y = host.getBoundingClientRect().top + scrollY - 80; if (scrollY > y || y - scrollY > innerHeight * 0.35) window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' }); }
  function show() {
    if (i >= list.length) return finish();
    if (key) { S.pos[key] = i; save(); }
    const q = list[i];
    host.innerHTML = '<div class="runner"><div class="rhead"><span class="faint num">Задание ' + (i + 1) + ' из ' + list.length + (o.topicLabel ? ' · ' + esc(q.topic.short) : '') + (o.label ? ' · ' + esc(o.label(q)) : '') + '</span><span class="faint num" id="rcount">верно ' + solved(list) + ' из ' + list.length + '</span></div>' + dotsHtml() + '<div class="qhost"></div></div>';
    host.querySelectorAll('.progress-dots button').forEach(function (b) { b.onclick = function () { i = +b.dataset.k; show(); }; });
    renderQ(host.querySelector('.qhost'), q, {
      noTheory: o.noTheory, theoryFirst: o.theoryFirst,
      onAnswer: function (res) {
        record(q, res.ok, o.box); paintNav(curNav); paintRail(curSide); if (o.onTick) o.onTick(res.ok, q);
        const d = host.querySelector('.progress-dots button[data-k="' + i + '"]'); if (d) d.className = (res.ok ? 'ok' : 'bad') + ' cur';
        const c = host.querySelector('#rcount'); if (c) c.textContent = 'верно ' + solved(list) + ' из ' + list.length;
        if (key) { S.pos[key] = i + 1; save(); }
      },
      onRegrade: function (res) { const r = S.q[q.id]; if (r) { r.last = res.ok ? 1 : 0; if (res.ok) delete S.box[q.id]; else S.box[q.id] = 0; save(); paintNav(curNav); paintRail(curSide); if (o.onTick) o.onTick(); }
        const d = host.querySelector('.progress-dots button[data-k="' + i + '"]'); if (d) d.className = (res.ok ? 'ok' : 'bad') + ' cur';
        const c = host.querySelector('#rcount'); if (c) c.textContent = 'верно ' + solved(list) + ' из ' + list.length; },
      next: i + 1 >= list.length && o.onEnd ? o.onEnd : function () { i++; show(); toTop(); },
      nextLabel: i + 1 < list.length ? 'Дальше' : (o.endLabel || 'Итог')
    });
  }
  function finish() {
    if (key) { S.pos[key] = 0; save(); }
    const ok = solved(list);
    host.innerHTML = '<div class="runner"><div class="card glow green empty"><div class="big">' + dots(ok + '/' + list.length, ok + ' из ' + list.length) + '</div><h2>' + (ok === list.length ? 'Всё верно' : 'Круг пройден') + '</h2><p class="muted">Верно ' + ok + ' из ' + list.length + '.' + (o.err ? ' Верно решённые ушли в «Исправлено».' : ok < list.length ? ' Ошибки уже в разделе «Ошибки».' : '') + '</p><div class="btns" style="justify-content:center"><button type="button" class="btn pri" id="again">Пройти ещё раз</button>' + (o.after || '') + '</div></div></div>';
    host.querySelector('#again').onclick = function () { i = 0; if (o.reshuffle) list = o.reshuffle(); if (!list.length) return route(); show(); toTop(); };
  }
  show();
}
function viewQuiz(t) { return '<div class="view">' + topicHead(t, 'q') + '<div id="qroot"></div></div>'; }
function bindQuiz(t) {
  const nx = TOPICS[TOPICS.indexOf(t) + 1]; const order = { leak: 0, mine: 1, test: 2, case: 3, list: 4 };
  const list = t.qs.slice().sort(function (a, b) { return order[a.src] - order[b.src]; });
  runner(document.getElementById('qroot'), list, { key: 't:' + t.id, after: nx ? '<a class="btn" href="#t/' + nx.id + '">Следующая тема</a>' : '<a class="btn" href="#exam">К пробному экзамену</a>' });
}

/* ── банк заданий ────────────────────────────────── */
function parseBank(r) { const p = r.split('/'); return { src: p[1] || 'all', type: p[2] || 'all' }; }
function pool(f) { const l = ALLQ.filter(function (q) { return (f.src === 'all' || q.src === f.src) && (f.type === 'all' || q.t === f.type); }); if (f.src === 'leak') l.sort(function (a, b) { return a.ex - b.ex; }); if (f.src === 'twin') l.sort(function (a, b) { return a.of - b.of; }); if (f.src === 'past') l.sort(function (a, b) { return a.test - b.test || a.num - b.num; }); if (f.src === 'list') l.sort(function (a, b) { return a.list - b.list; }); return l; }
function viewBank(r) {
  const f = parseBank(r); const list = pool(f);
  const cnt = function (s, ty) { return pool({ src: s, type: ty }).length; };
  const title = f.src === 'leak' ? 'Слив экзамена' : f.src === 'past' ? 'Слив прошлых лет' : f.src === 'list' ? 'Вопросы к экзамену' : f.src === 'mine' ? 'Задания по темам' : f.src === 'case' ? 'Мини-кейсы' : f.src === 'test' ? 'Тест группы' : f.src === 'twin' ? 'Похоже на слив' : 'Все задания';
  const lead = f.src === 'leak' ? 'Задания экзамена другой группы, переписанные с фото экрана, в том же порядке. Ответы одногруппников проверены по материалам курса; где они ошибались или вопрос спорный, это написано в разборе.'
    : f.src === 'past' ? 'Слив прошлых лет: вопросы тестов по темам курса с ответами, которые засчитала платформа теста. Порядок — по тестам. Где ключ в сливе не подтверждён, это сказано в разборе («Спорный момент»).'
    : f.src === 'test' ? 'Вопросы из теста, который собрала группа. Ответы проверены по материалам курса.'
    : f.src === 'twin' ? 'К каждому заданию слива экзамена — три похожих: та же теория и то же правило, но другая компания, должность или пример, и ответ обычно другой. Так проверяется, что понимаешь правило, а не помнишь ответ. Порядок — как в сливе.'
    : f.src === 'list' ? 'Официальный список вопросов к экзамену. Ответь своими словами, потом сверь с образцовым ответом и ключевыми мыслями.'
    : f.src === 'leak' || f.src === 'all' ? 'Фильтруй по источнику и типу задания. Порядок — по темам курса.'
    : 'Не слив: задания составлены по материалам курса в формате экзамена. Порядок — по темам курса.';
  return '<div class="view"><header class="card glow ' + (f.src === 'leak' || f.src === 'past' || f.src === 'twin' ? 'orange' : f.src === 'list' ? 'violet' : 'green') + ' thero"><div><h1>' + title + '</h1><p class="lead">' + lead + '</p>' +
    '<div class="filters" role="group" aria-label="Источник" style="margin-bottom:8px">' + [['all', 'Все'], ['leak', SRC.leak], ['twin', SRC.twin], ['past', SRC.past], ['list', 'Вопросы к экзамену'], ['mine', 'Задания по темам'], ['case', 'Мини-кейсы'], ['test', SRC.test]].filter(function (s) { return s[0] === 'all' || s[0] === f.src || cnt(s[0], f.type) > 0; }).map(function (s) { return '<a class="fchip" href="#bank/' + s[0] + '/' + f.type + '" aria-pressed="' + (f.src === s[0]) + '">' + s[1] + '<span class="c">' + cnt(s[0], f.type) + '</span></a>'; }).join('') + '</div>' +
    '<div class="filters" role="group" aria-label="Тип">' + [['all', 'Любой тип']].concat(Object.keys(TYPE_NAME).map(function (k) { return [k, TYPE_NAME[k]]; })).filter(function (s) { return s[0] === 'all' || s[0] === f.type || cnt(f.src, s[0]) > 0; }).map(function (s) { return '<a class="fchip" href="#bank/' + f.src + '/' + s[0] + '" aria-pressed="' + (f.type === s[0]) + '">' + s[1] + '<span class="c">' + cnt(f.src, s[0]) + '</span></a>'; }).join('') + '</div></div>' +
    '<div class="no thin" aria-hidden="true">' + solved(list) + '/' + list.length + '</div></header><div id="qroot">' + (list.length ? '' : '<div class="card empty"><h2>Таких заданий нет</h2><p class="muted">Смени фильтр.</p></div>') + '</div></div>';
}
function bindBank(r) { const f = parseBank(r); const list = pool(f); if (list.length) runner(document.getElementById('qroot'), list, { topicLabel: true, key: 'b:' + f.src + ':' + f.type, label: f.src === 'past' ? function (q) { return 'тест ' + q.test + ', вопрос ' + q.num; } : f.src === 'twin' ? twinLbl : null }); }


/* ── курс: короткая теория → сразу задания → тренажёр темы ── */
const CLOSED = { single: 1, multi: 1, match: 1, order: 1, fill: 1 };
const STEP_RANK = { mine: 0, test: 1, past: 2, leak: 3 };
const TRAIN_RANK = { leak: 0, past: 1, test: 2, mine: 3 };
function pickStepQs(pool) {
  const out = [], types = {};
  pool.forEach(function (q) { if (out.length < 3 && !types[q.t]) { types[q.t] = 1; out.push(q); } });
  pool.forEach(function (q) { if (out.length < 3 && out.indexOf(q) < 0) out.push(q); });
  return out;
}
function courseSteps(t) {
  if (t._steps) return t._steps;
  const per = t.sections.map(function () { return []; });
  t.qs.forEach(function (q) { if (!CLOSED[q.t] || q.src === 'twin') return; const i = theoryFor(q); if (i != null) per[i].push(q); });
  per.forEach(function (l) { l.sort(function (a, b) { return STEP_RANK[a.src] - STEP_RANK[b.src]; }); });
  const steps = []; let cur = null;
  t.sections.forEach(function (s, i) {
    if (!cur) cur = { secs: [], pool: [] };
    cur.secs.push(i); cur.pool = cur.pool.concat(per[i]);
    if (cur.pool.length >= 2 || cur.secs.length >= 2) { steps.push(cur); cur = null; }
  });
  if (cur) { if (steps.length && !cur.pool.length && cur.secs.length === 1 && steps[steps.length - 1].secs.length < 2) steps[steps.length - 1].secs.push(cur.secs[0]); else steps.push(cur); }
  const used = {};
  steps.forEach(function (st, k) { st.k = k; st.qs = pickStepQs(st.pool); st.qs.forEach(function (q) { used[q.id] = 1; }); st.title = st.secs.map(function (i) { return t.sections[i].h; }).join(' · '); });
  t._train = t.qs.filter(function (q) { return CLOSED[q.t] && !used[q.id] && (q.src === 'mine' || q.src === 'test'); }).sort(function (a, b) { return TRAIN_RANK[a.src] - TRAIN_RANK[b.src]; });
  t._cases = t.qs.filter(function (q) { return q.src === 'case'; });
  return (t._steps = steps);
}
function trainOf(t) { courseSteps(t); return t._train; }
function allSolved(list) { return list.length > 0 && list.every(function (q) { const r = S.q[q.id]; return r && r.last; }); }
function stepDoneT(t, st) { return st.qs.length ? allSolved(st.qs) : !!S.read['c:' + t.id + ':' + st.k]; }
function trainDone(t) { const l = trainOf(t); return !l.length || solved(l) >= Math.ceil(l.length * 0.8); }
/* Порядок курса: три части по весу в сливах (слив экзамена ×6 + слив прошлых лет), внутри части — по номеру темы. */
function pastN(t) { return t.qs.filter(function (q) { return q.src === 'past'; }).length; }
function weightT(t) { return leakN(t) * 6 + pastN(t); }
function tierOf(t) { const r = TOPICS.slice().sort(function (a, b) { return weightT(b) - weightT(a) || a.n - b.n; }).indexOf(t); return r < 5 ? 1 : r < 10 ? 2 : 3; }
const TIERS = [
  [1, 'Часть 1 · главное', 'Чаще всего в сливах', 'Больше всего заданий в сливе экзамена другой группы и в тестах прошлых лет. Начни с этих тем.'],
  [2, 'Часть 2 · важно', 'Встречались в сливах', 'Задания по этим темам тоже были, но реже.'],
  [3, 'Часть 3 · быстро', 'Пройти по схемам', 'В сливах почти не было. Достаточно схем, «Главного» и заданий урока.']
];
function courseOrder() { return TOPICS.slice().sort(function (a, b) { return tierOf(a) - tierOf(b) || a.n - b.n; }); }
function nextInCourse(t) { const o = courseOrder(); return o[o.indexOf(t) + 1] || null; }
/* Слив по теме: задания слива экзамена (по номеру) и слива прошлых лет (по тесту и вопросу). */
function leakOf(t) {
  if (!t._leak) t._leak = t.qs.filter(function (q) { return q.src === 'leak' || (q.src === 'past' && CLOSED[q.t]); }).sort(function (a, b) { return (a.src === 'leak' ? 0 : 1) - (b.src === 'leak' ? 0 : 1) || (a.ex || 0) - (b.ex || 0) || (a.test || 0) - (b.test || 0) || (a.num || 0) - (b.num || 0); });
  return t._leak;
}
/* Похоже на слив: та же теория, что в задании слива, но другой пример. Отдельный шаг после «Слива по теме». */
function twinOf(t) { if (!t._twin) t._twin = t.qs.filter(function (q) { return q.src === 'twin'; }).sort(function (a, b) { return a.of - b.of; }); return t._twin; }
function twinDone(t) { const l = twinOf(t); return !l.length || solved(l) >= Math.ceil(l.length * 0.8); }
function twinLbl(q) { return 'похоже на задание ' + q.of + ' слива'; }
function leakDone(t) { const l = leakOf(t); return !l.length || solved(l) >= Math.ceil(l.length * 0.8); }
function topicCourse(t) {
  const st = courseSteps(t); const d = st.filter(function (x) { return stepDoneT(t, x); }).length;
  return { steps: st.length, done: d, train: solved(trainOf(t)), trainN: trainOf(t).length, leak: solved(leakOf(t)), leakN: leakOf(t).length, twin: solved(twinOf(t)), twinN: twinOf(t).length, all: d === st.length && trainDone(t) && leakDone(t) && twinDone(t) };
}
function courseNext() {
  const CO = courseOrder();
  for (let i = 0; i < CO.length; i++) {
    const t = CO[i]; const st = courseSteps(t);
    for (let k = 0; k < st.length; k++) if (!stepDoneT(t, st[k])) return { t: t, k: k, href: '#c/' + t.id + '/' + k, title: 'Тема ' + t.n + ' · урок ' + (k + 1) + ' из ' + st.length, sub: st[k].title };
    if (!leakDone(t)) return { t: t, k: 'leak', href: '#c/' + t.id + '/leak', title: 'Тема ' + t.n + ' · слив по теме', sub: t.short + ': слив экзамена и прошлых лет' };
    if (!twinDone(t)) return { t: t, k: 'twin', href: '#c/' + t.id + '/twin', title: 'Тема ' + t.n + ' · похоже на слив', sub: t.short + ': та же теория, другие примеры' };
    if (!trainDone(t)) return { t: t, k: 'train', href: '#c/' + t.id + '/train', title: 'Тема ' + t.n + ' · тренажёр', sub: t.short + ': новые задания' };
  }
  return null;
}
function coursePct() {
  let all = 0, d = 0; TOPICS.forEach(function (t) { const c = topicCourse(t), w = c.twinN ? 1 : 0; all += c.steps + 2 + w; d += c.done + (leakDone(t) ? 1 : 0) + (trainDone(t) ? 1 : 0) + (w && twinDone(t) ? 1 : 0); });
  return Math.round(d / all * 100);
}
function lessonsDone() { let a = 0, d = 0; TOPICS.forEach(function (t) { const c = topicCourse(t); a += c.steps; d += c.done; }); return { a: a, d: d }; }
/* Таблицы в теории — в обёртке с прокруткой, чтобы колонки не съезжали. */
function fixTables(html) { return String(html || '').replace(/<table class="tbl">/g, '<div class="tbl-wrap"><table class="tbl">').replace(/<\/table>/g, '</table></div>'); }

/* ── схемы к разделам (window.FIGS) ── */
const FIGS = window.FIGS || {};
const PAL = ['lime', 'violet', 'amber', 'sky', 'rose', 'mint', 'olive', 'sand'];
function figCell(x, k, extra) {
  return '<div class="si c-' + PAL[k % PAL.length] + (extra ? ' ' + extra : '') + '">' + (x.k ? '<span class="sk">' + esc(x.k) + '</span>' : '') + (x.t ? '<span class="sw">' + esc(x.t) + '</span>' : '') + '<b>' + esc(x.h) + '</b>' + (x.d ? '<span class="sd">' + esc(x.d) + '</span>' : '') + '</div>';
}
function figHtml(f) {
  const it = f.items || []; let body = '';
  if (f.kind === 'flow' || f.kind === 'timeline' || f.kind === 'cycle') {
    body = '<div class="sflow">' + it.map(function (x, k) { return '<div class="sstep"><span class="sn">' + (k + 1) + '</span>' + figCell(x, k) + '</div>'; }).join('<i class="sarr" aria-hidden="true"></i>') + '</div>' + (f.kind === 'cycle' ? '<div class="sloop" aria-hidden="true"><span>↻ и снова к шагу 1</span></div>' : '');
  } else if (f.kind === 'pyramid' || f.kind === 'funnel') {
    const n = it.length; const rows = f.kind === 'pyramid' ? it.map(function (x, k) { return [x, k]; }).reverse() : it.map(function (x, k) { return [x, k]; });
    body = '<div class="spyr">' + rows.map(function (r, j) { const w = f.kind === 'pyramid' ? 46 + Math.round(54 * j / Math.max(1, n - 1)) : 100 - Math.round(54 * j / Math.max(1, n - 1)); return '<div class="prow" style="width:' + w + '%">' + figCell(r[0], r[1]) + '</div>'; }).join('') + '</div>' + (f.kind === 'pyramid' ? '<div class="sax">↑ снизу вверх: сначала основание</div>' : '');
  } else if (f.kind === 'scale') {
    const n = it.length;
    body = '<div class="sscale">' + it.map(function (x, k) { return '<div class="sstep" style="--up:' + (n - 1 - k) + '">' + figCell(x, k) + '</div>'; }).join('') + '</div>' + (f.from || f.to ? '<div class="saxis"><span>' + esc(f.from || '') + '</span><i></i><span>' + esc(f.to || '') + '</span></div>' : '');
  } else if (f.kind === 'types') {
    body = '<div class="stypes">' + it.map(function (x, k) { return figCell(x, k); }).join('') + '</div>';
  } else if (f.kind === 'hub') {
    body = '<div class="shub"><div class="hc">' + esc(f.center) + '</div><div class="hl" aria-hidden="true"></div><div class="stypes">' + it.map(function (x, k) { return figCell(x, k, 'hb'); }).join('') + '</div></div>';
  } else if (f.kind === 'formula') {
    body = '<div class="sform">' + it.map(function (x, k) { return figCell(x, k) + (k < it.length - 1 ? '<span class="op">' + esc(f.ops[k]) + '</span>' : ''); }).join('') + '</div>';
  } else if (f.kind === 'compare') {
    body = '<div class="scomp" style="--n:' + f.cols.length + '">' + f.cols.map(function (c, k) { return '<div class="si c-' + PAL[k % PAL.length] + '"><b>' + esc(c.h) + '</b><ul>' + c.items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>';
  } else if (f.kind === 'matrix') {
    const C = f.cols.length;
    body = '<div class="smx-wrap">' + (f.y ? '<div class="smx-y"><span>' + esc(f.y) + ' ↑</span></div>' : '') + '<div class="smx" style="--c:' + C + '"><span></span>' + f.cols.map(function (c) { return '<span class="mh">' + esc(c) + '</span>'; }).join('') +
      f.rows.map(function (r, a) { return '<span class="mr">' + (f.y ? '<i class="myl">' + esc(f.y) + ': </i>' : '') + esc(r) + '</span>' + f.cells[a].map(function (cell, b) { return figCell({ h: cell.h, d: cell.d, t: (f.x ? f.x + ': ' : '') + f.cols[b] }, a * C + b, 'mcell'); }).join(''); }).join('') + '</div>' + (f.x ? '<div class="smx-x">' + esc(f.x) + ' →</div>' : '') + '</div>';
  }
  return '<figure class="sch sch-' + f.kind + '"><figcaption><span class="chip">схема</span>' + esc(f.title) + '</figcaption>' + body + (f.note ? '<p class="snote">' + esc(f.note) + '</p>' : '') + '</figure>';
}
/* Ловушки темы — к разделу с наибольшим пересечением слов. */
function secSt(sec) { if (!sec._st) { sec._st = {}; stems(sec.h + ' ' + sec.simple + ' ' + plainOf(sec.body)).forEach(function (w) { sec._st[w] = (sec._st[w] || 0) + 1; }); sec._hs = stems(sec.h); } return sec._st; }
function trapsBySec(t) {
  if (t._trs) return t._trs; const m = {};
  (t.traps || []).forEach(function (tx) {
    const want = {}; stems(tx).forEach(function (w) { want[w] = 1; });
    let best = 0, bs = -1;
    t.sections.forEach(function (sec, i) { const st = secSt(sec); let sc = 0; Object.keys(want).forEach(function (w) { if (st[w]) sc += 1 + Math.min(2, st[w] / 4); }); sec._hs.forEach(function (w) { if (want[w]) sc += 3; }); if (sc > bs) { bs = sc; best = i; } });
    (m[best] = m[best] || []).push(tx);
  });
  return (t._trs = m);
}
function secVis(t, i) { const F = FIGS[t.id + ':' + i]; if (!F) return ''; return (F.figs || []).map(figHtml).join('') + (F.key ? '<div class="keyc"><b>Главное</b><ul>' + F.key.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') + (F.mem ? '<div class="bnote mem"><b>Как запомнить</b><span>' + esc(F.mem) + '</span></div>' : ''); }
function lessonSec(t, i, solo) {
  const s = t.sections[i], F = FIGS[t.id + ':' + i], tr = trapsBySec(t)[i] || [];
  return '<section class="lsec" id="sec-' + i + '">' + (solo ? '' : '<h2>' + esc(s.h) + '</h2>') +
    '<div class="simple"><b>Суть</b><span>' + esc(s.simple) + '</span></div>' +
    (F && F.figs ? F.figs.map(figHtml).join('') : '') +
    (F && F.key ? '<div class="keyc"><b>Главное</b><ul>' + F.key.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') +
    (F && F.mem ? '<div class="bnote mem"><b>Как запомнить</b><span>' + esc(F.mem) + '</span></div>' : '') +
    tr.map(function (x) { return '<div class="bnote trap"><b>Ловушка</b><span>' + esc(x) + '</span></div>'; }).join('') +
    '<details class="lmore"' + (F && !S.fullText ? '' : ' open') + '><summary>' + (F ? 'Читать подробно' : 'Текст раздела') + '</summary><div class="body">' + fixTables(s.body) + '</div></details></section>';
}
function stepLeakQs(t, x) { return t.qs.filter(function (q) { return q.src === 'leak' && x.secs.indexOf(theoryFor(q)) >= 0; }); }
function stepMin(t, x) { return x.secs.length * 3 + x.qs.length; }
function cut(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).replace(/[\s,;:—-]+\S*$/, '') + '…' : s; }
function lstate(d, part) { return d ? 'done' : part ? 'part' : ''; }

/* ── страница курса (как курс финучёта) ── */
function drillBest(tp) { const d = (S.drill || {})[tp] || {}; return d.best || 0; }
const DRILL = [['single', 'Один ответ', '1 минута на экране · 1 балл'], ['multi', 'Несколько ответов', '1,5 минуты · 2 балла, одна ошибка или пропуск — 1 балл. Проверяй каждый вариант отдельно'], ['match', 'Соответствие', '3 минуты · 3 балла, каждая ошибка — минус балл. Понятия с определениями, авторы с моделями'], ['fill', 'Вписать термин', '1 минута · 1 балл. Краткий ответ словосочетанием: термин по определению']];
const DRILL_GOAL = 8;
function examBest(mode) { return (S.exams || []).filter(function (e) { return (e.mode || 'leak') === mode; }).reduce(function (m, e) { return Math.max(m, gradeOf(e.pct).n); }, 0); }
/* ── Быстрый маршрут: только главные темы (часть 1 курса) ──
   В каждой теме — только уроки, по разделам которых были задания слива экзамена или прошлых лет, потом слив по теме.
   В конце — пробный экзамен «вариант другой группы» и «Ошибки». */
function fastOn() { return S.route !== 'full'; }
function fastTopics() { return courseOrder().filter(function (t) { return tierOf(t) === 1; }); }
function hm(min) { min = Math.round(min); const h = Math.floor(min / 60), m = min % 60; return h ? h + ' ч' + (m ? ' ' + m + ' мин' : '') : m + ' мин'; }
function fastItems() {
  if (!S.fastT0) { S.fastT0 = Date.now(); save(); }
  const out = [];
  fastTopics().forEach(function (t) {
    const sec = {}; leakOf(t).forEach(function (q) { const i = theoryFor(q); if (i != null) sec[i] = 1; });
    courseSteps(t).forEach(function (x) {
      if (!x.secs.some(function (i) { return sec[i]; })) return;
      const d = stepDoneT(t, x);
      out.push({ t: t, kind: 'step', href: '#c/' + t.id + '/' + x.k, n: x.k + 1, title: 'Урок ' + (x.k + 1) + ' · ' + x.title, sub: cut(t.sections[x.secs[0]].simple, 150), done: d, part: solved(x.qs) > 0, min: d ? 0 : Math.max(2, stepMin(t, x) - solved(x.qs)), cnt: x.qs.length ? solved(x.qs) + '/' + x.qs.length : '' });
    });
    const l = leakOf(t); if (!l.length) return;
    // задания слива, которые стоят в уроках маршрута, решаются там — в оценку времени слива не входят
    const inStep = {}; out.forEach(function (f) { if (f.t === t && f.kind === 'step' && !f.done) courseSteps(t)[f.n - 1].qs.forEach(function (q) { inStep[q.id] = 1; }); });
    const left = l.filter(function (q) { const r = S.q[q.id]; return !(r && r.last) && !inStep[q.id]; });
    const d = leakDone(t) && solved(l) > 0;
    out.push({ t: t, kind: 'leak', href: '#c/' + t.id + '/leak', title: 'Слив по теме', sub: 'Задания слива экзамена и тестов прошлых лет по этой теме, с разбором. Задания из уроков уже засчитаны.', done: d, part: solved(l) > 0, min: d ? 0 : Math.max(1, Math.round(left.reduce(function (a, q) { return a + slotOf(q); }, 0) / 60)), cnt: solved(l) + '/' + l.length });
    const tw = twinOf(t); if (!tw.length) return;
    const td = twinDone(t) && solved(tw) > 0, tl = tw.filter(function (q) { const r = S.q[q.id]; return !(r && r.last); });
    out.push({ t: t, kind: 'twin', href: '#c/' + t.id + '/twin', title: 'Похоже на слив', sub: 'Та же теория, что в заданиях слива по теме, но другие примеры и другие ответы.', done: td, part: solved(tw) > 0, min: td ? 0 : Math.max(1, Math.round(tl.reduce(function (a, q) { return a + slotOf(q); }, 0) / 60)), cnt: solved(tw) + '/' + tw.length });
  });
  const ex = (S.exams || []).some(function (e) { return (e.mode || 'leak') === 'leak' && (e.ts || 0) >= S.fastT0; });
  out.push({ kind: 'exam', href: '#exam', title: 'Пробный экзамен: вариант другой группы', sub: 'Все задания слива экзамена в том же порядке, у каждого своё время на экране, без возврата.', done: ex, min: ex ? 0 : examMin(LEAKQ), cnt: examBest('leak') ? 'лучшая ' + examBest('leak') + '/10' : '' });
  const ne = errCount();
  out.push({ kind: 'mist', href: '#mistakes', title: 'Ошибки: нужно исправить', sub: 'Перерешать всё, где была ошибка. Задание уходит в «Исправлено» после верного ответа.', done: ex && !ne, min: Math.min(40, ne * 1.5), cnt: ne ? ne + ' ' + plural(ne, 'задание', 'задания', 'заданий') : '' });
  return out;
}
function fastNext(it, skip) { it = it || fastItems(); return it.find(function (f) { return !f.done && f.href !== skip; }) || null; }
function fastLabel(f) { return f.t ? 'Тема ' + f.t.n + ' · ' + (f.kind === 'leak' ? 'слив по теме' : f.kind === 'twin' ? 'похоже на слив' : 'урок ' + f.n) : f.title; }
function viewFast() {
  const it = fastItems(); const nx = fastNext(it); const d = it.filter(function (f) { return f.done; }).length;
  const left = it.reduce(function (a, f) { return a + f.min; }, 0); const pct = Math.round(d / it.length * 100);
  const row = function (f, n) { return '<a class="lrow2' + (f.done ? ' done' : '') + (nx === f ? ' now' : '') + '" href="' + f.href + '"' + (f.kind === 'exam' ? ' data-exmode="leak"' : '') + '><span class="st ' + lstate(f.done, f.part) + '">' + (f.done ? ico('check') : n) + '</span><div><h4>' + esc(f.title) + '</h4>' + (f.sub ? '<p>' + esc(f.sub) + '</p>' : '') + '</div><div class="meta">' + (f.cnt ? '<span class="chip">' + f.cnt + '</span>' : '') + (f.done ? '' : '<span class="chip">≈' + hm(f.min) + '</span>') + '</div></a>'; };
  const others = courseOrder().filter(function (t) { return tierOf(t) !== 1; });
  return '<div class="view fcourse"><div class="pagehead"><div><div class="kick">Быстрый маршрут</div><h1>Только главные темы</h1><p class="lead">' + fastTopics().length + ' ' + plural(fastTopics().length, 'тема', 'темы', 'тем') + ', по которым больше всего заданий в сливе экзамена и в тестах прошлых лет. В каждой — только уроки, про которые спрашивали, потом слив по теме и похожие на него задания. В конце — пробный экзамен и ошибки.</p>' +
      (nx ? '<a class="btn pri" href="' + nx.href + '"' + (nx.kind === 'exam' ? ' data-exmode="leak"' : '') + '>Продолжить: ' + esc(fastLabel(nx)) + ' ' + ico('arrow') + '</a><p class="faint" style="margin:10px 0 0;font-size:13.5px">осталось ≈ ' + hm(left) + '</p>' : '<p class="lead"><b>Маршрут пройден.</b> Если есть время — темы части 2 в «Курсе», утром «Шпаргалка».</p>') + '</div>' +
      '<div class="pcount"><span class="thin">' + pct + '</span><small>%</small><em>маршрута пройдено</em></div></div>' +
    fastTopics().map(function (t) {
      const ti = it.filter(function (f) { return f.t === t; }); const dn = ti.filter(function (f) { return f.done; }).length;
      let k = 0;
      return '<div class="sechead"><div><span class="chip lime">тема ' + t.n + '</span><h2>' + esc(t.title) + '</h2></div><span class="faint">' + dn + ' из ' + ti.length + '</span></div><div class="llist">' + ti.map(function (f) { return row(f, f.kind === 'leak' ? ico('leak') : ++k); }).join('') + '</div>';
    }).join('') +
    '<div class="sechead"><div><span class="chip">финиш</span><h2>Проверка и ошибки</h2></div></div><div class="llist">' + it.filter(function (f) { return !f.t; }).map(function (f, i) { return row(f, i ? ico('redo') : ico('exam')); }).join('') + '</div>' +
    '<p class="faint" style="margin:18px 4px 0;font-size:13.5px">Остальные темы (' + others.map(function (t) { return t.short.toLowerCase(); }).join(', ') + ') — в разделе <a href="#course">«Курс»</a>, если останется время.</p></div>';
}
function fastBar(h) {
  if (!fastOn()) return '';
  const it = fastItems(); const i = it.findIndex(function (f) { return f.href === '#' + h; }); if (i < 0) return '';
  const cur = it[i]; const nx = fastNext(it, cur.href); const d = it.filter(function (f) { return f.done; }).length;
  return '<div class="fastbar"><a class="fb-l" href="#fast"><span class="chip lime">быстрый маршрут · ' + d + ' из ' + it.length + '</span></a><span class="fb-t">' + (nx ? 'Дальше: ' + esc(fastLabel(nx)) : 'Это последний шаг маршрута') + '</span>' + (nx ? '<a class="btn sm' + (cur.done ? ' pri' : '') + '" href="' + nx.href + '"' + (nx.kind === 'exam' ? ' data-exmode="leak"' : '') + '>' + (cur.done ? 'Дальше' : 'Перейти') + ' ' + ico('arrow') + '</a>' : '') + '</div>';
}
document.addEventListener('click', function (e) {
  const a = e.target.closest && e.target.closest('[data-exmode]'); if (a) { S.exPref = { mode: a.dataset.exmode, strict: (S.exPref || {}).strict !== false }; save(); }
  const r = e.target.closest && e.target.closest('[data-route]'); if (r) { S.route = r.dataset.route; save(); const y = scrollY; route(); window.scrollTo(0, y); }
});

function viewCourse() {
  const nx = courseNext(); const L = lessonsDone(); const CO = courseOrder();
  const card = function (t) {
    const c = topicCourse(t), st = courseSteps(t), now = nx && nx.t === t, lq = leakOf(t).filter(function (q) { return q.src === 'leak'; }), pq = leakOf(t).filter(function (q) { return q.src === 'past'; });
    const firstOpen = st.find(function (x) { return !stepDoneT(t, x); });
    const leakChip = function (q) { const r = S.q[q.id]; return '<a class="lchip ' + (r ? (r.last ? 'ok' : 'bad') : '') + '" href="#q/' + encodeURIComponent(q.id) + '" title="Задание ' + q.ex + ' слива экзамена">№' + q.ex + '</a>'; };
    return '<section class="card ftopic' + (c.all ? ' done' : '') + (now ? ' now' : '') + '" id="ct-' + t.id + '"><div class="fhead"><span class="fn">' + (c.all ? ico('check') : t.n) + '</span><a class="ft" href="#c/' + t.id + '"><h3>' + esc(t.title) + '</h3></a>' + (now ? '<span class="chip lime">сейчас</span>' : '') + '</div>' +
      '<div class="fcols">' +
        '<div class="fcol"><h4>Теория</h4><p class="m">уроков ' + c.done + ' из ' + c.steps + ' · схемы и главное</p><ul class="flinks">' + st.slice(0, 3).map(function (x) { return '<li class="' + (stepDoneT(t, x) ? 'done' : '') + '"><a href="#c/' + t.id + '/' + x.k + '">' + esc(cut(x.title, 60)) + '</a></li>'; }).join('') + (st.length > 3 ? '<li class="more"><a href="#c/' + t.id + '">ещё ' + (st.length - 3) + ' ' + plural(st.length - 3, 'урок', 'урока', 'уроков') + '</a></li>' : '') + '</ul>' +
          '<a class="btn sm" href="' + (firstOpen ? '#c/' + t.id + '/' + firstOpen.k : '#c/' + t.id) + '">' + (firstOpen ? (c.done ? 'Продолжить: урок ' + (firstOpen.k + 1) : 'Начать урок 1') : 'Все уроки темы') + '</a></div>' +
        '<div class="fcol"><h4>Слив по теме</h4><p class="m">' + (lq.length ? 'экзамен другой группы:' : 'в сливе экзамена не было') + '</p>' + (lq.length ? '<div class="lchips">' + lq.map(leakChip).join('') + '</div>' : '') + '<p class="m">' + (pq.length ? 'прошлые годы: верно ' + solved(pq) + ' из ' + pq.length : 'в тестах прошлых лет почти не было') + '</p>' +
          (c.leakN ? '<a class="btn sm" href="#c/' + t.id + '/leak">Решить слив · ' + c.leakN + '</a>' : '') + (c.twinN ? '<a class="fcase" href="#c/' + t.id + '/twin">похоже на слив: верно ' + c.twin + ' из ' + c.twinN + '</a>' : '') + '</div>' +
        '<div class="fcol"><h4>Тренажёр</h4><p class="m">новые задания по теме: верно ' + c.train + ' из ' + c.trainN + '</p><div class="fbar"><i style="width:' + (c.trainN ? Math.round(c.train / c.trainN * 100) : 0) + '%"></i></div>' +
          (c.trainN ? '<a class="btn sm" href="#c/' + t.id + '/train">Похожие задания</a>' : '') + (t._cases && t._cases.length ? '<a class="fcase" href="#c/' + t.id + '/case">мини-кейс по желанию</a>' : '') + '</div>' +
      '</div></section>';
  };
  return '<div class="view fcourse"><div class="pagehead"><div><h1>Курс подготовки</h1><p class="lead">14 тем в трёх частях: сначала то, что чаще всего было в сливах. Урок — это схема и «Главное», сразу 1–3 задания на него. Длинный текст свёрнут, открывай, если непонятно. После уроков — слив по теме, похожие на слив задания и тренажёр.</p>' +
      (nx ? '<a class="btn pri" href="' + nx.href + '">Продолжить: ' + esc(nx.title) + ' ' + ico('arrow') + '</a>' : '<p class="lead"><b>Курс пройден.</b> Дальше — пробный экзамен и «Ошибки».</p>') + '</div>' +
      '<div class="pcount"><span class="thin">' + L.d + '</span><small>/' + L.a + '</small><em>уроков пройдено</em></div></div>' +
    (function () { const it = fastItems(); const fn = fastNext(it); const d = it.filter(function (f) { return f.done; }).length; return '<a class="card fastcard" href="#fast"><span class="chip lime">мало времени</span><div><h3>Быстрый маршрут: только главные темы</h3><p class="muted">' + fastTopics().map(function (t) { return t.short; }).join(' · ') + '. Только уроки, про которые спрашивали в сливах, слив по теме и похожие на него задания. Пройдено ' + d + ' из ' + it.length + (fn ? ', осталось ≈ ' + hm(it.reduce(function (a, f) { return a + f.min; }, 0)) : '') + '.</p></div>' + go() + '</a>'; })() +
    TIERS.map(function (tr) {
      const ts = CO.filter(function (t) { return tierOf(t) === tr[0]; }); const dn = ts.filter(function (t) { return topicCourse(t).all; }).length;
      return '<div class="sechead"><div><span class="chip ' + (tr[0] === 1 ? 'lime' : '') + '">' + tr[1] + '</span><h2>' + tr[2] + '</h2><p class="muted">' + tr[3] + '</p></div><span class="faint">' + dn + ' из ' + ts.length + '</span></div>' + ts.map(card).join('');
    }).join('') +
    '<div class="sechead"><div><span class="chip">по типу задания</span><h2>Тренажёры по типу задания</h2><p class="muted">На экзамене задания четырёх типов и один мини-кейс. Тренажёр даёт задания одного типа из всех тем, сначала нерешённые. Цель — ' + DRILL_GOAL + ' верных подряд.</p></div></div>' +
    '<div class="trgrid">' + DRILL.map(function (d) { const n = ALLQ.filter(function (q) { return q.t === d[0]; }).length, b = drillBest(d[0]), ok = b >= DRILL_GOAL; return '<a class="card tr" href="#drill/' + d[0] + '"><span class="chip ' + (ok ? 'lime' : '') + '">' + (ok ? 'пройдено' : 'лучшая серия ' + b + ' из ' + DRILL_GOAL) + '</span><h3>' + d[1] + '</h3><p>' + d[2] + '</p><small class="faint">' + n + ' ' + plural(n, 'задание', 'задания', 'заданий') + ' · верно ' + solved(ALLQ.filter(function (q) { return q.t === d[0]; })) + '</small></a>'; }).join('') + '</div>' +
    '<div class="sechead"><div><span class="chip">финиш</span><h2>Проверка на время</h2><p class="muted">Как на экзамене: у каждого задания своё время на экране (от 1 до 6 минут), без возврата. Цель — от 8 из 10.</p></div></div>' +
    '<div class="trgrid">' + [['leak', 'Вариант другой группы', 'все 26 заданий слива в том же порядке'], ['twin', 'Похожий вариант', 'те же 26 заданий, но с другими примерами'], ['past', 'Слив прошлых лет', '25 случайных вопросов тестов прошлых лет и мини-кейс'], ['new', 'Новый вариант', 'каждый раз новые задания в формате экзамена']].map(function (m) { const b = examBest(m[0]); return '<a class="card tr" href="#exam" data-exmode="' + m[0] + '"><span class="chip ' + (b >= 8 ? 'lime' : '') + '">' + (b >= 8 ? 'пройдено · ' + b + '/10' : b ? 'лучшая ' + b + '/10 · цель 8' : 'цель 8 из 10') + '</span><h3>' + m[1] + '</h3><p>' + m[2] + '</p></a>'; }).join('') + '</div></div>';
}
function bindCourse() { document.getElementById('main').querySelectorAll('[data-exmode]').forEach(function (a) { a.addEventListener('click', function () { S.exPref = { mode: a.dataset.exmode, strict: (S.exPref || {}).strict !== false }; save(); }); }); }

/* ── страница темы (как модуль финучёта) ── */
function viewCTopic(t) {
  const st = courseSteps(t), c = topicCourse(t), nx = courseNext(), pct = Math.round((c.done + (leakDone(t) ? 1 : 0) + (trainDone(t) ? 1 : 0) + (c.twinN && twinDone(t) ? 1 : 0)) / (c.steps + 2 + (c.twinN ? 1 : 0)) * 100);
  const row = function (href, n, d, part, title, sub, meta) { return '<a class="lrow2' + (d ? ' done' : '') + (nx && nx.href === href ? ' now' : '') + '" href="' + href + '"><span class="st ' + lstate(d, part) + '">' + (d ? ico('check') : n) + '</span><div><h4>' + title + '</h4>' + (sub ? '<p>' + sub + '</p>' : '') + '</div><div class="meta">' + meta + '</div></a>'; };
  return '<div class="view fcourse"><div class="pagehead"><div><div class="kick">Тема ' + t.n + ' · ' + TIERS[tierOf(t) - 1][1] + '</div><h1>' + esc(t.title) + '</h1><p class="lead">' + esc(t.lead || '') + '</p></div><div class="pcount"><span class="thin">' + pct + '</span><small>%</small><em>темы пройдено</em></div></div>' +
    '<div class="sechead"><h2>Уроки</h2><span class="faint">' + c.done + ' из ' + c.steps + '</span></div><div class="llist">' +
      st.map(function (x) { const lq = stepLeakQs(t, x); const d = stepDoneT(t, x); return row('#c/' + t.id + '/' + x.k, x.k + 1, d, solved(x.qs) > 0, esc(x.title), esc(cut(t.sections[x.secs[0]].simple, 170)), lq.map(function (q) { return '<span class="chip lime">задание ' + q.ex + ' слива</span>'; }).join('') + '<span class="chip">≈' + stepMin(t, x) + ' мин</span>' + (x.qs.length ? '<span class="chip">' + solved(x.qs) + '/' + x.qs.length + '</span>' : '')); }).join('') + '</div>' +
    '<div class="sechead"><h2>После уроков</h2></div><div class="llist">' +
      (c.leakN ? row('#c/' + t.id + '/leak', ico('leak'), leakDone(t) && c.leak > 0, c.leak > 0, 'Слив по теме', 'Задания слива экзамена другой группы и тестов прошлых лет — дословно, с разбором каждого варианта.', '<span class="chip">' + c.leak + '/' + c.leakN + '</span>') : '') +
      (c.twinN ? row('#c/' + t.id + '/twin', ico('spark'), twinDone(t) && c.twin > 0, c.twin > 0, 'Похоже на слив', 'Та же теория, что в заданиях слива, но другая компания, должность или пример. Проверка, что понимаешь правило, а не помнишь ответ.', '<span class="chip">' + c.twin + '/' + c.twinN + '</span>') : '') +
      (c.trainN ? row('#c/' + t.id + '/train', ico('redo'), trainDone(t) && c.train > 0, c.train > 0, 'Тренажёр темы', 'Новые задания по теме в формате экзамена: закрепить то, что было в уроках.', '<span class="chip">' + c.train + '/' + c.trainN + '</span>') : '') +
      (t._cases && t._cases.length ? row('#c/' + t.id + '/case', '…', false, false, 'Мини-кейс (по желанию)', 'На экзамене мини-кейс всего один. Ответить своими словами и сверить с образцом.', '<span class="chip">' + t._cases.length + '</span>') : '') + '</div>' +
    '<div class="sechead"><h2>Повторить</h2></div><div class="rgrid">' +
      (t.traps && t.traps.length ? '<div class="bnote trap"><b>Ловушки темы</b><ul>' + t.traps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>' : '') +
      (t.mnemonic ? '<div class="bnote mem"><b>Запоминалка</b><span>' + esc(t.mnemonic) + '</span></div>' : '') +
      '<a class="card tr" href="#t/' + t.id + '"><h3>Вся теория темы</h3><p>Все разделы подряд на одной странице.</p></a>' +
    '</div>' + (function () { const n2 = nextInCourse(t); return n2 ? '<div class="card endbar"><div><h3>Дальше по курсу: тема ' + n2.n + '. ' + esc(n2.short) + '</h3></div><div class="btns"><a class="btn pri" href="#c/' + n2.id + '">Следующая тема ' + ico('arrow') + '</a></div></div>' : ''; })() + '</div>';
}

/* ── урок (как урок финучёта: текст слева, оглавление темы справа) ── */
function ltoc(t, cur) {
  const st = courseSteps(t), x = typeof cur === 'number' ? st[cur] : null;
  return '<aside class="ltoc"><div class="toc2"><h4><a href="#c/' + t.id + '">' + t.n + '. ' + esc(t.short) + '</a></h4>' +
    st.map(function (y) { return '<a href="#c/' + t.id + '/' + y.k + '" class="' + lstate(stepDoneT(t, y), solved(y.qs) > 0) + (cur === y.k ? ' cur' : '') + '"' + (cur === y.k ? ' aria-current="page"' : '') + '><i></i><span>' + esc(y.title) + '</span></a>'; }).join('') +
    (leakOf(t).length ? '<a href="#c/' + t.id + '/leak" class="' + lstate(leakDone(t) && solved(leakOf(t)) > 0, solved(leakOf(t)) > 0) + (cur === 'leak' ? ' cur' : '') + '"><i></i><span>Слив по теме</span></a>' : '') +
    (twinOf(t).length ? '<a href="#c/' + t.id + '/twin" class="' + lstate(twinDone(t) && solved(twinOf(t)) > 0, solved(twinOf(t)) > 0) + (cur === 'twin' ? ' cur' : '') + '"><i></i><span>Похоже на слив</span></a>' : '') +
    (trainOf(t).length ? '<a href="#c/' + t.id + '/train" class="' + lstate(trainDone(t) && solved(trainOf(t)) > 0, solved(trainOf(t)) > 0) + (cur === 'train' ? ' cur' : '') + '"><i></i><span>Тренажёр темы</span></a>' : '') +
    '<div class="tocfoot" id="tocfoot">' + (x ? 'Верно ' + solved(x.qs) + ' из ' + x.qs.length + ' заданий урока' : '') + '</div>' +
    (x ? '<button type="button" class="tocbtn" id="fulltext">' + (S.fullText ? 'Сворачивать подробный текст' : 'Показывать подробный текст сразу') + '</button>' : '') + '</div></aside>';
}
function viewStep(t, k) {
  const st = courseSteps(t); const x = st[k]; const nx = st[k + 1]; const lq = stepLeakQs(t, x);
  const next = nx ? '<a class="btn pri" href="#c/' + t.id + '/' + (k + 1) + '">Дальше: урок ' + (k + 2) + ' ' + ico('arrow') + '</a>' : leakOf(t).length ? '<a class="btn pri" href="#c/' + t.id + '/leak">Дальше: слив по теме ' + ico('arrow') + '</a>' : '<a class="btn pri" href="#c/' + t.id + '/train">К тренажёру темы ' + ico('arrow') + '</a>';
  return '<div class="view lesson2"><div class="lmain"><header class="lhead"><div class="kick">Тема ' + t.n + ' · ' + esc(t.short) + ' · урок ' + (k + 1) + ' из ' + st.length + '</div><h1>' + esc(x.title) + '</h1>' +
    '<div class="chips" style="margin-top:14px"><span class="chip">≈' + stepMin(t, x) + ' мин</span>' + lq.map(function (q) { return '<a class="chip lime" href="#q/' + encodeURIComponent(q.id) + '">задание ' + q.ex + ' слива экзамена</a>'; }).join('') + '</div></header>' +
    x.secs.map(function (i) { return lessonSec(t, i, x.secs.length === 1); }).join('') +
    (x.qs.length ? '<section class="check2" id="sec-check"><div class="chk-head"><span class="ring"></span><h3>Проверь себя</h3><span class="faint">' + x.qs.length + ' ' + plural(x.qs.length, 'задание', 'задания', 'заданий') + ' на этот урок</span></div><div id="qroot"></div></section>' : '') +
    '<div class="card endbar glassbar"><div class="btns">' + (k > 0 ? '<a class="btn ghost" href="#c/' + t.id + '/' + (k - 1) + '">' + ico('back') + 'Назад</a>' : '<a class="btn ghost" href="#c/' + t.id + '">' + ico('back') + 'К теме</a>') + '</div><div class="btns">' + next + '</div></div></div>' + ltoc(t, k) + '</div>';
}
function bindStep(t, k) {
  const x = courseSteps(t)[k]; const nx = courseSteps(t)[k + 1];
  const ft = document.getElementById('fulltext'); if (ft) ft.onclick = function () { S.fullText = !S.fullText; save(); document.getElementById('main').querySelectorAll('.lmore').forEach(function (d) { d.open = !!S.fullText; }); ft.textContent = S.fullText ? 'Сворачивать подробный текст' : 'Показывать подробный текст сразу'; };
  if (!x.qs.length) { S.read['c:' + t.id + ':' + k] = 1; save(); return; }
  runner(document.getElementById('qroot'), x.qs, { key: 'c:' + t.id + ':' + k, noTheory: true, endLabel: 'Итог урока',
    after: nx ? '<a class="btn" href="#c/' + t.id + '/' + (k + 1) + '">Следующий урок</a>' : '<a class="btn" href="#c/' + t.id + '/leak">К сливу по теме</a>',
    onTick: function () { const f = document.getElementById('tocfoot'); if (f) f.textContent = 'Верно ' + solved(x.qs) + ' из ' + x.qs.length + ' заданий урока'; const a = document.getElementById('main').querySelector('.toc2 a[href="#c/' + t.id + '/' + k + '"]'); if (a) a.className = lstate(stepDoneT(t, x), solved(x.qs) > 0) + ' cur'; } });
}
function trainMix(t) {
  const l = trainOf(t); return l.length + ' ' + plural(l.length, 'новое задание', 'новых задания', 'новых заданий');
}
function sideView(t, cur, title, lead, inner) {
  return '<div class="view lesson2"><div class="lmain"><header class="lhead"><div class="kick">Тема ' + t.n + ' · ' + esc(t.short) + '</div><h1>' + title + '</h1><p class="lead">' + lead + '</p></header>' + inner + '</div>' + ltoc(t, cur) + '</div>';
}
function viewLeakT(t) {
  const l = leakOf(t), n1 = l.filter(function (q) { return q.src === 'leak'; }).length;
  return sideView(t, 'leak', 'Слив по теме', 'Сначала ' + (n1 ? n1 + ' ' + plural(n1, 'задание', 'задания', 'заданий') + ' слива экзамена другой группы, потом ' : '') + 'вопросы тестов прошлых лет — дословно. После ответа наведи курсор на вариант: появится, почему он верный или неверный.',
    '<div id="qroot"></div>' + (twinOf(t).length ? '<div class="card endbar"><div><h3>Дальше: похоже на слив</h3><p class="muted" style="margin:4px 0 0;font-size:14px">' + twinOf(t).length + ' ' + plural(twinOf(t).length, 'задание', 'задания', 'заданий') + ' на ту же теорию, но с другими примерами.</p></div><div class="btns"><a class="btn pri" href="#c/' + t.id + '/twin">Похоже на слив ' + ico('arrow') + '</a></div></div>' : '<div class="card endbar"><div><h3>Дальше: тренажёр темы</h3><p class="muted" style="margin:4px 0 0;font-size:14px">' + trainMix(t) + ' по теме.</p></div><div class="btns"><a class="btn pri" href="#c/' + t.id + '/train">К тренажёру ' + ico('arrow') + '</a></div></div>'));
}
function viewTwinT(t) {
  const l = twinOf(t); const nl = LEAKQ.filter(function (q) { return q.topic === t; }).length;
  return sideView(t, 'twin', 'Похоже на слив', 'К каждому из ' + nl + ' ' + plural(nl, 'задания', 'заданий', 'заданий') + ' слива по этой теме — три похожих: то же правило, но другая компания, должность или пример. Ответ обычно другой, поэтому читай условие, а не вспоминай слив. После ответа под заданием — теория к нему.',
    '<div id="qroot"></div><div class="card endbar"><div><h3>' + (trainOf(t).length ? 'Дальше: тренажёр темы' : 'Тема пройдена') + '</h3><p class="muted" style="margin:4px 0 0;font-size:14px">' + (trainOf(t).length ? trainMix(t) + ' по теме.' : 'Можно переходить к следующей теме.') + '</p></div><div class="btns">' + (trainOf(t).length ? '<a class="btn pri" href="#c/' + t.id + '/train">К тренажёру ' + ico('arrow') + '</a>' : '<a class="btn pri" href="#course">К курсу ' + ico('arrow') + '</a>') + '</div></div>');
}
function bindTwinT(t) { const l = twinOf(t); if (l.length) runner(document.getElementById('qroot'), l, { key: 'c:' + t.id + ':twin', label: twinLbl, onTick: function () {} }); }
function bindLeakT(t) { const l = leakOf(t); if (l.length) runner(document.getElementById('qroot'), l, { key: 'c:' + t.id + ':leak', label: function (q) { return q.src === 'leak' ? 'задание ' + q.ex + ' слива экзамена' : 'слив прошлых лет · тест ' + q.test + ', вопрос ' + q.num; }, onTick: function () {} }); }
function viewTrain(t) {
  const l = trainOf(t); const nt = nextInCourse(t);
  return sideView(t, 'train', 'Тренажёр темы', 'Новые задания по теме в формате экзамена. Ошибки сами попадают в «Ошибки».',
    (l.length ? '<div id="qroot"></div>' : '<div class="card empty"><h2>Все задания темы уже были в уроках</h2></div>') +
    '<div class="card endbar"><div><h3>' + (nt ? 'Дальше по курсу: тема ' + nt.n + '. ' + esc(nt.short) : 'Это последняя тема курса') + '</h3><p class="muted" style="margin:4px 0 0;font-size:14px">Мини-кейс на экзамене будет всего один' + (t._cases.length ? ': по этой теме можно потренировать ' + t._cases.length + ' ' + plural(t._cases.length, 'кейс', 'кейса', 'кейсов') + ' (по желанию)' : '') + '.</p></div><div class="btns">' + (t._cases.length ? '<a class="btn ghost" href="#c/' + t.id + '/case">Мини-кейс</a>' : '') + (nt ? '<a class="btn pri" href="#c/' + nt.id + '">Следующая тема ' + ico('arrow') + '</a>' : '<a class="btn pri" href="#exam">К пробному экзамену ' + ico('arrow') + '</a>') + '</div></div>');
}
function bindTrain(t) { const l = trainOf(t); if (l.length) runner(document.getElementById('qroot'), l, { key: 'c:' + t.id + ':train', topicLabel: false }); }
function viewCase(t) {
  return sideView(t, 'case', 'Мини-кейс', 'На экзамене мини-кейс будет всего один, остальное — тестовые задания. Ответь своими словами, потом сверь с образцом.', '<div id="qroot"></div>');
}
function bindCase(t) { courseSteps(t); runner(document.getElementById('qroot'), t._cases, { key: 'c:' + t.id + ':case', theoryFirst: false, after: '<a class="btn" href="#c/' + t.id + '/train">К тренажёру темы</a>' }); }

/* ── тренажёр по типу задания: из всех тем, сначала нерешённые, цель — серия верных подряд ── */
function drillPool(tp) {
  const all = ALLQ.filter(function (q) { return q.t === tp; });
  const rank = function (q) { const r = S.q[q.id]; return !r ? 1 : !r.last ? 0 : 2; };
  const sh = all.map(function (q) { return [rank(q), Math.random(), q]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
  return sh.slice(0, 20).map(function (x) { return x[2]; });
}
function viewDrill(tp) {
  const d = DRILL.find(function (x) { return x[0] === tp; }); const D = (S.drill || {})[tp] || {};
  return '<div class="view fcourse"><div class="pagehead"><div><div class="kick">Тренажёр по типу задания</div><h1>' + d[1] + '</h1><p class="lead">' + d[2] + '. ' + esc(TYPE_HINT[tp] || '') + ' Задания из всех тем, сначала те, что ещё не решены или решены с ошибкой.</p></div><div class="pcount"><span class="thin" id="dcur">' + (D.cur || 0) + '</span><small>/' + DRILL_GOAL + '</small><em>верных подряд · лучшая серия <b id="dbest">' + (D.best || 0) + '</b></em></div></div>' +
    '<div id="qroot"></div></div>';
}
function bindDrill(tp) {
  S.drill = S.drill || {}; const D = S.drill[tp] = S.drill[tp] || { cur: 0, best: 0 };
  runner(document.getElementById('qroot'), drillPool(tp), { topicLabel: true, reshuffle: function () { return drillPool(tp); },
    onTick: function (ok) { if (ok === true) { D.cur = (D.cur || 0) + 1; D.best = Math.max(D.best || 0, D.cur); } else if (ok === false) D.cur = 0; save();
      const c = document.getElementById('dcur'), b = document.getElementById('dbest'); if (c) c.textContent = D.cur; if (b) b.textContent = D.best;
      if (D.cur === DRILL_GOAL) toast('Цель достигнута: ' + DRILL_GOAL + ' верных подряд'); } });
}

/* ── ошибки: «нужно исправить» и «исправлено» ─────── */
function errQs() { return ALLQ.filter(function (q) { const r = S.q[q.id]; return r && r.w > 0 && !r.last; }); }
function fixedQs() { return ALLQ.filter(function (q) { const r = S.q[q.id]; return r && r.w > 0 && r.last; }); }
function errCount() { return errQs().length; }
function parseErr(h) { const p = h.split('/'); return { tab: p[1] === 'fixed' ? 'fixed' : 'todo', tid: p[2] && TBY[p[2]] ? p[2] : 'all', run: p[3] === 'run' }; }
function viewMistakes(h) {
  const f = parseErr(h); const E = errQs(), F = fixedQs(); const base = f.tab === 'fixed' ? F : E;
  const list = base.filter(function (q) { return f.tid === 'all' || q.topic.id === f.tid; });
  const byT = {}; base.forEach(function (q) { byT[q.topic.id] = (byT[q.topic.id] || 0) + 1; });
  const head = '<header class="card glow pink thero"><div><h1>Ошибки</h1><p class="lead">«Нужно исправить» — задания, где последний ответ неверный. Ответишь верно — задание сразу уходит в «Исправлено». Там остаются задания, где ты раньше ошибалась: их полезно пробежать перед экзаменом.</p>' +
    '<div class="tabs etabs" role="tablist"><a href="#mistakes/todo/' + f.tid + '"' + (f.tab === 'todo' ? ' aria-current="page"' : '') + '>Нужно исправить <span class="count">' + E.length + '</span></a><a href="#mistakes/fixed/' + f.tid + '"' + (f.tab === 'fixed' ? ' aria-current="page"' : '') + '>Исправлено <span class="count">' + F.length + '</span></a></div>' +
    (base.length ? '<div class="filters" role="group" aria-label="Тема"><a class="fchip" href="#mistakes/' + f.tab + '/all" aria-pressed="' + (f.tid === 'all') + '">Все темы<span class="c">' + base.length + '</span></a>' + TOPICS.filter(function (t) { return byT[t.id]; }).map(function (t) { return '<a class="fchip" href="#mistakes/' + f.tab + '/' + t.id + '" aria-pressed="' + (f.tid === t.id) + '">' + t.n + '. ' + esc(t.short) + '<span class="c">' + byT[t.id] + '</span></a>'; }).join('') + '</div>' : '') +
    '</div><div class="no thin" aria-hidden="true">' + list.length + '</div></header>';
  if (!list.length) return '<div class="view">' + head + '<div class="card empty"><h2>' + (f.tab === 'todo' ? 'Исправлять нечего' : 'Исправленных пока нет') + '</h2><p class="muted">' + (f.tab === 'todo' ? 'Все ошибки исправлены. Можно пробежать «Исправлено» или решить пробный экзамен.' : 'Когда исправишь ошибку, задание появится здесь.') + '</p></div></div>';
  if (f.tab === 'todo' || f.run) return '<div class="view">' + head + '<div id="qroot"></div></div>';
  return '<div class="view">' + head + '<div class="card listcard"><div class="head"><h2>Исправленные задания</h2><a class="btn pri" href="#mistakes/fixed/' + f.tid + '/run">Повторить подряд ' + ico('arrow') + '</a></div>' +
    list.map(function (q) { const r = S.q[q.id]; return '<a class="lrow erow" href="#q/' + encodeURIComponent(q.id) + '"><span class="n">' + q.topic.n + '</span><span><div class="t">' + esc(stripH(q.q).replace(/\{\d\}/g, '…').slice(0, 160)) + '</div><div class="m">' + SRC[q.src] + ' · ' + esc(q.topic.short) + '</div></span><span class="r">' + r.w + ' ' + plural(r.w, 'ошибка', 'ошибки', 'ошибок') + '<small>потом верно</small></span></a>'; }).join('') + '</div></div>';
}
function bindMistakes(h) {
  const f = parseErr(h); if (f.tab === 'fixed' && !f.run) return;
  const get = function () { return (f.tab === 'fixed' ? fixedQs() : errQs()).filter(function (q) { return f.tid === 'all' || q.topic.id === f.tid; }); };
  const list = get(); if (!list.length) return;
  runner(document.getElementById('qroot'), list, { topicLabel: true, err: true, reshuffle: function () { return shuffle(get()); }, after: '<a class="btn" href="#mistakes/fixed/all">Исправленные</a>', onTick: function () { paintNav(curNav); } });
}

/* ── вопросы к экзамену: по карточке, теория сразу ── */
function viewList(h) {
  const p = h.split('/'); let i = p[1] ? LISTQ.findIndex(function (q) { return String(q.list) === p[1]; }) : (S.pos.list || 0);
  if (i < 0 || i >= LISTQ.length) i = 0; S.pos.list = i; save();
  const q = LISTQ[i]; const known = LISTQ.filter(function (x) { return S.cards['L' + x.list]; }).length; const kn = !!S.cards['L' + q.list];
  const sec = theoryFor(q) != null ? q.topic.sections[theoryFor(q)] : null;
  return '<div class="view"><header class="card glow violet thero"><div><h1>Вопросы к экзамену</h1><p class="lead">Официальный список: ' + LISTQ.length + ' вопросов, по одному на карточке. Под вопросом сразу теория к нему и образцовый ответ. Знаешь — отметь «Знаю», не уверена — «Ещё повторю».</p>' +
    '<details class="qjump"><summary>Перейти к вопросу по номеру · знаю ' + known + ' из ' + LISTQ.length + '</summary><div class="progress-dots">' + LISTQ.map(function (x, k) { const r = S.q[x.id]; return '<a href="#list/' + x.list + '" class="' + (S.cards['L' + x.list] ? 'ok' : r && !r.last ? 'bad' : '') + (k === i ? ' cur' : '') + '">' + x.list + '</a>'; }).join('') + '</div></details></div><div class="no thin" aria-hidden="true">' + known + '/' + LISTQ.length + '</div></header>' +
    '<article class="card qdeck' + (kn ? ' known' : '') + '"><div class="qmeta"><span class="chip teacher">Вопрос № ' + q.list + '</span><span class="chip out">тема ' + q.topic.n + ' · ' + esc(q.topic.short) + '</span>' + (kn ? '<span class="chip lime">знаю</span>' : '') + '<span class="faint num" style="margin-left:auto">' + (i + 1) + ' из ' + LISTQ.length + '</span></div>' +
      '<h2 class="dq">' + esc(q.q) + '</h2>' +
      (sec ? '<div class="thbox dth"><div class="thhead"><span class="chip lime">Теория к вопросу</span><b>' + esc(sec.h) + '</b></div><div class="simple"><b>Суть</b><span>' + esc(sec.simple) + '</span></div>' + secVis(q.topic, theoryFor(q)) + fixTables([].concat(sec.fig || []).join('')) + '<details class="more"' + (FIGS[q.topic.id + ':' + theoryFor(q)] ? '' : ' open') + '><summary>Весь раздел теории</summary><div class="body">' + fixTables(sec.body) + '</div></details></div>' : '') +
      '<div class="dmodel"><div class="thhead"><span class="chip mine">Как ответить на экзамене</span></div><p>' + esc(q.model) + '</p><b class="faint" style="font-size:13px">Ключевые мысли, которые ждёт проверяющий:</b><ul class="keys">' + q.keys.map(function (k) { return '<li>' + esc(k.split('|')[0]) + '</li>'; }).join('') + '</ul></div>' +
      '<div class="fc-btns dbtns">' + (i > 0 ? '<a class="btn ghost" href="#list/' + LISTQ[i - 1].list + '">' + ico('back') + 'Назад</a>' : '<span></span>') + '<a class="btn ghost" href="#q/' + encodeURIComponent(q.id) + '">Ответить письменно</a><button type="button" class="btn" id="lagain">' + ico('redo') + 'Ещё повторю</button><button type="button" class="btn pri" id="lknow">Знаю ' + ico('arrow') + '</button></div>' +
    '</article></div>';
}
function bindList(h) {
  const i = S.pos.list || 0; const q = LISTQ[i]; const nx = LISTQ[i + 1];
  const go2 = function () { location.hash = '#list/' + (nx ? nx.list : LISTQ[0].list); };
  document.getElementById('lknow').onclick = function () { S.cards['L' + q.list] = 1; save(); go2(); };
  document.getElementById('lagain').onclick = function () { delete S.cards['L' + q.list]; save(); go2(); };
}

/* ── пробный экзамен (сохраняется в S.exam) ───────── */
/* Состав как у другой группы: 26 заданий — 11 с одним ответом, 8 с несколькими, 2 на соответствие, 4 «впишите термин», 1 мини-кейс. */
const EXAM_MIX = { single: 11, multi: 8, match: 2, fill: 4, open: 1 };
const EXAM_SEC = 45 * 60;
function buildExam(mode) {
  if (mode === 'leak') return LEAKQ.slice();
  // Похожий вариант: на месте каждого задания слива — случайный двойник того же типа.
  if (mode === 'twin') return LEAKQ.map(function (q) { const c = TWINQ.filter(function (x) { return x.of === q.ex && x.t === q.t; }); const c2 = c.length ? c : TWINQ.filter(function (x) { return x.of === q.ex; }); return c2.length ? shuffle(c2)[0] : q; });
  if (mode === 'past') { const c = shuffle(ALLQ.filter(function (q) { return q.src === 'case'; }))[0]; return shuffle(shuffle(PASTQ).slice(0, 25).concat(c ? [c] : [])); }
  const picked = []; const used = {};
  Object.keys(EXAM_MIX).forEach(function (ty) {
    // Новый вариант — без заданий слива: проверяет, что знаешь тему, а не запомнила ответы. Открытое — мини-кейс.
    let pl = shuffle(ALLQ.filter(function (q) { return q.t === ty && q.src !== 'leak' && (ty !== 'open' || q.src === 'case'); }));
    // Темы чередуются: сначала по одному заданию из каждой темы, потом по второму.
    const byT = {}; pl.forEach(function (q) { (byT[q.topic.id] = byT[q.topic.id] || []).push(q); });
    const lanes = shuffle(Object.keys(byT)); pl = []; let more = true;
    for (let r = 0; more; r++) { more = false; lanes.forEach(function (k) { if (byT[k][r]) { pl.push(byT[k][r]); more = true; } }); }
    let need = EXAM_MIX[ty];
    for (let k = 0; k < pl.length && need > 0; k++) if (!used[pl[k].id]) { used[pl[k].id] = 1; picked.push(pl[k]); need--; }
  });
  return shuffle(picked);
}
/* Оценка по 10-балльной шкале: доля баллов × 10 с округлением (как обычно в ВШЭ). */
function gradeOf(pct) {
  const g = Math.max(0, Math.min(10, Math.round(pct / 10)));
  return { n: g, g: g + ' из 10', t: g >= 8 ? 'отлично' : g >= 6 ? 'хорошо' : g >= 4 ? 'удовлетворительно' : 'ниже порога сдачи (меньше 4)' };
}
function modeName(m) { return m === 'new' ? 'новый' : m === 'past' ? 'слив прошлых лет' : m === 'twin' ? 'похожий на слив' : 'другой группы'; }
let EX = null;
function restoreExam() {
  if (EX || !S.exam) return;
  const qs = S.exam.ids.map(function (id) { return QBY[id]; });
  if (qs.some(function (q) { return !q; })) { S.exam = null; save(); return; }
  EX = { qs: qs, ans: S.exam.ans || {}, draft: S.exam.draft || {}, i: S.exam.i || 0, t0: S.exam.t0, ts: S.exam.ts, tsFor: S.exam.tsFor, mode: S.exam.mode, strict: !!S.exam.strict, done: false };
}
function persistExam() { if (!EX || EX.done) return; S.exam = { ids: EX.qs.map(function (q) { return q.id; }), ans: EX.ans, draft: EX.draft, i: EX.i, t0: EX.t0, ts: EX.ts, tsFor: EX.tsFor, mode: EX.mode, strict: EX.strict }; save(); }
function viewExam() {
  restoreExam();
  if (EX && !EX.done) return '<div class="view" id="examroot"></div>';
  const last = S.exams.slice(-5).reverse();
  return '<div class="view"><div class="grid2"><div class="card glow green bigcard exam-start"><div><h1>Пробный экзамен</h1><p class="muted" style="margin-top:12px;max-width:50ch">Как на экзамене: задание на экране своё время, потом сразу следующее, без повтора. Один ответ и краткий ответ — 1 минута, несколько ответов — 1,5 минуты, соответствие — 3 минуты, мини-кейс — 6 минут. В конце — баллы, оценка из 10 и разбор.</p></div>' +
    '<div class="exam-modes" role="radiogroup" aria-label="Вариант">' +
      '<label class="mode"><input type="radio" name="mode" value="leak"' + (['new', 'past', 'twin'].indexOf((S.exPref || {}).mode) < 0 ? ' checked' : '') + '><span><b>Вариант другой группы</b><small>все ' + LEAKQ.length + ' заданий слива в том же порядке · ' + examMin(LEAKQ) + ' мин</small></span></label>' +
      (TWINQ.length ? '<label class="mode"><input type="radio" name="mode" value="twin"' + ((S.exPref || {}).mode === 'twin' ? ' checked' : '') + '><span><b>Похожий вариант</b><small>те же ' + LEAKQ.length + ' заданий по порядку, но с другими примерами: каждый раз случайные похожие задания</small></span></label>' : '') +
      '<label class="mode"><input type="radio" name="mode" value="past"' + ((S.exPref || {}).mode === 'past' ? ' checked' : '') + '><span><b>Слив прошлых лет</b><small>25 случайных вопросов из ' + PASTQ.length + ' + один мини-кейс</small></span></label>' +
      '<label class="mode"><input type="radio" name="mode" value="new"' + ((S.exPref || {}).mode === 'new' ? ' checked' : '') + '><span><b>Новый вариант</b><small>26 заданий в том же формате, каждый раз новые: задания по темам и слив прошлых лет вперемешку</small></span></label>' +
    '</div>' +
    '<label class="mode strict"><input type="checkbox" id="strict"' + ((S.exPref || {}).strict === false ? '' : ' checked') + '><span><b>Как на экзамене: время на каждое задание</b><small>вышло время — показываю следующее, вернуться нельзя; что успела отметить, засчитывается</small></span></label>' +
    '<ul class="muted" style="padding-left:18px;margin:0;font-size:14px"><li>Без галочки — 45 минут на весь вариант и можно возвращаться к заданиям.</li><li>Можно ответить раньше: тогда сразу следующее задание. На самом экзамене задание висит всё отведённое время.</li><li>Если закроешь вкладку, попытка продолжится с того же места.</li><li>Задания с ошибками попадут в «Ошибки», а неотвеченные — нет.</li></ul>' +
    '<div><button type="button" class="btn pri" id="start">Начать экзамен ' + ico('arrow') + '</button></div></div>' +
    '<div class="card chartcard line"><div class="head"><div class="ttl"><span class="ic">' + ico('trend') + '</span><h2>Прошлые попытки</h2></div></div>' + (last.length ? '<div class="lastgrade"><span class="thin big">' + gradeOf(last[0].pct).n + '<small>/10</small></span><span>оценка за последнюю попытку<br><b>' + fmt(last[0].score) + ' из ' + last[0].max + ' баллов</b> · ' + gradeOf(last[0].pct).t + '</span></div>' + lineChart() + '<div class="tbl-wrap"><table class="tbl"><tr><th>Когда</th><th>Вариант</th><th>Баллы</th><th>Оценка</th></tr>' + last.map(function (e) { return '<tr><td>' + esc(e.date) + '</td><td>' + modeName(e.mode) + '</td><td class="num">' + fmt(e.score) + ' / ' + e.max + ' (' + e.pct + '%)</td><td><b>' + gradeOf(e.pct).n + ' из 10</b></td></tr>'; }).join('') + '</table></div>' : '<p class="muted" style="margin-top:10px">Попыток пока нет. Первая попытка до конца теории — нормально: ошибки покажут, куда смотреть.</p>') + '</div></div></div>';
}
function bindExam() {
  const st = document.getElementById('start');
  if (st) st.onclick = function () {
    const m = document.querySelector('input[name="mode"]:checked'); const mode = m ? m.value : 'leak';
    const strict = document.getElementById('strict').checked; S.exPref = { mode: mode, strict: strict };
    EX = { qs: buildExam(mode), ans: {}, draft: {}, i: 0, t0: Date.now(), mode: mode, strict: strict, done: false }; persistExam(); route();
  };
  if (EX && !EX.done) examStep();
}
function examStep() {
  const root = document.getElementById('examroot'); if (!root) return;
  persistExam(); paintNav('exam');
  const N = EX.qs.length;
  if (EX.i >= N) return finishExam();
  const q = EX.qs[EX.i]; const answered = Object.keys(EX.ans).length;
  if (EX.strict && EX.tsFor !== EX.i) { EX.ts = Date.now(); EX.tsFor = EX.i; persistExam(); }
  root.innerHTML = '<div class="exam-grid"><div class="qhost"></div><aside class="exam-panel"><div class="card glow orange"><div class="faint" style="font-size:13px">' + (EX.strict ? TYPE_NAME[q.t] + ' · ' + slotTxt(q) + ' на экране' : 'Осталось') + '</div><div class="timer" id="timer"></div>' + (EX.strict ? '<div class="faint num" id="tall" style="font-size:13px;margin-top:6px"></div>' : '') + '<div class="bar" style="margin-top:14px"><i style="width:' + Math.round((EX.strict ? EX.i : answered) / N * 100) + '%"></i></div><div class="faint num" style="font-size:13px;margin-top:6px">' + (EX.strict ? 'Задание ' + (EX.i + 1) + ' из ' + N + ' · без возврата' : 'Отвечено ' + answered + ' из ' + N) + '</div></div>' +
    '<div class="card"><div class="progress-dots">' + EX.qs.map(function (x, k) { const cls = (EX.ans[x.id] ? 'ans' : '') + (k === EX.i ? ' cur' : ''); return EX.strict ? '<span class="pd ' + cls + (k < EX.i && !EX.ans[x.id] ? ' miss' : '') + '" aria-hidden="true">' + (k + 1) + '</span>' : '<button type="button" data-k="' + k + '" class="' + cls + '" aria-label="Задание ' + (k + 1) + '">' + (k + 1) + '</button>'; }).join('') + '</div><button type="button" class="btn pri" id="finish" style="width:100%;margin-top:14px">Завершить</button></div></aside></div>';
  root.querySelectorAll('.progress-dots button').forEach(function (b) { b.onclick = function () { EX.i = +b.dataset.k; examStep(); }; });
  root.querySelector('#finish').onclick = function () {
    const left = N - Object.keys(EX.ans).length;
    if (!left) return finishExam();
    const box = el('<div class="confirm" role="alert"><p>Без ответа ' + left + ' ' + plural(left, 'задание', 'задания', 'заданий') + '. Они будут засчитаны как ноль.</p><div class="btns"><button type="button" class="btn pri">Завершить</button><button type="button" class="btn ghost">Вернуться</button></div></div>');
    this.replaceWith(box);
    const b = box.querySelectorAll('button'); b[0].onclick = finishExam; b[1].onclick = examStep; b[1].focus();
  };
  const pr = EX.ans[q.id] ? EX.ans[q.id].state : EX.draft[q.id];
  EX.h = renderQ(root.querySelector('.qhost'), q, {
    exam: true, prior: pr || null,
    onDraft: function (s) { EX.draft[q.id] = s; persistExam(); },
    onAnswer: function (res) { EX.ans[q.id] = res; EX.i = EX.strict ? EX.i + 1 : nextOpen(EX.i); examStep(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
    onSkip: function () { EX.i = EX.strict ? EX.i + 1 : (EX.i + 1) % N; examStep(); },
    prev: EX.i > 0 && !EX.strict ? function () { EX.i--; examStep(); } : null
  });
  tick();
}
function nextOpen(i) { const N = EX.qs.length; for (let k = 1; k <= N; k++) { const j = (i + k) % N; if (!EX.ans[EX.qs[j].id]) return j; } return Math.min(i + 1, N - 1); }
let tickH;
function tick() {
  clearInterval(tickH);
  const paint = function () { const t = document.getElementById('timer'); if (!t || !EX || EX.done) { clearInterval(tickH); return; }
    if (EX.strict) {
      const q = EX.qs[EX.i]; const lf = Math.max(0, slotOf(q) - Math.floor((Date.now() - EX.ts) / 1000));
      if (!lf) { clearInterval(tickH); if (EX.h) EX.h.timeUp(); return; }
      const all = lf + EX.qs.slice(EX.i + 1).reduce(function (a, x) { return a + slotOf(x); }, 0);
      t.innerHTML = dots(Math.floor(lf / 60) + ':' + String(lf % 60).padStart(2, '0'), Math.floor(lf / 60) + ' минут ' + (lf % 60) + ' секунд', true);
      const ta = document.getElementById('tall'); if (ta) ta.textContent = 'до конца варианта ' + Math.ceil(all / 60) + ' мин';
      return;
    }
    const left = Math.max(0, EXAM_SEC - Math.floor((Date.now() - EX.t0) / 1000)); if (!left) { clearInterval(tickH); EX.timeout = true; finishExam(); return; } const m = Math.floor(left / 60), s = left % 60; t.innerHTML = dots(String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'), m + ' минут ' + s + ' секунд', true); };
  paint(); tickH = setInterval(paint, 1000);
}
function finishExam() {
  EX.done = true; clearInterval(tickH);
  let score = 0, max = 0;
  EX.qs.forEach(function (q) { max += q.pts; const r = EX.ans[q.id]; if (r) { score += r.score; record(q, !!r.ok); } });
  const pct = Math.round(score / max * 100);
  S.exams.push({ date: new Date().toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }), score: score, max: max, pct: pct, mode: EX.mode, ts: Date.now(), min: Math.min(45, Math.round((Date.now() - EX.t0) / 60000)), timeout: !!EX.timeout });
  S.exam = null; aiSync();
  EX.result = { score: score, max: max, pct: pct, rec: S.exams.length - 1, min: S.exams[S.exams.length - 1].min };
  save(); paintNav('exam'); paintRail(null); showResult();
}
function showResult() {
  const main = document.getElementById('main'); const R = EX.result; const g = gradeOf(R.pct);
  const byT = {}; EX.qs.forEach(function (q) { const k = q.topic.id; byT[k] = byT[k] || { s: 0, m: 0 }; byT[k].m += q.pts; const r = EX.ans[q.id]; if (r) byT[k].s += r.score; });
  const weak = Object.keys(byT).filter(function (k) { return byT[k].s / byT[k].m < .6; });
  main.innerHTML = '<div class="view"><section class="result-hero"><div class="card glow ' + (R.pct >= 80 ? 'green' : R.pct >= 60 ? 'orange' : 'pink') + ' bigcard"><h1>Результат</h1><div class="gradebig"><span class="big thin" id="pctbig">' + g.n + '<small>/10</small></span><span class="glbl">примерная оценка<br>за экзамен</span></div><p id="pctline" style="margin:0;font-size:16px"><b class="num">' + fmt(R.score) + ' из ' + R.max + '</b> баллов (' + R.pct + '%) · <b>' + g.t + '</b>' + (R.min != null ? ' · ' + R.min + ' мин' : '') + (EX.timeout ? ' · время вышло' : '') + '</p><p class="faint" style="margin:8px 0 0;font-size:13px">Баллы — по правилам экзамена: один ответ и краткий ответ — 1; несколько ответов — 2 (одна ошибка или один пропущенный вариант — 1); соответствие — 3 (одна ошибка — 2, две — 1, три и больше — 0); мини-кейс — до 3. Официальная шкала перевода баллов в оценку приложена к программе учебной дисциплины, здесь её нет, поэтому оценка примерная: доля баллов × 10 с округлением.</p></div>' +
    '<div class="card"><h2>Что подтянуть</h2>' + (weak.length ? '<p class="muted" style="margin-top:8px">Темы, где меньше 60% баллов:</p><div class="btns" style="margin-top:10px">' + weak.map(function (k) { return '<a class="btn" href="#t/' + k + '">' + esc(TBY[k].short) + '</a>'; }).join('') + '</div>' : '<p class="muted" style="margin-top:8px">Слабых тем нет.</p>') + '<div class="btns" style="margin-top:18px"><button type="button" class="btn pri" id="again">Новая попытка</button><a class="btn ghost" href="#mistakes">Разобрать ошибки</a></div></div></section>' +
    '<section class="sec"><div class="head"><h2>Разбор</h2><span class="faint">открытые ответы можно переоценить</span></div><div class="review">' +
    EX.qs.map(function (q, k) { const r = EX.ans[q.id]; const cls = !r ? 'bad' : r.ok ? 'ok' : r.score > 0 ? 'part' : 'bad'; return '<div class="ritem ' + cls + '" data-k="' + k + '"><span class="n">' + (k + 1) + '</span><div><div style="font-size:14.5px">' + esc(q.t === 'fill' ? q.q.replace(/\{\d\}/g, '____') : q.q) + '</div><div class="chips" style="margin-top:6px">' + srcChip(q) + '<span class="chip">' + esc(q.topic.short) + '</span></div><details><summary>' + (r ? 'Мой ответ и правильный' : 'Без ответа — показать правильный') + '</summary><div class="rq"></div></details></div><span class="sc">' + fmt(r ? r.score : 0) + ' / ' + q.pts + '</span></div>'; }).join('') +
    '</div></section></div>';
  main.querySelector('#again').onclick = function () { EX = null; route(); };
  main.querySelectorAll('.ritem details').forEach(function (d) {
    d.addEventListener('toggle', function () {
      if (!d.open || d._done) return; d._done = true;
      const k = +d.closest('.ritem').dataset.k; const q = EX.qs[k]; const r = EX.ans[q.id];
      renderQ(d.querySelector('.rq'), q, { review: true, prior: r ? r.state : null, onRegrade: function (nr) { EX.ans[q.id] = nr; regrade(); } }).reveal(r || { ok: false, score: 0 });
    });
  });
  function regrade() {
    let score = 0; EX.qs.forEach(function (q) { const r = EX.ans[q.id]; if (r) score += r.score; });
    const pct = Math.round(score / R.max * 100); R.score = score; R.pct = pct; S.exams[R.rec].score = score; S.exams[R.rec].pct = pct; save();
    EX.qs.forEach(function (q, k) { const r = EX.ans[q.id]; const it = main.querySelector('.ritem[data-k="' + k + '"]'); it.querySelector('.sc').textContent = fmt(r ? r.score : 0) + ' / ' + q.pts; it.classList.remove('ok', 'part', 'bad'); it.classList.add(!r ? 'bad' : r.ok ? 'ok' : r.score > 0 ? 'part' : 'bad'); if (r) record(q, !!r.ok); });
    const g2 = gradeOf(pct); main.querySelector('#pctbig').innerHTML = g2.n + '<small>/10</small>';
    main.querySelector('#pctline').innerHTML = '<b class="num">' + fmt(score) + ' из ' + R.max + '</b> баллов (' + pct + '%) · <b>' + g2.t + '</b>' + (R.min != null ? ' · ' + R.min + ' мин' : '') + (EX.timeout ? ' · время вышло' : '');
  }
}

/* ── карточки ────────────────────────────────────── */
function viewCards() {
  return '<div class="view"><header class="card glow orange thero"><div><h1>Термины и модели</h1><p class="lead">На экзамене четыре задания «впишите термин» и задания на соответствие. Нажми на карточку, чтобы перевернуть.</p>' +
    '<div class="filters"><button type="button" class="fchip" id="dir" aria-pressed="false">Сначала описание, потом термин</button><button type="button" class="fchip" id="onlyNew" aria-pressed="false">Только невыученные</button></div></div></header><div id="croot"></div></div>';
}
function bindCards() {
  const root = document.getElementById('croot'); let rev = false, onlyNew = false, i = 0, deck;
  function make() { deck = shuffle(window.CARDS.filter(function (c) { return !onlyNew || !S.cards[c[0]]; })); i = 0; }
  make();
  document.getElementById('dir').onclick = function () { rev = !rev; this.setAttribute('aria-pressed', rev); draw(); };
  document.getElementById('onlyNew').onclick = function () { onlyNew = !onlyNew; this.setAttribute('aria-pressed', onlyNew); make(); draw(); };
  function draw() {
    const known = window.CARDS.filter(function (c) { return S.cards[c[0]]; }).length;
    if (!deck.length || i >= deck.length) { root.innerHTML = '<div class="card empty"><div class="big">' + dots(known + '/' + window.CARDS.length, 'Выучено ' + known) + '</div><h2>Колода пройдена</h2><div class="btns" style="justify-content:center"><button type="button" class="btn pri" id="re">Перемешать заново</button></div></div>'; root.querySelector('#re').onclick = function () { if (onlyNew && known >= window.CARDS.length) { onlyNew = false; document.getElementById('onlyNew').setAttribute('aria-pressed', 'false'); } make(); draw(); }; return; }
    const c = deck[i]; const front = rev ? c[1] : c[0], back = rev ? c[0] : c[1];
    const sz = function (t) { return t.length > 190 ? ' xs' : t.length > 110 ? ' sm' : t.length > 48 ? ' md' : ''; };
    root.innerHTML = '<div class="fc-wrap"><div class="fc-top"><span class="num">осталось ' + (deck.length - i) + '</span><div class="fc-bar" aria-hidden="true"><i style="width:' + Math.round(i / deck.length * 100) + '%"></i></div><span class="faint">выучено ' + known + ' из ' + window.CARDS.length + '</span></div>' +
      '<div class="flash" tabindex="0" role="button" aria-label="Перевернуть карточку"><div class="inner">' +
        '<div class="face front"><span class="tag">' + (rev ? 'Описание' : 'Термин') + '</span><div class="q' + sz(front) + '"></div><span class="hint">нажми, чтобы перевернуть</span></div>' +
        '<div class="face back"><span class="tag">' + (rev ? 'Термин' : 'Что это') + '</span><div class="was"></div><div class="q' + sz(back) + '"></div><span class="hint">знаешь? отметь ниже</span></div>' +
      '</div></div>' +
      '<div class="fc-btns"><button type="button" class="btn" id="again">' + ico('redo') + 'Ещё повторю</button><button type="button" class="btn pri" id="know">Знаю ' + ico('arrow') + '</button></div>' +
      '<p class="fc-keys faint">Пробел — перевернуть · ← ещё повторю · → знаю</p></div>';
    root.querySelector('.front .q').textContent = front; root.querySelector('.back .was').textContent = front; root.querySelector('.back .q').textContent = back;
    const f = root.querySelector('.flash'); f.onclick = function () { f.classList.toggle('flipped'); };
    f.onkeydown = function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); f.click(); } };
    root.querySelector('#know').onclick = function () { S.cards[c[0]] = 1; save(); i++; draw(); };
    root.querySelector('#again').onclick = function () { delete S.cards[c[0]]; save(); deck.push(c); i++; draw(); };
  }
  if (!window.__fcKeys) { window.__fcKeys = 1; document.addEventListener('keydown', function (e) {
    const r = document.getElementById('croot'); if (!r || (e.target.closest && e.target.closest('input,textarea,button,a'))) return;
    const b = e.key === 'ArrowRight' ? r.querySelector('#know') : e.key === 'ArrowLeft' ? r.querySelector('#again') : null;
    if (b) { e.preventDefault(); b.click(); return; }
    if (e.key === ' ' && !e.target.closest('.flash')) { const f = r.querySelector('.flash'); if (f) { e.preventDefault(); f.click(); } }
  }); }
  draw();
}

/* ── шпаргалка и материалы ───────────────────────── */
function viewCheat() {
  return '<div class="view"><header class="card glow violet thero"><div><h1>Шпаргалка</h1><p class="lead">Ловушки и запоминалки всех тем на одной странице. Читай вслух утром перед экзаменом.</p></div></header>' +
    '<div class="cheat">' + TOPICS.map(function (t) { return '<div class="card"><h3><span class="faint num">' + t.n + '.</span> ' + esc(t.title) + '</h3><div class="simple" style="grid-template-columns:1fr;margin:8px 0">' + esc(t.mnemonic) + '</div><ul>' + t.traps.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div>'; }).join('') + '</div>' +
    '<section class="sec card"><h2 style="margin-bottom:12px">Термины, модели и авторы</h2><div class="authors">' + window.CARDS.map(function (c) { return '<div><b>' + esc(c[0]) + '</b><span>' + esc(c[1]) + '</span></div>'; }).join('') + '</div></section></div>';
}

/* ── перенос прогресса ───────────────────────────── */
function b64(u) { let s = ''; for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
async function enc(o) {
  const u = new TextEncoder().encode(JSON.stringify(o));
  try { if (window.CompressionStream) { const z = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); return 'z' + b64(z); } } catch (e) {}
  return 'p' + b64(u);
}
async function dec(s) {
  let u = unb64(s.slice(1));
  if (s[0] === 'z') u = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(u));
}
function packState() { return { v: 1, q: S.q, box: S.box, read: S.read, exams: S.exams, cards: S.cards, plan: S.plan, log: S.log }; }
function merge(o) {
  Object.keys(o.q || {}).forEach(function (k) { const a = S.q[k], b = o.q[k]; S.q[k] = !a ? b : { c: Math.max(a.c, b.c), w: Math.max(a.w, b.w), last: a.last || b.last }; });
  Object.keys(o.box || {}).forEach(function (k) { if (!(S.q[k] && S.q[k].last && S.box[k] == null)) S.box[k] = Math.min(S.box[k] == null ? 9 : S.box[k], o.box[k]); });
  ['read', 'cards', 'plan'].forEach(function (f) { Object.assign(S[f], o[f] || {}); });
  Object.keys(o.log || {}).forEach(function (d) { S.log[d] = Math.max(S.log[d] || 0, o.log[d]); });
  const seen = {}; S.exams = S.exams.concat(o.exams || []).filter(function (e) { const k = e.date + e.score; if (seen[k]) return false; seen[k] = 1; return true; });
  save();
}
function viewSync() {
  return '<div class="view">' + profileHead() + '<div class="sync-h"><h2>Перенести прогресс</h2><p class="muted">Скопируй код слева и вставь его на другом устройстве справа — ответы сложатся, ничего не пропадёт.</p></div>' +
    '<div class="grid2"><div class="card"><h2>Отсюда</h2><p class="muted" style="margin-top:8px">Отправь код себе в «Избранное».</p><textarea id="code" readonly style="min-height:120px;font-size:13px"></textarea><div class="btns" style="margin-top:10px"><button type="button" class="btn pri" id="copy">Скопировать код</button></div></div>' +
    '<div class="card"><h2>Сюда</h2><p class="muted" style="margin-top:8px">Вставь код с другого устройства.</p><textarea id="incode" style="min-height:120px;font-size:13px" placeholder="Вставь код сюда"></textarea><div class="btns" style="margin-top:10px"><button type="button" class="btn pri" id="imp">Добавить прогресс</button></div></div></div>' +
    '<div class="card" style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span class="muted">Начать подготовку с нуля на этом устройстве</span><a class="btn ghost" href="#reset">Стереть прогресс</a></div></div>';
}
function bindSync() {
  enc(packState()).then(function (c) { const t = document.getElementById('code'); if (t) t.value = c; });
  document.getElementById('copy').onclick = function () {
    const v = document.getElementById('code').value;
    const fallback = function () { const t = document.getElementById('code'); t.focus(); t.select(); toast('Код выделен — скопируй его'); };
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(function () { toast('Скопировано'); }, fallback); else fallback();
  };
  document.getElementById('imp').onclick = function () { importCode(document.getElementById('incode').value.trim()); };
}
function importCode(c) {
  if (!c) return toast('Код пустой');
  dec(c).then(function (o) { merge(o); toast('Прогресс добавлен'); location.hash = '#home'; }, function () { toast('Не получилось прочитать код. Скопируй его целиком.'); });
}

/* ── роутер ──────────────────────────────────────── */
let curNav = 'home', curSide = null;
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h.indexOf('sync=') === 0) { importCode(h.slice(5)); return; }
  const main = document.getElementById('main');
  let html = '', bind = null, nav = '', side = null;
  if (h === 'home') { html = viewHome(); bind = bindHome; nav = 'home'; }
  else if (h === 'topics') { html = viewTopicsList(); nav = 'course'; }
  else if (h === 'course') { html = viewCourse(); bind = bindCourse; nav = 'course'; }
  else if (h === 'fast') { html = viewFast(); nav = 'course'; }
  else if (h.indexOf('drill/') === 0 && DRILL.some(function (x) { return x[0] === h.slice(6); })) { const tp = h.slice(6); html = viewDrill(tp); bind = function () { bindDrill(tp); }; nav = 'course'; }
  else if (h.indexOf('c/') === 0) {
    const p = h.split('/'); const t = TBY[p[1]]; if (!t) { location.hash = '#course'; return; }
    side = t.id; nav = 'course'; const st = courseSteps(t);
    if (!p[2]) { html = viewCTopic(t); }
    else if (p[2] === 'train') { html = viewTrain(t); bind = function () { bindTrain(t); }; }
    else if (p[2] === 'leak') { html = viewLeakT(t); bind = function () { bindLeakT(t); }; }
    else if (p[2] === 'twin') { html = viewTwinT(t); bind = function () { bindTwinT(t); }; }
    else if (p[2] === 'case') { html = viewCase(t); bind = function () { bindCase(t); }; }
    else { const k = Math.max(0, Math.min(st.length - 1, +p[2] || 0)); html = viewStep(t, k); bind = function () { bindStep(t, k); }; }
  }
  else if (h.indexOf('t/') === 0) {
    const p = h.split('/'); const t = TBY[p[1]];
    if (!t) { location.hash = '#home'; return; }
    side = t.id; nav = 'course';
    if (p[2] === 'q') { html = viewQuiz(t); bind = function () { bindQuiz(t); }; }
    else if (p[2] && p[2][0] === 's') { const si = +p[2].slice(1); html = viewTheory(t); bind = function () { const b = main.querySelector('[data-read]'); if (b) b.onclick = function () { S.read[t.id] = 1; save(); }; main.querySelectorAll('[data-brief]').forEach(function (x) { x.onclick = function () { S.short = x.dataset.brief === '1'; save(); location.hash = '#t/' + t.id; }; }); setTimeout(function () { const el = document.getElementById('sec-' + si); if (el) { el.scrollIntoView({ block: 'start' }); el.classList.add('flash-sec'); } }, 60); }; }
    else { html = viewTheory(t); bind = function () { const b = main.querySelector('[data-read]'); if (b) b.onclick = function () { S.read[t.id] = 1; save(); }; main.querySelectorAll('[data-brief]').forEach(function (x) { x.onclick = function () { S.short = x.dataset.brief === '1'; save(); route(); }; }); }; }
  }
  else if (h.indexOf('bank') === 0) { html = viewBank(h); bind = function () { bindBank(h); }; nav = parseBank(h).src === 'leak' ? 'leak' : parseBank(h).src === 'list' ? 'book' : ''; }
  else if (h === 'mistakes' || h.indexOf('mistakes/') === 0) { html = viewMistakes(h); bind = function () { bindMistakes(h); }; nav = 'redo'; }
  else if (h === 'exam') { if (EX && EX.done) EX = null; html = viewExam(); bind = bindExam; nav = 'exam'; }
  else if (h === 'cards') { html = viewCards(); bind = bindCards; nav = 'cards'; }
  else if (h === 'cheat') { html = viewCheat(); nav = 'sheet'; }
  else if (h === 'list' || h === 'materials' || h.indexOf('list/') === 0) { html = viewList(h === 'materials' ? 'list' : h); bind = function () { bindList(h); }; nav = 'book'; }
  else if (h.indexOf('q/') === 0) {
    const q = QBY[h.slice(2)]; if (!q) { location.hash = '#list'; return; }
    side = q.topic.id; nav = q.src === 'list' ? 'book' : q.src === 'leak' || q.src === 'past' ? 'leak' : '';
    html = '<div class="view"><div id="qroot"></div></div>';
    const seq = q.src === 'list' ? LISTQ : q.src === 'leak' ? LEAKQ : q.src === 'past' ? PASTQ : null; const nq = seq ? seq[seq.indexOf(q) + 1] : null;
    bind = function () { runner(document.getElementById('qroot'), [q], { topicLabel: true, key: 'q:' + q.id, theoryFirst: q.src === 'list', endLabel: nq ? (q.src === 'list' ? 'Следующий вопрос' : 'Следующее задание') : null, onEnd: nq ? function () { location.hash = '#q/' + encodeURIComponent(nq.id); } : null, after: '<a class="btn" href="' + (q.src === 'list' ? '#list/' + q.list : '#t/' + q.topic.id + '/q') + '">' + (q.src === 'list' ? 'К карточке вопроса' : 'К заданиям темы') + '</a>' }); };
  }
  else if (h === 'sync') { html = viewSync(); bind = bindSync; nav = 'sync'; }
  else if (h === 'reset') {
    html = '<div class="view"><div class="card empty"><h2>Стереть прогресс?</h2><p class="muted">Удалятся ответы, ошибки, прочитанные темы, попытки экзамена и отметки плана на этом устройстве. Отменить это нельзя. Сначала можно <a href="#sync">сохранить код прогресса</a>.</p><div class="btns" style="justify-content:center"><a class="btn pri" href="#home">Оставить</a><button type="button" class="btn danger" id="wipe">Стереть всё</button></div></div></div>';
    bind = function () { document.getElementById('wipe').onclick = function () { const th = S.theme; S = fresh(); S.theme = th; EX = null; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} toast('Прогресс стёрт'); location.hash = '#home'; }; };
  }
  else { location.hash = '#home'; return; }
  curNav = nav; curSide = side; paintNav(nav); paintRail(side);
  const cr = crumbs(h); if (cr) html = html.replace('<div class="view">', '<div class="view"><nav class="crumbs" aria-label="Путь">' + cr + '</nav>');
  const fb = fastBar(h); if (fb) html = html.replace(/(<div class="view[^"]*">(?:<nav class="crumbs"[^]*?<\/nav>)?)/, '$1' + fb);
  main.innerHTML = html; if (bind) bind();
  hubSum();
  if (!(h.indexOf('t/') === 0 && /\/s\d+$/.test(h))) window.scrollTo(0, 0);
  const t = side ? TBY[side] : null;
  document.title = (t ? t.short + ' · ' : '') + 'Экзамен по УЧР';
  aiSync();
}
/* ── Спросить нейросеть: вопрос собирается здесь, ответ — в Claude или ChatGPT ── */
const AI = { sel: '', sec: '', pend: null, q: '' };
const AI_URL = { claude: ['https://claude.ai/new', 'Claude'], chatgpt: ['https://chatgpt.com/', 'ChatGPT'] };
const AI_QUICK = [['Объясни проще', 'Объясни простыми словами, как будто я слышу это впервые.'], ['Пример из жизни', 'Приведи пример из жизни реальной компании.'], ['Почему такой ответ', 'Почему верный ответ именно такой, а остальные варианты неверны?'], ['Как ответить на экзамене', 'Как коротко и полно ответить на это на письменном экзамене?'], ['Как запомнить', 'Как это легко запомнить?']];
const AI_MAX = 2200;
function aiCut(t, n) { return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; }
function aiHidden() { return /^#exam/.test(location.hash) && !!(S.exam || (EX && !EX.done)); }
function aiContext() {
  const h = location.hash.replace(/^#/, ''), p = h.split('/'), m = document.getElementById('main');
  let t = null;
  if ((p[0] === 't' || p[0] === 'c') && TBY[p[1]]) t = TBY[p[1]];
  else if (p[0] === 'q' && QBY[h.slice(2)]) t = QBY[h.slice(2)].topic;
  else if (p[0] === 'list' && LISTQ[S.pos.list || 0]) t = LISTQ[S.pos.list || 0].topic;
  let cond = '';
  const card = m && (m.querySelector('.qcard') || m.querySelector('.qdeck'));
  if (card) {
    const qt = card.querySelector('.qtext, .dq'), L = [];
    if (qt && qt.textContent.trim()) L.push('Задание: ' + qt.textContent.replace(/\s+/g, ' ').trim());
    const os = [].slice.call(card.querySelectorAll('.opt .otx')).map(function (o) { return o.textContent.replace(/\s+/g, ' ').trim(); });
    if (os.length) L.push('Варианты:\n' + os.map(function (o, k) { return (k + 1) + ') ' + o; }).join('\n'));
    const right = [].slice.call(card.querySelectorAll('.opt.right .otx, .opt.missed .otx')).map(function (o) { return o.textContent.trim(); });
    const wrong = [].slice.call(card.querySelectorAll('.opt.wrong .otx')).map(function (o) { return o.textContent.trim(); });
    if (wrong.length) L.push('Я выбрала неверно: ' + wrong.join('; '));
    if (right.length && (wrong.length || card.querySelector('.opt.locked'))) L.push('Верный ответ по ключу: ' + right.join('; '));
    cond = L.join('\n');
  }
  const h1 = m && m.querySelector('h1');
  const title = h1 ? h1.textContent.replace(/\s+/g, ' ').trim() : 'Человеческие ресурсы';
  return { label: t ? t.n + '. ' + t.short : title, topic: t ? 'тема «' + t.title + '»' : 'страница «' + title + '»', cond: cond };
}
function aiPrompt() {
  const c = aiContext(), q = AI.q.trim(), L = [];
  L.push('Я готовлюсь к письменному экзамену по курсу «Управление человеческими ресурсами»: тесты с одним и несколькими ответами, соответствия, вписать термин и один мини-кейс. Объясни подробно и понятно, на русском, с примером из практики компаний, если это помогает. Если я в чём-то ошибаюсь, поправь.');
  L.push('Где я сейчас: ' + c.topic + (AI.sec ? ', раздел «' + AI.sec + '»' : '') + '.');
  if (AI.sel) L.push('Фрагмент из материалов:\n«' + aiCut(AI.sel, 900) + '»');
  L.push('Мой вопрос: ' + (q || (AI.sel ? 'объясни этот фрагмент подробно.' : c.cond ? 'объясни это задание и почему ответ именно такой.' : 'объясни эту тему подробно.')));
  if (c.cond) { const room = AI_MAX - L.join('\n\n').length - 30; if (room > 200) L.splice(L.length - 1, 0, aiCut(c.cond, room)); }
  return L.join('\n\n');
}
function aiPanelHTML() {
  const c = aiContext();
  return '<div class="ai-head"><div><h3>Спросить нейросеть</h3><p class="faint">Вопрос соберётся вместе с темой и заданием на экране. Ответ откроется в новой вкладке, там можно продолжить разговор.</p></div><button class="round sm" type="button" data-ai="close" aria-label="Закрыть">' + ico('x') + '</button></div>' +
    '<div class="ai-ctx"><span class="chip">' + esc(c.label) + (AI.sec ? ', ' + esc(AI.sec) : '') + '</span>' + (c.cond ? '<span class="chip lime">задание с экрана</span>' : '') + '</div>' +
    (AI.sel ? '<div class="ai-sel"><p>' + esc(aiCut(AI.sel, 400)) + '</p><button type="button" data-ai="unsel">Убрать фрагмент</button></div>' : '<p class="faint ai-hint">Выдели текст в теории или задании — он попадёт в вопрос.</p>') +
    '<textarea id="ai-q" rows="3" placeholder="Что непонятно? Например: чем адаптация отличается от онбординга?" aria-label="Твой вопрос">' + esc(AI.q) + '</textarea>' +
    '<div class="ai-quick">' + AI_QUICK.map(function (x, i) { return '<button type="button" class="chip" data-ai="quick" data-i="' + i + '">' + x[0] + '</button>'; }).join('') + '</div>' +
    '<div class="ai-go"><button type="button" class="btn pri" data-ai="go" data-p="claude">Спросить Claude</button><button type="button" class="btn" data-ai="go" data-p="chatgpt">Спросить ChatGPT</button></div>' +
    '<div class="ai-foot"><details class="ai-prev"><summary class="faint">Что уйдёт в чат</summary><pre id="ai-prev-t">' + esc(aiPrompt()) + '</pre></details><button type="button" class="ai-copy" data-ai="copy">Скопировать</button></div>';
}
function aiEls() {
  let f = document.getElementById('ai-fab');
  if (!f) {
    f = document.createElement('button'); f.type = 'button'; f.id = 'ai-fab'; f.className = 'ai-fab'; f.dataset.ai = 'open'; f.setAttribute('aria-label', 'Спросить нейросеть');
    f.innerHTML = '<i>' + ico('spark') + '</i><span>Спросить нейросеть</span>'; document.body.appendChild(f);
    const p = document.createElement('button'); p.type = 'button'; p.id = 'ai-pick'; p.className = 'ai-pick'; p.dataset.ai = 'open-sel'; p.hidden = true;
    p.innerHTML = ico('spark') + 'Спросить нейросеть'; p.addEventListener('mousedown', function (e) { e.preventDefault(); }); document.body.appendChild(p);
  }
  return f;
}
function aiOpen() {
  let p = document.getElementById('ai');
  if (!p) { p = document.createElement('div'); p.id = 'ai'; p.className = 'ai-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Спросить нейросеть'); document.body.appendChild(p); }
  p.innerHTML = aiPanelHTML(); aiEls().classList.add('on'); document.getElementById('ai-pick').hidden = true;
  const t = document.getElementById('ai-q'); if (t && matchMedia('(pointer:fine)').matches) t.focus();
}
function aiClose() { const p = document.getElementById('ai'); if (p) p.remove(); const f = document.getElementById('ai-fab'); if (f) f.classList.remove('on'); }
function aiPaintPrev() { const x = document.getElementById('ai-prev-t'); if (x) x.textContent = aiPrompt(); }
function aiSync() { const f = aiEls(); f.hidden = aiHidden(); if (f.hidden) { aiClose(); document.getElementById('ai-pick').hidden = true; } else if (document.getElementById('ai')) document.getElementById('ai').innerHTML = aiPanelHTML(); }
function aiCopy(text, msg) { const fail = function () { toast('Не вышло скопировать: выдели текст в «Что уйдёт в чат» вручную'); }; if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { toast(msg); }, fail); else fail(); }
function aiPick() {
  const pick = document.getElementById('ai-pick'); if (!pick) return;
  const s = window.getSelection(), txt = s && !s.isCollapsed ? String(s).replace(/\s+/g, ' ').trim() : '', node = s && s.anchorNode, view = document.getElementById('main');
  if (txt.length < 2 || !node || !view || !view.contains(node) || aiHidden()) { pick.hidden = true; AI.pend = null; return; }
  const e = node.nodeType === 3 ? node.parentElement : node, box = e.closest('.csec, .tsec, .thbox, .qcard, .qdeck, section, article'), hd = box && box.querySelector('h2, h3, summary, b');
  AI.pend = { sel: txt.slice(0, 1500), sec: hd && !hd.contains(e) ? hd.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : '' };
  const r = s.getRangeAt(0).getBoundingClientRect(); pick.hidden = false;
  const w = pick.offsetWidth, ph = pick.offsetHeight, below = r.bottom + 10 + ph < innerHeight - 90;
  pick.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px';
  pick.style.top = (below ? r.bottom + 10 : Math.max(10, r.top - ph - 10)) + 'px';
}
let aiT = null, aiRaf = 0;
window.addEventListener('hashchange', function () { AI.sel = ''; AI.sec = ''; AI.pend = null; });
document.addEventListener('selectionchange', function () { clearTimeout(aiT); aiT = setTimeout(aiPick, 160); });
window.addEventListener('scroll', function () { const p = document.getElementById('ai-pick'); if (p && !p.hidden && !aiRaf) aiRaf = requestAnimationFrame(function () { aiRaf = 0; aiPick(); }); }, { passive: true });
document.addEventListener('input', function (e) { if (e.target.id === 'ai-q') { AI.q = e.target.value; aiPaintPrev(); } });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('ai')) aiClose(); });
document.addEventListener('click', function (e) {
  const b = e.target.closest('[data-ai]'); if (!b) return; const a = b.dataset.ai;
  if (a === 'open') { if (document.getElementById('ai')) aiClose(); else aiOpen(); }
  else if (a === 'open-sel') { if (AI.pend) { AI.sel = AI.pend.sel; AI.sec = AI.pend.sec; } aiOpen(); }
  else if (a === 'close') aiClose();
  else if (a === 'unsel') { AI.sel = ''; AI.sec = ''; aiOpen(); }
  else if (a === 'quick') { const add = AI_QUICK[+b.dataset.i][1], t = document.getElementById('ai-q'); AI.q = AI.q.trim() ? AI.q.trim() + ' ' + add : add; if (t) { t.value = AI.q; t.focus(); } aiPaintPrev(); }
  else if (a === 'copy') aiCopy(aiPrompt(), 'Вопрос скопирован: вставь его в любой чат с нейросетью');
  else if (a === 'go') {
    const u = AI_URL[b.dataset.p], pr = aiPrompt(), url = u[0] + '?q=' + encodeURIComponent(pr);
    if (url.length > 15000) { aiCopy(pr, 'Вопрос длинный: он скопирован, вставь его в ' + u[1]); window.open(u[0], '_blank', 'noopener'); }
    else window.open(url, '_blank', 'noopener');
  }
});

shell();
window.addEventListener('hashchange', route);
sprintAway(); sprintBeat(); setInterval(function () { if (!document.hidden) sprintBeat(); }, 60000);
document.addEventListener('visibilitychange', function () { if (document.hidden) sprintBeat(); else if (sprintAway() && (!location.hash || location.hash === '#home')) route(); });
route();
})();
