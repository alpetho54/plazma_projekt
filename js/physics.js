/**
 * physics.js
 * Töltött részecske mozgásának integrálása elektromágneses és gravitációs térben.
 * Integrátor: Szinkronizált Drift-Kick-Drift Boris-algoritmus.
 */

export const PHYSICS_CONSTANTS = {
  c: 299792458,              // Fénysebesség [m/s]
  g: 9.80665,                // Gravitációs gyorsulás [m/s^2]
  e: 1.602176634e-19,        // Elemi töltés [C]
  m_e: 9.1093837015e-31,     // Elektron tömege [kg]
  m_p: 1.67262192369e-27     // Proton tömege [kg]
};

export class PhysicsEngine {
  /**
   * @param {import('./fieldParser.js').FieldEvaluator} fieldEvaluator
   */
  constructor(fieldEvaluator) {
    this.fieldEvaluator = fieldEvaluator;

    // Alap konfiguráció
    this.config = {
      unitMode: 'normalized', // 'normalized' | 'si'
      charge: 1,
      mass: 1,
      gravityEnabled: false,
      gravityValue: PHYSICS_CONSTANTS.g,
      r0: { x: 0, y: 0, z: 0 },
      v0: { x: 2, y: 0, z: 0.5 },
      duration: 20,           // Szimuláció teljes időtartama
      dt: 0.005,              // Fizikai integrálási időlépés
      timeScale: 1.0,         // Lejátszási sebesség szorzó
      singularityRadius: 0,   // Opcionális elnyelő mag sugara az origóban (pl. ponttöltésnél)
      maxHistoryPoints: 4000
    };

    this.reset();
  }

  /**
   * Paraméterek frissítése és szimuláció alaphelyzetbe állítása.
   */
  configure(partialConfig) {
    this.config = {
      ...this.config,
      ...partialConfig,
      r0: partialConfig.r0 ? { ...partialConfig.r0 } : { ...this.config.r0 },
      v0: partialConfig.v0 ? { ...partialConfig.v0 } : { ...this.config.v0 }
    };

    if (!(this.config.mass > 0)) {
      throw new Error('A tömegnek pozitív számnak kell lennie.');
    }
    if (!(this.config.dt > 0)) {
      throw new Error('Az időlépésnek (dt) pozitívnak kell lennie.');
    }
    if (!(this.config.duration > 0)) {
      throw new Error('A szimulációs időtartamnak pozitívnak kell lennie.');
    }

    // SI módban kezdősebesség ellenőrzés
    if (this.config.unitMode === 'si') {
      const v0Mag = Math.hypot(this.config.v0.x, this.config.v0.y, this.config.v0.z);
      if (v0Mag >= 0.8 * PHYSICS_CONSTANTS.c) {
        throw new Error('A kezdeti sebesség eléri vagy meghaladja a 0.8c határt (erősen relativisztikus tartomány).');
      }
    }

    this.reset();
  }

  /**
   * Visszaállítja a részecskét a kezdeti állapotba.
   */
  reset() {
    this.t = 0;
    this.pos = { ...this.config.r0 };
    this.vel = { ...this.config.v0 };
    this.status = 'ready'; // 'ready' | 'running' | 'paused' | 'finished' | 'stopped_relativistic' | 'stopped_singularity' | 'stopped_error'
    this.warning = null;
    this.beta = 0;

    // Kezdeti terek és erő kiértékelése
    const { E, B } = this.fieldEvaluator.evaluate(this.pos.x, this.pos.y, this.pos.z, this.t);
    this.E = E;
    this.B = B;
    this.force = this.computeLorentzForce(this.vel, E, B);
    this.checkRelativistic();

    // Történeti adatok a grafikonokhoz és a pályához
    this.history = [];
    this.lastRecordTime = -Infinity;
    this.recordInterval = this.config.duration / this.config.maxHistoryPoints;
    this.recordSample(true);
  }

  /**
   * Pillanatnyi erővektor számítása (F = q(E + v x B) + m*g)
   */
  computeLorentzForce(v, E, B) {
    const q = this.config.charge;
    const m = this.config.mass;
    const gz = this.config.gravityEnabled ? -this.config.gravityValue : 0;

    const vxB_x = v.y * B.z - v.z * B.y;
    const vxB_y = v.z * B.x - v.x * B.z;
    const vxB_z = v.x * B.y - v.y * B.x;

    return {
      x: q * (E.x + vxB_x),
      y: q * (E.y + vxB_y),
      z: q * (E.z + vxB_z) + m * gz
    };
  }

