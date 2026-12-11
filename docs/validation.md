# Validation and regression checklist

This document records evidence and a repeatable manual checklist; it is not a claim of a new test run.

## Evidence at the 0.5.6 milestone

- Asset delivery: avatar report 23/23; Tiled delivery report preserved in its package.
- Phase 05F: reported Node arm64 Mac grid build 2.9 ms; straight routes 0.01–0.07 ms; representative obstacle routes 0.8–2.9 ms; long route 15 ms. Grid 256×192, 32,922 walkable and 16,230 blocked cells. Algorithm checks are not phone performance measurements.
- Phase 05G: reported reproduction and correction of pointer focus regression; 152 checked wall samples corrected where a straight nearby path exists. npm run check and npm run build passed according to implementation report.
- CI: [05G workflow](https://github.com/linalopes/betakit-instrucional/actions/runs/46717172068), build and deploy verified successful.
- Owner desktop testing: avatar creation, keyboard, destination movement, rooms and transitions tested; focus problem reported and subsequently corrected in simulated browser checks.
- Owner physical iPhone testing before 05G correction: no significant mobile issues reported. Individual scenarios were not separately recorded. Physical testing and dedicated pinch tests were not repeated after 05G.

## Evidence for the unreleased additions — 2026-12-02

Local checks on macOS with Node 25.2.1. There is no commit or CI run yet.

- `npm run check` reported 0 errors, warnings and hints, and `npm run build` completed. `prepare-laser` reported 6 shapes from 2 DXF files.
- Headless Chrome (Playwright's chrome-headless-shell 1223, driven over CDP) at viewports of 1280×800 for the map and 1100×660 for `/laser-bed/`. Mouse and keyboard input was simulated.
  - Coffee machine: a tap walked the avatar to the machine, and the cup showed on arrival. The button appeared after the cup faded. E showed the cup again, and walking away hid the button.
  - Laser computer: a tap on the monitor walked the avatar to the front, and the window opened with the app. Arrow keys did not move the avatar while it was open. X closed it and the button appeared. E reopened it with the pieces still on the bed. Escape closed it and kept the room frame.
  - Laser bed app: + added copies. Overlap was flagged and export disabled. Delete and dragging off the bed removed pieces, and dragging within the bed kept them. R turned a piece, and the file name field cleaned four test names.
  - Exports: the SVG and DXF files were parsed and drawn side by side. Both matched the layout, with unique path ids and closed polylines.
  - Map colours: a pixel scan of both tilesets found purple only in tiles 189 (coffee machine) and 191 (laser computer screen). Screenshots of the overview and of the Copa, laser and Pedagogia rooms were checked.
- Not tested: physical devices (touch, pinch, iPhone); screen readers; exported files in laser software or on a laser cutter; deployment of these additions to GitHub Pages.

## Evidence for the Impressão 3D room — 2026-12-11

Local checks on macOS with Node 25.2.1, before the commit that adds them.

- `npm run check` reported 0 errors, warnings and hints. `prepare-print3d` reported 2 STL pieces (Conector motor grande, 30 × 30 × 11 mm, 3350 triangles; Conector motor n20, 16.5 × 16.5 × 11.2 mm, 2782 triangles). `prepare-map` ran after each map change.
- Every tileset change was compared pixel by pixel with the file before it: no pixel changed outside the new or repainted tiles (furniture 306–314, architecture 10).
- Headless Chrome (chrome-headless-shell 1223 over CDP, with SwiftShader WebGL) at 1280×800, mouse and keyboard simulated.
  - Printer and computer: the desk and the printer's table stop the avatar; the room's spawn lies outside every collision; “usar o computador” and E open “computador da impressora 3D”; closing it lets the avatar walk; the laser computer still says “usar o computador” and opens the laser bed.
  - `/impressora-3d/`: + adds copies from the centre outward (65 copies of the n20 fit); − and limpar remove; drag turns and leans the view; the wheel zooms toward the pointer without scrolling the page; + and − over the view disable at zoom 8 and 1; no console errors.
  - Download inside the map: the STL with 3 n20 copies had 8,346 triangles, inside the bed and centred; the dialog closed and the printer played the print, captured at eight moments (head down to the bed, layers rising, head back up, fade).

## Checklist for future spatial releases

- [ ] npm run check and npm run build; verify both GitHub Actions jobs after release.
- [ ] Cover → avatar editor → map; verify saved configuration and default fallback on fresh session.
- [ ] Skin/hair/clothing swatches, bald and overalls hidden selections, glasses, rotate, randomize and walking preview.
- [ ] Technical preview, native pixel rendering, spawn facing and foot anchor.
- [ ] WASD/arrows, diagonal normalization, key release, collision sliding, doorway and world bounds.
- [ ] Sewing bench: near it “bordar” and E open “máquina de costura”; a tap sews, a tap on the same thread unpicks, a drag sews or unpicks many, arrows and Space sew; the embroidery comes back after a reload; closing lets the avatar walk.
- [ ] Mannequin: “vestir no manequim” is disabled with nothing stitched; the card previews the knit in each colour; “vestir” closes the screen and the knit shows on the mannequin, and again after a reload; the avatar walking above the mannequin, or standing above the sewing bench, passes behind it; between the easel and the sewing bench only one marker shows.
- [ ] Marble pegboard: in the Sala / Cozinha, under the cork board, without side feet; the laser room's corner is empty; it blocks the way, lights up with the marker when near, and between it and the cork board only one marker shows; a row stays free to walk between them. “montar engenhoca” opens the builder with two rails and a cup; taps on holes make nothing until “rampa” is picked, then two taps make one ramp in the chosen colour and “rampa” lets go; a picked ramp is repainted from the swatches, and the map shows the colours; a piece dragged from the box holds on a hole, turns both ways and is taken away by “tirar” or by dragging it off the board; a rail is picked and taken away; the run is back after a reload; on a phone held sideways the bar and the box stand in a column on the left and the board fills the right from top to bottom. “soltar bolinha” drops the marble that waits on the board's top edge, outside it (dragged left and right); on the first run it reaches the cup in about 4 s; it passes the funnel, plays the xylophone's notes and rings the bell; “parar” stops it; the tag shows the time and the ending. After closing, the map's pegboard shows the run as built, its pieces turned, and again after a reload.
- [ ] Cork board: near it, “deixar recado” opens the notes with the welcome note; a new note is pinned in its colour, each post-it as small as its text allows and no word split, also on a phone, a dragged one moves and stays on top (the arrow keys move a focused one), a tapped one changes or is taken off, the board fills at ten; after closing, the board on the map shows the post-its where they were left, and again after a reload; the avatar walking above the board passes behind it, and its legs block the way.
- [ ] Sala / Cozinha: the floor is plain lavender; the avatar walking above the round table passes behind it, and the table and its four stools block the way.
- [ ] Opening view: the map opens on the whole house; a click on a room enters it directly; the avatar's first step brings the view in slowly (3 s) to the garden view following the avatar, also when it walks straight through the entrance; after “Mapa Geral” walking keeps the fitted view.
- [ ] Click/tap routes around furniture, blocked destination, route replacement, keyboard override and avatar-tap cancellation.
- [ ] Overview direct entry, walking room entry/exit, Copa polygon, all eight spawns, garden overview.
- [ ] Map overview return preserves position; same room does not immediately refocus.
- [ ] Wheel, drag, pinch, zoom buttons; no unintended destination from gestures.
- [ ] Smooth room zoom: at 1280 × 800, walking into a room and back out to the garden zooms in and out over 1.4 s, starting and stopping gently, the view growing or shrinking around one still point without swinging sideways.
- [ ] Short-screen laser bed: at 650 × 344 CSS px, “computador do laser” has the thin bar; the left column shows the title, the six cards in two columns, the status, the export controls, the bed size on one line with “mm”, and girar and limpar, scrolling to reach the last ones; the bed fills the right side and + adds pieces to it; at 1280 × 800 the laser bed looks as before.
- [ ] Short-screen game menu: at 586 × 226 and 603 × 257 CSS px (the videogame dialog on 650 × 344 and 667 × 375 screens), the four cards show their icon left of the name, all inside the cards; at 1094 × 666 the icon is above the name as before.
- [ ] Short-screen games: in the videogame dialog at 650 × 344 and 667 × 375 CSS px, the bar is thin like the easel's; each game shows “voltar”, the title, the scoreboard and the hint in a left column, nothing overlapping (bate-bola has the most boxes), and the game fills the right side from top to bottom; at 1280 × 800 the games look as before.
- [ ] Short-screen easel: at 650 × 344 and 667 × 375 CSS px, the “cavalete” dialog has a thin bar, the brushes, nine colours, borracha, desfazer, limpar, baixar and pendurar na parede are all visible without scrolling, and the canvas takes the full height; at 1280 × 800 the editor looks as before.
- [ ] Phone-sized room view: at 667 × 375 CSS px, every room opens at the same closer zoom (about nine tiles tall) centred on the avatar, and the camera follows it through the room; the avatar sits two tiles below the middle of the screen; walking through a door, in or out, keeps the zoom and that place with no camera move; the garden, at the end of the opening move in, after leaving a room and from “Jardim” in the menu, uses the same zoom and follow, while “Mapa Geral” fits the whole map; at 1280 × 800 a room is still framed whole and the garden shows the whole map.
- [ ] Pointer focus handoff after camera controls; keyboard controls remain tabbable. Buttons, links and pickers show no focus ring anywhere (`src/styles/global.css`, by the owner's choice); text fields keep theirs.
- [ ] Portrait blocks movement; landscape restores one canvas and current spatial state.
- [ ] Blur/hidden document cancels movement; reduced motion; no stale route after resume.
- [ ] Verify desktop browser and physical iPhone landscape, including pinch and orientation.
- [ ] Verify production base-path asset requests and review known limitations.
- [ ] Place tag: no plaques on the map; the top-centre tag names the room the avatar is in, in the overview too, and says “Jardim” anywhere outside the rooms; no “mapa geral” button at the top.
- [ ] “ir para sala”: the list opens upward, yellow, with “Mapa Geral”, the eight rooms in map order and “Jardim”; a room shows it directly with the avatar at its spawn; “Jardim” puts the avatar at the garden entrance with the overview and the tag says “Jardim”; “Mapa Geral” fits the map; Escape and a press outside close the list.
- [ ] TV corner: anywhere around the TV and the sofa, behind the TV included, “jogar videogame” and E seat the avatar behind the backrest and open “videogame”; X and Escape stand it up below the sofa and it walks again; the TV shows the marker when near.
- [ ] Easel: around it, “pintar” and E open “cavalete”; the 18 × 24 grid shows a faint grid; a press paints and a drag paints a line, with 1 × 1, 2 × 2 and 3 × 3 brushes; under the mouse, the squares the brush would paint show a transparent gray of the brush's size, which leaves with the mouse and is not in the download; the nine colours, borracha, desfazer and limpar work; the painting shows square for square on the easel after closing; “baixar” saves a PNG without the grid; “pendurar na parede” shows the gallery wall as on the map, with the hung paintings in their frames and the empty spots dashed, the spot under the mouse or focus outlined in yellow; hangs the painting in a frame on the gray gallery wall, closes the editor and starts a blank canvas; the easel's canvas on the map is white unless a painting is in progress; after a reload the hung paintings are back on their spots and the picker shows them, a new one on an occupied spot replaces it, and a painting left on the easel without hanging shows on it and opens in the editor to continue; after hanging or limpar the easel is white again, also after a reload; the avatar cannot walk onto the gallery wall.
- [ ] `/videogame/`: the four game cards fill the screen; each opens with its explanation, starts with “jogar”, Space or Enter, plays with keys and touch, shows its score in yellow boxes with the name above each number (bate-bola: a white “nível” box, then você × computador), ends with a result and “jogar de novo” (bate-bola offers fácil, médio and difícil instead); “voltar” and Escape return to the menu.
- [ ] Station highlight: near the coffee machine, the laser computer, the TV or the easel (its legs and frame too), the item lightens and a yellow chevron bobs above it; it hides away from them and while coffee is drunk or the computer is open; reduced motion stops the bob.
- [ ] Copa coffee machine: “tomar um café” appears in front of it; the button and E show a big pixel cup on a paper card in the middle of the screen for about 3.2 s (steam, tilt, coffee runs out, empty cup) and the map stays visible around the card; a tap walks the avatar there and drinks; reduced motion shows the full cup, then the empty one, with no movement.
- [ ] Laser computer focus: opening it with E or the button puts focus in the laser bed app; the X shows no focus ring.
- [ ] Laser computer: “usar o computador” appears on every side of the desk (front, back, left, right); the button, E and a tap open “computador do laser”, and a tap from afar walks the avatar to the nearest side first; the avatar stays still while it is open; X and Escape close it; the bed keeps its pieces while the map page stays open.
- [ ] Laser cut: with pieces on the bed, DXF or SVG in the laser computer downloads the file, closes the computer, and the laser cutter traces the cut for about 6 s while the fan turns and smoke drifts out; the lines then fade; reopening the computer shows the same pieces; reduced motion shows only the finished lines.
- [ ] `/laser-bed/` bottom bar: one line spanning the bed, bold L and A with the size fields at the left (or the A4 text with PDF), girar 90° and the yellow limpar at the right.
- [ ] `/laser-bed/` limpar: disabled on an empty bed; with pieces, one press empties the bed and clears the selection.
- [ ] `/laser-bed/` export bar: one line (baixar, encaixe, nome do arquivo, button) spanning the drawn bed from edge to edge, on the page and inside the laser computer, also after a window resize, a new bed size and PDF.
- [ ] `/laser-bed/` fit: normal is chosen first; apertado and solto make slots and holes 0.2 mm narrower or wider in the file, about the same centres, with the outline unchanged; the file name ends in `-apertado` or `-solto`; open a fitted file in the laser software and measure one slot (2.8, 3.0 or 3.2 mm for the current pieces).
- [ ] `/laser-bed/` formats: DXF is chosen first; PDF fixes the bed at A4 landscape (297 × 210 mm) and hides the size fields; DXF or SVG brings the earlier size back; the PDF opens at A4 with the cut lines at real size.
- [ ] `/laser-bed/`: one card per shape in design/laser/; + adds copies; drag, arrow keys and R work; Delete and dragging off the bed remove a piece; overlap and off-bed warnings disable export; the file name field names both downloads.
- [ ] Open an exported DXF and SVG in the laser software at real size (mm) before cutting.
- [ ] Impressão 3D computer: “usar o computador” appears on every side of the desk; E opens the 3D printer app; X or Escape closes it and the avatar walks again.
- [ ] `/impressora-3d/`: one card per STL in design/impressao3d/pecas/, thumbnails at one scale; + adds from the centre outward and says when a piece no longer fits; −, limpar, the arrow buttons, vista inicial, drag, arrow keys, wheel and the zoom buttons work.
- [ ] 3D print: “baixar STL” inside the map downloads the file, closes the computer, and the printer's head goes down, prints the pieces layer by layer and goes back up; the pieces fade after. Open the STL in the slicer before printing.
- [ ] Map colours: purple appears only on interactive objects.

Record commit, date, device/browser, viewport, input method, expected/observed outcome and failure reproduction. Mark untested scenarios explicitly. Do not treat viewport simulation as physical-device testing.
