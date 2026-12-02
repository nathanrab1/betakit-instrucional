# Roadmap

The table is the approved sequence. Each phase receives its own implementation prompt. The project owner reviews and approves a phase before the next one begins. Do not start a later phase from this document alone.

| Phase | Name |
|---|---|
| 01 | Project Foundation |
| 02 | Existing Tiled Map Integration |
| 03 | Entry Cover |
| 03A | Deployment & Visual Continuity |
| 04 | Camera, Viewport & Zoom |
| 04A | Landscape Experience & Terminology |
| 04B | Orientation Visual Refinement |
| 05A | Avatar Asset Package |
| 05B | Avatar Composition Engine |
| 05C | Avatar Customization Interface |
| 05D | Avatar Movement & Collisions |
| 05E | Room Entry & Camera Framing |
| 05F | Mobile Tap-to-Move |
| 05G | Spatial Experience Refinement |

Later work stays provisional and is not part of the approved sequence: application interface, Markdown editorial architecture, spatial objects and content interactions, personal workspace and local persistence, learning progress and badges, interactive workbenches, and offline access.

Phase 01 establishes the development environment, Astro, Svelte, TypeScript, the Phaser dependency, the repository, the brand tokens, and this documentation. The existing Tiled project lives in `design/tiled/production/`. Phase 02 renders it. Phase 03 is the entry cover. Phase 03A publishes the static site. Phase 04 adds camera navigation. Phase 04A asks for landscape on the makerspace route and aligns the product names. Phase 04B replaces the portrait notice artwork. The landscape rule belongs to that spatial route, not automatically to future editorial pages. Phase 05A supplies the avatar artwork. Phase 05B composes and recolours it in `/avatar-preview/`. Phase 05C is the participant editor at `/avatar/` and stores the chosen options. Phase 05D places that avatar in the makerspace and walks it against the map collisions. Phase 05E frames indoor rooms from the map metadata and returns to the overview. Phase 05F lets the participant click or tap a destination and walks the avatar around the existing collisions. Phase 05G returns keyboard walking after a pointer uses the camera controls, and keeps a blocked tap on the avatar’s side of a wall when a straight path exists there. This closes the initial spatial infrastructure. Educational content, editorial architecture, object interactions, permanent persistence, badges, and interactive workbenches need a separate product design discussion and explicit approval.

## Milestone status — 2026-12-01

All 14 listed phases (01–05G) are complete at application version 0.5.6. The release baseline is recorded in [handover](handover.md). Documentation consolidation is maintenance, not a new product phase. The next product phase is not approved yet; editorial and pedagogical architecture must be discussed before implementation. Known limitations are not automatically new scope.

## Unreleased additions — 2026-12-02

At the owner's request, outside the numbered phases: a coffee machine in the Copa and a computer in the laser room, both usable from the map; the laser bed app at `/laser-bed/`, which builds a cutting layout from the DXF pieces in `design/laser/`; and a colour rule that keeps purple for interactive objects. They are recorded in the [changelog](../CHANGELOG.md) and described in [architecture](architecture.md). They do not approve the editorial or interaction phases above.
