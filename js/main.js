/**
 * main.js
 * Alkalmazás belépési pont (4. lépés: teljes 3D vizualizáció, vektorok és kamera).
 */

import { Scene3D } from './scene3d.js';
import { FieldEvaluator } from './fieldParser.js';
import { PhysicsEngine } from './physics.js';
import { UIController } from './ui.js';
import { ChartManager } from './charts.js';

// 3D eszköztár gombok
const btnToggleVF = document.getElementById('btn-toggle-vf');
const btnToggleEGrid = document.getElementById('btn-toggle-e-grid');
const btnToggleBGrid = document.getElementById('btn-toggle-b-grid');
const btnToggleFollow = document.getElementById('btn-toggle-follow');
const btnFitTrail = document.getElementById('btn-fit-trail');
const btnResetCamera = document.getElementById('btn-reset-camera');
const sliderGridDensity = document.getElementById('slider-grid-density');
const labelGridDensity = document.getElementById('label-grid-density');
const btnOpenCharts = document.getElementById('btn-open-charts');

// Modulok inicializálása
const canvasContainer = document.getElementById('canvas-container');
const scene3d = new Scene3D(canvasContainer, {
  onFollowChange(isFollowing) {
    btnToggleFollow.classList.toggle('active', isFollowing);
  }
});
const fieldEvaluator = new FieldEvaluator();
const physics = new PhysicsEngine(fieldEvaluator);
const charts = new ChartManager({ physics, fieldEvaluator });
btnOpenCharts.addEventListener('click', () => charts.open());

// 3D eszköztár események
btnToggleVF.addEventListener('click', () => {
  const next = !btnToggleVF.classList.contains('active');
  btnToggleVF.classList.toggle('active', next);
  scene3d.setVectorsVisible(next);
});

btnToggleEGrid.addEventListener('click', () => {
  const next = !btnToggleEGrid.classList.contains('active');
  btnToggleEGrid.classList.toggle('active', next);
  scene3d.setFieldGridVisibility('E', next);
  scene3d.updateFieldGrids(fieldEvaluator, physics.t, true, physics.config.duration);
});

btnToggleBGrid.addEventListener('click', () => {
  const next = !btnToggleBGrid.classList.contains('active');
  btnToggleBGrid.classList.toggle('active', next);
  scene3d.setFieldGridVisibility('B', next);
  scene3d.updateFieldGrids(fieldEvaluator, physics.t, true, physics.config.duration);
});

btnToggleFollow.addEventListener('click', () => {
  const next = !btnToggleFollow.classList.contains('active');
  btnToggleFollow.classList.toggle('active', next);
  scene3d.setFollowParticle(next);
});

btnFitTrail.addEventListener('click', () => scene3d.fitTrailToView());
btnResetCamera.addEventListener('click', () => scene3d.resetCamera());

sliderGridDensity.addEventListener('input', () => {
  const n = Number(sliderGridDensity.value);
  labelGridDensity.textContent = `${n}×${n}×${n}`;
  scene3d.setFieldGridResolution(n);
  scene3d.updateFieldGrids(fieldEvaluator, physics.t, true, physics.config.duration);
});

// Vezérlőpult bekötése

let hasActiveSimulation = false;

const ui = new UIController({
  onApply({ fields, physicsConfig }) {
    hasActiveSimulation = true;
    fieldEvaluator.setExpressions(fields);
    physics.configure(physicsConfig);

    scene3d.setChargeSign(physics.config.charge);
    scene3d.resetTrail(physics.pos, physics.vel, physics.force);
    scene3d.invalidateFieldGridScale();
    scene3d.updateFieldGrids(fieldEvaluator, physics.t, true, physics.config.duration);

    physics.status = 'running';
    ui.updateTelemetry(physics);

    charts.onSimulationUpdated();
  },

  onToggle() {
    if (!hasActiveSimulation) {
      ui.triggerApply();
      return;
    }
    if (physics.status === 'running') {
      physics.status = 'paused';
    } else if (physics.status === 'paused' || physics.status === 'ready') {
      physics.status = 'running';
    } else {
      resetSimulation();
    }
    ui.setPlayButtonState(physics.status);
  },

  onReset() {
    if (!hasActiveSimulation) return;
    resetSimulation();
  },

  onSpeedChange(newTimeScale) {
    physics.config.timeScale = newTimeScale;
  }
});

function resetSimulation() {
  physics.reset();
  scene3d.setChargeSign(physics.config.charge);
  scene3d.resetTrail(physics.pos, physics.vel, physics.force);
  scene3d.updateFieldGrids(fieldEvaluator, physics.t, true, physics.config.duration);
  physics.status = 'running';
  ui.updateTelemetry(physics);
}

// Induláskor üres koordinátarendszer (nem indul el automatikusan szimuláció)
physics.status = 'idle';
physics.history = [];
scene3d.clear();
ui.initEmptyState();
ui.updateTelemetry(physics);

// Fő animációs ciklus
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const realDeltaSec = (now - lastTime) / 1000;
  lastTime = now;

  if (physics.status === 'running') {
    physics.advance(realDeltaSec);
    scene3d.updateParticle(physics.pos, physics.vel, physics.force);
    scene3d.updateFieldGrids(fieldEvaluator, physics.t, false, physics.config.duration);
  }

  ui.updateTelemetry(physics);
  scene3d.render();
}

requestAnimationFrame(animate);

// Debug hozzáférés
window.simDebug = { scene3d, fieldEvaluator, physics, ui, resetSimulation };
