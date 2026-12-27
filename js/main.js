// 푸덕! 새가 되어 — 화면 흐름 담당
import { $, $$, store, el, formatNum } from './util.js';
import { validateName } from './nickname.js';
import { addLocal, localBoard, normalizeOnline, clearLocal } from './ranking.js';
import { online, errorText } from './api.js';
import { renderBoard } from './chart.js';
import * as fs from './fullscreen.js';
import { wantsPractice, askPractice } from './coach.js';
import { startLearn, KEY as LEARN } from './learn.js';
import { Engine } from './game.js';
import { GameSound } from './sound.js';
import { CameraVision } from './vision.js';
import { MODES, QUALITY, SCREEN } from './config.js';

const params = new URLSearchParams(location.search);
const canvas = $('#game');
const sound = new GameSound();
const engine = new Engine(canvas, sound);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fakeCam = params.has('fakecam') ? clamp(Number(params.get('fakecam')) || 1, 1, 3) : 0; // PC 확인용 가짜 카메라

// ── 설정 (이 기기에만 저장) ──
const DEFAULTS = {
  play: 'camera', touch: 'solo', mode: 'normal', team: '',
  facing: 'user', cameraId: '', mirror: true, sfx: true, quality: 'high', debug: false,
};
const settings = { ...DEFAULTS, ...store.get('pd.settings.v1', {}) };
// 앞쪽 카메라 먼저: 예전엔 뒤쪽이 기본이라 고르지 않은 기기에도 뒤쪽이 저장돼 있어서, 한 번만 앞쪽으로 되돌림 (그 뒤에 고른 것은 그대로 기억)
if (!settings.frontFirst) { settings.facing = 'user'; settings.cameraId = ''; settings.frontFirst = true; }
if (!MODES[settings.mode]) settings.mode = 'normal';
if (!QUALITY[settings.quality]) settings.quality = 'high';
if (settings.play !== 'touch') settings.play = 'camera';
if (settings.touch !== 'duo') settings.touch = 'solo';
if (params.has('touch') || params.has('mouse')) settings.play = 'touch';
const saveSettings = () => store.set('pd.settings.v1', settings);
const applySettings = () => {
  sound.sfxOn = settings.sfx;
  engine.debug = settings.debug || params.has('debug');
  engine.setMode(settings.mode);
  if (vision) vision.mirror = settings.mirror;
};

let vision = null;
let wakeLock = null;
let loadCancelled = false;

function show(name) {
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === `scr-${name}`));
  document.body.dataset.screen = name;
  applyLayout();
}
const needsCamera = () => settings.play === 'camera';

// ── 첫 화면(카메라로·폰으로) → 고르기 팝업 ──
function renderSetup() {
  document.body.dataset.play = settings.play;
  const sel = (q, attr, v) => $$(q).forEach((b) => b.setAttribute('aria-checked', String(b.dataset[attr] === v)));
  sel('#touch-row .seg-btn', 'touch', settings.touch);
  sel('#mode-row .seg-btn', 'mode', settings.mode);
  sel('#facing-row .seg-btn', 'facing', settings.facing);
  $('#touch-row').hidden = settings.play !== 'touch';
  $('#facing-row').hidden = $('#setup-privacy').hidden = !needsCamera();
  $('#team').value = settings.team || '';
  applyLayout();
}
$('#team').addEventListener('input', () => { $('#team-err').textContent = ''; });
$('#team').addEventListener('change', (e) => { settings.team = e.target.value.trim().slice(0, 12); saveSettings(); });
function openSetup(play) { settings.play = play; saveSettings(); renderSetup(); show('setup'); }
$('#btn-cam').addEventListener('click', () => openSetup('camera'));
$('#btn-phone').addEventListener('click', () => openSetup('touch'));
$('#btn-setup-back').addEventListener('click', () => show('title'));
$$('#touch-row .seg-btn').forEach((b) => b.addEventListener('click', () => { settings.touch = b.dataset.touch; saveSettings(); renderSetup(); }));
$$('#mode-row .seg-btn').forEach((b) => b.addEventListener('click', () => { settings.mode = b.dataset.mode; saveSettings(); applySettings(); renderSetup(); }));
$$('#facing-row .seg-btn').forEach((b) => b.addEventListener('click', () => { settings.facing = b.dataset.facing; settings.cameraId = ''; saveSettings(); renderSetup(); }));

