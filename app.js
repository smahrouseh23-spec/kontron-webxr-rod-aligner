import * as THREE from "three";
import { ARButton } from "three/addons/webxr/ARButton.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const MODEL_URL = "./assets/component.glb";
const MODEL_SCALE = 1;
const MOVE_STEP_METERS = 0.02;
const MIN_AXIS_LENGTH_METERS = 0.03;

// The component GLB should be authored so the hole axis points along local +X.
// Change this vector if the exported model uses +Y or +Z instead.
const COMPONENT_HOLE_AXIS_LOCAL = new THREE.Vector3(1, 0, 0).normalize();

const app = document.querySelector("#app");
const fallbackViewer = document.querySelector("#fallbackViewer");
const arButtonSlot = document.querySelector("#arButtonSlot");
const statusEl = document.querySelector("#status");
const readoutEl = document.querySelector("#readout");
const resetButton = document.querySelector("#resetButton");
const backButton = document.querySelector("#backButton");
const forwardButton = document.querySelector("#forwardButton");
const rollButton = document.querySelector("#rollButton");

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.01, 30);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
resizeRendererToApp();
renderer.xr.enabled = true;
app.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xffffff, 0x2d3541, 2.4));

const keyLight = new THREE.DirectionalLight(0xffffff, 2.1);
keyLight.position.set(1.5, 2.5, 1);
scene.add(keyLight);

const componentRoot = new THREE.Group();
componentRoot.visible = false;
scene.add(componentRoot);

const reticle = createReticle();
scene.add(reticle);

const axisLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
  new THREE.LineBasicMaterial({ color: 0x012850, transparent: true, opacity: 0.95 })
);
axisLine.visible = false;
scene.add(axisLine);

const selectedPoints = [];
const pointMarkers = [];
const rod = {
  start: new THREE.Vector3(),
  direction: new THREE.Vector3(1, 0, 0),
  length: 0
};

let hitTestSource = null;
let hitTestSourceRequested = false;
let componentOffsetMeters = 0;
let componentRollRadians = 0;
let fallbackActive = false;

loadComponentModel();
setupFallbackPreview();
setupAR();
setupControls();
renderer.setAnimationLoop(render);

window.addEventListener("resize", onWindowResize);
new ResizeObserver(onWindowResize).observe(app);

async function setupAR() {
  if (!(await isWebXRARSupported())) {
    activateFallbackPreview();
    return;
  }

  const sessionInit = {
    requiredFeatures: ["hit-test"],
    optionalFeatures: ["dom-overlay", "anchors"],
    domOverlay: { root: document.body }
  };

  const arButton = ARButton.createButton(renderer, sessionInit);
  arButtonSlot.appendChild(arButton);

  const controller = renderer.xr.getController(0);
  controller.addEventListener("select", onXRSelect);
  scene.add(controller);

  renderer.xr.addEventListener("sessionstart", () => {
    setStatus("Scan a surface. Tap the first rod point when the reticle appears.");
  });

  renderer.xr.addEventListener("sessionend", () => {
    hitTestSourceRequested = false;
    hitTestSource = null;
    reticle.visible = false;
    setStatus("AR session ended.");
  });
}

function setupControls() {
  document.body.addEventListener("beforexrselect", (event) => {
    if (event.target.closest("button")) {
      event.preventDefault();
    }
  });

  resetButton.addEventListener("click", resetAlignment);

  backButton.addEventListener("click", () => {
    componentOffsetMeters -= MOVE_STEP_METERS;
    updateComponentTransform();
  });

  forwardButton.addEventListener("click", () => {
    componentOffsetMeters += MOVE_STEP_METERS;
    updateComponentTransform();
  });

  rollButton.addEventListener("click", () => {
    componentRollRadians += Math.PI / 2;
    updateComponentTransform();
  });
}

function loadComponentModel() {
  const loader = new GLTFLoader();

  loader.load(
    MODEL_URL,
    (gltf) => {
      gltf.scene.scale.setScalar(MODEL_SCALE);
      componentRoot.add(gltf.scene);
      if (!fallbackActive) {
        setStatus("Model loaded. Start AR and select two rod points.");
      }
    },
    undefined,
    () => {
      componentRoot.add(createFallbackComponent());
      setStatus("component.glb could not be loaded. Using a demo placeholder.");
    }
  );
}

