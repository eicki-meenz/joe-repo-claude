'use strict';
/* Morgenmobi – reduzierter Intervall-Timer für die Morgen-Mobilisation. Daten nur lokal (localStorage). */

const KEY = 'morgenmobi-v1';
const view = document.getElementById('view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const SIDES = { '': [''], l: ['links'], r: ['rechts'], lr: ['links', 'rechts'], rl: ['rechts', 'links'] };
const SIDE_LABEL = { '': 'ohne', l: 'nur links', r: 'nur rechts', lr: 'links → rechts', rl: 'rechts → links' };
const SIDE_SHORT = { '': '', l: ' L', r: ' R', lr: ' L+R', rl: ' R+L' };

const ICON = {
  speaker: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M11 5L6 9H3v6h3l5 4z"/><path d="M16 9l5 6M21 9l-5 6"/></svg>',
  flame: '<svg viewBox="0 0 24 24"><path d="M12 2.5c.5 3.5 4.5 5.5 4.5 10a4.5 4.5 0 01-9 0c0-2 1-3.4 2-4.3.2 1.6 1 2.6 2 3.1-.6-3 .1-6.1.5-8.8z"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14" stroke-width="3.2"/></svg>',
  prev: '<svg viewBox="0 0 24 24"><path d="M18 6l-8 6 8 6zM6 6v12"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M6 6l8 6-8 6zM18 6v12"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  repeat: '<svg viewBox="0 0 24 24"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 013-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 01-3 3H3"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};

function defaultSteps() {
  return [
    { id: uid(), name: 'Knee to Wall', secs: 60, side: 'r', rounds: 1, rest: 0,
      hint: 'Fuß eine Handbreit vor der Wand, Knie über die Zehen zur Wand schieben. Ferse bleibt am Boden.' },
    { id: uid(), name: 'Wade im einbeinigen Hund', secs: 45, side: 'lr', rounds: 1, rest: 0,
      hint: 'Herabschauender Hund, ein Bein abheben, Ferse des Standbeins Richtung Boden.' },
    { id: uid(), name: 'Müller-Wohlfahrt-Stretch 1', secs: 60, side: '', rounds: 1, rest: 0, hint: '' },
    { id: uid(), name: 'Müller-Wohlfahrt-Stretch 2', secs: 60, side: '', rounds: 1, rest: 0, hint: '' },
    { id: uid(), name: 'Wall-Sit', secs: 30, side: '', rounds: 3, rest: 15,
      hint: 'Rücken an die Wand, Knie etwa 90°, Gewicht auf den Fersen.' },
    { id: uid(), name: 'Knee to Wall', secs: 60, side: 'r', rounds: 1, rest: 0,
      hint: 'Zum Abschluss noch einmal das rechte Sprunggelenk.' },
  ];
}
const MAX_PER_DAY = 4;
// Segmentfarben pro Durchgang: 1. = Schemafarbe, dann Regenbogen
const RUN_COLORS = ['var(--hot)', '#34d399', '#60a5fa', '#a78bfa'];
function dotStyle(n) {
  if (!n) return '';
  if (n === 1) return '';
  const step = 360 / n;
  return `background:conic-gradient(${Array.from({ length: n }, (_, i) => `${RUN_COLORS[i]} ${i * step}deg ${(i + 1) * step}deg`).join(',')})`;
}
const DEFAULTS = { transition: 10, prep: 5, voice: true, beeps: true, theme: 'dawn', freeWork: 30, freeRest: 5 };
const THEMES = [['dawn', 'Morgengrauen'], ['soft', 'Sanft'], ['bold', 'Kräftig']];
const APPEARANCES = [['system', 'Wie iPhone'], ['light', 'Hell'], ['dark', 'Dunkel']];
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const root = document.documentElement;
  root.dataset.theme = S.theme || 'dawn';
  const mode = S.appearance || 'system';
  const light = mode === 'light' || (mode === 'system' && !darkMQ.matches);
  root.classList.toggle('light', light);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#f3f4f7' : '#0d1017');
}
darkMQ.addEventListener?.('change', applyTheme);

let S = load();
function load() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(KEY)); } catch {}
  if (!d || !Array.isArray(d.steps)) d = { steps: defaultSteps() };
  const st = { ...DEFAULTS, days: {}, total: 0, ...d };
  // Umstieg: früher nur Liste der Tage, jetzt Anzahl Durchgänge pro Tag
  if (Array.isArray(st.history)) { for (const k of st.history) st.days[k] = Math.max(st.days[k] || 0, 1); delete st.history; }
  return st;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

