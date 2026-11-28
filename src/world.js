// FIRST BEAK — the farmstead: a barn, a two-storey house and a garage,
// modelled in Blender and loaded as GLB. Collision boxes, sight blockers
// and floor heights are derived from the model's own geometry, and the
// gameplay data (search containers, hiding spots, patrol graph, the
// chained front door) is authored against the same layout, so what you
// see is exactly what you collide with.

import * as THREE from 'three';
import { GLTFLoader } from '../vendor/three/gltfloader.min.js';
import { HOUSE, PALETTE } from './config.js';
import { buildFrontDoor, buildCage, box, cyl, cone } from './models.js';
import { photoPBR, dirtTexture, grassTexture, soilTexture } from './textures.js';
import { seededRandom } from './random.js';

// Colliders are circles {x, z, r} or boxes {minX, maxX, minZ, maxZ}; both
// may carry minY/maxY — a box only blocks a body whose height span
// overlaps it, so you can walk under the upstairs floor and over a kerb.
export function resolveCollisions(pos, radius, colliders, height = 0.62) {
  for (const c of colliders) {
    if (c.minY !== undefined && (pos.y + height < c.minY + 0.03 || pos.y > c.maxY - 0.03)) continue;
    if (c.r !== undefined) {
      const dx = pos.x - c.x, dz = pos.z - c.z;
      const rr = c.r + radius;
      const d2 = dx * dx + dz * dz;
      if (d2 < rr * rr && d2 > 1e-6) {
        const d = Math.sqrt(d2);
        pos.x = c.x + (dx / d) * rr;
        pos.z = c.z + (dz / d) * rr;
      }
    } else {
      const nx = Math.max(c.minX, Math.min(pos.x, c.maxX));
      const nz = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
      const dx = pos.x - nx, dz = pos.z - nz;
      const d2 = dx * dx + dz * dz;
      if (d2 < radius * radius) {
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          pos.x = nx + (dx / d) * radius;
          pos.z = nz + (dz / d) * radius;
        } else {
          const exits = [
            { d: pos.x - c.minX, x: c.minX - radius, z: pos.z },
            { d: c.maxX - pos.x, x: c.maxX + radius, z: pos.z },
            { d: pos.z - c.minZ, x: pos.x, z: c.minZ - radius },
            { d: c.maxZ - pos.z, x: pos.x, z: c.maxZ + radius },
          ].sort((a, b) => a.d - b.d);
          pos.x = exits[0].x; pos.z = exits[0].z;
        }
      }
    }
  }
}

// Line of sight between two 3D points, blocked by losBoxes (walls and
// floor slabs, each with a height span). Sampled along the segment.
export function hasLineOfSight(ax, ay, az, bx, by, bz, losBoxes) {
  const dist = Math.hypot(bx - ax, by - ay, bz - az);
  const steps = Math.max(1, Math.ceil(dist / 0.4));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
    for (const w of losBoxes) {
      // Thin slabs get no vertical inflation: sight lines up a stairwell
      // graze the landing edge and must not be eaten by the margin.
      const yi = (w.maxY - w.minY) < 0.3 ? 0 : 0.05;
      if (x > w.minX - 0.1 && x < w.maxX + 0.1 && z > w.minZ - 0.1 && z < w.maxZ + 0.1
        && y > w.minY - yi && y < w.maxY + yi) return false;
    }
  }
  return true;
}

// ---- floor heights: ground, the house's upper floor, the barn loft, and
// the two stair ramps. Returns the highest standing surface at (x, z)
// that is reachable from curY (you cannot land on a floor far above you,
// and walking under the loft keeps you on the ground). ----
const inRect = (x, z, a, b, c, d) => x >= a && x <= c && z >= b && z <= d;
export function groundHeight(x, z, curY = 0) {
  let best = 0;
  const offer = (h) => { if (h <= curY + 0.6 && h > best) best = h; };
  // House upper floor (slabs, top at 3.45).
  if (inRect(x, z, 1.5, -7, 13.4, 7) || inRect(x, z, 13.4, -1.4, 18.5, 7)
    || inRect(x, z, 13.4, -7, 14.4, -1.4)) offer(3.45);
  // Barn loft (top at 3.70).
  if (inRect(x, z, -18.5, -1.2, 1.5, 7)) offer(3.70);
  // House stairs: ramp along the front of the hall, rising westward.
  if (inRect(x, z, 14.4, -7, 18.0, -5.9)) offer(Math.min(3.45, Math.max(0, (18.0 - x) / 3.6 * 3.45)));
  // Barn loft stairs: ramp inside the pen, rising toward the back.
  if (inRect(x, z, 0.33, -6.41, 1.28, -1.37)) offer(Math.min(3.70, Math.max(0, (z + 6.41) / 5.04 * 3.70)));
  return best;
}

