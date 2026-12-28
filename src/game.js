import { LEVELS } from './levels.js';
import { sound } from './audio.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

// UI Elements
const levelNumberEl = document.getElementById('level-number');
const levelTitleEl = document.getElementById('level-title');
const tiltValueEl = document.getElementById('tilt-value');
const hintBannerEl = document.getElementById('hint-banner');
const weightTrayEl = document.getElementById('weight-tray');
const victoryOverlay = document.getElementById('victory-overlay');
const statTiltEl = document.getElementById('stat-tilt');
const statWeightsEl = document.getElementById('stat-weights');

const btnPrev = document.getElementById('btn-prev-level');
const btnNext = document.getElementById('btn-next-level');
const btnReset = document.getElementById('btn-reset');
const btnHelp = document.getElementById('btn-help');
const btnCloseHelp = document.getElementById('btn-close-help');
const helpOverlay = document.getElementById('help-overlay');
const btnMute = document.getElementById('btn-mute');
const btnContinue = document.getElementById('btn-next-continue');
const platformSlider = document.getElementById('platform-slider');
const btnTiltLeft = document.getElementById('btn-tilt-left');
const btnTiltRight = document.getElementById('btn-tilt-right');
const platformAngleReadout = document.getElementById('platform-angle-readout');

// Game State
let currentLevelIdx = 0;
let level = LEVELS[0];

// Physics State
let angle = 0; // radians
let angularVel = 0;
let platformAngleDeg = 0; // controllable platform angle (-15 to +15 deg)
let platformAngle = 0; // radians
const MAX_ANGLE = (24 * Math.PI) / 180;
const GRAVITY = 0.0022;
const DAMPING = 0.92;

// Placed weights: Map<slotNumber, { id, mass, label, fixed }>
let placedWeights = new Map();
let selectedWeightId = null;

// Dragging state
let draggingWeight = null; // { id, mass, label }
let pointerPos = { x: 0, y: 0 };
let hoveredSlot = null;

// Alignment / Victory state
let alignProgress = 0; // 0 to 1
let levelCleared = false;
let lastAlignTick = 0;

// Level 1 Tutorial State (0 = place weight, 1 = adjust inclinometer, 2 = hold balance)
let tutorialStep = 0;

// Steep Switchback Path & Rolling Orb State
let orb = { x: 0, y: 0, vx: 0, vy: 0, r: 9, onRamp: -1, goalReached: false };

// Movable Cargo Loads on the balance beam (slide when beam tilts!)
let cargoLoads = [];

// Moving Solar Penumbra (sweeping shadow band)
let penumbra = { x: 0, width: 110, speed: 0.0008 };

// Interactive Observatory Switches
const switches = [
  { id: 'magLock', label: 'MAG LOCK', active: false, color: '#5ce1e6' },
  { id: 'shield', label: 'SHIELD', active: false, color: '#ffcf5c' },
  { id: 'gate', label: 'GATE', active: false, color: '#b8a5ff' }
];

// Challenging Obstacles on the switchback paths
const pendulums = [
  { pivotX: -20, pivotY: -45, len: 55, phase: 0, speed: 0.0024, angle: 0 },
  { pivotX: 10, pivotY: 95, len: 55, phase: Math.PI, speed: 0.0028, angle: 0 }
];
let solarBarrierActive = false;
const switchbackRamps = [
  // Normalized coordinates relative to center (W * 0.5, H * 0.34), steep zig-zag
  { x1: -190, y1: -120, x2: 140, y2: -55 },  // Steep right-down
  { x1: 160, y1: -20, x2: -150, y2: 50 },   // Steep left-down
  { x1: -170, y1: 85, x2: 145, y2: 160 },   // Steep right-down
  { x1: 165, y1: 195, x2: -40, y2: 245 }    // Final steep left-down to cup
];
const switchbackGoal = { x: -55, y: 245, r: 16 };

// Observatory interactive environment state
const stars = Array.from({ length: 110 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.72,
  r: 0.6 + Math.random() * 1.6,
  phase: Math.random() * Math.PI * 2,
  speed: 0.015 + Math.random() * 0.03
}));

let telescopeActive = false;
let telescopePulse = 0;
let astrolabeAngle = 0;
let astrolabeSpeed = 0.006;

// Layout metrics (updated on resize)
let W = 0;
let H = 0;
let pivot = { x: 0, y: 0 };
let slotSpacing = 62;

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  W = rect.width;
  H = rect.height;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  pivot.x = W * 0.5;
  pivot.y = H * 0.64;
  slotSpacing = Math.min(68, Math.max(40, (W * 0.68) / 9));
}