/* ---------- Tage & Serie (Tag beginnt um 4 Uhr) ---------- */
function dayKey(t = Date.now()) {
  const d = new Date(t - 4 * 3600e3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function shiftDay(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n, 12).getTime() + 4 * 3600e3);
}
function streak() {
  const set = new Set(Object.keys(S.days).filter(k => S.days[k] > 0));
  let k = dayKey();
  if (!set.has(k)) k = shiftDay(k, -1);
  let n = 0;
  while (set.has(k)) { n++; k = shiftDay(k, -1); }
  return n;
}

/* ---------- Ablauf in Phasen zerlegen ---------- */
function buildPhases() {
  const steps = S.steps.filter(s => s.secs > 0);
  const ph = [];
  steps.forEach((s, si) => {
    const sides = SIDES[s.side] || [''];
    sides.forEach((side, k) => {
      const rounds = Math.max(1, s.rounds || 1);
      for (let r = 1; r <= rounds; r++) {
        ph.push({ type: 'work', secs: s.secs, name: s.name, lang: s.lang || 'auto', hint: s.hint, side, round: r, rounds, step: si + 1, steps: steps.length });
        if (r < rounds && s.rest > 0) ph.push({ type: 'rest', secs: s.rest, step: si + 1, steps: steps.length });
      }
      const last = si === steps.length - 1 && k === sides.length - 1;
      if (!last && S.transition > 0) ph.push({ type: 'switch', secs: S.transition, step: si + 1, steps: steps.length });
    });
  });
  if (ph.length && S.prep > 0) ph.unshift({ type: 'prep', secs: S.prep, step: 1, steps: steps.length });
  let next = null;
  for (let i = ph.length - 1; i >= 0; i--) { ph[i].next = next; if (ph[i].type === 'work') next = ph[i]; }
  return ph;
}
const sum = ph => ph.reduce((a, p) => a + p.secs, 0);
const fmt = s => { s = Math.max(0, Math.round(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fmtSecs = s => s < 60 ? `${s} s` : fmt(s);
const sideText = p => p.side ? `${p.side}` : '';
const workTail = p => [p.side, p.rounds > 1 ? `Runde ${p.round} von ${p.rounds}` : '', `${p.secs} Sekunden`].filter(Boolean).join('. ') + '.';

/* ---------- Ton, Stimme, Haptik, Wachhalten ---------- */
let ac = null;
function unlockAudio() {
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
  } catch {}
  try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch {}
}
function tone(freq, dur = 0.12, vol = 0.28, when = 0) {
  if (!S.beeps || !ac) return;
  try {
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + 0.05);
  } catch {}
}
const beepTick = () => tone(660, 0.1);
const beepGo = () => { tone(880, 0.12); tone(1320, 0.22, 0.3, 0.12); };
// „Noch 15 Sekunden“: weicher Doppelton, anders als die Pieptöne
const chime15 = () => {
  if (!S.beeps || !ac) return;
  try {
    [[1175, 0], [880, 0.16]].forEach(([f, w]) => {
      const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.6);
    });
  } catch {}
};
const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i === 3 ? 0.5 : 0.16, 0.3, i * 0.15));

const VOICES = { de: null, en: null };
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices(), norm = l => (l || '').replace('_', '-');
    VOICES.de = vs.find(v => norm(v.lang) === 'de-DE' && /Anna|Helena|Petra|Markus/i.test(v.name)) || vs.find(v => /^de/i.test(norm(v.lang))) || null;
    VOICES.en = vs.find(v => norm(v.lang) === 'en-US' && /Samantha|Ava|Allison|Nicky/i.test(v.name)) || vs.find(v => norm(v.lang) === 'en-GB' && /Daniel|Kate|Serena/i.test(v.name))
      || vs.find(v => /^en/i.test(norm(v.lang))) || null;
  } catch {}
}

/* Sprache eines Übungsnamens: pro Wort raten, Läufe gleicher Sprache bilden. */
const EN_WORDS = new Set(('knee to wall sit sits stretch stretching dog down downward upward up calf calves hamstring hamstrings hip hips flexor flexors squat squats lunge lunges ' +
  'plank planks bridge bridges glute glutes world greatest the of and with single leg legs side split splits pigeon cat cow child pose couch ankle ankles mobility mobilization ' +
  'rotations reach reaches opener open hold march walk walkout cobra twist foam roll roller wide deep good morning chest shoulder shoulders thoracic spine back ' +
  'front rear swing swings circle circles raise raises heel heels toe toes kick mountain climber climbers jumping jack jacks burpee burpees push pushup pull row press dead bug bird ' +
  'lying standing seated kneeling warrior lizard frog butterfly scorpion thread needle bear crawl hollow superman flow sun salutation ninety rock rocks dorsiflexion').split(' '));
