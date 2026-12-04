# Asset maintenance

## Source and runtime boundaries

| Editable source | Runtime output | Preparation |
|---|---|---|
| design/tiled/production/ | public/maps/ | npm run prepare-map |
| design/avatars/production/ | public/avatars/ | npm run prepare-avatars |
| design/laser/ | public/laser/ | npm run prepare-laser |
| design/motion/orientation/ | inline SVG and imported CSS in OrientationNotice.svelte | manual reviewed integration |

The three preparation scripts run before dev and build. Never hand-edit generated files. Preserve relative references and original source packages. Review local Tiled changes separately from code commits.

## Tiled workflow

Open `design/tiled/production/beta-kit.tiled-project` in Tiled (File → Open File or Project…), then edit `makerspace.tmj`. Preserve external TSJ/PNG relationships. Run npm run prepare-map and inspect the running map. The script embeds tilesets for Phaser 4; do not manually embed or rewrite the source map using the older delivery instructions.

Current committed map: 36×25 tiles, 32 px each, world 1152×800. It keeps the eight rooms of the original 64×48 delivery in the same arrangement at about half size, inside a grass border with no garden objects. It holds floors, walls, doors, windows and labels, and little furniture: the laser computer on its desk, the coffee machine on its Copa counter, and the laser cutter. The laser cutter (3×2 tiles, `laser_cutter`) stands one tile from the laser room's west and north walls; a vertical duct (`duct_v`, Foreground) rises from it through the north wall to an `exhaust_fan` on the grass just outside, in the row next to the wall, so its box ends about 5 px from the wall line. Two Foreground joint tiles close the gaps the fan's and the cutter's drawings leave at their edges: furniture tile 192 (`duct_v_joint_fan`) in the fan's cell, bridging the fan box and the wall and tile 193 (`duct_v_joint_machine`) in the cutter's top-middle cell. They are copies of the duct body and sit in a row added at the end of the furniture tileset, so no existing tile id changed. The duct tile is a plain tube with unbroken ink sides and no end caps, so stacked duct tiles and the joints read as one pipe. Its bed is drawn as light-blue glass (#BFE3F7) over very dark blue 1 px slats (#0B2560) every 6 px, with two white glints (#EAF7FE); furniture tiles 26, 27, 42 and 43 hold it. It is not a station: the laser computer triggers its cut animation.

