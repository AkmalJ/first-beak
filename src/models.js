// FIRST BEAK — every visible model is built here from Three.js primitives
// dressed in the runtime-painted textures from textures.js: the turkey with
// its layered tail fan, the farmer in plaid and denim with a face, ovens
// with gradient flames, carving knives, corn, hay, crates and pumpkins.

import * as THREE from 'three';
import { PALETTE } from './config.js';
import {
  woodTexture, plaidTexture, featherTexture, flameTexture, photoTexture, photoPBR,
} from './textures.js';

function mat(color, rough = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
}

function tmat(tex, rough = 0.9, extra = {}) {
  return new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: 0.02, ...extra });
}

// Shared materials, built once.
export const MAT = {
  wood: () => tmat(woodTexture()),
  plaid: () => tmat(plaidTexture(), 0.95),
  denim: () => new THREE.MeshStandardMaterial({ ...photoPBR('denim', 2, 2, { ao: false }), roughness: 1 }),
  feather: () => {
    const tex = featherTexture();
    return new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 0.7, roughness: 0.95 });
  },
  steel: () => new THREE.MeshStandardMaterial({ color: 0xd6dae2, roughness: 0.28, metalness: 0.85 }),
};

function box(w, h, d, color, x = 0, y = 0, z = 0, rough) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'object' ? color : mat(color, rough));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function ball(r, color, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = true;
  return m;
}

function cone(r, h, color, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), typeof color === 'object' ? color : mat(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ---- The turkey (full body: title screen, end screens, cover staging) ----
export function buildTurkey() {
  const g = new THREE.Group();
  const feather = MAT.feather();
  const dark = 0x5f452c, cream = 0xe8dcc4;
  const body = ball(0.36, feather, 0, 0.44, 0, 1, 0.92, 1.25);
  g.add(body);
  g.add(ball(0.26, cream, 0, 0.38, 0.19, 1, 0.82, 1)); // breast
  // Tail fan: two layered rows of wide, flattened feathers with pale tips.
  for (let row = 0; row < 2; row++) {
    for (let i = -3; i <= 3; i++) {
      if (row === 1 && Math.abs(i) === 3) continue;
      const f = cone(0.1, 0.58 - row * 0.12, feather, 0, 0, 0);
      f.position.set(i * 0.09, 0.66 + row * 0.05, -0.33 - row * 0.05);
      f.rotation.x = -0.92;
      f.rotation.z = i * 0.21;
      f.scale.set(1.6, 1, 0.3);
      g.add(f);
    }
  }
  // S-curved neck: two segments up to the blue head.
  const neckLow = cyl(0.07, 0.09, 0.3, 0x87a8ba, 0, 0.72, 0.24);
  neckLow.rotation.x = 0.3; g.add(neckLow);
  const neckUp = cyl(0.05, 0.065, 0.26, 0x9db8c4, 0, 0.92, 0.31);
  neckUp.rotation.x = 0.12; g.add(neckUp);
  g.add(ball(0.10, 0xaecad8, 0, 1.06, 0.36)); // head
  g.add(ball(0.045, 0xc23b2e, 0, 1.12, 0.33, 1, 1.3, 1)); // snood over the beak
  const beakTop = cone(0.045, 0.15, 0xe8a13c, 0, 1.04, 0.48);
  beakTop.rotation.x = Math.PI / 2 - 0.15; g.add(beakTop);
  const beakLow = cone(0.032, 0.1, 0xd18a2a, 0, 0.99, 0.45);
  beakLow.rotation.x = Math.PI / 2 + 0.25; g.add(beakLow);
  g.add(ball(0.042, 0xc23b2e, 0, 0.93, 0.42, 1, 1.7, 1)); // wattle
  for (const s of [-1, 1]) { // eyes with a glint
    g.add(ball(0.03, 0x14100c, s * 0.075, 1.09, 0.42));
    g.add(ball(0.011, 0xffffff, s * 0.085, 1.11, 0.445));
  }
  // Layered wings hugging the body.
  for (const s of [-1, 1]) {
    const wing = ball(0.21, feather, s * 0.32, 0.47, -0.02, 0.34, 1, 1.45);
    wing.rotation.z = s * 0.28;
    g.add(wing);
    const wingLow = ball(0.16, dark, s * 0.33, 0.3, -0.04, 0.3, 0.8, 1.3);
    wingLow.rotation.z = s * 0.35;
    g.add(wingLow);
  }
  // Legs with three-toed feet.
  for (const s of [-1, 1]) {
    g.add(cyl(0.02, 0.02, 0.3, 0xd9a441, s * 0.12, 0.16, 0.02, 6));
    for (let tI = -1; tI <= 1; tI++) {
      const toe = box(0.035, 0.03, 0.13, 0xd9a441, s * 0.12 + tI * 0.045, 0.015, 0.08);
      toe.rotation.y = tI * 0.5;
      g.add(toe);
    }
  }
  return g;
}

// ---- First-person viewmodel: beak + wattle + two wings, camera-parented ----
export function buildViewmodel() {
  // Small and low: a two-tone beak tip at bottom-centre and feathered wing
  // edges at the bottom corners — enough to read "I am the turkey".
  const g = new THREE.Group();
  const feather = MAT.feather();
  const beak = cone(0.032, 0.21, 0xe8a13c, 0, -0.225, -0.52);
  beak.rotation.x = -Math.PI / 2 + 0.1;
  g.add(beak);
  const beakLow = cone(0.02, 0.12, 0xd18a2a, 0, -0.245, -0.47);
  beakLow.rotation.x = -Math.PI / 2 + 0.35;
  g.add(beakLow);
  g.add(ball(0.034, 0xc23b2e, 0, -0.255, -0.42, 1, 1.6, 1)); // wattle under the beak
  const wings = {};
  for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.31, -0.3, -0.18);
    const wing = ball(0.19, feather, s * 0.1, -0.04, -0.02, 0.3, 0.7, 1.3);
    wing.rotation.z = s * -0.45;
    pivot.add(wing);
    const tips = cone(0.07, 0.22, 0x8a6844, s * 0.22, -0.09, -0.13);
    tips.rotation.x = Math.PI / 2.3;
    pivot.add(tips);
    g.add(pivot);
    wings[s < 0 ? 'left' : 'right'] = pivot;
  }
  g.userData.wings = wings;
  return g;
}