function setupFallbackPreview() {
  const preview = document.querySelector("#componentPreview");

  preview.addEventListener("load", () => {
    if (fallbackActive) {
      setStatus("Mobile AR preview ready. Use the button inside the model panel.");
    }
  });

  preview.addEventListener("error", () => {
    if (fallbackActive) {
      setStatus("The mobile preview model could not be loaded.");
    }
  });

  preview.addEventListener("ar-status", (event) => {
    if (!fallbackActive) {
      return;
    }

    if (event.detail.status === "session-started") {
      setStatus("Mobile AR preview started.");
    }

    if (event.detail.status === "failed") {
      setStatus("Mobile AR preview is available on supported iOS or Android browsers.");
    }
  });
}

async function isWebXRARSupported() {
  if (!navigator.xr || !navigator.xr.isSessionSupported) {
    return false;
  }

  try {
    return await navigator.xr.isSessionSupported("immersive-ar");
  } catch {
    return false;
  }
}

function activateFallbackPreview() {
  fallbackActive = true;
  fallbackViewer.hidden = false;
  app.setAttribute("aria-hidden", "true");
  readoutEl.textContent = "Mode: mobile 3D / AR preview";
  arButtonSlot.innerHTML = '<p class="compat-message">WebXR hit-test is not available here. Use the model panel AR button for direct placement.</p>';
  setStatus("Mobile AR preview ready. WebXR rod alignment requires Android/Chrome AR support.");
  resetButton.disabled = true;
  backButton.disabled = true;
  forwardButton.disabled = true;
  rollButton.disabled = true;
}

function onXRSelect() {
  if (!reticle.visible) {
    setStatus("Keep scanning until the reticle appears on a surface.");
    return;
  }

  if (selectedPoints.length >= 2) {
    setStatus("Alignment is locked. Reset points to select a new rod axis.");
    return;
  }

  const point = new THREE.Vector3().setFromMatrixPosition(reticle.matrix);
  selectedPoints.push(point);
  addPointMarker(point, selectedPoints.length);

  if (selectedPoints.length === 1) {
    setStatus("First point set. Tap the second end of the rod.");
  } else {
    alignComponentToSelectedAxis();
  }

  updateReadout();
}

function alignComponentToSelectedAxis() {
  const [start, end] = selectedPoints;
  const axis = end.clone().sub(start);
  const length = axis.length();

  if (length < MIN_AXIS_LENGTH_METERS) {
    selectedPoints.pop();
    scene.remove(pointMarkers.pop());
    setStatus("Second point is too close. Pick a point farther along the rod.");
    updateReadout();
    return;
  }

  rod.start.copy(start);
  rod.direction.copy(axis.normalize());
  rod.length = length;

  componentOffsetMeters = 0;
  componentRollRadians = 0;
  updateAxisLine();
  updateComponentTransform();
  setStatus("Component aligned to the selected rod axis.");
}

function updateComponentTransform() {
  if (selectedPoints.length < 2) {
    updateReadout();
    return;
  }

  componentRoot.visible = true;
  componentRoot.position.copy(rod.start).addScaledVector(rod.direction, componentOffsetMeters);

  const alignToRod = new THREE.Quaternion().setFromUnitVectors(
    COMPONENT_HOLE_AXIS_LOCAL,
    rod.direction
  );
  const rollAroundRod = new THREE.Quaternion().setFromAxisAngle(
    rod.direction,
    componentRollRadians
  );

  componentRoot.quaternion.copy(rollAroundRod.multiply(alignToRod));
  updateControls();
  updateReadout();
}

function resetAlignment() {
  selectedPoints.length = 0;
  componentOffsetMeters = 0;
  componentRollRadians = 0;
  componentRoot.visible = false;
  axisLine.visible = false;

  while (pointMarkers.length) {
    scene.remove(pointMarkers.pop());
  }

  updateControls();
  updateReadout();
  setStatus("Points reset. Tap the first rod point.");
}

