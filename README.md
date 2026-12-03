# Super Adobe Generator

**▶ Live app: <https://soboof.github.io/superadobe-generator/generator/>** — free, in your browser, no install.
Home page: <https://soboof.github.io/superadobe-generator/> · Building rules by country: [Superadobe vs. The Law](https://soboof.github.io/superadobe-generator/regulations/)

A browser-based 3D design tool for **superadobe / earthbag domed structures**. Lay out a
complex of domes, set their openings, then drop into a layer-by-layer construction model
that estimates materials, time, and an eco score.

No build step — open `index.html` on a static server (Three.js r134 is loaded from a CDN).

```
npx serve -p 3737 -s .     # then open http://localhost:3737
```

---

## Three-stage workflow

The header switches between three stages:

| Stage | Purpose | Controls shown |
|-------|---------|----------------|
| **1 · Layout** | Massing: add/position domes, set shape, openings, corridors. The 3D view shows the **unified smooth shell** (domes merged into one monolith, doorways and intersections subtracted). | Structures, Type, Dimensions, Placement, Openings |
| **2 · Layering** | Construction: the same complex shown **course by course** (capsule bags along each layer curve), plus material/time/eco results. | Bag/Course, Fill, Crew, layer toggles, course stepper |
| **3 · Simulation** | Performance: the dome **colour-mapped by stress / utilisation / bearing**, with structural / thermal / seismic / wind read-outs. | Material model, load case, field selector, verdict + checks |

The geometry is identical in all stages — only the render mode (`SceneBuilder.setRenderLevel`)
and which control panels (`data-level`) are visible change. Panels can target several stages
(e.g. `data-level="2 3"`); `levels.js` toggles a `level-N` body class.

---

## The geometry engine (`js/superadobe.js`)

Based on:

- López, González, Llauradó — *"Equations that describe the geometry of Superadobe domed structures"* (3er CIIE, UPM).
- López Gómez, M.A. — *"A study of the geometry and structural performance of Superadobe domes"* (Doctoral thesis, UPM, 2021).

**Dome profile (revolve / "spin").** A dome is a circular arc revolved about the vertical
axis, with the arc's centre offset horizontally by `a` (gives the pointed, paraboloid-like
profile — not a hemisphere):

```
x(h) = √((Rb + a)² − (h − h1)²) − a          (inner ring radius at height h)
H    = h1 + √((Rb + a)² − (Rt + a)²)          (total height)
```
`Rb` = base radius · `a` = arch offset (pointiness) · `Rt` = skylight radius · `h1` = cylindrical base height.

**Courses live only on the course-height grid.** The profile is sampled every `hs` (one ring per
bag height, §3.6.6) and **ends at the last ring that actually rests on the one below** — there is
no extra ring at the theoretical arc top, and a course whose inward step exceeds the flat bag
width `L = sw − hs` (paper eq. 8′ with F ≤ 0 — it would float) is refused, truncating the dome.
`Rt` is therefore a **lower bound** ("t_min" in the thesis); the *achieved* skylight radius —
the top ring's inner radius — is reported live under the Skylight slider.

**Geometric coherency F (paper eq. 8′).** For every pair of consecutive rings,
`F = (L − step)/L` is the fraction of the flat bag width still bearing on the ring below. The
worst pair is shown as a live green/amber/red bar (Layout **and** Layering stages, since
diameter, shape, skylight, bag width and course height all move it). `SuperAdobe.coherency`.

**The top (`topClosure`).** The rings shrink until the last one that still rests on the ring
below; then the dome is closed the way builders do it (see `docs/OPENINGS-AND-TOP-RESEARCH.md`):
- **Open (default): oculus.** A cast **compression ring** sits on the last course (the apex forces
  are down and inward) and carries a **skylight dome**. Shown in Layout and Layering.
- **Closed top.** The last bag is coiled inward as a **flat spiral** on the top ring (less fill)
  and sealed with a plastered/concrete **cap**; the Stage-1 shell gets a rounded cap.
The spiral's sack length, the ring/cap concrete and the skylight count are in the materials.

A **"Conventional — rr = 2·rb + sw"** button sets the pointiness to the thesis's standard shape
(the vertical compass planted on the outer edge of the base sack, Fig. 3-28); the shape label
reads "conventional" whenever the slider is on it.

**Plane slicing is the single source of truth.** At any height, each dome is a circle; the
layer curve is each circle's arc that lies **outside every other dome** (union boundary) and
outside any opening (`sliceSpans`). Both stages consume it:

