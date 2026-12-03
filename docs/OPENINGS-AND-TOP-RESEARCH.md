# Openings and dome top — how superadobe is really built

Research notes behind the opening / top-closure model in `js/superadobe.js`
(arched frames, woven arch coils, round windows, eyebrows, oculus ring and cap).
Sources are listed at the end; numbers in brackets point to them.

---

## 1. What the reference photos show

The user's photos (CalEarth / Cal-Earth-bag builds in Djibouti, California, Europe,
Colombia, China) agree on a handful of things:

1. **A wooden form is set in the wall before the courses reach it.** Box forms (two
   jambs + head) for doors and windows, a curved plywood arch form on top of the jambs,
   round plugs/tubes for bull's-eye windows. The form is set on a finished course and the
   bags are tamped against it.
2. **The coils do not stop at the arch — they go over it.** In the photos the bag run that
   arrives at the springing (the top of the jamb) bends up over the curved form and comes
   back down on the other side into the same course. The next one or two coils follow it
   concentrically. Seen from outside, the courses above an opening are **wavy**: each
   opening carries a little "eyebrow" of coils that flattens out over the next courses.
3. **Courses beside the arch butt against the arch coils**, like the spandrel of a masonry
   arch: they are shorter bags whose ends are tamped hard against the outer arch coil.
4. **Round windows are ringed by coils**: a closed loop of bag around the round form, the
   courses cut to the ring and an eyebrow coil over the top.
5. **Doorway projections**: a short entrance vault/"eyebrow" or a deep door hall projects
   from the dome (the existing corridor), and some domes have an extra hood coil standing
   proud of the wall over windows to throw rain off.
6. **The top closes with ever smaller rings**, then either an **oculus ring** (a concrete or
   timber compression ring carrying a skylight / vent) or a **cap** (the last bag coiled into
   a tight spiral and a plastered/concrete cap over it).

## 2. Openings

### 2.1 Forms and frames
- The thesis (López Gómez 2021, §3.6.7) — the base of this engine — says the **door mold is
  set once the wall reaches 0.2–0.6 m**, molds rest on a finished ring (so sills and
  springlines sit on course boundaries), ideal door **1.5 × 1.8 m**, ideal window
  **1.0 × 1.5 m**, window sill **1.0–1.5 m**. When **2–3 courses remain below the mold top
  the sack is carried over the mold** and shaped into a self-supporting arch; the mold
  stands ~40 cm inside the dome so it follows the closing radii [1].
- Wooden arch forms are the usual tool; they are bulky, so some builders use PVC arch
  halves joined with a collar, held between courses with braces [3].
- Forms stand on **shims (wedges)**; knocking the shims out drops the form so it can be
  pulled out [4]. Removing it is the risky moment — only once the arch is closed and
  covered by at least one more course [3][4].
- Many builders leave a **wooden buck (frame as thick as the wall)** in place as the
  door/window frame; the bags wrap it slightly, which locks it in. Temporary cross-bracing
  stops the frame being pushed in by tamping [5][6].
- Round windows: **culvert couplers, tubes, old wheel rims** used as permanent round
  forms; thin rims need a curved plate on top to carry the bags above [2].
- Rebar/anchors: nailer plates or anchors tie frames to the bags (≈4 per door side,
  2–3 per window side) [5].

### 2.2 Arch shapes
- **Semicircular** arches are fine up to ~0.9 m (3 ft) spans; wider spans should use a
  **steeper, pointed (Gothic) arch**; ~1.8 m (6 ft) is about the practical maximum span
  without engineering [7].
- Khalili's own geometry is the **catenary / pointed arch** — "a dome is an arch rotated" —
  the same compass logic that sets the dome profile [8]. A catenary is the funicular
  shape for self weight, so a catenary head needs the least help from the form.
- A flat head needs a **lintel** (timber box beam or reinforced concrete) at least as wide as
  the wall and bearing ≥ 40 cm each side; the dome load makes timber lintels a poor
  choice [5][6][7].
- A half-circle arch is almost vertical for its first few cm, so the springing can sit at
  the top of the jamb [7].

### 2.3 How the bags are laid over the form
- The coils **continue over the arch**. Either the bag is laid **lengthwise over the arch
  form** (Hart: "the long way", so the arch is thicker than the wall) or tamped at a slight
  angle with the narrow edge to the form, like voussoirs [3][7].
- Corbelling without a form is the alternative: horizontal bags stepped inward until they
  close [7] — this is how the engine's entrance corridor head is built.
- Bags at an opening edge should be **at least 30 cm long**, tamped hard at the end with
  the neat end facing the opening [5].
- Above the arch the spandrel courses butt the arch coils; the waviness is evened out by
  filling the bags a little less over the hump and more in the valleys and tamping
  (observed in the photos; the same trick as at the dome top [4]).

### 2.4 Eyebrows / hoods
- No manual gives a rule; the photos show the **arch coils themselves** pushed a little out of
  the wall over the opening, the lowest coil (on the form) furthest out and each coil above stepping back, so the head reads as a
  hood — it is not a separate bag. Rain protection over windows is recommended through
  overhangs / drip edges and sloping sills [5]. The engine therefore leans the arch coils out
  (lowest coil up to 0.4 × bag width), fading to the wall line where they rejoin their course.

