/**
 * designio.js
 * File menu of the generator:
 *   • Save / Open a design file (.superadobe.json, versioned — see
 *     DesignState in ui.js for the schema and the checks on load)
 *   • Export the 3D model on screen as GLB, OBJ or STL (three.js r134
 *     exporters, loaded on first use)
 *   • Blueprints dialog: A3 drawing sheet of the Layout model (blueprint.js),
 *     downloadable as SVG, PDF or PNG.
 */
(function () {
  // The three.js examples (exporters) are not on cdnjs; jsDelivr serves the
  // same r134 release (npm three@0.134.0) the page loads from cdnjs.
  const EXPORTERS = 'https://cdn.jsdelivr.net/npm/three@0.134.0/examples/js/exporters/';
  const $ = id => document.getElementById(id);

  // ── helpers ──
  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function slug() {
    const n = (window.DesignState && window.DesignState.projectName) || '';
    const s = n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return s || 'superadobe-design';
  }
  let toastTimer = null;
  function toast(msg, kind) {
    let t = $('io-toast');
    if (!t) { t = document.createElement('div'); t.id = 'io-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.className = 'io-toast show ' + (kind || '');
    t.textContent = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), kind === 'error' ? 7000 : 4000);
  }
  const loaded = {};
  function loadScript(file, global) {
    if (THREE[global]) return Promise.resolve();
    if (!loaded[file]) {
      loaded[file] = new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = EXPORTERS + file;
        s.onload = () => THREE[global] ? res() : rej(new Error(global + ' did not load'));
        s.onerror = () => { delete loaded[file]; rej(new Error('Could not load the ' + global + ' (offline?)')); };
        document.head.appendChild(s);
      });
    }
    return loaded[file];
  }

  // ── File menu ──
  const menuBtn = $('btn-file'), menu = $('file-menu');
  function setMenu(open) {
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  menuBtn.addEventListener('click', e => { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  menu.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    setMenu(false);
    const act = b.dataset.act;
    if (act === 'save') saveDesign();
    else if (act === 'open') $('design-file').click();
    else if (act.startsWith('export-')) export3D(act.slice(7));
  });

  // ── Save / Open design ──
  function saveDesign() {
    const d = window.DesignState.get();
    download(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), slug() + '.superadobe.json');
    toast('Design saved as ' + slug() + '.superadobe.json');
  }
  function openDesignFile(file) {
    if (!file) return;
    if (file.size > 5e6) { toast('That file is too large to be a design file.', 'error'); return; }
    file.text().then(txt => {
      let raw;
      try { raw = JSON.parse(txt); } catch (_) { throw new Error('This is not a design file (not valid JSON).'); }
      const warnings = window.DesignState.load(raw);
      const n = raw.structures.length;
      toast(`Loaded "${file.name}" — ${n} structure${n > 1 ? 's' : ''}.` + (warnings.length ? ' ' + warnings.join(' ') : ''), warnings.length ? 'warn' : '');
    }).catch(err => toast('Could not open the design: ' + (err.message || err), 'error'));
  }
  $('design-file').addEventListener('change', e => {
    openDesignFile(e.target.files && e.target.files[0]);
    e.target.value = '';
  });
  // Ctrl/⌘+S saves, Ctrl/⌘+O opens
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === 's') { e.preventDefault(); saveDesign(); }
    else if (k === 'o') { e.preventDefault(); $('design-file').click(); }
  });
  // drop a design file on the 3D view to open it
  const vp = $('viewport-container');
  vp.addEventListener('dragover', e => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) e.preventDefault(); });
  vp.addEventListener('drop', e => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f && /\.json$/i.test(f.name)) { e.preventDefault(); openDesignFile(f); }
  });

  // ── 3D export ──
  function export3D(fmt) {
    const stage = (window.AppLevels && window.AppLevels.level) || 1;
    const stageName = ['', 'layout', 'layering', 'simulation'][stage] || 'model';
    const base = `${slug()}-${stageName}`;
    toast('Exporting ' + fmt.toUpperCase() + '…');
    const obj = window.SceneBuilder.exportObject();
    if (!obj.children.length) { toast('Nothing to export — the model is empty.', 'error'); return; }
    const fail = err => toast('Export failed: ' + (err.message || err), 'error');
    if (fmt === 'glb') {
      loadScript('GLTFExporter.js', 'GLTFExporter').then(() => {
        new THREE.GLTFExporter().parse(obj, res => {
          download(new Blob([res], { type: 'model/gltf-binary' }), base + '.glb');
          toast('Saved ' + base + '.glb');
        }, { binary: true, onlyVisible: true });
      }).catch(fail);
    } else if (fmt === 'obj') {
      loadScript('OBJExporter.js', 'OBJExporter').then(() => {
        const txt = '# Super Adobe Generator — ' + stageName + ' model, units: metres, Y up\n' + new THREE.OBJExporter().parse(obj);
        download(new Blob([txt], { type: 'text/plain' }), base + '.obj');
        toast('Saved ' + base + '.obj');
      }).catch(fail);
    } else if (fmt === 'stl') {
      loadScript('STLExporter.js', 'STLExporter').then(() => {
        const data = new THREE.STLExporter().parse(obj, { binary: true });
        download(new Blob([data], { type: 'model/stl' }), base + '.stl');
        toast('Saved ' + base + '.stl');
      }).catch(fail);
    }
  }

  // ── Blueprints dialog ──
  const dlg = $('bp-dialog'), host = $('bp-preview'), nameIn = $('bp-project');
  let current = null, bpStep = 1;
  const stepBtns = Array.from(document.querySelectorAll('#bp-step .seg-btn'));
  const setStep = n => { bpStep = n; stepBtns.forEach(b => b.classList.toggle('active', +b.dataset.step === n)); };
  stepBtns.forEach(b => b.addEventListener('click', () => { if (+b.dataset.step !== bpStep) { setStep(+b.dataset.step); draw(); } }));
  function draw() {
    host.innerHTML = '<p class="bp-busy">Drawing…</p>';
    setTimeout(() => {
      try {
        const t0 = performance.now();
        const res = window.Blueprint.generate({ projectName: nameIn.value, step: bpStep });
        const svg = window.Blueprint.toSVG(res);
        current = { res, svg };
        host.innerHTML = svg;
        $('bp-meta').textContent = `${bpStep === 2 ? 'Step 2 · Layering' : 'Step 1 · Layout'} · A3 sheet · scale 1:${res.scale} · ${Math.round(performance.now() - t0)} ms`;
      } catch (err) {
        current = null;
        host.innerHTML = `<p class="bp-busy">Could not draw: ${String(err.message || err).replace(/</g, '&lt;')}</p>`;
      }
    }, 30);
  }
  $('btn-blueprints').addEventListener('click', () => {
    nameIn.value = window.DesignState.projectName || '';
    // open on the step being worked on (Simulation → the Layering drawings)
    setStep(Math.min(2, (window.AppLevels && window.AppLevels.level) || 1));
    dlg.hidden = false;
    draw();
  });
  const close = () => { dlg.hidden = true; host.innerHTML = ''; current = null; };
  $('bp-close').addEventListener('click', close);
  dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) close(); });
  let nameTimer = null;
  nameIn.addEventListener('input', () => {
    window.DesignState.projectName = nameIn.value;
    clearTimeout(nameTimer);
    nameTimer = setTimeout(draw, 500);
  });
  const bpName = ext => `${slug()}-blueprints-${bpStep === 2 ? 'step2-layering' : 'step1-layout'}.${ext}`;
  $('bp-svg').addEventListener('click', () => current && download(new Blob([current.svg], { type: 'image/svg+xml' }), bpName('svg')));
  $('bp-pdf').addEventListener('click', () => current && download(window.Blueprint.toPDF(current.res), bpName('pdf')));
  $('bp-png').addEventListener('click', () => {
    if (!current) return;
    window.Blueprint.toPNG(current.svg, 200).then(b => download(b, bpName('png'))).catch(err => toast(err.message, 'error'));
  });

  window.DesignIO = { saveDesign, openDesignFile, export3D };
})();