window.addEventListener('resize', resize);

function loadLevel(idx) {
  currentLevelIdx = (idx + LEVELS.length) % LEVELS.length;
  level = LEVELS[currentLevelIdx];
  placedWeights.clear();
  selectedWeightId = null;
  alignProgress = 0;
  levelCleared = false;
  angle = 0.12; // slight initial nudge so player sees it settle
  angularVel = 0;
  setPlatformAngle(0);
  resetOrb();
  resetCargo();

  for (const fw of level.fixedWeights) {
    placedWeights.set(fw.slot, { ...fw, fixed: true });
  }

  // Ensure each level has two charged nodes available in the tray
  if (!level.availableWeights.some((w) => w.charge)) {
    level.availableWeights.push(
      { id: 'c_pos_1', mass: 1, label: '⚡+', charge: '+' },
      { id: 'c_pos_2', mass: 1, label: '⚡+', charge: '+' }
    );
  }

  levelNumberEl.textContent = `LEVEL ${currentLevelIdx + 1} / ${LEVELS.length}`;
  levelTitleEl.textContent = level.title;
  tutorialStep = 0;
  updateTutorialHint();
  victoryOverlay.classList.add('hidden');

  renderTray();
}

function updateTutorialHint() {
  if (currentLevelIdx !== 0) {
    hintBannerEl.innerHTML = level.hint;
    return;
  }
  if (tutorialStep === 0) {
    hintBannerEl.innerHTML = '<strong>Tutorial 1/3:</strong> Drag or click the <strong>2kg</strong> weight onto slot <strong>+2</strong> on the right.';
  } else if (tutorialStep === 1) {
    hintBannerEl.innerHTML = '<strong>Tutorial 2/3:</strong> Adjust the <strong>Platform Inclinometer</strong> slider (or <strong>← / →</strong> keys) to fine-tune.';
  } else {
    hintBannerEl.innerHTML = '<strong>Tutorial 3/3:</strong> Hold the tilt near <strong>0.0°</strong> until the eclipse ring locks!';
  }
}

function canPlaceOnRail(weight, targetSlot) {
  if (!weight.charge) return true;
  const targetRail = Math.sign(targetSlot);
  for (const [slot, w] of placedWeights.entries()) {
    if (w.charge === weight.charge && Math.sign(slot) === targetRail) {
      return false;
    }
  }
  return true;
}

function getUsedWeightIds() {
  const used = new Set();
  for (const w of placedWeights.values()) {
    if (!w.fixed && w.id) used.add(w.id);
  }
  return used;
}

function renderTray() {
  const used = getUsedWeightIds();
  weightTrayEl.innerHTML = '';

  for (const w of level.availableWeights) {
    if (used.has(w.id)) continue;

    const chip = document.createElement('div');
    chip.className = 'weight-chip' + (selectedWeightId === w.id ? ' selected' : '');
    chip.innerHTML = `<span class="mass-dot"></span><span>${w.label}</span>`;

    chip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      sound.ensureContext();
      selectedWeightId = w.id;
      draggingWeight = { ...w };
      pointerPos = { x: e.clientX, y: e.clientY };
      renderTray();
    });

    weightTrayEl.appendChild(chip);
  }

  if (weightTrayEl.children.length === 0) {
    const emptyMsg = document.createElement('span');
    emptyMsg.style.color = 'var(--text-muted)';
    emptyMsg.style.fontSize = '0.82rem';
    emptyMsg.textContent = 'All weights placed on beam';
    weightTrayEl.appendChild(emptyMsg);
  }
}

// Convert slot index to canvas coordinates
function getSlotWorldPos(slot) {
  const dist = slot * slotSpacing;
  return {
    x: pivot.x + Math.cos(angle) * dist,
    y: pivot.y + Math.sin(angle) * dist
  };
}

function findNearestSlot(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const mx = clientX - rect.left;
  const my = clientY - rect.top;

  let bestSlot = null;
  let bestDist = 36;

  for (const s of level.slots) {
    const pos = getSlotWorldPos(s);
    const d = Math.hypot(mx - pos.x, my - pos.y);
    if (d < bestDist) {
      bestDist = d;
      bestSlot = s;
    }
  }
  return bestSlot;
}

// Global pointer handlers for drag-and-drop from tray to canvas
window.addEventListener('pointermove', (e) => {
  pointerPos = { x: e.clientX, y: e.clientY };
  if (draggingWeight) {
    hoveredSlot = findNearestSlot(e.clientX, e.clientY);
  }
});

