# Kontron WebXR Rod Alignment Demo

This is a static Three.js/WebXR AR prototype for aligning a virtual component with a physical rod using two tapped points.

## What It Demonstrates

- Starts a WebXR AR session on supported mobile browsers
- Loads `./assets/component.glb`
- Lets the user tap two detected real-world surface points
- Treats those two points as the rod axis
- Shows markers at both selected points
- Places the component at the first point
- Rotates the component so its predefined local hole axis aligns with the selected rod axis
- Provides Reset, Move back, Move forward, and Rotate 90 controls

## Model Axis

The code assumes the component hole axis points along local `+X` in the GLB.

If your exported model uses another local axis, edit this constant in `app.js`:

```js
const COMPONENT_HOLE_AXIS_LOCAL = new THREE.Vector3(1, 0, 0).normalize();
```

## Run Locally

Serve this folder over HTTP:

```text
npx http-server . -c-1
```

For AR, open the hosted page on a supported mobile browser over HTTPS. GitHub Pages is a good fit for the public demo.