const DE_WORDS = new Set(('im in der die das den dem des und mit ohne auf an zur zum links rechts bein beine beinig wade waden dehnen dehnung hund hüfte rücken knie sprunggelenk ' +
  'hintere vordere kette runde übung pause einbeinig einbeinigen einbeiniger beidbeinig vorbeuge ausfallschritt seitlich liegend stehend sitzend wand oberschenkel ' +
  'brustwirbelsäule wirbelsäule schulter schultern kreisen kreis drehen drehung halten strecken beugen fuß füße zehen ferse boden katze kuh kind taube brücke').split(' '));
function wordLang(w) {
  const x = w.toLowerCase().replace(/[^a-zäöüß0-9/]/g, '');
  if (!x || /^[0-9/]+$/.test(x)) return null;
  if (/[äöüß]/.test(x) || DE_WORDS.has(x)) return 'de';
  if (EN_WORDS.has(x)) return 'en';
  if (/(ung|ungen|keit|heit|lich|chen|igen|isch|ieren)$/.test(x)) return 'de';
  return null; // unbekannt: hängt sich an die Nachbarn
}
function nameParts(name, lang = 'auto') {
  if (lang === 'de' || lang === 'en') return [{ t: name, l: lang }];
  const words = String(name).split(/(\s+|-)/).filter(w => w && w !== '-' && !/^\s+$/.test(w));
  const tagged = words.map(w => ({ t: w, l: wordLang(w) }));
  const first = tagged.find(x => x.l)?.l || 'de';
  let cur = first;
  for (const x of tagged) { if (x.l) cur = x.l; else x.l = cur; }
  return tagged.reduce((acc, x) => {
    const last = acc[acc.length - 1];
    if (last && last.l === x.l) last.t += ' ' + x.t; else acc.push({ ...x });
    return acc;
  }, []);
}
function detectLabel(name) {
  const ls = [...new Set(nameParts(name).map(p => p.l))];
  return ls.length > 1 ? 'gemischt' : ls[0] === 'en' ? 'Englisch' : 'Deutsch';
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.addEventListener?.('voiceschanged', pickVoice); }
// say('Text', {t, l}, [...]) – Strings sind Deutsch, Objekte tragen ihre Sprache.
function say(...pieces) {
  if (!S.voice || !('speechSynthesis' in window)) return;
  const parts = pieces.flat().filter(Boolean).map(p => typeof p === 'string' ? { t: p, l: 'de' } : p)
    .reduce((acc, p) => { const last = acc[acc.length - 1]; if (last && last.l === p.l) last.t += ' ' + p.t; else acc.push({ ...p }); return acc; }, []);
  try {
    if (speechSynthesis.speaking || speechSynthesis.pending) speechSynthesis.cancel();
    for (const p of parts) {
      const u = new SpeechSynthesisUtterance(p.t);
      u.lang = p.l === 'en' ? 'en-US' : 'de-DE';
      if (VOICES[p.l]) u.voice = VOICES[p.l];
      u.rate = 1.02;
      speechSynthesis.speak(u);
    }
  } catch {}
}
const spokenName = ph => nameParts(ph.name, ph.lang);
function setVoice(on) {
  S.voice = on; save();
  if (!on) try { speechSynthesis.cancel(); } catch {}
}

const hapticEl = document.getElementById('haptic');
function haptic() { try { if (navigator.vibrate) navigator.vibrate(15); else hapticEl.click(); } catch {} }

let wakeLock = null;
async function wake() { try { if ('wakeLock' in navigator && W) wakeLock = await navigator.wakeLock.request('screen'); } catch {} }
function sleep() { try { wakeLock?.release(); } catch {} wakeLock = null; }

/* ---------- Workout-Engine ---------- */
let W = null, timer = null;

/* Freier Timer: endlos Arbeit/Pause, zählt nicht für die Serie */
function freeCycle(n) {
  const out = [{ type: 'work', secs: S.freeWork, name: `Runde ${n}`, round: n, free: true }];
  if (S.freeRest > 0) out.push({ type: 'rest', secs: S.freeRest, free: true, nextRound: n + 1 });
  return out;
}
function startRun(free = false) {
  const ph = free ? [...(S.prep > 0 ? [{ type: 'prep', secs: S.prep, free: true }] : []), ...freeCycle(1)] : buildPhases();
  if (!ph.length) return;
  unlockAudio(); haptic();
  W = { ph, i: 0, endAt: 0, paused: false, left: 0, half: false, q15: false, beep: null, startedAt: Date.now(), free, cycles: 1 };
  renderRun();
  enter(0, true);
  wake();
  clearInterval(timer); timer = setInterval(tick, 200);
}