// ── 화면 채우기 ──
//  첫 화면·팝업과 폰 모드: 화면 전체를 씀 (가로·세로 모두, 게임 화면비도 맞춤)
//  카메라 모드로 노는 동안: TV 미러링용 16:9 고정
const stageEl = $('#stage');
function applyLayout() {
  const fill = !engine.camera;
  document.body.classList.toggle('fill', fill);
  let W = SCREEN.W, H = SCREEN.H;
  if (fill) {
    const r = stageEl.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) {
      const a = clamp(r.width / r.height, 0.42, 2.4); // 짧은 쪽 = 720
      if (a >= 1) { H = 720; W = 720 * a; } else { W = 720; H = 720 / a; }
    }
  }
  engine.resize(W, H);
  checkRotate();
}
let layoutRaf = 0;
function queueLayout() { cancelAnimationFrame(layoutRaf); layoutRaf = requestAnimationFrame(applyLayout); }
window.addEventListener('resize', queueLayout);
window.visualViewport?.addEventListener('resize', queueLayout);
window.addEventListener('orientationchange', () => setTimeout(applyLayout, 250));

function goTitle() {
  loadCancelled = true;
  if (vision) vision.stopCamera(); // 카메라는 쓰지 않을 때 바로 끔
  engine.setInput(null);
  sound.stopBgm();
  releaseWake();
  engine.startDemo();             // 뒤에서 컴퓨터 새가 혼자 날기
  renderSetup();
  show('title');
}
const backToSetup = () => { goTitle(); show('setup'); };

$('#btn-start').addEventListener('click', () => startGame());

let team = '';
function readTeam() {
  const v = validateName($('#team').value.trim() || '우리 가족');
  if (!v.ok) { $('#team-err').textContent = v.reason; $('#team').focus(); return false; }
  team = v.name; settings.team = $('#team').value.trim(); $('#team-err').textContent = '';
  return true;
}

async function startGame() {
  if (!readTeam()) return;
  saveSettings(); applySettings();
  sound.unlock();
  enterFullscreen();
  requestWake();
  if (!needsCamera()) {
    if (vision) vision.stopCamera();
    engine.setTouch(settings.touch);
    applyLayout();
    engine.enterLobby();
    engine.start();
    return;
  }
  loadCancelled = false;
  show('loading'); $('#loading-text').textContent = '카메라 켜는 중… (권한을 허용해 주세요)';
  try {
    if (!vision) {
      if (fakeCam) { const { FakeVision } = await import('./fake-vision.js'); vision = new FakeVision(fakeCam); }
      else vision = new CameraVision({ quality: settings.quality, mirror: settings.mirror });
    }
    vision.mirror = settings.mirror;
    try { await vision.startCamera({ deviceId: settings.cameraId || null, facing: settings.facing }); }
    catch (e) {
      if (!settings.cameraId || e?.name === 'NotAllowedError') throw e;
      settings.cameraId = ''; saveSettings(); // 저장된 카메라가 없어졌으면 앞/뒤 기준으로 다시
      await vision.startCamera({ facing: settings.facing });
    }
    if (loadCancelled) { vision.stopCamera(); return; }
    await vision.init((msg) => { $('#loading-text').textContent = msg; });
    if (loadCancelled) { vision.stopCamera(); return; }
    engine.setInput(vision);
    applyLayout();
    enterLobby();
  } catch (e) {
    console.warn(e);
    if (vision) vision.stopCamera();
    if (!loadCancelled) showCamError(e);
  }
}

function showCamError(e) {
  const name = e?.name || '';
  let title = '카메라를 켤 수 없어요', msg = '';
  if (name === 'NotAllowedError' || name === 'SecurityError') { title = '카메라 권한이 필요해요'; msg = '주소창 옆 자물쇠 → 권한 → 카메라 허용 후 다시 시도해 주세요. 영상은 이 기기 밖으로 나가지 않아요.'; }
  else if (name === 'NotFoundError' || name === 'OverconstrainedError') { msg = '카메라를 찾지 못했어요. 앞쪽·뒤쪽 카메라를 바꾸거나 폰으로 해 보세요.'; settings.cameraId = ''; saveSettings(); }
  else if (name === 'NotReadableError') msg = '다른 앱이 카메라를 쓰고 있어요. 그 앱을 닫고 다시 시도해 주세요.';
  else if (!window.isSecureContext) msg = '카메라는 https 주소에서만 켜져요.';
  else msg = '사람 인식 엔진을 불러오지 못했어요. 새로고침 후 다시 시도해 주세요.';
  $('#camerr-title').textContent = title; $('#camerr-text').textContent = msg;
  show('camerr');
}
$('#btn-cancel-load').addEventListener('click', backToSetup);
$('#btn-cam-retry').addEventListener('click', () => startGame());
$('#btn-cam-home').addEventListener('click', () => goTitle());

