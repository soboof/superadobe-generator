/**
 * world.js
 * The environment around the complex: a gradient sky dome with a sun/moon
 * glow, fog that melts into the horizon, a far ground disc, optional stars,
 * and a ring of low-poly scenery (cacti, palms, pines, mesas, craters…) kept
 * clear of the domes. Driven by the themes in themes.js.
 *
 *   const world = WorldEnv.create({ scene, renderer, lights, terrainMat });
 *   world.apply(themeId)                   // 'classic' = the original plain look
 *   world.layout({ cx, cz, radius }, groundY, hasScan)  // re-ring the scenery
 *   world.tick(camera)                     // keep the sky centred on the camera
 *   world.exportProps()                    // near scenery, for the AR export
 */
(function () {
  // Original look of the app (dark backdrop, green plane) — the default.
  const CLASSIC = {
    id: 'classic', name: 'Classic', icon: '◐',
    background: 0x0f1117, fog: { color: 0x0f1117, near: 28, far: 80 },
    ground: 0x3d5a2e,
    sun: { color: 0xfff5e0, intensity: 1.4, pos: [14, 24, 10] },
    ambient: 0.4, hemi: { sky: 0x87ceeb, ground: 0x6b7c3c, intensity: 0.35 },
    exposure: 0.95,
    earth: { a: 0xc89850, b: 0xb08040, shell: 0xcba877, plaster: 0xd4c5a0 },
    scenery: null,
    furniture: { wood: 0x9a6a3c, wood2: 0x5a3a20, fabric: 0xcfc4b0, fabric2: 0x4a6a8a, accent: 0x4ade80, metal: 0x2b2b2b, rug: 0x7a4a2a, rug2: 0xd8c8a8, plant: 0x4a8a3a, pot: 0x8a5a32 },
  };

  function theme(id) {
    if (!id || id === 'classic') return CLASSIC;
    return window.Themes ? window.Themes.get(id) : CLASSIC;
  }

  // Small deterministic RNG so a theme always lays out the same scenery.
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ── Low-poly prop kit ─────────────────────────────────────────────────────
  const matCache = {};
  function mat(color, opts) {
    const key = color + (opts ? JSON.stringify(opts) : '');
    if (!matCache[key]) {
      matCache[key] = new THREE.MeshStandardMaterial(Object.assign(
        { color, roughness: 0.9, metalness: 0, flatShading: true }, opts || {}));
    }
    return matCache[key];
  }
  function mesh(geom, m, x, y, z) {
    const o = new THREE.Mesh(geom, m);
    o.position.set(x || 0, y || 0, z || 0);
    o.castShadow = true; o.receiveShadow = true;
    return o;
  }
  const G = {
    cyl: (rt, rb, h, n) => new THREE.CylinderGeometry(rt, rb, h, n || 7),
    cone: (r, h, n) => new THREE.ConeGeometry(r, h, n || 7),
    blob: (r, d) => new THREE.IcosahedronGeometry(r, d || 0),
    box: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  };

  const PROPS = {
    cactus(R) {
      const g = new THREE.Group(), m = mat(0x4f7a3a);
      const h = 1.8 + R() * 2.2;
      g.add(mesh(G.cyl(0.16, 0.2, h, 8), m, 0, h / 2, 0));
      g.add(mesh(G.blob(0.16, 1), m, 0, h, 0));
      const arms = 1 + Math.floor(R() * 2);
      for (let i = 0; i < arms; i++) {
        const side = i === 0 ? 1 : -1, ay = h * (0.4 + R() * 0.25), ah = 0.5 + R() * 0.6;
        g.add(mesh(G.cyl(0.11, 0.11, 0.35, 6).rotateZ(Math.PI / 2), m, side * 0.3, ay, 0));
        g.add(mesh(G.cyl(0.11, 0.11, ah, 6), m, side * 0.45, ay + ah / 2, 0));
        g.add(mesh(G.blob(0.11, 1), m, side * 0.45, ay + ah, 0));
      }
      return g;
    },
    shrub(R, color) {
      const g = new THREE.Group(), m = mat(color || 0x8a8f55);
      const n = 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const r = 0.25 + R() * 0.35;
        g.add(mesh(G.blob(r), m, (R() - 0.5) * 0.6, r * 0.7, (R() - 0.5) * 0.6));
      }
      return g;
    },
    rock(R, color) {
      const g = new THREE.Group(), m = mat(color || 0x8a8580);
      const r = 0.3 + R() * 0.9;
      const o = mesh(G.blob(r, 0), m, 0, r * 0.35, 0);
      o.scale.set(1 + R() * 0.6, 0.55 + R() * 0.4, 1 + R() * 0.5);
      o.rotation.y = R() * 6;
      g.add(o);
      return g;
    },
    acacia(R) {
      const g = new THREE.Group(), bark = mat(0x4a3a28), leaf = mat(0x6f7f35);
      const h = 2.6 + R() * 1.6;
      const t = mesh(G.cyl(0.08, 0.16, h, 6), bark, 0, h / 2, 0); t.rotation.z = (R() - 0.5) * 0.25; g.add(t);
      const c = mesh(G.cyl(1.8 + R(), 1.2 + R() * 0.6, 0.45, 9), leaf, 0, h + 0.1, 0); g.add(c);
      const c2 = mesh(G.cyl(1.0, 0.8, 0.3, 8), leaf, 0.8, h - 0.15, 0.3); g.add(c2);
      return g;
    },
    grass(R, color) {
      const g = new THREE.Group(), m = mat(color || 0xc8b060);
      for (let i = 0; i < 5; i++) {
        const h = 0.35 + R() * 0.4;
        const o = mesh(G.cone(0.06, h, 4), m, (R() - 0.5) * 0.5, h / 2, (R() - 0.5) * 0.5);
        o.rotation.z = (R() - 0.5) * 0.5; g.add(o);
      }
      return g;
    },
    olive(R) {
      const g = new THREE.Group(), bark = mat(0x5a4a3a), leaf = mat(0x8f9a6a);
      const h = 1.4 + R() * 0.6;
      const t = mesh(G.cyl(0.12, 0.22, h, 6), bark, 0, h / 2, 0); t.rotation.z = (R() - 0.5) * 0.4; g.add(t);
      for (let i = 0; i < 3; i++) {
        g.add(mesh(G.blob(0.8 + R() * 0.4, 1), leaf, (R() - 0.5) * 1.2, h + 0.4 + R() * 0.5, (R() - 0.5) * 1.2));
      }
      return g;
    },
    cypress(R) {
      const g = new THREE.Group(), leaf = mat(0x2f4f2a);
      const h = 4 + R() * 3;
      g.add(mesh(G.cyl(0.08, 0.1, 0.6, 5), mat(0x4a3a28), 0, 0.3, 0));
      const o = mesh(G.blob(0.6, 1), leaf, 0, h / 2 + 0.3, 0); o.scale.set(1, h / 1.2, 1); g.add(o);
      return g;
    },
    palm(R) {
      const g = new THREE.Group(), bark = mat(0x8a6a4a), leaf = mat(0x3f8f3a, { side: THREE.DoubleSide });
      const h = 3.5 + R() * 2.5, lean = (R() - 0.5) * 0.5, segs = 6;
      let x = 0, y = 0;
      for (let i = 0; i < segs; i++) {
        const sh = h / segs, a = lean * (i / segs);
        const s = mesh(G.cyl(0.13, 0.17, sh, 6), bark, x + Math.sin(a) * sh / 2, y + sh / 2, 0);
        s.rotation.z = -a; g.add(s);
        x += Math.sin(a) * sh; y += Math.cos(a) * sh;
      }
      const n = 7;
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + R() * 0.3;
        const fr = new THREE.Mesh(G.cone(0.32, 2.4, 3).translate(0, 1.2, 0), leaf);
        fr.castShadow = true;
        fr.scale.set(1, 1, 0.12);
        fr.position.set(x, y, 0);
        fr.rotation.set(0, ang, 1.15 + R() * 0.3, 'YZX');
        g.add(fr);
      }
      g.add(mesh(G.blob(0.25, 0), mat(0x6a4a2a), x, y - 0.1, 0));
      return g;
    },
    pine(R, snowy) {
      const g = new THREE.Group(), leaf = mat(0x2a5236), snow = mat(0xf4f8fb);
      const h = 3 + R() * 3;
      g.add(mesh(G.cyl(0.1, 0.16, h * 0.3, 6), mat(0x4a3424), 0, h * 0.15, 0));
      for (let i = 0; i < 3; i++) {
        const r = (1.2 - i * 0.3) * (h / 4.5), y = h * (0.3 + i * 0.22);
        g.add(mesh(G.cone(r, h * 0.38, 7), leaf, 0, y + h * 0.19, 0));
        if (snowy) g.add(mesh(G.cone(r * 0.55, h * 0.16, 7), snow, 0, y + h * 0.33, 0));
      }
      return g;
    },
    tree(R) {
      const g = new THREE.Group(), bark = mat(0x5a4030);
      const leaf = mat([0x4f8a32, 0x5f9a3a, 0x3f7a2a][Math.floor(R() * 3)]);
      const h = 2 + R() * 1.5;
      g.add(mesh(G.cyl(0.14, 0.22, h, 6), bark, 0, h / 2, 0));
      for (let i = 0; i < 3; i++) {
        g.add(mesh(G.blob(1.0 + R() * 0.5, 1), leaf, (R() - 0.5) * 1.2, h + 0.5 + R() * 0.8, (R() - 0.5) * 1.2));
      }
      return g;
    },
    flowers(R) {
      const g = new THREE.Group();
      const cols = [0xf2d04a, 0xe86a8a, 0xffffff, 0x9a7ae0];
      for (let i = 0; i < 6; i++) {
        g.add(mesh(G.blob(0.07, 0), mat(cols[Math.floor(R() * cols.length)]), (R() - 0.5) * 0.8, 0.18, (R() - 0.5) * 0.8));
      }
      g.add(mesh(G.blob(0.3, 0).scale(1, 0.4, 1), mat(0x4f8a32), 0, 0.06, 0));
      return g;
    },
    hoodoo(R) {
      const g = new THREE.Group(), m = mat(0xb4643a), cap = mat(0x8a4a2a);
      const n = 3 + Math.floor(R() * 3); let y = 0;
      for (let i = 0; i < n; i++) {
        const r = 0.5 - i * 0.05 + R() * 0.15, h = 0.6 + R() * 0.4;
        g.add(mesh(G.cyl(r * 0.8, r, h, 7), m, 0, y + h / 2, 0)); y += h;
      }
      g.add(mesh(G.cyl(0.55, 0.45, 0.25, 7), cap, 0, y + 0.12, 0));
      return g;
    },
    juniper(R) { return PROPS.shrub(R, 0x4a6a3a); },
    lantern(R) {
      const g = new THREE.Group();
      g.add(mesh(G.cyl(0.04, 0.05, 1.4, 6), mat(0x2b2b2b), 0, 0.7, 0));
      const glow = new THREE.Mesh(G.box(0.22, 0.28, 0.22), new THREE.MeshStandardMaterial({ color: 0xffd08a, emissive: 0xffb04a, emissiveIntensity: 1.6 }));
      glow.position.y = 1.5; g.add(glow);
      g.add(mesh(G.cone(0.2, 0.15, 4), mat(0x2b2b2b), 0, 1.72, 0));
      return g;
    },
    crater(R) {
      const g = new THREE.Group();
      const r = 1.2 + R() * 2.2;
      const rim = mesh(new THREE.TorusGeometry(r, r * 0.18, 5, 18), mat(0x9a4a28), 0, 0, 0);
      rim.rotation.x = -Math.PI / 2; rim.scale.set(1, 1, 0.5); g.add(rim);
      const floor = mesh(new THREE.CircleGeometry(r, 18), mat(0x7a3a20), 0, 0.01, 0);
      floor.rotation.x = -Math.PI / 2; g.add(floor);
      return g;
    },
    solar(R) {
      const g = new THREE.Group();
      g.add(mesh(G.cyl(0.05, 0.05, 1.0, 6), mat(0x9aa0aa), 0, 0.5, 0));
      const p = mesh(G.box(2.0, 0.05, 1.1), mat(0x1f3a6a, { metalness: 0.4, roughness: 0.4 }), 0, 1.05, 0);
      p.rotation.x = -0.5; g.add(p);
      return g;
    },
    antenna(R) {
      const g = new THREE.Group(), m = mat(0xd8d8dc, { metalness: 0.3 });
      g.add(mesh(G.cyl(0.04, 0.06, 3.2, 6), m, 0, 1.6, 0));
      const dish = mesh(new THREE.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, 0.9), mat(0xf2f2f2, { side: THREE.DoubleSide }), 0, 3.1, 0);
      dish.rotation.x = 0.9; g.add(dish);
      const tip = new THREE.Mesh(G.blob(0.07), new THREE.MeshStandardMaterial({ color: 0xff3a2a, emissive: 0xff3a2a, emissiveIntensity: 1.2 }));
      tip.position.y = 3.25; g.add(tip);
      return g;
    },
  };

  // Far backdrop pieces: big, simple forms that read as landscape through fog.
  const FAR = {
    dune(R, t) { const o = mesh(G.blob(1, 2), mat(t.groundAlt || t.ground)); o.scale.set(14 + R() * 18, 3 + R() * 4, 8 + R() * 10); o.position.y = -1; return o; },
    hill(R, t) { const o = mesh(G.blob(1, 2), mat(t.groundAlt || t.ground)); o.scale.set(18 + R() * 20, 5 + R() * 8, 14 + R() * 14); o.position.y = -2; return o; },
    mountain(R, t, snow) {
      const g = new THREE.Group(), h = 22 + R() * 26, r = h * (0.8 + R() * 0.4);
      g.add(mesh(G.cone(r, h, 6), mat(snow ? 0x7a8592 : 0x8a4a2e), 0, h / 2 - 1, 0));
      if (snow) g.add(mesh(G.cone(r * 0.38, h * 0.38, 6), mat(0xf4f8fb), 0, h * 0.81 - 1, 0));
      g.rotation.y = R() * 6;
      return g;
    },
    mesa(R) {
      const g = new THREE.Group(), w = 10 + R() * 18, h = 10 + R() * 14;
      const bands = [0xb4643a, 0xc87a4a, 0x9a5230];
      let y = 0;
      for (let i = 0; i < 3; i++) {
        const bh = h / 3;
        g.add(mesh(G.cyl(w * (1 - i * 0.06) * 0.95, w * (1 - i * 0.06), bh, 9), mat(bands[i]), 0, y + bh / 2, 0));
        y += bh;
      }
      g.scale.z = 0.5 + R() * 0.4;
      g.rotation.y = R() * 6;
      return g;
    },
  };

  // What each scenery set scatters: [prop name, weight] near, far backdrop name.
  const SETS = {
    desert:        { near: [['cactus', 3], ['rock', 3], ['shrub', 3]], far: 'dune', count: 46 },
    savanna:       { near: [['acacia', 2], ['grass', 6], ['rock', 1]], far: 'hill', count: 54 },
    mediterranean: { near: [['olive', 3], ['cypress', 2], ['rock', 1], ['grass', 2]], far: 'hill', count: 40, sea: 0x2f7fc0 },
    tropical:      { near: [['palm', 4], ['shrub', 3], ['flowers', 2]], far: 'hill', count: 44, sea: 0x2fb0c0 },
    alpine:        { near: [['snowpine', 6], ['rock', 2]], far: 'snowmountain', count: 50 },
    forest:        { near: [['tree', 4], ['pine', 2], ['shrub', 2], ['flowers', 2]], far: 'hill', count: 56 },
    canyon:        { near: [['hoodoo', 2], ['juniper', 3], ['rock', 3]], far: 'mesa', count: 40 },
    night:         { near: [['pine', 3], ['tree', 2], ['rock', 2], ['lantern', 1]], far: 'hill', count: 46 },
    mars:          { near: [['crater', 3], ['rock', 5], ['solar', 1], ['antenna', 0.4]], far: 'mountain', count: 46 },
    studio:        null,
  };

  function create(ctx) {
    const { scene, renderer, lights, terrainMat } = ctx;
    const root = new THREE.Group();          // sky + ground + far backdrop
    const propsGroup = new THREE.Group();    // near scenery (exportable)
    root.add(propsGroup);
    scene.add(root);

    // ── Sky dome ──
    const skyUniforms = {
      top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color() }, sunSize: { value: 1 },
    };
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(170, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: skyUniforms, side: THREE.BackSide, depthWrite: false, fog: false,
        vertexShader: `varying vec3 vDir;
          void main() { vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom;
          uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunSize; varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir); float h = d.y;
            vec3 c = h > 0.0 ? mix(horizon, top, pow(min(1.0, h * 1.6), 0.7))
                             : mix(horizon, bottom, pow(min(1.0, -h * 4.0), 0.6));
            float s = max(dot(d, sunDir), 0.0);
            c += sunColor * (pow(s, 900.0 / sunSize) * 1.6 + pow(s, 12.0) * 0.18);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }));
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    root.add(sky);

    // ── Stars (night / Mars) ──
    let stars = null;
    function setStars(n) {
      if (stars) { root.remove(stars); stars.geometry.dispose(); stars = null; }
      if (!n) return;
      const R = rng(42), pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const u = R() * Math.PI * 2, v = 0.04 + R() * 0.96;   // upper hemisphere
        const y = v, rr = Math.sqrt(1 - y * y);
        pos[i * 3] = Math.cos(u) * rr * 160; pos[i * 3 + 1] = y * 160; pos[i * 3 + 2] = Math.sin(u) * rr * 160;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85 }));
      stars.frustumCulled = false; stars.renderOrder = -9;
      root.add(stars);
    }

    // ── Far ground disc (pushed back in depth so the work plane always wins) ──
    const farMat = new THREE.MeshStandardMaterial({ color: 0x3d5a2e, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
    const farGround = new THREE.Mesh(new THREE.CircleGeometry(175, 72), farMat);
    farGround.rotation.x = -Math.PI / 2; farGround.position.y = -0.02; farGround.receiveShadow = true;
    root.add(farGround);
    const backdrop = new THREE.Group();
    root.add(backdrop);

    let current = CLASSIC;
    let lastLayoutKey = '';
    let lastBounds = { cx: 0, cz: 0, radius: 8 }, lastGroundY = () => 0, lastHasScan = false;

    function apply(id) {
      const t = theme(id);
      current = t;
      const isClassic = t === CLASSIC;
      sky.visible = !isClassic;
      farGround.visible = !isClassic && !lastHasScan;
      if (isClassic) {
        scene.background = new THREE.Color(t.background);
        scene.fog = new THREE.Fog(t.fog.color, t.fog.near, t.fog.far);
      } else {
        skyUniforms.top.value.setHex(t.sky.top);
        skyUniforms.horizon.value.setHex(t.sky.horizon);
        skyUniforms.bottom.value.setHex(t.sky.bottom);
        skyUniforms.sunColor.value.setHex(t.sun.color);
        skyUniforms.sunDir.value.set(...t.sun.pos).normalize();
        skyUniforms.sunSize.value = t.id === 'night' ? 2.2 : 1;
        scene.background = new THREE.Color(t.sky.horizon);
        scene.fog = new THREE.Fog(t.sky.horizon, t.fog.near, t.fog.far);
      }
      setStars(t.stars || 0);

      lights.sun.color.setHex(t.sun.color);
      lights.sun.intensity = t.sun.intensity;
      lights.sun.position.set(...t.sun.pos);
      lights.ambient.intensity = t.ambient;
      lights.hemi.color.setHex(t.hemi.sky);
      lights.hemi.groundColor.setHex(t.hemi.ground);
      lights.hemi.intensity = t.hemi.intensity;
      lights.fill.intensity = isClassic ? 0.3 : 0.2;
      renderer.toneMappingExposure = t.exposure;

      terrainMat.color.setHex(t.ground);
      farMat.color.setHex(t.ground);

      lastLayoutKey = '';
      layout(lastBounds, lastGroundY, lastHasScan);
      return t;
    }

    function clearGroup(g) {
      while (g.children.length) {
        const c = g.children[0];
        c.traverse(o => { if (o.geometry) o.geometry.dispose(); });
        g.remove(c);
      }
    }

    // Scatter scenery in an annulus outside the complex, plus a far backdrop.
    function layout(bounds, groundY, hasScan) {
      lastBounds = bounds || lastBounds; lastGroundY = groundY || lastGroundY; lastHasScan = !!hasScan;
      farGround.visible = current !== CLASSIC && !lastHasScan;
      const b = lastBounds;
      // Re-scatter only when the theme or the cleared area changes noticeably.
      const key = `${current.id}|${Math.round(b.cx)}|${Math.round(b.cz)}|${Math.round(b.radius)}|${lastHasScan}`;
      if (key === lastLayoutKey) return;
      lastLayoutKey = key;
      clearGroup(propsGroup); clearGroup(backdrop);
      const set = current.scenery && SETS[current.scenery];
      if (!set) return;

      const R = rng(hashStr(current.id));
      const total = set.near.reduce((a, p) => a + p[1], 0);
      const pick = () => {
        let r = R() * total;
        for (const p of set.near) { r -= p[1]; if (r <= 0) return p[0]; }
        return set.near[0][0];
      };
      const rIn = b.radius + 4, rOut = rIn + 38;
      for (let i = 0; i < set.count; i++) {
        const name = pick();
        const ang = R() * Math.PI * 2;
        // bias toward the inner edge so the domes sit in a framed clearing
        const rr = rIn + Math.pow(R(), 1.6) * (rOut - rIn);
        const x = b.cx + Math.cos(ang) * rr, z = b.cz + Math.sin(ang) * rr;
        let o;
        if (name === 'snowpine') o = PROPS.pine(R, true);
        else if (name === 'grass') o = PROPS.grass(R, current.id === 'savanna' ? 0xc8a84a : 0x9aa060);
        else if (name === 'rock') o = PROPS.rock(R, current.id === 'mars' ? 0x6a3420 : current.id === 'alpine' ? 0x8a929a : current.id === 'canyon' ? 0x8a4a2a : 0x8a8580);
        else o = PROPS[name](R);
        o.position.set(x, lastGroundY(x, z), z);
        o.rotation.y += R() * Math.PI * 2;
        const sc = 0.85 + R() * 0.4; o.scale.multiplyScalar(sc);
        propsGroup.add(o);
      }

      // Far backdrop ring
      const farN = set.far === 'mesa' ? 9 : 14;
      for (let i = 0; i < farN; i++) {
        const ang = (i / farN) * Math.PI * 2 + R() * 0.3;
        const rr = 95 + R() * 40;
        let o;
        if (set.far === 'snowmountain') o = FAR.mountain(R, current, true);
        else if (set.far === 'mountain') o = FAR.mountain(R, current, false);
        else o = FAR[set.far](R, current);
        o.position.x += b.cx + Math.cos(ang) * rr;
        o.position.z += b.cz + Math.sin(ang) * rr;
        o.traverse(m => { m.castShadow = false; });
        backdrop.add(o);
      }

      // A strip of sea on one side for the coastal themes.
      if (set.sea && !lastHasScan) {
        const sea = new THREE.Mesh(new THREE.PlaneGeometry(420, 200),
          new THREE.MeshStandardMaterial({ color: set.sea, roughness: 0.25, metalness: 0.1 }));
        sea.rotation.x = -Math.PI / 2;
        sea.position.set(b.cx, -0.01, b.cz - (rOut + 8) - 100);
        sea.receiveShadow = true;
        backdrop.add(sea);
      }
    }

    function tick(camera) { sky.position.copy(camera.position); if (stars) stars.position.copy(camera.position); }

    // Near scenery for the AR model (no sky / far ground — AR has the real world).
    function exportProps(maxDist, center) {
      const g = new THREE.Group();
      propsGroup.children.forEach(p => {
        if (Math.hypot(p.position.x - center.x, p.position.z - center.z) <= maxDist) g.add(p.clone(true));
      });
      return g;
    }

    apply('classic');
    return { apply, layout, tick, exportProps, get theme() { return current; }, root };
  }

  window.WorldEnv = { create, CLASSIC, theme };
})();
