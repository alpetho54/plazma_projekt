/**
 * ui.js
 * Vezérlőpult űrlapkezelés, részecske- és példatér-betöltés, validáció és telemetria.
 */

import { PHYSICS_CONSTANTS } from './physics.js';
import { UNIT_LABELS, PARTICLE_PRESETS, FIELD_PRESETS, getPresetById, getParticleById } from './presets.js';

const STATUS_LABELS = {
  idle: 'Várakozik',
  ready: 'Kész',
  running: 'Fut',
  paused: 'Szüneteltetve',
  finished: 'Befejezve',
  stopped_relativistic: 'Leállítva (v ≥ 0.8c)',
  stopped_singularity: 'Leállítva (szingularitás)',
  stopped_error: 'Hiba'
};

/**
 * Szám formázása űrlapmezőbe (nagyon kicsi/nagy értékekhez exponenciális alak).
 */
export function formatInputNumber(val) {
  if (val === 0) return '0';
  const abs = Math.abs(val);
  if (abs < 1e-3 || abs >= 1e5) {
    return Number(val.toPrecision(5)).toExponential();
  }
  return String(Number(val.toPrecision(6)));
}

/**
 * Szám formázása telemetriához.
 */
export function formatDisplayNumber(val, decimals = 3) {
  if (!Number.isFinite(val)) return '–';
  if (val === 0) return (0).toFixed(decimals);
  const abs = Math.abs(val);
  if (abs < 1e-3 || abs >= 1e4) {
    return val.toExponential(2);
  }
  return val.toFixed(decimals);
}

/**
 * Szöveges számmező értelmezése (elfogad tizedesvesszőt és tudományos alakot, pl. 1.6e-19).
 */
function parseSciNumber(str, fieldName) {
  const cleaned = (str ?? '').toString().trim().replace(',', '.');
  if (cleaned === '') {
    throw new Error(`A(z) "${fieldName}" mező nem lehet üres.`);
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    throw new Error(`Érvénytelen szám a(z) "${fieldName}" mezőben.`);
  }
  return num;
}

export class UIController {
  /**
   * @param {object} callbacks - { onApply(payload), onToggle(), onReset(), onSpeedChange(timeScale) }
   */
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.unitMode = 'normalized';
    this.baseTimeScale = 1.0;
    this.speedMultiplier = 1.0;
    this.currentSingularityRadius = 0;

