# Kontron WebXR Rod Alignment Demo

A presentation-ready Student Tech Lab styled AR demo for the Kontron component.

## Modes

- Android / WebXR-capable browsers: full two-point rod alignment with hit testing.
- iPhone / Safari: direct mobile 3D and AR preview fallback, because iOS Safari does not expose the WebXR hit-test API required for two-point alignment.

## What It Demonstrates

- Loads `./assets/component.glb`
- Lets WebXR users select two detected real-world points
- Treats those points as the physical rod axis
- Places the component at the first point
- Rotates the component so its local hole axis aligns with the rod axis
- Provides reset, move forward/back, and 90 degree rotation controls
- Keeps iPhone users on the same public URL with a mobile AR preview instead of a dead WebXR unavailable screen

## Model Axis

The alignment code assumes the component hole axis points along local `+X` in the GLB.

If the exported model uses another local axis, edit this constant in `app.js`:

```js
const COMPONENT_HOLE_AXIS_LOCAL = new THREE.Vector3(1, 0, 0).normalize();
```

## Public Demo

Open:

```text
https://smahrouseh23-spec.github.io/kontron-webxr-rod-aligner/
```

## Run Locally

Serve the folder over HTTP:

```text
npx http-server . -c-1
```
