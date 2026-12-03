/**
 * blueprint.js
 * Drawings of the Layout-stage massing model (SceneBuilder.layoutGeometries):
 * front, side and back elevations, section A–A through the door axis, a top
 * (plan) view, an opening schedule and a title block, on one A3 sheet.
 *
 * Line work is real vector geometry: for each orthographic view the model's
 * silhouette, crease and boundary edges are projected and tested against a
 * CPU depth buffer (hidden-line removal); the section cut is the exact
 * intersection of the surfaces with the cutting plane, drawn as a wall band
 * one sack wide (the Layout surfaces run along the wall centreline).
 * One primitive list feeds three writers: SVG, PDF (hand-written, no
 * library) and PNG (the SVG rasterised).
 */
(function () {
  const SHEET_W = 420, SHEET_H = 297;          // A3 landscape, mm
  const SCALES = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];
  const INK = '#111', GREY = '#666', POCHE = '#c9c3b6';
  const Y = new THREE.Vector3(0, 1, 0);
  const fmt = v => (Math.round(v * 100) / 100).toFixed(2);

  // ── Model: weld all Layout surfaces into one triangle soup with an edge map ─
  function buildModel(parts, swById) {
    const map = new Map(), P = [], T = [], TS = [], TP = [];
    const vid = (x, y, z) => {
      const k = Math.round(x * 1e4) + ',' + Math.round(y * 1e4) + ',' + Math.round(z * 1e4);
      let i = map.get(k);
      if (i === undefined) { i = P.length / 3; P.push(x, y, z); map.set(k, i); }
      return i;
    };
    parts.forEach(({ id, geom, part }) => {
      const pos = geom.attributes.position, idx = geom.index;
      const n = idx ? idx.count : pos.count;
      const local = new Int32Array(pos.count);
      for (let i = 0; i < pos.count; i++) local[i] = vid(pos.getX(i), pos.getY(i), pos.getZ(i));
      for (let t = 0; t + 2 < n; t += 3) {
        const a = local[idx ? idx.getX(t) : t], b = local[idx ? idx.getX(t + 1) : t + 1], c = local[idx ? idx.getX(t + 2) : t + 2];
        if (a === b || b === c || a === c) continue;
        T.push(a, b, c); TS.push(id); TP.push(part === 'ext' ? 1 : 0);
      }
    });
    const pos = new Float32Array(P), tris = new Uint32Array(T), nT = tris.length / 3;
    // face normals
    const fn = new Float32Array(nT * 3), falt = new Float32Array(nT);   // normal, smallest altitude
    for (let t = 0; t < nT; t++) {
      const a = tris[t * 3] * 3, b = tris[t * 3 + 1] * 3, c = tris[t * 3 + 2] * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      const wx = pos[c] - pos[b], wy = pos[c + 1] - pos[b + 1], wz = pos[c + 2] - pos[b + 2];
      falt[t] = l / Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(wx, wy, wz), 1e-9);
      fn[t * 3] = nx / l; fn[t * 3 + 1] = ny / l; fn[t * 3 + 2] = nz / l;
    }
    // edges → adjacent faces
    const nV = pos.length / 3, emap = new Map(), E = [];
    for (let t = 0; t < nT; t++) {
      for (let k = 0; k < 3; k++) {
        const a = tris[t * 3 + k], b = tris[t * 3 + (k + 1) % 3];
        const key = a < b ? a * nV + b : b * nV + a;
        const e = emap.get(key);
        if (e === undefined) { emap.set(key, E.length); E.push([Math.min(a, b), Math.max(a, b), t, -1, 0]); }
        else { const r = E[e]; if (r[3] === -1) r[3] = t; else r[4] = 1; }   // r[4]: non-manifold
      }
    }
    // T-junction seams: a "boundary" edge that lies along another boundary
    // edge (rows of the shell meeting without shared vertices) is not a real
    // edge of the surface — flag it (r[5]) so it is not drawn.
    const CELL = 0.1, grid = new Map(), cellKey = (x, y, z) => Math.floor(x / CELL) + ',' + Math.floor(y / CELL) + ',' + Math.floor(z / CELL);
    const bnd = [];
    E.forEach((r, i) => { if (r[3] === -1) bnd.push(i); });
    bnd.forEach(i => {
      const [a, b] = E[i];
      const x0 = Math.min(pos[a * 3], pos[b * 3]), x1 = Math.max(pos[a * 3], pos[b * 3]);
      const y0 = Math.min(pos[a * 3 + 1], pos[b * 3 + 1]), y1 = Math.max(pos[a * 3 + 1], pos[b * 3 + 1]);
      const z0 = Math.min(pos[a * 3 + 2], pos[b * 3 + 2]), z1 = Math.max(pos[a * 3 + 2], pos[b * 3 + 2]);
      for (let x = Math.floor(x0 / CELL); x <= Math.floor(x1 / CELL); x++)
        for (let y = Math.floor(y0 / CELL); y <= Math.floor(y1 / CELL); y++)
          for (let z = Math.floor(z0 / CELL); z <= Math.floor(z1 / CELL); z++) {
            const k = x + ',' + y + ',' + z;
            if (!grid.has(k)) grid.set(k, []);
            grid.get(k).push(i);
          }
    });
    const onSeg = (px, py, pz, j) => {
      const [a, b] = E[j];
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
      const dx = pos[b * 3] - ax, dy = pos[b * 3 + 1] - ay, dz = pos[b * 3 + 2] - az;
      const L2 = dx * dx + dy * dy + dz * dz || 1e-12;
      const t = ((px - ax) * dx + (py - ay) * dy + (pz - az) * dz) / L2;
      if (t < -1e-3 || t > 1 + 1e-3) return false;
      return Math.hypot(ax + dx * t - px, ay + dy * t - py, az + dz * t - pz) < 3e-4;
    };
    bnd.forEach(i => {
      const [a, b, t0] = E[i];
      const mx = (pos[a * 3] + pos[b * 3]) / 2, my = (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, mz = (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2;
      const cand = grid.get(cellKey(mx, my, mz)) || [];
      if (cand.some(j => j !== i && E[j][2] !== t0 && TS[E[j][2]] === TS[t0] && TP[E[j][2]] === TP[t0] && onSeg(mx, my, mz, j))) E[i][5] = 1;
    });
    return { pos, tris, tsid: TS, tpart: TP, fn, falt, edges: E, swById };
  }

  // ── One orthographic view ────────────────────────────────────────────────
  // view = { f (look direction), u (screen up) [, clip: {n, d}] } — points with
  // n·p < d are cut away (section). Returns 2D polylines in model metres.
  function renderView(model, view) {
    const f = view.f.clone().normalize(), u = view.u.clone().normalize();
    const r = new THREE.Vector3().crossVectors(f, u).normalize();
    const { pos, tris, fn, falt, edges } = model, nV = pos.length / 3, nT = tris.length / 3;
    const X = new Float32Array(nV), Yp = new Float32Array(nV), Z = new Float32Array(nV), S = new Float32Array(nV);
    const clip = view.clip;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < nV; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      X[i] = x * r.x + y * r.y + z * r.z;
      Yp[i] = x * u.x + y * u.y + z * u.z;
      Z[i] = x * f.x + y * f.y + z * f.z;
      S[i] = clip ? x * clip.n.x + y * clip.n.y + z * clip.n.z - clip.d : 1;
      if (S[i] >= 0) {
        if (X[i] < minX) minX = X[i]; if (X[i] > maxX) maxX = X[i];
        if (Yp[i] < minY) minY = Yp[i]; if (Yp[i] > maxY) maxY = Yp[i];
      }
    }
    // section cut: exact intersection of every triangle with the plane
    const cuts = [];
    if (clip) {
      for (let t = 0; t < nT; t++) {
        const v = [tris[t * 3], tris[t * 3 + 1], tris[t * 3 + 2]], pts = [];
        for (let k = 0; k < 3; k++) {
          const a = v[k], b = v[(k + 1) % 3], sa = S[a], sb = S[b];
          if ((sa < 0) !== (sb < 0)) {
            const q = sa / (sa - sb);
            pts.push([X[a] + (X[b] - X[a]) * q, Yp[a] + (Yp[b] - Yp[a]) * q]);
          }
        }
        if (pts.length === 2) {
          cuts.push({ sid: model.tsid[t], ext: model.tpart[t] === 1, a: pts[0], b: pts[1] });
          pts.forEach(p => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
        }
      }
    }
    if (!isFinite(minX)) return { lines: [], cuts: [], box: null, r, u, f, test: () => false };
    // depth buffer (CPU raster, ~1600 px on the long side)
    const span = Math.max(maxX - minX, maxY - minY, 0.5);
    const ps = span / 1600, pad = 3;
    const W = Math.ceil((maxX - minX) / ps) + pad * 2 + 1, H = Math.ceil((maxY - minY) / ps) + pad * 2 + 1;
    const zb = new Float32Array(W * H).fill(Infinity);
    const toPx = i => [(X[i] - minX) / ps + pad, (maxY - Yp[i]) / ps + pad];
    for (let t = 0; t < nT; t++) {
      const a = tris[t * 3], b = tris[t * 3 + 1], c = tris[t * 3 + 2];
      if (S[a] < 0 && S[b] < 0 && S[c] < 0) continue;
      const [ax, ay] = toPx(a), [bx, by] = toPx(b), [cx, cy] = toPx(c);
      const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      if (Math.abs(area) < 1e-9) continue;
      const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
      const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const sx = px + 0.5, sy = py + 0.5;
          let w0 = ((bx - sx) * (cy - sy) - (by - sy) * (cx - sx)) / area;
          let w1 = ((cx - sx) * (ay - sy) - (cy - sy) * (ax - sx)) / area;
          let w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
          if (clip && w0 * S[a] + w1 * S[b] + w2 * S[c] < 0) continue;
          const z = w0 * Z[a] + w1 * Z[b] + w2 * Z[c];
          const k = py * W + px;
          if (z < zb[k]) zb[k] = z;
        }
      }
    }
    const eps = ps * 4 + 0.01;
    const visible = (x, y, z) => {
      const px = Math.floor((x - minX) / ps + pad), py = Math.floor((maxY - y) / ps + pad);
      let far = -Infinity;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const qx = px + i, qy = py + j;
        if (qx < 0 || qy < 0 || qx >= W || qy >= H) return true;
        far = Math.max(far, zb[qy * W + qx]);
      }
      return z <= far + eps;
    };
    // feature edges → visible sub-segments
    const creaseCos = Math.cos(35 * Math.PI / 180);
    const segs = [];
    edges.forEach(([a, b, t0, t1, nm, seam]) => {
      if (seam) return;
      let draw = t1 === -1 || nm;
      if (!draw) {
        const d0 = fn[t0 * 3] * f.x + fn[t0 * 3 + 1] * f.y + fn[t0 * 3 + 2] * f.z;
        const d1 = fn[t1 * 3] * f.x + fn[t1 * 3 + 1] * f.y + fn[t1 * 3 + 2] * f.z;
        const dot = fn[t0 * 3] * fn[t1 * 3] + fn[t0 * 3 + 1] * fn[t1 * 3 + 1] + fn[t0 * 3 + 2] * fn[t1 * 3 + 2];
        // sliver triangles (thin trim rows) have unreliable normals: no crease there
        const sliver = falt[t0] < 0.012 || falt[t1] < 0.012;
        draw = (d0 > 0) !== (d1 > 0) || (dot < creaseCos && !sliver);
      }
      if (!draw) return;
      if (S[a] < 0 && S[b] < 0) return;
      const lenPx = Math.hypot(X[b] - X[a], Yp[b] - Yp[a]) / ps;
      const n = Math.max(2, Math.ceil(lenPx / 1.5));
      let run = null;
      for (let k = 0; k <= n; k++) {
        const q = k / n;
        const x = X[a] + (X[b] - X[a]) * q, y = Yp[a] + (Yp[b] - Yp[a]) * q;
        const z = Z[a] + (Z[b] - Z[a]) * q, s = S[a] + (S[b] - S[a]) * q;
        const ok = s >= 0 && visible(x, y, z);
        if (ok) { if (!run) run = [[x, y]]; else run[1] = [x, y]; }
        if ((!ok || k === n) && run) { if (run[1]) segs.push(run); run = null; }
      }
    });
    // visibility of any world point against this view (used for course lines)
    const test = p => {
      if (clip && p.x * clip.n.x + p.y * clip.n.y + p.z * clip.n.z - clip.d < 0) return false;
      return visible(p.x * r.x + p.y * r.y + p.z * r.z, p.x * u.x + p.y * u.y + p.z * u.z, p.x * f.x + p.y * f.y + p.z * f.z);
    };
    return { lines: chain(segs), cuts, box: { minX, maxX, minY, maxY }, r, u, f, test };
  }

  // Join 2-point segments that share endpoints into polylines.
  function chain(segs) {
    const key = p => Math.round(p[0] * 2000) + ',' + Math.round(p[1] * 2000);
    const at = new Map();
    segs.forEach((s, i) => [0, 1].forEach(e => {
      const k = key(s[e]);
      if (!at.has(k)) at.set(k, []);
      at.get(k).push(i);
    }));
    const used = new Uint8Array(segs.length), out = [];
    const next = (p, from) => {
      const l = at.get(key(p)) || [];
      for (const j of l) if (!used[j] && j !== from) return j;
      return -1;
    };
    segs.forEach((s, i) => {
      if (used[i]) return;
      used[i] = 1;
      const line = [s[0], s[1]];
      for (let dir = 0; dir < 2; dir++) {
        let tip = dir ? line[0] : line[line.length - 1];
        for (let j = next(tip, -1); j !== -1; j = next(tip, -1)) {
          used[j] = 1;
          const o = segs[j], far = key(o[0]) === key(tip) ? o[1] : o[0];
          if (dir) line.unshift(far); else line.push(far);
          tip = far;
        }
      }
      out.push(line);
    });
    return out;
  }

  // ── Drawing primitives (sheet mm, y down) ────────────────────────────────
  function Sheet() { this.p = []; }
  Sheet.prototype.line = function (pts, o) { o = o || {}; this.p.push({ t: 'pl', pts, w: o.w || 0.25, c: o.c || INK, dash: o.dash || null, cap: o.cap || 'round', fill: o.fill || null, close: !!o.close }); };
  Sheet.prototype.rect = function (x, y, w, h, o) { this.line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], Object.assign({ close: true }, o)); };
  Sheet.prototype.text = function (x, y, s, o) { o = o || {}; this.p.push({ t: 'tx', x, y, s: String(s), size: o.size || 2.5, anchor: o.anchor || 'start', bold: !!o.bold, rot: o.rot || 0, c: o.c || INK }); };

  // aligned dimension between sheet points a and b, offset `off` mm along the
  // left normal of a→b (negative = the other side); label above the line
  function dim(sh, a, b, off, label, o) {
    o = o || {};
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
    if (L < 0.5) return;
    const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;          // left normal (y down)
    const sg = off >= 0 ? 1 : -1;
    const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off];
    const ext = p => sh.line([[p[0] + nx * sg * 1, p[1] + ny * sg * 1], [p[0] + nx * (off + sg * 1.5), p[1] + ny * (off + sg * 1.5)]], { w: 0.13, c: GREY });
    ext(a); ext(b);
    sh.line([[A[0] - ux * 1.5, A[1] - uy * 1.5], [B[0] + ux * 1.5, B[1] + uy * 1.5]], { w: 0.15, c: GREY });
    [A, B].forEach(p => sh.line([[p[0] - (ux + nx) * 1.1, p[1] - (uy + ny) * 1.1], [p[0] + (ux + nx) * 1.1, p[1] + (uy + ny) * 1.1]], { w: 0.35 }));
    const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, size = o.size || 2.2;
    if (o.after) {                                              // short dim: label past the end
      const far = (B[0] - A[0]) * ux + (B[1] - A[1]) * uy >= 0 ? B : A;
      sh.text(far[0] + ux * 2.5, far[1] + uy * 2.5 + size * 0.35, label, { size, anchor: ux < 0 ? 'end' : 'start' });
    } else if (Math.abs(ux) >= Math.abs(uy)) {
      sh.text(mx, sg > 0 ? my - 1.0 : my + size + 0.8, label, { size, anchor: 'middle' });
    } else {
      const left = (nx * sg) < 0;                              // dimension line lies left of the feature
      sh.text(left ? mx - 1.0 : mx + 1.0 + size, my, label, { size, anchor: 'middle', rot: 90 });
    }
  }

  // ── Build the sheet ──────────────────────────────────────────────────────
  function generate(opts) {
    opts = opts || {};
    const step = opts.step === 2 ? 2 : 1;               // 1 = Layout, 2 = Layering
    const structures = window.DesignState.structures();
    const selId = window.DesignState.selectedId();
    const built = structures.filter(s => (s.type === 'vault' ? (s.profile.half || []) : (s.profile || [])).length);
    if (!built.length) throw new Error('Nothing to draw yet.');
    const parts = window.SceneBuilder.layoutGeometries(structures);
    if (!parts.length) throw new Error('Nothing to draw yet.');
    const swById = {};
    structures.forEach(s => { swById[s.id] = s.bagWidthCm / 100; });
    const model = buildModel(parts, swById);
    parts.forEach(p => p.geom.dispose());

    // primary structure: the selected dome/cylinder, else the first one
    const isRound = s => (s.type === 'dome' || s.type === 'cylinder') && s.profile.length;
    const prim = structures.find(s => s.id === selId && isRound(s)) || structures.find(isRound) || built[0];
    const primOps = isRound(prim) ? SuperAdobe.computeOpenings(prim, prim.profile[prim.profile.length - 1].y) : [];
    const door = primOps.find(o => o.kind === 'door');
    const rot = (prim.rotDeg || 0) * Math.PI / 180;
    const dirOf = a => new THREE.Vector3(1, 0, 0).applyAxisAngle(Y, -a).applyAxisAngle(Y, rot);
    const d = dirOf(door ? door.angle : 0);                       // door axis (world, outward)
    // ground under the primary = lowest point of its model
    let g0 = Infinity;
    for (let t = 0; t < model.tsid.length; t++) if (model.tsid[t] === prim.id) for (let k = 0; k < 3; k++) g0 = Math.min(g0, model.pos[model.tris[t * 3 + k] * 3 + 1]);
    if (!isFinite(g0)) g0 = 0;
    const C = new THREE.Vector3(prim.x || 0, g0, prim.z || 0);
    const side = new THREE.Vector3().crossVectors(d, Y).normalize();

    const views = {
      front: renderView(model, { f: d.clone().negate(), u: Y }),
      side: renderView(model, { f: side, u: Y }),
      back: renderView(model, { f: d, u: Y }),
      section: renderView(model, { f: side, u: Y, clip: { n: side, d: side.dot(C) } }),
      plan: renderView(model, { f: Y.clone().negate(), u: d.clone().negate() }),
    };

    // ── sheet layout ──
    const M = 10, TB_W = 125;
    const cells = {
      front:   { x: M + 2,       y: M + 2,  w: 130, h: 132 },
      side:    { x: M + 136,     y: M + 2,  w: 130, h: 132 },
      back:    { x: M + 270,     y: M + 2,  w: 128, h: 132 },
      section: { x: M + 2,       y: M + 138, w: 130, h: 135 },
      plan:    { x: M + 136,     y: M + 138, w: 130, h: 135 },
    };
    const DIM_PAD = 18, TITLE_PAD = 9;
    // one scale for every view: the smallest standard 1:n that fits all
    let denom = SCALES[SCALES.length - 1];
    for (const n of SCALES) {
      const k = 1000 / n;
      const fits = Object.keys(views).every(v => {
        const b = views[v].box; if (!b) return true;
        return (b.maxX - b.minX) * k <= cells[v].w - 2 * DIM_PAD && (b.maxY - b.minY) * k <= cells[v].h - 2 * DIM_PAD - TITLE_PAD;
      });
      if (fits) { denom = n; break; }
    }
    const k = 1000 / denom;
    const sh = new Sheet();

    // frame
    sh.rect(M - 4, M - 4, SHEET_W - 2 * (M - 4), SHEET_H - 2 * (M - 4), { w: 0.6 });
    sh.rect(M - 2.5, M - 2.5, SHEET_W - 2 * (M - 2.5), SHEET_H - 2 * (M - 2.5), { w: 0.15 });

    // place a view: returns a mapper model(X, Y) → sheet
    const place = (v, title) => {
      const V = views[v], c = cells[v], b = V.box;
      const tx = c.x + c.w / 2, ty = c.y + c.h - 2;
      sh.text(tx, ty, title, { size: 3.2, bold: true, anchor: 'middle' });
      sh.line([[tx - 30, ty + 1.2], [tx + 30, ty + 1.2]], { w: 0.35 });
      sh.text(tx, ty + 4.6, `SCALE 1:${denom}`, { size: 2.2, anchor: 'middle', c: GREY });
      if (!b) return null;
      const ox = c.x + c.w / 2 - (b.maxX - b.minX) * k / 2;
      const oy = c.y + (c.h - TITLE_PAD) / 2 - (b.maxY - b.minY) * k / 2;
      const m = (x, y) => [ox + (x - b.minX) * k, oy + (b.maxY - y) * k];
      m.V = V; m.b = b;
      return m;
    };
    const drawLines = (m, w) => m.V.lines.forEach(l => sh.line(l.map(p => m(p[0], p[1])), { w: w || 0.3 }));
    const proj = (V, p) => [p.dot(V.r), p.dot(V.u)];
    const groundLine = (m, w) => {
      const b = m.b, gy = proj(m.V, C)[1];
      const a = m(b.minX - 1.0, gy), e = m(b.maxX + 1.0, gy);
      sh.line([a, e], { w: w || 0.6 });
      // earth hatch under the ground line
      for (let x = a[0] + 2; x < e[0] - 1; x += 2.5) sh.line([[x, a[1] + 0.3], [x - 1.6, a[1] + 1.9]], { w: 0.12, c: GREY });
      return gy;
    };
    const Ri = prim.diameter / 2, sw = prim.bagWidthCm / 100;

    // ── Step 2 (Layering): the courses ──────────────────────────────────────
    // Each round structure's courses in world space: ring i at height c.y,
    // centreline radius c.r, cut by its openings and neighbours exactly as
    // the Layering stage builds them (null = course inside a neighbour).
    const TWO = Math.PI * 2;
    const groundOf = id => {
      let g = Infinity;
      for (let t = 0; t < model.tsid.length; t++) if (model.tsid[t] === id) for (let q = 0; q < 3; q++) g = Math.min(g, model.pos[model.tris[t * 3 + q] * 3 + 1]);
      return isFinite(g) ? g : 0;
    };
    const inGaps = (a, gaps) => gaps.some(([g0, g1]) => g1 - g0 >= TWO - 1e-9 || ((a - g0) % TWO + TWO) % TWO <= g1 - g0 + 1e-9);
    const courseInfo = {};
    if (step === 2) structures.forEach(st => {
      if (!isRound(st)) return;
      const prof = st.profile, ch = st.courseHeightCm / 100;
      const ops = SuperAdobe.computeOpenings(st, prof[prof.length - 1].y);
      const others = structures.filter(o => o.id !== st.id);
      const swS = st.bagWidthCm / 100, Rfn = SuperAdobe.wallMidRadius(prof, swS);
      courseInfo[st.id] = {
        prof, ch, sw: swS, rot: (st.rotDeg || 0) * Math.PI / 180, Rfn,
        lifts: prof.map(c => SuperAdobe.courseLifts(c.y, ops, ch)),
        c: new THREE.Vector3(st.x || 0, groundOf(st.id), st.z || 0),
        gaps: prof.map((c, i) => {
          const ig = SuperAdobe.intersectionGaps(st, others, c.y, c.r, i);
          return ig === null ? null : SuperAdobe.openingGaps(c.y, c.r, ops, i, ch).concat(ig);
        }),
      };
    });
    // Woven arch coils: course i at local angle a climbs over an opening's
    // form (SuperAdobe.courseLifts, as in the Layering stage) → its centre
    // height and radius there; plain courses keep (c.y, c.r).
    const liftAt = (ci, i, a, R) => {
      const c = ci.prof[i], r = R != null ? R : c.r;
      for (const L of ci.lifts[i]) {
        const da = Math.atan2(Math.sin(a - L.angle), Math.cos(a - L.angle)), sArc = da * r;
        if (Math.abs(sArc) >= L.sMax) continue;
        const yy = L.f(sArc), R0 = ci.Rfn(c.y), R1 = ci.Rfn(yy);
        return { y: yy, r: r + (R0 != null && R1 != null ? R1 - R0 : 0) };
      }
      return { y: c.y, r };
    };
    const ringPoint = (ci, a, R, y) => new THREE.Vector3(Math.cos(a) * R, y, Math.sin(a) * R).applyAxisAngle(Y, ci.rot).add(ci.c);
    // bed joints (top of each course, under the next) as visible polylines of a view
    const drawCourses = (m, w) => {
      Object.values(courseInfo).forEach(ci => {
        for (let i = 0; i + 1 < ci.prof.length; i++) {
          const g0 = ci.gaps[i], g1 = ci.gaps[i + 1];
          if (!g0 || !g1) continue;
          const gaps = g0.concat(g1), c = ci.prof[i], nx = ci.prof[i + 1];
          const R = (c.r + nx.r) / 2, y = c.y + ci.ch / 2;
          const N = Math.max(120, Math.round(R * 90));
          let run = [];
          const flush = () => { if (run.length > 1) sh.line(run, { w: w || 0.12 }); run = []; };
          for (let q = 0; q <= N; q++) {
            const a = q / N * TWO;
            const L = liftAt(ci, i, a, R);
            const P = ringPoint(ci, a, L.r, L.y + ci.ch / 2);
            if (!inGaps(a, gaps) && m.V.test(P)) run.push(m(...proj(m.V, P))); else flush();
          }
          flush();
        }
      });
    };
    // one bag in section: stadium of width w (m, along screen x) and height ch
    const bagSection = (m, X, Yc, w, ch) => {
      const [cx, cy] = m(X, Yc), hw = w * k / 2, hh = ch * k / 2, rr = Math.min(hw, hh);
      const pts = [];
      for (let q = 0; q <= 8; q++) { const a = -Math.PI / 2 + q / 8 * Math.PI; pts.push([cx + hw - rr + Math.cos(a) * rr, cy + Math.sin(a) * hh]); }
      for (let q = 0; q <= 8; q++) { const a = Math.PI / 2 + q / 8 * Math.PI; pts.push([cx - hw + rr + Math.cos(a) * rr, cy + Math.sin(a) * hh]); }
      sh.line(pts, { w: 0.18, close: true, fill: POCHE });
    };
    const dot = (x, y, r) => {
      const pts = [];
      for (let q = 0; q < 8; q++) pts.push([x + Math.cos(q / 8 * TWO) * r, y + Math.sin(q / 8 * TWO) * r]);
      sh.line(pts, { w: 0.05, close: true, fill: INK });
    };

    // openings of the primary facing a view → tag + W/H dimensions
    const primMid = prim.profile.length ? SuperAdobe.wallMidRadius(prim.profile, sw) : null;
    const tagOf = (o, i) => (o.kind === 'door' ? 'D' : 'W') + (primOps.filter((q, j) => q.kind === o.kind && j <= i).length);
    const openingDims = (m, f) => {
      if (!primMid) return;
      primOps.forEach((o, i) => {
        const od = dirOf(o.angle);
        if (od.dot(f) > -0.7) return;                           // not facing the viewer
        const R = primMid((o.bottom + o.top) / 2) || Ri;
        const cen = C.clone().addScaledVector(od, R + sw / 2);
        const [cx] = proj(m.V, cen), gy = proj(m.V, C)[1];
        const yb = gy + o.bottom, yt = gy + o.top, hw = o.width / 2;
        dim(sh, m(cx - hw, yt), m(cx + hw, yt), 4, fmt(o.width));
        dim(sh, m(cx + hw, yb), m(cx + hw, yt), -4, fmt(o.top - o.bottom));
        sh.text(m(cx, (yb + yt) / 2)[0], m(cx, (yb + yt) / 2)[1] + 1, tagOf(o, i), { size: 2.6, bold: true, anchor: 'middle' });
      });
    };
    const overall = (m, gy) => {
      const b = m.b;
      dim(sh, m(b.minX, gy), m(b.maxX, gy), -(DIM_PAD - 7), fmt(b.maxX - b.minX));
      dim(sh, m(b.minX, gy), m(b.minX, b.maxY), DIM_PAD - 7, fmt(b.maxY - gy));
    };

    // elevations
    [['front', 'FRONT ELEVATION'], ['side', 'SIDE ELEVATION'], ['back', 'BACK ELEVATION']].forEach(([v, title]) => {
      const m = place(v, title);
      if (!m) return;
      drawLines(m, 0.3);
      if (step === 2) drawCourses(m, 0.1);
      const gy = groundLine(m);
      overall(m, gy);
      openingDims(m, views[v].f);
    });

    // section A–A
    {
      const m = place('section', 'SECTION A–A');
      if (m) {
        drawLines(m, 0.18);                                       // beyond the cut
        if (step === 2) drawCourses(m, 0.08);                    // courses seen beyond
        const gy = groundLine(m, 0.7);
        // Step 2: the dome walls cut course by course — every bag in section,
        // stepping in as the dome rises, double barbed wire in each bed joint
        const stepped = {};
        if (step === 2) {
          const n = side, dpl = side.dot(C), t = new THREE.Vector3().crossVectors(n, Y).normalize();
          Object.keys(courseInfo).forEach(id => {
            const ci = courseInfo[id];
            stepped[id] = true;
            const h = n.x * ci.c.x + n.z * ci.c.z - dpl;
            const drawn = {};
            ci.prof.forEach((c, i) => {
              if (!ci.gaps[i] || Math.abs(h) >= c.r) return;
              const half = Math.sqrt(c.r * c.r - h * h), w = Math.min(3 * ci.sw, ci.sw * c.r / half);
              [-1, 1].forEach(sg => {
                let P = ci.c.clone().addScaledVector(n, -h).addScaledVector(t, sg * half);
                const v = P.clone().sub(ci.c).applyAxisAngle(Y, -ci.rot), a = Math.atan2(v.z, v.x);
                if (inGaps(a, ci.gaps[i])) return;
                const L = liftAt(ci, i, a);                   // arch coil: raised over the form
                if (L.y !== c.y && Math.abs(h) < L.r) P = ci.c.clone().addScaledVector(n, -h).addScaledVector(t, sg * Math.sqrt(L.r * L.r - h * h));
                const [X] = proj(m.V, P), Yc = ci.c.y + L.y;
                bagSection(m, X, Yc, w, ci.ch);
                drawn[sg + ':' + i] = [X, Yc];
              });
            });
            // wire: two strands in the joint between two built courses
            Object.keys(drawn).forEach(key => {
              const [sg, i] = key.split(':').map(Number);
              const up = drawn[sg + ':' + (i + 1)];
              if (up === undefined) return;
              const [X0, y0] = drawn[key], [X1, y1] = up;
              if (y1 - y0 > ci.ch * 1.5) return;                // a raised coil does not rest here
              const X = (X0 + X1) / 2, yj = y0 + ci.ch / 2;
              const sp = Math.min(0.05, Math.max(0.015, (ci.sw - ci.ch) / 4));
              [-sp, sp].forEach(o => { const q = m(X + o, yj); dot(q[0], q[1], 0.22); });
            });
          });
          // gravel-trench foundation under the primary's base ring
          const cx0 = proj(m.V, C)[0], gy0 = proj(m.V, C)[1];
          [-1, 1].forEach(sg => {
            const xa = cx0 + sg * (Ri - 0.1), xb = cx0 + sg * (Ri + sw + 0.05);
            const p1 = m(Math.min(xa, xb), gy0), p2 = m(Math.max(xa, xb), gy0 - 0.3);
            sh.rect(p1[0], p1[1], p2[0] - p1[0], p2[1] - p1[1], { w: 0.25, fill: '#e4dfd3' });
            for (let x = p1[0] + 0.8; x < p2[0]; x += 1.6) for (let y = p1[1] + 0.8; y < p2[1]; y += 1.4) dot(x + ((y * 7) % 0.6), y, 0.12);
          });
          const pr = m(cx0 + Ri + sw + 0.05, gy0 - 0.3);
          sh.text(pr[0] + 1.5, pr[1] + 0.5, 'gravel trench 0.30', { size: 1.8, c: GREY });
          const ch0 = prim.courseHeightCm / 100, nC = prim.profile.length;
          const cl = cells.section;
          sh.text(cl.x + 2, cl.y + 4, `${nC} courses @ ${fmt(ch0)} m · sack ${fmt(sw)} m wide`, { size: 2.2, bold: true });
          sh.text(cl.x + 2, cl.y + 7.4, 'Each bag cut in section; •• = double barbed wire in every bed joint.', { size: 1.8, c: GREY });
        }
        // cut walls: band one sack wide, outlined (two strokes, butt caps).
        // Step 2 draws the dome walls as bags above, so only the doorway
        // extension (and vaults) are banded there.
        const bySid = {};
        m.V.cuts.forEach(c => { if (stepped[c.sid] && !c.ext) return; (bySid[c.sid] = bySid[c.sid] || []).push([c.a, c.b]); });
        Object.keys(bySid).forEach(sid => {
          const wmm = (swById[sid] || 0.5) * k;
          chain(bySid[sid]).forEach(l => {
            const pts = l.map(p => m(p[0], p[1]));
            sh.line(pts, { w: wmm, c: INK, cap: 'butt' });
            sh.line(pts, { w: Math.max(0.2, wmm - 0.7), c: POCHE, cap: 'butt' });
          });
        });
        // dimensions of the primary on the cut: clear span, outer span, wall,
        // inner and outer height at the crown
        const cx = proj(m.V, C)[0];
        let top = -Infinity;
        m.V.cuts.forEach(c => { if (String(c.sid) === String(prim.id)) top = Math.max(top, c.a[1], c.b[1]); });
        // section plane contains d: screen x grows along ±d
        const sx = Math.sign(d.dot(m.V.r)) || 1;
        const dOff = step === 2 ? 3 : 0;
        dim(sh, m(cx - Ri, gy), m(cx + Ri, gy), -6 - dOff, `${fmt(2 * Ri)} clear`);
        dim(sh, m(cx - Ri - sw, gy), m(cx + Ri + sw, gy), -12 - dOff, `${fmt(2 * (Ri + sw))} overall`);
        // wall thickness at the base of the back wall, label outside the wall
        dim(sh, m(cx - sx * Ri, gy + 0.6), m(cx - sx * (Ri + sw), gy + 0.6), 0.01, `${fmt(sw)} wall`, { size: 2, after: true });
        if (isFinite(top)) {
          const b = m.b;
          dim(sh, m(b.minX, gy), m(b.minX, top - sw / 2), 6, `${fmt(top - sw / 2 - gy)} inside`);
          dim(sh, m(b.minX, gy), m(b.minX, top + sw / 2), 12, fmt(top + sw / 2 - gy));
        }
        if (door) {
          // door opening height on the cut door wall
          const xw = cx + sx * (Ri + sw / 2);
          dim(sh, m(xw, gy + door.bottom), m(xw, gy + door.top), sx > 0 ? -3 : 3, fmt(door.top - door.bottom), { size: 2 });
        }
      }
    }

    // plan (top view)
    {
      const m = place('plan', 'PLAN (TOP VIEW)');
      if (m) {
        drawLines(m, 0.3);
        if (step === 2) drawCourses(m, 0.08);
        // footprints of every dome/cylinder under the roof: inner floor and
        // outer base face (hidden → dashed)
        structures.forEach(s => {
          if (!isRound(s)) return;
          const c = new THREE.Vector3(s.x || 0, 0, s.z || 0), [px, py] = proj(m.V, c);
          [s.diameter / 2, s.diameter / 2 + s.bagWidthCm / 100].forEach((rad, j) => {
            const pts = [];
            for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2; pts.push(m(px + rad * Math.cos(a), py + rad * Math.sin(a))); }
            sh.line(pts, { w: j ? 0.2 : 0.15, dash: j ? [2, 1] : [1, 1], c: j ? INK : GREY });
          });
          const lp = m(px, py);
          sh.text(lp[0], lp[1] + 1, s.name, { size: 2.4, bold: true, anchor: 'middle' });
          sh.text(lp[0], lp[1] + 4.2, `floor Ø ${fmt(s.diameter)}`, { size: 2, anchor: 'middle', c: GREY });
        });
        const b = m.b;
        dim(sh, m(b.minX, b.minY), m(b.maxX, b.minY), -(DIM_PAD - 7), fmt(b.maxX - b.minX));
        dim(sh, m(b.minX, b.minY), m(b.minX, b.maxY), DIM_PAD - 7, fmt(b.maxY - b.minY));
        const [pcx, pcy] = proj(m.V, C);
        if (isRound(prim)) dim(sh, m(pcx - Ri - sw, pcy + Ri + sw), m(pcx + Ri + sw, pcy + Ri + sw), 5, `Ø ${fmt(2 * (Ri + sw))} outside`);
        // doorway extension length, along the door axis (screen −y)
        if (door && prim.type === 'dome' && SuperAdobe.entranceType(prim) !== 'none') {
          const L = prim.corridorLen || 1.2;
          const xr = pcx + door.width / 2 + sw + 0.1;
          dim(sh, m(xr, pcy - Ri - sw), m(xr, pcy - Ri - sw - L), 4, fmt(L));
        }
        // section line A–A (through the centre, along the door axis)
        const ext = Ri + sw + (prim.corridorLen || 0) + 0.8;
        const A1 = m(pcx, pcy + ext), A2 = m(pcx, pcy - ext);
        sh.line([A1, A2], { w: 0.25, dash: [6, 1.2, 1, 1.2] });
        // arrows show the looking direction (side vector, screen x)
        const ax = Math.sign(side.dot(m.V.r)) || 1;
        [A1, A2].forEach(p => {
          sh.line([[p[0], p[1]], [p[0] + ax * 4, p[1]]], { w: 0.35 });
          sh.line([[p[0] + ax * 4, p[1]], [p[0] + ax * 2.6, p[1] - 0.9], [p[0] + ax * 2.6, p[1] + 0.9]], { w: 0.2, close: true, fill: INK });
          sh.text(p[0] - ax * 2.2, p[1] + 1, 'A', { size: 3, bold: true, anchor: 'middle' });
        });
        // entry label beside the door / extension mouth
        if (door) {
          const yy = pcy - Ri - sw - (SuperAdobe.entranceType(prim) !== 'none' ? (prim.corridorLen || 1.2) : 0) * 0.6;
          const dp = m(pcx - door.width / 2 - sw - 0.25, yy);
          sh.text(dp[0], dp[1], 'ENTRY', { size: 2.2, anchor: 'end', bold: true, c: GREY });
        }
      }
    }

    // ── opening schedule + title block (right column, bottom) ──
    {
      const x0 = SHEET_W - M - TB_W + 2, y0 = M + 138, w = TB_W - 4;
      sh.text(x0, y0 + 3, 'OPENING SCHEDULE', { size: 3, bold: true });
      const cols = [0, 22, 38, 64, 80, 96, 110];
      const head = ['Ref', 'Type', 'Head', 'Width', 'Height', 'Sill', 'Bearing'];
      head.forEach((h, i) => sh.text(x0 + cols[i], y0 + 8.5, h, { size: 2.1, bold: true }));
      sh.line([[x0, y0 + 9.8], [x0 + w, y0 + 9.8]], { w: 0.25 });
      const rows = [];
      structures.forEach(s => {
        if (!isRound(s)) return;
        const ops = SuperAdobe.computeOpenings(s, s.profile[s.profile.length - 1].y);
        let nd = 0, nw = 0;
        const multi = structures.filter(isRound).length > 1;
        ops.forEach(o => {
          const ref = (o.kind === 'door' ? 'D' + (++nd) : 'W' + (++nw));
          const bearing = ((((s.rotDeg || 0) - o.angle * 180 / Math.PI) % 360) + 360) % 360;
          rows.push([(multi ? s.name.slice(0, 7) + ' ' : '') + ref, o.kind === 'door' ? 'Door' : 'Window',
            o.shape === 'circle' ? 'round' : o.headShape, fmt(o.width), fmt(o.top - o.bottom), fmt(o.bottom), Math.round(bearing) + '°']);
        });
      });
      const maxRows = 12;
      rows.slice(0, maxRows).forEach((r, j) => r.forEach((c, i) => sh.text(x0 + cols[i], y0 + 14 + j * 3.6, c, { size: 2.1 })));
      if (!rows.length) sh.text(x0, y0 + 14, 'No openings.', { size: 2.1, c: GREY });
      if (rows.length > maxRows) sh.text(x0, y0 + 14 + maxRows * 3.6, `+ ${rows.length - maxRows} more`, { size: 2.1, c: GREY });
      sh.text(x0, y0 + 18 + Math.min(Math.max(rows.length, 1), maxRows + (rows.length > maxRows ? 1 : 0)) * 3.6, 'Width × height of the opening form; sill and height above finished ground. Bearing = rotation of the opening in plan.', { size: 1.7, c: GREY });

      // title block
      const tbY = SHEET_H - M - 66, tbH = 64, tx = SHEET_W - M - TB_W;
      sh.rect(tx, tbY, TB_W, tbH, { w: 0.5 });
      const row = (y) => sh.line([[tx, y], [tx + TB_W, y]], { w: 0.2 });
      const project = (opts.projectName || window.DesignState.projectName || 'Untitled superadobe project').trim() || 'Untitled superadobe project';
      sh.text(tx + 3, tbY + 5, 'PROJECT', { size: 1.8, c: GREY });
      sh.text(tx + 3, tbY + 11, project.slice(0, 48), { size: 4.2, bold: true });
      row(tbY + 14);
      sh.text(tx + 3, tbY + 18.5, 'DRAWING', { size: 1.8, c: GREY });
      sh.text(tx + 3, tbY + 23.5, step === 2 ? 'Step 2 · Layering — courses & section' : 'Step 1 · Layout — general arrangement', { size: 3, bold: true });
      row(tbY + 26.5);
      const cell = (x, y, label, val) => { sh.text(x, y, label, { size: 1.8, c: GREY }); sh.text(x, y + 5, val, { size: 2.8, bold: true }); };
      const date = new Date(), ds = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      cell(tx + 3, tbY + 31, 'SCALE', `1:${denom} @ A3`);
      cell(tx + 45, tbY + 31, 'DATE', ds);
      cell(tx + 85, tbY + 31, 'UNITS', 'metres');
      row(tbY + 38.5);
      const nDome = structures.length;
      const summary = `${nDome} structure${nDome > 1 ? 's' : ''} · main: ${prim.name}, ${prim.type}, floor Ø ${fmt(prim.diameter)}, sack ${prim.bagWidthCm} cm`;
      sh.text(tx + 3, tbY + 43, summary.slice(0, 80), { size: 2 });
      sh.text(tx + 3, tbY + 47.5, step === 2 ? 'Views: massing on the wall centreline with every bed joint (course line).' : 'Elevations & plan: Layout massing model, drawn on the wall centreline.', { size: 1.75, c: GREY });
      sh.text(tx + 3, tbY + 50.8, step === 2 ? 'Section through the door axis: each course cut as a bag, stepping in.' : 'Section: cut through the door axis; hatched band = wall one sack wide.', { size: 1.75, c: GREY });
      sh.text(tx + 3, tbY + 54.1, 'Check all dimensions on site. Not for construction without engineer review.', { size: 1.75, c: GREY });
      row(tbY + 56.5);
      sh.text(tx + 3, tbY + 61.2, 'Super Adobe Generator', { size: 2.4, bold: true });
      sh.text(tx + TB_W - 3, tbY + 61.2, 'Sheet 1 of 1', { size: 2.2, anchor: 'end' });
      // scale bar (metres)
      const sbY = tbY - 7, sbStep = denom <= 50 ? 0.5 : denom <= 150 ? 1 : denom <= 400 ? 2 : 5, n = 5;
      for (let i = 0; i < n; i++) sh.rect(tx + 3 + i * sbStep * k, sbY, sbStep * k, 1.6, { w: 0.2, fill: i % 2 ? '#fff' : INK });
      for (let i = 0; i <= n; i++) sh.text(tx + 3 + i * sbStep * k, sbY - 1.2, String(+(i * sbStep).toFixed(1)), { size: 1.8, anchor: 'middle' });
      sh.text(tx + 3 + n * sbStep * k + 3, sbY + 1.6, 'm', { size: 2 });
    }

    return { sheet: sh, scale: denom, step, project: opts.projectName || window.DesignState.projectName || '' };
  }

  // ── Writers ──────────────────────────────────────────────────────────────
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const n2 = v => (Math.round(v * 100) / 100).toString();

  function toSVG(res) {
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}mm" height="${SHEET_H}mm" viewBox="0 0 ${SHEET_W} ${SHEET_H}">`,
      `<title>${esc(res.project || 'Superadobe layout')} — blueprints</title>`,
      `<rect width="${SHEET_W}" height="${SHEET_H}" fill="#fff"/>`,
      '<g fill="none" stroke-linejoin="round">'];
    res.sheet.p.forEach(p => {
      if (p.t === 'pl') {
        const d = 'M' + p.pts.map(q => n2(q[0]) + ' ' + n2(q[1])).join('L') + (p.close ? 'Z' : '');
        out.push(`<path d="${d}" stroke="${p.c}" stroke-width="${n2(p.w)}" stroke-linecap="${p.cap}"${p.dash ? ` stroke-dasharray="${p.dash.join(' ')}"` : ''}${p.fill ? ` fill="${p.fill}"` : ''}/>`);
      } else {
        const tr = p.rot ? ` transform="rotate(${-p.rot} ${n2(p.x)} ${n2(p.y)})"` : '';
        out.push(`<text x="${n2(p.x)}" y="${n2(p.y)}" font-family="Helvetica, Arial, sans-serif" font-size="${p.size}"${p.bold ? ' font-weight="bold"' : ''} text-anchor="${p.anchor}" fill="${p.c}" stroke="none"${tr}>${esc(p.s)}</text>`);
      }
    });
    out.push('</g></svg>');
    return out.join('\n');
  }

  // Helvetica advance widths (per 1 unit of font size), approximate
  function textWidth(s, size, bold) {
    let w = 0;
    for (const ch of s) {
      if ('ijl.,:;|!\'I'.includes(ch)) w += 0.25;
      else if ('frt()-[] '.includes(ch)) w += 0.32;
      else if ('mwMW'.includes(ch)) w += 0.85;
      else if (ch >= 'A' && ch <= 'Z') w += 0.68;
      else w += 0.55;
    }
    return w * size * (bold ? 1.05 : 1);
  }
  const WIN = { 'Ø': 0xd8, '×': 0xd7, '°': 0xb0, '—': 0x97, '–': 0x96, '·': 0xb7, '²': 0xb2, '³': 0xb3, '≈': 0x7e, 'é': 0xe9, '•': 0x95 };
  function pdfStr(s) {
    let o = '';
    for (const ch of s) {
      const c = ch.charCodeAt(0);
      if (ch === '(' || ch === ')' || ch === '\\') o += '\\' + ch;
      else if (c >= 32 && c < 127) o += ch;
      else o += '\\' + (WIN[ch] || 63).toString(8).padStart(3, '0');
    }
    return o;
  }
  const rgb = hex => { const h = hex.replace('#', ''); const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h; return [0, 2, 4].map(i => (parseInt(f.substr(i, 2), 16) / 255).toFixed(3)).join(' '); };

  function toPDF(res) {
    const K = 72 / 25.4, PW = SHEET_W * K, PH = SHEET_H * K;
    const c = [`q ${K.toFixed(5)} 0 0 ${(-K).toFixed(5)} 0 ${PH.toFixed(3)} cm 1 j`];
    res.sheet.p.forEach(p => {
      if (p.t === 'pl') {
        c.push(`${rgb(p.c)} RG ${n2(p.w)} w ${p.cap === 'butt' ? 0 : 1} J ${p.dash ? '[' + p.dash.join(' ') + '] 0 d' : '[] 0 d'}`);
        if (p.fill) c.push(`${rgb(p.fill)} rg`);
        c.push(p.pts.map((q, i) => `${n2(q[0])} ${n2(q[1])} ${i ? 'l' : 'm'}`).join(' ') + (p.close ? ' h' : '') + (p.fill ? ' B' : ' S'));
      } else {
        const a = p.rot * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
        const w = textWidth(p.s, p.size, p.bold), sh = p.anchor === 'middle' ? w / 2 : p.anchor === 'end' ? w : 0;
        const x = p.x - ca * sh, y = p.y + sa * sh;               // shift back along the text direction (y down)
        c.push(`BT ${rgb(p.c)} rg /${p.bold ? 'F2' : 'F1'} ${p.size} Tf ${ca.toFixed(4)} ${(-sa).toFixed(4)} ${(-sa).toFixed(4)} ${(-ca).toFixed(4)} ${n2(x)} ${n2(y)} Tm (${pdfStr(p.s)}) Tj ET`);
      }
    });
    c.push('Q');
    const content = c.join('\n');
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW.toFixed(2)} ${PH.toFixed(2)}] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
      `<< /Title (${pdfStr((res.project || 'Superadobe layout') + ' - blueprints')}) /Producer (Super Adobe Generator) >>`,
    ];
    let pdf = '%PDF-1.4\n';
    const off = [];
    objs.forEach((o, i) => { off.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 7 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return new Blob([bytes], { type: 'application/pdf' });
  }

  function toPNG(svg, dpi) {
    return new Promise((resolve, reject) => {
      const px = Math.round(SHEET_W / 25.4 * (dpi || 150)), py = Math.round(SHEET_H / 25.4 * (dpi || 150));
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      img.onload = () => {
        const cv = document.createElement('canvas');
        cv.width = px; cv.height = py;
        const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, px, py);
        g.drawImage(img, 0, 0, px, py);
        URL.revokeObjectURL(url);
        cv.toBlob(b => b ? resolve(b) : reject(new Error('PNG encoding failed')), 'image/png');
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not rasterise the drawing')); };
      img.src = url;
    });
  }

  window.Blueprint = { generate, toSVG, toPDF, toPNG, _renderView: renderView, _buildModel: buildModel };
})();
