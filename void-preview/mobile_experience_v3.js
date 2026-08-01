import { GameEngine } from './engine.js';
import { deriveMobileCoachState, normalizeMobileStick, selectBeginnerMission } from './mobile_experience_rules_v3.js';

const VERSION = '3.0.0';
const CONTROL_MODE_KEY = 'void-commander-control-mode-v3';
const CONTROL_MIGRATION_KEY = 'void-commander-control-mode-v3-migrated';
const ONBOARDING_KEY = 'void-commander-onboarding-v3-complete';
const $ = (id) => document.getElementById(id);
let engineRef = null;
let currentPlan = null;
let pointerId = null;
let lastSignature = '';
let controlMode = 'direct';

if (localStorage.getItem(CONTROL_MIGRATION_KEY) !== 'yes') {
  localStorage.setItem(CONTROL_MODE_KEY, 'direct');
  localStorage.setItem(CONTROL_MIGRATION_KEY, 'yes');
}
controlMode = localStorage.getItem(CONTROL_MODE_KEY) === 'aircraft' ? 'aircraft' : 'direct';

window.__VOID_MOBILE_UX_V3__ = {
  version: VERSION,
  ready: false,
  engineBound: false,
  controlMode,
  lastInput: null,
  lastPlan: null,
};

function bindEngine(engine) {
  engineRef = engine;
  window.__VOID_ENGINE__ = engine;
  window.__VOID_MOBILE_UX_V3__.engineBound = true;
}

if (!GameEngine.prototype.__voidMobileV3Patched) {
  const originalEmit = GameEngine.prototype.emit;
  const originalUpdate = GameEngine.prototype.update;
  GameEngine.prototype.emit = function mobileV3Emit(...args) {
    bindEngine(this);
    const result = originalEmit.apply(this, args);
    requestAnimationFrame(renderCoach);
    return result;
  };
  GameEngine.prototype.update = function mobileV3Update(...args) {
    bindEngine(this);
    return originalUpdate.apply(this, args);
  };
  Object.defineProperty(GameEngine.prototype, '__voidMobileV3Patched', { value: true });
}

