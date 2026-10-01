/**
 * worldui.js
 * Right-panel controls for the world theme and the furniture: the theme card
 * grid (Classic + the ten themes), furnish on/off, furniture style and the
 * cutaway view. The chosen theme and style are remembered in this browser.
 */
(function () {
  if (!window.SceneBuilder || !window.Themes) return;

  const store = {
    get(k) { try { return localStorage.getItem('sag.' + k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('sag.' + k, v); } catch (e) { /* private mode */ } },
  };

  const all = [WorldEnv.CLASSIC].concat(Themes.list);
  const swatch = t => {
    const top = t.sky ? t.sky.top : t.background, hor = t.sky ? t.sky.horizon : t.background;
    const hex = n => '#' + n.toString(16).padStart(6, '0');
    return `linear-gradient(180deg, ${hex(top)} 0%, ${hex(hor)} 55%, ${hex(t.ground)} 56%, ${hex(t.ground)} 100%)`;
  };

  // ── Theme cards ──
  const grid = document.getElementById('theme-grid');
  const hint = document.getElementById('theme-hint');
  grid.innerHTML = all.map(t => `
    <button type="button" class="theme-card" data-theme="${t.id}" title="${t.blurb || 'The original plain backdrop'}">
      <span class="tc-sw" style="background:${swatch(t)}"><span class="tc-icon">${t.icon}</span></span>
      <span class="tc-name">${t.name}</span>
    </button>`).join('');

  function setTheme(id) {
    SceneBuilder.setTheme(id);
    grid.querySelectorAll('.theme-card').forEach(c => c.classList.toggle('active', c.dataset.theme === id));
    const t = all.find(x => x.id === id) || all[0];
    hint.textContent = t.blurb || 'The original plain backdrop — no scenery.';
    store.set('theme', id);
  }
  grid.addEventListener('click', e => {
    const c = e.target.closest('.theme-card');
    if (c) setTheme(c.dataset.theme);
  });

  // ── Furniture ──
  const styleSel = document.getElementById('sel-furnstyle');
  styleSel.innerHTML = '<option value="match">Match world theme</option>' +
    all.map(t => `<option value="${t.id}">${t.name}</option>`).join('');
  const chkFurn = document.getElementById('chk-furniture');
  const chkCut = document.getElementById('chk-cutaway');
  const btnCut = document.getElementById('btn-cutaway');

  function setCutaway(on) {
    chkCut.checked = on;
    btnCut.classList.toggle('active', on);
    SceneBuilder.setInterior({ cutaway: on });
  }
  chkFurn.addEventListener('change', () => { SceneBuilder.setInterior({ on: chkFurn.checked }); store.set('furnish', chkFurn.checked ? '1' : '0'); });
  styleSel.addEventListener('change', () => { SceneBuilder.setInterior({ style: styleSel.value }); store.set('furnStyle', styleSel.value); });
  chkCut.addEventListener('change', () => setCutaway(chkCut.checked));
  btnCut.addEventListener('click', () => setCutaway(!chkCut.checked));

  // ── Restore ──
  const savedStyle = store.get('furnStyle');
  if (savedStyle && styleSel.querySelector(`option[value="${savedStyle}"]`)) styleSel.value = savedStyle;
  chkFurn.checked = store.get('furnish') !== '0';
  SceneBuilder.setInterior({ on: chkFurn.checked, style: styleSel.value });
  const savedTheme = store.get('theme');
  setTheme(all.some(t => t.id === savedTheme) ? savedTheme : 'classic');
})();