// ---- The farmer: plaid shirt, denim overalls, a face with a moustache ----
export function buildFarmer() {
  const g = new THREE.Group();
  const skin = 0xe0aa7e, straw = 0xe3c26a;
  const plaid = MAT.plaid(), denim = MAT.denim(), steel = MAT.steel();
  const parts = { legs: [], arms: [] };
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.17, 0.98, 0);
    const thigh = cyl(0.115, 0.1, 0.95, denim, 0, -0.47, 0, 10);
    leg.add(thigh);
    leg.add(box(0.22, 0.13, 0.38, 0x4a3520, 0, -0.94, 0.06)); // boot
    leg.add(box(0.23, 0.05, 0.4, 0x2e2013, 0, -1.0, 0.06));
    g.add(leg); parts.legs.push(leg);
  }
  // Belly and overalls: rounded torso, bib, straps and buttons.
  g.add(ball(0.35, denim, 0, 1.28, 0.02, 1.18, 1.08, 0.78));
  g.add(box(0.46, 0.5, 0.06, denim, 0, 1.48, 0.25)); // bib front
  for (const s of [-1, 1]) {
    g.add(box(0.09, 0.42, 0.05, denim, s * 0.16, 1.72, 0.23)); // straps
    g.add(cyl(0.035, 0.035, 0.02, 0xd9a441, s * 0.16, 1.56, 0.29, 8)); // buttons
  }
  g.add(ball(0.37, plaid, 0, 1.68, 0, 1.28, 0.52, 0.62)); // broad plaid shoulders
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.42, 1.8, 0);
    const upper = cyl(0.085, 0.075, 0.5, plaid, 0, -0.24, 0, 9);
    arm.add(upper);
    arm.add(cyl(0.07, 0.065, 0.34, skin, 0, -0.62, 0, 9)); // rolled sleeve: bare forearm
    arm.add(ball(0.095, skin, 0, -0.85, 0)); // hand
    g.add(arm); parts.arms.push(arm);
  }
  // Head: ears, nose, moustache, brows, eyes — and the straw hat.
  g.add(ball(0.185, skin, 0, 2.04, 0));
  g.add(ball(0.06, skin, 0, 2.01, 0.17, 0.8, 0.8, 1)); // nose
  for (const s of [-1, 1]) {
    g.add(ball(0.048, skin, s * 0.18, 2.04, 0, 0.5, 1, 1)); // ears
    g.add(ball(0.026, 0x1a120a, s * 0.068, 2.08, 0.165)); // eyes
    g.add(ball(0.01, 0xffffff, s * 0.076, 2.09, 0.185)); // glint
    const brow = box(0.085, 0.028, 0.02, 0x6e5636, s * 0.068, 2.145, 0.17);
    brow.rotation.z = -s * 0.3; // angled down: he looks cross
    g.add(brow);
  }
  const mo = box(0.155, 0.045, 0.03, 0x6e5636, 0, 1.945, 0.18); // moustache
  g.add(mo);
  g.add(cyl(0.315, 0.34, 0.05, straw, 0, 2.19, 0, 16)); // hat brim
  g.add(cyl(0.165, 0.19, 0.18, straw, 0, 2.27, 0, 12)); // hat crown
  g.add(cyl(0.195, 0.195, 0.05, 0xb03a2e, 0, 2.205, 0, 12)); // hat band
  // The carving fork, raised in his right hand: steel, long prongs.
  const fork = new THREE.Group();
  fork.position.set(0.42, 0.92, 0.14);
  fork.add(cyl(0.028, 0.028, 0.34, MAT.wood(), 0, 0, 0, 7));
  fork.add(cyl(0.05, 0.05, 0.07, steel, 0, 0.2, 0, 8));
  for (const s of [-1, 1]) fork.add(box(0.022, 0.42, 0.022, steel, s * 0.04, 0.44, 0));
  fork.rotation.x = -0.6;
  g.add(fork);
  g.userData.parts = parts;
  return g;
}

