/**
 * scene3d.js
 * Three.js 3D vizualizáció: Z-felfelé koordináta-rendszer, pálya,
 * pillanatnyi v/F vektorok, 3D E/B vektormező-rács, követő kamera és nézetigazítás.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

// Fizikai koordináta-rendszer: Z tengely mutat felfelé
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

export class Scene3D {
  constructor(container, options = {}) {
    this.container = container;
    this.onFollowChange = options.onFollowChange || null;

    // 1. Színtér
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d1117);

    // 2. Kamera (Z felfelé)
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(50, width / height, 0.01, 5000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(10, -12, 8);

    // 3. Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    // 4. OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.target.set(0, 0, 0);

    // 5. Fények
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.65));
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
    dirLight.position.set(10, -10, 18);
    this.scene.add(dirLight);

    // 6. XY-sík rács (z = 0) és X, Y, Z tengelyek
    this.buildReferenceGridAndAxes();

    // 7. Részecske (gömb)
    const sphereGeo = new THREE.SphereGeometry(0.22, 24, 24);
    const sphereMat = new THREE.MeshStandardMaterial({
      color: 0xff5555,
      emissive: 0x551111,
      roughness: 0.3,
      metalness: 0.2
    });
    this.particleMesh = new THREE.Mesh(sphereGeo, sphereMat);
    this.scene.add(this.particleMesh);
    this.particleMesh.visible = false;

    // 8. Pálya (vastag WebGL vonal – LineSegments2)
    this.maxTrailPoints = 25000;
    this.trailPositions = new Float32Array(this.maxTrailPoints * 3);
    this.trailCount = 0;

    const trailGeo = new LineSegmentsGeometry();
    trailGeo.setPositions(new Float32Array(this.maxTrailPoints * 6));
    trailGeo.instanceCount = 0;
    this.trailInstanceBuffer = trailGeo.attributes.instanceStart.data;

    this.trailMaterial = new LineMaterial({
      color: 0x58a6ff,
      linewidth: 3.5, // pixelvastagság (igény szerint 2.5 .. 5 között állítható)
      worldUnits: false,
      resolution: new THREE.Vector2(width, height)
    });

    this.trailLine = new LineSegments2(trailGeo, this.trailMaterial);
    this.trailLine.frustumCulled = false;
    this.scene.add(this.trailLine);

    // 9. Pillanatnyi v és F vektorok a részecskén
    this.vectorsGroup = new THREE.Group();
    this.velArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x3fb950, 0.32, 0.18);
    this.forceArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xf778ba, 0.32, 0.18);
    this.velArrow.visible = false;
    this.forceArrow.visible = false;
    this.vectorsGroup.add(this.velArrow, this.forceArrow);
    this.scene.add(this.vectorsGroup);

    this.vRefScale = 0;
    this.fRefScale = 0;

    // 10. 3D E és B vektormező-rács (5x5x5 = 125 pont)
    this.showEGrid = false;
    this.showBGrid = false;
    this.lastGridUpdateMs = 0;
    this.gridPoints = [];
    this.eArrows = [];
    this.bArrows = [];
    this.eGridGroup = new THREE.Group();
    this.bGridGroup = new THREE.Group();
    this.eGridGroup.visible = false;
    this.bGridGroup.visible = false;
    this.gridResolution = 5;   // 5x5x5 pont
    this.gridHalfExtent = 6;   // [-6, +6] tartomány minden tengelyen
    this.gridStep = 3;         // rácsosztás távolsága
    this.buildVectorFieldGrids();
    this.scene.add(this.eGridGroup, this.bGridGroup);
    this.eGridRefMag = 0;
    this.bGridRefMag = 0;
    this.gridScaleDirty = true;

    // 11. Kamera követés állapota
    this.followParticle = false;
    this.lastParticlePos = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();

    // Méretezés figyelése
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    // Gyors kamera-visszaállítás: dupla kattintás vagy 'R' billentyű
    this.renderer.domElement.addEventListener('dblclick', () => this.resetCamera());
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'r' || e.key === 'R') {
        this.resetCamera();
      }
    });
  }

  buildReferenceGridAndAxes() {
    const grid = new THREE.GridHelper(20, 20, 0x3b4452, 0x1f252e);
    grid.rotation.x = Math.PI / 2;
    this.scene.add(grid);

    const axisLength = 6;
    this.scene.add(new THREE.AxesHelper(axisLength));

    this.scene.add(this.createAxisLabel('X', '#ff6b6b', new THREE.Vector3(axisLength + 0.5, 0, 0)));
    this.scene.add(this.createAxisLabel('Y', '#51cf66', new THREE.Vector3(0, axisLength + 0.5, 0)));
    this.scene.add(this.createAxisLabel('Z', '#4dabf7', new THREE.Vector3(0, 0, axisLength + 0.5)));
  }

  createAxisLabel(text, color, position) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, 32, 32);

    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ map: texture, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.position.copy(position);
    sprite.scale.set(0.9, 0.9, 1);
    return sprite;
  }

  /**
   * Előre létrehozza az 5x5x5-ös 3D rács nyilait az E (sárga) és B (cián) terekhez.
   */
 disposeArrowGroup(group, arrows) {
    for (const arrow of arrows) {
      group.remove(arrow);
      arrow.line.geometry.dispose();
      arrow.line.material.dispose();
      arrow.cone.geometry.dispose();
      arrow.cone.material.dispose();
    }
  }

  /**
   * Létrehozza vagy újraépíti az N×N×N-es 3D rács nyilait az E (sárga) és B (cián) terekhez.
   */
  buildVectorFieldGrids() {
    this.disposeArrowGroup(this.eGridGroup, this.eArrows);
    this.disposeArrowGroup(this.bGridGroup, this.bArrows);
    this.gridPoints = [];
    this.eArrows = [];
    this.bArrows = [];

    const n = this.gridResolution;
    const half = this.gridHalfExtent;
    const step = (2 * half) / (n - 1);
    this.gridStep = step;

    const coords = [];
    for (let i = 0; i < n; i++) {
      coords.push(-half + i * step);
    }

    const defaultDir = new THREE.Vector3(0, 0, 1);

    for (const x of coords) {
      for (const y of coords) {
        for (const z of coords) {
          const origin = new THREE.Vector3(x, y, z);
          this.gridPoints.push({ x, y, z });

          const eArrow = new THREE.ArrowHelper(defaultDir, origin, 1, 0xf0b429, 0.28, 0.16);
          eArrow.visible = false;
          this.eArrows.push(eArrow);
          this.eGridGroup.add(eArrow);

          const bArrow = new THREE.ArrowHelper(defaultDir, origin, 1, 0x39c5cf, 0.28, 0.16);
          bArrow.visible = false;
          this.bArrows.push(bArrow);
          this.bGridGroup.add(bArrow);
        }
      }
    }
  }

  /**
   * Rácssűrűség (N×N×N) módosítása élőben.
   */
  setFieldGridResolution(resolution) {
    const next = Math.max(2, Math.min(11, Math.round(resolution)));
    if (next === this.gridResolution) return;
    this.gridResolution = next;
    this.buildVectorFieldGrids();
  }
  /**
   * Töltés színének beállítása az előjel alapján.
   */
  setChargeSign(charge) {
    const mat = this.particleMesh.material;
    if (charge > 0) {
      mat.color.setHex(0xff5555);
      mat.emissive.setHex(0x551111);
    } else if (charge < 0) {
      mat.color.setHex(0x4dabf7);
      mat.emissive.setHex(0x112d55);
    } else {
      mat.color.setHex(0xadb5bd);
      mat.emissive.setHex(0x222222);
    }
  }

  setVectorsVisible(visible) {
    this.vectorsGroup.visible = visible;
  }

  setFieldGridVisibility(type, visible) {
    if (type === 'E') {
      this.showEGrid = visible;
      this.eGridGroup.visible = visible;
    } else if (type === 'B') {
      this.showBGrid = visible;
      this.bGridGroup.visible = visible;
    }
  }

  setFollowParticle(enabled, notify = false) {
    const prev = this.followParticle;
    this.followParticle = enabled;

    // Bekapcsoláskor a kamera célpontját a részecskére ugratjuk (a nézeti szög megtartásával)
    if (enabled && !prev) {
      const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
      this.controls.target.copy(this.particleMesh.position);
      this.camera.position.copy(this.particleMesh.position).add(offset);
      this.controls.update();
    }

    if (notify && prev !== enabled && this.onFollowChange) {
      this.onFollowChange(enabled);
    }
  }