window.addEventListener('pointerup', (e) => {
  if (!draggingWeight) return;

  const slot = findNearestSlot(e.clientX, e.clientY);
  if (slot !== null && !placedWeights.has(slot)) {
    if (!canPlaceOnRail(draggingWeight, slot)) {
      sound.playRemove();
      hintBannerEl.textContent = 'Identical charged nodes cannot share the same rail!';
    } else {
      placedWeights.set(slot, { ...draggingWeight, fixed: false });
      selectedWeightId = null;
      sound.playPlace();
      if (currentLevelIdx === 0 && tutorialStep === 0) {
        tutorialStep = 1;
        updateTutorialHint();
      }
      renderTray();
    }
  }

  draggingWeight = null;
  hoveredSlot = null;
});

canvas.addEventListener('click', (e) => {
  if (levelCleared) return;
  const rect = canvas.getBoundingClientRect();
  const mx = e.clientX - rect.left;
  const my = e.clientY - rect.top;

  // Check interactive observatory props first
  const teleX = W * 0.14;
  const teleY = H * 0.72;
  if (Math.hypot(mx - teleX, my - teleY) < 55) {
    telescopeActive = !telescopeActive;
    telescopePulse = 1;
    sound.playPropClick();
    return;
  }

  const astroX = W * 0.86;
  const astroY = H * 0.7;
  if (Math.hypot(mx - astroX, my - astroY) < 50) {
    astrolabeSpeed = astrolabeSpeed > 0.02 ? 0.006 : 0.045;
    sound.playPropClick();
    return;
  }

  // Check interactive observatory switches on the floor
  const swStartX = W * 0.5 - 110;
  const swY = H * 0.87;
  for (let i = 0; i < switches.length; i++) {
    const sx = swStartX + i * 110;
    if (Math.abs(mx - sx) < 44 && Math.abs(my - swY) < 20) {
      switches[i].active = !switches[i].active;
      sound.playPropClick();
      return;
    }
  }

  // Check beam slots
  const slot = findNearestSlot(e.clientX, e.clientY);
  if (slot === null) return;

  const existing = placedWeights.get(slot);
  if (existing) {
    if (!existing.fixed) {
      placedWeights.delete(slot);
      sound.playRemove();
      renderTray();
    }
    return;
  }

  if (selectedWeightId) {
    const w = level.availableWeights.find((item) => item.id === selectedWeightId);
    if (w) {
      if (!canPlaceOnRail(w, slot)) {
        sound.playRemove();
        hintBannerEl.textContent = 'Identical charged nodes cannot share the same rail!';
      } else {
        placedWeights.set(slot, { ...w, fixed: false });
        selectedWeightId = null;
        sound.playPlace();
        if (currentLevelIdx === 0 && tutorialStep === 0) {
          tutorialStep = 1;
          updateTutorialHint();
        }
        renderTray();
      }
    }
  }
});

// HUD Controls
btnPrev.addEventListener('click', () => loadLevel(currentLevelIdx - 1));
btnNext.addEventListener('click', () => loadLevel(currentLevelIdx + 1));
btnReset.addEventListener('click', () => {
  sound.playRemove();
  loadLevel(currentLevelIdx);
});
btnHelp.addEventListener('click', () => helpOverlay.classList.remove('hidden'));
btnCloseHelp.addEventListener('click', () => helpOverlay.classList.add('hidden'));
btnMute.addEventListener('click', () => {
  const muted = sound.toggleMute();
  btnMute.textContent = muted ? '🔇' : '🔊';
});
btnContinue.addEventListener('click', () => loadLevel(currentLevelIdx + 1));

function setPlatformAngle(deg) {
  platformAngleDeg = Math.max(-15, Math.min(15, deg));
  platformAngle = (platformAngleDeg * Math.PI) / 180;
  platformSlider.value = platformAngleDeg;
  platformAngleReadout.textContent = `${platformAngleDeg >= 0 ? '+' : ''}${platformAngleDeg.toFixed(1)}°`;
  if (currentLevelIdx === 0 && tutorialStep === 1 && Math.abs(deg) > 0.1) {
    tutorialStep = 2;
    updateTutorialHint();
  }
}

platformSlider.addEventListener('input', (e) => {
  sound.ensureContext();
  setPlatformAngle(parseFloat(e.target.value));
});

btnTiltLeft.addEventListener('click', () => {
  sound.ensureContext();
  sound.playPropClick();
  setPlatformAngle(platformAngleDeg - 1);
});

btnTiltRight.addEventListener('click', () => {
  sound.ensureContext();
  sound.playPropClick();
  setPlatformAngle(platformAngleDeg + 1);
});

const keysPressed = new Set();