const STYLE = `
:root{--mobile-v3-accent:#67f4ff;--mobile-v3-ok:#8dff83;--mobile-v3-warm:#ffd45d}
#mobileV3Coach{--progress:0%;position:absolute;z-index:84;left:max(10px,env(safe-area-inset-left));right:max(10px,env(safe-area-inset-right));top:calc(max(68px,env(safe-area-inset-top) + 50px) + 8px);margin:auto;width:min(510px,calc(100vw - 20px));box-sizing:border-box;padding:10px 11px 11px;border:1px solid #67f4ff70;background:linear-gradient(135deg,#67f4ff18,transparent 42%),rgba(0,7,11,.96);color:#eaffff;box-shadow:0 12px 36px #000c;clip-path:polygon(9px 0,100% 0,100% calc(100% - 9px),calc(100% - 9px) 100%,0 100%,0 9px);font-family:inherit}
#mobileV3Coach.hidden{display:none}#mobileV3Coach .route{position:absolute;inset:0 0 auto;height:42px;opacity:.62;pointer-events:none}#mobileV3Coach .route svg{width:100%;height:100%}#mobileV3Coach .track,#mobileV3Coach .live{fill:none;stroke-width:1}#mobileV3Coach .track{stroke:#67f4ff25}#mobileV3Coach .live{stroke:#67f4ff;stroke-dasharray:8 10;animation:mobileV3Flow 2.8s linear infinite}#mobileV3Coach .ship{fill:#8dff83}#mobileV3Coach .target{fill:none;stroke:#ffd45d}
#mobileV3Coach header,#mobileV3Coach footer{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px}#mobileV3Coach header{margin-bottom:8px;color:#67f4ff;font-size:8px;letter-spacing:.14em}#mobileV3Coach header div{display:flex;gap:6px}#mobileV3Coach button{font:inherit}#mobileV3HelpBtn,#mobileV3ModeBtn{min-height:28px;padding:4px 8px;border:1px solid #67f4ff55;background:#000b;color:#67f4ff;font-size:7px}
#mobileV3Title{position:relative;z-index:2;display:block;font-size:14px;color:#fff}#mobileV3Instruction{position:relative;z-index:2;margin:4px 0;color:#eaffffde;font-size:10px;line-height:1.38}#mobileV3Reason{position:relative;z-index:2;color:#eaffff8c;font-size:8px;line-height:1.3}.mobile-v3-steps{position:relative;z-index:2;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:8px 0}.mobile-v3-steps:before{content:'';position:absolute;left:10%;right:10%;top:8px;height:1px;background:linear-gradient(90deg,#8dff83 var(--progress),#67f4ff28 var(--progress))}.mobile-v3-steps i{position:relative;display:grid;justify-items:center;gap:3px;color:#eaffff50;font-style:normal;font-size:6px}.mobile-v3-steps b{position:relative;z-index:1;display:grid;place-items:center;width:16px;height:16px;border:1px solid #67f4ff42;border-radius:50%;background:#02090d}.mobile-v3-steps i.done{color:#8dff83}.mobile-v3-steps i.done b{border-color:#8dff83}.mobile-v3-primary{min-height:36px;padding:8px 11px;border:1px solid #67f4ffaa;background:linear-gradient(135deg,#67f4ff,#8dff83);color:#001014;font-weight:900;font-size:8px}#mobileV3Reward{font-size:7px;color:#ffd45d}
.mobile-v3-stick-svg{position:absolute;inset:-5px;width:calc(100% + 10px);height:calc(100% + 10px);pointer-events:none}.mobile-v3-stick-svg circle{fill:none;stroke:#67f4ff48;stroke-dasharray:4 5}.mobile-v3-stick-svg path{fill:#67f4ff;opacity:.55}.mobile-v3-stick-label{position:absolute;left:50%;bottom:-18px;transform:translateX(-50%);white-space:nowrap;color:#8dff83;font-size:7px;letter-spacing:.08em;pointer-events:none}.mobile-v3-guide{position:relative;z-index:90!important;animation:mobileV3Guide .72s ease-in-out 3!important}
#mobileV3Onboarding{position:absolute;z-index:180;inset:0;display:grid;place-items:center;padding:max(14px,env(safe-area-inset-top)) 14px max(14px,env(safe-area-inset-bottom));box-sizing:border-box;background:radial-gradient(circle at 50% 32%,#08202dcc,#000 62%);color:#eaffff}#mobileV3Onboarding.hidden{display:none}#mobileV3Onboarding .card{width:min(540px,100%);max-height:94vh;overflow:auto;box-sizing:border-box;padding:18px;border:1px solid #67f4ff77;background:#02090df7;box-shadow:0 22px 70px #000}#mobileV3Onboarding .eyebrow{color:#67f4ff;font-size:8px;letter-spacing:.18em}#mobileV3Onboarding h2{margin:8px 0 6px;font-size:22px;line-height:1.05}#mobileV3Onboarding p{font-size:11px;line-height:1.5;color:#eaffffce}.mobile-v3-flow{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:14px 0}.mobile-v3-flow article{padding:8px 5px;border:1px solid #67f4ff2f;background:#67f4ff09;text-align:center}.mobile-v3-flow b{display:grid;place-items:center;width:22px;height:22px;margin:auto;border:1px solid #8dff83;border-radius:50%;color:#8dff83}.mobile-v3-flow strong{display:block;margin-top:5px;font-size:7px}.mobile-v3-calibration{display:grid;grid-template-columns:110px 1fr;gap:12px;align-items:center;margin:13px 0;padding:10px;border:1px solid #67f4ff35}.mobile-v3-pad{position:relative;width:104px;height:104px;border:1px solid #67f4ff55;border-radius:50%;touch-action:none;background:radial-gradient(circle,#67f4ff12 0 30%,transparent 31%)}.mobile-v3-pad:before,.mobile-v3-pad:after{content:'';position:absolute;background:#67f4ff2e}.mobile-v3-pad:before{left:50%;top:8px;bottom:8px;width:1px}.mobile-v3-pad:after{top:50%;left:8px;right:8px;height:1px}.mobile-v3-pad .arrow{position:absolute;left:50%;top:8px;transform:translateX(-50%);color:#8dff83;font-size:22px}.mobile-v3-pad .dot{position:absolute;left:50%;top:50%;width:28px;height:28px;margin:-14px;border:1px solid #67f4ff;border-radius:50%;background:#00151d;transition:transform .05s}.mobile-v3-calibration .status{color:#ffd45d;font-size:10px}.mobile-v3-calibration .status.pass{color:#8dff83}.mobile-v3-modes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}.mobile-v3-modes button{min-height:44px;border:1px solid #67f4ff55;background:#001016;color:#eaffff}.mobile-v3-modes button.active{border-color:#8dff83;color:#8dff83;background:#8dff8310}.mobile-v3-start{width:100%;min-height:44px;border:0;background:linear-gradient(135deg,#67f4ff,#8dff83);color:#001014;font-weight:900}
@keyframes mobileV3Flow{to{stroke-dashoffset:-36}}@keyframes mobileV3Guide{50%{transform:scale(1.04);filter:brightness(1.45)}}@media(max-width:520px){#mobileV3Coach{top:calc(max(64px,env(safe-area-inset-top) + 48px) + 6px)}#mobileV3Reason{display:none}.mobile-v3-flow{grid-template-columns:repeat(2,1fr)}.mobile-v3-calibration{grid-template-columns:96px 1fr}.mobile-v3-pad{width:90px;height:90px}}@media(prefers-reduced-motion:reduce){#mobileV3Coach .live{animation:none!important}.mobile-v3-guide{animation:none!important}}
`;