    this.cacheElements();
    this.populatePresetSelect();
    this.populateParticleSelect();
    this.updateUnitLabels();
    this.bindEvents();
  }

  cacheElements() {
    this.el = {
      btnModeNorm: document.getElementById('btn-mode-normalized'),
      btnModeSI: document.getElementById('btn-mode-si'),
      selectPreset: document.getElementById('select-preset'),
      presetDesc: document.getElementById('preset-description'),

      btnApply: document.getElementById('btn-apply'),
      btnToggle: document.getElementById('btn-toggle'),
      btnReset: document.getElementById('btn-reset'),

      sliderSpeed: document.getElementById('slider-speed'),
      labelSpeed: document.getElementById('label-speed'),
      labelTimescaleActual: document.getElementById('label-timescale-actual'),

      selectParticle: document.getElementById('select-particle'),
      selectChargeSign: document.getElementById('select-charge-sign'),
      inputChargeMag: document.getElementById('input-charge-mag'),
      inputMass: document.getElementById('input-mass'),

      inputX0: document.getElementById('input-x0'),
      inputY0: document.getElementById('input-y0'),
      inputZ0: document.getElementById('input-z0'),
      inputVx0: document.getElementById('input-vx0'),
      inputVy0: document.getElementById('input-vy0'),
      inputVz0: document.getElementById('input-vz0'),

      inputEx: document.getElementById('input-Ex'),
      inputEy: document.getElementById('input-Ey'),
      inputEz: document.getElementById('input-Ez'),
      inputBx: document.getElementById('input-Bx'),
      inputBy: document.getElementById('input-By'),
      inputBz: document.getElementById('input-Bz'),

      checkGravity: document.getElementById('check-gravity'),
      inputGravity: document.getElementById('input-gravity'),

      inputDuration: document.getElementById('input-duration'),
      inputDt: document.getElementById('input-dt'),

      formErrorBox: document.getElementById('form-error-box'),

      // Mértékegység címkék
      unitCharge: document.getElementById('unit-charge'),
      unitMass: document.getElementById('unit-mass'),
      unitPos: document.getElementById('unit-pos'),
      unitVel: document.getElementById('unit-vel'),
      unitE: document.getElementById('unit-e'),
      unitB: document.getElementById('unit-b'),
      unitGravity: document.getElementById('unit-gravity'),
      unitDuration: document.getElementById('unit-duration'),
      unitDt: document.getElementById('unit-dt'),

      // Telemetria
      statStatus: document.getElementById('stat-status'),
      statT: document.getElementById('stat-t'),
      statPos: document.getElementById('stat-pos'),
      statVel: document.getElementById('stat-vel'),
      statBetaRow: document.getElementById('stat-beta-row'),
      statBeta: document.getElementById('stat-beta'),
      statE: document.getElementById('stat-e'),
      statB: document.getElementById('stat-b'),
      warningBox: document.getElementById('warning-box')
    };
  }

  populatePresetSelect() {
    const sel = this.el.selectPreset;
    sel.innerHTML = '';

    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = '— Válassz példateret —';
    sel.appendChild(placeholder);

    for (const preset of FIELD_PRESETS) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.name;
      sel.appendChild(opt);
    }

    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Egyéni beállítás';
    sel.appendChild(customOpt);
  }

  populateParticleSelect() {
    const sel = this.el.selectParticle;
    sel.innerHTML = '';

    const list = PARTICLE_PRESETS[this.unitMode] || [];
    for (const p of list) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      sel.appendChild(opt);
    }

    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Egyéni részecske';
    sel.appendChild(customOpt);
  }

  updateUnitLabels() {
    const u = UNIT_LABELS[this.unitMode];
    this.el.unitCharge.textContent = `[${u.charge}]`;
    this.el.unitMass.textContent = `[${u.mass}]`;
    this.el.unitPos.textContent = `[${u.length}]`;
    this.el.unitVel.textContent = `[${u.velocity}]`;
    this.el.unitE.textContent = `[${u.E}]`;
    this.el.unitB.textContent = `[${u.B}]`;
    this.el.unitGravity.textContent = `[${u.g}]`;
    this.el.unitDuration.textContent = `[${u.time}]`;
    this.el.unitDt.textContent = `[${u.time}]`;

    this.el.btnModeNorm.classList.toggle('active', this.unitMode === 'normalized');
    this.el.btnModeSI.classList.toggle('active', this.unitMode === 'si');
    this.el.statBetaRow.classList.toggle('hidden', this.unitMode !== 'si');
    this.el.statBetaRow.classList.toggle('hidden', this.unitMode !== 'si');
    this.el.statBeta.classList.toggle('hidden', this.unitMode !== 'si');
  }

  bindEvents() {
    // Üzemmód váltás
    this.el.btnModeNorm.addEventListener('click', () => this.setUnitMode('normalized'));
    this.el.btnModeSI.addEventListener('click', () => this.setUnitMode('si'));

    // Példatér kiválasztása -> azonnali betöltés és indítás
    this.el.selectPreset.addEventListener('change', () => {
      const id = this.el.selectPreset.value;
      if (id && id !== 'custom') {
        this.loadPreset(id, true);
      } else if (id === 'custom') {
        this.el.presetDesc.textContent = 'Saját képletekkel és kezdeti feltételekkel megadott szimuláció.';
        this.currentSingularityRadius = 0;
      } else {
        this.el.presetDesc.textContent = 'Válassz egy példateret, vagy adj meg saját paramétereket, majd kattints az „Alkalmaz & Indít” gombra.';
      }
    });

    // Példarészecske kiválasztása
    this.el.selectParticle.addEventListener('change', () => {
      const p = getParticleById(this.unitMode, this.el.selectParticle.value);
      if (p) {
        this.setParticleFields(p.charge, p.mass);
      }
    });

    // Kézi módosítás -> "Egyéni" jelölés
    const particleInputs = [this.el.selectChargeSign, this.el.inputChargeMag, this.el.inputMass];
    particleInputs.forEach((inp) => {
      inp.addEventListener('input', () => {
        this.el.selectParticle.value = 'custom';
      });
    });

    const fieldInputs = [
      this.el.inputEx, this.el.inputEy, this.el.inputEz,
      this.el.inputBx, this.el.inputBy, this.el.inputBz
    ];
    fieldInputs.forEach((inp) => {
      inp.addEventListener('input', () => {
        this.el.selectPreset.value = 'custom';
        this.el.presetDesc.textContent = 'Egyéni elektromágneses tér képletek.';
        this.currentSingularityRadius = 0;
      });
    });

    // Gravitáció kapcsoló
    this.el.checkGravity.addEventListener('change', () => {
      this.el.inputGravity.disabled = !this.el.checkGravity.checked;
    });

    // Logaritmikus idősebesség csúszka (-1.3 .. +1.0 => ~0.05x .. 10x)
    this.el.sliderSpeed.addEventListener('input', () => {
      const expVal = parseFloat(this.el.sliderSpeed.value);
      this.speedMultiplier = Math.pow(10, expVal);
      this.updateSpeedLabels();
      this.callbacks.onSpeedChange(this.getEffectiveTimeScale());
    });

    // Gombok
    this.el.btnApply.addEventListener('click', () => this.triggerApply());
    this.el.btnToggle.addEventListener('click', () => this.callbacks.onToggle());
    this.el.btnReset.addEventListener('click', () => this.callbacks.onReset());

    // Enter lenyomásával alkalmazás az input mezőkből
    const controlsContainer = document.getElementById('controls-container');
    controlsContainer.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        this.triggerApply();
      }
    });
  }

  setUnitMode(mode) {
    if (this.unitMode === mode) return;
    this.unitMode = mode;
    this.populateParticleSelect();
    this.updateUnitLabels();

    // Ha nem egyéni preset van kiválasztva, töltsük be az új mód kalibrációját
    const currentPresetId = this.el.selectPreset.value;
    if (currentPresetId && currentPresetId !== 'custom') {
      this.loadPreset(currentPresetId, true);
    } else {
      // Egyébként állítsunk be alapértelmezett részecskét az új módhoz
      const firstParticle = PARTICLE_PRESETS[this.unitMode][0];
      this.el.selectParticle.value = firstParticle.id;
      this.setParticleFields(firstParticle.charge, firstParticle.mass);
    }
  }

  setParticleFields(charge, mass) {
    if (charge < 0) {
      this.el.selectChargeSign.value = '-1';
    } else {
      this.el.selectChargeSign.value = '1';
    }
    this.el.inputChargeMag.value = formatInputNumber(Math.abs(charge));
    this.el.inputMass.value = formatInputNumber(mass);
  }


  initEmptyState() {
    this.el.selectPreset.value = '';
    this.el.presetDesc.textContent = 'Válassz egy példateret, vagy adj meg saját paramétereket, majd kattints az „Alkalmaz & Indít” gombra.';

    const firstParticle = PARTICLE_PRESETS[this.unitMode][0];
    this.el.selectParticle.value = firstParticle.id;
    this.setParticleFields(firstParticle.charge, firstParticle.mass);

    this.el.inputX0.value = '0';
    this.el.inputY0.value = '0';
    this.el.inputZ0.value = '0';
    this.el.inputVx0.value = '0';
    this.el.inputVy0.value = '0';
    this.el.inputVz0.value = '0';

    this.el.inputEx.value = '0';
    this.el.inputEy.value = '0';
    this.el.inputEz.value = '0';
    this.el.inputBx.value = '0';
    this.el.inputBy.value = '0';
    this.el.inputBz.value = '0';

    this.el.checkGravity.checked = false;
    this.el.inputGravity.disabled = true;
    this.el.inputGravity.value = formatInputNumber(PHYSICS_CONSTANTS.g);

    this.el.inputDuration.value = '20';
    this.el.inputDt.value = '0.005';
    this.baseTimeScale = 1.0;
    this.currentSingularityRadius = 0;

    this.el.sliderSpeed.value = '0';
    this.speedMultiplier = 1.0;
    this.updateSpeedLabels();
    this.setPlayButtonState('idle');
  }

  /**
   * Példatér betöltése az űrlapba (és opcionálisan azonnali alkalmazás).
   */
  loadPreset(presetId, autoApply = true) {
    const preset = getPresetById(presetId);
    if (!preset) return;

    const cfg = preset[this.unitMode];
    this.el.selectPreset.value = presetId;
    this.el.presetDesc.textContent = preset.description;

    // Részecske
    const p = getParticleById(this.unitMode, cfg.particleId) || PARTICLE_PRESETS[this.unitMode][0];
    this.el.selectParticle.value = p.id;
    this.setParticleFields(p.charge, p.mass);

    // Kezdeti pozíció és sebesség
    this.el.inputX0.value = formatInputNumber(cfg.r0.x);
    this.el.inputY0.value = formatInputNumber(cfg.r0.y);
    this.el.inputZ0.value = formatInputNumber(cfg.r0.z);

    this.el.inputVx0.value = formatInputNumber(cfg.v0.x);
    this.el.inputVy0.value = formatInputNumber(cfg.v0.y);
    this.el.inputVz0.value = formatInputNumber(cfg.v0.z);

    // Terek
    this.el.inputEx.value = cfg.fields.Ex;
    this.el.inputEy.value = cfg.fields.Ey;
    this.el.inputEz.value = cfg.fields.Ez;
    this.el.inputBx.value = cfg.fields.Bx;
    this.el.inputBy.value = cfg.fields.By;
    this.el.inputBz.value = cfg.fields.Bz;

    // Gravitáció
    this.el.checkGravity.checked = cfg.gravityEnabled;
    this.el.inputGravity.disabled = !cfg.gravityEnabled;
    this.el.inputGravity.value = formatInputNumber(PHYSICS_CONSTANTS.g);

    // Időparaméterek
    this.el.inputDuration.value = formatInputNumber(cfg.duration);
    this.el.inputDt.value = formatInputNumber(cfg.dt);
    this.baseTimeScale = cfg.baseTimeScale;
    this.currentSingularityRadius = cfg.singularityRadius || 0;

    // Sebesség-csúszka vissza 1.0x-re
    this.el.sliderSpeed.value = '0';
    this.speedMultiplier = 1.0;
    this.updateSpeedLabels();

    if (autoApply) {
      this.triggerApply();
    }
  }

  getEffectiveTimeScale() {
    return this.baseTimeScale * this.speedMultiplier;
  }

  updateSpeedLabels() {
    const multText = this.speedMultiplier < 1
      ? `${this.speedMultiplier.toFixed(2)}×`
      : `${this.speedMultiplier.toFixed(1)}×`;
    this.el.labelSpeed.textContent = multText;

    const u = UNIT_LABELS[this.unitMode].time;
    this.el.labelTimescaleActual.textContent = `${formatDisplayNumber(this.getEffectiveTimeScale(), 2)} ${u}/s`;
  }

  /**
   * Kiolvassa és validálja az űrlap összes értékét.
   */
  readFormState() {
    const sign = Number(this.el.selectChargeSign.value);
    const chargeMag = parseSciNumber(this.el.inputChargeMag.value, 'Töltés nagysága');
    if (chargeMag < 0) {
      throw new Error('A töltés nagysága nem lehet negatív (az előjelet a mellette lévő választóval add meg).');
    }
    const charge = sign * chargeMag;

    const mass = parseSciNumber(this.el.inputMass.value, 'Tömeg');
    if (mass <= 0) {
      throw new Error('A tömegnek pozitívnak kell lennie.');
    }

    const r0 = {
      x: parseSciNumber(this.el.inputX0.value, 'x₀'),
      y: parseSciNumber(this.el.inputY0.value, 'y₀'),
      z: parseSciNumber(this.el.inputZ0.value, 'z₀')
    };

    const v0 = {
      x: parseSciNumber(this.el.inputVx0.value, 'vx₀'),
      y: parseSciNumber(this.el.inputVy0.value, 'vy₀'),
      z: parseSciNumber(this.el.inputVz0.value, 'vz₀')
    };

    const duration = parseSciNumber(this.el.inputDuration.value, 'Időtartam');
    const dt = parseSciNumber(this.el.inputDt.value, 'Időlépés (dt)');
    if (duration <= 0 || dt <= 0) {
      throw new Error('Az időtartamnak és az időlépésnek (dt) pozitívnak kell lennie.');
    }
    if (dt > duration) {
      throw new Error('Az időlépés (dt) nem lehet nagyobb a teljes szimulációs időtartamnál.');
    }

    const gravityEnabled = this.el.checkGravity.checked;
    const gravityValue = parseSciNumber(this.el.inputGravity.value, 'Gravitáció (g)');

    // Ha egyéni időtartamhoz igazodunk, tartsuk észszerű arányban az alap időskálát
    if (!this.el.selectPreset.value || this.el.selectPreset.value === 'custom') {
      this.baseTimeScale = duration / 10;
      this.updateSpeedLabels();
    }

    return {
      fields: {
        Ex: this.el.inputEx.value,
        Ey: this.el.inputEy.value,
        Ez: this.el.inputEz.value,
        Bx: this.el.inputBx.value,
        By: this.el.inputBy.value,
        Bz: this.el.inputBz.value
      },
      physicsConfig: {
        unitMode: this.unitMode,
        charge,
        mass,
        gravityEnabled,
        gravityValue,
        r0,
        v0,
        duration,
        dt,
        timeScale: this.getEffectiveTimeScale(),
        singularityRadius: this.currentSingularityRadius
      }
    };
  }

  triggerApply() {
    this.clearFormError();
    try {
      const payload = this.readFormState();
      this.callbacks.onApply(payload);
    } catch (err) {
      this.showFormError(err.message);
    }
  }

  showFormError(msg) {
  this.el.formErrorBox.textContent = msg;
  this.el.formErrorBox.classList.remove('hidden');

  // Ha valamelyik térkomponensben (Ex..Bz) van a hiba, jelöljük meg a mezőt
  const match = msg.match(/\b(Ex|Ey|Ez|Bx|By|Bz)\b/);
  if (match) {
    const inputEl = this.el[`input${match[1]}`];
    if (inputEl) inputEl.classList.add('input-error');
  }
}