window.addEventListener('keydown', (e) => {
  keysPressed.add(e.key);
  if (e.key === 'r' || e.key === 'R') {
    sound.playRemove();
    loadLevel(currentLevelIdx);
  } else if (e.key === 'h' || e.key === 'H' || e.key === '?') {
    helpOverlay.classList.toggle('hidden');
  } else if (e.key === '1' || e.key === '2' || e.key === '3') {
    const idx = parseInt(e.key, 10) - 1;
    switches[idx].active = !switches[idx].active;
    sound.playPropClick();
  }
});

window.addEventListener('keyup', (e) => {
  keysPressed.delete(e.key);
});

function isInPenumbra(worldX) {
  return Math.abs(worldX - penumbra.x) < penumbra.width * 0.5;
}

function updatePenumbra(time) {
  // Sweep smoothly across the observatory stage
  penumbra.x = W * 0.5 + Math.sin(time * penumbra.speed) * (W * 0.28);
}

function drawPenumbra() {
  const halfW = penumbra.width * 0.5;
  const grad = ctx.createLinearGradient(penumbra.x - halfW, 0, penumbra.x + halfW, 0);
  grad.addColorStop(0, 'rgba(5, 8, 18, 0)');
  grad.addColorStop(0.25, 'rgba(10, 12, 28, 0.45)');
  grad.addColorStop(0.5, 'rgba(4, 6, 16, 0.72)');
  grad.addColorStop(0.75, 'rgba(10, 12, 28, 0.45)');
  grad.addColorStop(1, 'rgba(5, 8, 18, 0)');

  ctx.fillStyle = grad;
  ctx.fillRect(penumbra.x - halfW, 0, penumbra.width, H * 0.8);
}

function resetCargo() {
  cargoLoads = [
    { id: 'c1', pos: -1.5, vel: 0, mass: 1.5, label: '☉', color: '#ffcf5c' },
    { id: 'c2', pos: 1.5, vel: 0, mass: 1.5, label: '☽', color: '#5ce1e6' }
  ];
}

function updateCargoPhysics() {
  if (switches[0].active) {
    // MAG LOCK engaged: cargo loads are clamped in place
    for (const c of cargoLoads) c.vel = 0;
    return;
  }
  const minSlot = Math.min(...level.slots) - 0.15;
  const maxSlot = Math.max(...level.slots) + 0.15;
  const staticFriction = 0.06; // ~3.4 deg threshold before cargo starts sliding

  for (const c of cargoLoads) {
    const slopeForce = Math.sin(angle);

    if (Math.abs(slopeForce) > staticFriction || Math.abs(c.vel) > 0.002) {
      const netForce = slopeForce - Math.sign(slopeForce) * staticFriction * 0.5;
      c.vel = (c.vel + netForce * 0.04) * 0.92;
      c.pos += c.vel;
    } else {
      c.vel = 0;
    }

    // Brass end-stop bumpers prevent cargo from tipping over the beam edges
    if (c.pos < minSlot) {
      c.pos = minSlot;
      c.vel *= -0.25;
    } else if (c.pos > maxSlot) {
      c.pos = maxSlot;
      c.vel *= -0.25;
    }
  }
}

function resetOrb() {
  orb.x = switchbackRamps[0].x1 + 16;
  orb.y = switchbackRamps[0].y1 - 14;
  orb.vx = 0;
  orb.vy = 0;
  orb.goalReached = false;
}