  /**
   * Egyetlen fizikai lépés a szinkronizált Boris-algoritmussal.
   * @param {number} dt
   * @returns {boolean} true, ha folytatható a szimuláció
   */
  stepSingle(dt) {
    const qOverM = this.config.charge / this.config.mass;
    const gz = this.config.gravityEnabled ? -this.config.gravityValue : 0;
    const halfDt = 0.5 * dt;

    // 1. Fél pozíciólépés (drift) a téridő-középpontba
    const rxMid = this.pos.x + halfDt * this.vel.x;
    const ryMid = this.pos.y + halfDt * this.vel.y;
    const rzMid = this.pos.z + halfDt * this.vel.z;
    const tMid = this.t + halfDt;

    // Szingularitás-mag ellenőrzése (pl. origóban lévő ponttöltésnél)
    if (this.config.singularityRadius > 0) {
      const rMid = Math.hypot(rxMid, ryMid, rzMid);
      if (rMid < this.config.singularityRadius) {
        this.status = 'stopped_singularity';
        this.warning = 'A töltés elérte az origó körüli szingularitási zónát (r → 0), a szimuláció leállt.';
        return false;
      }
    }

    // 2. E és B kiértékelése a középpontban
    let fields;
    try {
      fields = this.fieldEvaluator.evaluate(rxMid, ryMid, rzMid, tMid);
    } catch (err) {
      this.status = 'stopped_error';
      this.warning = `Hiba a térerősség számítása közben: ${err.message}`;
      return false;
    }

    const { E, B } = fields;
    if (
      !Number.isFinite(E.x) || !Number.isFinite(E.y) || !Number.isFinite(E.z) ||
      !Number.isFinite(B.x) || !Number.isFinite(B.y) || !Number.isFinite(B.z)
    ) {
      this.status = 'stopped_singularity';
      this.warning = 'Végtelen vagy értelmezhetetlen térerősség (szingularitás) lépett fel, a szimuláció leállt.';
      return false;
    }

    // 3. Boris sebesség-frissítés
    // 3a. Első fél elektromos + gravitációs gyorsítás (v-)
    const axEff = qOverM * E.x;
    const ayEff = qOverM * E.y;
    const azEff = qOverM * E.z + gz;

    const vMinusX = this.vel.x + halfDt * axEff;
    const vMinusY = this.vel.y + halfDt * ayEff;
    const vMinusZ = this.vel.z + halfDt * azEff;

    // 3b. Mágneses forgatás (t és s vektorok)
    const factor = qOverM * halfDt;
    const tx = factor * B.x;
    const ty = factor * B.y;
    const tz = factor * B.z;

    const tSq = tx * tx + ty * ty + tz * tz;
    const sScale = 2.0 / (1.0 + tSq);
    const sx = tx * sScale;
    const sy = ty * sScale;
    const sz = tz * sScale;

    // v' = v- + (v- x t)
    const vPrimeX = vMinusX + (vMinusY * tz - vMinusZ * ty);
    const vPrimeY = vMinusY + (vMinusZ * tx - vMinusX * tz);
    const vPrimeZ = vMinusZ + (vMinusX * ty - vMinusY * tx);

    // v+ = v- + (v' x s)
    const vPlusX = vMinusX + (vPrimeY * sz - vPrimeZ * sy);
    const vPlusY = vMinusY + (vPrimeZ * sx - vPrimeX * sz);
    const vPlusZ = vMinusZ + (vPrimeX * sy - vPrimeY * sx);

    // 3c. Második fél elektromos + gravitációs gyorsítás
    const vxNew = vPlusX + halfDt * axEff;
    const vyNew = vPlusY + halfDt * ayEff;
    const vzNew = vPlusZ + halfDt * azEff;

    // 4. Második fél pozíciólépés
    const rxNew = rxMid + halfDt * vxNew;
    const ryNew = ryMid + halfDt * vyNew;
    const rzNew = rzMid + halfDt * vzNew;

    if (!Number.isFinite(rxNew) || !Number.isFinite(ryNew) || !Number.isFinite(rzNew)) {
      this.status = 'stopped_error';
      this.warning = 'Numerikus túlcsordulás történt. Csökkentsd az időlépést (dt) vagy a térerősséget.';
      return false;
    }

    this.pos.x = rxNew;
    this.pos.y = ryNew;
    this.pos.z = rzNew;
    this.vel.x = vxNew;
    this.vel.y = vyNew;
    this.vel.z = vzNew;
    this.t += dt;

    this.E = E;
    this.B = B;
    this.force = this.computeLorentzForce(this.vel, E, B);

    // Relativisztikus határ ellenőrzése
    if (!this.checkRelativistic()) {
      return false;
    }

    return true;
  }