function enter(i, speak = true) {
  W.i = i; W.half = false; W.q15 = false; W.beep = null;
  const p = W.ph[i];
  W.endAt = Date.now() + p.secs * 1000;
  if (W.paused) W.left = p.secs * 1000;
  paintPhase();
  if (!speak) return;
  if (W.free) { // nur Töne, keine Sprache
    if (p.type === 'work') { beepGo(); haptic(); } else if (p.type === 'rest') tone(520, 0.2);
    return;
  }
  if (p.type === 'work') {
    beepGo(); haptic();
    say(spokenName(p), workTail(p));
  } else if (p.type === 'prep') {
    say(`${greeting()}. Als Erstes:`, spokenName(p.next), sideText(p.next) + '.');
  } else if (p.type === 'rest') {
    tone(520, 0.2); say(`Pause. ${p.secs} Sekunden.`);
  } else if (p.next) {
    tone(520, 0.2);
    const n = p.next;
    n.name === W.ph[i - 1]?.name && n.side ? say(`Seite wechseln. ${n.side}.`) : say('Wechsel. Als Nächstes:', spokenName(n), sideText(n) + '.');
  }
}

function tick() {
  if (!W || W.paused) return;
  let rem = W.endAt - Date.now();
  while (rem <= 0) {
    if (W.i >= W.ph.length - 1) { if (W.free) W.ph.push(...freeCycle(++W.cycles)); else return finish(); }
    const over = -rem;
    enter(W.i + 1, over < 1500); // nach langem Hintergrund nicht jede verpasste Phase ansagen
    W.endAt -= over;
    rem = W.endAt - Date.now();
  }
  const p = W.ph[W.i], sec = Math.ceil(rem / 1000);
  if (sec <= 3 && sec >= 1 && W.beep !== sec) { W.beep = sec; beepTick(); }
  if (W.free && p.type === 'work' && p.secs > 15 && !W.q15 && rem <= 15000) { W.q15 = true; if (rem > 13500) chime15(); }
  if (!W.free && p.type === 'work' && p.secs >= 30 && !W.half && rem <= p.secs * 500) {
    W.half = true;
    if (rem > 4000) say(p.side && p.rounds === 1 ? 'Halbzeit.' : 'Halbzeit. Dranbleiben.');
  }
  paintTime(rem);
}

function togglePause() {
  if (!W) return;
  haptic();
  if (W.paused) { W.paused = false; W.endAt = Date.now() + W.left; say('Weiter.'); }
  else { W.paused = true; W.left = W.endAt - Date.now(); try { speechSynthesis.cancel(); } catch {} }
  paintPhase(); paintTime(W.paused ? W.left : W.endAt - Date.now());
}
function skip(dir) {
  if (!W) return;
  haptic();
  const elapsed = W.ph[W.i].secs * 1000 - (W.paused ? W.left : W.endAt - Date.now());
  if (dir < 0 && elapsed > 3000) return enter(W.i);
  const j = W.i + dir;
  if (j < 0) return enter(0);
  if (j >= W.ph.length) { if (!W.free) return finish(); W.ph.push(...freeCycle(++W.cycles)); }
  enter(j);
}
function stopRun() {
  clearInterval(timer); timer = null; W = null; sleep();
  try { speechSynthesis.cancel(); } catch {}
}

function finish() {
  const mins = Math.max(1, Math.round((Date.now() - W.startedAt) / 60000));
  stopRun();
  const k = dayKey();
  const before = S.days[k] || 0;
  S.days[k] = Math.min(MAX_PER_DAY, before + 1);
  const keys = Object.keys(S.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - 400))) delete S.days[old];
  S.total = (S.total || 0) + 1;
  save();
  const st = streak();
  fanfare(); haptic();
  setTimeout(() => say(`Geschafft! ${st === 1 ? 'Tag eins.' : `${st} Tage in Folge.`}`), 700);
  renderEnd(st, mins, before + 1);
  confetti();
}

/* ---------- Ansichten ---------- */
function greeting() {
  const h = new Date().getHours();
  return h < 4 ? 'Gute Nacht' : h < 11 ? 'Guten Morgen' : h < 17 ? 'Hallo' : 'Guten Abend';
}