function updateOrbPhysics() {
  if (orb.goalReached) return;

  // Gravity rotated into the tilted platform's local frame
  const g = 0.24;
  const gx = Math.sin(platformAngle) * g;
  const gy = Math.cos(platformAngle) * g;

  // Switchback Gate: safety bumper at the end of the top ramp when GATE is active
  if (switches[2].active && orb.x > 130 && orb.y < -40 && orb.vx > 0) {
    orb.vx *= -0.4;
  }

  // Collide with oscillating pendulum obstacles
  for (const p of pendulums) {
    const bobX = p.pivotX + Math.sin(p.angle) * p.len;
    const bobY = p.pivotY + Math.cos(p.angle) * p.len;
    if (Math.hypot(orb.x - bobX, orb.y - bobY) < orb.r + 10) {
      sound.playRemove();
      resetOrb();
      return;
    }
  }

  // Pulsing Solar Barrier on lower switchback (blocked if SHIELD switch is active)
  if (solarBarrierActive && !switches[1].active && Math.abs(orb.x - 40) < 12 && orb.y > 165 && orb.y < 235) {
    sound.playRemove();
    resetOrb();
    return;
  }

  // Shadow drag when the orb rolls through the moving solar penumbra
  const orbWorldX = W * 0.5 + Math.cos(platformAngle) * orb.x - Math.sin(platformAngle) * orb.y;
  const orbDamping = !switches[1].active && isInPenumbra(orbWorldX) ? 0.96 : 0.992;

  orb.vx = (orb.vx + gx) * orbDamping;
  orb.vy = (orb.vy + gy) * orbDamping;
  orb.x += orb.vx;
  orb.y += orb.vy;

  // Collide with each steep switchback ramp
  for (const ramp of switchbackRamps) {
    const dx = ramp.x2 - ramp.x1;
    const dy = ramp.y2 - ramp.y1;
    const lenSq = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, ((orb.x - ramp.x1) * dx + (orb.y - ramp.y1) * dy) / lenSq));
    const closestX = ramp.x1 + t * dx;
    const closestY = ramp.y1 + t * dy;

    const distX = orb.x - closestX;
    const distY = orb.y - closestY;
    const dist = Math.hypot(distX, distY);

    if (dist < orb.r + 4 && dist > 0.001) {
      const nx = distX / dist;
      const ny = distY / dist;
      orb.x = closestX + nx * (orb.r + 4);
      orb.y = closestY + ny * (orb.r + 4);

      const dot = orb.vx * nx + orb.vy * ny;
      if (dot < 0) {
        orb.vx -= 1.25 * dot * nx;
        orb.vy -= 1.25 * dot * ny;
        // Rolling friction along the steep ramp
        orb.vx *= 0.985;
        orb.vy *= 0.985;
      }
    }
  }

  // Check goal cup
  if (Math.hypot(orb.x - switchbackGoal.x, orb.y - switchbackGoal.y) < switchbackGoal.r) {
    orb.goalReached = true;
    orb.vx = 0;
    orb.vy = 0;
    sound.playVictory();
  }

  // Reset if orb falls off the steep switchbacks
  if (orb.y > 310 || Math.abs(orb.x) > 280) {
    sound.playRemove();
    resetOrb();
  }
}

function drawSwitchbacksAndOrb() {
  const cx = W * 0.5;
  const cy = H * 0.34;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(platformAngle);

  // Draw steep switchback ramps
  for (let i = 0; i < switchbackRamps.length; i++) {
    const r = switchbackRamps[i];
    ctx.strokeStyle = '#d4a853';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1);
    ctx.lineTo(r.x2, r.y2);
    ctx.stroke();

    // Subtle glowing edge
    ctx.strokeStyle = 'rgba(92, 225, 230, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y1 - 3);
    ctx.lineTo(r.x2, r.y2 - 3);
    ctx.stroke();
  }

  // Draw Totality Goal Cup
  ctx.fillStyle = orb.goalReached ? 'rgba(255, 207, 92, 0.35)' : 'rgba(92, 225, 230, 0.15)';
  ctx.strokeStyle = orb.goalReached ? '#ffcf5c' : '#5ce1e6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(switchbackGoal.x, switchbackGoal.y, switchbackGoal.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Draw Rolling Brass Orb
  const orbGrad = ctx.createRadialGradient(orb.x - 3, orb.y - 3, 2, orb.x, orb.y, orb.r);
  orbGrad.addColorStop(0, '#fff4cc');
  orbGrad.addColorStop(0.5, '#f2cf7e');
  orbGrad.addColorStop(1, '#7c5c22');
  ctx.fillStyle = orbGrad;
  ctx.beginPath();
  ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
  ctx.fill();

  // Draw Oscillating Pendulum Obstacles
  for (const p of pendulums) {
    const bobX = p.pivotX + Math.sin(p.angle) * p.len;
    const bobY = p.pivotY + Math.cos(p.angle) * p.len;

    ctx.strokeStyle = 'rgba(212, 168, 83, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.pivotX, p.pivotY);
    ctx.lineTo(bobX, bobY);
    ctx.stroke();

    ctx.fillStyle = '#ff5e5b';
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bobX, bobY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Draw Pulsing Solar Barrier on lower switchback
  if (!switches[1].active) {
    ctx.strokeStyle = solarBarrierActive ? 'rgba(255, 94, 91, 0.9)' : 'rgba(255, 94, 91, 0.2)';
    ctx.lineWidth = solarBarrierActive ? 4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(40, 165);
    ctx.lineTo(40, 235);
    ctx.stroke();
  }

  ctx.restore();
}

