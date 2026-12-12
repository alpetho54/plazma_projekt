/**
 * fieldParser.js
 * Elektromos (E) és mágneses (B) térerősség-komponensek képleteinek
 * biztonságos fordítása és nagy sebességű kiértékelése math.js segítségével.
 */

export class FieldEvaluator {
  constructor() {
    this.compiled = {
      Ex: null, Ey: null, Ez: null,
      Bx: null, By: null, Bz: null
    };

    // Újrahasznosítható változó-környezet a gyors kiértékeléshez (GC-kímélő)
    this.scope = {
      x: 0,
      y: 0,
      z: 0,
      t: 0,
      r: 0,
      rho: 0,
      phi: 0
    };

    // Alapértelmezett zéró terek
    this.setExpressions({
      Ex: '0', Ey: '0', Ez: '0',
      Bx: '0', By: '0', Bz: '0'
    });
  }

  /**
   * Egyetlen matematikai kifejezés lefordítása és próba-kiértékelése.
   * @param {string} exprStr
   * @param {string} componentName - pl. "Ex" (hibaüzenethez)
   */
  compileSingle(exprStr, componentName) {
    const cleaned = (exprStr ?? '').toString().trim();
    const safeExpr = cleaned === '' ? '0' : cleaned;

    if (typeof window.math === 'undefined') {
      throw new Error('A math.js könyvtár nem töltődött be.');
    }

    let code;
    try {
      code = window.math.compile(safeExpr);
    } catch (err) {
      throw new Error(`Szintaktikai hiba a(z) ${componentName} képletben: ${err.message}`);
    }

    // Próba kiértékelés biztonságos pontban (nem az origóban, hogy 1/r ne dobjon hibát)
    const testScope = { x: 1, y: 1, z: 1, t: 0.5, r: Math.sqrt(3), rho: Math.SQRT2, phi: Math.PI / 4 };
    try {
      const val = code.evaluate(testScope);
      if (typeof val !== 'number' || Number.isNaN(val)) {
        throw new Error(`A(z) ${componentName} képlet nem valós számot ad vissza.`);
      }
    } catch (err) {
      throw new Error(`Kiértékelési hiba a(z) ${componentName} képletben: ${err.message}`);
    }

    return code;
  }

  /**
   * Mind a 6 komponens beállítása egyszerre.
   * Ha bármelyik hibás, a korábbi működő állapot megmarad.
   */
  setExpressions(expressions) {
    const keys = ['Ex', 'Ey', 'Ez', 'Bx', 'By', 'Bz'];
    const nextCompiled = {};

    for (const key of keys) {
      nextCompiled[key] = this.compileSingle(expressions[key], key);
    }

    this.compiled = nextCompiled;
  }

  /**
   * Kiértékeli az E és B vektorokat az adott (x, y, z, t) pontban.
   * @returns {{ E: {x:number,y:number,z:number}, B: {x:number,y:number,z:number} }}
   */
  evaluate(x, y, z, t) {
    const s = this.scope;
    s.x = x;
    s.y = y;
    s.z = z;
    s.t = t;
    s.rho = Math.hypot(x, y);
    s.r = Math.hypot(s.rho, z);
    s.phi = Math.atan2(y, x);

    const Ex = this.compiled.Ex.evaluate(s);
    const Ey = this.compiled.Ey.evaluate(s);
    const Ez = this.compiled.Ez.evaluate(s);
    const Bx = this.compiled.Bx.evaluate(s);
    const By = this.compiled.By.evaluate(s);
    const Bz = this.compiled.Bz.evaluate(s);

    return {
      E: { x: Ex, y: Ey, z: Ez },
      B: { x: Bx, y: By, z: Bz }
    };
  }
}