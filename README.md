# NEON DISTRICT

**Midnight Run** is a browser-based 3D street-racing prototype built with JavaScript and Three.js.

## Run locally

1. Install Python 3 (or another static HTTP server).
2. Double-click **start.bat**.
3. Your browser opens `http://localhost:8000`.

The game uses ES modules and a local GLB model, so do not open `index.html` as a `file://` URL. A local HTTP server is required.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Accelerate |
| S / ↓ | Brake |
| A / D / ← / → | Steer |
| Shift | Nitro |
| Space | Handbrake / drift |
| C | Toggle chase / hood camera |

Touch controls are available on smaller screens.

## Features in this prototype

- Real-time 3D scene rendered with Three.js / WebGL
- Night city assembled from procedural buildings, window textures and neon signs
- Wet-road look, bloom, fog, rain and headlamps
- Imported CC0 sports coupe model, plus procedural fallback car
- Traffic, collision response, speed / gear / RPM HUD
- Nitro meter, drift smoke, chase camera and sprint timer
- Synthesized engine ambience

## Tech

Vanilla JavaScript, Three.js 0.170, WebGL, CSS. No build step or npm install is required. Three.js modules are loaded from jsDelivr, so an internet connection is needed.

## Project status

Playable vertical-slice prototype. It is not an official Need for Speed game and does not use EA assets, logos, cars or music.
