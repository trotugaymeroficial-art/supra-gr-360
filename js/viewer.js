import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';

const host = document.querySelector('#viewer');
const loading = document.querySelector('#loading');
const progress = document.querySelector('#progress');
const errorBox = document.querySelector('#error');
const hint = document.querySelector('#hint');

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.setAttribute('aria-label', 'Toyota GR Supra 3D; arrastra para girar y pellizca para ampliar');
host.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, .05, 100);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = .065;
controls.enablePan = false;
controls.rotateSpeed = .65;
controls.zoomSpeed = .8;
controls.minPolarAngle = .08;
controls.maxPolarAngle = Math.PI / 2.03;

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
pmrem.dispose();
scene.add(new THREE.HemisphereLight(0xcdd9ff, 0x17100e, 1.25));
const key = new THREE.DirectionalLight(0xffffff, 3.2);
key.position.set(-3.5, 6, 4); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = key.shadow.camera.bottom = -4; key.shadow.camera.right = key.shadow.camera.top = 4;
key.shadow.bias = -.0005; scene.add(key);
const rim = new THREE.DirectionalLight(0xff334a, 1.2); rim.position.set(4, 2, -4); scene.add(rim);

const floor = new THREE.Mesh(new THREE.CircleGeometry(8, 64), new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: .78, metalness: .08 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
const carRoot = new THREE.Group(); scene.add(carRoot);
const carBox = new THREE.Box3();
const carCenter = new THREE.Vector3();
const carSize = new THREE.Vector3();
let modelLoaded = false;

function liveryMaterial(source, partName) {
  const isHood = /^Hood_Paint_/.test(partName);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: .78, roughness: .19, clearcoat: 1, clearcoatRoughness: .1,
    envMapIntensity: 1.65, side: source.side
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPosition = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;').replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 obsidian = vec3(0.008, 0.010, 0.014);
      vec3 soulRed = vec3(0.48, 0.006, 0.018);
      float side = smoothstep(0.48, 0.78, abs(vBodyPosition.x));
      float h = clamp((vBodyPosition.y - 0.20) / 0.72, 0.0, 1.0);
      // Nine narrow, uneven vinyl "teeth" across the door/rear-quarter seam.
      float bands = step(0.57, sin(h * 88.0 + sin(h * 31.0) * 1.7));
      float fineBands = step(0.78, sin(h * 151.0 - 0.8));
      float taper = (0.045 + 0.20 * pow(abs(sin(h * 17.7)), 5.0)) * bands
                  + 0.09 * fineBands;
      float direction = sign(sin(h * 43.0 + 0.6));
      float boundary = -0.57 + side * taper * direction;

      // On the roof the teeth run parallel to the car, never diagonally.
      float roof = smoothstep(1.00, 1.12, vBodyPosition.y) * (1.0 - smoothstep(0.64, 0.78, abs(vBodyPosition.x)));
      float roofStripe = step(0.38, sin(vBodyPosition.x * 58.0));
      float roofTip = mix(-0.08, 0.08, roofStripe);
      boundary = mix(boundary, -0.57 + roofTip, roof);
      float rearMix = smoothstep(boundary + 0.012, boundary - 0.012, vBodyPosition.z);
      diffuseColor.rgb *= mix(obsidian, soulRed, rearMix);
    `);
    if (isHood) shader.fragmentShader = shader.fragmentShader.replace(
      'diffuseColor.rgb *= mix(obsidian, soulRed, rearMix);',
      'diffuseColor.rgb *= obsidian;'
    );
  };
  material.customProgramCacheKey = () => `supra-drift-v2-${isHood ? 'hood' : 'body'}`;
  return material;
}

function stickerTexture(lines, options = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = options.width || 1024; canvas.height = options.height || 320;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (options.panel) { ctx.fillStyle = options.panel; ctx.fillRect(8, 8, canvas.width - 16, canvas.height - 16); }
  const rows = Array.isArray(lines) ? lines : [lines];
  const rowHeight = canvas.height / rows.length;
  rows.forEach((row, i) => {
    const entry = typeof row === 'string' ? { text: row } : row;
    ctx.save();
    ctx.fillStyle = entry.color || options.color || '#fff';
    ctx.font = `${entry.italic === false ? '' : 'italic '}900 ${entry.size || Math.floor(rowHeight * .64)}px Arial Narrow, Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(entry.text, canvas.width / 2, rowHeight * (i + .5), canvas.width * .92);
    ctx.restore();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  return texture;
}

function hoodLogoTexture() {
  const canvas = document.createElement('canvas'); canvas.width = 1000; canvas.height = 260;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.font = 'italic 900 92px Arial Narrow, Arial, sans-serif'; ctx.fillText('GR', 245, 112);
  ctx.font = '900 142px Arial Narrow, Arial, sans-serif'; ctx.fillText('TOYOTA', 620, 112);
  ctx.fillStyle = '#d8d8d8'; ctx.font = '700 38px Arial Narrow, Arial, sans-serif';
  ctx.fillText('GAZOO RACING', 610, 211);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 4);
  return texture;
}

