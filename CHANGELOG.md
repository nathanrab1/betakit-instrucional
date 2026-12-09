# Changelog

## Unreleased — Compact makerspace map, thin walls, the laser at work, the TV corner and the easel

- Added a small beat synthesizer to the Criatividade room's bottom-left corner, one tile from the west wall and against the south wall (furniture tiles 235–236, `beat_synth`, 2 × 1 tiles, with a collision rectangle): a gray box on the floor, with no table, holding half an octave of keys, four coloured pads, a purple screen and knobs, drawn facing up so it is played from above. From anywhere close to it, “fazer batidas” (or E) opens `/batidas/`, the beat maker, in a dialog titled “sintetizador de batidas”: five rows, bumbo, caixa, chimbal, crash and tom, each starting with the piece drawn in ink outline and filled with its colour (the bumbo with its back rim showing its depth), then 16 cells to tap on and off, on a cool gray page; a purple playhead glides smoothly left to right in a loop, BPM starts at 60 and changes with − and + (60–200), and “tocar”/“parar” (or the space bar), “limpar” and “como usar”, which opens a card with four short steps, sit in a purple bar. It opens with a ready beat that uses all five pieces the first time; after that, the last beat (cells and BPM) is kept in the browser, like the paintings. The sounds are made by the browser like the drums of early 16-bit Super Nintendo-era games, with no audio files: small drums sampled at 8 kHz, packed and unpacked in that console's sample format (BRR) for its grain, muffled and warm, with no echo. The bumbo has the longer, warmer bend and the tom the short, deep drop (their sounds were swapped at the owner's request). Closing the dialog stops the beat; the beat is kept while the map is open.
- The house cat now has a cardboard box in the Papelão room's top-right corner, drawn like the room's painting (furniture tile 228, `cat_box`, with a collision rectangle). While the avatar is in the Papelão room, the cat trots to the box, hops in and stays there with only its head showing; when the avatar leaves, it hops out and goes about again. It can still be petted: it hops out to the hand, and goes back in afterwards. The tutorial's Sala / Cozinha page mentions the box.
- Added a short gray wall with one framed painting to the Papelão room's top-left corner (furniture tiles 226, 227, 237 and 238, `cardboard_painting`, with a collision rectangle): an open cardboard box in browns on white, its two front flaps hanging down.
- Added a short gray wall with one framed painting to the laser room's top-left corner (furniture tiles 231–234, `laser_painting`, with a collision rectangle): a laser symbol in red on white, a thin beam coming down to a small dot with fine rays.
- The laser cutter, its duct and the exhaust fan moved two tiles right, to the middle of the laser room's width (map tiles 22–24 × 3–4, the fan at tile 23 outside), with their collisions. The laser room's north window, which the duct would have crossed, is now plain wall.
- The module cabinet in the Eletrônica room (furniture tiles 222–225) is blue: the body in brand blue and the top strip a slightly darker blue, with white drawers, the same ink lines, yellow handles and module boards.
- Added `/bancada/`, the electronics bench: a rail with the four module families (Energia, Entradas, Saídas, Acessórios) opens a drawer with the 16 beta kit modules and the benjamim, drawn from the boards' KiCad outline, white with ink lines. Modules are dragged or tapped onto a dotted bench, moved, turned and deleted; P2 cables are pulled from jack to jack or made by two taps, and pulled out again; the benjamim, drawn with its plug below and its two sockets on top, plugs straight into a jack and offers two more. Free zoom and pan (wheel, pinch, buttons), undo, and the bench kept for the session. “iniciar simulação” runs the circuit: Energia switches on, Push, Shake and Contato act while held, Switch toggles, the potentiometer and the LDR get a slider, LEDs glow, the buzzer sounds, motors spin and vibrate with the signal; inputs in a row act as AND, a benjamim joining two signals as OR, and a cable entering an input from the top is flagged. A module dragged back to the module list is removed with its cables, and the yellow “limpar mesa” clears the whole bench (undoable). A fifth rail item, Projetos, opens seven ready-made circuits (light, sound, movement, a push button lamp, a night light with the LDR, a dimmer with the potentiometer and a switch with a benjamim feeding a LED and a buzzer); opening one asks before replacing a bench that has parts. The buzzer is drawn black, like the real part, and the Energia's switch is on to the left, as on the real board. A selected cable is unplugged with the bar's “desconectar” button. While the simulation runs, the bar shows only “parar simulação”. The bench fits small screens and the map's dialog: a narrower drawer beside the bench, 32 px controls on short screens, and the view keeps its middle when the drawer opens or closes. A cable is also made by clicking one jack, then another: between the clicks it follows the mouse. The module rules are in `design/eletronica/catalogo-modulos.md`. The power module is named Energia and drawn from its KiCad board with the two AA cells; the Motor DC is drawn as the gear motor standing past the board's top, with its latching direction button; P2 jacks and cable plugs are black, as on the real kit.
- Added the module cabinet (`module_cabinet`, furniture tiles 222–225) to the Eletrônica room's top-right corner, map tiles 7–8 × 10–11: white with ink lines like the boards, six drawers each marked with a board and a yellow handle, a P2 cable on top. From anywhere close to it, below, beside or at a corner, “abrir o gaveteiro” (or E) opens `/fichas/`, the module cards, in a dialog titled “gaveteiro de módulos”. The cards are a book that turns its pages: a contents spread by family, then one spread per module (17, the benjamim included), the module drawn switched on at the left, and at the right “O que faz”, “Como ligar” and “Dica para o professor”, read from the Markdown `src/editorial/eletronica/fichas-modulos.md` (a draft for the author's review). The drawing's page is brand purple, with yellow labels above and below the drawing whose arrows point at the parts (jacks, status LEDs, the controls), listed per card under “Partes” in the Markdown. Arrows, the arrow keys and “sumário” turn the pages with a fade; narrow screens stack the drawing over the text. “testar na bancada” closes the cards, walks the avatar to the bench and opens it with the module's test circuit (Energia → output; Energia → input → LED Vermelho; Energia with a benjamim feeding a LED Vermelho and a Buzzer); outside the map it opens `/bancada/?testar=<id>`. The bench asks before replacing parts already there, and stops a running simulation first.
- On a phone (up to 500 px tall or 900 px wide) every station dialog of the map, the laser computer, the easel, the TV, the electronics bench and the module cabinet, takes the whole screen without a frame, so the map does not show around it. Larger screens keep the framed dialog.
- The module cards fill their page edge to edge, with no margin around the book. The page turns are yellow buttons inside the pages: back and “sumário” at the bottom of the left page, forward at the right page's bottom corner, beside “testar na bancada”. The text of the right page never scrolls: it shrinks, down to half its size, until it fits. On a phone held sideways the book stays open on two pages, with smaller type and 32 px buttons.
- The laser bed's side panel shows a scroll bar that stays in sight: a white track with an ink edge and a purple thumb.
- Redrew the Copa's coffee machine (furniture tile 189) in light grays with a black front, without purple; it still lightens with the yellow marker when near. The dark box left of it on the counter (tile 50) is now a blue pot with a green plant.
- The Eletrônica room's floor (architecture tile 12) is muted yellow with a darker edge around each tile, instead of the light blue grid.
- The “dar comida” button shows a little bird instead of a seed bag.
- “jogar videogame” no longer jumps the avatar onto the sofa: it walks to the space in front of the sofa, turns around and sits down, and only then the video game screen opens.
- Every zoom, on a phone or a computer (+ and −, the mouse wheel, a pinch), heads toward the avatar: it stays still on the screen and the map grows or shrinks around it.
- A purple tutorial totem stands on the grass left of the entrance. Near it, it lightens with the yellow marker, and “ver o tutorial” (or E, or a tap on the totem) opens a ten-page tutorial: welcome, walking, going to a spot, using objects (the glow and the yellow arrow, the yellow button), what to do in the garden, in the Sala / Cozinha and in the making rooms, changing rooms, camera and zoom, and tips; each page has a drawing and an example to try, told for the device in use, touch or mouse and keyboard. The avatar can walk behind the totem, which hides it there.
- On a touch screen, touching and dragging (or holding still) shows a joystick where the finger touched: a light ring with a yellow knob, like the map buttons. The avatar walks toward the finger at the normal speed while the camera follows, and stops when the finger lifts; a quick tap still walks to the spot, and two fingers still zoom.
- The garden reaches 8 rows further below the makerspace (map 36×33, world 1152×1056). The new map property `overview_rows` keeps “Mapa Geral” on the makerspace and the first rows of garden.
- A big round tree stands in the new garden, centred under the entrance (furniture tiles 241–268, `garden_tree`, in two new tileset rows, map tiles 14–17 × 25–29): its canopy hides the avatar walking behind it, and its trunk blocks the way. Near it, the tree lightens with the yellow marker, and “regar a árvore” (or E) waters it with a blue watering can; after three waterings, red apples grow on it, and the action becomes “comer uma maçã”: a big apple, shown like the coffee cup, takes four bites (top left, bottom left, top right, bottom right), then the apples leave the tree and it can be watered again. Items drawn on the Foreground layer now lighten too.
- On a larger screen the garden is seen from closer, about twelve tiles tall, following the avatar, as on a phone: the app opens that way, at the entrance. Walking into the Sala / Cozinha from the garden keeps that zoom and follows the avatar, with no zoom out, and walking into it from any room eases back to that same zoom rather than framing the whole room; going back out to the garden has no fade or zoom move. “Mapa Geral” still shows the whole makerspace.
- Petting the house cat is now animated: the avatar kneels on one knee and holds out its hand, the cat trots over to stand under it, the hand strokes its back and the heart shows; then the avatar gets up. The avatar package gained two petting frames per sheet (now 7 columns, 224 × 192), drawn by its generator for the side views; the walking and idle frames are unchanged.
- A calico cat (white with orange and black patches) lives in the house and goes about it on its own: it sleeps curled up with little z's, sits, walks room to room through the doors, and now and then runs off to another room. Near it, it lightens with the yellow marker over its head, and “fazer carinho” (or E, or a tap on the cat) stops it: it sits up with a heart balloon and stays a while. Beside a piece of furniture, the furniture answers instead. Under reduced motion it stays where it is. The tutorial's Sala / Cozinha page mentions it.
- Five little blue birds (brand blue, white belly, yellow beak) hop and peck on the grass left of the garden tree, each on its own clock; they stand still under reduced motion. Near them, they lighten with the yellow marker above the flock, and “dar comida” (or E) throws a few seeds ahead of the avatar: each bird shows a speech balloon with a heart and the flock gathers round the seeds, pecking, until they are eaten.
- The Shake module is now the Sensor de Inclinação (id `inclinacao`): while the bench simulates, a tap tilts it, its capsule leans, its ball rolls onto the contacts and it passes the signal; another tap sets it upright. It no longer trembles or needs holding. Its card in the cabinet was rewritten.
- The TV in the Sala / Cozinha (furniture tiles 196–197) shows a Cobrinha scene, a blue snake with a purple head going for an apple, instead of a plain purple screen.
- Between the electronics bench and the module cabinet, where both used to light up at once, only the nearer one lights up and answers E.
- The Copa's floor (architecture tile 13) is very light purple with a darker edge around each tile, instead of the peach and paper checkerboard.
- The Sensor Contato's chip is drawn black, as on the real board, on the bench and on the cards.
- Added a short gray wall to the Eletrônica room's top-left corner with one framed painting: a lit red LED in pixel art with long gray legs, in the easel's colours (furniture tiles 218–221, `led_painting`, with a collision rectangle).
- Redrew the electronics bench's top (furniture tiles 20–23 and 36–39) with beta kit modules: the Energia board lying down, a Push and a lit red LED, joined by black P2 cables.
- Placed the electronics bench (`electronics_bench`, furniture tiles 20–23 and 36–39) against the Eletrônica room's south wall (tiles 3–6 × 14–15), with a collision rectangle, and moved the room's spawn above it. Near it, the bench lightens with the yellow chevron, and “usar a bancada” (or E) opens the electronics bench app in a dialog, as the easel opens the painting editor.
- Replaced the 64×48 makerspace map with a 36×25 one (world 1152×800). The eight rooms keep their arrangement and doors at about half size. Only floors, walls, doors, windows and room labels remain, inside a plain grass border.
- Furniture is reduced to the laser computer on its desk, the coffee machine on its Copa counter and the laser cutter (see below). The garden, every other piece of furniture and the laser room's exhaust niche were removed; the laser room's exterior exit door remains.
- Doors, spawns, room zones, labels and `copa_cafe` keep their object ids and properties at new positions. The other interaction zones went with their furniture. The entrance plaque now sits beside the entrance so that it does not cover the avatar at the spawn point.
- Walls are now thin 6 px ink lines on the edges between cells instead of one-tile-thick walls. Architecture tiles 24–46 and 50 (the 16 wall variants, both windows, the doors, the entrance and the exits) were redrawn; doors, the entrance and the exits are now plain openings. Each room absorbs the wall cells on its top and left, collision rectangles became 6 px strips along the lines, and the coffee counter and the laser desk moved up one row to stay against the wall and centred.
- The avatar walks at 128 world pixels per second (four tiles) instead of 96, for keys and taps alike. Movement still advances in steps of at most 4 px, so it cannot pass through the 6 px walls.
- Added the laser cutter (3×2 tiles) to the laser room, one tile from its west and north walls. Its exhaust duct rises through the north wall to an exhaust fan on the grass outside. Both have collision rectangles; the duct passes above the avatar. The laser computer desk moved down one row to leave a passage between the two.
- The laser bed app has a fit choice for slots and holes: apertado, normal (default) or solto. Apertado and solto make every slot and hole 0.2 mm narrower or wider in the downloaded file (each wall 0.1 mm), keeping their centres and the piece outline; the current 3 mm slots become 2.8 or 3.2 mm and the 5 mm holes 4.8 or 5.2 mm. Slots and holes are found from the geometry (`src/laser/fit.ts`), so new DXF pieces get the same adjustment. The file name ends in `-apertado` or `-solto`.
- The map's third control is now “ir para sala” instead of the fit-map button. It opens a list upward, yellow with a white hover, with “Mapa Geral”, the eight rooms in map order and “Jardim”; a room is shown directly, with the avatar at its spawn, as a click on it in the overview does, “Jardim” puts the avatar at the garden entrance, where the visit starts, with the overview, and “Mapa Geral” fits the whole map.
- The exhaust fan moved one row down, next to the north wall: its box ends about 5 px from the wall line, and it no longer sits on the map's top edge, where the screen cut it off.
- Beyond the map edge, where the screen is wider or taller than the map, the map's corner ground tile (grass) now repeats instead of the purple camera background.
- Added an easel with a paint table on its right to the top-right corner of the Criatividade room (furniture tiles 208–211). “pintar” opens `/pintura/`, a pixel art editor: an 18 × 24 portrait grid with a faint grid, press or drag to paint with a 1 × 1, 2 × 2 or 3 × 3 brush, nine colours in a 3 × 3 palette (primaries, secondaries, black, a light gray and white from the project’s palette), eraser, undo, clear and PNG download. The painting in progress shows square for square on the easel, and “pendurar na parede” hangs it in a frame at one of four spots on a gray gallery wall with a beige skirting board under the room’s top wall (furniture tiles 212–217, with a collision rectangle), closes the editor and starts a blank canvas. Paintings last while the map page is open.
- Bate-bola has three levels, picked before each match: fácil, médio and difícil change the computer paddle’s speed and the ball’s speed and acceleration.
- The TV corner can be used from anywhere around it, behind the TV included, not only at the sofa; using it still seats the avatar on the sofa.
- Added `/videogame/`, opened from the TV: a menu of four games in the beta kit style — cobrinha, sequência de cores, bate-bola and quebra-blocos, whose cards fill the screen two by two — each with keyboard and touch controls, a score line, an explanation before playing and a result after. The games are original and drawn on a crisp pixel canvas in brand colours; the snake is one connected tube.
- Added a TV corner to the Sala / Cozinha: a retro TV with a video game on a wooden rack and a blue sofa facing it (furniture tiles 194–204). At the sofa, “jogar videogame” seats the avatar, seen from behind with the backrest over its legs, and opens a “videogame” screen like the laser computer’s, with the games. Closing it stands the avatar up.
- The Copa room is titled “Sala / Cozinha” instead of “Copa / Cozinha”, in the place tag, the “ir para sala” menu and the door titles; its id stays `copa`.
- Fixed the “tomar um café” and “usar o computador” buttons: their icon is again 24 px and centred, and the label stays on one line. The icon rule had lost its selector when the “ir para sala” styles were added.
- Interactive items are marked while the avatar is close enough to use them: the item lightens by 20% (only the machine itself on the coffee counter, outlines kept dark) and a yellow chevron bobs above it. The mark hides away from the item and while its action runs.
- Removed every plaque from the map (the eight room names, “Entrada beta kit” and “Saída”); the Labels layer stays, empty.
- Removed the “mapa geral” button and room title from the top-left corner. A yellow tag at the top centre now shows the room the avatar is in, also in the overview, and “Jardim” anywhere outside the rooms. The “ir para sala” menu's “Mapa Geral” and Escape still return to the overview.
- Opening the laser computer moves focus into the laser bed app, so the X button no longer shows its focus ring after an E press.
- The close button of the laser computer is brand purple with a white X; hover darkens it and keyboard focus draws a white ring inside it.
- The laser bed app has a yellow “limpar” button below the bed, beside “girar 90°”, that takes every piece off the bed at once. It is disabled while the bed is empty.
- The bar below the laser bed is one line aligned with the bed's edges, like the top bar: the bed size at the left, with bold “L” and “A” instead of “largura” and “altura”, and the buttons at the right. The “mesa” heading and the hint text are gone.
- The laser bed app's export bar is one line that spans the drawn bed exactly, from its left edge to its right edge, also inside the laser computer: its side margins are measured from the bed's outer border whenever the window or the bed size changes. The file name field takes the room that is left, so the line fits a narrow bed.
- Turned off the Astro dev toolbar (`devToolbar.enabled: false` in `astro.config.mjs`), which floated over the map and the laser bed controls during `npm run dev`. It never appears in the built site.
- The laser bed app's export bar shows three titled controls, each title above its control and aligned left in the uppercase label style: “baixar” over the format choice, “encaixe” over the fit choice and “nome do arquivo” over the file name, then the “baixar” button. The former “baixar para a laser” heading is gone from view; the group keeps that accessible name.
- The laser bed app offers PDF besides DXF and SVG. A format choice (DXF by default) and one “baixar” button replace the two export buttons. With PDF, the bed is fixed at landscape A4 (297 × 210 mm) and the size fields are hidden; DXF or SVG brings the earlier size back. The PDF is one A4 page with the cut lines at real size, 0.1 mm black strokes, written without a library.
- Redrew the laser cutter's bed: the off-centre rectangle is gone, the bed is light-blue glass with two glints, and its slats are very dark blue (furniture tiles 26, 27, 42 and 43). During a cut, a plywood sheet covers the glass and the drawing is burnt into it; the sheet fades away with the lines.
- The laser duct now reaches both the exhaust fan and the laser cutter: two duct joint tiles (furniture tiles 192 and 193, in a new last row of the tileset) fill the gaps at the ends. The duct (`duct_v`, furniture tile 30) is redrawn as a plain tube: unbroken ink sides, no bands or end caps, a light and a dark stripe for volume, so it reads as one continuous pipe.
- Walking into or out of a room now moves the camera over 1 s instead of 0.4 s, with smootherstep easing and the zoom interpolated on a log scale. The move starts and stops gently, and the zoom no longer rushes at the start.
- Removed the two doormats inside the entrance; the Copa floor continues there.
- Room and place labels use a 12 px font instead of 18 px (14 px for “Saída”), with boxes scaled to match.
- Label text is redrawn at the camera zoom, so it stays sharp when a room frame or manual zoom brings the camera closer. Before, it was drawn once at 1× and shown with enlarged, jagged pixels.
- The video games are played on a white field instead of beige paper. Cobrinha's board is a white and light gray checkerboard instead of beige, and bate-bola's net is light gray.
- The video games' score is now a row of yellow boxes in the beta kit style instead of a line of text: each number sits under its name (pontos, vidas, fase; rodada; maçãs), with an ink border and hard shadow. Bate-bola shows its level in a white box, then “você × computador”.
- Paintings are kept in the browser (`localStorage`): the ones hung on the Criatividade wall come back to their spots when the map opens again, and the editor's picker shows them; a painting left on the easel without hanging comes back on the easel and opens in the editor to continue. Hanging a new painting on an occupied spot replaces it. This is the app's only permanent storage, approved for these paintings alone.
- The E key shown on a station's action button uses the button's own type, Montserrat bold in capitals, since the label font draws its E as an epsilon now that the fonts load.
- The zoom into and out of a room is smoother: it lasts 1.4 s instead of 1 s, and the view grows or shrinks around one still point of the map instead of swinging sideways while it zooms.
- On a short screen (height up to 480 px), the laser computer dialog gets the thin bar of the other station dialogs, and the laser bed moves its controls under the pieces (two columns of smaller cards) so the bed takes the whole right side; everything is smaller.
- Moved the brand fonts from `public/assets/fonts/` to `src/assets/fonts/` and referenced them with relative URLs, so the dev server finds them under `/betakit-instrucional` too (they returned 404 there; the build was already right).
- On a short screen (height up to 480 px), the videogame menu puts each icon left of its name, so the cards no longer overflow. Inside a game, voltar, title, smaller scoreboard boxes and hint stack on the left and the game fills the height on the right, scaled to fit exactly when whole steps would leave it small; the videogame dialog gets the easel's thin bar.
- On a short screen (height up to 480 px), the easel dialog has a thinner bar and the editor fits without scrolling: smaller buttons, brushes and swatches (colours in two rows), and the download and hang buttons beside the canvas, which takes the full height.
- On a phone-sized screen (shorter side up to 500 px), rooms open at their own closer zoom, the same in every room, about nine tiles tall, centred on the avatar, and the camera follows it through the room. The garden uses the same zoom and follow, and walking through a door neither zooms nor moves the camera: it keeps following the avatar, which sits two tiles below the middle of the screen so more of the map above it shows. “Mapa Geral” still shows the whole map. Larger screens keep the whole-room frame and the fitted garden.
- “pendurar na parede” now shows the gallery wall as it looks on the map, drawn from the map's own tiles, with the paintings already hung in their frames; an empty spot shows its nail and a dashed white outline. Clicking a spot, or choosing it with the keyboard, hangs the painting there; the spot under the mouse is outlined in yellow. The frame and spot positions now come from one shared file used by the map and the picker.
- Near the easel, the whole easel lightens again, legs and frame included, with the yellow chevron above it. The highlight now copies every row of an item's tiles; before, it took only the top row, so the easel's legs never lightened.
- The easel's canvas on the map is always white; it shows only a painting in progress that has not been hung, instead of the sketch in its tile art.
- In the painting editor, the squares the brush or eraser would paint under the mouse are shaded with a transparent gray, the size of the chosen brush. It leaves with the mouse, touch shows none, and the shade is never part of the painting.
- Drinking a coffee no longer shows a small tag above the avatar. A big pixel art cup (32 × 32 pixels, shown at 8×) appears on a paper-coloured card in the middle of the screen for 3.2 s: it steams, tilts to drink while the coffee runs out from the top down, toward the rim, then stands up empty. The card has an ink border and hard shadow, and the map stays visible around it. Reduced motion shows the full cup, then the empty one, with no movement.
- Saving a file (DXF, SVG or PDF) on the laser computer now plays the cut: the computer screen closes, a red laser point traces the saved cut lines at scale on the laser cutter's bed for 6 s and leaves them burnt in, the exhaust fan outside turns and grey smoke drifts out of it; then the lines fade. Reopening the computer shows the same arrangement of pieces. Reduced motion shows the finished lines for 2.5 s without the beam, fan or smoke. The laser bed app sends the cut to the map with a `betakit:laser-cut` message (`src/laser/cutMessage.ts`), which the map accepts only from the computer's own iframe.
- The laser computer can be used from any side of its desk, not only from the front: up to one tile beside it or behind it. The whole desk, monitor and paper halves, is the station, and a tap from afar walks the avatar to the nearest side. The coffee machine, against the Copa wall, keeps front-only use.

