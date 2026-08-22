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
let radius = 3;

function liveryMaterial(source) {
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: .82, roughness: .2, clearcoat: 1, clearcoatRoughness: .12,
    envMapIntensity: 1.65, side: source.side
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodyPosition = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBodyPosition;').replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 obsidian = vec3(0.008, 0.010, 0.014);
      vec3 soulRed = vec3(0.48, 0.006, 0.018);
      float sideFactor = smoothstep(0.28, 0.90, abs(vBodyPosition.x));
      float slashA = sin(vBodyPosition.y * 19.0 + abs(vBodyPosition.x) * 13.0);
      float slashB = sin(vBodyPosition.y * 31.0 - abs(vBodyPosition.x) * 8.0);
      float teeth = (slashA * 0.07 + slashB * 0.035) * sideFactor;
      float roofLines = step(1.02, vBodyPosition.y) * sin(abs(vBodyPosition.x) * 42.0) * 0.018;
      float boundary = -0.58 + teeth + roofLines;
      float rearMix = smoothstep(boundary + 0.035, boundary - 0.035, vBodyPosition.z);
      diffuseColor.rgb *= mix(obsidian, soulRed, rearMix);
    `);
  };
  material.customProgramCacheKey = () => 'supra-obsidian-soulred-v1';
  return material;
}

function labelTexture(lines, accent = false) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 160;
  const c = canvas.getContext('2d'); c.clearRect(0, 0, 1024, 160);
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 72px Arial Narrow,Arial,sans-serif';
  c.fillStyle = accent ? '#ef172d' : '#f4f4f4'; c.fillText(lines, 512, 82);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return texture;
}
function addDecal(text, position, rotation, size, accent = false) {
  const mat = new THREE.MeshBasicMaterial({ map: labelTexture(text, accent), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide, toneMapped: false });
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(size, size * .156), mat);
  decal.position.copy(position); decal.rotation.set(...rotation); decal.renderOrder = 4; carRoot.add(decal);
}
function addSponsorSet(x, facing) {
  const sideRotation = [0, facing > 0 ? Math.PI / 2 : -Math.PI / 2, 0];
  addDecal('GR  TOYOTA GAZOO RACING', new THREE.Vector3(x, .61, -.16), sideRotation, .82, true);
  addDecal('MOTUL  ADVAN  HKS  RAYS', new THREE.Vector3(x, .42, -.18), sideRotation, .72);
  addDecal('TRD  YOKOHAMA  ENDLESS  BRIDE', new THREE.Vector3(x, .31, -.12), sideRotation, .64);
  addDecal('BC RACING · WISEFAB · FUJITSUBO · MOBIL 1', new THREE.Vector3(x, .22, -.05), sideRotation, .55);
}

new GLTFLoader().load('./assets/toyota_gr_supra.glb', gltf => {
  const car = gltf.scene; carRoot.add(car);
  car.updateMatrixWorld(true);
  const initialBox = new THREE.Box3().setFromObject(car);
  const center = initialBox.getCenter(new THREE.Vector3());
  car.position.sub(center); car.position.y += initialBox.getSize(new THREE.Vector3()).y / 2;
  car.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(car); floor.position.y = box.min.y - .012;
  const size = box.getSize(new THREE.Vector3()); radius = Math.max(size.x, size.z) * .63;
  car.traverse(object => {
    if (!object.isMesh) return;
    object.castShadow = !/glass|window|light/i.test(object.name); object.receiveShadow = true;
    const materialName = object.material?.name || '';
    if (/^Paint$/.test(materialName) || /_Paint_Paint_0$/.test(object.name)) object.material = liveryMaterial(object.material);
  });
  addSponsorSet(1.002, 1); addSponsorSet(-1.002, -1);
  addDecal('GR   TOYOTA', new THREE.Vector3(0, .955, 1.18), [-Math.PI / 2, 0, 0], 1.02, true);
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
  const direction = new THREE.Vector3(...views[name]).normalize();
  const targetPosition = direction.multiplyScalar(radius * (name === 'top' ? 2.35 : 2.65)); targetPosition.y += .55;
  controls.target.set(0, .55, 0);
  if (!animate) { camera.position.copy(targetPosition); controls.update(); return; }
  const start = camera.position.clone(); let startTime;
  function move(time) { startTime ??= time; const t = Math.min((time - startTime) / 520, 1); const eased = 1 - Math.pow(1 - t, 3); camera.position.lerpVectors(start, targetPosition, eased); controls.update(); if (t < 1) requestAnimationFrame(move); }
  requestAnimationFrame(move);
}
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click', () => {
  document.querySelector('.views .active')?.classList.remove('active'); button.classList.add('active'); setView(button.dataset.view);
}));
controls.addEventListener('start', () => { hint.style.opacity = '0'; document.querySelector('.views .active')?.classList.remove('active'); });
function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75)); }
addEventListener('resize', resize, { passive: true });
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
