# Architecture

beta kit keeps three production workflows independent.

## Spatial design

Maps, tilesets, furniture, architectural elements, and spatial artwork are produced outside the application in Tiled Map Editor. The project owner supplies those files. Software work must not generate or redesign spatial assets.

The reserved source directory is `design/tiled/production/`.

Tiled is the source of truth for spatial design. Original `.tiled-project`, `.tmj`, `.tsj`, and referenced `.png` files stay editable. Relative asset references must be preserved. Runtime conversion must not overwrite those sources. Map dimensions, room coordinates, and object metadata must be read from the supplied files rather than hardcoded.

Official Tiled documentation: https://doc.mapeditor.org/en/stable/

The supplied project is `design/tiled/production/`. Phaser 4.2.1 cannot load its external `.tsj` tilesets. `scripts/prepare-map.mjs` embeds those tilesets into `public/maps/` at development and build time. It does not modify the Tiled sources. `npm run prepare-map` regenerates the runtime files after a Tiled edit.

## Avatar assets

Avatar artwork is supplied in `design/avatars/production/`. The manifest and palette files are the contract for options, layer order, palette ramps, and animation. `scripts/prepare-avatars.mjs` copies the manifest, palette, and referenced spritesheets to `public/avatars/`. `src/avatar/` loads that runtime copy, replaces palette colours by exact RGB match, and composites a transparent spritesheet. The technical route `/avatar-preview/` exercises that engine. The participant editor is `/avatar/`. The makerspace reads the saved configuration and registers one composed spritesheet with Phaser.

### Avatar session handoff

The makerspace reads the configuration chosen in `/avatar/`. The editor writes it to `sessionStorage` when the participant activates “entrar no makerspace”. The key is `betakit.avatar.session.v1`.

```json
{
  "version": 1,
  "config": {
    "skin": "skin-03",
    "hair": "short",
    "hairColor": "hair-dark-brown",
    "top": "tshirt",
    "topColor": "clothing-purple",
    "bottom": "trousers",
    "bottomColor": "bottoms-denim",
    "shoes": "sneakers",
    "shoeColor": "ink",
    "glasses": "none"
  }
}
```

`version` is `1`. `config` contains only the current manifest’s option identifiers, including a bottom selection hidden by overalls and a hair colour hidden by “Sem cabelo”. The record does not contain image data, spritesheets, or canvas contents. `readAvatarSession` checks the version, the category keys, and the palette ramps. A missing or invalid record falls back to `defaultAvatar`. Storage failures are ignored. The editor restores a valid record when the participant returns, and it does not skip itself. `/map/` reads the same record when it creates the Phaser spritesheet.

### Makerspace avatar

The composed canvas is added with `textures.addCanvas` and sliced with `textures.addSpriteSheet` at the manifest frame size. Animations use the manifest frame lists and frame rate. The sprite origin is the manifest anchor, so the world position is the avatar’s feet. Rendering depth sits just under the Foreground tile layer and above the furniture layers. Signage stays above both. The Foreground layer is the only tile layer that can cover the avatar.

The default spawn is the Spawn Points object with `default: true`. Its `x`, `y`, and `facing` properties are read from the map. The footprint is `FOOTPRINT_WIDTH` by `FOOTPRINT_HEIGHT` (14 by 8 world pixels), centered on the anchor and sitting on the feet. `WALK_SPEED` is 128 world pixels per second (four tiles). Arrow keys and WASD share that speed. Opposite keys cancel, diagonal movement is normalized, and a horizontal key wins the facing direction when both axes are held. The last facing direction remains while idle.

Collision rectangles come from the Collisions object layer, including objects on a hidden layer. `collides: false` skips an object. Layer visibility does not. Rotated or non-rectangular objects are reported and not used. Movement is separated by axis so the avatar slides along walls, and each step stays shorter than the footprint so a long frame cannot tunnel. The world boundary stops the footprint.

At fitted zoom the camera does not follow. When zoomed in, it eases toward the avatar unless the participant has panned, pinched, or used the wheel. The next walking key, or a new destination, resumes following. “Mapa Geral” in the “ir para sala” menu fits the whole map and does not move the avatar. Portrait orientation, window blur, and a hidden document clear held keys and any automatic walk. Returning does not resume that walk.

### Destination movement

`src/map/pathfinding.ts` builds one navigation grid when the map loads. `NAVIGATION_CELL` is 8 world pixels. The grid size is `ceil(world / cell)` on each axis, read from the loaded map. On the current 1152×800 makerspace that is 144×100 cells. A cell center is walkable only when `prepareFootprintQuery` reports that the existing 14×8 footprint fits in the world and misses every Collisions rectangle. The footprint still extends upward from the feet. The grid is not drawn.