## Unreleased — Coffee machine, laser computer and laser bed app

- Added a coffee machine to the Copa counter, beside the sink, in place of the jars. New furniture tiles: 189 is the machine and 190 is the mug segment without the first jar's edge. Every other tile is unchanged.
- At the machine, a “tomar um café” button or the E key shows a steaming white cup on a brand-yellow tag above the avatar for 3 seconds. Inside the room, a tap on the machine walks the avatar there and drinks on arrival.
- Added a desk computer to the laser room, left of the workbench, with its own collision rectangle. Furniture tile 191 (`laser_computer`) is its monitor half, which identifies this computer.
- At the laser computer, a “usar o computador” button, the E key or a tap on the monitor opens “computador do laser”: a modal over the map that runs the laser bed app. The avatar waits while it is open.
- Added `/laser-bed/`. Each card shows a piece shape, drawn at a common scale, and a + button that adds another copy to the bed. Pieces can be dragged, moved with the arrow keys and turned 90°. Dragging a piece off the bed or pressing Delete removes it. Overlapping pieces and pieces off the bed are flagged. Export is DXF R12 or SVG, in millimetres, under the name typed in the “nome do arquivo” field.
- Added `npm run prepare-laser`, which builds `public/laser/pieces.json` from the DXF files before dev and build.
- Added the extra bolachas from `design/laser/bolachas extras.dxf`: quadrado, círculo and triângulo, 80 mm each. The script now reads every DXF in `design/laser/` and accepts Illustrator's periodic-flagged circles. It keeps slot-mouth slivers with their piece and names shapes by their outline (régua, quadrado, círculo, triângulo). The default export name is `mesa-de-corte`.
- Purple now marks interactive objects only: the coffee machine and the laser computer, whose screen is purple. In 51 furniture tiles and 3 architecture tiles (garden flowers and the Criatividade and Pedagogia floors), purple became brand blue and lilac became light blue of the same lightness. The Copa and Pedagogia computers keep a blue screen, with a yellow title bar.
- Moved the shared logic for furniture used from the front (stand there, press, act) to `src/map/station.ts`. The coffee machine now uses it.
- Redrew the desk computer so that it reads as a computer: a front-facing monitor that rises above a shallower desk, a keyboard with three rows of keys and a space bar, and a mouse. The desk's top edge moved from row 3 to row 7 of its tiles. This changes tile 76 (Copa and Pedagogia), tile 191 (laser) and the desk's right half, tile 77, whose sheet of paper moves down with the edge. All three desk computers use the new drawing.

