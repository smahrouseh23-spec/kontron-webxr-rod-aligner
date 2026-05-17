# Basic AR Component Showcase

A simple presentation-ready Web AR page using Google's `<model-viewer>` web component.

The visual design is based on the Student Tech Lab ELTE site: the local page uses the Student Tech Lab logo, the deep navy brand color `#012850`, white panels, and a subtle repeated logo background pattern.

## Files

- `index.html` - page structure and `<model-viewer>` setup
- `styles.css` - responsive Student Tech Lab-inspired styling
- `app.js` - model loading status and model selector behavior
- `assets/studenttechlab-logo.svg` - Student Tech Lab logo asset
- `assets/component.glb` - default Kontron model, derived from `Modellek_2026/frontrocker_initial.stp`
- `assets/frontrocker_modal.glb` - alternate Kontron model, derived from `Modellek_2026/frontrocker_modal.stp`

## Run Locally

Serve the folder over HTTP, then open the local URL in a browser.

```text
npx http-server . -c-1
```

For AR, open the hosted page on a supported mobile device and press the AR button.