// Animate the farmer's walk: legs and arms swing, body bobs, slight lean-in.
export function animateFarmer(g, t, speedFactor, stunned) {
  const p = g.userData.parts;
  if (!p) return;
  const swing = stunned ? 0 : Math.sin(t * (6 + speedFactor * 4)) * (0.35 + speedFactor * 0.3);
  p.legs[0].rotation.x = swing; p.legs[1].rotation.x = -swing;
  p.arms[0].rotation.x = -swing * 0.8; p.arms[1].rotation.x = swing * 0.8;
  g.position.y = Math.abs(Math.sin(t * (6 + speedFactor * 4))) * 0.05;
  g.rotation.x = stunned ? 0 : 0.07 + speedFactor * 0.03; // leaning into the hunt
  if (stunned) g.rotation.z = Math.sin(t * 30) * 0.04;
  else g.rotation.z = 0;
}

// ---- Hazards and props ----
export function buildOven(scale = 1) {
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x3d3d44, roughness: 0.45, metalness: 0.6 });
  g.add(box(1.7, 1.5, 1.1, iron, 0, 0.75, 0));
  g.add(box(1.78, 0.1, 1.18, iron, 0, 1.52, 0)); // top rim
  const mouth = box(1.3, 0.9, 0.1, 0x140a05, 0, 0.68, 0.56);
  g.add(mouth);
  const fire = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 0.76),
    new THREE.MeshBasicMaterial({ map: flameTexture(), transparent: true }),
  );
  fire.position.set(0, 0.62, 0.6);
  fire.name = 'fire';
  g.add(fire);
  for (let i = 0; i < 3; i++) { // flame tongues over the mouth
    const f = cone(0.12, 0.46, i % 2 ? 0xffa03c : 0xff7a26, -0.34 + i * 0.34, 0.5, 0.62);
    f.material = new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffa03c : 0xff7a26 });
    f.name = 'flame';
    g.add(f);
  }
  // Rivets and a handle rail, for a manufactured look.
  for (const s of [-1, 1]) for (const yy of [0.25, 1.25]) {
    g.add(ball(0.03, iron, s * 0.78, yy, 0.56));
  }
  g.add(cyl(0.035, 0.035, 1.4, MAT.steel(), 0, 1.18, 0.6, 8)).children;
  g.children[g.children.length - 1].rotation.z = Math.PI / 2;
  g.add(cyl(0.1, 0.12, 0.85, 0x2c2c30, -0.6, 1.95, -0.2, 9)); // chimney pipe
  for (let i = 0; i < 4; i++) g.add(cyl(0.17, 0.17, 0.05, 0x222226, -0.55 + (i % 2) * 1.1, 1.6, -0.3 + Math.floor(i / 2) * 0.6, 12));
  g.scale.setScalar(scale);
  g.userData.fire = fire;
  return g;
}