## Unreleased — Documentation maintenance

- Consolidated onboarding, asset maintenance, operations, validation and release handover documentation for the 0.5.6 spatial milestone.
- Corrected stale descriptions of implemented navigation. No application code, artwork, dependencies or version changes.

## 0.5.6 — Spatial experience refinement

- Restored keyboard walking after a pointer uses the camera controls, without removing those controls from the tab order.
- Kept a blocked tap on the avatar’s side of a wall when a straight path to that side exists.

## 0.5.5 — Tap to walk

- Added destination walking from a click or a single-finger tap, around the existing collision rectangles.
- Kept direct room entry in the overview, and kept keyboard movement as the override.

## 0.5.4 — Room entry and camera framing

- Framed indoor rooms from the Room Zones layer, including the Copa / Cozinha polygon, while walking.
- Added direct room entry from a click or tap, and a return to the overview that keeps the avatar in place.

## 0.5.3 — Avatar movement and collisions

- Placed the participant's avatar in the makerspace at the default spawn.
- Added keyboard walking, foot collisions, and camera following while zoomed in.

## 0.5.2 — Avatar customization

- Added the participant avatar editor at `/avatar/`, between the cover and the makerspace.
- Stored the chosen option identifiers in a versioned session record for the next phase.

## 0.5.1 — Orientation notice artwork