// ── 대기실 (카메라) ──
function enterLobby() {
  engine.enterLobby();
  $('#btn-cam-switch').hidden = !engine.camera || !!fakeCam;
  show('lobby');
}
$('#btn-go').addEventListener('click', () => { sound.unlock(); engine.start(); });
$('#btn-lobby-home').addEventListener('click', backToSetup);

let toastTimer = 0;
function toast(msg) {
  const t = $('#cam-toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
}
engine.on('need-people', () => toast('카메라에 사람이 안 보여요. 2~3걸음 뒤에 서 주세요'));

const FRONT_RE = /front|user|전면|facetime/i, BACK_RE = /back|rear|environment|후면/i;
$('#btn-cam-switch').addEventListener('click', async () => {
  if (!vision || engine.input !== vision) return;
  const cams = await CameraVision.listCameras();
  if (cams.length < 2) { toast('바꿀 수 있는 카메라가 하나뿐이에요'); return; }
  const i = cams.findIndex((c) => c.deviceId === vision.deviceId);
  const next = cams[(i + 1) % cams.length];
  try {
    await vision.startCamera({ deviceId: next.deviceId });
    settings.cameraId = next.deviceId;
    if (vision.facing === 'user' || FRONT_RE.test(next.label)) settings.facing = 'user';
    else if (vision.facing === 'environment' || BACK_RE.test(next.label)) settings.facing = 'environment';
    saveSettings();
    toast(`카메라 ${(i + 1) % cams.length + 1}/${cams.length}${next.label ? ` · ${next.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)\s*$/i, '')}` : ''}`);
  } catch (e) {
    console.warn(e);
    try { await vision.startCamera({ facing: settings.facing }); } catch { showCamError(e); }
  }
});

// ── 따라 하기 (처음 한 번. 카메라와 폰은 따로) ──
engine.wantLearn = () => wantsPractice(LEARN, engine.camera ? 'camera' : 'touch');
engine.on('learn', () => { show('learn'); startLearn(engine, { host: stageEl, mute: () => !settings.sfx, onDone: () => engine.start(true) }); });
$('#btn-practice').addEventListener('click', () => { askPractice(); show('title'); });

// ── 경기 ──
// 온라인 랭킹: 시작(3·2·1) 때 1회용 세션을 받아 둠 (서버 시계로 경기 시간 확인)
let session = null;
engine.on('countdown', () => {
  show('play');
  session = online.enabled
    ? online.startSession({ mode: settings.mode, team, input: engine.camera ? 'camera' : 'touch', players: engine.birds.length }).then((id) => ({ id }), (err) => ({ err }))
    : null;
});

let lastResult = null;
async function recordResult(r) {
  const note = $('#res-online'); note.className = 'r-note';
  const log = r.stats.map((s) => `${s.r}.${s.p}.${s.s}`).join(',');
  lastResult = { team, mode: r.mode, input: r.input, score: r.score };
  addLocal({ team, mode: r.mode, input: r.input, players: r.players, score: r.score, rings: r.rings, stars: r.stars, log });
  if (!online.enabled) { note.textContent = '이 기기에 기록했어요'; return; }
  note.textContent = '온라인 랭킹에 등록하는 중…';
  try {
    const s = await session;
    if (!s || s.err) throw s?.err || new Error('offline');
    const res = await online.submit(s.id, { score: r.score, log });
    if (res?.ok) { note.textContent = `오늘 ${formatNum(res.rank)}등 (기록 ${formatNum(res.count)}개 중)`; note.classList.add('good'); }
    else note.textContent = `이 기기에만 기록 · ${errorText(res?.reason)}`;
  } catch (e) { note.textContent = `이 기기에만 기록 · ${errorText(e?.code || e?.message)}`; }
}