function renderHome() {
  const st = streak(), today = dayKey(), done = S.days[today] || 0;
  const total = sum(buildPhases());
  const dots = Array.from({ length: 14 }, (_, i) => shiftDay(today, i - 13))
    .map(k => { const n = S.days[k] || 0; return `<i class="${n ? 'on' : ''} ${k === today ? 'today' : ''}" style="${dotStyle(n)}"></i>`; }).join('');
  const date = new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  view.innerHTML = `
  <div class="wrap home">
    <header class="top">
      <div class="grow"><div class="greet">${greeting()}</div><div class="date">${esc(date)}</div></div>
      <button class="icon ${S.voice ? '' : 'off'}" data-a="voice" aria-label="Sprachansage ${S.voice ? 'aus' : 'an'}">${S.voice ? ICON.speaker : ICON.mute}</button>
    </header>
    <div class="streak">
      <div class="flame ${st ? '' : 'cold'}">${ICON.flame}</div>
      <div><b>${st}</b><span>${st === 1 ? 'Tag' : 'Tage'} in Folge${S.total ? ` · ${S.total}× gesamt` : ''}</span></div>
    </div>
    <div class="dots" aria-label="Letzte 14 Tage">${dots}</div>
    <div class="center">
      <button class="start" data-a="start"><i class="pi">${ICON.play}</i><span>${done ? 'Nochmal' : 'Start'}</span><small>${fmt(total)} min · ${S.steps.length} Übungen</small></button>
    </div>
    <button class="free-btn" data-a="free">${ICON.repeat}<span>Freier Timer</span><small>${S.freeWork} s / ${S.freeRest} s</small></button>
    ${done ? `<div class="done-note">Heute ${done}× erledigt ✓${done >= MAX_PER_DAY ? ' – Maximum erreicht' : ''}</div>` : ''}
    <ul class="plan">${S.steps.map(s => `<li><b>${esc(s.name)}</b>${SIDE_SHORT[s.side] || ''} · ${s.rounds > 1 ? `${s.rounds}×` : ''}${fmtSecs(s.secs)}</li>`).join('')}</ul>
    <button class="link" data-a="edit">Ablauf bearbeiten</button>
  </div>`;
}

const R = 46, CIRC = 2 * Math.PI * R;
function renderRun() {
  view.innerHTML = `
  <div class="run" id="run">
    <div class="bar">
      <button class="icon" data-a="close" aria-label="Beenden">${ICON.close}</button>
      <div class="grow" id="r-pos"></div>
      <button class="icon" data-a="voice" id="r-voice" aria-label="Sprachansage"></button>
    </div>
    <div class="mid">
      <div class="kind" id="r-kind"></div>
      <div class="name" id="r-name"></div>
      <div class="tags" id="r-tags"></div>
      <div class="dial"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="${R}"/><circle class="fg" id="r-ring" cx="50" cy="50" r="${R}" stroke-dasharray="${CIRC}"/></svg><b id="r-time"></b></div>
      <div class="hint" id="r-hint"></div>
    </div>
    <div class="next" id="r-next"></div>
    <div class="progress"><i id="r-prog"></i></div>
    <div class="ctrl">
      <button class="icon" data-a="prev" aria-label="Zurück">${ICON.prev}</button>
      <button class="icon play" data-a="pause" id="r-play" aria-label="Pause"></button>
      <button class="icon" data-a="skip" aria-label="Weiter">${ICON.next}</button>
    </div>
  </div>`;
}
const $ = id => document.getElementById(id);
function paintPhase() {
  if (!W || !$('run')) return;
  const p = W.ph[W.i], show = p.type === 'work' ? p : p.next;
  $('run').className = `run ${p.type}${W.paused ? ' paused' : ''}${W.free ? ' free' : ''}`;
  if (W.free) {
    $('r-kind').textContent = W.paused ? 'Pausiert' : { work: 'Los', rest: 'Pause', prep: 'Bereit machen' }[p.type];
    $('r-name').textContent = p.type === 'work' ? p.name : p.type === 'rest' ? `Gleich Runde ${p.nextRound}` : 'Freier Timer';
    $('r-tags').innerHTML = `<span class="tag">${S.freeWork} s / ${S.freeRest} s</span>`;
    $('r-hint').textContent = '';
    $('r-next').textContent = 'Läuft, bis du beendest';
    $('r-play').innerHTML = W.paused ? ICON.play : ICON.pause;
    $('r-voice').innerHTML = S.voice ? ICON.speaker : ICON.mute;
    $('r-voice').classList.toggle('off', !S.voice);
    return;
  }
  $('r-pos').textContent = `Übung ${(show || p).step} / ${p.steps}`;
  $('r-kind').textContent = W.paused ? 'Pausiert' : { work: 'Los', rest: 'Pause', switch: 'Wechsel', prep: 'Bereit machen' }[p.type];
  $('r-name').textContent = show ? show.name : '';
  const tags = [];
  if (show?.side) tags.push(show.side);
  if (show?.rounds > 1) tags.push(`Runde ${show.round}/${show.rounds}`);
  $('r-tags').innerHTML = tags.map(t => `<span class="tag">${esc(t)}</span>`).join('');
  $('r-hint').textContent = show?.hint || '';
  const after = p.type === 'work' ? p.next : null;
  $('r-next').textContent = after ? `Danach: ${after.name}${after.side ? ' · ' + after.side : ''}` : p.type === 'work' ? 'Letzte Übung – zieh durch!' : '';
  $('r-play').innerHTML = W.paused ? ICON.play : ICON.pause;
  $('r-voice').innerHTML = S.voice ? ICON.speaker : ICON.mute;
  $('r-voice').classList.toggle('off', !S.voice);
}
function paintTime(rem) {
  if (!W || !$('run')) return;
  const p = W.ph[W.i];
  $('r-time').textContent = p.secs >= 60 && rem > 59000 ? fmt(Math.ceil(rem / 1000)) : String(Math.max(0, Math.ceil(rem / 1000)));
  $('r-ring').style.strokeDashoffset = String(CIRC * (1 - clamp(rem / (p.secs * 1000), 0, 1)));
  if (W.free) {
    $('r-pos').textContent = `Freier Timer · ${fmt((Date.now() - W.startedAt) / 1000)}`;
    $('r-prog').style.width = `${clamp(1 - rem / (p.secs * 1000), 0, 1) * 100}%`;
    return;
  }
  const total = sum(W.ph), done = sum(W.ph.slice(0, W.i)) + p.secs - rem / 1000;
  $('r-prog').style.width = `${clamp(done / total, 0, 1) * 100}%`;
}