- **Stage 1 — the massing model** (`buildIdealOuter`): single surfaces, like NURBS — the dome surface through the bag centreline, each row ending **exactly on the opening outlines** so arches, pointed heads and round windows are cut on their true curves (no grid stair-steps). The doorway extension is one surface too: an arched vault or flat porch is its centreline profile extruded out of the door, trimmed exactly on the dome surface, with the dome cut along that outline; side / stepped arms are single wall surfaces trimmed on the dome. No thickness, plaster, eyebrows or top ring — those details live in Layering.
- **Stage 2 courses** sweep a **stadium (capsule) bag section** — flat top/bottom, rounded inner/outer faces — along the same curves at course-height spacing (`buildCourseGeometries` → `sweepSection`).

---

## Construction rules (from thesis §3.6)

- **Opening quadrant rule (§3.6.9).** Max **4 openings, one per imaginary quadrant**; wall
  arc between openings ≥ **1.25 m** — evaluated **at the heights where the openings actually
  are**, on the shrinking ring radius `x(h)`, not at the base. Ideal door 1.5 × 1.8 m, window
  1.0 × 1.5 m. Violations show as warnings. `computeOpenings` / `validateOpenings`.

- **Openings snap to the course grid (§3.6.7).** Molds sit on top of a finished ring, so every
  sill and springline lands on a **course boundary**. The door mold is set once the wall reaches
  0.2–0.6 m, so whole **threshold courses run continuously under the doorway** (the strongest
  tie in the structure); the door's 1.8 m clear height is measured from the mold base and the
  head bag rests on a completed course.

- **Barbed wire — double line, toward the interior (§3.6.6).** Two strands are stitched into
  the bedding joint on top of every course, laid **astride the NEXT ring's centreline** (biased
  inward "to hold in place the next ring"). The top ring gets no wire. The calculator counts
  **2 × (perimeter + 1.25 m)** per joint; the 2D section draws the strands as **dots** (they
  cross the section plane). `buildWireGeometries`.

- **Base buttress (§3.6.8–3.6.9).** Optional real element (checkbox in Foundation): an extra
  sack wall hugging the dome's outer face up to **50 cm above the springline**, sewn on with
  double wire, cut at doorways/corridors and neighbour intersections, included in material and
  time totals. The Ø > 1.5 m advisory points to it. `buttressCourses`.

- **The intersection rule (§3.6.8).** Where two domes meet, each course alternates by
  junction: one dome's bag extends a **half-bag past** the seam (covers) while the other
  stops a **half-bag short** (butts). Roles swap diagonally between the two junctions and
  **flip every layer**. The shell uses a plain clean union (no offset). `intersectionGaps`.

- **Staggered joints / 20° spiral (§3.6.6).** A full-circle course (the perfect rings above
  the openings) is a **closed** seamless loop whose joint start rotates **20° per layer**, so
  the closures spiral up the dome and no sack ends where the one below ended. Rings already
  broken by an opening or intersection are left as-is. `buildCourseGeometries(..., courseIndex)`.

- **Interlock radius.** Courses trim against the neighbour's **centerline** (so bags reach
  each other and interlock); the shell trims against the neighbour's **outer wall** (clean
  watertight merge).

- **Ideal apse (§3.6.8).** Centre on the outer edge of the main dome's base sack; outer base
  edge → main apex at 45°; acts as a buttress. "+ Ideal Apse" button. `idealApse`.

- **Sack sizing (Table 3-1).** Recommended bag width/height by base diameter, surfaced as a
  hint. `recommendedSack`.