A primary click or a one-finger tap that is not a drag, pinch, or right-click is converted with the existing screen-to-world function. In overview, an indoor room or its plaque still uses direct entry and takes precedence. Any other walkable point, and any floor tap while a room is framed, asks the avatar to walk. The avatar is not snapped to a cell and is not teleported.

The requested point is tested with the footprint. If it is blocked, a local search looks for a clear point within 32 world pixels, sampled every 4 pixels. When one of those points has a clear straight path from the avatar, that is the one used, choosing the closest such point to the tap. This keeps a tap on a wall on the avatar’s side of the wall. If none of the samples has that straight path, the closest clear point is used. The marker is placed on that resolved point. A point with no clear neighbor in that radius is rejected. If the resolved point cannot be reached from the avatar without crossing a collision, the request is rejected and no partial route is started. Rejection draws the same marker in ink for 450 ms.

When the straight segment is clear for the whole footprint, that segment is the route. Otherwise A* searches the eight neighbor cells. Orthogonal steps cost 1 and diagonal steps cost √2, in cell units. The heuristic is octile distance. A diagonal step is rejected when the swept footprint would cross an obstacle, so a route cannot cut a corner. The open set is a binary heap. Equal costs prefer the lower g, then the lower cell index. The search is bounded by the number of grid cells; stale heap entries are skipped. The path is then shortened by line of sight, and each remaining segment is tested with the same swept footprint. The last point is the exact resolved coordinate.

`AvatarPresence` follows that route with `integrateAvatar` at `WALK_SPEED`. A step is clamped so it does not pass a point. Only one source moves the avatar: a movement key cancels the route immediately, and releasing the key does not restore it. A new tap replaces the route from the current position. A tap on the avatar cancels it. If the avatar fails to progress for 280 ms, the route is calculated once more from the current position. A second stall cancels the walk and logs the position, the destination, and any overlapping collision object ids. The collision integrator remains the authority, so a route cannot pass through furniture.

The destination marker is a yellow circle with an ink outline, read from `--color-yellow` and `--color-ink`. It sits in world space under the avatar and is removed on arrival, cancellation, direct entry, the return to overview, or scene shutdown. It does not animate. A short hint, “Toque no chão para caminhar.”, is shown until the first accepted destination.

On this development machine, with the original 2048×1536 map, Node built the 256×192 grid from 168 collision rectangles in about 3 ms. A clear straight route did not expand the search. Routes around a Copa table, a Biblioteca shelf, and a Papelão bench expanded roughly 80–270 cells in 1–3 ms. A long route from Biblioteca toward the east side expanded 5,410 cells in about 15 ms. Those figures are algorithm timings, not a measurement on a physical phone.

Pointer use of Aproximar, Afastar, or a choice in the “ir para sala” menu moves focus to the map surface. That surface is outside the tab order and has no focus ring. Activating the same control from the keyboard leaves focus on the button, and the visible focus style stays. Movement keys are ignored while a button, a link, or an editable field is focused, so a focused control is not treated as walking input. A later pointer press on the map or on one of those controls returns focus to the map surface.

Known limits: the blocked-point search is a 4 px lattice inside 32 px, so a clear gap thinner than that sample can be missed. If no sample in that radius has a straight path from the avatar, the closest clear point can still lie on the other side of a wall. On the current map, the checked wall taps that had a straight path on the avatar’s side now stay on that side. No checked tap was rejected while another sample in the radius was reachable. The search runs on the main thread. There is no navigation mesh, no route line, and no second collision body. Only the Foreground tile layer can cover the avatar. Furniture that should hide the character has to be drawn on that layer.

### Rooms

Room Zones and Spawn Points are read from the runtime map, including hidden object layers. A zone may be an axis-aligned rectangle or a polygon. Polygon points are offsets from the Tiled object position and are tested in world space. The zone’s bounding rectangle is used only to frame the camera. Zones whose `room` property is `jardim` are one outdoor environment and do not receive a room frame. Other room ids are indoor destinations. Each indoor room is matched to the Spawn Points object with the same `room` value.

The makerspace keeps three separate facts: the indoor or outdoor place under the avatar’s feet, the camera mode (`overview` or `room`), and the focused room. The camera view does not decide where the avatar is. On entry the avatar uses the default spawn and the camera shows the fitted map. The garden does not frame itself.

