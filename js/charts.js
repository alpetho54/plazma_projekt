/**
 * charts.js
 * Interaktív Plotly.js grafikon-modul:
 *  1. Részecske pályája, sebessége, átélt terei és energiája (idősor / fázisgrafikon)
 *  2. Térerősség-metszetek tetszőleges koordináta (x, y, z) vagy idő (t) mentén
 */

import { UNIT_LABELS } from './presets.js';
import { formatInputNumber } from './ui.js';

const TRACE_COLORS = [
  '#58a6ff', '#f778ba', '#3fb950', '#f0b429',
  '#39c5cf', '#bc8cff', '#ff7b72', '#ffa657'
];

function parseChartNumber(str, label) {
  const cleaned = (str ?? '').toString().trim().replace(',', '.');
  if (cleaned === '') {
    throw new Error(`A(z) "${label}" mező nem lehet üres.`);
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) {
    throw new Error(`Érvénytelen szám a(z) "${label}" mezőben.`);
  }
  return num;
}

export class ChartManager {
  /**
   * @param {{ physics: import('./physics.js').PhysicsEngine, fieldEvaluator: import('./fieldParser.js').FieldEvaluator }} deps
   */
  constructor({ physics, fieldEvaluator }) {
    this.physics = physics;
    this.fieldEvaluator = fieldEvaluator;
    this.isOpen = false;
    this.activeTab = 'particle'; // 'particle' | 'profile'

    this.cacheElements();
    this.bindEvents();
    this.syncSweepAxisUI();
  }

  cacheElements() {
    this.el = {
      modal: document.getElementById('charts-modal'),
      btnClose: document.getElementById('btn-close-charts'),

      tabBtnParticle: document.getElementById('tab-btn-particle'),
      tabBtnProfile: document.getElementById('tab-btn-profile'),
      tabPanelParticle: document.getElementById('tab-panel-particle'),
      tabPanelProfile: document.getElementById('tab-panel-profile'),

      particleX: document.getElementById('chart-particle-x'),
      particleYGroup: document.getElementById('chart-particle-y-group'),
      btnRefreshParticle: document.getElementById('btn-refresh-particle-chart'),
      btnExportCsv: document.getElementById('btn-export-csv'),

      profileFieldType: document.getElementById('profile-field-type'),
      profileCompGroup: document.getElementById('profile-comp-group'),
      profileSweepAxis: document.getElementById('profile-sweep-axis'),
      profileMin: document.getElementById('profile-min'),
      profileMax: document.getElementById('profile-max'),
      profileSamples: document.getElementById('profile-samples'),
      profileFixedX: document.getElementById('profile-fixed-x'),
      profileFixedY: document.getElementById('profile-fixed-y'),
      profileFixedZ: document.getElementById('profile-fixed-z'),
      profileFixedT: document.getElementById('profile-fixed-t'),
      btnFromParticle: document.getElementById('btn-profile-from-particle'),
      btnRenderProfile: document.getElementById('btn-render-profile'),

      errorBox: document.getElementById('chart-error-box'),
      plotContainer: document.getElementById('plotly-container')
    };
  }

