/**
 * ui.js
 * Manages a COMPLEX of superadobe structures: add / duplicate / delete / select,
 * edits the selected structure's parameters, places it on the site, and drives
 * the 3D scene + material calculator + layer plan.
 */

(function () {

  let nextId = 1;

  function defaultStructure(overrides) {
    return Object.assign({
      id: nextId++,
      name: 'Dome',
      type: 'dome',
      diameter: 5,
      pointiness: 100,       // % → archOffset = pointiness/100 * baseRadius
      skylightRadius: 0.35,  // m
      closedTop: false,      // seal the skylight into a closed apex
      baseWallHeight: 0,     // m, derived from foundationRows
      foundationRows: 0,     // integer: cylindrical stem-wall courses at the base
      wallHeight: 3,         // m (cylinder)
      vaultLength: 6,        // m (vault)
      bagWidthCm: 50,
      courseHeightCm: 12,
      doors: 1,
      windows: 0,
      windowShape: 'arch',         // 'arch' (round-arched) | 'rect' (lintel) | 'circle' (bull's-eye)
      windowDiameterCm: 80,        // m·100, used only for circle windows
      doorWidthCm: 90,
      doorHeadShape: 'semicircle', // 'flat' | 'semicircle' | 'arc' | 'pointed' | 'catenary'
      doorArcHeight: 0.4,          // m, rise of arc / pointed / catenary heads
      archRings: 2,                // courses carried over the arch form (woven coils)
      eyebrows: false,             // arch coils lean out over each opening (hood)
      corridor: true,        // derived: entrance !== 'none'
      entrance: 'vault',     // doorway extension: none | arms | stepped | flat | vault
      corridorLen: 1.2,      // m
      buttress: false,       // §3.6.8–9 extra sack wall to 50 cm over springline
      x: 0,
      z: 0,
      rotDeg: 0,
      profile: [],
    }, overrides || {});
  }

  // ── Shared (whole-complex) settings ────────────────────────────────────────
  const shared = {
    fillType: 'sandy-loam',
    cementPct: 0,
    workers: 3,
    hoursPerDay: 8,
    skillLevel: 'intermediate',
    stepMode: false,
    stepCourse: 0,
  };

  let structures = [ defaultStructure({ name: 'Dome 1' }) ];
  let selectedId = structures[0].id;

  function selected() { return structures.find(s => s.id === selectedId) || structures[0]; }

  // ── Build profile for a structure from its params ──────────────────────────
  function recomputeProfile(s) {
    // Derive baseWallHeight from the integer foundation-row count so both
    // the profile and the material calculator see a consistent height.
    s.baseWallHeight = (s.foundationRows || 0) * (s.courseHeightCm / 100);
    const baseR = s.diameter / 2;
    if (s.type === 'dome') {
      s.profile = SuperAdobe.domeProfile({
        baseRadius: baseR,
        sackWidthCm: s.bagWidthCm,
        courseHeightCm: s.courseHeightCm,
        archOffset: (s.pointiness / 100) * baseR,
        skylightRadius: s.closedTop ? 0.06 : s.skylightRadius,
        baseWallHeight: s.baseWallHeight,
      });
    } else if (s.type === 'cylinder') {
      s.profile = SuperAdobe.cylinderProfile({
        baseRadius: baseR, sackWidthCm: s.bagWidthCm,
        courseHeightCm: s.courseHeightCm, wallHeight: s.wallHeight,
      });
    } else { // vault
      s.profile = SuperAdobe.vaultProfile({
        baseRadius: baseR, sackWidthCm: s.bagWidthCm,
        courseHeightCm: s.courseHeightCm, archOffset: (s.pointiness / 100) * baseR,
        skylightRadius: s.closedTop ? 0.06 : s.skylightRadius, baseWallHeight: 0, vaultLength: s.vaultLength,
      });
    }
  }

  // ── Generic control wiring (writes to the SELECTED structure) ─────────────
  function bindSlider(sliderId, numberId, key, target) {
    const slider = document.getElementById(sliderId);
    const num = document.getElementById(numberId);
    const write = v => { (target || selected())[key] = parseFloat(v); update(); };
    slider.addEventListener('input', () => { num.value = slider.value; write(slider.value); });
    num.addEventListener('change', () => { slider.value = num.value; write(num.value); });
  }

  function bindStepper(field, minVal, maxVal, target) {
    document.querySelectorAll(`.step-btn[data-field="${field}"]`).forEach(btn => {
      btn.addEventListener('click', () => {
        const obj = target || selected();
        const delta = parseInt(btn.dataset.delta);
        obj[field] = Math.max(minVal, Math.min(maxVal, (obj[field] || 0) + delta));
        document.getElementById(`val-${field}`).textContent = obj[field];
        update();
      });
    });
  }

  // Per-structure controls
  bindSlider('s-diameter', 'n-diameter', 'diameter');
  bindSlider('s-pointiness', 'n-pointiness', 'pointiness');
  bindSlider('s-skylight', 'n-skylight', 'skylightRadius');
  bindStepper('foundationRows', 0, 10);
  bindSlider('s-height', 'n-height', 'wallHeight');
  bindSlider('s-vault-length', 'n-vault-length', 'vaultLength');
  bindSlider('s-bagwidth', 'n-bagwidth', 'bagWidthCm');
  bindSlider('s-courseheight', 'n-courseheight', 'courseHeightCm');
  bindSlider('s-doorwidth', 'n-doorwidth', 'doorWidthCm');
  bindSlider('s-windiam', 'n-windiam', 'windowDiameterCm');
  bindSlider('s-corrlen', 'n-corrlen', 'corridorLen');
  bindSlider('s-posx', 'n-posx', 'x');
  bindSlider('s-posz', 'n-posz', 'z');
  bindSlider('s-rot', 'n-rot', 'rotDeg');
  // Quadrant rule (§3.6.9): max 4 openings total, one per quadrant
  bindStepper('doors', 0, 4);
  bindStepper('windows', 0, 4);

  // Doorway extension type (none / side arms / stepped / flat porch / vault)
  document.querySelectorAll('#entrance-type .radio-card').forEach(card => {
    card.addEventListener('click', () => {
      const s = selected();
      s.entrance = card.dataset.entrance;
      s.corridor = s.entrance !== 'none';
      document.querySelectorAll('#entrance-type .radio-card').forEach(c =>
        c.classList.toggle('active', c === card));
      document.getElementById('row-corrlen').style.display = s.corridor ? '' : 'none';
      update();
    });
  });

  document.getElementById('chk-buttress').addEventListener('change', e => {
    selected().buttress = e.target.checked;
    update();
  });

  document.getElementById('chk-closedtop').addEventListener('change', e => {
    selected().closedTop = e.target.checked;
    updateTypeVisibility();   // hide skylight slider when the top is sealed
    update();
  });

  // Window shape (rectangular vs circular oculus)
  document.querySelectorAll('#window-shape .radio-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#window-shape .radio-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selected().windowShape = card.dataset.winshape;
      document.getElementById('row-windiam').style.display =
        card.dataset.winshape === 'circle' ? '' : 'none';
      update();
    });
  });

  // Door head shape
  document.querySelectorAll('#door-head-shape .radio-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#door-head-shape .radio-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      const s = selected(), hs = card.dataset.headshape;
      s.doorHeadShape = hs;
      // Each shape starts from its own natural rise (segmental 0.4 m,
      // equilateral Gothic, catenary ≈ span) — the slider then fine-tunes it.
      s.doorArcHeight = Math.round(SuperAdobe.defaultRise(hs, Math.min(1.5, s.doorWidthCm / 100)) * 100) / 100;
      setVal('s-archeight', 'n-archeight', s.doorArcHeight);
      document.getElementById('row-archeight').style.display = riseShape(hs) ? '' : 'none';
      drawDoorPreview();
      update();
    });
  });
  bindSlider('s-archeight', 'n-archeight', 'doorArcHeight');
  bindSlider('s-archrings', 'n-archrings', 'archRings');
  document.getElementById('chk-eyebrows').addEventListener('change', e => {
    selected().eyebrows = e.target.checked;
    update();
  });
  function riseShape(hs) { return hs === 'arc' || hs === 'pointed' || hs === 'catenary'; }

  // Shared controls
  bindSlider('s-cement', 'n-cement', 'cementPct', shared);
  bindStepper('workers', 1, 12, shared);
  bindStepper('hours', 4, 12, shared);

  // ── Structure type ─────────────────────────────────────────────────────────
  document.querySelectorAll('#structure-type .radio-card').forEach(card => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#structure-type .radio-card').forEach(c => c.classList.remove('active'));
      card.classList.add('active');
      selected().type = card.dataset.type;
      updateTypeVisibility();
      update();
    });
  });

  function updateTypeVisibility() {
    const t = selected().type;
    document.getElementById('row-pointiness').style.display = t === 'cylinder' ? 'none' : '';
    document.getElementById('row-closedtop').style.display = t === 'dome' ? '' : 'none';
    document.getElementById('row-skylight').style.display = (t === 'dome' && !selected().closedTop) ? '' : 'none';
    document.getElementById('section-foundation').style.display = t === 'dome' ? '' : 'none';
    document.getElementById('row-height').style.display = t === 'cylinder' ? '' : 'none';
    document.getElementById('row-vault-length').style.display = t === 'vault' ? '' : 'none';
  }

  // ── Fill type (shared) ─────────────────────────────────────────────────────
  document.querySelectorAll('.rl-item').forEach(item => {
    item.addEventListener('click', () => {
      document.querySelectorAll('.rl-item').forEach(i => i.classList.remove('active'));
      item.classList.add('active');
      shared.fillType = item.dataset.fill;
      update();
    });
  });

  document.getElementById('sel-skill').addEventListener('change', e => {
    shared.skillLevel = e.target.value; update();
  });

  // ── Structure manager buttons ──────────────────────────────────────────────
  document.getElementById('btn-add-structure').addEventListener('click', () => {
    // place the new dome a comfortable distance from the selected one
    const s = selected();
    const offset = (s.diameter / 2) + 3.5;
    const n = defaultStructure({
      name: `Dome ${structures.length + 1}`,
      type: 'dome',
      x: Math.round((s.x + offset) * 4) / 4,
      z: s.z,
      diameter: s.diameter,
      bagWidthCm: s.bagWidthCm,
      courseHeightCm: s.courseHeightCm,
      doors: 0,     // domes after the first need no door; user adds one if wanted
      corridor: false, entrance: 'none',
      rotDeg: 180,  // face back toward the previous dome by default
    });
    structures.push(n);
    selectedId = n.id;
    syncControlsFromSelected();
    update();
  });

  // Ideal apse (§3.6.8): center on the outer edge of the main dome's base
  // sack; outer base edge → main apex at 45°. Acts as a buttress.
  document.getElementById('btn-add-apse').addEventListener('click', () => {
    const s = selected();
    if (s.type !== 'dome') return;
    recomputeProfile(s);
    const H = s.profile.length ? s.profile[s.profile.length - 1].y : 2;
    const apse = SuperAdobe.idealApse(s, H);
    // place opposite the door so it buttresses the back wall
    const worldAng = -(s.rotDeg || 0) * Math.PI / 180 + Math.PI;
    const n = defaultStructure({
      name: `Apse ${structures.length + 1}`,
      type: 'dome',
      diameter: Math.round(apse.baseRadius * 2 * 10) / 10,
      pointiness: s.pointiness,
      skylightRadius: Math.max(0.1, Math.min(0.35, apse.baseRadius * 0.3)),
      bagWidthCm: s.bagWidthCm,
      courseHeightCm: s.courseHeightCm,
      doors: 0, windows: 1, corridor: false, entrance: 'none',
      x: Math.round((s.x + Math.cos(worldAng) * apse.dist) * 4) / 4,
      z: Math.round((s.z + Math.sin(worldAng) * apse.dist) * 4) / 4,
      rotDeg: s.rotDeg,
    });
    structures.push(n);
    selectedId = n.id;
    syncControlsFromSelected();
    update();
  });

  document.getElementById('btn-dup-structure').addEventListener('click', () => {
    const s = selected();
    const copy = defaultStructure(Object.assign({}, s, {
      id: nextId++, name: s.name + ' copy',
      x: Math.round((s.x + s.diameter / 2 + 3) * 4) / 4, profile: [],
    }));
    structures.push(copy);
    selectedId = copy.id;
    syncControlsFromSelected();
    update();
  });

  document.getElementById('btn-del-structure').addEventListener('click', () => {
    if (structures.length <= 1) return;   // keep at least one
    structures = structures.filter(s => s.id !== selectedId);
    selectedId = structures[0].id;
    syncControlsFromSelected();
    update();
  });

  // Called by main.js when a structure is clicked in the 3D scene
  window.onStructurePick = function (id) {
    if (id === selectedId) return;
    selectedId = id;
    syncControlsFromSelected();
    update();
  };

  // Called by gizmo.js while the user drags a dome in the viewport
  window.onGizmoDrag = function (id, x, z) {
    const s = structures.find(st => st.id === id);
    if (!s) return;
    s.x = x; s.z = z;
    setVal('s-posx', 'n-posx', x);
    setVal('s-posz', 'n-posz', z);
    update();
  };

  function selectStructure(id) {
    selectedId = id;
    syncControlsFromSelected();
    update();
  }

  // ── Reflect selected structure into all controls ───────────────────────────
  function setVal(sliderId, numId, value) {
    const s = document.getElementById(sliderId), n = document.getElementById(numId);
    if (s) s.value = value;
    if (n) n.value = value;
  }

  function syncControlsFromSelected() {
    const s = selected();
    setVal('s-diameter', 'n-diameter', s.diameter);
    setVal('s-pointiness', 'n-pointiness', s.pointiness);
    setVal('s-skylight', 'n-skylight', s.skylightRadius);
    updateFoundationHint();
    setVal('s-height', 'n-height', s.wallHeight);
    setVal('s-vault-length', 'n-vault-length', s.vaultLength);
    setVal('s-bagwidth', 'n-bagwidth', s.bagWidthCm);
    setVal('s-courseheight', 'n-courseheight', s.courseHeightCm);
    setVal('s-doorwidth', 'n-doorwidth', s.doorWidthCm);
    setVal('s-corrlen', 'n-corrlen', s.corridorLen);
    setVal('s-posx', 'n-posx', s.x);
    setVal('s-posz', 'n-posz', s.z);
    setVal('s-rot', 'n-rot', s.rotDeg);
    document.getElementById('val-doors').textContent = s.doors;
    document.getElementById('val-windows').textContent = s.windows;
    const ent = SuperAdobe.entranceType(s);
    document.querySelectorAll('#entrance-type .radio-card').forEach(c =>
      c.classList.toggle('active', c.dataset.entrance === ent));
    document.getElementById('row-corrlen').style.display = ent !== 'none' ? '' : 'none';
    document.getElementById('chk-closedtop').checked = !!s.closedTop;
    document.getElementById('chk-buttress').checked = !!s.buttress;
    const hs = s.doorHeadShape || 'semicircle';
    document.querySelectorAll('#door-head-shape .radio-card').forEach(c =>
      c.classList.toggle('active', c.dataset.headshape === hs));
    document.getElementById('row-archeight').style.display = riseShape(hs) ? '' : 'none';
    setVal('s-archrings', 'n-archrings', s.archRings != null ? s.archRings : 2);
    document.getElementById('chk-eyebrows').checked = !!s.eyebrows;
    setVal('s-archeight', 'n-archeight', s.doorArcHeight != null ? s.doorArcHeight : 0.4);
    const ws = s.windowShape || 'arch';
    document.querySelectorAll('#window-shape .radio-card').forEach(c =>
      c.classList.toggle('active', c.dataset.winshape === ws));
    document.getElementById('row-windiam').style.display = ws === 'circle' ? '' : 'none';
    setVal('s-windiam', 'n-windiam', s.windowDiameterCm != null ? s.windowDiameterCm : 80);
    drawDoorPreview();

    document.querySelectorAll('#structure-type .radio-card').forEach(c =>
      c.classList.toggle('active', c.dataset.type === s.type));
    updateTypeVisibility();
    updatePointinessLabel();
  }

  // Conventional dome (§3.6.9 Fig. 3-28): the vertical compass sits on the
  // outer edge of the base sack → rr = 2rb + sw, i.e. arch offset a = rb + sw.
  // In pointiness terms (a = p/100 · rb): p = 100·(1 + sw/rb).
  function conventionalPointiness(s) {
    const rb = Math.max(0.1, s.diameter / 2);
    return Math.round(100 * (1 + (s.bagWidthCm / 100) / rb));
  }
  document.getElementById('btn-conventional').addEventListener('click', () => {
    const s = selected();
    s.pointiness = Math.min(150, conventionalPointiness(s));
    setVal('s-pointiness', 'n-pointiness', s.pointiness);
    update();
  });

  function updatePointinessLabel() {
    const s = selected();
    const p = s.pointiness;
    let txt = 'pointed';
    if (s.type !== 'cylinder' && Math.abs(p - conventionalPointiness(s)) <= 3) txt = 'conventional — rr = 2rb + sw';
    else if (p <= 10) txt = 'shallow';
    else if (p <= 60) txt = 'rounded';
    else if (p <= 115) txt = 'pointed';
    else txt = 'sharp';
    document.getElementById('lbl-pointiness').textContent = txt;
  }

  // ── Structure list rendering ───────────────────────────────────────────────
  function renderStructureList() {
    const list = document.getElementById('structure-list');
    list.innerHTML = structures.map(s => {
      // Built height = top of the last laid course (the profile ends on the
      // hs grid, so the theoretical arc height can overstate it).
      const prof = s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
      const h = prof.length ? prof[prof.length - 1].y + (s.courseHeightCm || 12) / 200 : 0;
      const meta = s.type === 'dome'
        ? `Ø${s.diameter}m · ${h.toFixed(1)}m tall`
        : (s.type === 'cylinder' ? `Ø${s.diameter}m · ${s.wallHeight}m wall` : `Ø${s.diameter}m · ${s.vaultLength}m long`);
      const icon = s.type === 'dome' ? '⌂' : (s.type === 'vault' ? '⌣' : '○');
      return `<div class="structure-item ${s.id === selectedId ? 'active' : ''}" data-id="${s.id}">
        <span class="si-icon">${icon}</span>
        <span class="si-body"><span class="si-name">${s.name}</span><span class="si-meta">${meta}</span></span>
      </div>`;
    }).join('');
    list.querySelectorAll('.structure-item').forEach(el => {
      el.addEventListener('click', () => selectStructure(parseInt(el.dataset.id)));
    });
  }

  // ── Course step controls (operate on the selected structure) ──────────────
  function selectedProfileArr() {
    const s = selected();
    return s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
  }
  document.getElementById('cn-all').addEventListener('click', () => {
    shared.stepMode = false;
    document.getElementById('cn-all').classList.add('active');
    document.getElementById('cn-step').classList.remove('active');
    document.getElementById('cn-step-controls').style.display = 'none';
    update();
  });
  document.getElementById('cn-step').addEventListener('click', () => {
    shared.stepMode = true; shared.stepCourse = 0;
    document.getElementById('cn-step').classList.add('active');
    document.getElementById('cn-all').classList.remove('active');
    document.getElementById('cn-step-controls').style.display = '';
    update();
  });
  document.getElementById('cn-prev').addEventListener('click', () => {
    shared.stepCourse = Math.max(0, shared.stepCourse - 1);
    document.getElementById('cn-current').textContent = shared.stepCourse + 1;
    update();
  });
  document.getElementById('cn-next').addEventListener('click', () => {
    // Layering steps the whole complex: cap at the tallest structure's courses.
    const counts = structures.map(s => (s.type === 'vault' ? (s.profile.half || []) : (s.profile || [])).length);
    const max = Math.max(1, ...counts) - 1;
    shared.stepCourse = Math.min(max, shared.stepCourse + 1);
    document.getElementById('cn-current').textContent = shared.stepCourse + 1;
    update();
  });

  // ── Export / Print ─────────────────────────────────────────────────────────
  document.getElementById('btn-export').addEventListener('click', exportReport);
  document.getElementById('btn-print').addEventListener('click', () => window.print());

  // ── Main update ────────────────────────────────────────────────────────────
  let updateTimer = null;
  function update() {
    clearTimeout(updateTimer);
    updateTimer = setTimeout(_doUpdate, 60);
  }

  function paramsFor(s) {
    // Per-course built fraction: rings are cut where they enter a neighbor's
    // wall (§3.6.8) AND at door/window openings (paper eq. 10' subtracts the
    // opening arcs from every ring length), so quantities shrink accordingly.
    const others = structures.filter(o => o.id !== s.id);
    let courseSolidFrac = null, courseLenM = null, courseWireM = null, openingFrames = [], topClosure = null;
    if (s.type === 'dome' || s.type === 'cylinder') {
      const prof = s.profile || [];
      const H = prof.length ? prof[prof.length - 1].y : 0;
      const openings = SuperAdobe.computeOpenings(s, H);
      const chM = (s.courseHeightCm || 12) / 100;
      const Rfn = prof.length ? SuperAdobe.wallMidRadius(prof, (s.bagWidthCm || 50) / 100) : null;
      const isDome = s.type === 'dome';
      courseLenM = [];
      courseWireM = [];
      courseSolidFrac = prof.map((c, i) => {
        const ig = SuperAdobe.intersectionGaps(s, others, c.y, c.r);
        if (ig === null) { courseLenM.push(0); courseWireM.push(0); return 0; }
        const og = SuperAdobe.openingGaps(c.y, c.r, openings, i, chM);
        // True coil length: arch coils climb over their forms (woven heads).
        courseLenM.push(SuperAdobe.courseLength(c, openings, og.concat(ig), chM, Rfn));
        // wire on top of this course: not across an exposed top under an opening
        const ex = SuperAdobe.exposedTopGaps(c, prof[i + 1], i, openings, chM);
        courseWireM.push(ex.length ? SuperAdobe.courseLength(c, openings, og.concat(ig, ex), chM, Rfn) : courseLenM[i]);
        return SuperAdobe.solidFraction(og.concat(ig));
      });
      // One pre-made frame (form/buck) per built opening, timber by perimeter.
      openingFrames = openings.map(o => SuperAdobe.openingFrameLength(o));
      const top = isDome ? SuperAdobe.topClosure(prof, s.bagWidthCm, s.courseHeightCm, !!s.closedTop) : null;
      topClosure = top ? { closed: !!s.closedTop, spiralM: top.spiralM, concreteM3: top.concreteM3, skylights: top.skylights } : null;
      // the closure meshes are not needed here
      if (top) top.parts.forEach(p => p.geom.dispose && p.geom.dispose());
    }
    return Object.assign({}, s, shared, { innerR: s.diameter / 2, courseSolidFrac,
      courseLenM, courseWireM, openingFrames, topClosure });
  }

  // ── Opening warnings (§3.6.9 quadrant rule) + Table 3-1 bag hint ─────────
  function updateRuleHints() {
    const s = selected();
    const others = structures.filter(o => o.id !== s.id);

    // Dome height + whether a neighbouring dome/apse buttresses this one (§3.6.9).
    const prof = s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
    const domeHeight = prof.length ? prof[prof.length - 1].y : 0;
    const rOuter = s.diameter / 2 + (s.bagWidthCm || 50) / 100;
    const hasButtress = others.some(o => {
      if (o.type !== 'dome' && o.type !== 'cylinder') return false;
      const d = Math.hypot((o.x || 0) - (s.x || 0), (o.z || 0) - (s.z || 0));
      return d < rOuter + (o.diameter / 2 + (o.bagWidthCm || 50) / 100);
    });

    const warnings = [
      ...SuperAdobe.validateOpenings(s, s.diameter / 2, { domeHeight, hasButtress, profile: prof }),
      ...SuperAdobe.validateDoorCollisions(s, others),
    ];
    document.getElementById('opening-warnings').innerHTML = warnings.map(w =>
      `<p class="warning">⚠ ${w}</p>`).join('');

    // §3.6.7/§3.6.9 opening limits — ideal sizes + the widest door that fits.
    const maxDoor = SuperAdobe.maxDoorWidth(s, s.diameter / 2);
    const count = (s.doors || 0) + (s.windows || 0);
    // §3.6.9 buttress advisory (dome-level, not an opening violation).
    const needsButtress = s.type === 'dome'
      && s.diameter > SuperAdobe.OPENING_RULES.buttressDiameter
      && !hasButtress && !s.buttress;
    document.getElementById('opening-hint').innerHTML =
      `§3.6.7/9: ideal door <b>1.5×1.8 m</b>, window <b>1.0×1.5 m</b>. ` +
      `Up to 4 openings — one per quadrant, ≥ 1.25 m wall between. ` +
      (count > 0 ? `Widest door for this layout: <b>${maxDoor.toFixed(2)} m</b>. ` : '') +
      (needsButtress ? `<span class="warn-text">§3.6.9: Ø > 1.5 m must be buttressed — tick “Base buttress” (Foundation) or add an apse (“+ Ideal Apse”).</span>` : '');

    const rec = SuperAdobe.recommendedSack(s.diameter);
    const ok = Math.abs(s.bagWidthCm - rec.sw) <= 5;
    document.getElementById('bag-hint').innerHTML =
      `Table 3-1 recommends <b>${rec.sw} × ${rec.hs} cm</b> sacks for Ø ${s.diameter} m` +
      (ok ? '' : ` — <span class="warn-text">current ${s.bagWidthCm} cm is off-spec</span>`);
  }

  // ── Geometric coherency F (paper eq. 8′) — live worst-ring bearing ────────
  function updateCoherency() {
    const s = selected();
    const bar = document.getElementById('fbar');
    const val = document.getElementById('fbar-val');
    const hint = document.getElementById('coherency-hint');
    const skyHint = document.getElementById('skylight-hint');
    if (!bar) return;

    const prof = s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
    if (s.type === 'cylinder' || !prof.length) {
      bar.style.width = '100%'; bar.className = 'fbar';
      val.textContent = '—'; val.className = 'fbar-val';
      if (hint) hint.textContent = 'Straight walls — every course rests fully on the one below.';
      if (skyHint) skyHint.textContent = '';
      return;
    }

    const c = SuperAdobe.coherency(prof, s.bagWidthCm, s.courseHeightCm);
    const cls = c.minF >= 0.5 ? '' : (c.minF >= 0.25 ? 'warn' : 'fail');
    bar.style.width = `${Math.round(c.minF * 100)}%`;
    bar.className = 'fbar' + (cls ? ' ' + cls : '');
    val.textContent = 'F = ' + c.minF.toFixed(2);
    val.className = 'fbar-val' + (cls ? ' ' + cls : '');
    if (hint) hint.innerHTML =
      `Worst pair: courses ${c.atCourse}–${c.atCourse + 1} — ${Math.round(c.minF * 100)}% of the flat bag width ` +
      `(L = ${(c.L * 100).toFixed(0)} cm) rests on the ring below. ` +
      (c.minF >= 0.5
        ? 'Solid (the paper suggests F ≥ ¼–½).'
        : c.minF >= 0.25
          ? '<span class="warn-text">Low — the paper suggests F ≥ ¼. Raise pointiness, widen the skylight, or use wider bags.</span>'
          : '<span class="warn-text">Very low — top rings barely rest on the one below (paper Figs 9–11, rigid-body risk). Raise pointiness, widen the skylight, or use wider bags.</span>');

    if (skyHint) {
      if (s.type === 'dome') {
        const want = s.closedTop ? 0.06 : s.skylightRadius;
        skyHint.innerHTML = c.truncated
          ? `<span class="warn-text">⚠ Courses above ${prof[prof.length - 1].y.toFixed(2)} m would float (inward step &gt; flat bag width) — ` +
            `the dome stops with skylight r = ${c.achievedRt.toFixed(2)} m (requested ${want.toFixed(2)} m).</span>`
          : `Achieved skylight r = ${c.achievedRt.toFixed(2)} m at the top ring (tr is a lower bound — thesis “tmin”).`;
      } else skyHint.textContent = '';
    }
  }

  function updateFoundationHint() {
    const s = selected();
    const fRows = s.foundationRows || 0;
    const stepEl   = document.getElementById('val-foundationRows');
    const hintEl   = document.getElementById('foundation-hint');
    const heightEl = document.getElementById('lbl-foundation-height');
    if (stepEl)   stepEl.textContent = fRows;
    if (!hintEl || !heightEl) return;
    if (fRows === 0) {
      hintEl.textContent   = 'No cylindrical base — dome curves from ground level.';
      heightEl.textContent = '';
    } else {
      const hCm = Math.round(fRows * s.courseHeightCm);
      hintEl.textContent   = fRows >= 3
        ? `${fRows} courses = ${hCm} cm stem wall.`
        : `Add ≥3 courses for domes larger than Ø4 m.`;
      heightEl.textContent = `= ${hCm} cm`;
    }
  }

  function _doUpdate() {
    structures.forEach(recomputeProfile);
    updatePointinessLabel();
    updateFoundationHint();
    renderStructureList();
    updateRuleHints();
    updateCoherency();

    // Simulation (Stage 3): analyse first so the shell paints fresh colours.
    const inSim = window.AppLevels && window.AppLevels.level === 3;
    if (inSim) computeSim();

    // 3D scene
    if (window.SceneBuilder) {
      window.SceneBuilder.buildComplex(structures, {
        selectedId, stepMode: shared.stepMode, stepCourse: shared.stepCourse,
      });
    }

    if (inSim) renderSimResults();

    // Per-structure material results + aggregate
    const perResults = structures.map(s => Calculator.compute(paramsFor(s)));
    const complex = Calculator.aggregateComplex(perResults, shared, structures.length);

    updateComplexResults(complex);
    updateSelectedSummary(perResults[structures.indexOf(selected())], selected());

    // Layer plan (selected structure)
    LayerPlan.draw(document.getElementById('layer-plan-canvas'), {
      type: selected().type,
      profile: selected().profile,
      bagWidthCm: selected().bagWidthCm,
      courseHeightCm: selected().courseHeightCm,
      plasterVisible: document.getElementById('layer-plaster').checked,
      selectedCourse: shared.stepMode ? shared.stepCourse : null,
      openings: (selected().type === 'dome' || selected().type === 'cylinder') && selected().profile.length
        ? SuperAdobe.computeOpenings(selected(), selected().profile[selected().profile.length - 1].y) : [],
      closedTop: !!selected().closedTop,
      entranceOpts: (() => {
        const s = selected();
        if (s.type !== 'dome' || !s.profile.length || SuperAdobe.entranceType(s) === 'none') return null;
        const door = SuperAdobe.computeOpenings(s, s.profile[s.profile.length - 1].y).find(o => o.kind === 'door');
        return door && Math.abs(door.angle - SuperAdobe.computeOpenings(s, s.profile[s.profile.length - 1].y)[0].angle) < 1e-9
          ? SuperAdobe.entranceOptsFor(s, door) : null;
      })(),
    });

    drawDoorPreview();
  }

  // ── Render complex totals (right panel) ────────────────────────────────────
  function updateComplexResults(r) {
    document.querySelector('#stat-bags .stat-val').textContent = r.totalBagLengthM.toLocaleString();
    document.querySelector('#stat-wire .stat-val').textContent = r.totalWireM.toLocaleString();
    document.querySelector('#stat-fill .stat-val').textContent = r.totalFillM3.toFixed(1);
    document.querySelector('#stat-plaster .stat-val').textContent = r.plasterOuterM2.toFixed(0);

    const tbody = document.getElementById('detail-tbody');
    const rows = [
      ['Continuous sack (cut per ring)', r.totalBagLengthM, 'm'],
      ['Sack cuts (rings/runs)', r.totalBagCount, 'cuts'],
      ['Poly tube rolls (100m)', r.bagRolls100m, 'rolls'],
      ['Foundation sack (trench rows)', r.foundationBags, 'm'],
      ['Barbed wire (double strand)', r.totalWireM, 'm'],
      ['Wire rolls (400m)', r.wireRollsNeeded, 'rolls'],
      ['Fill material (loose)', r.fillLooseM3, 'm³'],
      ['Fill material (compacted)', r.totalFillM3, 'm³'],
      r.cementBags50kg > 0 ? ['Cement stabilizer (50kg)', r.cementBags50kg, 'bags'] : null,
      ['Rubble trench fill', r.gravelM3, 'm³'],
      ['Outer plaster area', r.plasterOuterM2, 'm²'],
      ['Inner plaster area', r.plasterInnerM2, 'm²'],
      ['Floor area (all)', r.floorAreaM2, 'm²'],
      r.framesCount > 0 ? ['Opening forms / bucks', r.framesCount, 'frames'] : null,
      r.frameTimberM > 0 ? ['Frame timber (jambs + head + sill)', r.frameTimberM, 'm'] : null,
      r.topConcreteM3 > 0 ? ['Concrete (top ring / cap, porch slab)', r.topConcreteM3, 'm³'] : null,
      r.skylights > 0 ? ['Skylight domes', r.skylights, 'pcs'] : null,
    ].filter(Boolean);
    tbody.innerHTML = rows.map(([label, val, unit]) =>
      `<tr><td>${label}</td><td>${typeof val === 'number' && !Number.isInteger(val) ? val.toFixed(2) : val.toLocaleString()}</td><td>${unit}</td></tr>`
    ).join('');

    const phases = [
      { label: 'Foundation', days: r.foundationDays },
      { label: 'Earthbag work', days: r.constructionDays },
      { label: 'Openings', days: r.openingsDays },
      { label: 'Plastering', days: r.plasterDays },
      { label: 'Curing/dry', days: r.dryingDays },
    ];
    const maxDays = Math.max(...phases.map(p => p.days), 1);
    document.getElementById('time-breakdown').innerHTML = phases.map(p =>
      `<div class="tb-row">
        <span class="tb-label">${p.label}</span>
        <div class="tb-bar-wrap"><div class="tb-bar" style="width:${(p.days / maxDays * 100).toFixed(0)}%"></div></div>
        <span class="tb-val">${p.days}d</span>
      </div>`).join('') +
      `<div class="tb-row" style="margin-top:6px;border-top:1px solid var(--border);padding-top:6px">
        <span class="tb-label" style="font-weight:700;color:var(--text)">Total calendar</span>
        <span class="tb-val" style="color:var(--accent);font-size:14px">${r.totalCalendarDays}d</span>
      </div>`;

    document.getElementById('eco-bar').style.width = r.ecoScore + '%';
    document.getElementById('eco-score-val').textContent = r.ecoScore + '/100';
    document.getElementById('eco-score-desc').textContent =
      Calculator.ecoDesc(r.ecoScore, shared.fillType, shared.cementPct);
  }

  // ── Selected-structure mini summary ────────────────────────────────────────
  function updateSelectedSummary(r, s) {
    const prof = s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
    const h = prof.length ? prof[prof.length - 1].y : 0;
    const items = [
      ['Name', s.name],
      ['Type', s.type],
      ['Height', `${h.toFixed(2)} m`],
      ['Courses', prof.length],
      ['Sack length', `${r.totalBagLengthM.toLocaleString()} m`],
      ['Fill (compacted)', `${r.totalFillM3.toFixed(1)} m³`],
      ['Floor area', `${r.floorAreaM2.toFixed(1)} m²`],
      ['Position', `${s.x}, ${s.z} m`],
    ];
    document.getElementById('mini-stats').innerHTML = items.map(([k, v]) =>
      `<div class="ms-row"><span class="ms-k">${k}</span><span class="ms-v">${v}</span></div>`).join('');
  }

  // ── Export text report (whole complex) ─────────────────────────────────────
  function exportReport() {
    structures.forEach(recomputeProfile);
    const perResults = structures.map(s => Calculator.compute(paramsFor(s)));
    const r = Calculator.aggregateComplex(perResults, shared, structures.length);
    const lines = [
      'SUPER ADOBE GENERATOR — COMPLEX MATERIAL REPORT',
      `Generated: ${new Date().toLocaleDateString()}`,
      '='.repeat(48),
      `Structures: ${structures.length}`,
      '',
    ];
    structures.forEach((s, i) => {
      const prof = s.type === 'vault' ? (s.profile.half || []) : (s.profile || []);
      const h = prof.length ? prof[prof.length - 1].y : 0;
      lines.push(`[${i + 1}] ${s.name} — ${s.type.toUpperCase()}`);
      lines.push(`    Inner Ø ${s.diameter} m · height ${h.toFixed(2)} m · ${prof.length} courses`);
      if (s.type !== 'cylinder') lines.push(`    Dome shape ${s.pointiness}% (arch offset ${((s.pointiness/100)*s.diameter/2).toFixed(2)} m) · skylight r=${s.skylightRadius} m`);
      lines.push(`    Position (${s.x}, ${s.z}) m · rotation ${s.rotDeg}° · ${s.doors} door(s), ${s.windows} window(s)`);
      lines.push('');
    });
    lines.push('── COMPLEX MATERIALS (all structures) ──────────');
    lines.push(`Continuous sack : ${r.totalBagLengthM} m in ${r.totalBagCount} cuts (${r.bagRolls100m} rolls × 100m)`);
    lines.push(`Barbed wire     : ${r.totalWireM} m double strand (${r.wireRollsNeeded} rolls × 400m)`);
    lines.push(`Fill material   : ${r.fillLooseM3} m³ loose / ${r.totalFillM3} m³ compacted`);
    if (r.cementBags50kg > 0) lines.push(`Cement stabiliz.: ${r.cementBags50kg} bags × 50kg`);
    lines.push(`Foundation fill : ${r.gravelM3} m³ gravel`);
    lines.push(`Outer plaster   : ${r.plasterOuterM2} m² (${r.plasterOuterKg} kg mix)`);
    lines.push(`Inner plaster   : ${r.plasterInnerM2} m² (${r.plasterInnerKg} kg mix)`);
    lines.push(`Floor area      : ${r.floorAreaM2} m²`);
    if (r.framesCount) lines.push(`Opening forms   : ${r.framesCount} frames, ${r.frameTimberM} m timber`);
    if (r.topConcreteM3) lines.push(`Concrete        : ${r.topConcreteM3} m³ concrete${r.skylights ? ', ' + r.skylights + ' skylight(s)' : ''}`);
    lines.push('');
    lines.push('── TIME ESTIMATE (one crew, whole complex) ─────');
    lines.push(`Crew            : ${shared.workers} workers @ ${shared.hoursPerDay}h/day (${shared.skillLevel})`);
    lines.push(`Foundation      : ${r.foundationDays} days`);
    lines.push(`Earthbag work   : ${r.constructionDays} days`);
    lines.push(`Openings        : ${r.openingsDays} days`);
    lines.push(`Plastering      : ${r.plasterDays} days`);
    lines.push(`Plaster curing  : ${r.dryingDays} days`);
    lines.push('─────────────────────────────────────────');
    lines.push(`Total calendar  : ${r.totalCalendarDays} days`);
    lines.push('');
    lines.push(`Eco score       : ${r.ecoScore}/100`);
    lines.push(Calculator.ecoDesc(r.ecoScore, shared.fillType, shared.cementPct));

    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `superadobe-complex-${Date.now()}.txt`;
    a.click();
  }

  // ── Door head preview (interactive crown) ──────────────────────────────────
  // A small elevation of the door: the timber frame (jambs + head form) and
  // the arch coils carried over it, exactly as the engine builds them. Drag
  // the CROWN ● up/down to set the rise (a flat or semicircular head becomes
  // a segmental arc; pointed / catenary heads keep their shape).
  const doorPv = { sc: 60, sy0: 150, hw: 0.45, springline: 1.85, dragging: false };

  function doorPreviewGeom() {
    const s = selected();
    const prof = s.profile || [];
    const arr = s.type === 'vault' ? (prof.half || []) : prof;
    const topY = arr.length ? arr[arr.length - 1].y : 2.3;
    const ops = SuperAdobe.computeOpenings(Object.assign({}, s, { doors: 1, windows: 0 }), topY);
    const o = ops[0];
    return { o, springline: o.springline, hw: o.width / 2, shape: o.headShape, arcH: o.arcHeight,
             ch: (s.courseHeightCm || 12) / 100 };
  }

  function drawDoorPreview() {
    const host = document.getElementById('door-head-preview');
    if (!host) return;
    const { o, springline, hw, shape, arcH, ch } = doorPreviewGeom();
    const K = o.archRings || 0;
    const VBW = 240, VBH = 168, sy0 = 148, cx = 120;
    const sc = Math.min((sy0 - 16) / (springline + 1.6), (VBW / 2 - 18) / (hw + 0.45));
    Object.assign(doorPv, { sc, sy0, hw, springline });
    const MX = xm => (cx + xm * sc).toFixed(1);
    const MY = ym => (sy0 - ym * sc).toFixed(1);
    const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + MX(p[0]) + ',' + MY(p[1])).join(' ');

    // Head curve as a sampled polyline (the engine's own headY).
    const headPts = [];
    for (let i = 0; i <= 48; i++) {
      const x = -hw + (i / 48) * 2 * hw;
      headPts.push([x, SuperAdobe.headY(o, x)]);
    }
    const bag = '#c89850', wood = '#9a6a3a', grid = 'rgba(255,255,255,0.12)', green = '#4ade80', txt = 'rgba(255,255,255,0.55)';
    const lw = Math.max(2, ch * sc * 0.85);

    let svg = `<svg viewBox="0 0 ${VBW} ${VBH}" width="100%" style="touch-action:none;cursor:ns-resize;background:rgba(0,0,0,0.18);border-radius:6px">`;
    svg += `<line x1="8" y1="${sy0}" x2="${VBW - 8}" y2="${sy0}" stroke="${grid}" stroke-width="1"/>`;
    // Courses beside the jambs (butting the frame) …
    for (let y = o.bottom + ch / 2; y < springline; y += ch) {
      svg += `<line x1="${MX(-hw - 0.4)}" y1="${MY(y)}" x2="${MX(-hw)}" y2="${MY(y)}" stroke="${bag}" stroke-width="${lw}" opacity="0.45"/>`;
      svg += `<line x1="${MX(hw)}" y1="${MY(y)}" x2="${MX(hw + 0.4)}" y2="${MY(y)}" stroke="${bag}" stroke-width="${lw}" opacity="0.45"/>`;
    }
    // … the arch coils carried over the form (woven back into the course) …
    if (shape !== 'flat') {
      for (let j = 0; j < K; j++) {
        const y = springline + (j + 0.5) * ch;
        const E = SuperAdobe.extrados(o, (j + 0.5) * ch);
        const pts = [];
        for (let i = 0; i <= 60; i++) {
          const x = -(hw + 0.4) + (i / 60) * 2 * (hw + 0.4);
          pts.push([x, Math.max(y, E.eval(x))]);
        }
        svg += `<path d="${path(pts)}" fill="none" stroke="${bag}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round" opacity="${0.95 - j * 0.15}"/>`;
      }
    } else {
      svg += `<line x1="${MX(-hw - 0.4)}" y1="${MY(springline + ch / 2)}" x2="${MX(hw + 0.4)}" y2="${MY(springline + ch / 2)}" stroke="${bag}" stroke-width="${lw}" opacity="0.9"/>`;
    }
    // … and the timber frame: jambs + head form.
    svg += `<path d="${path([[-hw, o.bottom], [-hw, springline]].concat(headPts.slice(1, -1)).concat([[hw, springline], [hw, o.bottom]]))}" fill="none" stroke="${wood}" stroke-width="3" stroke-linejoin="round"/>`;
    const crownY = o.top;
    svg += `<line x1="${MX(-hw - 0.3)}" y1="${MY(springline)}" x2="${MX(hw + 0.3)}" y2="${MY(springline)}" stroke="${grid}" stroke-width="1" stroke-dasharray="3 3"/>`;
    svg += `<circle id="door-pivot" cx="${MX(0)}" cy="${MY(crownY)}" r="5" fill="${green}" stroke="#0f1117" stroke-width="1.5"/>`;
    svg += `<text x="${cx}" y="${sy0 + 14}" fill="${txt}" font-size="9" text-anchor="middle">${(hw * 2).toFixed(2)} m · ${shape}${shape !== 'flat' ? ' · rise ' + arcH.toFixed(2) + ' m · ' + K + ' coil' + (K > 1 ? 's' : '') + ' over form' : ' · lintel'}</text>`;
    svg += `</svg>`;
    host.innerHTML = svg;
  }

  function setupDoorPreview() {
    const host = document.getElementById('door-head-preview');
    if (!host) return;
    const applyFromPointer = clientY => {
      const rect = host.getBoundingClientRect();
      const svgY = (clientY - rect.top) * (168 / rect.height);
      const ym = (doorPv.sy0 - svgY) / doorPv.sc;          // crown height (m)
      const s = selected();
      let hs = s.doorHeadShape || 'semicircle';
      if (hs === 'flat' || hs === 'semicircle') hs = 'arc';  // dragging makes it segmental
      const w = Math.min(1.5, s.doorWidthCm / 100);
      const rise = SuperAdobe.clampRise(hs, w, Math.max(0.05, ym - doorPv.springline));
      s.doorHeadShape = hs;
      s.doorArcHeight = Math.round(rise * 100) / 100;
      document.querySelectorAll('#door-head-shape .radio-card').forEach(c =>
        c.classList.toggle('active', c.dataset.headshape === hs));
      document.getElementById('row-archeight').style.display = '';
      setVal('s-archeight', 'n-archeight', s.doorArcHeight);
      drawDoorPreview();
      update();
    };
    host.addEventListener('pointerdown', e => {
      doorPv.dragging = true;
      try { host.setPointerCapture(e.pointerId); } catch (_) {}
      applyFromPointer(e.clientY);
      e.preventDefault();
    });
    host.addEventListener('pointermove', e => { if (doorPv.dragging) applyFromPointer(e.clientY); });
    const end = e => { doorPv.dragging = false; try { host.releasePointerCapture(e.pointerId); } catch (_) {} };
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
  }

  // ── Simulation (Level 3) ───────────────────────────────────────────────────
  const simEnv = Simulation.defaultEnv();
  let simField = 'utilization';
  let simResultsById = {};

  function setSimVal(sId, nId, v) {
    const s = document.getElementById(sId), n = document.getElementById(nId);
    if (s) s.value = v; if (n) n.value = v;
  }
  function syncSimControls() {
    const m = simEnv.material, l = simEnv.load;
    document.getElementById('sim-preset').value = simEnv.preset;
    document.getElementById('sim-preset-note').textContent = Simulation.MATERIAL_PRESETS[simEnv.preset].note;
    setSimVal('s-fc', 'n-fc', (m.fc / 1e6).toFixed(2));
    setSimVal('s-ft', 'n-ft', (m.ft / 1e6).toFixed(2));
    setSimVal('s-emod', 'n-emod', (m.E / 1e9).toFixed(2));
    setSimVal('s-mu', 'n-mu', m.mu);
    setSimVal('s-wind', 'n-wind', (l.windPressure / 1000).toFixed(1));
    setSimVal('s-seis', 'n-seis', l.seismicCoef);
    setSimVal('s-ground', 'n-ground', (l.groundBearing / 1000).toFixed(0));
  }

  function bindSimSlider(sId, nId, setter) {
    const s = document.getElementById(sId), n = document.getElementById(nId);
    const write = v => { setter(parseFloat(v)); update(); };
    s.addEventListener('input', () => { n.value = s.value; write(s.value); });
    n.addEventListener('change', () => { s.value = n.value; write(n.value); });
  }
  bindSimSlider('s-fc', 'n-fc', v => simEnv.material.fc = v * 1e6);
  bindSimSlider('s-ft', 'n-ft', v => simEnv.material.ft = v * 1e6);
  bindSimSlider('s-emod', 'n-emod', v => simEnv.material.E = v * 1e9);
  bindSimSlider('s-mu', 'n-mu', v => simEnv.material.mu = v);
  bindSimSlider('s-wind', 'n-wind', v => simEnv.load.windPressure = v * 1000);
  bindSimSlider('s-seis', 'n-seis', v => simEnv.load.seismicCoef = v);
  bindSimSlider('s-ground', 'n-ground', v => simEnv.load.groundBearing = v * 1000);

  document.getElementById('sim-preset').addEventListener('change', e => {
    Simulation.applyPreset(simEnv, e.target.value);
    syncSimControls();
    update();
  });

  document.querySelectorAll('.sim-field-btn').forEach(b => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.sim-field-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      simField = b.dataset.field;
      if (window.SceneBuilder) window.SceneBuilder.setSimField(simField);
      renderSimResults();
    });
  });

  // Compute analysis for every structure and hand the colours to the scene.
  function computeSim() {
    simResultsById = {};
    structures.forEach(s => {
      const others = structures.filter(o => o.id !== s.id);
      const res = Simulation.analyze(s, others, simEnv);
      if (res) simResultsById[s.id] = res;
    });
    if (window.SceneBuilder) window.SceneBuilder.setSimData(simResultsById, simField, true);
  }

  const MPa = pa => (pa / 1e6).toFixed(3);
  function renderSimResults() {
    const res = simResultsById[selectedId];
    const verdictEl = document.getElementById('sim-verdict');
    if (!res) { verdictEl.textContent = 'No analysis for this structure.'; verdictEl.className = 'sim-verdict warn'; return; }

    if (res.vault) {
      verdictEl.textContent = res.note; verdictEl.className = 'sim-verdict warn';
      document.getElementById('sim-global').innerHTML = '';
      document.getElementById('sim-bench').innerHTML = '';
      document.getElementById('sim-seismic').innerHTML = '';
      renderThermal(res.thermal);
      return;
    }

    // Verdict + utilisation
    verdictEl.textContent = res.verdict;
    verdictEl.className = 'sim-verdict ' + res.verdictClass;
    document.getElementById('sim-util-bar').style.width = Math.min(100, res.overallUtil * 100).toFixed(0) + '%';
    document.getElementById('sim-util-val').textContent = res.overallUtil.toFixed(2);
    document.getElementById('sim-gov').textContent =
      `${res.peak.govMode} · ring ${res.peak.govRing + 1}`;

    // Global stability checks
    document.getElementById('sim-global').innerHTML = Object.values(res.global).map(g => {
      const pass = g.ratio >= 1;
      const fill = Math.min(100, 100 / Math.max(0.05, g.ratio));
      const col = pass ? 'var(--accent)' : 'var(--red)';
      const ratioTxt = g.ratio === 99 ? 'n/a' : g.ratio >= 99 ? '≥ 99×' : g.ratio.toFixed(2) + '×';
      return `<div class="sim-check ${pass ? 'pass' : 'fail'}">
        <span class="sim-check-icon">${pass ? '✓' : '✗'}</span>
        <span class="sim-check-name">${g.name}</span>
        <span class="sim-check-bar-wrap"><span class="sim-check-bar" style="width:${fill}%;background:${col}"></span></span>
        <span class="sim-check-val">${ratioTxt}</span>
      </div>`;
    }).join('');

    // Doorway extension vs none — the buttressing effect on the springings.
    const en = res.entrance;
    if (en) {
      const names = { none: 'no extension', arms: 'side arms', stepped: 'stepped arms', flat: 'flat-roof porch', vault: 'arched vault' };
      const fmt = v => v >= 99 ? 'n/a' : v.toFixed(2) + '×';
      document.getElementById('sim-global').innerHTML +=
        `<p class="hint" style="margin-top:6px">Entrance (${names[en.type] || en.type}): springing thrust reserve ${fmt(en.thrustRatio)}` +
        (en.type !== 'none' && en.thrustRatioNone < 99 ? ` vs ${fmt(en.thrustRatioNone)} with no extension` : '') +
        `; head course ${fmt(en.headRatio)}. Estimates (load triangle + arch thrust), not FEA.</p>`;
    }

    // Peak stresses vs thesis FEA envelope
    const b = res.bench;
    const benchRow = (label, val, limit, unit, conv) => {
      const ok = val <= limit;
      return `<tr><td>${label}</td>
        <td style="color:${ok ? 'var(--accent)' : 'var(--red)'}">${conv(val)}</td>
        <td>≤ ${conv(limit)} ${unit}</td></tr>`;
    };
    document.getElementById('sim-bench').innerHTML =
      benchRow('Peak tension', b.tension.val, b.tension.limit, 'MPa', MPa) +
      benchRow('Peak compression', b.compression.val, b.compression.limit, 'MPa', MPa) +
      benchRow('Peak shear', b.shear.val, b.shear.limit, 'MPa', MPa) +
      benchRow('Max deflection', b.deflect.val, b.deflect.limit, 'mm', v => (v * 1000).toFixed(2));

    // Seismic
    const sm = res.seismic;
    document.getElementById('sim-seismic').innerHTML = miniRows([
      ['Base shear', (sm.baseShear / 1000).toFixed(1) + ' kN'],
      ['Overturn ratio', sm.overturnRatio >= 99 ? 'n/a' : sm.overturnRatio.toFixed(2) + '×'],
      ['Sliding ratio', sm.slideRatio >= 99 ? 'n/a' : sm.slideRatio.toFixed(2) + '×'],
      ['Fundamental period', sm.period.toFixed(2) + ' s'],
    ]);

    renderThermal(res.thermal);
    updateLegend(res);
  }

  function renderThermal(t) {
    if (!t) { document.getElementById('sim-thermal').innerHTML = ''; return; }
    let comfort = 'Low mass';
    if (t.timeLag >= 10) comfort = 'Excellent (desert-grade)';
    else if (t.timeLag >= 6) comfort = 'Very good';
    else if (t.timeLag >= 3) comfort = 'Good';
    document.getElementById('sim-thermal').innerHTML = miniRows([
      ['U-value', t.U.toFixed(2) + ' W/m²K'],
      ['Thermal resistance', t.R.toFixed(2) + ' m²K/W'],
      ['Time lag', t.timeLag.toFixed(1) + ' h'],
      ['Decrement factor', t.decrement.toFixed(2)],
      ['Thermal mass', t.arealMass.toFixed(0) + ' kJ/m²K'],
      ['Inner swing', '±' + (t.innerSwing / 2).toFixed(1) + ' °C'],
      ['Comfort', comfort],
    ]);
  }

  function miniRows(items) {
    return items.map(([k, v]) =>
      `<div class="ms-row"><span class="ms-k">${k}</span><span class="ms-v">${v}</span></div>`).join('');
  }

  function updateLegend(res) {
    const f = Simulation.FIELDS[simField];
    const range = Simulation.fieldRange(res, simField);
    document.getElementById('sim-legend-title').textContent = f.label + (f.unit ? ` (${f.unit})` : '');
    const bar = document.getElementById('sim-legend-bar');
    bar.classList.toggle('diverging', !!f.signed);
    const lo = document.getElementById('sim-legend-lo'), hi = document.getElementById('sim-legend-hi');
    if (simField === 'utilization') { lo.textContent = '0'; hi.textContent = Math.max(1, range.hi).toFixed(1); }
    else if (simField === 'bearing') { lo.textContent = 'low'; hi.textContent = 'F=' + range.hi.toFixed(2); }
    else { lo.textContent = range.lo.toFixed(range.lo < 1 ? 2 : 1); hi.textContent = range.hi.toFixed(range.hi < 1 ? 2 : 1); }
  }

  // Called by levels.js when the Simulation tab is opened.
  window.onEnterSimulation = function () { syncSimControls(); update(); };

  // ── Land scan upload (window.LandScan → SceneBuilder.setTerrain) ─────────────
  let landFile = null, landUp = 'auto';
  const land1 = v => (Math.round(v * 10) / 10).toFixed(1);

  function applyLandScan() {
    if (!landFile || !window.LandScan || !window.SceneBuilder) return;
    const scale = parseFloat(document.getElementById('land-scale').value) || 1;
    const drop = document.getElementById('land-drop');
    const info = document.getElementById('land-info');
    const label = document.getElementById('land-drop-label');
    label.textContent = 'Reading scan…';
    window.LandScan.loadFile(landFile, { upAxis: landUp, scale }).then(terrain => {
      window.SceneBuilder.setTerrain(terrain);     // rebuilds + re-plants domes
      const i = terrain.info;
      label.textContent = landFile.name;
      drop.classList.add('loaded');
      info.style.display = '';
      info.innerHTML =
        `<b>${landFile.name}</b><br>` +
        `${land1(i.sizeX)} × ${land1(i.sizeZ)} m plot · ${land1(i.sizeY)} m relief<br>` +
        `${i.points.toLocaleString()} pts → ${i.nx}×${i.nz} grid · up = ${i.upAxis.toUpperCase()}`;
      document.getElementById('land-clear-row').style.display = '';
    }).catch(err => {
      label.textContent = 'Upload point cloud (.ply / .xyz)';
      drop.classList.remove('loaded');
      info.style.display = '';
      info.innerHTML = `<span style="color:var(--red)">${err.message || 'Could not load this scan.'}</span>`;
    });
  }

  function clearLandScan() {
    landFile = null;
    if (window.LandScan) window.LandScan.clear();
    if (window.SceneBuilder) window.SceneBuilder.clearTerrain();   // back to procedural ground
    document.getElementById('land-drop').classList.remove('loaded');
    document.getElementById('land-drop-label').textContent = 'Upload point cloud (.ply / .xyz)';
    document.getElementById('land-info').style.display = 'none';
    document.getElementById('land-clear-row').style.display = 'none';
    document.getElementById('land-file').value = '';
  }

  function setupLandScan() {
    const fileInput = document.getElementById('land-file');
    const drop = document.getElementById('land-drop');
    if (!fileInput || !drop) return;
    fileInput.addEventListener('change', e => {
      if (e.target.files && e.target.files[0]) { landFile = e.target.files[0]; applyLandScan(); }
    });
    // Drag & drop a file onto the label
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('dragover'); }));
    drop.addEventListener('drop', e => {
      if (e.dataTransfer.files && e.dataTransfer.files[0]) { landFile = e.dataTransfer.files[0]; applyLandScan(); }
    });
    // Up-axis segmented control + scale → re-grid the loaded cloud
    document.querySelectorAll('#land-up .seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#land-up .seg-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        landUp = btn.dataset.up;
        if (landFile) applyLandScan();
      });
    });
    document.getElementById('land-scale').addEventListener('change', () => { if (landFile) applyLandScan(); });
    document.getElementById('btn-land-clear').addEventListener('click', clearLandScan);
  }

  // ── Design state (save / load, used by designio.js and blueprint.js) ──────
  // A design file holds every user choice: the structures' parameters, the
  // shared crew / material settings, the simulation inputs and the stage.
  // Derived data (profiles, results) is rebuilt on load. Values are checked
  // and clamped to the controls' ranges, so a hand-edited or older file can
  // never put the generator into a state the UI could not produce.
  const DESIGN_FORMAT = 'superadobe-design';
  const DESIGN_VERSION = 1;
  const S_NUM = {           // key: [min, max, integer?]
    diameter: [2, 12], pointiness: [0, 150], skylightRadius: [0.1, 1.5],
    foundationRows: [0, 10, true], wallHeight: [1, 6], vaultLength: [2, 20],
    bagWidthCm: [30, 80], courseHeightCm: [8, 20], doors: [0, 4, true], windows: [0, 4, true],
    windowDiameterCm: [40, 160], doorWidthCm: [60, 150], doorArcHeight: [0.05, 2.4],
    archRings: [1, 3, true], corridorLen: [0.6, 3], x: [-200, 200], z: [-200, 200], rotDeg: [-3600, 3600],
  };
  const S_ENUM = {
    type: ['dome', 'cylinder', 'vault'],
    windowShape: ['arch', 'rect', 'circle'],
    doorHeadShape: SuperAdobe.HEAD_SHAPES,
    entrance: SuperAdobe.ENTRANCE_TYPES,
  };
  const S_BOOL = ['closedTop', 'eyebrows', 'buttress'];
  const optionValues = sel => Array.from(document.querySelectorAll(sel)).map(e => e.value || e.dataset.fill);
  let projectName = '';

  function getDesign() {
    const keep = Object.keys(S_NUM).concat(Object.keys(S_ENUM), S_BOOL, ['name']);
    return {
      format: DESIGN_FORMAT,
      version: DESIGN_VERSION,
      app: 'Super Adobe Generator',
      savedAt: new Date().toISOString(),
      project: { name: projectName },
      stage: (window.AppLevels && window.AppLevels.level) || 1,
      selectedIndex: Math.max(0, structures.findIndex(s => s.id === selectedId)),
      structures: structures.map(s => {
        const o = {};
        keep.forEach(k => { if (s[k] !== undefined) o[k] = s[k]; });
        return o;
      }),
      shared: {
        fillType: shared.fillType, cementPct: shared.cementPct, workers: shared.workers,
        hoursPerDay: shared.hoursPerDay, skillLevel: shared.skillLevel,
      },
      simulation: {
        preset: simEnv.preset, field: simField,
        material: Object.assign({}, simEnv.material), load: Object.assign({}, simEnv.load),
        factors: Object.assign({}, simEnv.factors), thermal: Object.assign({}, simEnv.thermal),
      },
    };
  }

  // Validate + normalise a parsed design file. Throws Error with a readable
  // message when the file is not a design; returns { design, warnings }.
  function checkDesign(raw) {
    const warn = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('This file does not contain a design.');
    if (raw.format && raw.format !== DESIGN_FORMAT) throw new Error(`Not a Super Adobe design file (format "${String(raw.format).slice(0, 40)}").`);
    if (!raw.format) warn.push('File has no format tag; read it as a design anyway.');
    const ver = Number(raw.version) || 0;
    if (ver > DESIGN_VERSION) warn.push(`File was saved by a newer version (v${ver}); unknown settings were ignored.`);
    if (!Array.isArray(raw.structures) || !raw.structures.length) throw new Error('The file has no structures in it.');
    if (raw.structures.length > 50) throw new Error('The file has too many structures (max 50).');
    let fixed = 0;
    const list = raw.structures.map((p, i) => {
      const d = defaultStructure({ id: 0 }), o = { name: d.name + ' ' + (i + 1) };
      if (!p || typeof p !== 'object') { fixed++; return o; }
      if (typeof p.name === 'string' && p.name.trim()) o.name = p.name.trim().slice(0, 60);
      Object.keys(S_NUM).forEach(k => {
        if (p[k] === undefined) return;
        let v = Number(p[k]);
        const [lo, hi, int] = S_NUM[k];
        if (!isFinite(v)) { fixed++; return; }
        if (int) v = Math.round(v);
        const c = Math.max(lo, Math.min(hi, v));
        if (c !== v) fixed++;
        o[k] = c;
      });
      Object.keys(S_ENUM).forEach(k => {
        if (p[k] === undefined) return;
        if (S_ENUM[k].includes(p[k])) o[k] = p[k]; else fixed++;
      });
      S_BOOL.forEach(k => { if (p[k] !== undefined) o[k] = !!p[k]; });
      // v0 files (no entrance field) carried only the corridor flag
      if (p.entrance === undefined && p.corridor === false) o.entrance = 'none';
      return o;
    });
    const sh = {}, rs = raw.shared || {};
    if (optionValues('.rl-item').includes(rs.fillType)) sh.fillType = rs.fillType; else if (rs.fillType !== undefined) fixed++;
    if (optionValues('#sel-skill option').includes(rs.skillLevel)) sh.skillLevel = rs.skillLevel; else if (rs.skillLevel !== undefined) fixed++;
    [['cementPct', 0, 10], ['workers', 1, 12], ['hoursPerDay', 4, 12]].forEach(([k, lo, hi]) => {
      if (rs[k] === undefined) return;
      const v = Math.round(Number(rs[k]));
      if (!isFinite(v)) { fixed++; return; }
      sh[k] = Math.max(lo, Math.min(hi, v));
      if (sh[k] !== v) fixed++;
    });
    if (fixed) warn.push(`${fixed} value${fixed > 1 ? 's were' : ' was'} missing a valid setting or out of range and ${fixed > 1 ? 'were' : 'was'} adjusted.`);
    const stage = [1, 2, 3].includes(Number(raw.stage)) ? Number(raw.stage) : 1;
    const name = raw.project && typeof raw.project.name === 'string' ? raw.project.name.slice(0, 80) : '';
    return {
      design: {
        structures: list, shared: sh, stage, projectName: name,
        selectedIndex: Math.max(0, Math.min(list.length - 1, Math.round(Number(raw.selectedIndex)) || 0)),
        simulation: raw.simulation && typeof raw.simulation === 'object' ? raw.simulation : null,
      },
      warnings: warn,
    };
  }

  function loadDesign(raw) {
    const { design: d, warnings } = checkDesign(raw);
    nextId = 1;
    structures = d.structures.map(p => defaultStructure(p));
    structures.forEach(s => { s.corridor = SuperAdobe.entranceType(s) !== 'none'; });
    selectedId = structures[d.selectedIndex].id;
    projectName = d.projectName;
    // shared settings + their controls
    Object.assign(shared, d.shared, { stepMode: false, stepCourse: 0 });
    document.querySelectorAll('.rl-item').forEach(i => i.classList.toggle('active', i.dataset.fill === shared.fillType));
    setVal('s-cement', 'n-cement', shared.cementPct);
    document.getElementById('val-workers').textContent = shared.workers;
    document.getElementById('val-hours').textContent = shared.hoursPerDay;
    document.getElementById('sel-skill').value = shared.skillLevel;
    document.getElementById('cn-all').classList.add('active');
    document.getElementById('cn-step').classList.remove('active');
    document.getElementById('cn-step-controls').style.display = 'none';
    // simulation inputs: start from defaults, take only known finite numbers
    const env = Simulation.defaultEnv(), rsim = d.simulation;
    if (rsim) {
      if (Simulation.MATERIAL_PRESETS[rsim.preset]) Simulation.applyPreset(env, rsim.preset);
      ['material', 'load', 'factors', 'thermal'].forEach(g => {
        const src = rsim[g];
        if (!src || typeof src !== 'object') return;
        Object.keys(env[g]).forEach(k => { const v = Number(src[k]); if (src[k] !== undefined && isFinite(v)) env[g][k] = v; });
      });
      if (rsim.field && document.querySelector(`.sim-field-btn[data-field="${rsim.field}"]`)) simField = rsim.field;
    }
    Object.keys(simEnv).forEach(k => delete simEnv[k]);
    Object.assign(simEnv, env);
    document.querySelectorAll('.sim-field-btn').forEach(x => x.classList.toggle('active', x.dataset.field === simField));
    if (window.SceneBuilder) window.SceneBuilder.setSimData({}, simField, true);
    syncSimControls();
    syncControlsFromSelected();
    // stage: Simulation only when its tab is available
    let stage = d.stage;
    const simTab = document.querySelector('.step-tab[data-level="3"]');
    if (stage === 3 && simTab && simTab.hidden) stage = 2;
    if (window.AppLevels) window.AppLevels.setLevel(stage);
    _doUpdate();
    return warnings;
  }

  window.DesignState = {
    get: getDesign,
    load: loadDesign,
    check: raw => checkDesign(raw),
    structures: () => { structures.forEach(recomputeProfile); return structures; },
    selectedId: () => selectedId,
    get projectName() { return projectName; },
    set projectName(v) { projectName = String(v || '').slice(0, 80); },
  };

  // ── Init ──────────────────────────────────────────────────────────────────
  setupDoorPreview();
  setupLandScan();
  syncSimControls();
  syncControlsFromSelected();
  // setTimeout, not requestAnimationFrame: rAF never fires in a hidden tab,
  // which would leave the first build (status bar, results, scene) unrun.
  setTimeout(_doUpdate, 0);

})();