clearFormError() {
  this.el.formErrorBox.textContent = '';
  this.el.formErrorBox.classList.add('hidden');
  for (const key of ['Ex', 'Ey', 'Ez', 'Bx', 'By', 'Bz']) {
    this.el[`input${key}`].classList.remove('input-error');
  }
}

  setPlayButtonState(status) {
    if (status === 'running') {
      this.el.btnToggle.textContent = 'Szünet';
    } else if (status === 'paused' || status === 'ready' || status == 'idle') {
      this.el.btnToggle.textContent = 'Indítás';
    } else {
      this.el.btnToggle.textContent = 'Újra';
    }
  }

  updateTelemetry(physics) {
    if (physics.status === 'idle') {
        this.el.statStatus.textContent = STATUS_LABELS.idle;
        this.el.statT.textContent = '–';
        this.el.statPos.textContent = '–';
        this.el.statVel.textContent = '–';
        if (physics.config.unitMode === 'si') this.el.statBeta.textContent = '–';
        this.el.statE.textContent = '–';
        this.el.statB.textContent = '–';
        this.el.warningBox.classList.add('hidden');
        this.setPlayButtonState('idle');
        return;
    }

    const u = UNIT_LABELS[physics.config.unitMode];
    this.el.statStatus.textContent = STATUS_LABELS[physics.status] || physics.status;
    this.el.statT.textContent = `${formatDisplayNumber(physics.t)} / ${formatDisplayNumber(physics.config.duration)} ${u.time}`;
    this.el.statPos.textContent = `${formatDisplayNumber(physics.pos.x, 2)}, ${formatDisplayNumber(physics.pos.y, 2)}, ${formatDisplayNumber(physics.pos.z, 2)}`;

    const speed = Math.hypot(physics.vel.x, physics.vel.y, physics.vel.z);
    this.el.statVel.textContent = `${formatDisplayNumber(speed)} ${u.velocity}`;

    if (physics.config.unitMode === 'si') {
      this.el.statBeta.textContent = `${(physics.beta * 100).toFixed(2)}% c`;
    }

    const eMag = Math.hypot(physics.E.x, physics.E.y, physics.E.z);
    const bMag = Math.hypot(physics.B.x, physics.B.y, physics.B.z);
    this.el.statE.textContent = `${formatDisplayNumber(eMag)} ${u.E}`;
    this.el.statB.textContent = `${formatDisplayNumber(bMag)} ${u.B}`;

    if (physics.warning) {
      this.el.warningBox.textContent = physics.warning;
      this.el.warningBox.classList.remove('hidden');
      this.el.warningBox.classList.toggle('danger', physics.status.startsWith('stopped_'));
    } else {
      this.el.warningBox.classList.add('hidden');
    }

    this.setPlayButtonState(physics.status);
  }
}