- **Openings are built around a pre-made frame (§3.6.7 + field practice).** Every door and
  window gets a timber **form / buck** (jambs + head form, sill board for windows, a round form for
  bull's-eyes), set on a finished course and shown in Layering as soon as the courses reach its
  foot (`buildOpeningFrame`). Head shapes (`headY`): **flat** (lintel), **semicircle**,
  **segmental** arc, **pointed** (two-centred Gothic) and **catenary**; the rise is adjustable
  (Arch Rise slider, or drag the crown in the door preview). Window shapes: **arched**
  (semicircular head), **lintel** (flat) and **round**. Warnings: semicircle wider than ~0.9 m →
  use pointed/catenary; flat head → needs a lintel.

- **Coils are carried over the arch — woven, not cut (`courseLifts`).** The first
  *Arch Coils Over Form* courses above the springing (default 2) are **not cut** at the opening:
  each one is bent up over the form, following the arch **extrados** at ½, 1½ … bag heights
  (`extrados`), and comes back down into the same course on the other side — exactly how the bag
  is pressed over the wooden arch form on site. Successive coils are one bag height apart along
  the arch normal, so they stack without overlapping. The courses beside them (**spandrel**
  courses) are cut where they meet the outer coil and **butt** against it; the first course clear
  of the crown humps gently over it. Stage-2 bags are swept in 3-D along these paths, the barbed
  wire follows the lifted coils, and the full ring's 20° joint is slid off the arch.

- **Round (bull's-eye) windows.** Ringed by closed **coil rings** around the round form; the
  courses are cut to the outer ring and the course above humps over it (`buildOpeningRings`).

- **Eyebrows (optional).** Not an extra bag: the arch coils themselves lean **out of the wall**
  over the opening — the lowest coil (on the form) furthest, each coil above it stepping back (up to 0.4 × bag
  width), fading back to the wall line where they rejoin their course — forming the projecting hood
  that throws rain off. Round windows: the upper half of the ring coils leans out, the innermost most. Doors with an
  extension get none (the extension shelters them). Bag length and wire follow the leaning coils.

- **Plaster layer (`buildPlasterSkins`, `buildEntrancePlaster`).** The 3 cm plaster skins are the
  same trimmed surface as the Layout shell, pushed out to the outer bag face and in to the inner
  face, so doors, windows and neighbour seams stay **open**; the reveals are lined back to the
  frame; the outer skin **follows the eyebrow coils** (measured on the coil paths themselves); the
  doorway extension (walls, porch slab and roof, vault) is plastered too. Built only while the
  Plaster layer is on.

- **Quantities follow the woven geometry.** Each course's sack/fill/wire uses its **true coil
  length**, including the extra length of the coils climbing over the forms (`courseLength`);
  the materials list adds the **opening forms** (count + timber length), the closing spiral, the
  top ring / cap concrete and the skylight. The 2D layer plan is a section **through the first
  opening's axis**: stopped courses are ghosted, the arch coils are drawn at their lifted height
  over the crown, the frame head/sill and the round-window rings are shown, and the top closure is
  drawn above the last ring.

- **Doorway extension (`entrance`, `corridorCoursePaths`).** Choose how the doorway projects:
  **None** · **Side arms** (two straight wing walls, no roof) · **Stepped arms** (wing walls stepping
  down outward, two courses per step) · **Flat porch** (side walls to the door crown, a 10 cm lintel
  slab and a bag course on top) · **Arched vault** (side walls to the springing, then arch-shaped
  bags laid side by side along the depth, *Arch Coils* rings thick). The side walls are laid in
  flat courses and obey the intersection rule with the dome (cover/butt, alternating), so they are
  sewn to it; their wire joins the dome ring wire. Quantities are measured on the same course paths
  (`entranceQuantities`), so sack, wire, fill and slab concrete always match the model.

- **Entrance statics (Simulation, estimates — not FEA).** The thesis FEA puts the peak tensile
  stress in the course over the main entrance (a simply-supported beam). Two checks are added:
  *Entrance head (beam)* — load triangle above the opening, M = W·L/6, reduced by the arch action of
  the head (κ = 1/(1 + 4·rise/span), catenary ×0.6, flat κ = 1), carried by bag + double wire (a
  flat porch over a flat door counts its slab as a reinforced lintel); and *Arch springing thrust* —
  H ≈ W·span/(8·rise) pushing the jambs apart, resisted by the wall band beside each jamb **plus the
  extension's side walls acting as buttresses** (a vault adds its own thrust). The panel compares
  the result with "no extension". The extension's weight and footprint also enter the global
  sliding / overturning checks. Typical Ø 5 m dome, 0.9 m semicircular door: springing reserve
  4.2× with no extension → 15× stepped, 18× side arms, 23× flat porch, 11× vault.

- **No-door default.** Only the first dome gets a door; domes added after it default to none.

---

## Simulation engine (`js/simulation.js`, Stage 3)

A deterministic, closed-form analytical engine — **not** a finite-element solver — implementing
the ring-by-ring limit-state model from thesis ch. 6 (validated there against Ansys FEA in ch. 7),
combined with membrane shell theory:

- **Discrete block model** (Heyman "safe theorem"): per-ring weights, kern-bounded thrust,
  bearing area, sliding, bag tension → the limit-state PASS/FAIL checks.
- **Membrane shell theory:** meridional + hoop stress of the shell of revolution. Reproduces
  the classic result — hoop **compression** in the cap, **tension** below the neutral ring
  (~52°) — i.e. exactly where the bags + barbed wire carry the tension the earth cannot.
- **Wind** (pressure-coefficient drag, feeds global roll-over/sliding), **Seismic** (equivalent
  static base shear), **Thermal** (transient earthen wall: U-value, time lag, decrement).

Validated against the thesis FEA envelope: peak tension/compression < 1.4 MPa, shear < 0.7 MPa.
`Simulation.analyze(structure, others, env)` returns per-ring fields + global checks + verdict;
the 3D shell is painted per-vertex by the selected field. See
[`docs/SUPERADOBE-STUDY-AND-SIMULATION.md`](docs/SUPERADOBE-STUDY-AND-SIMULATION.md) for the full
study of the source books, the comparison, and the simulation research.

## Save, export and blueprints (header → **File ▾** and **Blueprints**)

- **Save / open a design** (`Ctrl+S` / `Ctrl+O`, or drop the file on the 3D view). The whole design
  goes into one versioned JSON file, `<project>.superadobe.json`: every structure's parameters
  (type, size, shape, top, foundation, openings, door head, arch rings, eyebrows, doorway
  extension, sack size, position, rotation), the shared settings (fill, cement, crew, hours,
  skill), the Simulation inputs (material preset and values, loads, factors, thermal, field),
  the selected structure, the stage and the project name. Derived data (profiles, results) is
  rebuilt on load. Opening a file checks it first: anything that is not a design (not JSON, other
  format, no structures) is refused with a message and the current design stays; values out of
  range, unknown types or a newer `version` are clamped / ignored and reported in a notice.
  The format is `{ "format": "superadobe-design", "version": 1, … }` — see `DesignState` in
  `js/ui.js`. An uploaded land scan is not stored (re-upload the point cloud).
- **Export the 3D model** as **GLB** (glTF binary), **OBJ** (meshes + barbed-wire lines) or
  **STL** (meshes, for 3D printing). It exports **what is on screen** in the current stage
  (Layout shell, Layering bags + wire + plaster when shown, Simulation heat-map colours in GLB),
  in metres, Y up, without the ground. The three.js r134 exporters load on first use from
  jsDelivr (`three@0.134.0/examples/js/exporters/`) — cdnjs, which serves `three.min.js`, does
  not host the examples.
- **Blueprints** (`js/blueprint.js`) come in **two versions, one per step** (switch in the dialog;
  it opens on the step you are in). Both draw the **Layout-stage massing model** on one A3 sheet:
  front, side and back elevations, **section A–A** through the door axis, a top (plan) view, an
  opening schedule (width, height, sill, head shape, bearing of every opening) and a title
  block (project name, date, scale, units) with a scale bar. One standard scale (1:10 … 1:1000)
  is picked so every view fits. Lines are true vectors: for each orthographic view the
  silhouette, crease and boundary edges of the model are tested against a CPU depth buffer
  (hidden-line removal). The section is the exact cut of the surfaces with the plane, drawn as a
  hatched band one sack wide (the Layout surfaces run on the wall centreline, so elevations and
  plan are dimensioned on that line; the plan also shows the inner floor and outer base
  circles dashed). Download as **SVG**, **PDF** (written directly, no library) or **PNG**
  (200 dpi).
  - **Step 1 · Layout**: massing only; the section is a smooth band one sack wide.
  - **Step 2 · Layering**: every bed joint drawn as a course line on the elevations, plan and
    the interior beyond the cut, and the **section cut course by course** — each bag as a
    stadium section stepping inward as the dome rises, the woven arch coils raised over the
    door / window forms (`courseLifts`), the double barbed wire in each bed joint, the gravel
    trench under the base ring, and the course count and height noted. The doorway
    extension stays a band.

---

## Files

| File | Responsibility |
|------|----------------|
| `index.html` | Layout (3-column: controls · viewport · results), `data-level` tags per stage |
| `css/style.css` | Dark theme, CSS custom properties |
| `js/superadobe.js` | Geometry engine — profiles, slicing, shell loft, bag sweep, openings, intersection rule, corridors |
| `js/calculator.js` | Material quantities (continuous sack cut per ring + 1.25 m overcut; openings carved from every ring per paper eq. 10′), time from the thesis §3.6.12 rate (~0.1875 m of laid sack per man-hour), eco score; `aggregateComplex` for the whole site |
| `js/simulation.js` | **Structural / thermal / seismic / wind analysis (Stage 3)** — thesis ch. 6 model + membrane theory |
| `js/main.js` | Three.js scene, orbit controls, render-level switch (1/2/3), sim heat-map paint, raycast pick |
| `js/ui.js` | Structure list + per-structure controls; drives scene/calculator/layer-plan/simulation |
| `js/levels.js` | Stage 1 ↔ 2 ↔ 3 switching |
| `js/blueprint.js` | Blueprints of the Layout model: hidden-line views, section cut, dimensions, title block; SVG / PDF / PNG writers |
| `js/designio.js` | File menu: save / open `.superadobe.json`, GLB / OBJ / STL export, Blueprints dialog |
| `js/layerplan.js` | 2D cross-section drawing (oval/stadium sections + layer curve) |
| `docs/SUPERADOBE-STUDY-AND-SIMULATION.md` | Study of both source books + comparison + simulation spec |
| `.claude/launch.json` | `npx serve` config for the preview |

---

## Notes

- Script order matters: `main.js` must load **before** `ui.js` (it provides `SceneBuilder`), and
  `blueprint.js` / `designio.js` load last, after the dialog markup (they use `DesignState` from `ui.js`).
- In a backgrounded dev preview the initial `requestAnimationFrame` render can sit idle and
  WebGL screenshots can hang — neither happens in a normal visible browser; any interaction
  kicks the first render.
