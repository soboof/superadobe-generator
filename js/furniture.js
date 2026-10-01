/**
 * furniture.js
 * Furnishes the inside of each dome / cylinder as a room. Pieces are simple
 * low-poly models coloured by the active theme's furniture palette, laid out
 * so they actually fit a curved, leaning earthbag wall:
 *
 *   • Wall pieces (sofa, bed, shelves, kitchen run…) back onto the wall. A
 *     piece of height H and width W sits at the radius where its top-back
 *     corners still clear the inner face at height H (domes lean inwards).
 *   • Every wall piece claims an angular wedge of the floor; wedges never
 *     overlap, and never cover a doorway (plus walking clearance), the gap
 *     where a neighbouring dome intersects, or a window for tall pieces.
 *   • Centre pieces (dining set, coffee table, floor cushions) sit in the
 *     middle and keep a walkway to every wall piece.
 *   • Pieces that do not fit fall back to a smaller variant, or are skipped.
 *
 *   Furniture.ROOM_TYPES              → [{ id, name }]
 *   Furniture.autoRooms(structures)   → { id: roomType } for 'auto' rooms
 *   Furniture.buildRoom(s, others, roomType, palette, opts) → THREE.Group
 *     (in the structure's LOCAL frame — position/rotate it like the structure)
 */