const QUOTES = [
  'Das Schwerste war das Aufstehen. Erledigt.',
  'Kleine Schritte, jeden Morgen. Das ist der ganze Trick.',
  'Beweglich bleibt, wer sich bewegt.',
  'Sprunggelenk dankt. Rücken dankt. Du auch.',
  'Konsistenz schlägt Intensität.',
  'Zehn Minuten für dich, bevor die Welt dran ist.',
  'Der Tag hat schon verloren – du warst schneller.',
  'Nicht nachgedacht, einfach gemacht. Genau so.',
  'Jeder Morgen zählt. Dieser auch.',
  'Heute schon mehr geschafft als die meisten vor dem Kaffee.',
];
const MILESTONES = { 3: 'Drei Tage – der Anfang einer Gewohnheit.', 7: 'Eine ganze Woche!', 14: 'Zwei Wochen am Stück.', 21: 'Drei Wochen – das sitzt.', 30: 'Ein Monat. Stark.', 50: '50 Tage in Folge!', 100: '100 Tage. Legendär.', 365: 'Ein ganzes Jahr!' };

function renderEnd(st, mins, nth) {
  const n = Math.floor(new Date(dayKey()).getTime() / 864e5);
  const q = QUOTES[((n % QUOTES.length) + QUOTES.length) % QUOTES.length];
  view.innerHTML = `
  <div class="wrap end">
    <h1>Geschafft!</h1>
    <div class="big">${st}</div>
    <div class="sub">${st === 1 ? 'Tag' : 'Tage'} in Folge · ${mins} min</div>
    ${nth > MAX_PER_DAY ? `<div class="sub">Bonusrunde – der Tageskreis ist schon voll</div>` : nth > 1 ? `<div class="sub">${nth}. Durchgang heute</div>` : ''}
    ${nth === 1 && MILESTONES[st] ? `<div class="milestone">${MILESTONES[st]}</div>` : ''}
    <blockquote>„${esc(q)}“</blockquote>
    <button class="btn" data-a="home">Fertig</button>
    <button class="free-btn" data-a="free">${ICON.repeat}<span>Weiter mit freiem Timer</span><small>${S.freeWork} s / ${S.freeRest} s</small></button>
  </div>`;
}