/**
   * Kiüríti a 3D nézetet (csak a koordinátarendszer és a rács marad).
   */
  clear() {
    this.particleMesh.visible = false;
    this.velArrow.visible = false;
    this.forceArrow.visible = false;
    this.trailCount = 0;
    this.trailLine.geometry.instanceCount = 0;
    this.vRefScale = 0;
    this.fRefScale = 0;
  }

  /**
   * Pálya törlése és részecske áthelyezése a kezdőpontba.
   */
  resetTrail(pos, vel = null, force = null) {
    this.particleMesh.visible = true;
    this.trailCount = 0;
    this.trailLine.geometry.instanceCount = 0;
    this.vRefScale = 0;
    this.fRefScale = 0;

    this.lastParticlePos.set(pos.x, pos.y, pos.z);
    if (this.followParticle) {
      const offset = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
      this.controls.target.set(pos.x, pos.y, pos.z);
      this.camera.position.set(pos.x, pos.y, pos.z).add(offset);
      this.controls.update();
    }

    this.updateParticle(pos, vel, force);
  }

  /**
   * Részecske pozíciójának, pályájának, v/F vektorainak és követő kamerájának frissítése.
   */
  updateParticle(pos, vel = null, force = null) {
    const dx = pos.x - this.lastParticlePos.x;
    const dy = pos.y - this.lastParticlePos.y;
    const dz = pos.z - this.lastParticlePos.z;

    this.particleMesh.position.set(pos.x, pos.y, pos.z);

    if (this.followParticle && (dx !== 0 || dy !== 0 || dz !== 0)) {
      this.controls.target.x += dx;
      this.controls.target.y += dy;
      this.controls.target.z += dz;
      this.camera.position.x += dx;
      this.camera.position.y += dy;
      this.camera.position.z += dz;
    }

    this.lastParticlePos.set(pos.x, pos.y, pos.z);

    // Pályapont hozzáfűzése
    if (this.trailCount < this.maxTrailPoints) {
      const i = this.trailCount * 3;
      this.trailPositions[i] = pos.x;
      this.trailPositions[i + 1] = pos.y;
      this.trailPositions[i + 2] = pos.z;

      if (this.trailCount > 0) {
        const prevIdx = (this.trailCount - 1) * 3;
        const segIdx = (this.trailCount - 1) * 6;
        const arr = this.trailInstanceBuffer.array;
        arr[segIdx] = this.trailPositions[prevIdx];
        arr[segIdx + 1] = this.trailPositions[prevIdx + 1];
        arr[segIdx + 2] = this.trailPositions[prevIdx + 2];
        arr[segIdx + 3] = pos.x;
        arr[segIdx + 4] = pos.y;
        arr[segIdx + 5] = pos.z;

        this.trailInstanceBuffer.needsUpdate = true;
        this.trailLine.geometry.instanceCount = this.trailCount;
      }

      this.trailCount++;
    }

    // Pillanatnyi sebesség- és erővektor frissítése
    if (vel) {
      this.vRefScale = this.updateSingleParticleArrow(this.velArrow, pos, vel, this.vRefScale);
    }
    if (force) {
      this.fRefScale = this.updateSingleParticleArrow(this.forceArrow, pos, force, this.fRefScale);
    }
  }

  /**
   * Egyetlen részecske-vektor (v vagy F) frissítése adaptív skálázással
   * (Normalizált és SI módban egyaránt jól olvasható).
   */
  updateSingleParticleArrow(arrow, pos, vec, currentRef) {
    const mag = Math.hypot(vec.x, vec.y, vec.z);
    if (!Number.isFinite(mag) || mag <= 1e-35) {
      arrow.visible = false;
      return currentRef;
    }

    const nextRef = mag > currentRef ? mag : currentRef;
    const rel = nextRef > 0 ? mag / nextRef : 1;
    if (rel < 1e-4) {
      arrow.visible = false;
      return nextRef;
    }

    const len = Math.max(0.45, Math.min(2.4, rel * 2.3));
    const headLen = Math.min(0.38, len * 0.35);
    const headWid = headLen * 0.55;

    this._tmpDir.set(vec.x / mag, vec.y / mag, vec.z / mag);
    arrow.position.set(pos.x, pos.y, pos.z);
    arrow.setDirection(this._tmpDir);
    arrow.setLength(len, headLen, headWid);
    arrow.visible = true;

    return nextRef;
  }

