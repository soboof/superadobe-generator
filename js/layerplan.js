/**
 * layerplan.js
 * Draws the 2D layer plan (section view) on a canvas.
 * Shows earthbag courses, barbed wire positions, plaster layers, and dimensions.
 *
 * For a dome with openings the section is cut THROUGH THE FIRST OPENING'S AXIS
 * (right half) and the opposite azimuth (left half): courses that stop at the
 * opening are drawn ghosted, the arch coils carried over the form are drawn at
 * their lifted height over the crown, and the timber frame's head form is
 * shown. The top closure (oculus ring + skylight, or spiral coil + cap) is
 * drawn above the last ring.
 */

const LayerPlan = (() => {

  function draw(canvas, params) {
    const {
      type,
      profile,        // array of {y, r} or {half, length}
      bagWidthCm,
      courseHeightCm,
      plasterVisible,
      selectedCourse, // null = all
      openings,       // optional: SuperAdobe.computeOpenings(...) of this structure
      closedTop,      // dome top: true = spiral coil + cap, false = oculus ring
      entranceOpts,   // optional: SuperAdobe.entranceOptsFor(...) of the door on the section axis
    } = params;
    const ops = (type === 'dome' || type === 'cylinder') && openings ? openings : [];
    const axis = ops.length ? ops[0].angle : 0;          // section plane azimuth

    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Dark background
    ctx.fillStyle = '#0f1117';
    ctx.fillRect(0, 0, W, H);

    const actualProfile = type === 'vault' ? profile.half : profile;
    if (!actualProfile || actualProfile.length === 0) return;

    const maxR = Math.max(...actualProfile.map(c => c.r));
    const maxY = actualProfile[actualProfile.length - 1].y;
    const bw = bagWidthCm / 100;
    const ch = courseHeightCm / 100;

    // Padding + scale
    const pad = 24;
    const extReach = entranceOpts && entranceOpts.entrance !== 'none' ? (entranceOpts.length || 0) : 0;
    const scaleX = (W / 2 - pad) / (maxR + bw + extReach);
    const scaleY = (H - pad * 2 - 20) / (maxY + ch);
    const scale = Math.min(scaleX, scaleY);

    const originX = W / 2;
    const originY = H - pad;

    function tx(r) { return originX + r * scale; }
    function txL(r) { return originX - r * scale; }
    function ty(y) { return originY - y * scale; }

    // State of course i (centre height y, radius r) at azimuth az.
    const hasSA = typeof SuperAdobe !== 'undefined';
    const Rfn = hasSA && type !== 'vault' ? SuperAdobe.wallMidRadius(actualProfile, bw) : null;
    function sideState(y, r, i, az) {
      if (!hasSA || !ops.length) return {};
      const near = ops.filter(o => Math.abs(Math.atan2(Math.sin(o.angle - az), Math.cos(o.angle - az))) < 1e-3);
      if (!near.length) return {};
      const gaps = SuperAdobe.openingGaps(y, r, near, i, ch);
      const inGap = gaps.some(([a, b]) => {
        const m = (a + b) / 2, h = (b - a) / 2;
        return Math.abs(Math.atan2(Math.sin(az - m), Math.cos(az - m))) <= h + 1e-9;
      });
      if (inGap) return { cut: true };
      const lifts = SuperAdobe.courseLifts(y, near, ch);
      if (lifts.length) {
        const L = lifts.reduce((m, q) => q.f(0) > m.f(0) ? q : m, lifts[0]);
        const yy = L.f(0), out = L.out ? L.out(0) : 0;      // eyebrow leans out
        const R = Rfn ? Rfn(yy) : null;
        return { y: yy, r: (R != null ? r + (R - Rfn(y)) : r) + out };
      }
      return {};
    }

    // Ground line
    ctx.strokeStyle = '#2a3347';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, originY);
    ctx.lineTo(W, originY);
    ctx.stroke();

    // Foundation fill
    ctx.fillStyle = 'rgba(100,116,139,0.15)';
    ctx.fillRect(txL(maxR + bw + 0.05), originY, (maxR + bw + 0.05) * 2 * scale, 20);

    // ── Draw each course ──────────────────────────────────────────────────
    actualProfile.forEach(({ y, r }, i) => {
      const isSelected = selectedCourse !== null && selectedCourse === i;
      const isHighlight = selectedCourse === null || isSelected;

      const top = ty(y + ch / 2);
      const bot = ty(y - ch / 2);
      const courseH = bot - top;

      // Left and right bag cross-sections
      const rOuter = r + bw / 2;
      const rInner = Math.max(0, r - bw / 2);
      const bagW = (rOuter - rInner) * scale;
      const xR = tx(rInner);
      const xL = txL(rOuter);

      // Bag fill colour (alternating slight tone for readability)
      const baseAlpha = isHighlight ? 1 : 0.25;
      const evenOdd = i % 2 === 0;
      ctx.fillStyle = evenOdd
        ? `rgba(180,130,60,${baseAlpha * 0.85})`
        : `rgba(200,155,80,${baseAlpha * 0.85})`;
      ctx.strokeStyle = `rgba(255,200,100,${baseAlpha * 0.45})`;
      ctx.lineWidth = 0.6;

      // Bag cross-section = STADIUM/capsule (sw wide × ch tall, ends rounded
      // by ch/2 — flat top/bottom, rounded inner/outer faces). Centred on the
      // layer curve at mid radius r.
      const cyMid = ty(y);
      const capR = courseH / 2;

      // Each half of the section: is the course cut by an opening there, or
      // lifted over its arch form?
      [[1, axis], [-1, axis + Math.PI]].forEach(([sign, az]) => {
        const st = sideState(y, r, i, az);
        const px = originX + sign * (st.r != null ? st.r : r) * scale;
        const py = ty(st.y != null ? st.y : y);
        ctx.save();
        if (st.cut) {                       // stops at the opening: ghost
          ctx.globalAlpha = 0.18;
          ctx.setLineDash([2, 2]);
        }
        ctx.beginPath();
        ctx.roundRect(px - bagW / 2, py - courseH / 2, bagW, courseH, capR);
        if (!st.cut) ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // Barbed wire: the strands run circumferentially, so in this radial
      // section they read as DOTS on the bedding joint — the §3.6.6 DOUBLE
      // line, stitched toward the interior so it sits under the NEXT ring
      // (drawn astride the next course's centreline). No wire on the top
      // course: nothing rests on it.
      const nextC = actualProfile[i + 1];
      if (nextC) {
        const wireY = ty(y + ch / 2);
        const spread = Math.min(0.05, Math.max(0.015, (bw - ch) / 4));
        ctx.fillStyle = `rgba(200,168,75,${baseAlpha * 0.95})`;
        [[1, axis], [-1, axis + Math.PI]].forEach(([sign, az]) => {
          const st = sideState(y, r, i, az);
          if (st.cut) return;                           // no joint where the course stops
          if (sideState(nextC.y, nextC.r, i + 1, az).cut) return;   // exposed top under an opening
          const dyL = st.y != null ? st.y - y : 0, drL = st.r != null ? st.r - r : 0;
          [nextC.r - spread, nextC.r + spread].forEach(rw => {
            ctx.beginPath();
            ctx.arc(originX + sign * (rw + drL) * scale, wireY - dyL * scale, 1.7, 0, Math.PI * 2);
            ctx.fill();
          });
        });
      }

      // Course number
      if (isHighlight && courseH > 8) {
        ctx.fillStyle = `rgba(255,255,255,${baseAlpha * 0.35})`;
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(i + 1, originX, top + courseH / 2 + 3);
      }
    });

    // ── Opening frames in the section (head form at the crown, sill/threshold) ─
    if (hasSA && Rfn) {
      [[1, axis], [-1, axis + Math.PI]].forEach(([sign, az]) => {
        ops.filter(o => Math.abs(Math.atan2(Math.sin(o.angle - az), Math.cos(o.angle - az))) < 1e-3)
          .forEach(o => {
            const tf = 0.05;
            const yTopF = o.shape === 'circle' ? o.cy + o.radius : o.top;
            const yBotF = o.bottom;
            // clear opening (dashed) between the frame members
            ctx.strokeStyle = 'rgba(154,106,58,0.6)';
            ctx.setLineDash([3, 2]);
            const xw = originX + sign * Rfn((yTopF + yBotF) / 2) * scale;
            ctx.strokeRect(Math.min(xw - sign * bw / 2 * scale, xw + sign * bw / 2 * scale), ty(yTopF), bw * scale, (yTopF - yBotF) * scale);
            ctx.setLineDash([]);
            // bull's-eye: the closed ring coils cross the section above and below
            if (o.shape === 'circle') {
              ctx.fillStyle = 'rgba(200,155,80,0.85)';
              ctx.strokeStyle = 'rgba(255,200,100,0.45)';
              for (let k = 0; k < Math.max(1, o.archRings || 1); k++) {
                [1, -1].forEach(v => {
                  const yy = o.cy + v * (o.radius + (k + 0.5) * ch);
                  const xc = originX + sign * Rfn(yy) * scale;
                  ctx.beginPath();
                  ctx.roundRect(xc - bw / 2 * scale, ty(yy) - ch / 2 * scale, bw * scale, ch * scale, ch / 2 * scale);
                  ctx.fill(); ctx.stroke();
                });
              }
            }
            ctx.fillStyle = 'rgba(154,106,58,0.95)';
            [[yTopF - tf, yTopF], o.kind === 'door' ? null : [yBotF, yBotF + tf]].filter(Boolean).forEach(([a, b]) => {
              const xc = originX + sign * Rfn((a + b) / 2) * scale;
              ctx.fillRect(xc - bw / 2 * scale, ty(b), bw * scale, (b - a) * scale);
            });
          });
      });
    }

    // ── Doorway extension (right half = door side) ────────────────────────
    // Its side walls stand beside the section plane: drawn as a light
    // elevation. The vault bags / porch roof cross the plane: drawn as cut.
    if (hasSA && entranceOpts && entranceOpts.entrance !== 'none') {
      const paths = SuperAdobe.corridorCoursePaths(entranceOpts);
      paths.forEach(p => {
        if (p.kind === 'wall' && p.path[0].z > 0) {
          ctx.fillStyle = 'rgba(200,155,80,0.28)';
          ctx.strokeStyle = 'rgba(255,200,100,0.35)';
          const x0 = tx(p.path[0].x), x1 = tx(p.outX);
          ctx.beginPath();
          ctx.roundRect(x0, ty(p.y + ch / 2), Math.max(1, x1 - x0), ch * scale, ch * scale / 2);
          ctx.fill(); ctx.stroke();
        } else if (p.kind === 'slab') {
          ctx.fillStyle = 'rgba(169,164,154,0.9)';
          ctx.fillRect(tx(p.slab.x0), ty(p.slab.y0 + p.slab.t), (p.slab.x1 - p.slab.x0) * scale, p.slab.t * scale);
        } else if (p.kind === 'roof' && Math.abs(p.path[0].z) < bw) {
          ctx.fillStyle = 'rgba(200,155,80,0.85)';
          const x0 = tx(p.path[0].x), x1 = tx(p.path[1].x);
          ctx.beginPath(); ctx.roundRect(x0, ty(p.y + ch / 2), x1 - x0, ch * scale, ch * scale / 2); ctx.fill();
        } else if (p.kind === 'vault') {
          // crown of this arch bag, cut by the section plane
          const top = p.pts3.reduce((m, q) => q.y > m.y ? q : m, p.pts3[0]);
          ctx.fillStyle = 'rgba(200,155,80,0.85)';
          ctx.strokeStyle = 'rgba(255,200,100,0.45)';
          ctx.beginPath();
          ctx.roundRect(tx(top.x) - bw / 2 * scale, ty(top.y + ch / 2), bw * scale, ch * scale, ch * scale / 2);
          ctx.fill(); ctx.stroke();
        }
      });
    }

    // ── Top closure ───────────────────────────────────────────────────────
    if (type === 'dome' && hasSA) {
      const last = actualProfile[actualProfile.length - 1];
      const yTop = last.y + ch / 2;
      if (closedTop) {
        // spiral closing coil (its turns cut by the section) + cap
        const pitch = bw * 0.8, r0 = Math.max(last.inner + bw * 0.3, last.r - bw * 0.35);
        ctx.fillStyle = 'rgba(200,155,80,0.85)';
        ctx.strokeStyle = 'rgba(255,200,100,0.45)';
        for (let rr = r0; rr > Math.min(r0 * 0.5, bw * 0.35); rr -= pitch) {
          [rr, -(rr - pitch / 2)].forEach(xr => {
            ctx.beginPath();
            ctx.roundRect(originX + xr * scale - bw * 0.42 * scale, ty(yTop + ch * 0.8), bw * 0.85 * scale, ch * 0.8 * scale, ch * 0.4 * scale);
            ctx.fill(); ctx.stroke();
          });
        }
        const capR = Math.max(0.12, last.inner + bw * 0.25), rise = Math.max(0.06, capR * 0.35);
        ctx.fillStyle = 'rgba(169,164,154,0.9)';
        ctx.beginPath();
        ctx.ellipse(originX, ty(yTop + ch * 0.65), capR * scale, rise * scale, 0, Math.PI, 2 * Math.PI);
        ctx.fill();
      } else {
        // oculus compression ring + skylight dome
        const rin = Math.max(0.03, last.inner), rout = last.r + bw / 2, hR = 0.12;
        ctx.fillStyle = 'rgba(169,164,154,0.9)';
        [1, -1].forEach(sg => {
          const x0 = originX + sg * rin * scale, x1 = originX + sg * rout * scale;
          ctx.fillRect(Math.min(x0, x1), ty(yTop + hR), Math.abs(x1 - x0), hR * scale);
        });
        ctx.strokeStyle = 'rgba(191,227,255,0.8)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(originX, ty(yTop + hR), (rin + 0.06) * scale, (rin + 0.06) * 0.45 * scale, 0, Math.PI, 2 * Math.PI);
        ctx.stroke();
      }
    }

    // ── Layer curve (the generating arc / vertical compass path) ──────────
    // Connects the inner edge of every course — the curve the bags wrap.
    ctx.strokeStyle = 'rgba(96,165,250,0.7)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    [1, -1].forEach(sign => {
      ctx.beginPath();
      actualProfile.forEach((c, i) => {
        const innerEdge = (c.inner != null ? c.inner : Math.max(0, c.r - bw / 2));
        const px = originX + sign * innerEdge * scale;
        const py = ty(c.y);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // ── Plaster overlay ───────────────────────────────────────────────────
    if (plasterVisible) {
      const pt = 0.03; // 3cm plaster
      actualProfile.forEach(({ y, r }) => {
        const top = ty(y + ch / 2 + pt);
        const bot = ty(y - ch / 2);
        const courseH = bot - top;
        const rOuter = r + bw / 2 + pt;
        const rInner = Math.max(0, r - bw / 2 - pt);

        // Outer plaster
        ctx.fillStyle = 'rgba(203,213,225,0.25)';
        ctx.fillRect(tx(r + bw / 2), top, pt * scale, courseH);
        ctx.fillRect(txL(r + bw / 2 + pt), top, pt * scale, courseH);

        // Inner plaster
        ctx.fillStyle = 'rgba(203,213,225,0.15)';
        ctx.fillRect(txL(r - bw / 2), top, pt * scale, courseH);
        ctx.fillRect(tx(r - bw / 2 - pt), top, pt * scale, courseH);
      });
    }

    // ── Centre line ───────────────────────────────────────────────────────
    ctx.strokeStyle = 'rgba(74,222,128,0.3)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(originX, ty(maxY + ch));
    ctx.stroke();
    ctx.setLineDash([]);

    // ── Dimension annotations ─────────────────────────────────────────────
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';

    // Diameter annotation
    const dimY = originY + 14;
    const firstR = actualProfile[0].r;
    ctx.strokeStyle = '#2a3347';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(txL(firstR + bw / 2), dimY - 4);
    ctx.lineTo(tx(firstR + bw / 2), dimY - 4);
    ctx.stroke();
    ctx.fillText(`Ø ${(firstR * 2 - bw).toFixed(1)} m`, originX, dimY + 7);

    // Height annotation
    const lastCourse = actualProfile[actualProfile.length - 1];
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.fillText(`↑ ${(lastCourse.y + ch / 2).toFixed(2)} m`, tx(firstR + bw / 2) + 6, ty(lastCourse.y / 2));

    // Legend
    ctx.textAlign = 'left';
    ctx.font = '8px monospace';
    ctx.fillStyle = 'rgba(180,130,60,0.9)';
    ctx.fillRect(8, 8, 10, 8); ctx.fillStyle = '#94a3b8'; ctx.fillText('Earthbag', 21, 16);
    ctx.fillStyle = 'rgba(200,168,75,0.95)';
    ctx.beginPath(); ctx.arc(11, 28, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, 28, 1.7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#94a3b8'; ctx.fillText('Barbed wire ×2 (section)', 21, 32);
    if (ops.length) {
      ctx.fillStyle = 'rgba(154,106,58,0.95)'; ctx.fillRect(8, 38, 10, 6);
      ctx.fillStyle = '#94a3b8'; ctx.fillText('Frame / form (section through opening →)', 21, 44);
    }
  }

  return { draw };

})();