function installStyles() {
  if (document.querySelector('style[data-mobile-v3]')) return;
  const style = document.createElement('style');
  style.dataset.mobileV3 = 'true';
  style.textContent = STYLE;
  document.head.appendChild(style);
}

function suppressLegacyGuidance() {
  const legacy = $('wowGuidance');
  if (legacy) {
    legacy.classList.add('hidden');
    legacy.setAttribute('aria-hidden', 'true');
  }
}

function createCoach() {
  if ($('mobileV3Coach')) return;
  const app = $('app');
  const joystick = $('joystick');
  if (!app || !joystick) return;

  const coach = document.createElement('section');
  coach.id = 'mobileV3Coach';
  coach.className = 'hidden';
  coach.setAttribute('aria-live', 'polite');
  coach.innerHTML = `
    <div class="route" aria-hidden="true"><svg viewBox="0 0 300 40"><path class="track" d="M10 28C62 3 111 36 158 17S248 8 290 22"/><path class="live" d="M10 28C62 3 111 36 158 17S248 8 290 22"/><path class="ship" d="M10 23l10 5-10 5 3-5Z"/><circle class="target" cx="290" cy="22" r="8"/></svg></div>
    <header><span>GUIDED FLIGHT · MOBILE V3</span><div><button id="mobileV3HelpBtn" type="button">КАК ИГРАТЬ</button><button id="mobileV3ModeBtn" type="button"></button></div></header>
    <strong id="mobileV3Title">Подготовка маршрута</strong>
    <p id="mobileV3Instruction">Сначала выберем понятную цель.</p>
    <small id="mobileV3Reason"></small>
    <div id="mobileV3Steps" class="mobile-v3-steps"></div>
    <footer><span id="mobileV3Reward">ЦЕЛЬ → ДЕЙСТВИЕ → НАГРАДА</span><button id="mobileV3Action" class="mobile-v3-primary" type="button">ПРОДОЛЖИТЬ</button></footer>
  `;
  app.appendChild(coach);

  const onboarding = document.createElement('section');
  onboarding.id = 'mobileV3Onboarding';
  onboarding.className = 'hidden';
  onboarding.innerHTML = `
    <div class="card">
      <span class="eyebrow">VOID COMMANDER · ПЕРВЫЙ ПОЛЁТ</span>
      <h2>У полёта всегда должна быть цель</h2>
      <p>Ты не просто крутишь корабль в пустоте. Сначала берёшь контракт, затем летишь к цели, выполняешь действие и сдаёшь миссию через DOCK.</p>
      <div class="mobile-v3-flow">
        <article><b>1</b><strong>КОНТРАКТ</strong></article><article><b>2</b><strong>МАРШРУТ</strong></article><article><b>3</b><strong>ЦЕЛЬ</strong></article><article><b>4</b><strong>НАГРАДА</strong></article>
      </div>
      <div class="mobile-v3-calibration">
        <div id="mobileV3Pad" class="mobile-v3-pad"><span class="arrow">↑</span><span id="mobileV3PadDot" class="dot"></span></div>
        <div><strong>Проведи пальцем вверх</strong><p>В прямом режиме нос корабля тоже должен идти вверх. Это обязательная проверка перед стартом.</p><div id="mobileV3CalibrationStatus" class="status">ОЖИДАЮ ДВИЖЕНИЕ ВВЕРХ</div></div>
      </div>
      <div class="mobile-v3-modes"><button id="mobileV3Direct" type="button">↕ ПРЯМОЕ<br><small>палец вверх = нос вверх</small></button><button id="mobileV3Aircraft" type="button">✈ АВИА<br><small>палец вниз = нос вверх</small></button></div>
      <button id="mobileV3Start" class="mobile-v3-start" type="button" disabled>НАЧАТЬ С ПОНЯТНОГО КОНТРАКТА</button>
    </div>
  `;
  app.appendChild(onboarding);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.classList.add('mobile-v3-stick-svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = '<circle cx="60" cy="60" r="52"/><path d="M60 7 52 20h16ZM60 113 52 100h16ZM7 60 20 52v16ZM113 60 100 52v16Z"/>';
  joystick.prepend(svg);
  const label = document.createElement('span');
  label.className = 'mobile-v3-stick-label';
  label.textContent = 'ПАЛЕЦ ↑ = НОС ↑';
  joystick.appendChild(label);

  bindCoachEvents();
  installRealJoystick();
  updateModeUI();
  setupCalibration();
  window.__VOID_MOBILE_UX_V3__.ready = true;
}

function updateModeUI() {
  const button = $('mobileV3ModeBtn');
  if (button) button.textContent = controlMode === 'direct' ? '↕ ПРЯМОЕ' : '✈ АВИА';
  $('mobileV3Direct')?.classList.toggle('active', controlMode === 'direct');
  $('mobileV3Aircraft')?.classList.toggle('active', controlMode === 'aircraft');
  const label = document.querySelector('.mobile-v3-stick-label');
  if (label) label.textContent = controlMode === 'direct' ? 'ПАЛЕЦ ↑ = НОС ↑' : 'ПАЛЕЦ ↓ = НОС ↑';
  document.body.dataset.mobileControlMode = controlMode;
  window.__VOID_MOBILE_UX_V3__.controlMode = controlMode;
}

function setControlMode(mode) {
  controlMode = mode === 'aircraft' ? 'aircraft' : 'direct';
  localStorage.setItem(CONTROL_MODE_KEY, controlMode);
  updateModeUI();
  window.Telegram?.WebApp?.HapticFeedback?.selectionChanged?.();
}

function installRealJoystick() {
  const area = $('joystick');
  const knob = $('joystickKnob');
  if (!area || !knob) return;
  area.style.touchAction = 'none';

  const update = (event) => {
    if (!engineRef) return;
    const rect = area.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const radius = Math.max(26, rect.width * 0.36);
    const input = normalizeMobileStick({ dx, dy, radius, mode: controlMode });
    knob.style.transform = `translate(${input.knobX}px, ${input.knobY}px)`;
    engineRef.setInput({ yaw: input.yaw, pitch: input.pitch });
    window.__VOID_MOBILE_UX_V3__.lastInput = { yaw: input.yaw, pitch: input.pitch, dx, dy };
  };

  area.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    pointerId = event.pointerId;
    area.setPointerCapture?.(event.pointerId);
    area.classList.add('is-steering');
    update(event);
  }, true);
  area.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    update(event);
  }, true);
  const release = (event) => {
    if (event.pointerId !== pointerId) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    pointerId = null;
    area.classList.remove('is-steering');
    knob.style.transform = 'translate(0, 0)';
    engineRef?.setInput({ yaw: 0, pitch: 0 });
  };
  area.addEventListener('pointerup', release, true);
  area.addEventListener('pointercancel', release, true);
  area.addEventListener('lostpointercapture', () => {
    pointerId = null;
    knob.style.transform = 'translate(0, 0)';
    engineRef?.setInput({ yaw: 0, pitch: 0 });
  }, true);
}