  bindEvents() {
    this.el.btnClose.addEventListener('click', () => this.close());

    // Háttérre kattintás vagy Esc bezárja a panelt
    this.el.modal.addEventListener('click', (e) => {
      if (e.target === this.el.modal) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });

    // Fülváltás
    this.el.tabBtnParticle.addEventListener('click', () => this.switchTab('particle'));
    this.el.tabBtnProfile.addEventListener('click', () => this.switchTab('profile'));

    // 1. fül: Részecske-grafikon vezérlők
    this.el.particleX.addEventListener('change', () => this.renderActiveChart());
    this.el.particleYGroup.addEventListener('change', () => this.renderActiveChart());
    this.el.btnRefreshParticle.addEventListener('click', () => this.renderActiveChart());
    this.el.btnExportCsv.addEventListener('click', () => this.exportHistoryCsv());

    // 2. fül: Térerősség-metszet vezérlők
    this.el.profileFieldType.addEventListener('change', () => this.renderActiveChart());
    this.el.profileCompGroup.addEventListener('change', () => this.renderActiveChart());
    this.el.profileSweepAxis.addEventListener('change', () => {
      this.syncSweepAxisUI(true);
      this.renderActiveChart();
    });
    this.el.btnFromParticle.addEventListener('click', () => {
      this.fillProfileFromParticle();
      this.renderActiveChart();
    });
    this.el.btnRenderProfile.addEventListener('click', () => this.renderActiveChart());

    // Enter lenyomására rajzolás a metszet mezőiből
    this.el.tabPanelProfile.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        this.renderActiveChart();
      }
    });

    // Ablakméretezésnél grafikon igazítása
    window.addEventListener('resize', () => {
      if (this.isOpen && typeof window.Plotly !== 'undefined') {
        window.Plotly.Plots.resize(this.el.plotContainer);
      }
    });
  }

  open() {
    this.isOpen = true;
    this.el.modal.classList.remove('hidden');
    this.syncSweepAxisUI(false);
    this.renderActiveChart();
  }

  close() {
    this.isOpen = false;
    this.el.modal.classList.add('hidden');
  }

  switchTab(tab) {
    this.activeTab = tab;
    this.el.tabBtnParticle.classList.toggle('active', tab === 'particle');
    this.el.tabBtnProfile.classList.toggle('active', tab === 'profile');
    this.el.tabPanelParticle.classList.toggle('hidden', tab !== 'particle');
    this.el.tabPanelProfile.classList.toggle('hidden', tab !== 'profile');
    this.renderActiveChart();
  }

  /**
   * Szimuláció újraindításakor/alkalmazásakor frissíti a nyitott grafikont.
   */
  onSimulationUpdated() {
    if (this.el.profileSweepAxis.value === 't') {
      this.el.profileMin.value = '0';
      this.el.profileMax.value = formatInputNumber(this.physics.config.duration);
    }
    if (this.isOpen) {
      this.renderActiveChart();
    }
  }

  /**
   * Letiltja azt a fix koordinátamezőt, amely mentén éppen a metszet fut.
   */
  syncSweepAxisUI(updateRangeDefaults = false) {
    const axis = this.el.profileSweepAxis.value;
    this.el.profileFixedX.disabled = axis === 'x';
    this.el.profileFixedY.disabled = axis === 'y';
    this.el.profileFixedZ.disabled = axis === 'z';
    this.el.profileFixedT.disabled = axis === 't';

    if (updateRangeDefaults) {
      if (axis === 't') {
        this.el.profileMin.value = '0';
        this.el.profileMax.value = formatInputNumber(this.physics.config.duration);
      } else {
        this.el.profileMin.value = '-6';
        this.el.profileMax.value = '6';
      }
    }
  }

  fillProfileFromParticle() {
    this.el.profileFixedX.value = formatInputNumber(this.physics.pos.x);
    this.el.profileFixedY.value = formatInputNumber(this.physics.pos.y);
    this.el.profileFixedZ.value = formatInputNumber(this.physics.pos.z);
    this.el.profileFixedT.value = formatInputNumber(this.physics.t);

    if (this.el.profileSweepAxis.value === 't') {
      this.el.profileMin.value = '0';
      this.el.profileMax.value = formatInputNumber(this.physics.config.duration);
    }
  }

  showError(msg) {
    this.el.errorBox.textContent = msg;
    this.el.errorBox.classList.remove('hidden');
  }

  clearError() {
    this.el.errorBox.textContent = '';
    this.el.errorBox.classList.add('hidden');
  }

  getUnitInfo() {
    const mode = this.physics.config.unitMode;
    const base = UNIT_LABELS[mode];
    return {
      ...base,
      force: mode === 'si' ? 'N' : 'F₀',
      energy: mode === 'si' ? 'J' : 'E_kin'
    };
  }

  getSeriesMeta(key, u) {
    const map = {
      t: { label: 'Idő (t)', unit: u.time, get: (h) => h.t },
      x: { label: 'x', unit: u.length, get: (h) => h.x },
      y: { label: 'y', unit: u.length, get: (h) => h.y },
      z: { label: 'z', unit: u.length, get: (h) => h.z },
      r: { label: 'r (távolság)', unit: u.length, get: (h) => Math.hypot(h.x, h.y, h.z) },
      vx: { label: 'vx', unit: u.velocity, get: (h) => h.vx },
      vy: { label: 'vy', unit: u.velocity, get: (h) => h.vy },
      vz: { label: 'vz', unit: u.velocity, get: (h) => h.vz },
      v: { label: '|v|', unit: u.velocity, get: (h) => h.v },
      Ex: { label: 'Ex', unit: u.E, get: (h) => h.Ex },
      Ey: { label: 'Ey', unit: u.E, get: (h) => h.Ey },
      Ez: { label: 'Ez', unit: u.E, get: (h) => h.Ez },
      E: { label: '|E|', unit: u.E, get: (h) => Math.hypot(h.Ex, h.Ey, h.Ez) },
      Bx: { label: 'Bx', unit: u.B, get: (h) => h.Bx },
      By: { label: 'By', unit: u.B, get: (h) => h.By },
      Bz: { label: 'Bz', unit: u.B, get: (h) => h.Bz },
      B: { label: '|B|', unit: u.B, get: (h) => Math.hypot(h.Bx, h.By, h.Bz) },
      Fx: { label: 'Fx', unit: u.force, get: (h) => h.Fx },
      Fy: { label: 'Fy', unit: u.force, get: (h) => h.Fy },
      Fz: { label: 'Fz', unit: u.force, get: (h) => h.Fz },
      F: { label: '|F|', unit: u.force, get: (h) => Math.hypot(h.Fx, h.Fy, h.Fz) },
      Ekin: { label: 'E_kin', unit: u.energy, get: (h) => 0.5 * this.physics.config.mass * h.v * h.v }
    };
    return map[key];
  }

  renderActiveChart() {
    if (!this.isOpen) return;
    this.clearError();

    if (typeof window.Plotly === 'undefined') {
      this.showError('A Plotly.js könyvtár még töltődik vagy nem elérhető.');
      return;
    }

    try {
      if (this.activeTab === 'particle') {
        this.renderParticleChart();
      } else {
        this.renderProfileChart();
      }
    } catch (err) {
      this.showError(err.message);
    }
  }

  /**
   * 1. mód: A részecske rögzített előzményeinek ábrázolása.
   */
  renderParticleChart() {
    const history = this.physics.history;
    if (!history || history.length === 0) {
      throw new Error('Még nincs rögzített szimulációs adat.');
    }

    const u = this.getUnitInfo();
    const xKey = this.el.particleX.value;
    const xMeta = this.getSeriesMeta(xKey, u);

    const checkedInputs = Array.from(
      this.el.particleYGroup.querySelectorAll('input[name="particle-y"]:checked')
    );
    if (checkedInputs.length === 0) {
      throw new Error('Válassz ki legalább egy mennyiséget az Y-tengelyhez.');
    }

    const xValues = history.map((h) => xMeta.get(h));
    const unitsSet = new Set();

    const traces = checkedInputs.map((inp, idx) => {
      const meta = this.getSeriesMeta(inp.value, u);
      unitsSet.add(meta.unit);
      return {
        x: xValues,
        y: history.map((h) => meta.get(h)),
        type: 'scatter',
        mode: 'lines',
        name: `${meta.label} [${meta.unit}]`,
        line: { width: 2.2, color: TRACE_COLORS[idx % TRACE_COLORS.length] }
      };
    });

    const yAxisTitle = unitsSet.size === 1
      ? `Érték [${Array.from(unitsSet)[0]}]`
      : 'Érték (vegyes egységek)';

    this.drawPlotly(traces, {
      title: `Részecske adatai – ${xMeta.label} függvényében (${history.length} adatpont)`,
      xTitle: `${xMeta.label} [${xMeta.unit}]`,
      yTitle: yAxisTitle
    });
  }

  /**
   * 2. mód: Térerősség-metszet kiértékelése tetszőleges tengely (x, y, z, t) mentén.
   */
  renderProfileChart() {
    const u = this.getUnitInfo();
    const fieldType = this.el.profileFieldType.value; // 'E' | 'B'
    const sweepAxis = this.el.profileSweepAxis.value; // 'x' | 'y' | 'z' | 't'

    const comps = Array.from(
      this.el.profileCompGroup.querySelectorAll('input[name="profile-comp"]:checked')
    ).map((i) => i.value);

    if (comps.length === 0) {
      throw new Error('Válassz ki legalább egy térerősség-komponenst.');
    }

    const minVal = parseChartNumber(this.el.profileMin.value, 'Min');
    const maxVal = parseChartNumber(this.el.profileMax.value, 'Max');
    if (maxVal <= minVal) {
      throw new Error('A maximum értéknek nagyobbnak kell lennie a minimumnál.');
    }

    const samples = Math.round(parseChartNumber(this.el.profileSamples.value, 'Pontszám'));
    if (samples < 10 || samples > 2000) {
      throw new Error('A pontszám 10 és 2000 közé essen.');
    }

    const fixed = {
      x: sweepAxis === 'x' ? 0 : parseChartNumber(this.el.profileFixedX.value, 'Fix x'),
      y: sweepAxis === 'y' ? 0 : parseChartNumber(this.el.profileFixedY.value, 'Fix y'),
      z: sweepAxis === 'z' ? 0 : parseChartNumber(this.el.profileFixedZ.value, 'Fix z'),
      t: sweepAxis === 't' ? 0 : parseChartNumber(this.el.profileFixedT.value, 'Fix t')
    };

    const xs = new Array(samples);
    const seriesMap = {};
    for (const c of comps) seriesMap[c] = new Array(samples);

    let skippedSingular = 0;

    for (let i = 0; i < samples; i++) {
      const val = minVal + (i / (samples - 1)) * (maxVal - minVal);
      xs[i] = val;

      const px = sweepAxis === 'x' ? val : fixed.x;
      const py = sweepAxis === 'y' ? val : fixed.y;
      const pz = sweepAxis === 'z' ? val : fixed.z;
      const pt = sweepAxis === 't' ? val : fixed.t;

      let vec;
      try {
        const res = this.fieldEvaluator.evaluate(px, py, pz, pt);
        vec = fieldType === 'E' ? res.E : res.B;
      } catch {
        vec = null;
      }

      if (!vec || !Number.isFinite(vec.x) || !Number.isFinite(vec.y) || !Number.isFinite(vec.z)) {
        skippedSingular++;
        for (const c of comps) seriesMap[c][i] = null;
        continue;
      }

      const mag = Math.hypot(vec.x, vec.y, vec.z);
      for (const c of comps) {
        seriesMap[c][i] = c === 'mag' ? mag : vec[c];
      }
    }

    const fieldUnit = fieldType === 'E' ? u.E : u.B;
    const sweepUnit = sweepAxis === 't' ? u.time : u.length;

    const compLabels = {
      x: `${fieldType}x`,
      y: `${fieldType}y`,
      z: `${fieldType}z`,
      mag: `|${fieldType}|`
    };

    const traces = comps.map((c, idx) => ({
      x: xs,
      y: seriesMap[c],
      type: 'scatter',
      mode: 'lines',
      name: `${compLabels[c]} [${fieldUnit}]`,
      connectgaps: false,
      line: { width: 2.3, color: TRACE_COLORS[idx % TRACE_COLORS.length] }
    }));

    const fixedSummary = ['x', 'y', 'z', 't']
      .filter((k) => k !== sweepAxis)
      .map((k) => `${k}=${formatInputNumber(fixed[k])}`)
      .join(', ');

    if (skippedSingular > 0) {
      this.showError(`Megjegyzés: ${skippedSingular} szinguláris pont (végtelen/NaN) kimaradt a metszetből.`);
    }

    this.drawPlotly(traces, {
      title: `${fieldType}-tér metszet a(z) ${sweepAxis} mentén (${fixedSummary})`,
      xTitle: `${sweepAxis} [${sweepUnit}]`,
      yTitle: `${fieldType} [${fieldUnit}]`
    });
  }

  drawPlotly(traces, { title, xTitle, yTitle }) {
    const layout = {
      title: { text: title, font: { size: 14, color: '#e6edf3' } },
      paper_bgcolor: '#161b22',
      plot_bgcolor: '#0d1117',
      font: { color: '#c9d1d9', family: 'system-ui, -apple-system, sans-serif', size: 12 },
      margin: { l: 64, r: 24, t: 48, b: 54 },
      hovermode: 'x unified',
      xaxis: {
        title: { text: xTitle },
        gridcolor: '#262c36',
        zerolinecolor: '#484f58',
        exponentformat: 'e'
      },
      yaxis: {
        title: { text: yTitle },
        gridcolor: '#262c36',
        zerolinecolor: '#484f58',
        exponentformat: 'e'
      },
      legend: {
        orientation: 'h',
        y: -0.18,
        x: 0,
        bgcolor: 'rgba(0,0,0,0)'
      }
    };

    const config = {
      responsive: true,
      displaylogo: false,
      toImageButtonOptions: {
        format: 'png',
        filename: 'em-szimulacio-grafikon',
        scale: 2
      }
    };

    window.Plotly.react(this.el.plotContainer, traces, layout, config);
  }

  /**
   * A rögzített részecske-előzmények letöltése CSV fájlként (pl. Excel/Python további elemzéshez).
   */
  exportHistoryCsv() {
    const history = this.physics.history;
    if (!history || history.length === 0) {
      this.showError('Nincs exportálható adat.');
      return;
    }

    const headers = ['t', 'x', 'y', 'z', 'vx', 'vy', 'vz', 'v', 'Ex', 'Ey', 'Ez', 'Bx', 'By', 'Bz', 'Fx', 'Fy', 'Fz'];
    const lines = [headers.join(',')];

    for (const h of history) {
      lines.push(headers.map((k) => h[k]).join(','));
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'em-szimulacio-adatok.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
}