export function buildKnifeSpinner() {
  // A carving knife sweeping like a fan at turkey height: the blade rotates
  // in the vertical plane, its tip passing just over the ground.
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(0.2, 2.3, 0.2, wood, 0, 1.15, 0)); // post
  g.add(box(0.74, 0.15, 0.74, wood, 0, 0.07, 0)); // base
  const rotor = new THREE.Group();
  rotor.position.set(0, 1.18, 0.12);
  const blade = box(2.6, 0.34, 0.045, MAT.steel(), 0, 0, 0);
  rotor.add(blade);
  const edge = box(2.6, 0.07, 0.05, 0xf2f4f8, 0, -0.16, 0); // bright cutting edge
  rotor.add(edge);
  rotor.add(box(0.66, 0.15, 0.1, wood, -1.58, 0, 0)); // handle on one end
  rotor.add(ball(0.12, 0xb03a2e, 0, 0, 0)); // hub
  g.add(rotor);
  g.userData.rotor = rotor;
  return g;
}

export function buildThrownKnife() {
  const g = new THREE.Group();
  g.add(box(0.05, 0.44, 0.11, MAT.steel(), 0, 0.24, 0));
  g.add(box(0.06, 0.2, 0.06, MAT.wood(), 0, -0.08, 0));
  return g;
}

export function buildCorn(golden = false) {
  const g = new THREE.Group();
  const cobMat = golden
    ? new THREE.MeshStandardMaterial({ color: 0xffd34d, roughness: 0.5, emissive: 0x8a5f00, emissiveIntensity: 0.55 })
    : mat(PALETTE.cornYellow, 0.6);
  const cob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.095, 0.44, 9), cobMat);
  cob.position.y = 0.26; cob.rotation.z = 0.4; cob.castShadow = true;
  g.add(cob);
  const husk = cone(0.13, 0.32, 0x7d8f3a, 0, 0.08, 0);
  husk.rotation.x = Math.PI;
  g.add(husk);
  const husk2 = cone(0.1, 0.26, 0x93a844, 0.08, 0.1, 0.04);
  husk2.rotation.x = Math.PI - 0.4;
  g.add(husk2);
  return g;
}

export function buildHayBale() {
  const g = new THREE.Group();
  const hayMat = tmat(woodTexture('#d9b45c', ''), 1);
  hayMat.color = new THREE.Color(0xd9b45c);
  const bale = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.92, 16), hayMat);
  bale.rotation.z = Math.PI / 2;
  bale.position.y = 0.56;
  bale.castShadow = true; bale.receiveShadow = true;
  g.add(bale);
  // Twine bands.
  for (const s of [-0.28, 0.28]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.565, 0.018, 6, 20), mat(0x8a6a34));
    band.rotation.y = Math.PI / 2;
    band.position.set(s, 0.56, 0);
    g.add(band);
  }
  return g;
}

export function buildCrate() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(0.85, 0.85, 0.85, wood, 0, 0.43, 0));
  g.add(box(0.9, 0.1, 0.9, wood, 0, 0.86, 0));
  g.add(box(0.9, 0.1, 0.9, wood, 0, 0.06, 0));
  for (const s of [-1, 1]) { // corner battens
    g.add(box(0.09, 0.85, 0.09, wood, s * 0.4, 0.43, 0.4));
    g.add(box(0.09, 0.85, 0.09, wood, s * 0.4, 0.43, -0.4));
  }
  return g;
}

export function buildPumpkin(r = 0.32) {
  const g = new THREE.Group();
  const pumpkinMat = new THREE.MeshStandardMaterial({ color: PALETTE.pumpkin, roughness: 0.55 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), pumpkinMat);
  body.position.y = r * 0.85; body.scale.set(1, 0.85, 1);
  body.castShadow = true;
  g.add(body);
  for (let i = 0; i < 5; i++) { // ribbed grooves
    const rib = new THREE.Mesh(new THREE.TorusGeometry(r * 0.86, r * 0.045, 5, 14), mat(0xc96a24));
    rib.position.y = r * 0.85;
    rib.rotation.y = (i / 5) * Math.PI;
    rib.scale.y = 1;
    g.add(rib);
  }
  const stem = cyl(0.04, 0.055, 0.15, 0x4a6030, 0, r * 1.72, 0, 7);
  stem.rotation.z = 0.25;
  g.add(stem);
  return g;
}

