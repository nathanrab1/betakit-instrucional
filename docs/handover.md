# Spatial milestone handover

Date: 2026-12-01. Application version 0.5.6. Release commit [d1fc500](https://github.com/linalopes/betakit-instrucional/commit/d1fc50077ca267a8dbfbf2ef48fb1acfb11e75a9). [Successful release workflow](https://github.com/linalopes/betakit-instrucional/actions/runs/46717172068).

All 14 approved foundation/spatial phases are implemented. This is a stable development baseline, not a claim that all edge cases have been eliminated.

## Delivered

Static Astro/Svelte shell and GitHub Pages; brand tokens and entry cover; Tiled runtime pipeline; viewport/camera controls; landscape notice; modular avatar asset preparation, composition and participant editor; session handoff; keyboard movement and collisions; room framing and direct entry; A* destination movement; final pointer focus and blocked-tap refinement.

## Decisions and invariants

- Single-user, static-first; no backend, accounts or multiplayer.
- Physical kit and digital makerspace complement one another; content must encourage physical experimentation.
- Source artwork, editorial production and software remain independent.
- Tiled and avatar manifests are machine-readable source contracts; runtime outputs are generated.
- Avatar session schema v1 stores option identifiers only. The one permanent storage is the paintings: the four hung on the Criatividade wall and the one in progress on the easel, kept in `localStorage` with the owner's approval for them alone (`src/painting/paintingStore.ts`); any other persistence still needs approval.
- World position is the foot anchor; one shared collision integrator for keyboard and destination walking.
- Overview and room-focused camera state are distinct from physical room membership.
- Touch uses direct room selection and destination walking, not a joystick.
- Future phases require explicit approval; no new dependencies by default.

## Open issues and decisions

| Item | Status |
|---|---|
| Furniture occlusion | Only Foreground covers the avatar. Owner-approved Tiled artwork refinement required. |
| Local Tiled changes | Reported unstaged during 05G; not visible in remote repository. Preserve and review separately. |
| Legacy entrance terminology | Committed plaque needs owner correction; inspect legacy orientation interaction wording. |
| Blocked taps | Closest clear sample may still be on far side if no nearby straight route exists; alternative reachable candidates not exhaustively searched. |
| Navigation resolution | 8 px grid and 4 px blocked-point sampling can miss narrow gaps; no measured need for a redesign. |
| Mobile regression | Owner iPhone experience satisfactory before final correction; post-05G physical and pinch regression pending. |
| Licensing | Avatar assets all rights reserved pending owner choice; no project-wide license found in repository. |
| Brand masters | Official logo files/manual PDF not in repository; current tokens and typographic treatment remain. |
| CI warnings | Existing bundle size and Node 20 Actions warnings reported non-blocking. |

## Next product discussion

Educational information architecture, object interactions, editorial interface and Markdown content, non-spatial access, personal workspace, persistence, progress/badges and interactive workbenches remain unimplemented. Their sequence and requirements are not approved. Do not infer editorial routes or schemas from existing Tiled content placeholders.

See [roadmap](roadmap.md), [vision](vision.md), [validation](validation.md) and [asset maintenance](asset-maintenance.md).