Walking into an indoor zone frames that room over 1000 ms. The move uses smootherstep easing, so it starts and stops without a jerk, and the zoom changes on a log scale, so the view grows by the same ratio throughout. The foot must stay in the new place for 200 ms, and a focused room keeps a 24 px margin, so a doorway does not retrigger the camera. Walking into another indoor room frames the new room. Walking outside restores the overview with the same camera move. The avatar is not teleported.

A click or tap in overview, on a room floor, enters that room directly. (A plaque whose text matches the room title also selects it; the current map has no plaques.) The gesture is ignored when it drags, pinches, uses more than one finger, or is a right-click. A floor tap that is not an indoor room walks the avatar instead. Inside a framed room, a floor tap walks and does not teleport. Walking across a doorway still uses the membership rules below, and that camera change does not cancel the route. Direct entry, Escape, and the “ir para sala” menu do cancel it. The entry checks the room spawn with the existing footprint. An invalid spawn is reported and the avatar stays put. A valid entry clears held keys, fades to the brand purple for 150 ms, places the existing avatar on the spawn, applies its facing, frames the room, and fades back in for 150 ms.

Room framing fits the room bounds plus a 24 px margin inside the viewport, leaving room for the top bar and the camera buttons. The map is not stretched. That zoom may pass the overview maximum of four times the fitted zoom. Manual zoom can then go four times beyond the room frame. The room frame does not follow the avatar. A closer manual zoom follows again. The avatar can still walk through doors.

On a phone-sized screen, whose shorter side is at most 500 CSS px (`COMPACT_SCREEN`), rooms have their own default zoom instead of the whole-room frame: every room shows 300 world px of height (`COMPACT_VIEW_HEIGHT`, about nine tiles), so all rooms share one zoom, about 1.25× on a 375 px tall landscape phone. The view is centred two tiles (64 world px, `COMPACT_AVATAR_DROP`) above the avatar, through `MapCamera.setTarget`, so the avatar sits a little below the middle of the screen and more of the map above it shows. The camera follows the avatar through the room from the moment it enters, like a closer manual zoom; a drag or pinch suspends that until the next walk. Walking through a door, into a room or out to the garden, starts no camera move: the zoom stays as it is and the camera keeps following the avatar, which keeps that place on screen except where the view meets the edge of the map. The garden uses the same zoom and follow when the map opens there, when the avatar walks out of a room and when “Jardim” is picked in the room menu (`MapCamera.showGarden`). Only “Mapa Geral” fits the whole map on a phone; larger screens keep the fitted map for the overview, “Mapa Geral” and the garden.

The third map control, after Aproximar and Afastar, is “ir para sala”, a text button with a chevron. It opens a list upward, right-aligned with it, yellow with a white hover and focus: “Mapa Geral” first, then the indoor rooms in map order, as the Room Zones layer lists them (`SpatialNavigator.roomList`), and “Jardim” last. Opening moves focus to the first choice. A room makes the same direct entry as a click on it in overview (`goToRoom`): the purple fade, the avatar on the room's spawn, the room framed. “Jardim” (`goToGarden`) makes the same purple fade, puts the avatar on the map's default spawn at the garden entrance, where the visit starts, and shows the overview, since the garden has no room frame. “Mapa Geral” restores the fitted overview. Escape or a press outside the list closes it; Escape then returns focus to the button and does not also restore the overview.

The current place shows as a yellow tag at the top centre of the screen: the title of the room the avatar is in, whatever the camera shows, overview included (`SpatialView.place`, sent on every change of room membership). Anywhere outside the rooms, in the garden zones or on the grass border around the house, it says “Jardim”. There is no “mapa geral” button at the top; the menu's “Mapa Geral” and Escape return to the overview.

Escape and the menu's “Mapa Geral” restore the fitted overview and keep the avatar’s position and facing. If the avatar is still inside that room, the camera stays in overview until the participant selects a room or crosses into a different indoor zone. Leaving and entering the same room frames it again. `prefers-reduced-motion` makes the camera move and the fade immediate. Portrait blocks room changes. A resize reframes the current room when the participant has not panned or zoomed it by hand.

### Furniture stations

`src/map/station.ts` finds the first visible tile whose tileset properties give it a chosen `item` value. It does not read the Interaction Zones layer. The participant is at a station when the foot anchor is in front of that tile: up to 48 px below it and up to 24 px to either side. A station built with `around` reach is also used from its sides and from behind: up to 32 px beside or above it, and still 48 px below. There, `MapViewer` replaces the walk hint with the station's button. The button, or the E key when no form control has focus, turns the standing avatar toward the tile and starts the station's action. Inside a framed room, a tap on the tile walks the avatar to 16 px in front of it, or for an `around` station to the nearest of four spots (16 px in front, 8 px behind, 16 px to either side), and starts the action on arrival. The standing avatar faces the tile, or for an `around` station the side it stands at. The button stays hidden during that walk and while the action runs. In overview, the tap still enters the room. Nothing is stored.