export function buildRoastingPan() {
  const g = new THREE.Group();
  const panMat = new THREE.MeshStandardMaterial({ color: 0x9aa0ab, roughness: 0.35, metalness: 0.8 });
  const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.7, 0.17, 20), panMat);
  pan.position.y = 0.09; pan.castShadow = true;
  g.add(pan);
  g.add(box(0.32, 0.06, 0.09, panMat, 0.98, 0.11, 0));
  g.add(box(0.32, 0.06, 0.09, panMat, -0.98, 0.11, 0));
  return g;
}

// A scarecrow in a plaid shirt — farmyard dressing with a wink: it wears
// the farmer's clothes, and the crows ignore it completely.
export function buildScarecrow() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(cyl(0.06, 0.07, 2.6, wood, 0, 1.3, 0, 7));
  g.add(box(1.5, 0.09, 0.09, wood, 0, 2.0, 0)); // crossbar arms
  g.add(ball(0.3, MAT.plaid(), 0, 1.62, 0, 1, 1.15, 0.7)); // stuffed shirt body
  for (const s of [-1, 1]) {
    const sleeve = cyl(0.06, 0.075, 0.72, MAT.plaid(), s * 0.42, 2.0, 0, 7);
    sleeve.rotation.z = Math.PI / 2;
    g.add(sleeve);
    g.add(cone(0.07, 0.22, 0xd9b45c, s * 0.82, 1.98, 0, 6)).children; // straw hands
    g.children[g.children.length - 1].rotation.z = s * Math.PI / 2;
  }
  g.add(ball(0.19, 0xd9b45c, 0, 2.28, 0)); // straw head
  g.add(cyl(0.3, 0.33, 0.05, 0xe3c26a, 0, 2.44, 0, 12)); // hat brim
  g.add(cyl(0.16, 0.18, 0.16, 0xe3c26a, 0, 2.53, 0, 10));
  g.add(ball(0.028, 0x1a120a, 0.07, 2.3, 0.17));
  g.add(ball(0.028, 0x1a120a, -0.07, 2.3, 0.17));
  return g;
}

// ---- Mission items ----
export function buildKey() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.3, metalness: 0.85 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 8, 18), gold);
  ring.position.y = 0.1;
  g.add(ring);
  g.add(box(0.035, 0.17, 0.02, gold, 0, 0.0, 0));
  g.add(box(0.07, 0.03, 0.02, gold, 0.03, -0.05, 0));
  g.add(box(0.055, 0.03, 0.02, gold, 0.02, -0.09, 0));
  return g;
}

export function buildCutters() {
  const g = new THREE.Group();
  const steel = MAT.steel();
  for (const s of [-1, 1]) {
    const jaw = box(0.05, 0.3, 0.03, steel, s * 0.045, 0.22, 0);
    jaw.rotation.z = -s * 0.16;
    g.add(jaw);
    const handle = cyl(0.028, 0.032, 0.34, 0xb03a2e, s * 0.085, -0.08, 0, 8);
    handle.rotation.z = s * 0.22;
    g.add(handle);
  }
  g.add(ball(0.045, steel, 0, 0.08, 0));
  return g;
}

