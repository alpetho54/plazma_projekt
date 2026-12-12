/**
 * presets.js
 * Beépített részecskék és példaterek definíciói Normalizált és SI üzemmódhoz.
 */

import { PHYSICS_CONSTANTS } from './physics.js';

export const UNIT_LABELS = {
  normalized: {
    charge: 'q₀',
    mass: 'm₀',
    length: 'egység',
    velocity: 'egys./t₀',
    time: 't₀',
    E: 'E₀',
    B: 'B₀',
    g: 'egys./t₀²'
  },
  si: {
    charge: 'C',
    mass: 'kg',
    length: 'm',
    velocity: 'm/s',
    time: 's',
    E: 'V/m',
    B: 'T',
    g: 'm/s²'
  }
};

export const PARTICLE_PRESETS = {
  normalized: [
    { id: 'unit_pos', name: 'Pozitív egységtöltés (+1, m=1)', charge: 1, mass: 1 },
    { id: 'unit_neg', name: 'Negatív egységtöltés (−1, m=1)', charge: -1, mass: 1 },
    { id: 'heavy_ion', name: 'Nehéz pozitív ion (+1, m=4)', charge: 1, mass: 4 },
    { id: 'neutral', name: 'Semleges részecske (q=0, m=1)', charge: 0, mass: 1 }
  ],
  si: [
    { id: 'electron', name: 'Elektron (e⁻)', charge: -PHYSICS_CONSTANTS.e, mass: PHYSICS_CONSTANTS.m_e },
    { id: 'positron', name: 'Pozitron (e⁺)', charge: PHYSICS_CONSTANTS.e, mass: PHYSICS_CONSTANTS.m_e },
    { id: 'proton', name: 'Proton (p⁺)', charge: PHYSICS_CONSTANTS.e, mass: PHYSICS_CONSTANTS.m_p },
    { id: 'alpha', name: 'Alfa-részecske (He²⁺)', charge: 2 * PHYSICS_CONSTANTS.e, mass: 6.6446573357e-27 }
  ]
};