### 2.5 Doorway extensions
The photos show five ways the doorway is carried out of the dome: nothing at all (the framed
opening only); two straight **side arms** (wing walls) with no roof; **stepped arms** that drop
course by course outward; a **flat-roofed porch** (posts/side walls, a header beam or slab and bags
on top); and an **arched entrance vault** whose arch-shaped bags stand on the side walls. Builders
use wing walls and door halls as buttresses: an opening interrupts the hoop ring exactly where an
arched head pushes its springings apart, and walls sewn to the dome at the jambs take that thrust
(thesis §3.6.7–3.6.9: wider openings need a lintel or buttress; corridors/apses buttress the dome).
The thesis FEA also places the peak tension in the course over the entrance, behaving as a
simply-supported beam, which a frame halves. The engine models both effects as estimates
(Simulation: *Entrance head*, *Arch springing thrust*).

## 3. The top of the dome
- The rings shrink until the last ring's inside is small enough for a **skylight/oculus**
  [8][9]. Our profile already stops at the last ring that still rests on the one below
  (paper eq. 8′, coherency F) — the "achieved skylight radius".
- At the apex the forces are **down and inward — a compression ring**. Builders cast a
  **concrete ring** (e.g. 60 cm × 15 cm with two rebar tracks) or fit a **rigid
  timber/metal frame** that locks into the bags, and set the skylight/vent on it
  [9][10][2].
- The last bags curve very tightly: builders **reduce the fill** and angle the folded
  bag ends to suit the tight circle; big domes are made **slightly conical** at the top
  [4][9]. Final bags can be moved over to make room for a vent pipe (15–20 cm PVC) [4].
- A **closed top** is made by coiling the last bag inward as a flat spiral onto the top
  ring and covering it with a plastered or concrete **cap** (the solid crowns in the
  photos); alternatively a wooden plug carrying vents/skylights [11].

## 4. What the engine now does (summary)
| Construction fact | Engine |
|---|---|
| Opening formed around a pre-made frame | `computeOpenings` gives each opening a frame; Stage 2 draws the timber form (jambs, head, sill) — `buildOpeningFrame` |
| Arch shapes | head shape `flat` (lintel), `semicircle`, `arc` (segmental), `pointed` (two-centred Gothic), `catenary` — `headY` / `headHalfAt` |
| Coils carried over the form | the first `archRings` courses above the springing are **lifted over the arch**: horizontal → follow the arch extrados (offset by ½, 1½ … bag heights) → back into the same course — `courseLifts` |
| Spandrel courses | courses beside the arch rings are cut where they meet the outer arch coil (butt); the first course over the crown humps gently (eyebrow) |
| Round (bull's-eye) windows | closed concentric ring coils around a round form; courses cut to the ring |
| Eyebrows | optional: the arch coils / ring coils themselves lean out of the wall (lowest coil most) |
| Doorway extension | none / side arms / stepped arms / flat porch / arched vault, walls sewn to the dome; quantities from the same course paths; buttressing effect in Simulation |
| Top | open: concrete compression ring + skylight dome; closed: spiral closing coil + cap — `buildTopClosure`; included in materials |
| Quantities | true coil length (arch rise included), frames count & timber, top ring/cap volume |

## Sources
1. López Gómez, M.A. — *A study of the geometry and structural performance of Superadobe
   domes*, doctoral thesis, UPM 2021, §3.6.6–3.6.9 (summarised in
   `docs/SUPERADOBE-STUDY-AND-SIMULATION.md`, Part H).
2. Earthbag Building Guide — Windows FAQ: https://earthbagbuilding.com/faqs/windows.htm
3. Earthbag Building Guide — Arch form article: https://earthbagbuilding.com/articles/archform.htm
4. Earthbag Building Guide — Completing the top of the dome: https://earthbagbuilding.com/articles/riceland3.htm
5. Earthbag Building Guide — Openings: https://www.earthbagbuilding.com/articles/openings/openings.htm
6. Earthbag Building Guide — Doors FAQ: https://earthbagbuilding.com/faqs/doors.htm
7. Earthbag Building Guide — Arches FAQ: https://earthbagbuilding.com/faqs/arches.htm
8. CalEarth — SuperAdobe introduction: https://www.calearth.org/intro-superadobe ; Wikipedia — Superadobe: https://en.wikipedia.org/wiki/Superadobe
9. Earthbag Building Guide — OM Dome (compression ring): https://www.earthbagbuilding.com/projects/omdome.htm
10. Natural Building Blog — compression ring design: https://naturalbuildingblog.com/new-compression-ring-design/
11. Earthbag Building Guide — Dome experiment with large window (wooden apex plug): https://earthbagbuilding.com/projects/benbrown.htm
12. Hunter, K. & Kiffmeyer, D. — *Earthbag Building: The Tools, Tricks and Techniques*,
    New Society 2004 (arch forms, window/door bucks; not quoted directly here).
