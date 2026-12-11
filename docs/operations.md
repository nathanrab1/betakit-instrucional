# Development and deployment

## Local development

Use the Node version in .nvmrc and npm ci. Run npm run dev and open the URL printed by Astro, normally http://localhost:4321/betakit-instrucional/. Run npm run check and npm run build before committing. npm run preview serves dist/ for production-like checks. Judge speed there, not on the dev server: on 2026-12-11 the map page fetched about 24 MB in 84 requests from npm run dev (unbundled, unminified modules) and about 0.5 MB in 37 from the build.

The configured package engine minimum is >=22.23.4; the pinned development version is 26.14.0. These are repository settings, not a claim about external Node release support. Read package.json and package-lock.json for dependencies.

## Deployment

.github/workflows/deploy.yml runs on pushes to main and workflow_dispatch. It checks out the repository, uses .nvmrc, runs npm ci, npm run check and npm run build, uploads dist/ and deploys via GitHub Pages. GitHub Pages source is GitHub Actions.

Production: https://linalopes.github.io/betakit-instrucional/

Astro site is https://linalopes.github.io and base is /betakit-instrucional. Use src/lib/publicUrl.ts for base-aware public URLs; resolve map and avatar asset references relative to their manifest URLs. Do not add root-relative runtime asset URLs that bypass the base. Editable sources and review boards must not be copied to dist.

After a release, check both build and deploy jobs, open the published routes, and inspect asset requests for 404s. Record the actual commit and workflow link. A 200 response alone does not prove interactive behavior.

## Troubleshooting

| Symptom | First checks |
|---|---|
| Map missing after an edit | Run prepare-map; inspect referenced TSJ/PNG and dimensions; check browser requests. |
| Avatar missing or wrong | Run prepare-avatars; inspect manifest/palette; open technical preview; check session record and console. |
| Laser pieces missing | Run prepare-laser and read its message; every DXF in design/laser/ needs closed cubic SPLINE outlines; open /laser-bed/ and check the console. |
| 3D printer pieces missing | Run prepare-print3d and read its message; every file in design/impressao3d/pecas/ must be a binary or ASCII STL; open /impressora-3d/ and check the console. |
| 3D bed blank | The browser has no WebGL: the app says so, and pieces can still be added and downloaded. Headless Chrome needs `--use-angle=swiftshader --enable-unsafe-swiftshader`. |
| Keyboard stops after zoom | Verify pointer focus handoff to map; keyboard-activated controls deliberately retain focus. |
| Room fails to enter | Verify room id, matching spawn, footprint clearance and room bounds. |
| Tap is rejected | Check collision geometry and destination radius; do not bypass collision checks. |
| Map hidden in portrait | Intended behavior; rotate to landscape. Cover and avatar editor support portrait. |
| Build works but Pages assets fail | Verify base path, manifest-relative URLs and workflow artifact. |

The existing Phaser bundle size warning and Node 20 Actions annotation were reported as non-blocking at the baseline. Investigate if future builds fail; do not upgrade dependencies solely to remove a warning.

## Recovery

Keep changes reviewable. If a release regresses, identify the known-good commit, preserve unrelated local edits and use a reviewed revert of the offending commit followed by the existing build/deploy workflow. Do not force-push main or overwrite uncommitted source assets. The 0.5.6 baseline is in handover.md.