(function () {
  const TWO_PI = Math.PI * 2;

  const ROOM_TYPES = [
    { id: 'auto',     name: 'Auto (by size & order)' },
    { id: 'living',   name: 'Living room' },
    { id: 'bedroom',  name: 'Bedroom' },
    { id: 'kitchen',  name: 'Kitchen' },
    { id: 'dining',   name: 'Dining room' },
    { id: 'bathroom', name: 'Bathroom' },
    { id: 'studio',   name: 'Studio / workshop' },
    { id: 'zen',      name: 'Meditation / yoga' },
    { id: 'empty',    name: 'Empty' },
  ];

  // ── Room programmes: pieces in priority order ─────────────────────────────
  // at: 'wall' | 'center' | 'floor' (rug). w = along the wall, d = depth,
  // h = height. `alt` = smaller fallbacks tried in order.
  const ROOMS = {
    living: [
      { k: 'sofa', at: 'wall', w: 2.1, d: 0.9, h: 0.85, alt: [{ w: 1.6 }] },
      { k: 'rug', at: 'floor', r: 1.3 },
      { k: 'coffeeTable', at: 'center', r: 0.5, h: 0.42, alt: [{ r: 0.35 }] },
      { k: 'armchair', at: 'wall', w: 0.85, d: 0.85, h: 0.85 },
      { k: 'armchair', at: 'wall', w: 0.85, d: 0.85, h: 0.85 },
      { k: 'media', at: 'wall', w: 1.4, d: 0.42, h: 1.15, alt: [{ w: 1.0, h: 0.55 }] },
      { k: 'bookshelf', at: 'wall', w: 0.9, d: 0.35, h: 1.75, alt: [{ h: 1.15 }] },
      { k: 'plant', at: 'wall', w: 0.5, d: 0.5, h: 1.2 },
      { k: 'floorLamp', at: 'wall', w: 0.4, d: 0.4, h: 1.6, alt: [{ h: 1.3 }] },
      { k: 'plant', at: 'wall', w: 0.45, d: 0.45, h: 0.8 },
    ],
    bedroom: [
      { k: 'bed', at: 'wall', w: 2.6, d: 2.1, h: 1.0, nightstands: true, alt: [{ w: 1.6, nightstands: false }, { w: 1.0, nightstands: false, h: 0.8 }] },
      { k: 'rug', at: 'floor', r: 1.2 },
      { k: 'wardrobe', at: 'wall', w: 1.1, d: 0.6, h: 1.9, alt: [{ k: 'dresser', w: 1.0, d: 0.5, h: 0.85 }] },
      { k: 'desk', at: 'wall', w: 1.1, d: 1.05, h: 0.78 },
      { k: 'armchair', at: 'wall', w: 0.8, d: 0.8, h: 0.85 },
      { k: 'plant', at: 'wall', w: 0.5, d: 0.5, h: 1.1 },
      { k: 'floorLamp', at: 'wall', w: 0.4, d: 0.4, h: 1.5 },
    ],
    kitchen: [
      { k: 'kitchenRun', at: 'wall', w: 2.4, d: 0.62, h: 0.92, alt: [{ w: 1.8 }, { w: 1.2 }] },
      { k: 'fridge', at: 'wall', w: 0.7, d: 0.7, h: 1.8, alt: [{ h: 1.3 }, { h: 0.9 }] },
      { k: 'diningSet', at: 'center', r: 1.0, table: 0.45, chairs: 4, alt: [{ r: 0.8, table: 0.35, chairs: 2 }] },
      { k: 'bookshelf', at: 'wall', w: 0.8, d: 0.35, h: 1.6, jars: true, alt: [{ h: 1.0 }] },
      { k: 'plant', at: 'wall', w: 0.45, d: 0.45, h: 0.9 },
      { k: 'dresser', at: 'wall', w: 1.0, d: 0.5, h: 0.9 },
    ],
    dining: [
      { k: 'rug', at: 'floor', r: 1.6 },
      { k: 'diningSet', at: 'center', r: 1.4, table: 0.7, chairs: 6, alt: [{ r: 1.05, table: 0.5, chairs: 4 }] },
      { k: 'dresser', at: 'wall', w: 1.5, d: 0.45, h: 0.85, alt: [{ w: 1.0 }] },
      { k: 'plant', at: 'wall', w: 0.55, d: 0.55, h: 1.3 },
      { k: 'plant', at: 'wall', w: 0.55, d: 0.55, h: 1.3 },
      { k: 'floorLamp', at: 'wall', w: 0.4, d: 0.4, h: 1.6 },
      { k: 'bookshelf', at: 'wall', w: 0.9, d: 0.35, h: 1.5, alt: [{ h: 1.0 }] },
    ],
    bathroom: [
      { k: 'bathtub', at: 'wall', w: 1.7, d: 0.8, h: 0.6, alt: [{ w: 1.4 }, { k: 'shower', w: 0.9, d: 0.9, h: 2.0 }] },
      { k: 'vanity', at: 'wall', w: 0.9, d: 0.5, h: 0.88, alt: [{ w: 0.6 }] },
      { k: 'toilet', at: 'wall', w: 0.45, d: 0.7, h: 0.8 },
      { k: 'rug', at: 'floor', r: 0.55, small: true },
      { k: 'plant', at: 'wall', w: 0.4, d: 0.4, h: 0.9 },
      { k: 'dresser', at: 'wall', w: 0.6, d: 0.4, h: 0.8 },
    ],
    studio: [
      { k: 'desk', at: 'wall', w: 1.4, d: 1.05, h: 0.78, alt: [{ w: 1.1 }] },
      { k: 'rug', at: 'floor', r: 1.1 },
      { k: 'daybed', at: 'wall', w: 2.0, d: 0.9, h: 0.75, alt: [{ w: 1.7 }] },
      { k: 'workbench', at: 'wall', w: 1.6, d: 0.7, h: 0.95, alt: [{ w: 1.1 }] },
      { k: 'bookshelf', at: 'wall', w: 0.9, d: 0.35, h: 1.75, alt: [{ h: 1.15 }] },
      { k: 'floorLamp', at: 'wall', w: 0.4, d: 0.4, h: 1.6 },
      { k: 'plant', at: 'wall', w: 0.5, d: 0.5, h: 1.2 },
    ],
    zen: [
      { k: 'rug', at: 'floor', r: 1.5 },
      { k: 'cushions', at: 'center', r: 1.15, alt: [{ r: 0.85 }] },
      { k: 'plant', at: 'wall', w: 0.55, d: 0.55, h: 1.4 },
      { k: 'lowShelf', at: 'wall', w: 1.2, d: 0.35, h: 0.6 },
      { k: 'plant', at: 'wall', w: 0.55, d: 0.55, h: 1.0 },
      { k: 'plant', at: 'wall', w: 0.45, d: 0.45, h: 0.7 },
      { k: 'floorLamp', at: 'wall', w: 0.4, d: 0.4, h: 1.3 },
    ],
  };

  function autoRooms(structures) {
    const out = {};
    const cycle = ['living', 'bedroom', 'kitchen', 'studio', 'dining', 'zen'];
    let n = 0;
    structures.forEach(s => {
      if (s.type === 'vault') return;
      out[s.id] = s.diameter < 3.2 ? 'bathroom' : cycle[n++ % cycle.length];
    });
    return out;
  }

  // ── Materials (cached per palette) ────────────────────────────────────────
  const cache = {};
  function mats(P, glow) {
    const key = JSON.stringify(P) + glow;
    if (cache[key]) return cache[key];
    const std = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.8, metalness: 0 }, o || {}));
    return (cache[key] = {
      wood: std(P.wood, { roughness: 0.7 }),
      wood2: std(P.wood2, { roughness: 0.7 }),
      fabric: std(P.fabric, { roughness: 1 }),
      fabric2: std(P.fabric2, { roughness: 1 }),
      accent: std(P.accent, { roughness: 0.9 }),
      metal: std(P.metal, { roughness: 0.4, metalness: 0.6 }),
      rug: std(P.rug, { roughness: 1 }),
      rug2: std(P.rug2, { roughness: 1 }),
      plant: std(P.plant, { roughness: 0.9, flatShading: true }),
      pot: std(P.pot, { roughness: 0.85 }),
      ceramic: std(0xf4f4f2, { roughness: 0.25 }),
      stone: std(0xdcd8d0, { roughness: 0.5 }),
      dark: std(0x1c1c1e, { roughness: 0.4 }),
      water: std(0x9fd3e6, { roughness: 0.1, metalness: 0.1 }),
      soil: std(0x3a2a1c),
      floor: std(0xc8ab80, { roughness: 0.6 }),
      glow: new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc070, emissiveIntensity: glow ? 1.8 : 0.5, roughness: 1 }),
      shade: std(P.fabric, { roughness: 1, emissive: 0xffb860, emissiveIntensity: glow ? 0.55 : 0.08, side: THREE.DoubleSide }),
      leafColors: [P.plant, P.fabric2, P.accent, P.rug, P.wood2].map(c => std(c, { roughness: 0.9 })),
    });
  }

  // ── Primitive helpers ─────────────────────────────────────────────────────
  function add(g, geom, m, x, y, z, ry) {
    const o = new THREE.Mesh(geom, m);
    o.position.set(x || 0, y || 0, z || 0);
    if (ry) o.rotation.y = ry;
    o.castShadow = true; o.receiveShadow = true;
    g.add(o);
    return o;
  }
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, n, open) => new THREE.CylinderGeometry(rt, rb, h, n || 16, 1, !!open);
  const blob = (r, det) => new THREE.IcosahedronGeometry(r, det || 0);

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  // ── Piece builders: origin on the floor at the footprint centre, front
  //    facing +z, back against −z. ──────────────────────────────────────────
  const B = {
    sofa(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, 0.4, d), M.fabric, 0, 0.22, 0);
      add(g, box(w, h - 0.05, 0.2), M.fabric, 0, (h - 0.05) / 2 + 0.05, -d / 2 + 0.1);
      [-1, 1].forEach(s => add(g, box(0.18, 0.62, d), M.fabric, s * (w / 2 - 0.09), 0.36, 0));
      const n = w > 1.8 ? 3 : w > 1.2 ? 2 : 1, cw = (w - 0.36) / n;
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + 0.18 + cw * (i + 0.5);
        add(g, box(cw - 0.03, 0.14, d - 0.26), M.fabric, x, 0.49, 0.1);
        const bc = add(g, box(cw - 0.04, 0.42, 0.14), M.fabric, x, 0.74, -d / 2 + 0.28);
        bc.rotation.x = -0.15;
      }
      if (n > 1) [-1, 1].forEach(s => {
        const pl = add(g, box(0.36, 0.36, 0.12), M.accent, s * (w / 2 - 0.42), 0.72, -d / 2 + 0.4);
        pl.rotation.set(-0.25, s * 0.3, s * 0.2);
      });
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, cyl(0.025, 0.02, 0.05, 6), M.wood2, sx * (w / 2 - 0.08), 0.025, sz * (d / 2 - 0.08))));
      return g;
    },
    armchair(p, M) { return B.sofa(p, M); },
    rug(p, M) {
      const g = new THREE.Group(), r = p.r;
      const a = add(g, cyl(r, r, 0.012, 48), M.rug, 0, 0.006, 0);
      const b = add(g, cyl(r * 0.8, r * 0.8, 0.014, 48), M.rug2, 0, 0.007, 0);
      const c = add(g, cyl(r * 0.62, r * 0.62, 0.016, 48), M.rug, 0, 0.008, 0);
      [a, b, c].forEach(o => { o.castShadow = false; });
      return g;
    },
    coffeeTable(p, M) {
      const g = new THREE.Group(), r = p.r, h = p.h || 0.42;
      add(g, cyl(r, r, 0.045, 32), M.wood, 0, h - 0.022, 0);
      add(g, cyl(r * 0.85, r * 0.85, 0.03, 32), M.wood2, 0, 0.12, 0);
      for (let i = 0; i < 3; i++) {
        const a = i * TWO_PI / 3;
        add(g, cyl(0.025, 0.025, h - 0.04, 8), M.wood2, Math.cos(a) * r * 0.7, (h - 0.04) / 2, Math.sin(a) * r * 0.7);
      }
      add(g, box(0.24, 0.05, 0.17), M.fabric2, -r * 0.3, h + 0.025, 0.05, 0.3);
      add(g, cyl(0.05, 0.07, 0.2, 12), M.accent, r * 0.35, h + 0.1, -0.05);
      add(g, blob(0.09, 1), M.plant, r * 0.35, h + 0.24, -0.05);
      return g;
    },
    bookshelf(p, M, R) {
      const g = new THREE.Group(), { w, d, h } = p;
      [-1, 1].forEach(s => add(g, box(0.03, h, d), M.wood, s * (w / 2 - 0.015), h / 2, 0));
      add(g, box(w, h, 0.015), M.wood2, 0, h / 2, -d / 2 + 0.008);
      const n = Math.max(2, Math.floor(h / 0.36));
      const sh = h / n;
      const bookMats = [M.fabric2, M.accent, M.rug, M.wood2, M.fabric, M.rug2];
      for (let i = 0; i <= n; i++) {
        add(g, box(w - 0.06, 0.025, d), M.wood, 0, Math.min(h - 0.012, i * sh + 0.012), 0);
        if (i === n) break;
        let x = -w / 2 + 0.05;
        while (x < w / 2 - 0.12) {
          if (p.jars) {
            const jr = 0.05 + R() * 0.03;
            add(g, cyl(jr, jr, 0.16, 10), i % 2 ? M.ceramic : M.stone, x + jr, i * sh + 0.105, 0);
            x += jr * 2 + 0.03;
          } else {
            const bw = 0.025 + R() * 0.035, bh = sh * (0.55 + R() * 0.3);
            if (R() < 0.12) { x += 0.08; continue; }
            add(g, box(bw, bh, d * 0.75), bookMats[Math.floor(R() * bookMats.length)], x + bw / 2, i * sh + 0.025 + bh / 2, 0.01);
            x += bw + 0.004;
          }
        }
      }
      return g;
    },
    floorLamp(p, M) {
      const g = new THREE.Group(), h = p.h;
      add(g, cyl(0.15, 0.17, 0.03, 20), M.metal, 0, 0.015, 0);
      add(g, cyl(0.014, 0.014, h - 0.25, 8), M.metal, 0, (h - 0.25) / 2, 0);
      add(g, cyl(0.12, 0.19, 0.28, 20, true), M.shade, 0, h - 0.14, 0);
      add(g, blob(0.05, 1), M.glow, 0, h - 0.2, 0).castShadow = false;
      return g;
    },
    plant(p, M, R) {
      const g = new THREE.Group(), h = p.h, pr = Math.min(p.w, p.d) * 0.36;
      add(g, cyl(pr, pr * 0.78, 0.36, 14), M.pot, 0, 0.18, 0);
      add(g, cyl(pr * 0.92, pr * 0.92, 0.02, 14), M.soil, 0, 0.35, 0);
      const fh = h - 0.36;
      add(g, cyl(0.02, 0.025, fh * 0.6, 6), M.wood2, 0, 0.36 + fh * 0.3, 0);
      const n = 5 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) {
        const a = R() * TWO_PI, rr = pr * (0.3 + R() * 0.6), y = 0.36 + fh * (0.45 + R() * 0.5);
        const lf = add(g, blob(0.12 + R() * 0.1 + fh * 0.08), M.plant, Math.cos(a) * rr, y, Math.sin(a) * rr);
        lf.scale.set(1, 0.7, 1);
      }
      return g;
    },
    media(p, M) {
      const g = new THREE.Group(), { w, d } = p;
      const ch = Math.min(0.5, p.h);
      add(g, box(w, ch - 0.06, d), M.wood, 0, (ch - 0.06) / 2 + 0.06, 0);
      const n = Math.max(2, Math.round(w / 0.45));
      for (let i = 0; i < n; i++) add(g, box(w / n - 0.02, ch - 0.12, 0.01), M.wood2, -w / 2 + (i + 0.5) * w / n, ch / 2 + 0.03, d / 2 + 0.003);
      [-1, 1].forEach(s => add(g, box(0.04, 0.06, d - 0.06), M.metal, s * (w / 2 - 0.05), 0.03, 0));
      if (p.h > 0.9) {
        const tw = Math.min(1.1, w * 0.8), th = tw * 0.58;
        add(g, box(tw, th, 0.04), M.dark, 0, ch + 0.05 + th / 2, -d / 2 + 0.12);
        add(g, box(0.25, 0.05, 0.15), M.dark, 0, ch + 0.025, -d / 2 + 0.12);
      }
      add(g, cyl(0.04, 0.05, 0.16, 10), M.accent, w / 2 - 0.12, ch + 0.08, 0.05);
      return g;
    },
    bed(p, M) {
      const g = new THREE.Group(), { d, h } = p;
      const bedW = p.nightstands ? p.w - 1.0 : p.w;
      add(g, box(bedW, 0.28, d), M.wood, 0, 0.14, 0);
      add(g, box(bedW - 0.06, 0.22, d - 0.1), M.fabric, 0, 0.39, 0.02);
      add(g, box(bedW + 0.02, 0.06, d * 0.6), M.fabric2, 0, 0.52, d / 2 - d * 0.3);
      add(g, box(bedW + 0.03, 0.3, 0.04), M.fabric2, 0, 0.36, d / 2 - 0.0);
      const np = bedW > 1.2 ? 2 : 1;
      for (let i = 0; i < np; i++) {
        const x = np === 1 ? 0 : (i - 0.5) * (bedW / 2);
        const pl = add(g, box(Math.min(0.62, bedW / np - 0.1), 0.14, 0.4), M.rug2, x, 0.57, -d / 2 + 0.32);
        pl.rotation.x = -0.25;
      }
      add(g, box(bedW + 0.1, h, 0.07), M.wood2, 0, h / 2, -d / 2 + 0.035);
      if (p.nightstands) [-1, 1].forEach(s => {
        const x = s * (bedW / 2 + 0.29);
        add(g, box(0.44, 0.5, 0.4), M.wood, x, 0.25, -d / 2 + 0.22);
        add(g, box(0.38, 0.01, 0.01), M.metal, x, 0.36, -d / 2 + 0.425);
        add(g, cyl(0.05, 0.07, 0.04, 12), M.metal, x, 0.52, -d / 2 + 0.2);
        add(g, cyl(0.012, 0.012, 0.2, 6), M.metal, x, 0.64, -d / 2 + 0.2);
        add(g, cyl(0.08, 0.12, 0.16, 16, true), M.shade, x, 0.76, -d / 2 + 0.2);
      });
      return g;
    },
    wardrobe(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, h - 0.05, d), M.wood, 0, (h - 0.05) / 2 + 0.05, 0);
      [-1, 1].forEach(s => {
        add(g, box(w / 2 - 0.02, h - 0.12, 0.015), M.wood2, s * w / 4, h / 2 + 0.02, d / 2 + 0.008);
        add(g, box(0.02, 0.25, 0.03), M.metal, s * 0.05, h * 0.55, d / 2 + 0.03);
      });
      return g;
    },
    dresser(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, h - 0.08, d), M.wood, 0, (h - 0.08) / 2 + 0.08, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, box(0.04, 0.08, 0.04), M.wood2, sx * (w / 2 - 0.04), 0.04, sz * (d / 2 - 0.04))));
      const rows = 3, rh = (h - 0.14) / rows;
      for (let i = 0; i < rows; i++) {
        add(g, box(w - 0.06, rh - 0.03, 0.012), M.wood2, 0, 0.11 + rh * (i + 0.5), d / 2 + 0.006);
        add(g, box(0.16, 0.02, 0.02), M.metal, 0, 0.11 + rh * (i + 0.5), d / 2 + 0.02);
      }
      add(g, cyl(0.06, 0.08, 0.22, 12), M.accent, -w / 2 + 0.18, h + 0.11, 0);
      add(g, blob(0.1, 1), M.plant, -w / 2 + 0.18, h + 0.28, 0);
      return g;
    },
    lowShelf(p, M, R) {
      const g = B.dresser(Object.assign({}, p, { h: p.h }), M);
      for (let i = 0; i < 3; i++) add(g, cyl(0.02, 0.02, 0.06, 8), M.glow, p.w * (0.1 + i * 0.12), p.h + 0.03, 0).castShadow = false;
      return g;
    },
    chair(M) {
      const g = new THREE.Group();
      add(g, box(0.44, 0.05, 0.44), M.wood, 0, 0.45, 0);
      add(g, box(0.4, 0.03, 0.38), M.fabric2, 0, 0.485, 0.01);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, cyl(0.018, 0.016, 0.45, 6), M.wood2, sx * 0.19, 0.225, sz * 0.19)));
      [-1, 1].forEach(sx => add(g, cyl(0.018, 0.018, 0.45, 6), M.wood2, sx * 0.19, 0.69, -0.2));
      add(g, box(0.42, 0.16, 0.025), M.wood, 0, 0.83, -0.2);
      return g;
    },
    desk(p, M) {
      const g = new THREE.Group(), { w, d } = p, dd = 0.6, zb = -d / 2 + dd / 2;
      add(g, box(w, 0.035, dd), M.wood, 0, 0.74, zb);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, box(0.035, 0.725, 0.035), M.metal, sx * (w / 2 - 0.04), 0.36, zb + sz * (dd / 2 - 0.04))));
      add(g, box(0.34, 0.02, 0.24), M.dark, -0.1, 0.77, zb + 0.05);
      const scr = add(g, box(0.34, 0.22, 0.012), M.dark, -0.1, 0.87, zb - 0.07); scr.rotation.x = -0.25;
      add(g, cyl(0.06, 0.07, 0.02, 12), M.metal, w / 2 - 0.15, 0.765, zb - 0.12);
      add(g, cyl(0.01, 0.01, 0.32, 6), M.metal, w / 2 - 0.15, 0.93, zb - 0.12);
      add(g, cyl(0.04, 0.09, 0.1, 14, true), M.shade, w / 2 - 0.15, 1.1, zb - 0.06);
      const c = B.chair(M); c.position.set(0, 0, zb + dd / 2 + 0.12); c.rotation.y = Math.PI; g.add(c);
      return g;
    },
    diningSet(p, M) {
      const g = new THREE.Group(), tr = p.table;
      add(g, cyl(tr, tr, 0.04, 32), M.wood, 0, 0.74, 0);
      add(g, cyl(0.06, 0.08, 0.7, 10), M.wood2, 0, 0.37, 0);
      add(g, cyl(tr * 0.5, tr * 0.55, 0.04, 20), M.wood2, 0, 0.02, 0);
      add(g, cyl(0.06, 0.08, 0.24, 12), M.ceramic, 0, 0.88, 0);
      add(g, blob(0.12, 1), M.plant, 0, 1.06, 0);
      const cr = tr + 0.28;
      for (let i = 0; i < p.chairs; i++) {
        const a = (i / p.chairs) * TWO_PI + Math.PI / p.chairs;
        const c = B.chair(M);
        c.position.set(Math.cos(a) * cr, 0, Math.sin(a) * cr);
        c.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        g.add(c);
      }
      return g;
    },
    kitchenRun(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, 0.1, d - 0.06), M.dark, 0, 0.05, -0.03);
      add(g, box(w, h - 0.14, d - 0.02), M.wood, 0, 0.1 + (h - 0.14) / 2, -0.01);
      add(g, box(w + 0.02, 0.04, d), M.stone, 0, h - 0.02, 0);
      const n = Math.max(2, Math.round(w / 0.6));
      for (let i = 0; i < n; i++) {
        const x = -w / 2 + (i + 0.5) * w / n;
        add(g, box(w / n - 0.02, h - 0.2, 0.015), M.fabric2, x, 0.11 + (h - 0.2) / 2, d / 2 - 0.01);
        add(g, box(0.14, 0.015, 0.02), M.metal, x, h - 0.13, d / 2 + 0.008);
      }
      // sink (left) and hob (right)
      add(g, box(0.48, 0.012, 0.36), M.metal, -w / 4, h + 0.002, 0.02);
      add(g, cyl(0.015, 0.015, 0.25, 8), M.metal, -w / 4, h + 0.125, -d / 2 + 0.1);
      const sp = add(g, cyl(0.012, 0.012, 0.16, 8), M.metal, -w / 4, h + 0.24, -d / 2 + 0.17); sp.rotation.x = Math.PI / 2;
      add(g, box(0.56, 0.01, 0.5), M.dark, w / 4, h + 0.004, 0.02);
      [[-0.13, -0.11], [0.13, -0.11], [-0.13, 0.13], [0.13, 0.13]].forEach(([x, z]) =>
        add(g, new THREE.TorusGeometry(0.07, 0.01, 6, 16).rotateX(Math.PI / 2), M.metal, w / 4 + x, h + 0.012, 0.02 + z));
      add(g, cyl(0.1, 0.1, 0.12, 16), M.metal, w / 4 + 0.13, h + 0.07, 0.15);
      add(g, cyl(0.06, 0.07, 0.18, 10), M.ceramic, -w / 2 + 0.1, h + 0.09, -0.1);
      return g;
    },
    fridge(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, h, d), M.ceramic, 0, h / 2, 0);
      add(g, box(w - 0.01, 0.008, 0.01), M.metal, 0, h * 0.68, d / 2 + 0.002);
      add(g, box(0.025, h * 0.22, 0.04), M.metal, w / 2 - 0.08, h * 0.82, d / 2 + 0.02);
      add(g, box(0.025, h * 0.3, 0.04), M.metal, w / 2 - 0.08, h * 0.45, d / 2 + 0.02);
      return g;
    },
    bathtub(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, h, d), M.ceramic, 0, h / 2, 0);
      add(g, box(w - 0.14, 0.01, d - 0.14), M.water, 0, h - 0.04, 0);
      add(g, cyl(0.02, 0.02, 0.22, 8), M.metal, -w / 2 + 0.12, h + 0.11, -d / 2 + 0.06);
      add(g, box(0.4, 0.12, 0.05), M.fabric2, w / 2 - 0.35, h + 0.0, d / 2 + 0.0).rotation.x = 0.3;
      return g;
    },
    shower(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, 0.06, d), M.ceramic, 0, 0.03, 0);
      const glass = new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.25, roughness: 0.05 });
      add(g, box(w, h - 0.06, 0.01), glass, 0, h / 2, d / 2 - 0.005).castShadow = false;
      add(g, box(0.01, h - 0.06, d), glass, w / 2 - 0.005, h / 2, 0).castShadow = false;
      add(g, cyl(0.015, 0.015, h - 0.1, 8), M.metal, -w / 2 + 0.1, (h - 0.1) / 2, -d / 2 + 0.1);
      add(g, cyl(0.1, 0.1, 0.02, 16), M.metal, -w / 2 + 0.25, h - 0.15, -d / 2 + 0.25);
      return g;
    },
    toilet(p, M) {
      const g = new THREE.Group(), { d } = p;
      add(g, cyl(0.15, 0.13, 0.22, 16), M.ceramic, 0, 0.11, 0.05);
      const bowl = add(g, cyl(0.2, 0.16, 0.18, 20), M.ceramic, 0, 0.3, 0.08); bowl.scale.z = 1.25;
      const seat = add(g, cyl(0.2, 0.2, 0.025, 20), M.ceramic, 0, 0.405, 0.08); seat.scale.z = 1.25;
      add(g, box(0.38, 0.38, 0.17), M.ceramic, 0, 0.6, -d / 2 + 0.09);
      return g;
    },
    vanity(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, h - 0.15, d), M.wood, 0, (h - 0.15) / 2 + 0.1, 0);
      add(g, box(w + 0.02, 0.04, d + 0.02), M.stone, 0, h - 0.03, 0);
      add(g, cyl(0.2, 0.15, 0.13, 20), M.ceramic, 0, h + 0.06, 0.03);
      add(g, cyl(0.012, 0.012, 0.22, 8), M.metal, 0, h + 0.1, -d / 2 + 0.07);
      add(g, box(0.2, 0.02, 0.04), M.metal, 0, h * 0.55, d / 2 + 0.02);
      add(g, cyl(0.04, 0.04, 0.12, 10), M.accent, w / 2 - 0.1, h + 0.06, 0);
      return g;
    },
    daybed(p, M) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, 0.32, d), M.wood, 0, 0.16, 0);
      add(g, box(w - 0.05, 0.16, d - 0.05), M.fabric, 0, 0.4, 0);
      add(g, box(w, h, 0.06), M.wood2, 0, h / 2, -d / 2 + 0.03);
      [-1, 0, 1].forEach(i => {
        const c = add(g, box(0.5, 0.36, 0.13), i ? M.accent : M.fabric2, i * 0.6 * (w / 2) / 1.0, 0.64, -d / 2 + 0.16);
        c.rotation.x = -0.2;
      });
      return g;
    },
    workbench(p, M, R) {
      const g = new THREE.Group(), { w, d, h } = p;
      add(g, box(w, 0.06, d), M.wood, 0, h - 0.03, 0);
      [-1, 1].forEach(sx => [-1, 1].forEach(sz => add(g, box(0.06, h - 0.06, 0.06), M.wood2, sx * (w / 2 - 0.05), (h - 0.06) / 2, sz * (d / 2 - 0.05))));
      add(g, box(w - 0.1, 0.03, d - 0.1), M.wood2, 0, 0.18, 0);
      add(g, box(0.4, 0.25, 0.3), M.accent, -w / 4, 0.32, 0);
      for (let i = 0; i < 4; i++) add(g, box(0.05 + R() * 0.15, 0.03, 0.04 + R() * 0.08), M.metal, -w / 2 + 0.2 + i * (w - 0.4) / 4, h + 0.015, (R() - 0.5) * d * 0.5, R() * 3);
      add(g, box(0.16, 0.12, 0.16), M.metal, w / 2 - 0.15, h + 0.06, d / 2 - 0.12);
      return g;
    },
    cushions(p, M) {
      const g = new THREE.Group(), r = p.r;
      add(g, cyl(0.32, 0.32, 0.04, 24), M.wood, 0, 0.3, 0);
      add(g, cyl(0.25, 0.25, 0.28, 16), M.wood2, 0, 0.14, 0);
      [-0.1, 0.06, 0.12].forEach((x, i) => add(g, cyl(0.025, 0.025, 0.06 + i * 0.02, 10), M.glow, x, 0.35 + i * 0.01, (i - 1) * 0.08).castShadow = false);
      const n = r > 1 ? 6 : 4, cr = r - 0.3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TWO_PI;
        add(g, cyl(0.28, 0.3, 0.13, 20), i % 2 ? M.accent : M.fabric2, Math.cos(a) * cr, 0.065, Math.sin(a) * cr);
      }
      return g;
    },
  };

  // ── Wall geometry helpers ─────────────────────────────────────────────────
  function innerAtFn(s) {
    const prof = (s.profile || []).filter(c => c && isFinite(c.inner));
    const base = s.diameter / 2;
    if (!prof.length) return () => base;
    return function (h) {
      if (h <= prof[0].y) return prof[0].inner;
      for (let i = 1; i < prof.length; i++) {
        if (h <= prof[i].y) {
          const a = prof[i - 1], b = prof[i], t = (h - a.y) / Math.max(1e-6, b.y - a.y);
          return a.inner + (b.inner - a.inner) * t;
        }
      }
      return s.type === 'cylinder' ? prof[prof.length - 1].inner : 0;
    };
  }
  const norm = a => ((a % TWO_PI) + TWO_PI) % TWO_PI;
  function overlaps(lo, hi, iv) {
    // intervals on the circle; compare by unwrapping around lo
    const L = iv[0], H = iv[1];
    for (const k of [-TWO_PI, 0, TWO_PI]) {
      if (lo < H + k && L + k < hi) return true;
    }
    return false;
  }

  // ── Room assembly ─────────────────────────────────────────────────────────
  function buildRoom(s, others, roomType, palette, opts) {
    opts = opts || {};
    const room = new THREE.Group();
    room.userData.furniture = true;
    if (s.type === 'vault' || roomType === 'empty' || !ROOMS[roomType]) return room;

    const M = mats(palette, !!opts.glow);
    const R = rng((s.id || 1) * 7919 + roomType.length * 31);
    const innerAt = innerAtFn(s);
    const R0 = innerAt(0.05);
    if (R0 < 0.9) return room;
    const clearR = h => innerAt(h) - 0.06;   // keep pieces off the bag faces

    // Blocked sectors (local angles): doors, neighbour intersections, windows.
    const totalH = (s.profile && s.profile.length) ? s.profile[s.profile.length - 1].y : 2;
    const openings = SuperAdobe.computeOpenings(s, totalH);
    const blocked = [];   // { lo, hi, minH } — minH: only pieces taller than this
    let doorAngle = null;
    openings.forEach(o => {
      if (o.kind === 'door') {
        if (doorAngle === null) doorAngle = o.angle;
        const half = Math.asin(Math.min(1, (o.width / 2 + 0.45) / R0));
        blocked.push({ lo: o.angle - half, hi: o.angle + half, minH: -1 });
      } else {
        const half = Math.asin(Math.min(1, (o.width / 2 + 0.1) / R0));
        blocked.push({ lo: o.angle - half, hi: o.angle + half, minH: (o.bottom || 1) - 0.05 });
      }
    });
    const th = (s.rotDeg || 0) * Math.PI / 180, ct = Math.cos(th), st = Math.sin(th);
    let wallLess = false;
    (others || []).forEach(o => {
      if (o.type === 'vault') return;
      const dx = (o.x || 0) - (s.x || 0), dz = (o.z || 0) - (s.z || 0);
      // world offset → this structure's local frame (inverse of rotation.y)
      const lx = dx * ct - dz * st, lz = dx * st + dz * ct;
      const d = Math.hypot(lx, lz), Rb = o.diameter / 2;
      const reach = R0 + Rb + (s.bagWidthCm || 50) / 100;
      if (d >= reach) return;
      if (d < 1e-3 || d + R0 <= Rb) { wallLess = true; return; }
      const c = Math.max(-1, Math.min(1, (d * d + R0 * R0 - Rb * Rb) / (2 * d * R0)));
      const half = Math.acos(c) + 0.2;
      const a = Math.atan2(lz, lx);
      blocked.push({ lo: a - half, hi: a + half, minH: -1 });
    });
    if (doorAngle === null) doorAngle = 0;
    const target = norm(doorAngle + Math.PI);   // start opposite the door

    const occupied = [];   // [lo, hi]
    let centerR = 0;       // radius claimed by centre pieces
    let minWallFront = Infinity;

    function tryWall(spec) {
      const W = spec.w, D = spec.d, H = spec.h;
      const Rh = Math.min(clearR(H), clearR(0));
      if (Rh <= W / 2 + 0.05) return null;
      const rb = Math.sqrt(Rh * Rh - (W / 2) * (W / 2));
      const rf = rb - D;
      const needFront = Math.max(spec.k === 'bed' ? -0.4 : 0.15, centerR > 0 ? centerR + 0.45 : -Infinity);
      if (rf < needFront) return null;
      const half = Math.atan2(W / 2 + 0.06, Math.max(0.05, rf));
      if (half > Math.PI * 0.9 || wallLess) return null;
      const step = 2 * Math.PI / 180;
      for (let k = 0; k <= 180; k++) {
        for (const sg of k ? [1, -1] : [1]) {
          const a = target + sg * k * step;
          const lo = a - half, hi = a + half;
          if (blocked.some(b => H > b.minH && overlaps(lo, hi, [b.lo, b.hi]))) continue;
          if (occupied.some(iv => overlaps(lo, hi, iv))) continue;
          occupied.push([lo, hi]);
          return { a, rc: rb - D / 2, rf };
        }
      }
      return null;
    }

    const program = ROOMS[roomType];
    program.forEach(base => {
      const variants = [base].concat((base.alt || []).map(v => Object.assign({}, base, v)));
      for (const spec of variants) {
        if (spec.at === 'floor') {
          const r = Math.min(spec.r, R0 * (spec.small ? 0.35 : 0.62));
          if (r < 0.3) break;
          const rug = B.rug({ r }, M);
          if (spec.small) {
            // a bath mat sits in front of the first wall piece
            const first = occupied[0];
            if (first) {
              const a = (first[0] + first[1]) / 2, rr = Math.max(0, R0 * 0.35);
              rug.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
            }
          }
          room.add(rug);
          break;
        }
        if (spec.at === 'center') {
          const limit = Math.min(R0 - 0.7, isFinite(minWallFront) ? minWallFront - 0.45 : Infinity);
          if (spec.r > limit) continue;
          const piece = B[spec.k](spec, M, R);
          room.add(piece);
          centerR = Math.max(centerR, spec.r);
          break;
        }
        const place = tryWall(spec);
        if (!place) continue;
        const piece = B[spec.k](spec, M, R);
        piece.position.set(Math.cos(place.a) * place.rc, 0, Math.sin(place.a) * place.rc);
        // local +z (front) must face the centre
        piece.rotation.y = Math.atan2(-Math.cos(place.a), -Math.sin(place.a));
        room.add(piece);
        minWallFront = Math.min(minWallFront, place.rf);
        break;
      }
    });

    // Interior lamp light for night scenes.
    if (opts.light) {
      const l = new THREE.PointLight(0xffc27a, 1.1, R0 * 3.2, 2);
      l.position.set(0, Math.min(1.8, totalH * 0.6), 0);
      room.add(l);
    }
    return room;
  }

  // Earthen floor disc inside a room (polished clay), slightly below rugs.
  function buildFloor(s, palette, opts) {
    const innerAt = innerAtFn(s);
    const r = innerAt(0.02);
    if (!(r > 0.3) || s.type === 'vault') return null;
    const M = mats(palette, !!(opts && opts.glow));
    const f = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 64), M.floor);
    f.position.y = 0.01;
    f.receiveShadow = true;
    return f;
  }

  window.Furniture = { ROOM_TYPES, ROOMS, autoRooms, buildRoom, buildFloor };
})();