function openTab(name) {
  $('computerPanel')?.classList.add('open');
  document.querySelector(`.tabs button[data-tab="${name}"]`)?.click();
}

function highlight(id) {
  document.querySelectorAll('.mobile-v3-guide').forEach((node) => node.classList.remove('mobile-v3-guide'));
  const node = $(id);
  node?.classList.add('mobile-v3-guide');
  if (node) setTimeout(() => node.classList.remove('mobile-v3-guide'), 2300);
}

function acceptAndRoute() {
  if (!engineRef) return;
  const selected = selectBeginnerMission(engineRef.missionBoard || []);
  if (!selected) { openTab('missions'); return; }
  openTab('missions');
  setTimeout(() => {
    const accept = document.querySelector(`[data-mission-accept="${selected.id}"]`);
    if (accept) accept.click();
    else engineRef.acceptMission(selected.id);
    setTimeout(() => {
      const accepted = engineRef.commander.missions.find((mission) => mission.id === selected.id);
      if (accepted?.destinationSystemId != null) {
        engineRef.selectTarget(accepted.destinationSystemId);
        openTab('navigation');
        setTimeout(() => {
          document.querySelector(`[data-system="${accepted.destinationSystemId}"]`)?.click();
          renderCoach();
        }, 80);
      } else {
        openTab('station');
        renderCoach();
      }
    }, 100);
  }, 100);
}