function stepper(f, val, label, i = '') {
  return `<div class="stp"><button data-a="dec" data-f="${f}" data-i="${i}" aria-label="${label} weniger">−</button><output>${label === 'Runden' ? val + '×' : fmtSecs(val)}</output><button data-a="inc" data-f="${f}" data-i="${i}" aria-label="${label} mehr">+</button></div>`;
}
function renderEdit() {
  const total = sum(buildPhases());
  view.innerHTML = `
  <div class="wrap edit">
    <header class="top">
      <button class="icon" data-a="home" aria-label="Zurück">${ICON.back}</button>
      <h1>Ablauf</h1>
      <span class="date">${fmt(total)} min</span>
    </header>
    <h2>Übungen</h2>
    ${S.steps.map((s, i) => `
    <div class="card">
      <div class="row">
        <input class="nameinput" data-f="name" data-i="${i}" value="${esc(s.name)}" placeholder="Name der Übung">
        <div class="mini">
          <button data-a="up" data-i="${i}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>${ICON.up}</button>
          <button data-a="down" data-i="${i}" aria-label="Nach unten" ${i === S.steps.length - 1 ? 'disabled' : ''}>${ICON.down}</button>
          <button class="del" data-a="del" data-i="${i}" aria-label="Löschen">${ICON.trash}</button>
        </div>
      </div>
      <div class="row"><span>Dauer</span>${stepper('secs', s.secs, 'Dauer', i)}</div>
      <div class="row"><span>Seite</span>
        <select data-f="side" data-i="${i}">${Object.entries(SIDE_LABEL).map(([k, v]) => `<option value="${k}" ${k === s.side ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="row"><span>Aussprache</span>
        <select data-f="lang" data-i="${i}">${[['auto', `Automatisch (${detectLabel(s.name)})`], ['de', 'Deutsch'], ['en', 'Englisch']].map(([k, v]) => `<option value="${k}" ${(s.lang || 'auto') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="row"><span>Runden</span>${stepper('rounds', s.rounds || 1, 'Runden', i)}</div>
      ${s.rounds > 1 ? `<div class="row"><span>Pause zwischen Runden</span>${stepper('rest', s.rest || 0, 'Pause', i)}</div>` : ''}
      <textarea data-f="hint" data-i="${i}" rows="2" placeholder="Hinweis zur Ausführung (optional)">${esc(s.hint)}</textarea>
    </div>`).join('')}
    <button class="add" data-a="addStep">+ Übung hinzufügen</button>

    <h2>Zeiten</h2>
    <div class="card">
      <div class="row"><span>Umsetzen zwischen Übungen</span>${stepper('transition', S.transition, 'Umsetzen')}</div>
      <div class="row"><span>Vorlauf vor dem Start</span>${stepper('prep', S.prep, 'Vorlauf')}</div>
    </div>

    <h2>Freier Timer</h2>
    <div class="card">
      <div class="row"><span>Arbeit</span>${stepper('freeWork', S.freeWork, 'Arbeit')}</div>
      <div class="row"><span>Pause</span>${stepper('freeRest', S.freeRest, 'Pause')}</div>
    </div>
    <p class="small">Läuft endlos, nur mit Tönen, und zählt nicht für die Serie.</p>

    <h2>Hintergrund</h2>
    <div class="card"><div class="seg">${APPEARANCES.map(([k, v]) => `<button class="${(S.appearance || 'system') === k ? 'on' : ''}" data-a="appearance" data-t="${k}">${v}</button>`).join('')}</div></div>

    <h2>Farben während des Workouts</h2>
    <div class="card"><div class="seg">${THEMES.map(([k, v]) => `<button class="${S.theme === k ? 'on' : ''}" data-a="theme" data-t="${k}">${v}</button>`).join('')}</div></div>

    <h2>Ton</h2>
    <div class="card">
      <div class="row"><span>Sprachansage</span><button class="toggle ${S.voice ? 'on' : ''}" data-a="voice" aria-label="Sprachansage"></button></div>
      <div class="row"><span>Signaltöne</span><button class="toggle ${S.beeps ? 'on' : ''}" data-a="beeps" aria-label="Signaltöne"></button></div>
      <div class="row"><span>Stimme testen</span><button class="btn ghost" style="margin:0;padding:8px 16px;font-size:15px" data-a="test">Abspielen</button></div>
    </div>
    <p class="small">Kein Ton? Den Stumm-Schalter am iPhone prüfen. Während des Workouts bleibt das Display an.</p>
    <button class="danger" data-a="reset">Auf Standard-Ablauf zurücksetzen</button>
  </div>`;
}

/* ---------- Ereignisse ---------- */
const LIMITS = { freeWork: [5, 300, 5], freeRest: [0, 120, 5], secs: [5, 600, 5], rounds: [1, 20, 1], rest: [0, 120, 5], transition: [0, 60, 1], prep: [0, 30, 1] };
let screen = 'home';
function go(s) { fxRun++; screen = s; s === 'edit' ? renderEdit() : renderHome(); window.scrollTo(0, 0); }

view.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;
  const a = b.dataset.a, i = b.dataset.i === '' || b.dataset.i == null ? null : +b.dataset.i, f = b.dataset.f;
  switch (a) {
    case 'start': return startRun();
    case 'free': fxRun++; return startRun(true);
    case 'edit': return go('edit');
    case 'home': return go('home');
    case 'voice':
      setVoice(!S.voice); haptic();
      if (W) { paintPhase(); if (S.voice) say('Ansage an.'); } else screen === 'edit' ? renderEdit() : renderHome();
      return;
    case 'theme': S.theme = b.dataset.t; save(); applyTheme(); return renderEdit();
    case 'appearance': S.appearance = b.dataset.t; save(); applyTheme(); return renderEdit();
    case 'beeps': S.beeps = !S.beeps; save(); return renderEdit();
    case 'test': unlockAudio(); beepGo(); return setTimeout(() => { const v = S.voice; S.voice = true; const f = buildPhases().find(x => x.type === 'work'); f ? say(spokenName(f), workTail(f)) : say('Test.'); S.voice = v; }, 300);
    case 'pause': return togglePause();
    case 'skip': return skip(1);
    case 'prev': return skip(-1);
    case 'close':
      if (W?.free || confirm('Workout beenden? Es zählt dann nicht für heute.')) { stopRun(); go('home'); }
      return;
    case 'inc': case 'dec': {
      const [lo, hi, st] = LIMITS[f], obj = i == null ? S : S.steps[i];
      obj[f] = clamp((obj[f] || 0) + (a === 'inc' ? st : -st), lo, hi);
      if (f === 'rounds' && obj.rounds > 1 && !obj.rest) obj.rest = 15;
      save(); return renderEdit();
    }
    case 'up': case 'down': {
      const j = a === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= S.steps.length) return;
      [S.steps[i], S.steps[j]] = [S.steps[j], S.steps[i]];
      save(); return renderEdit();
    }
    case 'del':
      if (S.steps.length <= 1) return;
      if (!confirm(`„${S.steps[i].name || 'Übung'}“ löschen?`)) return;
      S.steps.splice(i, 1); save(); return renderEdit();
    case 'addStep':
      S.steps.push({ id: uid(), name: 'Neue Übung', secs: 45, side: '', rounds: 1, rest: 0, hint: '' });
      save(); renderEdit();
      return setTimeout(() => window.scrollTo(0, document.body.scrollHeight), 0);
    case 'reset':
      if (!confirm('Übungen und Zeiten auf den Standard zurücksetzen? Deine Serie bleibt erhalten.')) return;
      S.steps = defaultSteps(); S.transition = DEFAULTS.transition; S.prep = DEFAULTS.prep;
      save(); return renderEdit();
  }
});
view.addEventListener('input', e => {
  const el = e.target, f = el.dataset.f;
  if (!f || el.dataset.i == null) return;
  const s = S.steps[+el.dataset.i];
  if (f === 'name' || f === 'hint') { s[f] = el.value; save(); }
});
view.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.f === 'side' || el.dataset.f === 'lang') { S.steps[+el.dataset.i][el.dataset.f] = el.value; save(); renderEdit(); }
  if (el.dataset.f === 'name') renderEdit(); // erkannte Sprache aktualisieren
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (W) { wake(); try { ac?.resume(); } catch {} tick(); }
  else if (screen === 'home') renderHome(); // Tageswechsel / Serie aktualisieren
});

/* ---------- Konfetti ---------- */
let fxRun = 0;
function confetti() {
  const run = ++fxRun;
  const c = document.getElementById('fx'), x = c.getContext('2d'), dpr = devicePixelRatio || 1;
  c.width = innerWidth * dpr; c.height = innerHeight * dpr; x.scale(dpr, dpr);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cols = ['#ff6a3d', '#ff2e63', '#ffb35c', '#2ee59d', '#7c5cff', '#ffffff'];
  const ps = Array.from({ length: 140 }, () => ({
    x: innerWidth / 2, y: innerHeight * 0.35, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 13 - 4,
    s: Math.random() * 6 + 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, c: cols[Math.random() * cols.length | 0],
  }));
  const t0 = performance.now();
  (function frame(t) {
    x.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) {
      p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore();
    }
    if (t - t0 < 3500 && run === fxRun) requestAnimationFrame(frame); else x.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

applyTheme();
renderHome();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
