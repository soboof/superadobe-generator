/**
 * themes.js
 * Ten world themes. Each one styles BOTH the site around the domes (sky, fog,
 * ground, light, scenery, the colour of the local earth in the bags) AND the
 * furniture inside them (wood, fabric, accent, rug, plant colours), so the
 * whole scene reads as one place — on screen and when placed in AR.
 *
 *   window.Themes.list            → [theme, …] in display order
 *   window.Themes.get(id)         → theme (falls back to the first)
 *   window.Themes.furnitureFor(id)→ the furniture palette of that theme
 *
 * Colours are hex numbers. `scenery` names a prop set built by world.js.
 */
(function () {
  const THEMES = [
    {
      id: 'desert', name: 'Desert Dunes', icon: '🏜',
      blurb: 'Mojave sand, like the Cal-Earth campus',
      sky: { top: 0x3f7fd0, horizon: 0xf2d6a8, bottom: 0xe2c08a },
      fog: { near: 40, far: 150 },
      ground: 0xd9b27a, groundAlt: 0xc99c62,
      sun: { color: 0xfff1d6, intensity: 1.6, pos: [16, 26, 8] },
      ambient: 0.35, hemi: { sky: 0xbfdcff, ground: 0xd9b27a, intensity: 0.45 },
      exposure: 0.95,
      earth: { a: 0xc89850, b: 0xb08040, shell: 0xd2ad78, plaster: 0xe2cfa6 },
      scenery: 'desert',
      furniture: { wood: 0x9a6a3c, wood2: 0x6b4423, fabric: 0xd8c3a0, fabric2: 0xb4553a, accent: 0x2f7f86, metal: 0x3a3a3a, rug: 0xb4553a, rug2: 0xe8d6b0, plant: 0x6f8f4a, pot: 0xb86b3f },
    },
    {
      id: 'savanna', name: 'Savanna Sunset', icon: '🌅',
      blurb: 'Golden grass, acacia trees, low warm sun',
      sky: { top: 0x46508f, horizon: 0xf6a35c, bottom: 0xd7a15a },
      fog: { near: 35, far: 130 },
      ground: 0xb79a4f, groundAlt: 0x9c8240,
      sun: { color: 0xffc58a, intensity: 1.5, pos: [26, 12, -6] },
      ambient: 0.3, hemi: { sky: 0xffc8a0, ground: 0x8a7a3a, intensity: 0.5 },
      exposure: 1.0,
      earth: { a: 0xb9773f, b: 0x9e6232, shell: 0xbf8a55, plaster: 0xd9b48a },
      scenery: 'savanna',
      furniture: { wood: 0x5a3a22, wood2: 0x3a2516, fabric: 0xe0b06a, fabric2: 0x9b3b24, accent: 0xd88a2a, metal: 0x2b2b2b, rug: 0x8c3a22, rug2: 0xe0b06a, plant: 0x5d7a35, pot: 0x6b4423 },
    },
    {
      id: 'mediterranean', name: 'Mediterranean Coast', icon: '🫒',
      blurb: 'Whitewashed calm, olive trees, sea-blue accents',
      sky: { top: 0x2a74d8, horizon: 0xcfe6f7, bottom: 0xb8c9a0 },
      fog: { near: 45, far: 160 },
      ground: 0xa7a46a, groundAlt: 0x8f8d58,
      sun: { color: 0xfffaf0, intensity: 1.55, pos: [12, 28, 12] },
      ambient: 0.42, hemi: { sky: 0xcfe6ff, ground: 0x9a9a6a, intensity: 0.45 },
      exposure: 0.95,
      earth: { a: 0xd8c4a0, b: 0xc7b089, shell: 0xf0ebe0, plaster: 0xf7f4ec },
      scenery: 'mediterranean',
      furniture: { wood: 0xc9a77c, wood2: 0x8a6a48, fabric: 0xf3efe6, fabric2: 0x2e5fa8, accent: 0x2e5fa8, metal: 0x4a4a4a, rug: 0x2e5fa8, rug2: 0xf3efe6, plant: 0x7d8f5a, pot: 0xc9a77c },
    },
    {
      id: 'tropical', name: 'Tropical Oasis', icon: '🌴',
      blurb: 'Palms, lush green, rattan and linen',
      sky: { top: 0x1f8fd6, horizon: 0xbfeaf0, bottom: 0x6fa860 },
      fog: { near: 35, far: 120 },
      ground: 0x5e9a3e, groundAlt: 0x4d8432,
      sun: { color: 0xfff8e0, intensity: 1.5, pos: [8, 30, 10] },
      ambient: 0.4, hemi: { sky: 0xb8f0ff, ground: 0x4d8432, intensity: 0.5 },
      exposure: 0.95,
      earth: { a: 0xa8743e, b: 0x8f6132, shell: 0xb98c5a, plaster: 0xe6d7b4 },
      scenery: 'tropical',
      furniture: { wood: 0xc8a064, wood2: 0x7a5a32, fabric: 0xf0e8d6, fabric2: 0x2f8f6a, accent: 0xe8743a, metal: 0x3a3a3a, rug: 0x2f8f6a, rug2: 0xf0e8d6, plant: 0x2f8f3a, pot: 0x8a5a32 },
    },
    {
      id: 'alpine', name: 'Alpine Snow', icon: '🏔',
      blurb: 'Fresh snow, pine forest, Nordic interiors',
      sky: { top: 0x5d8fd0, horizon: 0xe8f0f8, bottom: 0xf4f7fa },
      fog: { near: 35, far: 130 },
      ground: 0xf2f5f8, groundAlt: 0xdde4ec,
      sun: { color: 0xfff6ec, intensity: 1.25, pos: [18, 18, 12] },
      ambient: 0.45, hemi: { sky: 0xdfeaff, ground: 0xffffff, intensity: 0.4 },
      exposure: 0.85,
      earth: { a: 0x9c7a55, b: 0x866648, shell: 0xb39575, plaster: 0xeae4da },
      scenery: 'alpine',
      furniture: { wood: 0xe0c9a0, wood2: 0xb8996e, fabric: 0xb9c2c9, fabric2: 0x3c5a78, accent: 0xc0392b, metal: 0x2b2b2b, rug: 0xe8e8e8, rug2: 0x3c5a78, plant: 0x3d6b4a, pot: 0xf2f2f2 },
    },
    {
      id: 'forest', name: 'Forest Meadow', icon: '🌲',
      blurb: 'Green meadow, leafy trees, rustic oak',
      sky: { top: 0x4a86c8, horizon: 0xd6e8e0, bottom: 0x6f9a4a },
      fog: { near: 30, far: 110 },
      ground: 0x4f7d32, groundAlt: 0x41692a,
      sun: { color: 0xfff3d8, intensity: 1.45, pos: [14, 24, 10] },
      ambient: 0.4, hemi: { sky: 0xcfe6ff, ground: 0x41692a, intensity: 0.45 },
      exposure: 0.95,
      earth: { a: 0x8f6a42, b: 0x795736, shell: 0xa07a50, plaster: 0xdccdb0 },
      scenery: 'forest',
      furniture: { wood: 0x8a5a32, wood2: 0x5a3a20, fabric: 0x7a8a5a, fabric2: 0xc8b48a, accent: 0xb5652a, metal: 0x2f2f2f, rug: 0x6b4a2a, rug2: 0xc8b48a, plant: 0x3d7a32, pot: 0x7a5232 },
    },
    {
      id: 'canyon', name: 'Red Rock Canyon', icon: '🪨',
      blurb: 'Red mesas and adobe, Southwestern style',
      sky: { top: 0x3a78c2, horizon: 0xf4c8a0, bottom: 0xb85a32 },
      fog: { near: 50, far: 190 },
      ground: 0xb4643a, groundAlt: 0x9a5230,
      sun: { color: 0xffe4c4, intensity: 1.55, pos: [-14, 24, 12] },
      ambient: 0.35, hemi: { sky: 0xffd8b8, ground: 0x9a5230, intensity: 0.45 },
      exposure: 0.95,
      earth: { a: 0xb86a3e, b: 0x9e5832, shell: 0xc27a4c, plaster: 0xdcae86 },
      scenery: 'canyon',
      furniture: { wood: 0x7a4a2a, wood2: 0x4e2e1a, fabric: 0xe6d2b0, fabric2: 0x2f8a8a, accent: 0xd2502a, metal: 0x2b2b2b, rug: 0xd2502a, rug2: 0x2f8a8a, plant: 0x6b8a4a, pot: 0xc27a4c },
    },
    {
      id: 'night', name: 'Starry Night', icon: '🌙',
      blurb: 'Moonlight outside, warm lamps glowing inside',
      sky: { top: 0x05081a, horizon: 0x1b2850, bottom: 0x0d1220 },
      fog: { near: 30, far: 110 },
      ground: 0x2a3326, groundAlt: 0x222a1f,
      sun: { color: 0x9bb4ff, intensity: 0.55, pos: [-12, 22, 14] },
      ambient: 0.18, hemi: { sky: 0x3a4a80, ground: 0x1a1a10, intensity: 0.35 },
      exposure: 1.15,
      earth: { a: 0xb08040, b: 0x9a7038, shell: 0xbf9a6a, plaster: 0xd8c8a0 },
      scenery: 'night', stars: 900, interiorLights: true,
      furniture: { wood: 0x7a5232, wood2: 0x4a3220, fabric: 0xc8a878, fabric2: 0x6a2f4a, accent: 0xf2b84a, metal: 0x2b2b2b, rug: 0x6a2f4a, rug2: 0xc8a878, plant: 0x3d6a3a, pot: 0x7a5232 },
    },
    {
      id: 'mars', name: 'Mars Outpost', icon: '🪐',
      blurb: "Khalili's lunar/Mars habitat idea — regolith domes",
      sky: { top: 0x6a3a2a, horizon: 0xd9a27a, bottom: 0xa8583a },
      fog: { near: 30, far: 140 },
      ground: 0xa4532e, groundAlt: 0x8a4426,
      sun: { color: 0xffe2c6, intensity: 1.3, pos: [20, 16, -10] },
      ambient: 0.3, hemi: { sky: 0xe0a080, ground: 0x6a3020, intensity: 0.5 },
      exposure: 1.0,
      earth: { a: 0xa8583a, b: 0x8f4a30, shell: 0xb56844, plaster: 0xcf9a7a },
      scenery: 'mars', stars: 250,
      furniture: { wood: 0xd8d8dc, wood2: 0x9a9aa2, fabric: 0xf2f2f2, fabric2: 0x3a4a6a, accent: 0xf26a2a, metal: 0x707680, rug: 0x3a4a6a, rug2: 0xd8d8dc, plant: 0x4aa84a, pot: 0xf2f2f2 },
    },
    {
      id: 'studio', name: 'Studio White', icon: '◻',
      blurb: 'Clean presentation backdrop, minimalist furniture',
      sky: { top: 0xdfe3e8, horizon: 0xf4f5f7, bottom: 0xeceef1 },
      fog: { near: 40, far: 140 },
      ground: 0xe6e7ea, groundAlt: 0xd8dade,
      sun: { color: 0xffffff, intensity: 1.25, pos: [12, 26, 14] },
      ambient: 0.55, hemi: { sky: 0xffffff, ground: 0xcfd2d8, intensity: 0.45 },
      exposure: 0.9,
      earth: { a: 0xc9a46c, b: 0xb48f5a, shell: 0xd8c4a0, plaster: 0xf2eee6 },
      scenery: 'studio',
      furniture: { wood: 0xd9c2a0, wood2: 0x2b2b2b, fabric: 0xcfd0d2, fabric2: 0x2b2b2b, accent: 0xe0a020, metal: 0x2b2b2b, rug: 0xf2f2f2, rug2: 0x9a9a9a, plant: 0x4a7a4a, pot: 0x2b2b2b },
    },
  ];

  const byId = {};
  THEMES.forEach(t => { byId[t.id] = t; });

  window.Themes = {
    list: THEMES,
    get(id) { return byId[id] || THEMES[0]; },
    furnitureFor(id) { return (byId[id] || THEMES[0]).furniture; },
  };
})();
