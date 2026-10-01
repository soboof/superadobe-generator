/**
 * ar.js
 * "View in AR": exports the current design (structures + furniture, optional
 * scenery) to a binary glTF in the browser and hands it to Google's
 * <model-viewer>, which places it on the real floor:
 *   • Android Chrome → WebXR immersive-ar (ARCore)
 *   • iPhone / iPad Safari → AR Quick Look (model-viewer converts to USDZ)
 *   • desktop → interactive 3D preview + .glb download
 * Both libraries load on first use only, so the designer stays light.
 */
(function () {
  if (!window.SceneBuilder) return;

  const GLTF_EXPORTER = 'https://cdn.jsdelivr.net/npm/three@0.134.0/examples/js/exporters/GLTFExporter.js';
  const MODEL_VIEWER = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@3.5.0/dist/model-viewer.min.js';
  const TABLETOP = 1 / 25;

  const loaded = {};
  function loadScript(src, module) {
    if (loaded[src]) return loaded[src];
    loaded[src] = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      if (module) s.type = 'module';
      s.src = src; s.async = true;
      s.onload = resolve;
      s.onerror = () => { delete loaded[src]; reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
    return loaded[src];
  }

  const opts = { content: 'all', scale: 'life', scenery: false };

  // ── Modal ──
  const modal = document.createElement('div');
  modal.id = 'ar-modal';
  modal.className = 'ar-modal';
  modal.hidden = true;
  modal.innerHTML = `
    <div class="ar-card" role="dialog" aria-modal="true" aria-labelledby="ar-title">
      <div class="ar-head">
        <h3 id="ar-title">View in AR</h3>
        <button type="button" class="ar-close" id="ar-close" aria-label="Close">✕</button>
      </div>
      <div class="ar-stage" id="ar-stage">
        <div class="ar-status" id="ar-status">Preparing model…</div>
      </div>
      <div class="ar-opts">
        <div class="ar-opt">
          <span class="ar-opt-label">Show</span>
          <div class="seg" id="ar-content">
            <button type="button" class="seg-btn active" data-v="all">Domes + furniture</button>
            <button type="button" class="seg-btn" data-v="structure">Domes</button>
            <button type="button" class="seg-btn" data-v="furniture">Furniture</button>
          </div>
        </div>
        <div class="ar-opt">
          <span class="ar-opt-label">Scale</span>
          <div class="seg" id="ar-scale">
            <button type="button" class="seg-btn active" data-v="life">Life size 1:1</button>
            <button type="button" class="seg-btn" data-v="table">Tabletop 1:25</button>
          </div>
        </div>
        <label class="chk-row"><input type="checkbox" id="ar-scenery" /> Include nearby scenery (trees, rocks…)</label>
      </div>
      <div class="ar-actions">
        <button type="button" class="btn-primary" id="ar-launch" disabled>Place in your space</button>
        <button type="button" class="btn-ghost" id="ar-download" disabled>Download .glb</button>
      </div>
      <p class="hint" id="ar-hint"></p>
    </div>`;
  document.body.appendChild(modal);

  const $ = id => document.getElementById(id);
  const stage = $('ar-stage'), status = $('ar-status'), hint = $('ar-hint');
  const btnLaunch = $('ar-launch'), btnDl = $('ar-download');
  let viewer = null, blobUrl = null, glbBlob = null, building = 0;

  function setStatus(t) { status.textContent = t || ''; status.style.display = t ? '' : 'none'; }

  function exportGLB() {
    const obj = SceneBuilder.getExportObject({
      content: opts.content, scenery: opts.scenery,
      scale: opts.scale === 'table' ? TABLETOP : 1,
    });
    return new Promise((resolve, reject) => {
      try {
        new THREE.GLTFExporter().parse(obj, res => resolve(new Blob([res], { type: 'model/gltf-binary' })), { binary: true, onlyVisible: true });
      } catch (e) { reject(e); }
    });
  }

  async function rebuild() {
    const ticket = ++building;
    btnLaunch.disabled = true; btnDl.disabled = true;
    setStatus('Preparing model…');
    try {
      await loadScript(GLTF_EXPORTER);
      const blob = await exportGLB();
      if (ticket !== building) return;
      glbBlob = blob;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(blob);
      btnDl.disabled = false;
      const mb = (blob.size / 1048576).toFixed(1);

      await loadScript(MODEL_VIEWER, true);
      await customElements.whenDefined('model-viewer');
      if (ticket !== building) return;
      if (!viewer) {
        viewer = document.createElement('model-viewer');
        viewer.setAttribute('ar', '');
        // Blob models can't go to Scene Viewer (it needs a public URL), so
        // Android uses WebXR in the page and iOS uses Quick Look.
        viewer.setAttribute('ar-modes', 'webxr quick-look');
        viewer.setAttribute('ar-placement', 'floor');
        viewer.setAttribute('camera-controls', '');
        viewer.setAttribute('touch-action', 'pan-y');
        viewer.setAttribute('shadow-intensity', '1');
        viewer.setAttribute('exposure', '1');
        viewer.setAttribute('alt', 'Your superadobe design');
        // keep model-viewer's own AR button out of the way; ours launches it
        const slot = document.createElement('span');
        slot.slot = 'ar-button'; slot.style.display = 'none';
        viewer.appendChild(slot);
        viewer.addEventListener('ar-status', e => {
          if (e.detail.status === 'failed') hint.textContent = 'AR could not start on this device. Try Chrome on Android or Safari on iPhone / iPad.';
        });
        stage.appendChild(viewer);
      }
      viewer.setAttribute('ar-scale', opts.scale === 'table' ? 'auto' : 'fixed');
      viewer.src = blobUrl;
      await new Promise(res => {
        const done = () => { viewer.removeEventListener('load', done); res(); };
        viewer.addEventListener('load', done);
        setTimeout(done, 8000);
      });
      if (ticket !== building) return;
      setStatus('');
      const can = !!viewer.canActivateAR;
      btnLaunch.disabled = !can;
      hint.textContent = can
        ? (opts.scale === 'life'
            ? `Point your phone at open ground, then tap to place. Walk through the doorway to stand inside. (${mb} MB)`
            : `Point at a table or floor, then tap to place; pinch to resize. (${mb} MB)`)
        : `This device can't open AR here — open this page on an ARCore Android phone (Chrome) or an iPhone / iPad (Safari). You can still orbit the preview or download the .glb (${mb} MB) for any AR or 3D app.`;
    } catch (err) {
      if (ticket !== building) return;
      setStatus('');
      hint.textContent = 'Could not prepare the AR model: ' + (err && err.message ? err.message : err) +
        (glbBlob ? ' — the .glb download still works.' : '');
    }
  }

  function open() {
    modal.hidden = false;
    document.body.classList.add('ar-open');
    rebuild();
  }
  function close() {
    modal.hidden = true;
    document.body.classList.remove('ar-open');
  }

  function bindSeg(id, key) {
    $(id).addEventListener('click', e => {
      const b = e.target.closest('.seg-btn');
      if (!b) return;
      $(id).querySelectorAll('.seg-btn').forEach(x => x.classList.toggle('active', x === b));
      opts[key] = b.dataset.v;
      rebuild();
    });
  }
  bindSeg('ar-content', 'content');
  bindSeg('ar-scale', 'scale');
  $('ar-scenery').addEventListener('change', e => { opts.scenery = e.target.checked; rebuild(); });

  btnLaunch.addEventListener('click', () => { if (viewer && viewer.canActivateAR) viewer.activateAR(); });
  btnDl.addEventListener('click', () => {
    if (!blobUrl) return;
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `superadobe-${opts.content}-${opts.scale === 'table' ? '1-25' : '1-1'}.glb`;
    document.body.appendChild(a); a.click(); a.remove();
  });
  $('ar-close').addEventListener('click', close);
  modal.addEventListener('click', e => { if (e.target === modal) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) close(); });

  $('btn-ar').addEventListener('click', open);
  $('btn-ar-quick').addEventListener('click', open);

  window.ARView = { open, close };
})();
