import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

export const ANIMUS_BG = 0xb8b8b8;

function lineMaterial(opacity) {
  return new THREE.LineBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity,
    depthWrite: false,
  });
}

function addVerticalPillars(group, count = 140) {
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 70;
    const z = (Math.random() - 0.5) * 70;
    if (Math.abs(x) < 7 && Math.abs(z) < 7) continue;

    const height = 1.5 + Math.random() ** 0.7 * 14;
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(x, -0.12, z),
      new THREE.Vector3(x, height, z),
    ]);
    const line = new THREE.Line(geo, lineMaterial(0.22 + Math.random() * 0.5));
    line.userData.pulsePhase = Math.random() * Math.PI * 2;
    line.userData.baseOpacity = line.material.opacity;
    group.add(line);
  }
}

function addHorizontalSlices(group) {
  const heights = [2.5, 5, 8, 11];
  const span = 36;
  const step = 2;

  for (const y of heights) {
    const points = [];
    for (let x = -span; x <= span; x += step) {
      for (let z = -span; z <= span; z += step) {
        if (Math.abs(x) < 6 && Math.abs(z) < 6) continue;
        if (Math.random() > 0.35) continue;
        points.push(new THREE.Vector3(x, y, z));
        points.push(new THREE.Vector3(x + step * 0.6, y, z));
      }
    }
    if (points.length < 2) continue;
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = lineMaterial(0.06 + (y / 14) * 0.08);
    group.add(new THREE.LineSegments(geo, mat));
  }
}

function addNodes(group, count = 90) {
  const geo = new THREE.SphereGeometry(0.06, 6, 6);
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 55;
    const z = (Math.random() - 0.5) * 55;
    const y = Math.random() * 10;
    if (Math.abs(x) < 5 && Math.abs(z) < 5) continue;

    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.35 + Math.random() * 0.55,
    });
    const node = new THREE.Mesh(geo, mat);
    node.position.set(x, y, z);
    node.userData.pulsePhase = Math.random() * Math.PI * 2;
    node.userData.baseOpacity = mat.opacity;
    group.add(node);
  }
}

function addLatticeWalls(group) {
  const makeWall = (axis, sign) => {
    const points = [];
    const fixed = sign * 28;
    const step = 2.5;
    for (let a = -24; a <= 24; a += step) {
      for (let h = 0; h <= 12; h += 2.5) {
        const p1 =
          axis === 'x'
            ? new THREE.Vector3(fixed, h, a)
            : new THREE.Vector3(a, h, fixed);
        const p2 =
          axis === 'x'
            ? new THREE.Vector3(fixed, h + 1.8, a + step * 0.5)
            : new THREE.Vector3(a + step * 0.5, h + 1.8, fixed);
        points.push(p1, p2);
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    group.add(new THREE.LineSegments(geo, lineMaterial(0.1)));
  };

  makeWall('x', 1);
  makeWall('x', -1);
  makeWall('z', 1);
  makeWall('z', -1);
}

export function createAnimusEnvironment(scene) {
  scene.background = new THREE.Color(ANIMUS_BG);
  scene.fog = new THREE.Fog(ANIMUS_BG, 16, 52);

  const group = new THREE.Group();
  group.name = 'animus';

  const mainGrid = new THREE.GridHelper(72, 36, 0xffffff, 0xd8d8d8);
  mainGrid.material.transparent = true;
  mainGrid.material.opacity = 0.55;
  mainGrid.position.y = -0.14;
  group.add(mainGrid);

  const fineGrid = new THREE.GridHelper(72, 72, 0xffffff, 0xffffff);
  fineGrid.material.transparent = true;
  fineGrid.material.opacity = 0.18;
  fineGrid.position.y = -0.13;
  group.add(fineGrid);

  addVerticalPillars(group);
  addHorizontalSlices(group);
  addLatticeWalls(group);
  addNodes(group);

  scene.add(group);

  return { group, pulseables: group.children.filter((c) => c.userData.pulsePhase != null) };
}

export function createAnimusComposer(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.38,
    0.45,
    0.55,
  );

  composer.addPass(bloom);
  return composer;
}

export function updateAnimusEnvironment(pulseables, elapsed) {
  const t = elapsed * 0.001;
  for (const obj of pulseables) {
    const phase = obj.userData.pulsePhase;
    const base = obj.userData.baseOpacity;
    const pulse = 0.78 + 0.22 * Math.sin(t * 1.4 + phase);
    if (obj.material) {
      obj.material.opacity = base * pulse;
    }
  }
}