export const FIELD_PRESETS = [
  {
    id: 'solenoid',
    name: 'Sima tekercs (homogén mágneses tér)',
    description: 'Tiszta, +Z irányú homogén mágneses tér. A merőleges sebességkomponens körpályára, a párhuzamos komponens egyenletes csavarvonalra kényszeríti a töltést.',
    normalized: {
      particleId: 'unit_pos',
      fields: { Ex: '0', Ey: '0', Ez: '0', Bx: '0', By: '0', Bz: '1.2' },
      r0: { x: 2, y: 0, z: -2 },
      v0: { x: 0, y: 2.4, z: 0.45 },
      duration: 20,
      dt: 0.005,
      baseTimeScale: 1.5,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'proton',
      fields: { Ex: '0', Ey: '0', Ez: '0', Bx: '0', By: '0', Bz: '0.01' },
      r0: { x: 2, y: 0, z: -3 },
      v0: { x: 0, y: 2e6, z: 3e5 },
      duration: 2.5e-5,
      dt: 1.5e-8,
      baseTimeScale: 2.5e-6,
      gravityEnabled: false,
      singularityRadius: 0
    }
  },
  {
    id: 'capacitor',
    name: 'Kondenzátor (homogén elektromos tér)',
    description: 'Párhuzamos lemezek közötti homogén elektromos térbe merőlegesen belőtt töltés. A pálya az állandó gyorsulás miatt parabola.',
    normalized: {
      particleId: 'unit_pos',
      fields: { Ex: '0', Ey: '0', Ez: '-1.5', Bx: '0', By: '0', Bz: '0' },
      r0: { x: -5, y: 0, z: 3 },
      v0: { x: 3.5, y: 0, z: 0 },
      duration: 3.5,
      dt: 0.002,
      baseTimeScale: 0.5,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'electron',
      fields: { Ex: '0', Ey: '0', Ez: '15', Bx: '0', By: '0', Bz: '0' },
      r0: { x: -5, y: 0, z: 2.5 },
      v0: { x: 5e6, y: 0, z: 0 },
      duration: 2e-6,
      dt: 4e-9,
      baseTimeScale: 2.5e-7,
      gravityEnabled: false,
      singularityRadius: 0
    }
  },
  {
    id: 'point_charge',
    name: 'Origóban rögzített ponttöltés (Coulomb-tér)',
    description: 'Az origóba rögzített pozitív töltés 1/r² elektrosztatikus tere (lágyított maggal). Ellentétes töltés zárt Kepler-ellipszisen kering körülötte.',
    normalized: {
      particleId: 'unit_neg',
      fields: {
        Ex: '12 * x / r^3',
        Ey: '12 * y / r^3',
        Ez: '12 * z / r^3',
        Bx: '0', By: '0', Bz: '0'
      },
      r0: { x: 3.5, y: 0, z: 0 },
      v0: { x: 0, y: 1.55, z: 0.35 },
      duration: 28,
      dt: 0.004,
      baseTimeScale: 2.0,
      gravityEnabled: false,
      singularityRadius: 0.25
    },
    si: {
      particleId: 'electron',
      fields: {
        Ex: '426 * x / r^3',
        Ey: '426 * y / r^3',
        Ez: '426 * z / r^3',
        Bx: '0', By: '0', Bz: '0'
      },
      r0: { x: 3, y: 0, z: 0 },
      v0: { x: 0, y: 4.5e6, z: 8e5 },
      duration: 1.2e-5,
      dt: 8e-9,
      baseTimeScale: 1.2e-6,
      gravityEnabled: false,
      singularityRadius: 0.25
    }
  },
  {
    id: 'dipole_magnet',
    name: 'Egyszerű mágnes (mágneses dipólus)',
    description: 'Az origóban lévő Z tengelyű mágneses dipólus. Kis Larmor-sugárnál a töltés szoros spirálban pattog a pólusok között és lassan körbe-driftel (Van Allen-öv); gyengébb mágnesnél kaotikussá válik.',
    normalized: {
      particleId: 'unit_pos',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '180 * 3 * x * z / r^5',
        By: '180 * 3 * y * z / r^5',
        Bz: '180 * (2*z^2 - x^2 - y^2) / r^5'
      },
      r0: { x: 3.2, y: 0, z: 0 },
      v0: { x: 0, y: 0.8, z: 0.7 },
      duration: 45,
      dt: 0.003,
      baseTimeScale: 3.0,
      gravityEnabled: false,
      singularityRadius: 0.35
    },
    si: {
      particleId: 'proton',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '2.0 * 3 * x * z / r^5',
        By: '2.0 * 3 * y * z / r^5',
        Bz: '2.0 * (2*z^2 - x^2 - y^2) / r^5'
      },
      r0: { x: 3.0, y: 0, z: 0 },
      v0: { x: 0, y: 7e5, z: 7e5 },
      duration: 4e-5,
      dt: 5e-9,
      baseTimeScale: 4e-6,
      gravityEnabled: false,
      singularityRadius: 0.35
    }
  },
  {
    id: 'parallel_eb',
    name: 'Párhuzamos E és B tér',
    description: 'Mind az elektromos, mind a mágneses tér +Z irányú. A töltés állandó sugarú, de egyre nyúló menetemelkedésű csavarvonalon gyorsul felfelé.',
    normalized: {
      particleId: 'unit_pos',
      fields: { Ex: '0', Ey: '0', Ez: '0.18', Bx: '0', By: '0', Bz: '1.5' },
      r0: { x: 2, y: 0, z: -4 },
      v0: { x: 0, y: 2.5, z: 0 },
      duration: 14,
      dt: 0.004,
      baseTimeScale: 1.2,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'proton',
      fields: { Ex: '0', Ey: '0', Ez: '500', Bx: '0', By: '0', Bz: '0.01' },
      r0: { x: 2, y: 0, z: -4 },
      v0: { x: 0, y: 2e6, z: 0 },
      duration: 2e-5,
      dt: 1e-8,
      baseTimeScale: 2e-6,
      gravityEnabled: false,
      singularityRadius: 0
    }
  },
  {
    id: 'crossed_eb',
    name: 'Egymásra merőleges E és B tér (E×B drift)',
    description: 'Homogén Ey elektromos és Bz mágneses tér. A részecske cikloispályán sodródik (driftel) a mindkét térre merőleges +X irányba.',
    normalized: {
      particleId: 'unit_pos',
      fields: { Ex: '0', Ey: '1.0', Ez: '0', Bx: '0', By: '0', Bz: '1.5' },
      r0: { x: -6, y: 0, z: 0 },
      v0: { x: 0, y: 0, z: 0 },
      duration: 18,
      dt: 0.004,
      baseTimeScale: 1.5,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'proton',
      fields: { Ex: '0', Ey: '15000', Ez: '0', Bx: '0', By: '0', Bz: '0.02' },
      r0: { x: -6, y: 0, z: 0 },
      v0: { x: 0, y: 0, z: 0 },
      duration: 1.6e-5,
      dt: 8e-9,
      baseTimeScale: 1.6e-6,
      gravityEnabled: false,
      singularityRadius: 0
    }
  },
  {
    id: 'tokamak',
    name: 'Tórusz tekercs / Tokamak mágneses tér',
    description: 'R₀ = 4 sugarú, divergenciamentes tokamak-tér (toroidális + csavaró poloidális komponens). A csavarás ellensúlyozza a függőleges driftet, így a töltés a tóruszon belül marad.',
    normalized: {
      particleId: 'unit_pos',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '(-32 * y - 4 * z * x) / rho^2',
        By: '(32 * x - 4 * z * y) / rho^2',
        Bz: '4 * (rho - 4) / rho'
      },
      r0: { x: 4.5, y: 0, z: 0 },
      v0: { x: 0, y: 1.0, z: 0.7 },
      duration: 60,
      dt: 0.005,
      baseTimeScale: 2.5,
      gravityEnabled: false,
      singularityRadius: 0.2
    },
    si: {
      particleId: 'proton',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '(-0.32 * y - 0.04 * z * x) / rho^2',
        By: '(0.32 * x - 0.04 * z * y) / rho^2',
        Bz: '0.04 * (rho - 4) / rho'
      },
      r0: { x: 4.5, y: 0, z: 0 },
      v0: { x: 0, y: 1e6, z: 7e5 },
      duration: 6e-5,
      dt: 5e-9,
      baseTimeScale: 2.5e-6,
      gravityEnabled: false,
      singularityRadius: 0.2
    }
  },
  {
    id: 'cyclotron',
    name: 'Ciklotron (időben változó rezonáns E tér)',
    description: 'Állandó Bz tér és a ciklotron-frekvenciával oszcilláló Ex(t) elektromos tér. A töltés minden félfordulatban energiát nyer és kifelé spirálozik.',
    normalized: {
      particleId: 'unit_pos',
      fields: {
        Ex: '0.35 * cos(1.5 * t)',
        Ey: '0', Ez: '0',
        Bx: '0', By: '0', Bz: '1.5'
      },
      r0: { x: 0, y: 0, z: 0 },
      v0: { x: 0, y: 0.4, z: 0 },
      duration: 30,
      dt: 0.004,
      baseTimeScale: 2.5,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'proton',
      fields: {
        Ex: '4000 * cos(1.9158e6 * t)',
        Ey: '0', Ez: '0',
        Bx: '0', By: '0', Bz: '0.02'
      },
      r0: { x: 0, y: 0, z: 0 },
      v0: { x: 0, y: 2e5, z: 0 },
      duration: 2.5e-5,
      dt: 8e-9,
      baseTimeScale: 2.5e-6,
      gravityEnabled: false,
      singularityRadius: 0
    }
  },
  {
    id: 'magnetic_bottle',
    name: 'Mágneses palack (mágneses tükör)',
    description: 'A Z tengely végei felé erősödő, divergenciamentes mágneses tér. A töltés szoros spirálban halad, a végeknél összeszűkül és megfordul (mágneses tükörhatás).',
    normalized: {
      particleId: 'unit_pos',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '-0.8 * x * z',
        By: '-0.8 * y * z',
        Bz: '8 + 0.8 * z^2'
      },
      r0: { x: 1.8, y: 0, z: 0 },
      v0: { x: 0, y: -2.8, z: 3.0 },
      duration: 28,
      dt: 0.003,
      baseTimeScale: 2.0,
      gravityEnabled: false,
      singularityRadius: 0
    },
    si: {
      particleId: 'proton',
      fields: {
        Ex: '0', Ey: '0', Ez: '0',
        Bx: '-0.008 * x * z',
        By: '-0.008 * y * z',
        Bz: '0.08 + 0.008 * z^2'
      },
      r0: { x: 1.8, y: 0, z: 0 },
      v0: { x: 0, y: -2.7e6, z: 2.9e6 },
      duration: 2.8e-5,
      dt: 3e-9,
      baseTimeScale: 2.0e-6,
      gravityEnabled: false,
      singularityRadius: 0
    }
  }
];

export function getPresetById(id) {
  return FIELD_PRESETS.find((p) => p.id === id) || null;
}

export function getParticleById(unitMode, id) {
  const list = PARTICLE_PRESETS[unitMode] || [];
  return list.find((p) => p.id === id) || null;
}