function runCoachAction() {
  if (!engineRef || !currentPlan) return;
  const action = currentPlan.action;
  if (action === 'accept-and-route') { acceptAndRoute(); return; }
  if (action === 'open-missions') { openTab('missions'); return; }
  if (action === 'launch') { openTab('station'); highlight('launchBtn'); setTimeout(() => $('launchBtn')?.click(), 80); return; }
  if (action === 'route' && currentPlan.mission?.destinationSystemId != null) {
    engineRef.selectTarget(currentPlan.mission.destinationSystemId);
    openTab('navigation');
    setTimeout(() => {
      document.querySelector(`[data-system="${currentPlan.mission.destinationSystemId}"]`)?.click();
      highlight('jumpBtn');
      renderCoach();
    }, 80);
    return;
  }
  if (action === 'jump') { highlight('jumpBtn'); return; }
  if (action === 'dock') { highlight('dockBtn'); return; }
  if (action === 'highlight-fire') { highlight('fireBtn'); return; }
}

function showOnboarding(force = false) {
  const panel = $('mobileV3Onboarding');
  if (!panel) return;
  if (!force && localStorage.getItem(ONBOARDING_KEY) === 'yes') return;
  panel.classList.remove('hidden');
}

function hideOnboarding() {
  $('mobileV3Onboarding')?.classList.add('hidden');
  localStorage.setItem(ONBOARDING_KEY, 'yes');
}

function bindCoachEvents() {
  $('mobileV3ModeBtn')?.addEventListener('click', () => setControlMode(controlMode === 'direct' ? 'aircraft' : 'direct'));
  $('mobileV3HelpBtn')?.addEventListener('click', () => showOnboarding(true));
  $('mobileV3Action')?.addEventListener('click', runCoachAction);
  $('mobileV3Direct')?.addEventListener('click', () => setControlMode('direct'));
  $('mobileV3Aircraft')?.addEventListener('click', () => setControlMode('aircraft'));
  $('mobileV3Start')?.addEventListener('click', () => {
    hideOnboarding();
    if (engineRef?.isDocked && !(engineRef.commander?.missions || []).length) acceptAndRoute();
  });
  $('bootBtn')?.addEventListener('click', () => setTimeout(() => showOnboarding(false), 420));
}