engine.on('over', (r) => {
  recordResult(r);
  $('#res-label').textContent = r.birds.length > 1 ? r.birds.map((b) => `${b.name} ${formatNum(b.score)}점`).join(' · ') : '밤하늘까지 다 날았어요!';
  $('#res-score').textContent = formatNum(r.score);
  const stats = [['고리', `${r.rings}/${r.ringsMax}`], ['한가운데', `${r.perfects}번`], ['금빛 별', `${r.stars}개`], ['연속 통과', `${r.best}번`]];
  $('#res-stats').replaceChildren(...stats.map(([k, v]) => el('div', {}, el('span', { class: 'k', text: k }), el('span', { class: 'v', text: v }))));
  $('#scr-result').classList.toggle('dim', !engine.camera);
  setTimeout(() => { if (engine.state === 'over') show('result'); }, 900);
});
engine.on('balloon', (action) => { if (action === 'retry') engine.start(); });

$('#btn-retry').addEventListener('click', () => { sound.unlock(); engine.start(); });
$('#btn-home').addEventListener('click', () => goTitle());
$('#btn-pause').addEventListener('click', () => { engine.pause(); sound.stopBgm(); show('pause'); });
$('#btn-resume').addEventListener('click', () => { engine.resume(); if (engine.state !== 'countdown') sound.startBgm(engine.stage.key, engine.stage.tempo); show('play'); });
$('#btn-quit').addEventListener('click', () => goTitle());

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (engine.active) { engine.pause(); sound.stopBgm(); show('pause'); } }
  else if (engine.input) requestWake();
});

// ── 랭킹 화면 ──
const MODE_TABS = Object.entries(MODES).map(([value, m]) => ({ value, label: m.label }));
const INPUTS = [{ value: 'camera', label: '카메라' }, { value: 'touch', label: '폰' }];
const PERIODS = [{ value: 'day', label: '오늘' }, { value: 'week', label: '이번 주' }, { value: 'month', label: '이번 달' }];
const scopes = () => [
  { value: 'online', label: online.enabled ? '전체' : '전체 (준비 중)', disabled: !online.enabled },
  { value: 'local', label: '우리 기기' },
];
function makeTabs(box, items, current, onChange) {
  box.replaceChildren();
  box.setAttribute('role', 'tablist');
  for (const it of items) {
    box.append(el('button', {
      type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(it.value === current), disabled: it.disabled || null, text: it.label,
      onclick: () => { if (!it.disabled && it.value !== current) onChange(it.value); },
    }));
  }
}
const rank = { mode: 'normal', input: 'camera', period: 'day', scope: 'local', from: 'title' };
function openRanking(from) {
  rank.from = from;
  rank.mode = lastResult?.mode || settings.mode;
  rank.input = lastResult?.input || settings.play;
  rank.scope = online.enabled ? 'online' : 'local';
  show('ranking');
  renderRanking();
}
const mine = () => (lastResult && lastResult.mode === rank.mode && lastResult.input === rank.input ? { score: lastResult.score } : null);
let boardToken = 0;
async function renderRanking() {
  makeTabs($('#rank-mode'), MODE_TABS, rank.mode, (v) => { rank.mode = v; renderRanking(); });
  makeTabs($('#rank-input'), INPUTS, rank.input, (v) => { rank.input = v; renderRanking(); });
  makeTabs($('#rank-period'), PERIODS, rank.period, (v) => { rank.period = v; renderRanking(); });
  makeTabs($('#rank-scope'), scopes(), rank.scope, (v) => { rank.scope = v; renderRanking(); });
  const box = $('#rank-board'), token = ++boardToken, my = mine();
  box.replaceChildren(el('div', { class: 'board-note', text: '불러오는 중…' }));
  let board;
  if (rank.scope === 'online') {
    try { board = normalizeOnline(await online.board({ mode: rank.mode, input: rank.input, period: rank.period, myScore: my?.score ?? null })); }
    catch (e) { if (token === boardToken) box.replaceChildren(el('div', { class: 'board-note', text: errorText(e?.code || e?.message) })); return; }
  } else board = localBoard({ mode: rank.mode, input: rank.input, period: rank.period, my });
  if (token !== boardToken) return;
  renderBoard(box, board, { my, myTeam: lastResult?.team || team || null, scopeLabel: rank.scope === 'online' ? '전체' : '우리 기기' });
}
$('#btn-rank').addEventListener('click', () => openRanking('title'));
$('#btn-res-rank').addEventListener('click', () => openRanking('result'));
$('#rank-back').addEventListener('click', () => show(rank.from !== 'result' ? 'title' : engine.state === 'over' ? 'result' : 'play'));