The easel and its paint table in the Criatividade room use furniture tiles 208–211, in a second row added at the end of the tileset: `easel` (left tile) and `paint_table` (right tile, against the Criatividade's east wall), two rows each. The canvas carries a purple stroke because the easel is interactive. Beside them, the gallery wall uses furniture tiles 212–217 (`gallery_wall`: left end, middle and right end, two rows each); the middle tiles repeat across map tiles 23–28.

The Eletrônica room has the electronics bench (`electronics_bench`, furniture tiles 20–23 and 36–39, 4×2 tiles) as an island in the middle of the room, on map tiles 3–6 × 12–13, with a free aisle on every side. Its collision is `obstacle_009`, a whole-tile rectangle. `spawn_eletronica` moved up to tile (5, 11), right above the bench, so the avatar no longer appears inside it. The bench has no purple mark, by the owner's choice (2026-12-04). Its top was redrawn on 2026-12-04 with beta kit modules, small and in a row in the middle of the blue mat: the Energia board lying down with its two cells, a Push and a lit red LED, white boards with black P2 jacks joined by black cables. The frame and mat keep their colours and positions; no other tile changed. The options are in `design/eletronica/propostas/6-bancada-tres-modulos.png` (the owner chose 1). Near it, “usar a bancada” opens the electronics bench app (`/bancada/`).

The TV corner in the Sala / Cozinha uses furniture tiles 194–204 in the last tileset row: `tv_retro` (antenna tips, the TV with its rack and the console) and `tv_sofa` (three sofa tiles). The TV screen is purple because the corner is interactive; the sofa is brand blue. The laser room no longer has the exhaust niche; its exterior exit door remains.

Walls are thin lines on cell edges, not whole cells. The Walls & Doors layer still marks wall cells, and `wall_NN` still follows the neighbour mask N·1 + E·2 + S·4 + W·8 over any tile on that layer. Each wall tile draws a 6 px ink line along its cell's top edge when the wall continues east, down its left edge when it continues south, and a 6 px corner square where a line only arrives from the north or west. Under the line, the cell carries the floor of the room to its right or below, or grass outside. Windows are the same line with glass inside. Doors, the entrance and the exit are openings: their tiles are empty. Collision rectangles follow the lines as 6 px strips; furniture keeps whole-tile rectangles. Five tile layers (Ground & Garden, Floors, Walls & Doors, Furniture, Foreground); five object layers (Collisions, Interaction Zones, Spawn Points, Room Zones, Labels).

| Layer | Runtime contract |
|---|---|
| Collisions | Axis-aligned rectangles; collides=false excludes an object; hidden layers still count. |
| Spawn Points | Point positions, room and facing properties; one default=true spawn. |
| Room Zones | Rectangles or world-space polygons from relative offsets; room, title and matching spawn; jardim stays in overview. |
| Labels | Visible text objects become yellow signage; room-title matching supports direct selection. The current map keeps the layer empty: room names show only as the place tag at the top of the screen. |
| Interaction Zones | Metadata retained; object/content activation not implemented. The coffee machine and the laser computer find their tiles by the tileset `item` property instead. |
| Foreground | Only tile layer that can occlude avatar; preserve depth arrangement. |

Baseline: 35 collision rectangles, 9 spawns, 10 room zones (8 indoor, 2 outdoor), 13 interaction zones (11 doors, the entrance and `copa_cafe`). Counts are observations, not hardcoded requirements. Keep stable object IDs and room identifiers. After edits verify spawn clearance, doorway circulation, room polygon containment, label matching, and paths with the actual 14×8 foot footprint. Do not use tile-level collision flags as a substitute for the existing object geometry.

Colour rule: purple, meaning brand purple #6D18FF and its lilac shades, marks interactive furniture only. Today that is the coffee machine (furniture tile 189) and the laser computer's screen (tile 191). All other furniture, the garden flowers and the Criatividade and Pedagogia floors use brand blue #0254FF and light blues of the same lightness. Keep this rule when adding or redrawing tiles, and make a new interactive object purple.

Known terminology corrections in the committed source: the former entrance plaque “Entrada beta kit” is gone from the map; if a plaque returns, use “entrada do makerspace”; review the orientation interaction title for legacy “ateliê”. Owner's local edits are not available in GitHub and must not be overwritten.

Original delivery: [Tiled README](../design/tiled/production/README.md), [validation](../design/tiled/production/docs/validation.txt). The original 32×32 avatar assumption and Phaser 3 instructions are superseded by current runtime contracts.

## Avatars

The package [README](../design/avatars/production/README.md), manifest and palette describe the sprite contract. The current package has 20 PNG sheets, each 160×192, with 32×48 frames, 5 columns and 4 directional rows. Feet anchor (16,44); idle plus four walk frames at 8 fps. Use supplied left-facing frames. Exact RGB replacement and layer ordering are defined in the manifest/palette. Keep hidden hair/bottom choices in the configuration.

Replacement requires owner-approved artwork, compatible manifest and palette, and preparation validation. Test /avatar-preview/, /avatar/, and /map/. The Python/Pillow generator and OpenRaster source are design tools, not application runtime requirements. Preserve the [23-check delivery report](../design/avatars/production/VALIDATION.md); it predates integration testing. See [asset license status](../design/avatars/production/LICENSE.md): no open-source asset license assigned.

## Laser pieces

`design/laser/` holds the DXF files the laser bed app offers. Their unit is millimetres. The current files are `bolacha_v1.dxf` (the réguas) and `bolachas extras.dxf` (quadrado, círculo and triângulo), both exported from Illustrator. `npm run prepare-laser` reads every `.dxf` there, in name order. It accepts closed, non-rational cubic SPLINE outlines whose knots form Bézier segments, which is how Illustrator exports paths. Illustrator marks some circles as periodic while still writing those Bézier knots, so the flag is ignored and the knots are checked instead. HATCH fills are skipped. Any other entity type stops the script with a message, so a cut line is never dropped silently.

Outlines inside another outline's box and shape become its holes. Outlines under 1 mm² are slivers: Illustrator leaves them at slot mouths in `bolachas extras.dxf`, 14 in all. Each sliver stays with the piece whose box it touches, so exports reproduce the source exactly. A sliver outside every piece is skipped with a warning. Pieces that match within 0.05 mm, also when turned 180°, become one shape.

Shapes are named by their outer outline. A long strip that fills its box is a “régua”, a square that fills its box is a “quadrado”, a square box filled about π/4 is a “círculo”, and a nearly square box filled 30–65% is a “triângulo”. These names follow the kit's own file names. Anything else is a “peça” with its width and height. Each label adds the longest side in millimetres. The current files give 6 shapes: régua 80, 120 and 160 mm, and triângulo, círculo and quadrado 80 mm. To add pieces, put another DXF in `design/laser/`, run the script, and check the cards and an export at `/laser-bed/`.

## Orientation

The approved package is [orientation v1](../design/motion/orientation/README.md). The application uses its SVG inline without the embedded style and imports the external CSS once. Keep one clip ID, 3.6 s loop, decorative aria-hidden illustration and reduced-motion horizontal pose. Use the current text: “O makerspace digital foi pensado para ser explorado na horizontal.” Preview GIFs and boards are not runtime assets. Validate landscape return and portrait input blocking after changes.

## Brand and third-party assets

The [design system](design-system.md) is the runtime brand guide. Official logo masters and the visual identity PDF are not included. Preserve the three font OFL notices under src/assets/fonts/. A public repository is not itself an asset redistribution license; the owner must decide the project-wide license and confirm provenance before assigning one.