While the participant is at a station and its action is not running, `src/map/stationHighlight.ts` marks it: a lightened copy of the item's tiles (colours 20% toward white, ink outline kept dark) sits just under the avatar, and a yellow chevron with an ink outline floats 3 px above the item and bobs 3 px in whole-pixel steps over 1.2 s. For the coffee machine only its drawing inside the counter tile lightens (`COFFEE_MACHINE_REGION`, 22×20 px from 3,1); for the TV only its body (`TV_REGION`); for the easel its whole drawing over both tiles, legs and frame (`EASEL_REGION`, 28×58 px from 2,4), since its canvas is covered in white; for the laser computer the whole desk does. The lightened copy takes every row of the item's tiles. Reduced motion keeps the chevron still. Away from the station, or while its action runs, neither shows.

### TV corner

In the Sala / Cozinha (room id `copa`), a retro TV with antennas stands on a wooden rack with a black video game console, and a blue sofa faces it from below (map tiles 18–20, rows 14–17; furniture tiles 194–204, items `tv_retro` and `tv_sofa`). The TV's screen is purple, as interactive objects are. Collision rectangles cover the TV with its rack and the sofa, leaving a passage between them. `src/map/tvStation.ts` makes the whole corner a station with `around` reach: the area from the top of the TV's row to the bottom of the sofa, as wide as the sofa, so the participant can use it from any side, behind the TV included. Its button says “jogar videogame”. The action seats the avatar on the sofa, facing the TV, suspends it and reports `busy`; while seated, a copy of the sofa's backrest is drawn just above the avatar, so only its upper body shows. `MapViewer` then opens a dialog titled “videogame”, styled like the laser computer, that loads `/videogame/` in an iframe the first time, keeps it, and moves focus into it. Closing it (X or Escape) stands the avatar up 16 px below the sofa, facing down, and lets it walk. The TV lightens and shows the marker while the participant is at the sofa.

### Easel

In the top-right corner of the Criatividade room, a wooden easel holds a canvas (its tile art sketches a painting begun on it, covered on the map by a white canvas), and a small paint table with pots and a brush jar stands to its right, against the wall (map tiles 31–32, rows 8–9; furniture tiles 208–211, items `easel` and `paint_table`, in a row added at the end of the tileset). `src/map/easelStation.ts` makes the easel a station with `around` reach; its button says “pintar”. The action suspends the avatar and reports `busy`; `MapViewer` opens a dialog titled “cavalete” that loads `/pintura/` in an iframe the first time, keeps it, and moves focus into it. Closing it lets the avatar walk again.