  /**
   * Valós idejű sebességfigyelő SI módban (v/c arány).
   * @returns {boolean} false, ha átlépte a kritikus 0.8c határt
   */
  checkRelativistic() {
    if (this.config.unitMode !== 'si') {
      this.beta = 0;
      return true;
    }

    const speed = Math.hypot(this.vel.x, this.vel.y, this.vel.z);
    this.beta = speed / PHYSICS_CONSTANTS.c;

    if (this.beta >= 0.8) {
      this.status = 'stopped_relativistic';
      this.warning = `A sebesség elérte a 0.8c határt (${(this.beta * 100).toFixed(1)}% c). A klasszikus modell itt már nem érvényes, a szimuláció leállt.`;
      return false;
    }

    if (this.beta >= 0.1) {
      this.warning = `Relativisztikus tartomány (v = ${(this.beta * 100).toFixed(1)}% c > 0.1c): a klasszikus modell pontatlanná válik.`;
    } else if (this.status === 'running' || this.status === 'ready') {
      this.warning = null;
    }

    return true;
  }

  /**
   * Előrelépteti a szimulációt egy animációs képkockának megfelelő idővel,
   * automatikus sub-steppinggel a numerikus pontosság megőrzéséhez.
   * @param {number} realDeltaSec - eltelt valós idő másodpercben (pl. 0.016)
   */
  advance(realDeltaSec) {
    if (this.status !== 'running') return;

    // A valós delta korlátozása (pl. fülváltás után ne ugorjon nagyot)
    const clampedRealDt = Math.min(realDeltaSec, 0.05);
    let simAdvance = clampedRealDt * this.config.timeScale;

    // Ne lépje túl a teljes szimulációs időtartamot
    const remaining = this.config.duration - this.t;
    if (remaining <= 0) {
      this.status = 'finished';
      return;
    }
    if (simAdvance >= remaining) {
      simAdvance = remaining;
    }

    const baseDt = this.config.dt;
    let steps = Math.ceil(simAdvance / baseDt);
    const MAX_SUBSTEPS_PER_FRAME = 1500;
    if (steps > MAX_SUBSTEPS_PER_FRAME) {
      steps = MAX_SUBSTEPS_PER_FRAME;
    }
    const stepDt = simAdvance / steps;

    for (let i = 0; i < steps; i++) {
      const ok = this.stepSingle(stepDt);
      this.recordSample(!ok);
      if (!ok) return;
    }

    if (this.t >= this.config.duration - 1e-12 * this.config.duration) {
      this.t = this.config.duration;
      this.recordSample(true);
      this.status = 'finished';
    }
  }

  /**
   * Adatpont rögzítése a grafikonok és a pálya számára.
   */
  recordSample(force = false) {
    if (!force && (this.t - this.lastRecordTime) < this.recordInterval) {
      return;
    }
    this.lastRecordTime = this.t;
    const vMag = Math.hypot(this.vel.x, this.vel.y, this.vel.z);

    this.history.push({
      t: this.t,
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      vx: this.vel.x,
      vy: this.vel.y,
      vz: this.vel.z,
      v: vMag,
      Ex: this.E.x,
      Ey: this.E.y,
      Ez: this.E.z,
      Bx: this.B.x,
      By: this.B.y,
      Bz: this.B.z,
      Fx: this.force.x,
      Fy: this.force.y,
      Fz: this.force.z
    });
  }
}