/**
   * Jelzi, hogy a terek megváltoztak, ezért újra kell mérni a csúcsérték-referenciát.
   */
  invalidateFieldGridScale() {
    this.eGridRefMag = 0;
    this.bGridRefMag = 0;
    this.gridScaleDirty = true;
  }

  /**
   * A teljes szimulációs időtartam mentén mintavételezi a mezőt,
   * hogy időben változó tereknél (pl. cos(ωt), exp(-t)) a csúcshoz képest változzon a nyilak hossza.
   */
  calibrateFieldGridScale(fieldEvaluator, duration) {
    const h = this.gridHalfExtent;
    const halfH = h * 0.5;
    const samplePts = [];

    // 27 külső/tengely pont + 8 belső pont (összesen 35 reprezentatív pont)
    for (const x of [-h, 0, h]) {
      for (const y of [-h, 0, h]) {
        for (const z of [-h, 0, h]) {
          samplePts.push({ x, y, z });
        }
      }
    }
    for (const x of [-halfH, halfH]) {
      for (const y of [-halfH, halfH]) {
        for (const z of [-halfH, halfH]) {
          samplePts.push({ x, y, z });
        }
      }
    }

    const timeSamples = duration > 0 ? 12 : 0;
    let maxERef = 0;
    let maxBRef = 0;

    for (let k = 0; k <= timeSamples; k++) {
      const tSample = timeSamples > 0 ? (k / timeSamples) * duration : 0;
      const eMags = [];
      const bMags = [];

      for (const pt of samplePts) {
        let res;
        try {
          res = fieldEvaluator.evaluate(pt.x, pt.y, pt.z, tSample);
        } catch {
          continue;
        }
        const eMag = Math.hypot(res.E.x, res.E.y, res.E.z);
        const bMag = Math.hypot(res.B.x, res.B.y, res.B.z);
        if (Number.isFinite(eMag) && eMag > 1e-35) eMags.push(eMag);
        if (Number.isFinite(bMag) && bMag > 1e-35) bMags.push(bMag);
      }

      if (eMags.length > 0) {
        eMags.sort((a, b) => a - b);
        const p75 = eMags[Math.floor(eMags.length * 0.75)] || eMags[eMags.length - 1];
        if (p75 > maxERef) maxERef = p75;
      }
      if (bMags.length > 0) {
        bMags.sort((a, b) => a - b);
        const p75 = bMags[Math.floor(bMags.length * 0.75)] || bMags[bMags.length - 1];
        if (p75 > maxBRef) maxBRef = p75;
      }
    }

    this.eGridRefMag = maxERef;
    this.bGridRefMag = maxBRef;
    this.gridScaleDirty = false;
  }

  /**
   * Frissíti a látható 3D E és/vagy B vektormező-rácsot.
   */
  updateFieldGrids(fieldEvaluator, t, force = false, duration = 0) {
    if (!this.showEGrid && !this.showBGrid) return;

    if (this.gridScaleDirty) {
      this.calibrateFieldGridScale(fieldEvaluator, duration);
    }

    const now = performance.now();
    const minInterval = this.gridPoints.length > 250 ? 120 : 50;
    if (!force && (now - this.lastGridUpdateMs) < minInterval) return;
    this.lastGridUpdateMs = now;

    const eSamples = this.showEGrid ? new Array(this.gridPoints.length) : null;
    const bSamples = this.showBGrid ? new Array(this.gridPoints.length) : null;
    const eMags = [];
    const bMags = [];

    for (let i = 0; i < this.gridPoints.length; i++) {
      const pt = this.gridPoints[i];
      let res;
      try {
        res = fieldEvaluator.evaluate(pt.x, pt.y, pt.z, t);
      } catch {
        continue;
      }

      if (eSamples) {
        const { x, y, z } = res.E;
        const mag = Math.hypot(x, y, z);
        if (Number.isFinite(mag) && mag > 1e-35) {
          eSamples[i] = { x, y, z, mag };
          eMags.push(mag);
        }
      }

      if (bSamples) {
        const { x, y, z } = res.B;
        const mag = Math.hypot(x, y, z);
        if (Number.isFinite(mag) && mag > 1e-35) {
          bSamples[i] = { x, y, z, mag };
          bMags.push(mag);
        }
      }
    }

    if (eSamples) this.applySamplesToArrows(this.eArrows, eSamples, eMags, 'E');
    if (bSamples) this.applySamplesToArrows(this.bArrows, bSamples, bMags, 'B');
    if (eSamples && bSamples) this.separateOverlappingArrows(eSamples, bSamples);
  }

  /**
   * Hossz- és irányszámítás az időben megőrzött csúcsreferenciához képest.
   */
  applySamplesToArrows(arrows, samples, mags, type) {
    let refMag = type === 'E' ? this.eGridRefMag : this.bGridRefMag;

    // Ha az aktuális pillanat erősebb a korábbi csúcsnál, frissítjük a referenciát
    if (mags.length > 0) {
      mags.sort((a, b) => a - b);
      const instantRef = mags[Math.floor(mags.length * 0.75)] || mags[mags.length - 1];
      if (instantRef > refMag) {
        refMag = instantRef;
        if (type === 'E') this.eGridRefMag = refMag;
        else this.bGridRefMag = refMag;
      }
    }

    if (refMag <= 0) {
      for (const arrow of arrows) arrow.visible = false;
      return;
    }

    const maxLen = Math.min(3.4, this.gridStep * 0.72);
    const minVisibleLen = maxLen * 0.03;

    for (let i = 0; i < arrows.length; i++) {
      const s = samples[i];
      const arrow = arrows[i];

      if (!s) {
        arrow.visible = false;
        continue;
      }

      // Nullától induló, nagy terek felé finoman telítődő hosszfüggvény
      const u = s.mag / refMag;
      const len = maxLen * Math.tanh(1.1 * u);

      if (len < minVisibleLen) {
        arrow.visible = false;
        continue;
      }

      const headLen = Math.min(0.32, len * 0.38);
      const headWid = headLen * 0.55;

      // Alapértelmezett pontos rácspont visszaállítása
      const pt = this.gridPoints[i];
      arrow.position.set(pt.x, pt.y, pt.z);

      this._tmpDir.set(s.x / s.mag, s.y / s.mag, s.z / s.mag);
      arrow.setDirection(this._tmpDir);
      arrow.setLength(len, headLen, headWid);
      arrow.visible = true;
    }
  }

  separateOverlappingArrows(eSamples, bSamples) {
    const offset = Math.min(0.13, this.gridStep * 0.075);

    for (let i = 0; i < this.gridPoints.length; i++) {
      const eArrow = this.eArrows[i];
      const bArrow = this.bArrows[i];
      if (!eArrow.visible || !bArrow.visible) continue;

      const e = eSamples[i];
      const b = bSamples[i];
      if (!e || !b) continue;

      const ex = e.x / e.mag, ey = e.y / e.mag, ez = e.z / e.mag;
      const bx = b.x / b.mag, by = b.y / b.mag, bz = b.z / b.mag;

      // Skaláris szorzat: csak akkor fedik egymást, ha azonos irányba mutatnak
      const dot = ex * bx + ey * by + ez * bz;
      if (dot <= 0.985) continue;

      // A vektorra merőleges egységvektor meghatározása
      let px, py, pz;
      if (Math.abs(ez) < 0.9) {
        // eHat × (0, 0, 1)
        px = ey;
        py = -ex;
        pz = 0;
      } else {
        // (0, 1, 0) × eHat (pl. Z-irányú tereknél X-irányban választja szét őket)
        px = ez;
        py = 0;
        pz = -ex;
      }

      const pLen = Math.hypot(px, py, pz);
      px = (px / pLen) * offset;
      py = (py / pLen) * offset;
      pz = (pz / pLen) * offset;

      const pt = this.gridPoints[i];
      eArrow.position.set(pt.x + px, pt.y + py, pt.z + pz);
      bArrow.position.set(pt.x - px, pt.y - py, pt.z - pz);
    }
  }

  /**
   * A teljes eddigi pályát középre igazítja és befogja a kamera látómezejébe.
   */
  fitTrailToView() {
    this.setFollowParticle(false, true);

    if (this.trailCount < 2) {
        if (!this.particleMesh.visible) {
        this.resetCamera();
        return;
        }
        const p = this.particleMesh.position;
        this.controls.target.copy(p);
        this.camera.position.set(p.x + 8, p.y - 10, p.z + 6);
        this.controls.update();
        return;
    }

    const box = new THREE.Box3();
    const tmp = new THREE.Vector3();
    for (let i = 0; i < this.trailCount; i++) {
      const idx = i * 3;
      tmp.set(this.trailPositions[idx], this.trailPositions[idx + 1], this.trailPositions[idx + 2]);
      box.expandByPoint(tmp);
    }

    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);

    const viewDir = new THREE.Vector3().subVectors(this.camera.position, this.controls.target);
    if (viewDir.lengthSq() < 1e-6) {
      viewDir.set(1, -1.2, 0.8);
    }
    viewDir.normalize();

    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const minDist = (sphere.radius / Math.sin(fovRad / 2)) * 1.25;
    const dist = Math.max(minDist, 4.5);

    if (dist * 4 > this.camera.far) {
      this.camera.far = dist * 8;
      this.camera.updateProjectionMatrix();
    }

    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).addScaledVector(viewDir, dist);
    this.controls.update();
  }

  /**
   * Visszaállítja a kamerát és a forgatás középpontját az origóra.
   */
  resetCamera() {
    this.setFollowParticle(false, true);
    this.camera.position.set(10, -12, 8);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  handleResize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width === 0 || height === 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.trailMaterial.resolution.set(width, height);
  }

  render() {
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}