`/pintura/` (`PaintingEditor.svelte`) is a pixel art editor: a portrait grid of 18 × 24 squares on white, drawn 20 px per square with a faint grid that only the editor shows. A press paints and dragging paints along straight lines between pointer samples, with a brush of 1 × 1, 2 × 2 or 3 × 3 squares centred on the square under the pointer. Under a mouse or pen, the squares the brush or eraser would paint are shaded with a transparent ink gray (`rgba(13, 14, 18, 0.22)`), which follows the brush size and disappears when the pointer leaves the canvas; touch shows no preview, and the shade never reaches the downloaded or hung image. The left column has the brush sizes, nine colours in a 3 × 3 grid from the project's palette — the primaries (the tilesets' red, the brand's yellow and blue), the secondaries (the tilesets' orange and green, the brand's purple), then black, the gallery wall's light gray (#9C99A3) and white — and the borracha (same sizes), which paints white, desfazer (up to 30 steps, also Ctrl or Cmd + Z) and limpar. Above the grid, “baixar” saves `pintura.png` at 20 px per square, without the grid, and “pendurar na parede” opens a picker that shows the gallery wall as on the map, three screen pixels per map pixel: the editor reads the wall's `gallery_wall` tiles from the runtime map and the furniture tileset, crops them to their drawing, and draws the hung paintings in their frames; an empty spot shows its nail and a dashed white outline. A transparent button over each spot, numbered below the wall, picks it; hover and keyboard focus draw a yellow outline with an ink edge. If the map or tileset cannot be read, the picker falls back to a plain row of numbered spots. Both wait for something painted. On a short screen (height up to 480 CSS px, such as a phone held sideways) everything fits without scrolling: the dialog leaves a 12 px margin and its bar is 32 px tall, the editor hides its own title visually (the bar already names it), its buttons are 32 px tall, the brushes and swatches 28 px with the colours in two rows of five and four, desfazer and limpar sit side by side under borracha, and “baixar” and “pendurar na parede” move to a column right of the canvas, which takes the full height.

Inside the dialog the editor talks to the map with two messages (`src/painting/paintingMessage.ts`), accepted only from its iframe: `betakit:painting` after every stroke, undo and clear carries the painting as an 18 × 24 PNG, one pixel per square (or null when blank), which shows one to one, centred on the easel's white canvas, above its tile art; `betakit:hang-painting` carries a spot (0–3) and the same PNG, which shows one to one in a wooden frame on the gallery wall, replacing whatever hung there. The spots are 2 tiles apart, the first centred one tile in from the wall's left edge; frame size, frame top, nails and spot centres are in `src/painting/galleryWall.ts`, measured from the wall's top-left tile, and shared by the map and the editor's picker. The gallery wall is a gray panel with a beige skirting board under the Criatividade's top wall line (map tiles 22–29, rows 8–9; furniture tiles 212–217, item `gallery_wall`), with a collision rectangle so the avatar cannot walk onto it; an empty spot shows its nail. After hanging, the editor starts a blank canvas and the map closes the dialog, so the participant sees the painting on the wall. The easel's canvas on the map is always white and shows only a painting in progress that has not been hung. The paintings are kept in this browser's `localStorage` (`src/painting/paintingStore.ts`), the only permanent storage in the app, approved by the owner for these paintings alone: the hung ones under `betakit.wall-paintings.v1` (a JSON array with a PNG data URL or null per spot) and the painting in progress under `betakit.easel-painting.v1` (one PNG data URL). The map writes a spot when it accepts a `betakit:hang-painting` message, and writes or clears the easel on every `betakit:painting` message, so hanging or limpar clears it; when it starts, it hangs the stored paintings and puts the stored one on the easel. The editor reads the wall so its picker shows the occupied spots, and reads the easel's PNG back into its grid, one square per pixel, so the participant continues that painting (its undo history is not kept). Hanging on an occupied spot replaces that painting; nothing removes them. Invalid or unreadable entries count as empty, and a browser that refuses storage only loses the keeping.

### Video game

`/videogame/` (`VideoGame.svelte` with `src/games/`) is a menu of four small games in the beta kit style: beige paper, white cards with an ink border and hard shadow, yellow buttons. The four cards fill the screen below the title, two by two, each with its 11 × 11 pixel icon drawn large and its name. On a short screen (height up to 480 CSS px, such as a phone held sideways) the menu is tighter and each card puts its icon, as tall as the card allows, to the left of the name, so icons and names stay inside the cards. A game opens with “voltar”, its title and its scoreboard above it, its canvas in the middle and its controls below; an overlay explains it and offers “jogar”, and after a round shows the result and “jogar de novo”. Space or Enter starts a round; Escape returns to the menu. The games share `src/games/canvas.ts`: brand colours from the tokens, a canvas drawn in logical pixels and scaled by whole steps when it fits, and a frame loop. Every game draws on a white field; cobrinha's board is a white and light gray (#E8E7EC) checkerboard, and bate-bola's net is the same light gray. A game reports its scoreboard as a list of `ScoreItem`s (`canvas.ts`): each is a yellow box (`--color-bg-highlight`) with an ink border and `--shadow-hard-sm`, its name small in the uppercase label style above its number in bold; a setting such as the level is a white box with a smaller value, and `versus` puts a “×” before a box. The list is a polite live region.

- Cobrinha (`snake.ts`): 20 × 14 cells; arrows, WASD or a swipe turn the snake (up to two turns queued, never straight back); each apple grows it and shortens the step from 150 ms toward 70 ms; walls and its own body end the round. The snake is drawn as one connected tube: the ink outline runs only along its outside, and a purple head with eyes leads the blue body.
- Sequência de cores (`colorSequence.ts`): four pads (yellow, blue, purple, red) light in a growing random order with a short square-wave note each; the participant repeats it by tapping or with 1–4; a wrong pad ends the round.
- Bate-bola (`paddleBall.ts`): the participant's blue paddle on the left (arrows, W/S, or the pointer's height) against a grey computer paddle; first to 5 wins. Before playing, and again after a match, the participant picks fácil, médio (the default for Space or Enter) or difícil, three yellow buttons (`PADDLE_LEVELS`): the computer's paddle moves at 105, 150 or 205 px/s (the participant's at 220), the ball serves at 130, 150 or 175 px/s, speeds up 4%, 6% or 8% per hit and tops out at 260, 330 or 400 px/s. The scoreboard shows the level in a white box, then “você × computador”; Space or Enter replays the last one.
- Quebra-blocos (`brickBreaker.ts`): 8 × 5 blocks in brand colours, a paddle moved by the arrows or the pointer, Space or a tap to launch; three lives; clearing the wall starts the next level 12% faster.