function addDecal(mesh, position, rotation, size, texture) {
  const material = new THREE.MeshPhysicalMaterial({
    map: texture, transparent: true, alphaTest: .08, depthWrite: false,
    roughness: .32, metalness: .08, clearcoat: .65, clearcoatRoughness: .2,
    polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide
  });
  const decal = new THREE.Mesh(new DecalGeometry(mesh, position, rotation, size), material);
  decal.renderOrder = 3;
  carRoot.add(decal);
}

function applyCompetitionDecals(paintMeshes) {
  const body = paintMeshes.body;
  const doorL = paintMeshes.doorL; const doorR = paintMeshes.doorR;
  if (!body || !doorL || !doorR || !paintMeshes.hood) return;
  const sideRotation = sign => new THREE.Euler(0, sign * Math.PI / 2, 0);
  const addSide = (mesh, sign, z, y, w, h, texture) =>
    addDecal(mesh, new THREE.Vector3(sign * .94, y, z), sideRotation(sign), new THREE.Vector3(w, h, .34), texture);

  const grDoor = stickerTexture([
    { text: 'GR', color: '#e51b2b', size: 126 },
    { text: 'TOYOTA GAZOO RACING', size: 72, italic: false }
  ], { width: 1024, height: 300 });
  const front = stickerTexture(['Mobil 1  ·  YOKOHAMA', 'HKS  ·  RAYS  ·  ADVAN'], { width: 1024, height: 270 });
  const motul = stickerTexture([{ text: 'MOTUL', size: 150, italic: false }, { text: 'TRD', size: 96 }], { width: 800, height: 280, panel: '#b90b20' });
  const rearLow = stickerTexture(['BC RACING  ·  BRIDE  ·  WISEFAB', 'ENDLESS  ·  FUJITSUBO'], { width: 1100, height: 260 });
  for (const sign of [-1, 1]) {
    addSide(body, sign, 1.23, .61, .76, .24, front);
    addSide(sign > 0 ? doorL : doorR, sign, -.12, .59, .94, .32, grDoor);
    addSide(body, sign, -1.25, .72, .72, .31, motul);
    addSide(body, sign, -1.48, .39, .82, .18, rearLow);
  }
  const hood = hoodLogoTexture();
  addDecal(paintMeshes.hood, new THREE.Vector3(0, .93, 1.18), new THREE.Euler(-Math.PI / 2, 0, 0), new THREE.Vector3(1.05, .56, .35), hood);
  const rear = stickerTexture(['GR  ·  MOBIL 1', 'ENDLESS  ·  MOTUL'], { width: 850, height: 250 });
  addDecal(body, new THREE.Vector3(0, .61, -2.1), new THREE.Euler(0, Math.PI, 0), new THREE.Vector3(.72, .25, .25), rear);
}