function setupCalibration() {
  const pad = $('mobileV3Pad');
  const dot = $('mobileV3PadDot');
  const status = $('mobileV3CalibrationStatus');
  const start = $('mobileV3Start');
  if (!pad || !dot || !status || !start) return;
  let calibrationPointer = null;
  let passed = false;

  const update = (event) => {
    const rect = pad.getBoundingClientRect();
    const dx = event.clientX - (rect.left + rect.width / 2);
    const dy = event.clientY - (rect.top + rect.height / 2);
    const radius = rect.width * 0.34;
    const input = normalizeMobileStick({ dx, dy, radius, mode: controlMode });
    dot.style.transform = `translate(${input.knobX}px, ${input.knobY}px)`;
    if (dy < -radius * 0.28 && input.pitch > 0.12) {
      passed = true;
      status.textContent = 'ПРОВЕРКА ПРОЙДЕНА: ПАЛЕЦ ↑ = НОС ↑';
      status.classList.add('pass');
      start.disabled = false;
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred?.('success');
    } else if (!passed && dy > radius * 0.28) {
      status.textContent = controlMode === 'direct' ? 'ДВИЖЕНИЕ ВНИЗ. НУЖНО ПРОВЕСТИ ВВЕРХ.' : 'В АВИА-РЕЖИМЕ НОС ИДЁТ ВВЕРХ ПРИ ДВИЖЕНИИ ВНИЗ.';
    }
  };
  pad.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    calibrationPointer = event.pointerId;
    pad.setPointerCapture?.(event.pointerId);
    update(event);
  });
  pad.addEventListener('pointermove', (event) => {
    if (event.pointerId !== calibrationPointer) return;
    event.preventDefault();
    update(event);
  });
  const end = (event) => {
    if (event.pointerId !== calibrationPointer) return;
    calibrationPointer = null;
    dot.style.transform = 'translate(0, 0)';
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
}

function renderCoach() {
  suppressLegacyGuidance();
  const coach = $('mobileV3Coach');
  if (!coach || !engineRef) return;
  const bootOpen = !$('bootScreen')?.classList.contains('hidden');
  coach.classList.toggle('hidden', bootOpen);
  if (bootOpen) return;

  currentPlan = deriveMobileCoachState({
    isDocked: engineRef.isDocked,
    activeMissions: engineRef.commander?.missions || [],
    missionBoard: engineRef.missionBoard || [],
    currentSystemId: engineRef.commander?.currentSystemId,
    targetSystemId: engineRef.commander?.targetSystemId,
    flightMode: engineRef.flight?.mode,
  });
  window.__VOID_MOBILE_UX_V3__.lastPlan = currentPlan;
  const signature = [currentPlan.phase, currentPlan.title, currentPlan.instruction, currentPlan.action, currentPlan.mission?.id, currentPlan.mission?.progress].join('|');
  if (signature === lastSignature) return;
  lastSignature = signature;

  coach.dataset.phase = currentPlan.phase;
  $('mobileV3Title').textContent = currentPlan.title;
  $('mobileV3Instruction').textContent = currentPlan.instruction;
  $('mobileV3Reason').textContent = currentPlan.reason;
  $('mobileV3Action').textContent = currentPlan.actionLabel;
  $('mobileV3Action').disabled = currentPlan.action === 'wait';
  const reward = Number(currentPlan.mission?.reward || 0);
  $('mobileV3Reward').textContent = reward ? `НАГРАДА ${reward.toLocaleString('ru-RU')} CR` : 'КОНТРАКТ → МАРШРУТ → ЦЕЛЬ → НАГРАДА';
  const labels = ['КОНТРАКТ', 'ВЫЛЕТ', 'ЦЕЛЬ', 'НАГРАДА'];
  $('mobileV3Steps').innerHTML = currentPlan.steps.map((done, index) => `<i class="${done ? 'done' : ''}"><b>${index + 1}</b><span>${labels[index]}</span></i>`).join('');
  coach.style.setProperty('--progress', `${Math.round((currentPlan.progress || 0) * 100)}%`);
}

function install() {
  installStyles();
  createCoach();
  suppressLegacyGuidance();
  renderCoach();
  setInterval(renderCoach, 220);
  const observer = new MutationObserver(suppressLegacyGuidance);
  observer.observe(document.body, { childList: true, subtree: true });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
else install();