function updateAxisLine() {
  const end = rod.start.clone().addScaledVector(rod.direction, rod.length);
  axisLine.geometry.setFromPoints([rod.start, end]);
  axisLine.visible = true;
}

function addPointMarker(position, index) {
  const marker = createPointMarker(index === 1 ? 0x0c8f6a : 0xf2b84b);
  marker.position.copy(position);
  marker.name = `rod-point-${index}`;
  pointMarkers.push(marker);
  scene.add(marker);
}

function createReticle() {
  const ring = new THREE.RingGeometry(0.045, 0.055, 48).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: 0x012850,
    transparent: true,
    opacity: 0.9
  });
  const mesh = new THREE.Mesh(ring, material);
  mesh.matrixAutoUpdate = false;
  mesh.visible = false;
  return mesh;
}

function createPointMarker(color) {
  const group = new THREE.Group();

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.018, 24, 16),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      roughness: 0.45,
      metalness: 0.05
    })
  );

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.028, 0.033, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
  );

  group.add(sphere, ring);
  return group;
}

function createFallbackComponent() {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: 0x9fb7c9,
    roughness: 0.38,
    metalness: 0.35
  });
  const accentMaterial = new THREE.MeshStandardMaterial({
    color: 0x012850,
    roughness: 0.25,
    metalness: 0.2
  });
  const axisMaterial = new THREE.MeshBasicMaterial({ color: 0xf2b84b });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.06), bodyMaterial);
  body.position.x = 0.09;

  const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.13, 0.035), accentMaterial);
  clamp.position.x = 0.035;

  const holeAxis = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 32), axisMaterial);
  holeAxis.rotation.z = Math.PI / 2;
  holeAxis.position.x = 0.12;

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.05, 32), axisMaterial);
  tip.rotation.z = -Math.PI / 2;
  tip.position.x = 0.26;

  group.add(body, clamp, holeAxis, tip);
  return group;
}

function render(timestamp, frame) {
  if (frame) {
    const session = renderer.xr.getSession();
    const referenceSpace = renderer.xr.getReferenceSpace();

    if (!hitTestSourceRequested) {
      session.requestReferenceSpace("viewer").then((viewerSpace) => {
        session.requestHitTestSource({ space: viewerSpace }).then((source) => {
          hitTestSource = source;
        });
      });

      session.addEventListener("end", () => {
        hitTestSourceRequested = false;
        hitTestSource = null;
      });

      hitTestSourceRequested = true;
    }

    if (hitTestSource) {
      const hitTestResults = frame.getHitTestResults(hitTestSource);

      if (hitTestResults.length > 0) {
        const pose = hitTestResults[0].getPose(referenceSpace);
        reticle.visible = true;
        reticle.matrix.fromArray(pose.transform.matrix);
      } else {
        reticle.visible = false;
      }
    }
  }

  renderer.render(scene, camera);
}

function updateControls() {
  if (fallbackActive) {
    resetButton.disabled = true;
    backButton.disabled = true;
    forwardButton.disabled = true;
    rollButton.disabled = true;
    return;
  }

  const aligned = selectedPoints.length === 2;
  resetButton.disabled = false;
  backButton.disabled = !aligned;
  forwardButton.disabled = !aligned;
  rollButton.disabled = !aligned;
}

function updateReadout() {
  const offsetCm = Math.round(componentOffsetMeters * 100);
  const axisCm = Math.round(rod.length * 100);
  const axisText = selectedPoints.length === 2 ? ` | Axis: ${axisCm} cm` : "";
  readoutEl.textContent = `Points: ${selectedPoints.length}/2 | Offset: ${offsetCm} cm${axisText}`;
  updateControls();
}

function setStatus(message) {
  statusEl.textContent = message;
}

function onWindowResize() {
  resizeRendererToApp();
  camera.aspect = app.clientWidth / app.clientHeight;
  camera.updateProjectionMatrix();
}

function resizeRendererToApp() {
  const width = Math.max(app.clientWidth, 1);
  const height = Math.max(app.clientHeight, 1);
  renderer.setSize(width, height, false);
}