// ── 하는 법·설정 ──
$('#btn-help').addEventListener('click', () => show('help'));
$('#help-back').addEventListener('click', () => show('title'));
const qSel = $('#set-quality');
for (const [k, q] of Object.entries(QUALITY)) { const o = document.createElement('option'); o.value = k; o.textContent = q.label; qSel.append(o); }
$('#btn-settings').addEventListener('click', () => {
  $('#set-mirror').checked = settings.mirror; $('#set-sfx').checked = settings.sfx;
  $('#set-debug').checked = settings.debug; qSel.value = settings.quality;
  $('#set-online').textContent = online.enabled ? '켜짐' : '꺼짐 (config.js 설정 필요)';
  $('#btn-clear-local').textContent = '지우기'; clearArmed = false;
  show('settings');
});
$('#settings-back').addEventListener('click', () => { renderSetup(); show('title'); });
let clearArmed = false;   // 두 번 눌러야 지워짐 (실수 방지)
$('#btn-clear-local').addEventListener('click', (e) => {
  if (!clearArmed) { clearArmed = true; e.target.textContent = '정말 지울까요? 한 번 더'; return; }
  clearLocal(); clearArmed = false; e.target.textContent = '지웠어요';
});
$('#set-mirror').addEventListener('change', (e) => { settings.mirror = e.target.checked; saveSettings(); applySettings(); });
$('#set-sfx').addEventListener('change', (e) => { settings.sfx = e.target.checked; saveSettings(); applySettings(); });
$('#set-debug').addEventListener('change', (e) => { settings.debug = e.target.checked; saveSettings(); applySettings(); });
qSel.addEventListener('change', (e) => {
  settings.quality = e.target.value; saveSettings();
  if (vision && !fakeCam) { vision.stopCamera(); vision.setQuality(settings.quality); }
});

// ── 전체화면·화면 꺼짐 방지 ──
const NS = 'http://www.w3.org/2000/svg';
function fsIcon(exit) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', exit ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '2.6');
  p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  svg.append(p); return svg;
}
function renderFsButtons() {
  const on = fs.isFullscreen();
  const hide = fs.isStandalone() && !on && (!fs.supported() || fs.platform.iOS);
  const label = on ? '창 모드' : '전체화면';
  for (const b of $$('[data-fs]')) {
    b.hidden = hide;
    b.replaceChildren(fsIcon(on));
    b.setAttribute('aria-label', label);
  }
}
let fsBack = 'title';
function openFsGuide() {
  if (engine.active) { engine.pause(); sound.stopBgm(); }
  const g = fs.guide();
  fsBack = engine.active ? 'pause' : (document.body.dataset.screen || 'title');
  $('#fsguide-title').textContent = g.title;
  $('#fsguide-note').textContent = g.note;
  $('#fsguide-steps').replaceChildren(...g.steps.map((t) => { const li = document.createElement('li'); li.textContent = t; return li; }));
  show('fsguide');
}
$('#fsguide-close').addEventListener('click', () => show(fsBack));
$$('[data-fs]').forEach((b) => b.addEventListener('click', async () => {
  sound.unlock();
  if (fs.isFullscreen()) { await fs.exit(); return; }
  const ok = await fs.enter();
  if (!ok || !fs.isFullscreen()) { await new Promise((r) => setTimeout(r, 300)); if (!fs.isFullscreen()) openFsGuide(); }
}));
fs.onChange(() => { renderFsButtons(); queueLayout(); });
window.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey || e.altKey) return;
  if ((e.key === 'f' || e.key === 'F') && fs.supported()) fs.toggle();
});
async function enterFullscreen() { if (fs.supported() && !fs.isFullscreen()) await fs.enter(); }
async function requestWake() {
  try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener?.('release', () => { wakeLock = null; }); } } catch { /* noop */ }
}
function releaseWake() { try { wakeLock?.release(); } catch { /* noop */ } wakeLock = null; }

// ── 세로 화면 안내 (카메라 모드만. 폰 모드는 세로도 됨) ──
let rotateDismissed = false;
function checkRotate() {
  const portrait = window.innerHeight > window.innerWidth;
    $('#rotate-hint').hidden = !(portrait && !rotateDismissed && engine.camera);
}
$('#rotate-dismiss').addEventListener('click', () => { rotateDismissed = true; checkRotate(); });

// ── 시작 ──
applySettings();
renderFsButtons();
goTitle();
if (params.has('test')) window.__pd = { engine, settings, get vision() { return vision; }, show, startGame, openRanking, get lastResult() { return lastResult; } };