// ---- The front door: leaf, chain and padlock, all animatable ----
export function buildFrontDoor() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  const pivot = new THREE.Group(); // hinge at the left jamb
  pivot.position.set(-0.9, 0, 0);
  const leaf = box(1.8, 3.0, 0.12, wood, 0.9, 1.5, 0);
  pivot.add(leaf);
  pivot.add(box(1.5, 0.14, 0.05, wood, 0.9, 2.5, 0.09));
  pivot.add(box(1.5, 0.14, 0.05, wood, 0.9, 0.5, 0.09));
  const knob = ball(0.06, MAT.steel(), 1.62, 1.45, 0.12);
  pivot.add(knob);
  g.add(pivot);
  // The chain: a sagging run of torus links across the leaf.
  const chain = new THREE.Group();
  const linkMat = new THREE.MeshStandardMaterial({ color: 0x777d88, roughness: 0.4, metalness: 0.8 });
  for (let i = 0; i < 9; i++) {
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 6, 12), linkMat);
    const fx = i / 8;
    link.position.set(-0.75 + fx * 1.5, 1.78 - Math.sin(fx * Math.PI) * 0.16, 0.13);
    link.rotation.y = (i % 2) * Math.PI / 2;
    chain.add(link);
  }
  g.add(chain);
  // The padlock.
  const lock = new THREE.Group();
  lock.add(box(0.24, 0.3, 0.1, new THREE.MeshStandardMaterial({ color: 0x8a6a20, roughness: 0.35, metalness: 0.8 }), 0, 0, 0));
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 6, 12, Math.PI), linkMat);
  shackle.position.y = 0.16;
  lock.add(shackle);
  lock.position.set(0.1, 1.62, 0.16);
  g.add(lock);
  g.userData = { pivot, chain, lock };
  return g;
}

// ---- House furniture ----
export function buildWardrobe() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(1.9, 2.6, 0.75, wood, 0, 1.3, 0));
  g.add(box(0.86, 2.3, 0.05, wood, -0.46, 1.3, 0.39));
  g.add(box(0.86, 2.3, 0.05, wood, 0.46, 1.3, 0.39));
  g.add(ball(0.04, MAT.steel(), -0.08, 1.3, 0.43));
  g.add(ball(0.04, MAT.steel(), 0.08, 1.3, 0.43));
  g.add(box(2.0, 0.12, 0.85, wood, 0, 2.66, 0));
  // A drawer at the base that slides open when searched.
  const drawer = box(1.6, 0.34, 0.6, wood, 0, 0.2, 0.05);
  g.add(drawer);
  g.userData.drawer = drawer;
  return g;
}

export function buildBed() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(2.1, 0.28, 3.1, wood, 0, 0.42, 0)); // frame
  const mattress = box(2.0, 0.24, 2.95, 0xe8e0cc, 0, 0.66, 0);
  g.add(mattress);
  const blanket = box(2.02, 0.1, 1.9, MAT.plaid(), 0, 0.76, 0.45);
  g.add(blanket);
  g.add(box(0.85, 0.16, 0.5, 0xf5efdd, -0.45, 0.8, -1.15)); // pillows
  g.add(box(0.85, 0.16, 0.5, 0xf5efdd, 0.45, 0.8, -1.15));
  g.add(box(2.1, 1.1, 0.12, wood, 0, 0.9, -1.58)); // headboard
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.12, 0.3, 0.12, wood, sx * 0.95, 0.15, sz * 1.45));
  return g;
}

export function buildSofa() {
  const g = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ ...photoPBR('brown_leather', 1, 1), roughness: 1 });
  g.add(box(2.6, 0.5, 1.05, leather, 0, 0.45, 0));
  g.add(box(2.6, 0.75, 0.28, leather, 0, 0.95, -0.4));
  for (const s of [-1, 1]) g.add(box(0.3, 0.35, 1.05, leather, s * 1.15, 0.85, 0));
  g.add(box(1.15, 0.14, 0.85, leather, -0.6, 0.74, 0.05));
  g.add(box(1.15, 0.14, 0.85, leather, 0.6, 0.74, 0.05));
  return g;
}

export function buildDrawerUnit(w = 1.5) {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(w, 0.95, 0.55, wood, 0, 0.48, 0));
  const drawer = box(w - 0.2, 0.3, 0.45, wood, 0, 0.68, 0.06);
  g.add(drawer);
  g.add(ball(0.035, MAT.steel(), 0, 0.68, 0.32));
  g.add(box(w - 0.2, 0.3, 0.03, wood, 0, 0.28, 0.28));
  g.userData.drawer = drawer;
  return g;
}

export function buildBookshelf() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(1.6, 2.3, 0.4, wood, 0, 1.15, 0));
  const bookCols = [0xa63d2a, 0x33549e, 0x7d8f3a, 0xd9a441, 0x7a4a6e, 0xb06a35];
  for (let shelf = 0; shelf < 3; shelf++) {
    g.add(box(1.45, 0.05, 0.34, wood, 0, 0.55 + shelf * 0.62, 0.22));
    for (let i = 0; i < 6; i++) {
      const h = 0.34 + ((i * 7 + shelf * 3) % 4) * 0.045;
      g.add(box(0.09, h, 0.24, bookCols[(i + shelf * 2) % bookCols.length], -0.6 + i * 0.21, 0.58 + shelf * 0.62 + h / 2, 0.22));
    }
  }
  return g;
}