new GLTFLoader().load('./assets/toyota_gr_supra.glb', gltf => {
  const car = gltf.scene; carRoot.add(car);
  car.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(car);
  const center = initialBox.getCenter(new THREE.Vector3());
  // Preserve the GLB's scale and proportions: only put its X/Z centre at the
  // origin and its lowest point on the ground plane.
  car.position.x -= center.x;
  car.position.y -= initialBox.min.y;
  car.position.z -= center.z;
  car.updateMatrixWorld(true);
  carBox.setFromObject(car);
  carBox.getCenter(carCenter);
  carBox.getSize(carSize);
  const modelSpan = Math.max(carSize.x, carSize.y, carSize.z);
  floor.position.y = carBox.min.y - modelSpan * .004;
  floor.scale.setScalar(Math.max(carSize.x, carSize.z) / 4);
  camera.near = Math.max(modelSpan / 1000, .001);
  camera.far = modelSpan * 100;
  camera.updateProjectionMatrix();
  controls.minDistance = modelSpan * .15;
  controls.maxDistance = modelSpan * 12;
  const paintMeshes = {};
  car.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = !/glass|window|light/i.test(object.name); object.receiveShadow = true;
    const materialName = object.material?.name || '';
    if (/^Paint$/.test(materialName) || /_Paint_Paint_0$/.test(object.name)) {
      object.material = liveryMaterial(object.material, object.name);
      if (object.name === 'Paint_Paint_0') paintMeshes.body = object;
      if (object.name === 'DoorLF_Paint_Paint_0') paintMeshes.doorL = object;
      if (object.name === 'DoorRF_Paint_Paint_0') paintMeshes.doorR = object;
      if (object.name === 'Hood_Paint_Paint_0') paintMeshes.hood = object;
    }
  });
  car.updateMatrixWorld(true);
  applyCompetitionDecals(paintMeshes);
  modelLoaded = true;
  setView('threeQuarter', false);
  loading.remove();
  setTimeout(() => hint.style.opacity = '0', 4500);
}, xhr => {
  if (xhr.total) progress.textContent = `${Math.round(xhr.loaded / xhr.total * 100)}%`;
}, error => {
  console.error(error); loading.remove(); errorBox.hidden = false;
});

const views = {
  front: [0, .48, 1], rear: [0, .42, -1], left: [1, .34, 0], right: [-1, .34, 0],
  top: [0, 1, .015], threeQuarter: [-.72, .42, .72]
};
function setView(name, animate = true) {
  if (!modelLoaded) return;
  const direction = new THREE.Vector3(...views[name]).normalize();
  const targetPosition = framedPosition(direction);
  controls.target.copy(carCenter);
  if (!animate) { camera.position.copy(targetPosition); controls.update(); return; }
  const start = camera.position.clone(); let startTime;
  function move(time) { startTime ??= time; const t = Math.min((time - startTime) / 520, 1); const eased = 1 - Math.pow(1 - t, 3); camera.position.lerpVectors(start, targetPosition, eased); controls.update(); if (t < 1) requestAnimationFrame(move); }
  requestAnimationFrame(move);
}

// Find the closest camera distance at which every corner of the real model
// bounding box fits inside 78% of both viewport axes. This accounts for FOV,
// aspect ratio and the chosen view direction without assuming model units.
function framedPosition(direction) {
  const forward = direction.clone().normalize();
  const cameraUp = Math.abs(forward.dot(camera.up)) > .995
    ? new THREE.Vector3(0, 0, 1)
    : camera.up;
  const right = new THREE.Vector3().crossVectors(cameraUp, forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * .5));
  const tanH = tanV * camera.aspect;
  const fill = .78;
  let distance = 0;

  for (let i = 0; i < 8; i++) {
    const corner = new THREE.Vector3(
      i & 1 ? carBox.max.x : carBox.min.x,
      i & 2 ? carBox.max.y : carBox.min.y,
      i & 4 ? carBox.max.z : carBox.min.z
    ).sub(carCenter);
    const towardCamera = corner.dot(forward);
    distance = Math.max(
      distance,
      towardCamera + Math.abs(corner.dot(right)) / (tanH * fill),
      towardCamera + Math.abs(corner.dot(up)) / (tanV * fill)
    );
  }
  return carCenter.clone().addScaledVector(forward, distance * 1.02);
}
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  document.querySelector('.views .active')?.classList.remove('active'); button.classList.add('active'); setView(button.dataset.view);
}));
controls.addEventListener('start', () => { hint.style.opacity = '0'; document.querySelector('.views .active')?.classList.remove('active'); });
function resize() {
  const direction = camera.position.clone().sub(controls.target).normalize();
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  if (modelLoaded) camera.position.copy(framedPosition(direction));
}
addEventListener('resize', resize, { passive: true });
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