// Physics Update
function updatePhysics() {
  let netTorque = 0;
  let inertia = 18; // base beam inertia

  for (const [slot, w] of placedWeights.entries()) {
    const slotWorldX = pivot.x + Math.cos(angle) * (slot * slotSpacing);
    const shadowed = !switches[1].active && w.charge && isInPenumbra(slotWorldX);
    const effectiveMass = shadowed ? w.mass * 0.5 : w.mass;
    netTorque += effectiveMass * slot;
    inertia += effectiveMass * slot * slot * 0.4;
  }

  for (const c of cargoLoads) {
    netTorque += c.mass * c.pos;
    inertia += c.mass * c.pos * c.pos * 0.4;
  }

  // Restorative spring from the inclinometer pivot toward the controllable platform angle
  const relativeAngle = angle - platformAngle;
  const angularAccel = (netTorque * GRAVITY) / (inertia * 0.08) - relativeAngle * 0.0022;
  angularVel = (angularVel + angularAccel) * DAMPING;
  angle += angularVel;

  if (angle > MAX_ANGLE) {
    angle = MAX_ANGLE;
    angularVel *= -0.35;
  } else if (angle < -MAX_ANGLE) {
    angle = -MAX_ANGLE;
    angularVel *= -0.35;
  }

  const relativeDeg = (relativeAngle * 180) / Math.PI;
  tiltValueEl.textContent = `${relativeDeg >= 0 ? '+' : ''}${relativeDeg.toFixed(1)}°`;

  const isBalanced = Math.abs(relativeDeg) <= level.toleranceDeg && Math.abs(angularVel) < 0.012;
  tiltValueEl.classList.toggle('balanced', isBalanced);

  if (!levelCleared) {
    if (isBalanced) {
      alignProgress = Math.min(1, alignProgress + 0.014);
      if (performance.now() - lastAlignTick > 260) {
        sound.playAlignTick(alignProgress);
        lastAlignTick = performance.now();
      }
      if (alignProgress >= 1) {
        levelCleared = true;
        sound.playVictory();
        statTiltEl.textContent = `${Math.abs(relativeDeg).toFixed(1)}°`;
        statWeightsEl.textContent = `${getUsedWeightIds().size}`;
        victoryOverlay.classList.remove('hidden');
      }
    } else {
      alignProgress = Math.max(0, alignProgress - 0.03);
    }
  }

  astrolabeAngle += astrolabeSpeed;
  if (telescopePulse > 0) telescopePulse = Math.max(0, telescopePulse - 0.02);
  updateCargoPhysics();
  updateOrbPhysics();
}