const F2 = 3.45, LOFT = 3.70;

export async function buildWorld(scene, seed = 7) {
  const rng = seededRandom(seed);
  const loader = new GLTFLoader();
  const load = (u) => new Promise((res, rej) => loader.load(u, (g) => res(g), undefined, rej));
  const [farmGltf, turkeyGltf, farmerGltf] = await Promise.all([
    load('assets/farm.glb'), load('assets/turkey.glb'), load('assets/farmer.glb'),
  ]);

  const colliders = [];
  const losWalls = [];
  const hazards = [];
  const hideZones = [];
  const containers = [];
  const flickers = [];
  const flickerLights = [];
  const smokes = [];
  const world = new THREE.Group();
  scene.add(world);

  // ---------- the farm model ----------
  const farm = farmGltf.scene;
  world.add(farm);

  // Photo-texture skins for the model's plain materials: the same photo
  // PBR sets the old house used, so the farm reads as photographed wood
  // and plaster in game light instead of flat colour.
  const plasterMat = new THREE.MeshStandardMaterial({ ...photoPBR('grey_plaster_02', 4, 1), roughness: 1 });
  plasterMat.color.setScalar(1.12);
  const plankMat = new THREE.MeshStandardMaterial({ ...photoPBR('brown_planks_05', 4, 1.4), roughness: 1 });
  const woodMat = new THREE.MeshStandardMaterial({ ...photoPBR('brown_planks_05', 1, 1), roughness: 1 });
  const floorWoodMat = new THREE.MeshStandardMaterial({ ...photoPBR('wood_floor_worn', 6, 6), roughness: 1 });
  const loftWoodMat = new THREE.MeshStandardMaterial({ ...photoPBR('brown_planks_05', 7, 3), roughness: 1 });
  const leatherMat = new THREE.MeshStandardMaterial({ ...photoPBR('brown_leather', 1, 1), roughness: 1 });
  const remap = (name) => {
    if (/^WallSeg|^WallBackH|^WallEastH|^HouseGable/.test(name)) return plasterMat;
    if (/^Wall(Back|Left|Right|Front)|^Garage(Back|East|Front)|^Gable/.test(name)) return plankMat;
    if (/^Floor2/.test(name)) return floorWoodMat;
    if (/^LoftFloor/.test(name)) return loftWoodMat;
    if (/^Sofa/.test(name)) return leatherMat;
    if (/^(Dine|Coffee|Desk|Bench|Counter|Shelf|Crate|Bed|Wardrobe|ToolBoard|Stall|Pen|Door$|GarageDoor|Toolbox)/.test(name)) return woodMat;
    return null;
  };

  // PenRail.002/.005 are the pen's WEST rails: hidden so the pen opens
  // into the barn — as modelled, its only opening faced the house wall
  // 0.4 m away and sealed the pen (and the loft stairs inside it) off
  // from both characters. Post.005 is the barn's centre post — it
  // stands dead in the middle of the sliding-door opening, so it goes
  // too (the door rail above the opening still reads fine).
  // NOTE: three's GLTFLoader strips dots from node names, so in the
  // loaded scene these are 'PenRail002', 'PenRail005', 'Post005'.
  const HIDE_MESH = new Set(['FrontDoor', 'DoorKnob', 'PenRail002', 'PenRail005', 'Post005']);
  // Stringer: the loft staircase's sloped carriage — its bounding box
  // spans the whole ramp full-height and would wall the stairs off.
  const SKIP_RE = /Roof|FireWin|HangRail|Platter|RoastBody|Jar|ToolBit|Trophy|FeatherPile|WindowFrame|WinFrame|Stringer/;
  farm.updateMatrixWorld(true);
  const bb = new THREE.Box3();
  farm.traverse((o) => {
    if (!o.isMesh) return;
    if (HIDE_MESH.has(o.name)) { o.visible = false; return; }
    const m = remap(o.name);
    if (m) o.material = m;
    o.receiveShadow = true;
    bb.setFromObject(o);
    const h = bb.max.y - bb.min.y;
    if (h > 0.3) o.castShadow = true;
    if (SKIP_RE.test(o.name)) return;
    if (/^Floor2|^LoftFloor/.test(o.name)) {
      losWalls.push({ minX: bb.min.x, maxX: bb.max.x, minZ: bb.min.z, maxZ: bb.max.z, minY: bb.min.y, maxY: bb.max.y });
      return;
    }
    if (/Step/.test(o.name) || /^GarageFloor/.test(o.name)) return;
    const w = bb.max.x - bb.min.x, d = bb.max.z - bb.min.z;
    if (h < 0.4) return;                              // tabletops, seat cushions
    if (Math.max(w, d) < 0.09 && h < 1.0) return;     // knobs and pegs
    const box3d = { minX: bb.min.x, maxX: bb.max.x, minZ: bb.min.z, maxZ: bb.max.z, minY: bb.min.y, maxY: bb.max.y };
    colliders.push(box3d);
    if (h >= 1.15 || /^Wall/.test(o.name)) losWalls.push(box3d);
  });
  // The oven's fire window flickers.
  farm.traverse((o) => { if (o.name === 'FireWinH') flickers.push(o); });

  // Both sliding doors were modelled parked OPEN. The garage door
  // is shut for good (its opening gets a collider below); the barn
  // door is shut and padlocked — the padlock key opens it, making
  // it the second way out (game.js runs the interaction).
  const barnDoorMeshes = [];
  farm.traverse((o) => {
    if (/^(Door|DoorBrace)\d*$/.test(o.name)) {
      o.position.x -= 5.2;
      o.userData.closedX = o.position.x;
      barnDoorMeshes.push(o);
    }
    if (/^GarageDoor(Brace)?\d*$/.test(o.name)) o.position.x -= 2.9;
  });

  // Manual colliders where the auto-pass is wrong: fence lines of the
  // pen and stalls (thin rails), the two workbenches, the tractor, the
  // head ends of the beds (the rest of each bed is crawl-under space).
  const solidBox = (minX, minZ, maxX, maxZ, minY = 0, maxY = 3, los = false) => {
    const b = { minX, maxX, minZ, maxZ, minY, maxY };
    colliders.push(b);
    if (los) losWalls.push(b);
    return b;
  };
  solidBox(-6.0, -2.32, 1.1, -2.08, 0, 1.05);            // pen, front rail line
  solidBox(-6.0, -6.52, 1.1, -6.28, 0, 1.05);            // pen, back rail line
  // (No west pen rail collider: that side is the pen's open gate.)
  solidBox(-18.45, 3.52, -10.6, 3.68, 0, 1.5);           // stall fronts (east stall left open)
  solidBox(-18.45, -1.85, -17.55, 0.85, 0, 1.0);         // barn workbench
  solidBox(19.0, 0.2, 22.4, 1.0, 0, 0.96);               // garage workbench
  solidBox(20.75, -3.3, 23.6, -1.3, 0, 1.45);            // the tractor
  // Staircase curbs: a low solid under each ramp's high side, so
  // neither character can walk into the ramp volume sideways at
  // ground level (the steps are floor, not colliders — without this
  // you can slip under the staircase and strand yourself beneath it).
  // On the ramp your feet are above the curb top before it starts.
  solidBox(14.4, -7.0, 16.9, -5.9, 0, 0.5);              // house stairs, under-ramp
  solidBox(0.33, -5.36, 1.28, -1.37, 0, 0.45);           // loft stairs, under-ramp
  // (Curb tops stay below the ramp surface at the curb's face, so a
  // climber's feet clear the collision skip test before his circle
  // reaches the face — a taller curb freezes him at its doorstep.)
  solidBox(3.05, -6.15, 5.15, -5.45, F2, F2 + 0.9);       // master bed, head end
  solidBox(2.90, 5.15, 4.90, 5.85, F2, F2 + 0.9);         // bedroom 2 bed, head end
  solidBox(8.70, -6.05, 10.70, -5.35, F2, F2 + 0.9);      // bedroom 3 bed, head end
  // Landing + loft railings: the modelled rails are thin posts and
  // a top bar — both slip through the auto-pass above (the posts
  // are < 0.09 m wide, the bar < 0.4 m tall) — so the guard lines
  // get solid colliders of their own, with a gap where the house
  // stairs arrive on the landing.
  solidBox(14.34, -5.85, 14.46, -1.40, F2, F2 + 1.0);     // landing rail, stair-side run
  solidBox(14.40, -1.46, 18.50, -1.34, F2, F2 + 1.0);     // landing rail, hall-side run
  solidBox(-18.4, -1.30, -1.6, -1.10, LOFT, LOFT + 1.0);  // loft rail
  // Bed lintels: a high collider over each bed stops the farmer
  // (1.8 m tall) at the bedside, while the turkey (0.62 m) still
  // crawls under the mattress to hide.
  solidBox(3.05, -6.15, 5.15, -4.65, F2 + 0.68, F2 + 1.10);  // master bed
  solidBox(2.90, 4.55, 4.90, 5.85, F2 + 0.68, F2 + 1.10);    // bedroom 2 bed
  solidBox(8.70, -6.05, 10.70, -4.75, F2 + 0.68, F2 + 1.10); // bedroom 3 bed
  // Desks: their tops alone are < 0.4 m and slip the auto-pass.
  solidBox(14.75, 5.45, 16.25, 6.15, 0, 0.78);              // study desk
  solidBox(7.05, -6.80, 8.35, -6.20, F2, F2 + 0.78);        // gallery desk
  // The garage door, shut over its opening: no way out that way.
  solidBox(19.94, -6.62, 24.06, -6.38, 0, 2.6, true);

  // ---------- ground, floors, yard ----------
  // (The yard and field take the painted canvas textures — a flat
  // colour read as plastic, worst of all inside the barn.)
  const grassTex = grassTexture();
  grassTex.repeat.set(26, 19);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(130, 95),
    new THREE.MeshStandardMaterial({ map: grassTex, color: 0xb9c49a, roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(3, -0.04, 0);
  grass.receiveShadow = true;
  world.add(grass);
  const dirtTex = dirtTexture();
  dirtTex.repeat.set(13, 6);
  const dirt = new THREE.Mesh(new THREE.PlaneGeometry(52, 24),
    new THREE.MeshStandardMaterial({ map: dirtTex, color: 0xcbb693, roughness: 1 }));
  dirt.rotation.x = -Math.PI / 2;
  dirt.position.set(3.5, -0.015, 0);
  dirt.receiveShadow = true;
  world.add(dirt);
  // The barn's own floor: darker packed earth over the yard dirt.
  const barnSoilTex = soilTexture();
  barnSoilTex.repeat.set(6, 4);
  const barnFloor = new THREE.Mesh(new THREE.PlaneGeometry(20, 14),
    new THREE.MeshStandardMaterial({ map: barnSoilTex, color: 0xd8c6a4, roughness: 1 }));
  barnFloor.rotation.x = -Math.PI / 2;
  barnFloor.position.set(-8.5, 0.02, 0);
  barnFloor.receiveShadow = true;
  world.add(barnFloor);
  const houseFloor = new THREE.Mesh(new THREE.PlaneGeometry(17, 14),
    new THREE.MeshStandardMaterial({ ...photoPBR('wood_floor_worn', 5, 4), roughness: 1 }));
  houseFloor.rotation.x = -Math.PI / 2;
  houseFloor.position.set(10, 0.012, 0);
  houseFloor.receiveShadow = true;
  world.add(houseFloor);
  const kitchenFloor = new THREE.Mesh(new THREE.PlaneGeometry(5, 7),
    new THREE.MeshStandardMaterial({ ...photoPBR('brown_floor_tiles', 3, 3), roughness: 1 }));
  kitchenFloor.rotation.x = -Math.PI / 2;
  kitchenFloor.position.set(4, 0.02, 3.5);
  kitchenFloor.receiveShadow = true;
  world.add(kitchenFloor);

  // A post-and-rail fence around the whole farm, pines beyond it.
  const fenceMat = new THREE.MeshStandardMaterial({ ...photoPBR('brown_planks_05', 2, 1), roughness: 1 });
  const fenceRun = (x0, z0, x1, z1) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(len / 2.6));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      world.add(cyl(0.07, 0.08, 1.15, fenceMat, x0 + (x1 - x0) * t, 0.57, z0 + (z1 - z0) * t, 7));
    }
    for (const ry of [0.45, 0.9]) {
      const rail = box(len, 0.09, 0.05, fenceMat, (x0 + x1) / 2, ry, (z0 + z1) / 2);
      rail.rotation.y = -Math.atan2(z1 - z0, x1 - x0);
      world.add(rail);
    }
    colliders.push({
      minX: Math.min(x0, x1) - 0.12, maxX: Math.max(x0, x1) + 0.12,
      minZ: Math.min(z0, z1) - 0.12, maxZ: Math.max(z0, z1) + 0.12, minY: 0, maxY: 1.15,
    });
  };
  fenceRun(-20.5, -13, 27.5, -13);
  fenceRun(-20.5, 13, 27.5, 13);
  fenceRun(-20.5, -13, -20.5, 13);
  fenceRun(27.5, -13, 27.5, 13);
  for (let i = 0; i < 16; i++) {
    const pine = new THREE.Group();
    pine.add(cyl(0.16, 0.24, 1.6, PALETTE.woodDark, 0, 0.8, 0, 7));
    pine.add(cone(1.6, 3.6, PALETTE.pine, 0, 3.3, 0, 9));
    pine.add(cone(1.15, 2.5, PALETTE.pine, 0, 4.9, 0, 9));
    const side = i % 4;
    const px = side === 0 ? -24 - rng.range(0, 6) : side === 1 ? 31 + rng.range(0, 6)
      : -22 + rng.range(0, 52);
    const pz = side === 2 ? -17 - rng.range(0, 5) : side === 3 ? 17 + rng.range(0, 5)
      : -15 + rng.range(0, 30);
    pine.position.set(px, 0, pz);
    world.add(pine);
  }

  // ---------- the front door (interactive: chain, padlock, pivot) ----
  const doorGroup = buildFrontDoor();
  doorGroup.position.set(9.7, 0, -6.98);
  world.add(doorGroup);
  const door = {
    group: doorGroup,
    pivot: doorGroup.userData.pivot,
    chain: doorGroup.userData.chain,
    lock: doorGroup.userData.lock,
    x: HOUSE.door.x, z: HOUSE.door.z,
    chainCut: false, unlocked: false, open: false, openAmount: 0,
  };
  const doorCollider = solidBox(8.75, -7.3, 10.65, -6.7, 0, 3.1);

  // The barn's sliding door, shut and padlocked (see the traverse
  // above): the padlock key opens it — the second way out, for a
  // turkey that never found the chain cutters. Its collider comes
  // off when it opens, like the front door's.
  const barnDoor = {
    meshes: barnDoorMeshes, x: -8.5, z: -6.4,
    unlocked: false, open: false, openAmount: 0,
  };
  const barnDoorCollider = solidBox(-10.36, -7.28, -6.64, -6.94, 0, 4.0);

  // The cage the turkey wakes up IN, in the master bedroom: barred
  // walls, one doorway left open on the room side. The gap (1.04 m)
  // passes the turkey (0.9 m across) but not the farmer (1.1 m) —
  // and his catch reach from the doorway falls 5 cm short of a
  // turkey pressed to the back bars, so the cage is a breather, not
  // a fortress: he can see in through the bars, and he will wait.
  const cage = buildCage();
  cage.position.set(6.15, F2, -6.15);
  world.add(cage);
  solidBox(5.50, -6.80, 6.80, -6.69, F2, F2 + 1.4);   // back bars
  solidBox(5.50, -6.80, 5.61, -5.50, F2, F2 + 1.4);   // west bars
  solidBox(6.69, -6.80, 6.80, -5.50, F2, F2 + 1.4);   // east bars
  solidBox(5.50, -5.61, 5.63, -5.50, F2, F2 + 1.4);   // front post, west
  solidBox(6.67, -5.61, 6.80, -5.50, F2, F2 + 1.4);   // front post, east
  // The doorway's head bar: a full-width collider high across the
  // gap. The turkey (0.62 tall) passes under it untouched; the
  // farmer (1.8 tall) meets it head-on — without it, the two post
  // colliders only push him sideways and he oozes through a gap
  // his shoulders should never fit.
  solidBox(5.50, -5.61, 6.80, -5.50, F2 + 0.70, F2 + 1.4);

  // A second cage in the barn, against the front wall — with
  // yesterday's catch still in it (game.js adds the prisoner).
  const barnCagePos = { x: -12.8, z: -6.2 };
  const barnCage = buildCage(false); // this one's door stays shut
  barnCage.position.set(barnCagePos.x, 0, barnCagePos.z);
  world.add(barnCage);
  solidBox(-13.45, -6.85, -12.15, -5.55, 0, 1.4);

  // Loose straw scattered over the barn floor — spilled from the
  // bales, drifted against the pen and the cage. Visual only.
  {
    const strawMats = [0xc2a054, 0xd9b968, 0xa8894a].map((c) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
    const strawGeo = new THREE.BoxGeometry(0.3, 0.012, 0.028);
    const rnd = seededRandom(41).next;
    const scatter = (cx, cz, spread, n) => {
      for (let i = 0; i < n; i++) {
        const s = new THREE.Mesh(strawGeo, strawMats[Math.floor(rnd() * 3)]);
        s.position.set(cx + (rnd() * 2 - 1) * spread, 0.035, cz + (rnd() * 2 - 1) * spread * 0.7);
        s.rotation.y = rnd() * Math.PI;
        world.add(s);
      }
    };
    scatter(-16.6, -4.6, 2.2, 42);   // under the west hay bales
    scatter(-16.6, 4.9, 2.0, 30);    // the back-corner bales
    scatter(-12.8, -5.2, 1.6, 22);   // drifted against the cage
    scatter(-3.0, -1.4, 2.4, 26);    // spilled at the pen's open side
    scatter(-8.5, 1.5, 6.0, 30);     // a general litter everywhere else
    const pileMat = new THREE.MeshStandardMaterial({ color: 0xbfa15c, roughness: 1 });
    for (const [px, pz] of [[-15.9, -3.2], [-10.4, 5.7]]) {
      const pile = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 6), pileMat);
      pile.scale.y = 0.22;
      pile.position.set(px, 0.03, pz);
      pile.receiveShadow = true;
      world.add(pile);
    }
  }

  // ---------- the kitchen oven hazard ----------
  hazards.push({ kind: 'oven', x: 2.35, z: 6.55, r: 1.8, group: null });
  const ovenGlow = new THREE.PointLight(0xff8c3a, 10, 11, 1.6);
  ovenGlow.position.set(2.5, 1.1, 5.7);
  ovenGlow.userData.base = 8;
  world.add(ovenGlow);
  flickerLights.push(ovenGlow);
  for (let i = 0; i < 3; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xd8cdbd, transparent: true, opacity: 0.18 }));
    puff.position.set(2.15, 2.7, 6.75);
    world.add(puff);
    smokes.push({ mesh: puff, phase: i / 3, x: 2.15, y: 2.7, z: 6.75 });
  }

  // ---------- room lights ----------
  const roomLight = (x, y, z, intensity, dist = 17, color = 0xffd9a8) => {
    const l = new THREE.PointLight(color, intensity, dist, 1.55);
    l.position.set(x, y, z);
    world.add(l);
  };
  // Dusk mood: dim, short-range lights — pools of warmth with the
  // corners left dark. The oven's glow (above) stays the brightest
  // thing in the house.
  roomLight(4.2, 2.6, 3.5, 8, 13);                 // kitchen
  roomLight(4.0, 2.6, -3.9, 5, 13, 0xbfd4e6);      // pantry, cold
  roomLight(7.0, 2.9, -1.0, 7);                    // dining (corner, so the table isn't under it)
  roomLight(9.5, 2.7, 3.5, 7.5);                   // living
  roomLight(15.5, 2.6, 0, 7, 15);                  // study + hall
  roomLight(4.5, 5.9, -4, 6.5);                    // master bedroom
  roomLight(9.7, 5.9, 0, 7, 16);                   // upstairs gallery + bedroom 2
  roomLight(16, 5.9, 3.5, 5);                      // storage
  roomLight(-8.5, 4.6, 0, 16, 24);                 // barn
  roomLight(-8.5, 5.9, 4.5, 7, 15);                // barn loft
  roomLight(22.3, 2.7, -2.8, 6.5, 14);             // garage
  roomLight(9.7, 2.8, -8.4, 5, 10);                // porch

  // ---------- hiding spots (floorY = the floor they belong to) ----------
  const hide = (x, z, r, name, floorY = 0) => hideZones.push({ x, z, r, name, floorY });
  hide(9.5, -3.9, 1.45, 'under the dining table');
  hide(4.1, -5.0, 1.3, 'under the master bed', F2);
  hide(1.95, -0.45, 0.95, 'in the wardrobe', F2);
  hide(3.9, 4.8, 1.3, 'under the bed', F2);
  hide(9.7, -5.0, 1.3, 'under the bed', F2);
  hide(22.2, -0.7, 1.2, 'behind the tractor');
  hide(-10.1, 4.4, 1.15, 'in the stall');
  hide(-16.8, -4.0, 1.2, 'behind the hay bales');
  hide(2.4, -1.4, 1.1, 'among the pantry sacks');
  hide(-17.7, -3.6, 1.1, 'behind the barn crates');
  hide(-16.7, 5.2, 1.2, 'in the loft hay', LOFT);
  hide(9.5, 4.6, 1.0, 'under the coffee table');

  // ---------- search containers (contents assigned by the game) ----------
  const addContainer = (id, x, z, floorY, slotY) => {
    containers.push({
      id, x, z, r: 1.7, floorY, group: null, drawer: null,
      slot: new THREE.Vector3(x, slotY, z), opened: false, content: 'empty',
    });
  };
  addContainer('barnToolbox', -18.0, -0.2, 0, 1.35);
  addContainer('barnCrate', -17.7, -2.6, 0, 1.4);
  addContainer('loftCrate', -17.8, 5.0, LOFT, 4.55);
  addContainer('kitchenCounter', 3.9, 6.2, 0, 1.08);
  addContainer('kitchenShelf', 4.9, 6.8, 0, 1.85);
  addContainer('pantryShelf', 4.0, -6.8, 0, 1.78);
  addContainer('studyDesk', 15.5, 5.8, 0, 0.92);
  addContainer('livingShelf', 12.3, 3.5, 0, 1.05);
  addContainer('masterDrawer', 3.1, -6.6, F2, 4.08);
  addContainer('wardrobe', 1.95, -1.6, F2, 3.62);
  addContainer('bedroom2Drawer', 3.0, 6.6, F2, 4.08);
  addContainer('bedroom3Desk', 7.7, -6.5, F2, 4.38);
  addContainer('sittingShelf', 12.3, 3.5, F2, 4.45);
  addContainer('storageCrate', 17.0, 5.5, F2, 4.35);
  addContainer('garageToolbox', 19.9, 0.6, 0, 1.32);
  addContainer('garageShelf', 25.8, -3.0, 0, 1.68);
  addContainer('studyCrates', 17.8, 6.4, 0, 1.4);

  // ---------- patrol / navigation graph ----------
  const N = (x, z) => new THREE.Vector3(x, 0, z);
  const nodes = [
    N(4.2, 3.2),    // 0 kitchen
    N(4.6, 5.6),    // 1 kitchen, oven end
    N(4.1, 0),      // 2 west divider gap
    N(4.0, -3.6),   // 3 pantry
    N(4.0, -6.2),   // 4 pantry shelf
    N(6.5, 0),      // 5 cross gap west, south
    N(6.5, -4.4),   // 6 cross gap west, north
    N(10.8, -3.9),  // 7 dining
    N(9.5, 3.2),    // 8 living
    N(9.5, 5.6),    // 9 living, sofa end
    N(12.5, 0),     // 10 cross gap east, south
    N(12.5, -4.4),  // 11 cross gap east, north
    N(15.5, 3.2),   // 12 study
    N(15.5, 5.6),   // 13 study desk
    N(15.3, -3.2),  // 14 hall
    N(15.1, 0),     // 15 east divider gap
    N(17.6, -6.35), // 16 stair foot (ramp legs must start at the foot:
                    // a mid-ramp node is approached under the staircase)
    N(17.6, -3.05), // 17 garage door, hall side
    N(20.6, -3.0),  // 18 garage
    N(20.0, -0.3),  // 19 garage workbench
    N(24.6, -4.6),  // 20 garage, far corner
    N(9.7, -5.9),   // 21 front door, inside
    N(9.7, -9.3),   // 22 porch, house door
    N(0, -9.3),     // 23 porch, middle
    N(-8.5, -8.8),  // 24 barn door, outside
    N(-8.5, -5.6),  // 25 barn, front inside
    N(-8.5, -0.5),  // 26 barn, centre
    N(-2.5, -4.4),  // 27 the pen
    N(-10.1, 4.3),  // 28 in the open stall
    N(-16.6, -0.4), // 29 barn workbench
    N(-16.6, 5.2),  // 30 barn, back corner
    N(0.4, 0.45),   // 31 connecting door, barn side
    N(0.8, -5.95),  // 32 loft stair foot (on the ramp's low end; any
                    // further south and the pen's rail holds the farmer
                    // outside waypoint reach of it)
    N(0.8, -1.6),   // 33 loft stair top
    N(-8.5, 3.0),   // 34 barn loft
    N(-16.5, 5.6),  // 35 barn loft, west end
    N(13.9, -6.3),  // 36 house stair top
    N(13.9, -3.2),  // 37 landing strip
    N(16.2, 3.2),   // 38 storage
    N(17.2, 6.2),   // 39 storage, far end
    N(12.5, 0),     // 40 cross gap east up, south
    N(12.5, -4.4),  // 41 cross gap east up, north
    N(9.7, -4.2),   // 42 gallery, north (bedroom 3)
    N(9.7, 3.2),    // 43 gallery, south (sitting)
    N(7.0, 0),      // 44 cross gap west up, south
    N(7.0, -4.4),   // 45 cross gap west up, north
    N(4.6, -4.2),   // 46 master bedroom
    N(2.6, -1.8),   // 47 master, wardrobe end
    N(4.6, 4.2),    // 48 bedroom 2
    N(4.3, -0.5),   // 49 west divider gap, up
    N(15.1, -0.5),  // 50 east divider gap, up
    N(-6.8, -4.4),  // 51 pen west gate (outside the opening)
    N(13.9, -0.8),  // 52 landing, south end
    N(-11.5, 2.4),  // 53 stall front
    N(19.3, -3.05), // 54 garage door, garage side
    N(0.0, -5.9),   // 55 loft stair approach (south of the under-ramp
                    // curb, so the foot is reached along the ground,
                    // not diagonally into the curb's west face)
  ];
  // Node heights: upstairs/loft nodes take the high surface; every
  // other node is measured from the ground (curY 0), so a ground node
  // under the upper floor keeps y = 0 — measuring it with a high curY
  // would put it on the floor ABOVE and break every distance check.
  const UP_NODES = new Set([33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 52]);
  nodes.forEach((n, i) => { n.y = groundHeight(n.x, n.z, UP_NODES.has(i) ? 99 : 0); });
  const edges = [
    [0, 1], [0, 2], [0, 5], [1, 2], [2, 3], [3, 4], [2, 5], [5, 8], [5, 6],
    [6, 3], [6, 7], [7, 8], [7, 21], [8, 9], [8, 10], [9, 12], [10, 12],
    [10, 15], [11, 14], [11, 7], [12, 13], [12, 15], [13, 15], [15, 14],
    [14, 17], [14, 16], [17, 54], [54, 18], [18, 19], [18, 20], [21, 22],
    [22, 23], [23, 24], [24, 25], [25, 26], [25, 51], [26, 51], [51, 27],
    [27, 55], [55, 32], [26, 28], [26, 29], [26, 31], [26, 53], [53, 28],
    [28, 30], [29, 31], [31, 0], [31, 2], [32, 33], [33, 34], [34, 35],
    [16, 36], [36, 37], [36, 41], [37, 41], [37, 52], [52, 50], [50, 38],
    [38, 39], [41, 50], [41, 42], [40, 42], [40, 43], [42, 45], [43, 44],
    [44, 48], [44, 49], [45, 46], [46, 47], [47, 49], [49, 48], [40, 38],
  ];
  const adjacency = nodes.map(() => []);
  for (const [a, b] of edges) { adjacency[a].push(b); adjacency[b].push(a); }
  const patrolLoop = [0, 3, 7, 8, 12, 14, 18, 14, 8, 21, 22, 23, 24, 26, 53, 29, 26, 31];

  // ---------- the characters (Blender models) ----------
  const prepCharacter = (gltf) => {
    const g = gltf.scene;
    // Blender faces its models +y; the glTF exporter turns that into -z.
    // The game treats +z as a model's forward, so flip both characters.
    g.rotation.y = Math.PI;
    const mats = new Set();
    g.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        if (o.name === 'Circle') o.visible = false; // the turntable stage disc
        if (o.material) mats.add(o.material);
      }
    });
    // The Blender sheen exports as a full-strength WHITE sheen, which
    // washes the model out under three.js lights. Tame it to a faint
    // warm fuzz so the feather colours read as painted.
    for (const m of mats) {
      if (m.sheen > 0) {
        m.sheen = Math.min(m.sheen, 0.15);
        if (m.sheenColor) m.sheenColor.setRGB(0.3, 0.22, 0.12);
      }
    }
    return g;
  };
  const turkeyModel = prepCharacter(turkeyGltf);
  const farmerModel = prepCharacter(farmerGltf);
  // The Blender turkey stands 1.40 m — chest-high on the 1.84 m
  // farmer, which reads as a monster bird. A big tom is ~1.0 m
  // (hip-high): scale the bird, not the man.
  turkeyModel.scale.setScalar(0.73);

  return {
    group: world, colliders, losWalls, hazards, hideZones, containers,
    flickers, flickerLights, smokes, door, doorCollider, barnDoor, barnDoorCollider, nodes, adjacency,
    patrolLoop, groundHeight, turkeyModel, farmerModel, barnCagePos,
  };
}

// Remove the front-door collider once the door is open (game calls this).
export function unblockDoor(world) {
  const i = world.colliders.indexOf(world.doorCollider);
  if (i >= 0) world.colliders.splice(i, 1);
}

// Same for the barn door, once it has been slid open.
export function unblockBarnDoor(world) {
  const i = world.colliders.indexOf(world.barnDoorCollider);
  if (i >= 0) world.colliders.splice(i, 1);
}
