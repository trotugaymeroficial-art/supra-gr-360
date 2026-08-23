import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

// Build the framing box from the GLB's car meshes only. The first pass finds
// the exterior envelope; the second accepts the remaining car parts that are
// physically close to that envelope. This deliberately prevents openable-part
// rigs with remote vertices (and any future floor, light, helper or decal) from
// making the on-screen car tiny.
function measureCar(car) {
  const exteriorBox = new THREE.Box3();
  car.traverse(object => {
    if (!object.isMesh || !object.visible || /decal|helper|floor|ground|light/i.test(object.name)) return;
    const materialNames = (Array.isArray(object.material) ? object.material : [object.material])
      .map(material => material?.name || '');
    if (materialNames.some(name => /^Paint$/.test(name)) || /_Paint_Paint_0$/.test(object.name)) {
      exteriorBox.expandByObject(object, true);
    }
  });

  if (exteriorBox.isEmpty()) return new THREE.Box3().setFromObject(car, true);
  const envelope = exteriorBox.clone();
  const padding = exteriorBox.getSize(new THREE.Vector3()).multiplyScalar(.2);
  envelope.min.sub(padding);
  envelope.max.add(padding);

  const measured = new THREE.Box3();
  car.traverse(object => {
    if (!object.isMesh || !object.visible || /decal|helper|floor|ground|light/i.test(object.name)) return;
    const partBox = new THREE.Box3().setFromObject(object, true);
    if (partBox.intersectsBox(envelope)) measured.union(partBox);
  });
  return measured.isEmpty() ? exteriorBox : measured;
}

function liveryMaterial(source, partName) {
  const isHood = /^Hood_Paint_/.test(partName);
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: .78, roughness: .19, clearcoat: 1, clearcoatRoughness: .1,
    envMapIntensity: 1.65, side: source.side
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPosition = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vBodyPosition;

      // A triangular tooth changes the longitudinal colour boundary over a
      // tightly controlled vertical interval. Keeping every tooth explicit
      // avoids a repeated/procedural-looking pattern.
      float tooth(float axis, float centre, float width, float length) {
        return length * max(1.0 - abs(axis - centre) / width, 0.0);
      }
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 obsidian = vec3(0.006, 0.008, 0.012);
      vec3 soulRed = vec3(0.56, 0.004, 0.014);

      float y = vBodyPosition.y;
      float sideBoundary = -0.64;
      // Red spears advancing from the rear quarter into the door.
      sideBoundary += tooth(y, 0.29, 0.055, 0.72);
      sideBoundary += tooth(y, 0.39, 0.075, 0.48);
      sideBoundary += tooth(y, 0.51, 0.050, 0.82);
      sideBoundary += tooth(y, 0.62, 0.085, 0.58);
      sideBoundary += tooth(y, 0.76, 0.060, 0.42);
      sideBoundary += tooth(y, 0.88, 0.045, 0.28);
      sideBoundary += tooth(y, 0.97, 0.035, 0.18);
      // Deep black cuts remain visible inside the red rear quarter.
      sideBoundary -= tooth(y, 0.34, 0.030, 0.34);
      sideBoundary -= tooth(y, 0.46, 0.035, 0.28);
      sideBoundary -= tooth(y, 0.57, 0.040, 0.42);
      sideBoundary -= tooth(y, 0.70, 0.045, 0.34);
      sideBoundary -= tooth(y, 0.83, 0.032, 0.24);

      // The overhead reference has its own fore/aft crown: a red rear roof
      // with long, irregular points aimed towards the black windscreen.
      float roofBoundary = -0.48;
      float x = vBodyPosition.x;
      roofBoundary += tooth(x, -0.53, 0.10, 0.42);
      roofBoundary += tooth(x, -0.31, 0.07, 0.61);
      roofBoundary += tooth(x, -0.12, 0.05, 0.38);
      roofBoundary += tooth(x,  0.05, 0.09, 0.72);
      roofBoundary += tooth(x,  0.27, 0.06, 0.48);
      roofBoundary += tooth(x,  0.48, 0.11, 0.33);
      roofBoundary -= tooth(x, -0.42, 0.055, 0.25);
      roofBoundary -= tooth(x, -0.02, 0.040, 0.31);
      roofBoundary -= tooth(x,  0.38, 0.050, 0.22);

      float roof = smoothstep(1.00, 1.10, y)
                 * (1.0 - smoothstep(0.58, 0.76, abs(x)));
      float boundary = mix(sideBoundary, roofBoundary, roof);
      float edge = max(fwidth(vBodyPosition.z) * 1.25, 0.0025);
      float rearMix = 1.0 - smoothstep(boundary - edge, boundary + edge, vBodyPosition.z);
      diffuseColor.rgb *= mix(obsidian, soulRed, rearMix);
    `);
    if (isHood) shader.fragmentShader = shader.fragmentShader.replace(
      'diffuseColor.rgb *= mix(obsidian, soulRed, rearMix);',
      'diffuseColor.rgb *= obsidian;'
    );
  };
  material.customProgramCacheKey = () => `supra-red-black-v3-${isHood ? 'hood' : 'body'}`;
  return material;
}

new GLTFLoader().load('./assets/toyota_gr_supra.glb', gltf => {
  const car = gltf.scene; carRoot.add(car);
  car.updateMatrixWorld(true);
  const initialBox = measureCar(car);
  const center = initialBox.getCenter(new THREE.Vector3());
  // Preserve the GLB's scale and proportions: only put its X/Z centre at the
  // origin and its lowest point on the ground plane.
  car.position.x -= center.x;
  car.position.y -= initialBox.min.y;
  car.position.z -= center.z;
  car.updateMatrixWorld(true);
  carBox.copy(measureCar(car));
  carBox.getCenter(carCenter);
  carBox.getSize(carSize);
  const modelSpan = Math.max(carSize.x, carSize.y, carSize.z);
  floor.position.y = carBox.min.y - modelSpan * .004;
  // The platform is decorative and intentionally much smaller than before;
  // it never participates in measureCar() or any camera calculation.
  floor.scale.setScalar(Math.max(carSize.x, carSize.z) / 12);
  camera.near = Math.max(modelSpan / 1000, .001);
  camera.far = modelSpan * 100;
  camera.updateProjectionMatrix();
  controls.minDistance = carSize.length() * .5;
  controls.maxDistance = modelSpan * 4;
  car.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = !/glass|window|light/i.test(object.name); object.receiveShadow = true;
    const materialName = object.material?.name || '';
    if (/^Paint$/.test(materialName) || /_Paint_Paint_0$/.test(object.name)) {
      object.material = liveryMaterial(object.material, object.name);
    }
  });
  car.updateMatrixWorld(true);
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

// Find the closest camera distance at which every corner of the measured car
// fits inside 76% of the viewport. FOV and aspect ratio are both applied, so
// portrait phones get the same large-but-uncropped composition as desktop.
function framedPosition(direction) {
  const forward = direction.clone().normalize();
  const cameraUp = Math.abs(forward.dot(camera.up)) > .995
    ? new THREE.Vector3(0, 0, 1)
    : camera.up;
  const right = new THREE.Vector3().crossVectors(cameraUp, forward).normalize();
  const up = new THREE.Vector3().crossVectors(forward, right).normalize();
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * .5));
  const tanH = tanV * camera.aspect;
  const fill = .76;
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
  return carCenter.clone().addScaledVector(forward, distance);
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