### Coffee machine

The coffee machine is `item: coffee_machine`, furniture tile 189, on the Copa counter beside the sink. Its button says “tomar um café”. The action, in `src/map/coffeeStation.ts`, keeps the station `busy` for `COFFEE_MS` (3.2 s). While it is busy, `MapViewer.svelte` shows a card in the middle of the screen, over the map: `--color-paper` with an ink border and `--shadow-hard`, holding a 32 × 32 canvas shown at 256 px (160 px on screens under 481 px tall) with pixelated scaling. `src/map/coffeeCup.ts` redraws the cup on every frame: `cupPose(progress)` gives the tilt, coffee level and steam (full and steaming until 35%, tilting to −50° while the level drops to half, draining to empty by 75%, upright again from 85%), and `drawCup` draws the shapes, with the coffee in the cup's mouth shrinking toward the low rim, so on the tilted cup it runs out from the top down, drops pixels under alpha 110, snaps colours to a six-colour palette and outlines the cup in ink. The card fades and scales in over `--motion-duration-base`. `prefers-reduced-motion` removes that entry and shows the full cup with still steam for the first half, then the empty cup. A visually hidden status reads “tomando um café”.

### Laser computer

A desk computer stands free in the laser room, at tiles 23–24 on row 6, below and to the right of the laser cutter. Its monitor half is furniture tile 191 (`item: laser_computer`). It has the same drawing as `desk_computer` tile 76, which the Copa and Pedagogia computers used on the original map: a front-facing monitor rising above the desk, whose top edge is at row 7 of the tile; a keyboard with three rows of keys and a space bar; and a mouse. Its screen is purple, because purple marks interactive objects (see [asset maintenance](asset-maintenance.md#tiled-workflow)); tile 76 has a blue screen. The other half is the shared `desk_computer` tile 77, with the same lowered edge and a sheet of paper. Collision object `obstacle_001` (id 266) covers both tiles. The station covers the whole desk: `widenOverItems` extends the monitor tile over the `desk_computer` tile beside it. It uses `around` reach, so the participant can use the computer from any side of the desk.

Its button says “usar o computador”. The action suspends the avatar, and `MapViewer` shows a modal `<dialog>` titled “computador do laser” over the dimmed map. Opening it moves focus into the laser bed app, not onto the X button. The dialog loads `/laser-bed/` in an iframe the first time and keeps it, so the bed keeps its pieces until the map page closes. While the dialog is open, Escape does not return the camera to the overview. The X button (brand purple with a white X), or Escape while focus is in the dialog but outside the app, closes it, resumes the avatar and returns focus to the map. Keys pressed inside the app stay in the app.

### Laser cut animation

When the laser bed app runs inside the laser computer's iframe, each download (DXF, SVG or PDF) also posts a `betakit:laser-cut` message to the parent page, same origin only. It carries the bed size and the cut lines as closed polylines in bed millimetres, in cutting order (`bedToCutPaths` in `src/laser/exportBed.ts`, the same flattening as the DXF). `MapViewer` accepts the message only from that iframe's window, checks it with `readLaserCut` in `src/laser/cutMessage.ts` (at most 500 paths and 20,000 points), closes the computer dialog and calls `session.cutLaser`. The dialog only closes; the iframe stays, so the bed keeps its pieces.

`src/map/laserCutter.ts` finds the laser cutter by `item: laser_cutter` (its top-left tile) and the exhaust fan by `item: exhaust_fan`. For the cut, a plywood sheet (#E2B97F with a #B98A4E edge and seven #CFA265 grain lines) covers the machine's glass bed, 45×31 px from 15,15 of the cutter's top-left tile. The cut lines are scaled to fit, centred, inside the sheet with a 2 px margin and rasterised to pixels in cutting order. Over 6 s a red beam point (3×3 px with a white centre and a translucent 5×5 glow) advances along those pixels and leaves a burnt line (#5A2D0C) behind; a new cut restarts it. The sheet and the finished lines hold for 0.6 s and fade together over 0.8 s. The fan's blades, a circle of radius 10 px around the fan tile's centre, are copied from the tileset into 12 frames turned 30° apart, nearest pixel, and shown at 20 frames per second until 1.2 s after the cut. A smoke puff leaves the fan every 220 ms until 0.6 s after the cut; each drifts right and slightly up for 1.8 s, growing from 2 to 6 px and fading. The beam, burnt line and fan sit just under the avatar; the smoke sits above the tile layers, under the labels. `prefers-reduced-motion` shows the sheet with the finished lines for 2.5 s, with no beam, fan or smoke.

### Laser bed app

`/laser-bed/` (`LaserBed.svelte` with `src/laser/`) lays out laser-cut pieces on a bed. `scripts/prepare-laser.mjs` turns the DXF files in `design/laser/` into `public/laser/pieces.json`; see [asset maintenance](asset-maintenance.md#laser-pieces). Each shape has a label, such as “régua 80 mm” or “círculo 80 mm”, and its source file. Its contours are cubic Bézier paths in millimetres, with the origin at the shape's top-left corner and y pointing down.

The left column lists one card per shape. A card shows only the shape, with every shape drawn at the same scale, and a yellow + button. The button's accessible name and tooltip carry the shape's label. Each press of + adds another copy to the bed, at the first free spot: 5 mm from the bed edge and 3 mm from the other pieces, turned 90° if only that fits. Status, the format choice under the title “baixar” (DXF, SVG or PDF, as one segmented radio group; DXF by default), the fit choice (apertado, normal or solto; normal by default), the file name field and the “baixar” button sit above the bed. The format choice, the fit choice and the file name field each carry their title, “baixar”, “encaixe” and “nome do arquivo”, above them, aligned left, in the uppercase label style; the row lines its 44 px controls up along the bottom. That row is one line spanning the drawn bed exactly: `alignTopBar` measures the bed's outer border and gives the top bar matching side margins, again on every frame resize and bed size change, and the file name field takes the room that is left. Below it, one line spans the drawn bed with the same side margins as the top bar: the bed size at the left, as bold “L” and “A” before the width and height fields (named “largura” and “altura” for screen readers) and “mm”, and the “girar 90°” and yellow “limpar” buttons at the right. There is no heading and no hint text. “limpar” takes every piece off the bed at once, without asking; it is disabled while the bed is empty. With DXF or SVG, the bed starts at 600 × 400 mm and width and height can be set from 50 to 3000 mm. With PDF, the bed is fixed at landscape A4, 297 × 210 mm, and the size fields give way to that text; the fields keep their values, so choosing DXF or SVG again restores the earlier size. Pieces outside A4 are flagged like any piece off the bed.

With the pointer on the bed, dragging moves a piece in 1 mm steps and keeps it inside the bed. With the pointer off the bed, the piece follows the pointer and fades, and the status says to let go. Letting go there removes the piece, and an interrupted drag puts it back inside the bed. Delete or Backspace removes the selected piece. The arrow keys move it 1 mm, or 10 mm with Shift, and R or “girar 90°” turns it about its centre. A grab area covers the whole piece box, so holes and slots can be grabbed too. Overlapping piece boxes, or a box outside the bed after a resize, get hazard stripes and a count in the status, and the export buttons stay disabled until the problem is fixed.

The fit choice applies to every piece in the downloaded file and to the cut played on the laser cutter; the drawing on screen stays as designed. `fitPiece` in `src/laser/fit.ts` changes slot widths and hole diameters by 0.2 mm in total: apertado narrows them, solto widens them, and each wall moves 0.1 mm so every slot and hole keeps its centre. A slot is found on any outline as a straight wall, a straight bottom at right angles to it and a straight wall of the same length back out, parallel to the first, where the outline turns inward; a tab of the same shape is left alone. Each slot mouth slides along the outline edge it sits on, along that edge's own Bézier curve (trimmed or extended) or along its line, so the outline keeps its shape; only the slot walls move. A hole is any inner contour whose on-curve points lie on one circle; it is scaled about its centre. Contours under 1 mm², the Illustrator slivers at slot mouths, move with the nearest mouth. With apertado or solto, the file name ends in `-apertado` or `-solto`.

Export writes cut lines only, at real size. The PDF (`bedToPdf`) is PDF 1.4 with one page the size of the bed, written by the app without a library: hairline black strokes of 0.1 mm with the exact Bézier curves, in millimetres through a six-decimal scale to points. The SVG has width and height in mm and one hairline black path per piece, with the exact Bézier curves; path ids are the shape id and the copy number, such as `regua-80-mm-2`. The DXF is R12 (AC1009) in millimetres, with y pointing up. Every outline is a closed POLYLINE on layer 0, and each curved segment becomes 16 straight steps. All three take their name from the “nome do arquivo” field, which starts as `mesa-de-corte`. A typed .dxf, .svg or .pdf ending is dropped. Characters that file systems reject (`\ / : * ? " < > |` and control characters) become hyphens. An empty field falls back to `mesa-de-corte`. The layout lives only in the page.

## Editorial content

Educational content will be authored primarily in Markdown. Content production stays independent of application programming and spatial design. Astro Content Collections are a candidate built-in Astro capability for a later approved editorial phase; no content collection is configured now.

## Software engineering

The application integrates the spatial environment, editorial content, user interface, and personal learning tools. Software engineering does not redefine the brand, write pedagogical content, or redesign the makerspace.

## Principles

- Static-first architecture.
- Single-user experience.
- Local-first data storage.
- Modular and maintainable code.
- Progressive implementation.
- Minimal dependencies.
- Accessible interfaces.
- No unnecessary infrastructure.
- No premature abstractions.

User-facing content is Brazilian Portuguese (`pt-BR`). Source code and technical documentation are English. Styling uses plain CSS and the centralized tokens in `src/styles/tokens.css`.

## Installed foundation

| Concern | Status |
|---|---|
| Astro application shell | Installed. Static output. `/` is the entry cover. `/avatar/` is the customization editor. `/map/` is the spatial view. `/laser-bed/` is the laser bed app. |
| Svelte interface | `MapViewer.svelte` mounts the map and the three camera buttons in the browser. |
| Phaser spatial engine | Phaser 4.2.1 renders the prepared map and the participant avatar in `src/map/createMakerspaceGame.ts`. The canvas uses `Scale.RESIZE`. The camera fits, zooms, pans, follows while zoomed in, and frames indoor rooms. Touch input is enabled explicitly. It is created only in the browser. |
| TypeScript | Strict mode, through `astro/tsconfigs/strict`. |
| Tiled spatial assets | Source in `design/tiled/production/`. Runtime copy in generated `public/maps/`. |
| Avatar assets | Source in `design/avatars/production/`. Runtime copy in generated `public/avatars/`. Composition in `src/avatar/`. |
| Laser pieces | Source DXF in `design/laser/`. Runtime catalogue in generated `public/laser/`. Geometry and DXF/SVG/PDF export in `src/laser/`. |
| Brand tokens | `src/styles/tokens.css`, `typography.css`, and `global.css`. The space outside the map uses the brand purple token. |

Astro configuration lives in `astro.config.mjs`. Svelte preprocessing lives in `svelte.config.js`.

## Planned, not installed

| Concern | Planned technology |
|---|---|
| Markdown editorial content | Astro Content Collections |
| Learning state | Application state in a later phase |
| Local persistence | IndexedDB and Dexie.js (the wall paintings alone already use `localStorage`, see the easel) |
| Interactive tools | Excalidraw for the whiteboard and personal creative tools |
| Unit testing | Vitest |
| Browser testing | Playwright |
| Offline access | Service workers and PWA tooling |
| Optional synchronization | Google Drive API |

These are boundaries for later work. These candidates are not approved implementation requirements; do not add packages, modules or abstractions for them without a new brief.

## Current boundaries

The map viewer draws visible tile layers in source order and text objects from object layers. Under them, the ground tile at the map's top-left corner repeats four map sizes beyond every edge, on the map's grid, so the screen around a narrower or shorter map shows grass rather than the purple camera background. Label text is redrawn at the camera zoom whenever the zoom drifts more than 2% from the last drawing, because the game samples textures by nearest pixel. Collision rectangles, interaction zones, room zones, and spawn points remain in the runtime JSON and are not drawn. The camera can fit, zoom, and pan. Its minimum zoom is the fitted view. Manual zoom reaches four times that view, and a room frame may go closer. A zoomed overview follows the avatar until the participant moves the view manually. Indoor rooms are framed from Room Zones. The garden stays in the overview. Avatar composition is available at `/avatar-preview/` and in the participant editor at `/avatar/`. The makerspace registers that avatar and walks it with keyboard or destination input against the Collisions layer. Click and single-finger tap movement use the same collision integrator as keyboard movement. The coffee machine and the laser computer are the only object interactions. There is no configured content collection, permanent profile store, or authentication. Deployment is the GitHub Pages workflow in `.github/workflows/deploy.yml`.

## Maintenance references

See [asset maintenance](asset-maintenance.md) for editable source workflows, [operations](operations.md) for build and deployment, [validation](validation.md) for regression checks, and [handover](handover.md) for the frozen 0.5.6 baseline. The runtime code and machine-readable asset manifests are authoritative for implemented contracts.
