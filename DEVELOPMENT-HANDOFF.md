# NEON DISTRICT — DEVELOPMENT HANDOFF

Updated: 2026-11-28
Repository: https://github.com/Orange-Fooox/NEON-DISTRICT
Branch: main
Local working directory: C:\NEON-DISTRICT

## Session and computer state

- The attached Windows development PC is reachable through Remote Desktop Commander.
- A Keep Awake background process is running (PID recorded in %LOCALAPPDATA%\NEON-DISTRICT\KeepAwake\keep-awake.pid).
- It blocks automatic Windows system sleep while allowing the display to turn off.
- Log: %LOCALAPPDATA%\NEON-DISTRICT\KeepAwake\keep-awake.log.
- Stop it with tools\keep-awake-stop.bat; check it with tools\keep-awake-status.bat.
- Do not claim that this process can launch another ChatGPT chat or continue AI development after the current chat context ends. It only keeps Windows awake. A new chat must be opened by the user, then read this handoff and resume.

## Repository synchronization

- Local clone was previously stale at commit a2f9b37 and package version 0.1.0.
- It was safely fast-forwarded to origin/main commit f56abc7 (remote version was 0.35.0).
- Local changes now align package.json, index.html, README and asset validator to 0.36.0, matching the runtime marker in src/main.js.
- The following checks passed locally:
  - node --check src/main.js
  - node tools/validate-assets.mjs
- The changes to version alignment and the keep-awake/handoff files may still be uncommitted. Check git status before changing anything.
- Current branch must remain main.

## Last visual defect and current attempted fix

User screenshot showed:
- Imported building geometry rendered as scattered points / repeated loose facade elements.
- Very soft/blurry image.
- Extreme white clipping and HDRI/light overexposure.

Likely cause confirmed in code:
- Poly Haven modular_urban_apartments_facade is a modular asset kit containing loose sample meshes laid out beside the primary assembled structure.
- Earlier code treated the whole kit as a single complete floor and stacked it vertically up to five times, multiplying loose sample panels and windows.
- This was a real code bug, not merely a GPU/post-processing issue.

Current src/main.js attempt:
- normalizeCityAsset(gltf,key) clusters mesh world-space bounds by proximity (gap < 2.35), ranks connected components by triangle count, and keeps the dominant group for facade/factory assets.
- It logs cluster counts, mesh counts and selected bounds.
- hydrateCityBuilding adds one complete imported module only; the old level stacking loop was removed.
- CITY_RADIUS lowered to 2 to reduce distant geometry and sub-pixel flicker.
- Tone mapping exposure reduced to .68, bloom reduced to .045, HDRI background intensity .34, environment intensity .72, fill and street lights reduced.
- These changes have passed syntax/static checks but have NOT yet been visually verified in an actual browser after assets were installed. Do not report the graphics as fixed until an actual screenshot proves it.

## Current asset state on Windows PC

At last inspection, C:\NEON-DISTRICT\assets contained only:
- player-car.glb
- police-car.glb
- silver-sedan.glb
- black-suv.glb
- hansaplatz_1k.hdr

The imported city assets and scanned PBR texture files had not yet been downloaded into this local clone. The project includes tools\install-assets.ps1, which downloads:
- Poly Haven modular residential and factory facade GLTF assets.
- Poly Haven street lamp and hydrant GLTF assets.
- Poly Haven 4K night HDRI.
- ambientCG scanned Asphalt033 and Concrete049 PBR maps.
- CC0 soundtrack if missing.

Run it from the project root:
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\install-assets.ps1

Check all results and files before testing. The installer requires internet access and intentionally exits with an error when required architecture or scanned PBR maps cannot be installed. Do not silently replace them with Canvas/procedural facades.

## Browser test assets

- test-browser.cjs exists locally and uses Puppeteer installed in the user's npm cache.
- It opens http://127.0.0.1:8000, waits for loading, starts the race, drives, drifts, calls police, checks window.NEON_DEBUG, collects page errors and saves preview.png.
- Inspect this script before use; it contains an absolute Puppeteer path tied to this Windows profile and may need updating if the profile changes.
- Start server from C:\NEON-DISTRICT using start.bat; confirm port 8000 is serving this folder.
- Then run node .\test-browser.cjs and inspect preview.png (not just the console summary).
- Capture browser console warnings and failed network requests for missing glTF dependencies / PBR textures.
- Check window.NEON_DEBUG() and the new log Modular building kit selection: for selected cluster dimensions and mesh/triangle ratios.

## Next required tasks (in order)

1. Check git status, current branch, package.json version and remote origin/main before editing.
2. Run tools\dev-resume.ps1 if available to fetch and fast-forward clean worktrees; never overwrite uncommitted edits.
3. Download and verify required imported assets using tools\install-assets.ps1.
4. Run the actual Puppeteer browser test and inspect screenshot + page console + network failures.
5. If the building kit cluster extraction still picks the wrong group, inspect the GLTF node hierarchy and mesh bounds individually; do not tune the cluster threshold blindly. Prefer an asset designed as one complete building if this kit cannot be assembled cleanly.
6. Fix road, sidewalks, intersections and curb assets next; current road network and marking geometry are still code-generated, and this is a remaining non-photorealistic area.
7. Inspect model textures/UVs and mipmaps; do not globally lower resolution or blur assets to hide aliasing. Use proper anisotropic filtering, correct color space, sensible camera exposure, restrained bloom and TAA/SMAA at native render resolution.
8. Add high-quality full vehicle assets and inspect actual triangle count, material names, texture resolutions and wheel rig before claiming high-poly or photorealistic car geometry.
9. Every visual change must be checked with a fresh browser screenshot at 1920x1080 and a second lower resolution. CI is not a visual test.
10. Commit related changes atomically, push to main, inspect GitHub Actions on the final HEAD, then update this handoff.

## Honest current status

- The keep-awake helper is installed and running.
- Local clone is synced to GitHub main.
- JavaScript syntax and the current static asset-pipeline validator pass.
- Real city assets have not yet been downloaded/verified on this machine.
- The 0.36 building-cluster/exposure fix is not yet proven visually.
- The game is not yet photorealistic or complete.