// Rendering
function drawObservatoryBackground(time) {
  // Deep night sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
  skyGrad.addColorStop(0, '#050811');
  skyGrad.addColorStop(0.65, '#0b1326');
  skyGrad.addColorStop(1, '#121b30');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Twinkling stars
  for (const s of stars) {
    const alpha = 0.35 + 0.65 * Math.sin(time * s.speed + s.phase);
    ctx.fillStyle = `rgba(225, 238, 255, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(s.x * W, s.y * H, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Live Eclipse in the upper sky (aligns as angle approaches 0)
  const sunX = W * 0.5;
  const sunY = H * 0.22;
  const sunR = Math.min(44, W * 0.06);
  const moonOffset = (angle / MAX_ANGLE) * 75;
  const totality = Math.max(0, 1 - Math.abs(angle) / 0.08);

  // Corona glow
  if (totality > 0.1) {
    const corona = ctx.createRadialGradient(sunX, sunY, sunR * 0.8, sunX, sunY, sunR * (2.2 + totality));
    corona.addColorStop(0, `rgba(255, 207, 92, ${0.45 * totality})`);
    corona.addColorStop(1, 'rgba(255, 207, 92, 0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sun disc
  ctx.fillStyle = '#ffcf5c';
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Moon disc
  ctx.fillStyle = '#070b14';
  ctx.beginPath();
  ctx.arc(sunX + moonOffset, sunY, sunR * 0.96, 0, Math.PI * 2);
  ctx.fill();

  // Alignment progress ring around eclipse
  if (alignProgress > 0) {
    ctx.strokeStyle = '#5ce1e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR + 12, -Math.PI / 2, -Math.PI / 2 + alignProgress * Math.PI * 2);
    ctx.stroke();
  }

  // Observatory Dome Silhouette
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(W * 0.5, H * 0.82, Math.min(W * 0.46, H * 0.72), Math.PI, 0);
  ctx.stroke();

  // Observatory Floor
  ctx.fillStyle = '#090e1a';
  ctx.fillRect(0, H * 0.8, W, H * 0.2);
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.3)';
  ctx.beginPath();
  ctx.moveTo(0, H * 0.8);
  ctx.lineTo(W, H * 0.8);
  ctx.stroke();
}

function drawObservatoryProps() {
  // Left: Interactive Brass Telescope
  const tx = W * 0.14;
  const ty = H * 0.72;
  ctx.save();
  ctx.translate(tx, ty);

  // Tripod
  ctx.strokeStyle = '#7c5c22';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-18, 42);
  ctx.moveTo(0, 0);
  ctx.lineTo(18, 42);
  ctx.stroke();

  // Tube
  ctx.rotate(-0.55);
  ctx.fillStyle = telescopeActive ? '#f2cf7e' : '#b88b3a';
  ctx.fillRect(-24, -6, 54, 12);
  ctx.fillStyle = '#5ce1e6';
  ctx.fillRect(28, -7, 4, 14);

  if (telescopeActive) {
    ctx.strokeStyle = `rgba(92, 225, 230, ${0.25 + telescopePulse * 0.4})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(32, 0);
    ctx.lineTo(140, -28);
    ctx.moveTo(32, 0);
    ctx.lineTo(140, 28);
    ctx.stroke();
  }
  ctx.restore();

  // Right: Interactive Spinning Astrolabe
  const ax = W * 0.86;
  const ay = H * 0.7;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.strokeStyle = 'rgba(212, 168, 83, 0.65)';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.arc(0, 0, 28, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(astrolabeAngle);
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.rotate(Math.PI / 2);
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawInclinometerAndBeam() {
  // Pedestal
  ctx.fillStyle = '#1a2336';
  ctx.strokeStyle = '#d4a853';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pivot.x - 28, H * 0.8);
  ctx.lineTo(pivot.x - 10, pivot.y);
  ctx.lineTo(pivot.x + 10, pivot.y);
  ctx.lineTo(pivot.x + 28, H * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Engraved Inclinometer Arc (rotates with controllable platformAngle)
  const arcR = 90;
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(platformAngle);

  // Tilting platform collar
  ctx.fillStyle = '#24304a';
  ctx.strokeStyle = '#d4a853';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-42, 6, 84, 10, 4);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(212, 168, 83, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, arcR, -Math.PI * 0.7, -Math.PI * 0.3);
  ctx.stroke();

  // Target 0° tick on the platform's inclinometer arc
  ctx.strokeStyle = '#5ce1e6';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -arcR - 7);
  ctx.lineTo(0, -arcR + 7);
  ctx.stroke();
  ctx.restore();

  // Beam
  const minSlot = Math.min(...level.slots);
  const maxSlot = Math.max(...level.slots);
  const leftLen = Math.abs(minSlot) * slotSpacing + 32;
  const rightLen = Math.abs(maxSlot) * slotSpacing + 32;

  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(angle);

  // Brass beam bar
  const beamGrad = ctx.createLinearGradient(0, -8, 0, 8);
  beamGrad.addColorStop(0, '#f2cf7e');
  beamGrad.addColorStop(0.5, '#d4a853');
  beamGrad.addColorStop(1, '#7c5c22');
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.roundRect(-leftLen, -7, leftLen + rightLen, 14, 7);
  ctx.fill();

  // Needle pointing up
  ctx.strokeStyle = '#5ce1e6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -arcR + 8);
  ctx.stroke();

  // Slots & Weights
  for (const s of level.slots) {
    const sx = s * slotSpacing;
    const isHovered = hoveredSlot === s;

    // Slot notch
    const isTutorialTarget = currentLevelIdx === 0 && tutorialStep === 0 && s === 2;
    ctx.fillStyle = isHovered || isTutorialTarget ? '#5ce1e6' : '#0b101d';
    ctx.strokeStyle = isHovered || isTutorialTarget ? '#5ce1e6' : '#f2cf7e';
    ctx.lineWidth = isTutorialTarget ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.arc(sx, 0, isHovered || isTutorialTarget ? 8 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Distance label
    ctx.fillStyle = 'rgba(232, 238, 247, 0.7)';
    ctx.font = '11px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(Math.abs(s).toString(), sx, 22);

    // Placed weight or charged node
    const w = placedWeights.get(s);
    if (w) {
      const r = 13 + w.mass * 2.2;
      if (w.charge) {
        ctx.fillStyle = '#0f2537';
        ctx.strokeStyle = '#5ce1e6';
        ctx.shadowColor = '#5ce1e6';
        ctx.shadowBlur = 10;
      } else {
        ctx.fillStyle = w.fixed ? '#6d4aff' : '#d4a853';
        ctx.strokeStyle = w.fixed ? '#b8a5ff' : '#fff0c2';
      }
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, -r - 6, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.fillStyle = w.charge ? '#5ce1e6' : '#070b14';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(w.label, sx, -r - 6);
    }
  }

  // Brass end-stop bumpers on beam ends
  ctx.fillStyle = '#f2cf7e';
  ctx.fillRect(-leftLen + 4, -14, 6, 14);
  ctx.fillRect(rightLen - 10, -14, 6, 14);

  // Movable Cargo Loads on the beam
  for (const c of cargoLoads) {
    const cx = c.pos * slotSpacing;
    const isSliding = Math.abs(c.vel) > 0.003;
    ctx.fillStyle = '#1b263b';
    ctx.strokeStyle = isSliding ? '#ff7b54' : c.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 12, -30, 24, 22, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = c.color;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.label, cx, -19);
  }

  ctx.restore();

  // Center Pivot Cap
  ctx.fillStyle = '#f2cf7e';
  ctx.beginPath();
  ctx.arc(pivot.x, pivot.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b101d';
  ctx.beginPath();
  ctx.arc(pivot.x, pivot.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawDraggedWeight() {
  if (!draggingWeight) return;
  const rect = canvas.getBoundingClientRect();
  const mx = pointerPos.x - rect.left;
  const my = pointerPos.y - rect.top;

  const r = 13 + draggingWeight.mass * 2.2;
  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = '#f2cf7e';
  ctx.strokeStyle = '#5ce1e6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(mx, my, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#070b14';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(draggingWeight.label, mx, my);
  ctx.restore();
}

function drawSwitches() {
  const swStartX = W * 0.5 - 110;
  const swY = H * 0.87;

  for (let i = 0; i < switches.length; i++) {
    const sw = switches[i];
    const sx = swStartX + i * 110;

    ctx.fillStyle = sw.active ? 'rgba(212, 168, 83, 0.25)' : '#11192b';
    ctx.strokeStyle = sw.active ? sw.color : 'rgba(212, 168, 83, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(sx - 44, swY - 16, 88, 32, 8);
    ctx.fill();
    ctx.stroke();

    // Indicator LED
    ctx.fillStyle = sw.active ? sw.color : '#2b364d';
    ctx.beginPath();
    ctx.arc(sx - 28, swY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = sw.active ? '#ffffff' : '#8b9bb4';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sw.label, sx + 6, swY);
  }
}

function drawBalanceIndicator() {
  const bx = W * 0.5;
  const by = H * 0.77;
  const barW = 160;
  const relativeDeg = ((angle - platformAngle) * 180) / Math.PI;
  const isBalanced = Math.abs(relativeDeg) <= level.toleranceDeg;

  // Spirit-level bar background
  ctx.fillStyle = 'rgba(9, 14, 26, 0.85)';
  ctx.strokeStyle = isBalanced ? '#ffcf5c' : 'rgba(212, 168, 83, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(bx - barW / 2, by - 12, barW, 24, 12);
  ctx.fill();
  ctx.stroke();

  // Center target zone
  ctx.fillStyle = 'rgba(92, 225, 230, 0.2)';
  ctx.fillRect(bx - 12, by - 10, 24, 20);

  // Moving balance bubble
  const offset = Math.max(-1, Math.min(1, relativeDeg / 15)) * (barW / 2 - 14);
  ctx.fillStyle = isBalanced ? '#ffcf5c' : '#5ce1e6';
  ctx.beginPath();
  ctx.arc(bx + offset, by, 7, 0, Math.PI * 2);
  ctx.fill();

  // Platform angle readout label
  ctx.fillStyle = '#f2cf7e';
  ctx.font = 'bold 11px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `PLATFORM: ${platformAngleDeg >= 0 ? '+' : ''}${platformAngleDeg.toFixed(1)}°`,
    bx,
    by - 20
  );
}

function loop(time) {
  if (keysPressed.has('ArrowLeft') || keysPressed.has('a') || keysPressed.has('A')) {
    setPlatformAngle(platformAngleDeg - 0.35);
  }
  if (keysPressed.has('ArrowRight') || keysPressed.has('d') || keysPressed.has('D')) {
    setPlatformAngle(platformAngleDeg + 0.35);
  }

  for (const p of pendulums) {
    p.angle = Math.sin(time * p.speed + p.phase) * 0.75;
  }
  solarBarrierActive = Math.sin(time * 0.0022) > 0.2;

  updatePenumbra(time);
  updatePhysics();
  drawObservatoryBackground(time * 0.05);
  drawObservatoryProps();
  drawSwitchbacksAndOrb();
  drawInclinometerAndBeam();
  drawPenumbra();
  drawBalanceIndicator();
  drawSwitches();
  drawDraggedWeight();
  requestAnimationFrame(loop);
}

resize();
loadLevel(0);
requestAnimationFrame(loop);