export function buildDiningTable() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(3.4, 0.12, 1.7, wood, 0, 0.95, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.14, 0.95, 0.14, wood, sx * 1.5, 0.48, sz * 0.7));
  // The set Thanksgiving table: cloth, plates, and the dreaded centrepiece.
  const cloth = box(3.0, 0.05, 1.35, 0xf3ead6, 0, 1.03, 0);
  g.add(cloth);
  for (let i = -1; i <= 1; i++) g.add(cyl(0.3, 0.3, 0.04, 0xffffff, i * 1.05, 1.08, 0.35, 14));
  for (let i = -1; i <= 1; i++) g.add(cyl(0.3, 0.3, 0.04, 0xffffff, i * 1.05, 1.08, -0.35, 14));
  return g;
}

export function buildChair() {
  const g = new THREE.Group();
  const wood = MAT.wood();
  g.add(box(0.5, 0.06, 0.5, wood, 0, 0.55, 0));
  g.add(box(0.5, 0.75, 0.06, wood, 0, 0.95, -0.22));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(box(0.06, 0.55, 0.06, wood, sx * 0.2, 0.28, sz * 0.2));
  return g;
}

export function buildLamp() {
  const g = new THREE.Group();
  g.add(cyl(0.16, 0.2, 0.05, 0x4a3520, 0, 0.03, 0, 10));
  g.add(cyl(0.025, 0.025, 0.55, 0x4a3520, 0, 0.3, 0, 6));
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.24, 12, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9c3a, emissiveIntensity: 0.9, side: THREE.DoubleSide }),
  );
  shade.position.y = 0.62;
  g.add(shade);
  return g;
}

export function buildCage(doorOpen = true) {
  // An iron-bar cage. The player's door hangs open (somebody forgot
  // to latch it); a prisoner's door stays shut.
  const g = new THREE.Group();
  const iron = new THREE.MeshStandardMaterial({ color: 0x43434c, roughness: 0.48, metalness: 0.85 });
  const post = (x, z) => g.add(box(0.07, 1.36, 0.07, iron, x, 0.68, z));
  post(-0.62, -0.62); post(0.62, -0.62); post(-0.62, 0.62); post(0.62, 0.62);
  g.add(box(1.31, 0.07, 1.31, iron, 0, 1.35, 0));            // lid
  g.add(box(1.31, 0.05, 0.05, iron, 0, 0.72, -0.62));       // mid rails
  g.add(box(0.05, 0.05, 1.31, iron, -0.62, 0.72, 0));
  g.add(box(0.05, 0.05, 1.31, iron, 0.62, 0.72, 0));
  g.add(box(1.31, 0.05, 0.05, iron, 0, 0.04, -0.62));       // bottom rails
  g.add(box(0.05, 0.05, 1.31, iron, -0.62, 0.04, 0));
  g.add(box(0.05, 0.05, 1.31, iron, 0.62, 0.04, 0));
  const bar = (parent, x, z) => parent.add(cyl(0.021, 0.021, 1.26, iron, x, 0.68, z, 6));
  for (const b of [-0.465, -0.31, -0.155, 0, 0.155, 0.31, 0.465]) {
    bar(g, b, -0.62);                                        // back bars (x varies)
    bar(g, -0.62, b);                                        // side bars (z varies)
    bar(g, 0.62, b);
  }
  // The door: a barred panel on the front (+z), hinged open.
  const door = new THREE.Group();
  door.position.set(-0.62, 0, 0.62);
  door.add(box(1.24, 0.05, 0.05, iron, 0.62, 1.28, 0));
  door.add(box(1.24, 0.05, 0.05, iron, 0.62, 0.72, 0));
  door.add(box(1.24, 0.05, 0.05, iron, 0.62, 0.06, 0));
  for (const b of [0.155, 0.31, 0.465, 0.62, 0.775, 0.93, 1.085]) bar(door, b, 0);
  door.rotation.y = doorOpen ? -0.9 : 0;
  g.add(door);
  return g;
}

export { mat, box, ball, cone, cyl, tmat };