- Replaced the portrait makerspace notice with the supplied phone, arrow, and avatar animation.
- Kept the landscape return path and the existing map interaction block.

## 0.5.0 — Avatar composition engine

- Prepared the supplied avatar sprites for the browser without changing the source artwork.
- Composed and recoloured avatars from the manifest and palette contract.
- Added a technical preview at `/avatar-preview/` for directions, idle, and the walking cycle.

## 0.4.1 — Landscape makerspace and terminology

- Asked portrait visitors on `/map/` to rotate the device, without recreating the map.
- Renamed the cover action to “entrar no makerspace”.
- Recorded the official names for the physical kit, the instructional book, the makerspace, the avatar, and the participante.

## 0.4.0 — Camera, viewport and zoom

- Separated the browser viewport from the makerspace world and fitted the whole map on entry.
- Added wheel, pinch, and drag navigation, plus zoom-in, zoom-out, and fit controls.
- Kept the minimum zoom at the fitted view and the maximum at four times that zoom.

## 0.3.1 — Deployment and map frame

- Published the static site with GitHub Actions to https://linalopes.github.io/betakit-instrucional/.
- Served local and production URLs from the Astro base path `/betakit-instrucional`.
- Painted the viewport around the fitted makerspace map with the brand purple token.

## 0.3.0 — Entry Cover

- Turned `/` into the instructional cover: wordmark, title, tagline, and one action.
- Linked “entrar no ateliê” to the spatial preview at `/map/`.

## 0.2.0 — Existing Tiled Map Integration

- Prepared the supplied `makerspace.tmj` for Phaser 4.2.1 by embedding its external tilesets at build time.
- Rendered the map at `/map/`, fitting it to the viewport and omitting technical object overlays.
- Kept the editable Tiled files in `design/tiled/production/` separate from generated `public/maps/` assets.

## 0.1.0 — Project Foundation

- Selected Node.js 26.14.0 LTS and npm as the development environment.
- Installed Astro 7.4.13 with static output, the official Svelte integration, TypeScript in strict mode, and Phaser 4.2.1.
- Created the initial repository structure, including `design/tiled/production/` for the existing Tiled project.
- Translated Manual de Identidade Visual V1 into centralized CSS tokens and technical documentation.
- Self-hosted Virgil, Montserrat, and Montserrat Alternates under the SIL Open Font License.
- Added the minimal Astro entry point used to verify the static build.
