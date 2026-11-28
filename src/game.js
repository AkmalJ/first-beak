// FIRST BEAK — the game itself: a Granny-style house escape. You are the
// turkey, locked in the farmer's house on Thanksgiving eve. Search the
// containers for the padlock key and the chain cutters (their hiding
// places change every run), mind the noise you make, hide when he comes,
// and get out of the front door before he takes your last feather.

import * as THREE from 'three';
import { TURKEY, FARMER, MISSION, HOUSE } from './config.js';
import { buildWorld, unblockDoor, unblockBarnDoor } from './world.js';
import { buildRoastingPan, buildKey, buildCutters, buildCorn } from './models.js';
import { textureManager } from './textures.js';
import { Turkey } from './turkey.js';
import { Farmer } from './farmer.js';
import { Hud } from './hud.js';
import { seededRandom } from './random.js';

const ROOM_OF = (p) => {
  if (p.y > 2.0) {
    if (p.x < 1.5) return 'THE BARN LOFT';
    if (p.x < 7) return p.z < -0.5 ? 'THE MASTER BEDROOM' : 'THE BEDROOM';
    if (p.x < 12.5) return 'THE UPSTAIRS GALLERY';
    if (p.z < -1.4) return 'THE LANDING';
    return 'THE STORAGE ROOM';
  }
  if (p.z < -8.5) return 'THE PORCH — FREEDOM';
  if (p.z < -7) return 'THE PORCH';
  if (p.x < 1.5) {
    if (p.z > 1.5) return 'THE STALLS';
    if (p.z < -2) return 'THE PEN';
    return 'THE BARN';
  }
  if (p.x > 18.5) return 'THE GARAGE';
  if (p.x < 6.5) return p.z > 0 ? 'THE KITCHEN' : 'THE PANTRY';
  if (p.x < 12.5) return p.z > 0 ? 'THE LIVING ROOM' : 'THE DINING ROOM';
  return p.z > 0 ? 'THE STUDY' : 'THE HALL';
};

export class Game {
  constructor(canvas, input, sound) {
    this.canvas = canvas;
    this.input = input;
    this.sound = sound;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    this.scene = new THREE.Scene();
    // Evening sky, seen through windows and the open door.
    const skyCanvas = document.createElement('canvas');
    skyCanvas.width = 4; skyCanvas.height = 256;
    const sctx = skyCanvas.getContext('2d');
    const grad = sctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#16233a');
    grad.addColorStop(0.55, '#46586f');
    grad.addColorStop(0.8, '#b06a38');
    grad.addColorStop(1, '#d98d4e');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(skyCanvas);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    this.scene.background = skyTex;
    this.scene.fog = new THREE.Fog(0x140e0a, 15, 60);
    this.camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.05, 200);
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0xbfae94, 0x3a2a1c, 0.13);
    this.scene.add(this.hemi);
    // Image-based lighting from a tiny procedural room: warm walls, one
    // bright window — PBR surfaces pick up believable ambient reflections.
    {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x2a1f16);
      const mkPanel = (color, intensity, w, h, x, y, z, ry = 0, rx = 0) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }));
        m.position.set(x, y, z);
        m.rotation.set(rx, ry, 0);
        envScene.add(m);
      };
      mkPanel(0xffd9a8, 3.2, 6, 3.4, -6, 2.2, 0, Math.PI / 2);   // warm window left
      mkPanel(0xffe9c9, 1.5, 10, 4, 6, 2.4, 0, -Math.PI / 2);    // soft bounce right
      mkPanel(0x8a6a4a, 1.4, 12, 6, 0, 3.4, -6);                 // back wall glow
      mkPanel(0xffc98a, 2.6, 8, 8, 0, 6, 0, 0, Math.PI / 2);     // ceiling warmth
      mkPanel(0x4a3421, 1.0, 10, 10, 0, -0.5, 0, 0, -Math.PI / 2); // floor bounce
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
      this.scene.environmentIntensity = 0.22;
      pmrem.dispose();
    }
    this.sun = new THREE.DirectionalLight(0xffb37c, 0.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.left = -34; this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 34; this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.camera.far = 90;
    this.sun.position.set(10, 24, -6);
    this.sun.target.position.set(3, 0, 0);
    this.scene.add(this.sun, this.sun.target);

    const params = new URLSearchParams(location.search);
    this.seed = Number(params.get('seed') ?? (Date.now() % 100000));
    this.ready = false;
    this.world = null;
    this.farmer = null;
    this.turkey = new Turkey(this.camera, this.scene);
    this.hud = new Hud();

    // Mission item meshes, placed when a run assigns the hiding spots.
    this.itemMeshes = {
      key: buildKey(),
      cutters: buildCutters(),
      corn: buildCorn(true),
    };
    for (const m of Object.values(this.itemMeshes)) {
      m.visible = false;
      this.scene.add(m);
    }

    this.state = 'title';
    this.score = 0;
    this.time = 0;
    this.inventory = { key: false, cutters: false };
    this.searching = null; // { container, progress }
    this.heartTimer = 0;
    this.nearMissArmed = false;
    this.texturesReady = false;
    textureManager.onLoad = () => { this.texturesReady = true; };
    this.shotName = params.get('shot');
    this.shotStaged = false;
    this.resize();
    addEventListener('resize', () => this.resize());

    document.getElementById('startBtn').addEventListener('click', () => this.startRun());
    document.getElementById('restartBtn').addEventListener('click', () => this.startRun());
    document.getElementById('againBtn').addEventListener('click', () => this.startRun());

    this.init();
  }

  // The farm (barn + two-storey house + garage) and both characters are
  // Blender models loaded as GLB; everything that depends on them waits
  // for this to finish.
  async init() {
    this.world = await buildWorld(this.scene, 7);
    this.farmer = new Farmer(this.scene, this.world.farmerModel);
    // Full-body turkeys for the title and end scenes: clones of the
    // Blender turkey, wrapped so staging can pose the wrapper while the
    // model keeps its own facing flip inside.
    const wrapTurkey = (scale) => {
      const g = new THREE.Group();
      g.add(this.world.turkeyModel.clone(true));
      g.scale.setScalar(scale);
      this.scene.add(g);
      return g;
    };
    this.titleTurkey = wrapTurkey(1.12);
    this.panGroup = new THREE.Group();
    this.panGroup.add(buildRoastingPan());
    const panTurkey = wrapTurkey(1.0);
    panTurkey.position.y = 0.12;
    panTurkey.rotation.z = 0.5;
    this.panGroup.add(panTurkey);
    this.panGroup.visible = false;
    this.scene.add(this.panGroup);
    this.escapedTurkey = wrapTurkey(1.0);
    this.escapedTurkey.visible = false;
    // The player's own body — on show now that the camera is
    // third-person. Posed every frame by poseBody().
    this.bodyTurkey = wrapTurkey(1.0);
    this.bodyTurkey.visible = false;
    // Yesterday's catch, still caged in the barn — a warning.
    this.captiveTurkey = wrapTurkey(1.0);
    this.captiveTurkey.position.set(this.world.barnCagePos.x, 0, this.world.barnCagePos.z);
    this.captiveTurkey.rotation.y = 0.6;
    this.assignItems(this.seed);
    this.ready = true;

    if (this.shotName) {
      // Stage as soon as the photo textures land (they are local, so this
      // is quick); fall back after a few seconds so a shot never hangs.
      const stageWhenReady = () => {
        if (this.shotStaged) return;
        if (this.texturesReady) this.stageShot(this.shotName);
        else setTimeout(stageWhenReady, 120);
      };
      stageWhenReady();
      setTimeout(() => { if (!this.shotStaged) this.stageShot(this.shotName); }, 5000);
    } else {
      this.showTitle();
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Random hiding spots for this run's seed: key and cutters in two
  // different containers, corn snacks in two more, dust in the rest.
  assignItems(seed) {
    const rng = seededRandom(seed * 31 + 7);
    for (const c of this.world.containers) c.content = 'empty';
    const spots = [...this.world.containers];
    const pick = () => spots.splice(Math.floor(rng.next() * spots.length), 1)[0];
    const keySpot = pick();
    const cutterSpot = pick();
    keySpot.content = 'key';
    cutterSpot.content = 'cutters';
    pick().content = 'corn';
    pick().content = 'corn';
    for (const c of this.world.containers) {
      c.opened = false;
      if (c.drawer) c.drawer.position.z = 0.05;
    }
    const place = (mesh, c) => {
      mesh.position.copy(c.slot);
      mesh.visible = false;
      mesh.userData.container = c;
    };
    place(this.itemMeshes.key, keySpot);
    place(this.itemMeshes.cutters, cutterSpot);
    // Corn meshes live per-container; a shared golden corn is repositioned
    // to whichever corn container is opened first (the second re-uses it).
    this.cornSpots = this.world.containers.filter((c) => c.content === 'corn');
  }

  // ---------- state flow ----------
  showTitle() {
    this.state = 'title';
    this.turkey.viewmodel.visible = false;
    this.hud.hide();
    document.getElementById('titleScreen').style.display = 'flex';
    document.getElementById('endScreen').style.display = 'none';
    this.titleTurkey.visible = true;
    // Standing on the dining table, next to the roasting pan he refuses
    // to end up in — while the farmer watches from the doorway.
    this.titleTurkey.position.set(8.95, 0.81, -3.7);
    this.farmer.pos.set(6.2, 0, -4.4);
    this.farmer.group.rotation.y = 1.38;
  }

  startRun() {
    if (!this.ready) return;
    this.sound.unlock();
    this.turkey.reset();
    this.farmer.reset();
    this.score = 0;
    this.time = 0;
    this.inventory = { key: false, cutters: false };
    this.searching = null;
    this.assignItems((Math.random() * 1e9) | 0);
    // Reset the door.
    const d = this.world.door;
    d.chainCut = false; d.unlocked = false; d.open = false; d.openAmount = 0;
    d.chain.visible = true; d.lock.visible = true; d.pivot.rotation.y = 0;
    if (!this.world.colliders.includes(this.world.doorCollider)) {
      this.world.colliders.push(this.world.doorCollider);
    }
    // Reset the barn door: shut, padlocked, collider back on.
    const bd = this.world.barnDoor;
    bd.unlocked = false; bd.open = false; bd.openAmount = 0;
    for (const m of bd.meshes) m.position.x = m.userData.closedX;
    if (!this.world.colliders.includes(this.world.barnDoorCollider)) {
      this.world.colliders.push(this.world.barnDoorCollider);
    }
    this.escapeVia = 'front';
    for (const m of Object.values(this.itemMeshes)) m.visible = false;
    this.panGroup.visible = false;
    this.escapedTurkey.visible = false;
    this.titleTurkey.visible = false;
    this.turkey.viewmodel.visible = false;
    this.bodyTurkey.visible = true;
    document.getElementById('titleScreen').style.display = 'none';
    document.getElementById('endScreen').style.display = 'none';
    this.hud.show();
    this.hud.setFeathers(this.turkey.feathers, 3);
    this.hud.setScore(0);
    this.hud.setTimer(0);
    this.hud.setSearch(null);
    this.refreshMissionHud();
    this.hud.banner('FIND THE KEY. FIND THE CUTTERS. GET OUT.', '#ffd34d', 2.4);
    this.state = 'playing';
    this.canvas.requestPointerLock();
  }

  refreshMissionHud() {
    const inv = [];
    if (this.inventory.key) inv.push('🔑 PADLOCK KEY');
    if (this.inventory.cutters) inv.push('✂️ CHAIN CUTTERS');
    this.hud.setInventory(inv);
    const d = this.world.door;
    const bd = this.world.barnDoor;
    let objective;
    if (bd.open) objective = '🎯 THE BARN DOOR IS OPEN — RUN OUT!';
    else if (d.open) objective = '🎯 THE DOOR IS OPEN — RUN OUT!';
    else if (d.unlocked) objective = '🎯 Open the front door and run!';
    else if (bd.unlocked) objective = '🎯 Barn door unlocked — slide it open and run!';
    else if (d.chainCut && this.inventory.key) objective = '🎯 Unlock a door: the front padlock, or the barn door';
    else if (d.chainCut) objective = '🎯 Chain cut! Now find the padlock key';
    else if (this.inventory.key && this.inventory.cutters) objective = '🎯 Front door: cut, unlock, run! Or just unlock the barn door';
    else if (this.inventory.key) objective = '🎯 Key found! It opens the barn door — cutters free the front door';
    else if (this.inventory.cutters) objective = '🎯 Cutters found! Find the padlock key';
    else objective = '🎯 Search the house: padlock key + chain cutters';
    this.hud.setObjective(objective);
    const frac = Math.min(1, (this.inventory.key ? 0.22 : 0) + (this.inventory.cutters ? 0.22 : 0)
      + (d.chainCut ? 0.22 : 0) + (d.unlocked ? 0.17 : 0) + (d.open ? 0.17 : 0)
      + (bd.unlocked ? 0.08 : 0) + (bd.open ? 0.09 : 0));
    const doorState = bd.open ? 'BARN DOOR OPEN!' : bd.unlocked ? 'BARN UNLOCKED'
      : d.open ? 'DOOR OPEN!' : d.unlocked ? 'DOOR UNLOCKED'
      : d.chainCut ? 'CHAIN CUT · PADLOCKED' : 'DOOR CHAINED + PADLOCKED';
    this.hud.setProgress(frac, ROOM_OF(this.turkey.pos), doorState);
  }

  onCaught() {
    if (!this.turkey.hurt(this.sound)) return;
    this.farmer.catches += 1;
    this.hud.damageFlash();
    if (this.turkey.feathers <= 0) {
      this.endRun(false);
      return;
    }
    this.sound.caughtSting();
    this.hud.setFeathers(this.turkey.feathers, 3);
    this.hud.banner('CAUGHT! HE TOOK A FEATHER…', '#ff7a5c', 2.2);
    this.searching = null;
    this.hud.setSearch(null);
    this.turkey.respawn();
    this.farmer.pos.set(HOUSE.farmerStart.x, 0, HOUSE.farmerStart.z);
    this.farmer.state = 'patrol';
    this.farmer.investigatePoint = null;
    this.input.yaw = 2.84; // facing the master bedroom's door gap
  }

  endRun(escaped) {
    this.state = escaped ? 'escaped' : 'caught';
    this.turkey.dead = !escaped;
    this.turkey.viewmodel.visible = false;
    if (this.bodyTurkey) this.bodyTurkey.visible = false;
    document.exitPointerLock?.();
    const d = this.world.door;
    if (escaped) {
      this.score += this.turkey.feathers * MISSION.featherBonus
        + Math.max(0, Math.floor(MISSION.parSeconds - this.time)) * MISSION.secondBonus;
      this.sound.escapedFanfare();
      this.escapedTurkey.position.set(10.4, 0, -10.6);
      this.escapedTurkey.rotation.y = 2.4;
      this.escapedTurkey.visible = true;
      this.camera.position.set(13.6, 1.5, -14.2);
      this.camera.lookAt(10.2, 0.75, -10.4);
    } else {
      this.sound.caughtSting();
      this.panGroup.position.copy(this.turkey.pos);
      this.panGroup.visible = true;
      this.farmer.pos.set(this.turkey.pos.x + 1.6, this.turkey.pos.y, this.turkey.pos.z - 1.2);
      this.farmer.group.rotation.y = Math.atan2(
        this.turkey.pos.x - this.farmer.pos.x, this.turkey.pos.z - this.farmer.pos.z);
      this.camera.position.set(this.turkey.pos.x - 2.6, 1.8, this.turkey.pos.z - 3.4);
      this.camera.lookAt(this.turkey.pos.x, 0.4, this.turkey.pos.z);
    }
    const end = document.getElementById('endScreen');
    end.style.display = 'flex';
    document.getElementById('endTitle').textContent = escaped ? '🦃 ESCAPED!' : '🍗 CAUGHT!';
    document.getElementById('endTitle').style.color = escaped ? '#9fe870' : '#ff7a5c';
    document.getElementById('endStory').textContent = escaped
      ? (this.escapeVia === 'barn'
        ? 'Out the barn door and into the dusk — no turkey on that table tonight.'
        : 'Out the front door and into the dusk — no turkey on that table tonight.')
      : 'Three feathers gone. The farmer finally has his Thanksgiving turkey…';
    document.getElementById('endStats').innerHTML =
      `SCORE <b>${this.score}</b> · TIME <b>${this.hud.timer.textContent}</b> · ` +
      `FEATHERS LEFT <b>${Math.max(0, this.turkey.feathers)}</b> · ESCAPE ITEMS <b>${(this.inventory.key ? 1 : 0) + (this.inventory.cutters ? 1 : 0)}/2</b>`;
    this.hud.hide();
    void d;
  }

  // ---------- screenshot staging (deterministic, seed-fixed) ----------
  stageShot(name) {
    this.shotStaged = true;
    this.state = 'shot';
    document.getElementById('titleScreen').style.display = 'none';
    document.getElementById('endScreen').style.display = 'none';
    const T = this.turkey, F = this.farmer, d = this.world.door;
    this.assignItems(7);
    this.shotCrouch = false;
    this.bodyTurkey.visible = false;
    if (name === 'title') {
      document.getElementById('titleScreen').style.display = 'flex';
      T.viewmodel.visible = false;
      this.titleTurkey.visible = true;
      this.titleTurkey.position.set(8.95, 0.81, -3.7);
      this.titleTurkey.rotation.y = 0.35;
      F.pos.set(6.2, 0, -4.4);
      F.group.rotation.y = 1.38; // in the dining doorway, watching his dinner
      this.camera.position.set(12.3, 1.5, -0.7);
      this.camera.lookAt(9.2, 0.95, -3.6);
      this.hud.hide();
    } else if (name === 'cover') {
      // Third person on the porch: you in the foreground, bolting
      // out of the open front door — and him filling the doorway
      // right behind you, knife and fork in hand.
      d.chainCut = true; d.unlocked = true; d.open = true; d.openAmount = 1;
      d.chain.visible = false; d.lock.visible = false;
      d.pivot.rotation.y = 1.85;
      unblockDoor(this.world);
      T.pos.set(9.7, 0, -8.75);
      this.input.yaw = 0; this.input.lookBackBlend = 0; // facing -z, away from the house
      F.pos.set(9.7, 0, -6.35);
      F.group.rotation.y = Math.PI; // straight at the camera, through the door
      F.state = 'chase';
      this.titleTurkey.visible = false;
      this.bodyTurkey.visible = true;
      this.camera.position.set(8.55, 1.5, -12.3);
      this.camera.lookAt(9.75, 0.85, -7.4);
      this.inventory = { key: true, cutters: true };
      this.hud.show();
      this.hud.setFeathers(3, 3); this.hud.setScore(1250);
      this.hud.setTimer(74);
      this.hud.setFarmer(0.88, 'chase');
      this.hud.setStamina(0.65);
      this.refreshMissionHud();
      this.hud.banner('HE FOUND YOU!', '#ff5c47', 999);
    } else if (name === 'kitchen') {
      // Over the shoulder at the kitchen's east end, crouched by the
      // counter mid-search: the lit oven at the far end — and the
      // farmer crossing the room toward you.
      T.pos.set(6.0, 0, 5.9);
      this.input.yaw = Math.PI / 2; this.input.lookBackBlend = 0; // facing -x, down the room
      this.shotCrouch = true;
      const c = this.world.containers.find((k) => k.id === 'kitchenCounter');
      c.opened = true;
      F.pos.set(2.6, 0, 3.4);
      F.group.rotation.y = 0.94; // crossing the kitchen, turning toward you
      F.state = 'investigate';
      this.titleTurkey.visible = false;
      this.bodyTurkey.visible = true;
      this.camera.position.set(6.45, 1.05, 6.6);
      this.camera.lookAt(2.6, 0.45, 4.0);
      this.hud.show();
      this.hud.setFeathers(2, 3); this.hud.setScore(860);
      this.hud.setTimer(121);
      this.hud.setFarmer(0.45, 'investigate');
      this.hud.setStamina(0.8);
      this.hud.setSearch(0.7);
      this.refreshMissionHud();
      this.hud.banner('HE\'S COMING — HIDE!', '#ffd34d', 999);
    } else if (name === 'escaped') {
      d.chainCut = true; d.unlocked = true; d.open = true; d.openAmount = 1;
      d.chain.visible = false; d.lock.visible = false;
      d.pivot.rotation.y = 1.85;
      unblockDoor(this.world);
      this.escapedTurkey.position.set(10.4, 0, -10.6);
      this.escapedTurkey.rotation.y = 2.4;
      this.escapedTurkey.visible = true;
      T.viewmodel.visible = false;
      this.titleTurkey.visible = false;
      this.score = 4970;
      this.hud.setTimer(187);
      this.hud.setFeathers(2, 3);
      const end = document.getElementById('endScreen');
      end.style.display = 'flex';
      document.getElementById('endTitle').textContent = '🦃 ESCAPED!';
      document.getElementById('endTitle').style.color = '#9fe870';
      document.getElementById('endStory').textContent =
        'Out the front door and into the dusk — no turkey on that table tonight.';
      document.getElementById('endStats').innerHTML =
        'SCORE <b>4970</b> · TIME <b>3:07</b> · FEATHERS LEFT <b>2</b> · ESCAPE ITEMS <b>2/2</b>';
      this.hud.hide();
      this.camera.position.set(13.6, 1.5, -14.2);
      this.camera.lookAt(10.2, 0.75, -10.4);
    }
    window.__shotReady = name;
  }

  updateShotCamera() {
    // Shot cameras are set once in stageShot (static TPP framings).
  }

  // Position the player's visible body for the third-person camera:
  // at the turkey's feet, facing where it faces, squashed down when
  // crouched (which is also what lets it read as "under the bed").
  // A running turkey pumps its whole body — a nodding surge with
  // every stride, a side-to-side waddle, a tail-up lean at full
  // sprint. Idle, it just breathes.
  poseBody(time = 0) {
    const T = this.turkey;
    if (!this.bodyTurkey) return;
    const B = this.bodyTurkey;
    const moving = T.movingNow && T.grounded;
    const bp = T.bobPhase || 0;
    const sprint = T.sprintingNow && moving;
    const nod = moving ? Math.sin(bp) * (sprint ? 0.13 : 0.07) : 0;
    const surge = moving ? Math.sin(bp) * (sprint ? 0.055 : 0.03) : 0;
    const fx = -Math.sin(this.input.yaw), fz = -Math.cos(this.input.yaw);
    const bobY = moving ? Math.abs(Math.sin(bp)) * 0.04 : Math.sin(time * 2.1) * 0.008;
    B.position.set(T.pos.x + fx * surge, T.pos.y + bobY, T.pos.z + fz * surge);
    B.rotation.y = this.input.yaw + Math.PI;
    B.rotation.x = (sprint ? 0.16 : 0) + nod + (!T.grounded ? -0.08 : 0);
    B.rotation.z = moving ? Math.sin(bp * 0.5) * (sprint ? 0.03 : 0.055) : 0;
    const squash = (T.crouchingNow || this.shotCrouch) ? 0.58 : 1;
    const cur = B.scale.y;
    B.scale.set(1, cur + (squash - cur) * 0.35, 1);
  }

  // ---------- interactions ----------
  nearestInteractable() {
    const T = this.turkey;
    let best = null;
    for (const c of this.world.containers) {
      if (c.opened) continue;
      if (Math.abs(c.floorY - T.pos.y) > 1.3) continue; // another floor's spot
      const dist = Math.hypot(c.x - T.pos.x, c.z - T.pos.z);
      if (dist < c.r && (!best || dist < best.dist)) best = { kind: 'container', c, dist };
    }
    const d = this.world.door;
    const doorDist = Math.hypot(d.x - T.pos.x, d.z - T.pos.z);
    if (Math.abs(T.pos.y) < 1.3 && doorDist < 2.3 && (!best || doorDist < best.dist)) {
      best = { kind: 'door', dist: doorDist };
    }
    const bd = this.world.barnDoor;
    if (!bd.open) {
      const bdDist = Math.hypot(bd.x - T.pos.x, bd.z - T.pos.z);
      if (Math.abs(T.pos.y) < 1.3 && bdDist < 2.4 && (!best || bdDist < best.dist)) {
        best = { kind: 'barnDoor', dist: bdDist };
      }
    }
    return best;
  }

  interact() {
    const T = this.turkey;
    const target = this.nearestInteractable();
    // A peck at the farmer himself still stuns him — a desperate move.
    if (!target && this.farmer.distanceTo(T.pos) < TURKEY.peckRange && T.peckCooldown <= 0) {
      this.farmer.stunFor(FARMER.peckStunSeconds);
      T.peckCooldown = TURKEY.peckCooldownSeconds;
      this.sound.peck();
      this.hud.toast('PECKED HIM! Run!');
      return;
    }
    if (!target) return;
    if (target.kind === 'container') {
      this.searching = { c: target.c, progress: 0 };
      this.sound.peck();
    } else if (target.kind === 'door') {
      this.useDoor();
    } else if (target.kind === 'barnDoor') {
      this.useBarnDoor();
    }
  }

  // The barn door: the padlock key alone opens it — no chain — so
  // it is the way out for a turkey that never found the cutters.
  useBarnDoor() {
    const bd = this.world.barnDoor;
    const T = this.turkey;
    if (!bd.unlocked) {
      if (this.inventory.key) {
        bd.unlocked = true;
        this.sound.cornPop();
        this.hud.banner('BARN DOOR UNLOCKED!', '#ffd34d', 1.8);
        this.farmer.hearNoise(bd.x, bd.z + 1, MISSION.doorNoiseRadius, this.world);
        this.refreshMissionHud();
      } else {
        this.hud.toast('Padlocked. You need the KEY.');
        this.sound.peck();
        this.farmer.hearNoise(T.pos.x, T.pos.z, MISSION.doorNoiseRadius, this.world);
      }
    } else if (!bd.open) {
      bd.open = true;
      unblockBarnDoor(this.world);
      this.sound.knifeSwish();
      this.hud.banner('THE BARN DOOR IS OPEN — RUN!', '#9fe870', 2.2);
      this.refreshMissionHud();
    }
  }

  useDoor() {
    const d = this.world.door;
    const T = this.turkey;
    if (!d.chainCut) {
      if (this.inventory.cutters) {
        d.chainCut = true;
        d.chain.visible = false;
        this.sound.knifeSwish();
        this.hud.banner('CHAIN CUT!', '#ffd34d', 1.8);
        this.farmer.hearNoise(d.x, d.z + 1, MISSION.doorNoiseRadius + 4, this.world);
        this.refreshMissionHud();
      } else {
        this.hud.toast('Chained shut. Find something to CUT it.');
        this.sound.peck();
        this.farmer.hearNoise(T.pos.x, T.pos.z, MISSION.doorNoiseRadius, this.world);
      }
    } else if (!d.unlocked) {
      if (this.inventory.key) {
        d.unlocked = true;
        d.lock.visible = false;
        this.sound.cornPop();
        this.hud.banner('PADLOCK OPEN!', '#ffd34d', 1.8);
        this.farmer.hearNoise(d.x, d.z + 1, MISSION.doorNoiseRadius, this.world);
        this.refreshMissionHud();
      } else {
        this.hud.toast('Padlocked. You need the KEY.');
        this.sound.peck();
        this.farmer.hearNoise(T.pos.x, T.pos.z, MISSION.doorNoiseRadius, this.world);
      }
    } else if (!d.open) {
      d.open = true;
      unblockDoor(this.world);
      this.hud.banner('THE DOOR IS OPEN — RUN!', '#9fe870', 2.2);
      this.refreshMissionHud();
    }
  }

  completeSearch(c) {
    c.opened = true;
    if (c.drawer) c.drawer.position.z += 0.3;
    this.sound.peck();
    // The clatter of a searched drawer carries across the house.
    this.farmer.hearNoise(this.turkey.pos.x, this.turkey.pos.z, MISSION.searchNoiseRadius, this.world, this.turkey.pos.y);
    if (c.content === 'key' || c.content === 'cutters') {
      const mesh = this.itemMeshes[c.content];
      mesh.position.copy(c.slot);
      mesh.visible = true;
      this.inventory[c.content] = true;
      this.score += MISSION.itemScore;
      this.hud.setScore(this.score);
      this.sound.cornPop();
      this.hud.banner(c.content === 'key' ? '🔑 THE PADLOCK KEY!' : '✂️ CHAIN CUTTERS!', '#ffd34d', 2.0);
      this.refreshMissionHud();
    } else if (c.content === 'corn') {
      const mesh = this.itemMeshes.corn;
      mesh.position.copy(c.slot);
      mesh.visible = true;
      this.score += MISSION.cornScore;
      this.turkey.stamina = Math.min(1, this.turkey.stamina + 0.4);
      this.hud.setScore(this.score);
      this.sound.cornPop();
      this.hud.toast(`🌽 Corn snack! +${MISSION.cornScore}`);
    } else {
      this.hud.toast('Nothing but dust and old feathers…');
    }
  }

  // ---------- main loop ----------
  frame(t, dt) {
    const time = t / 1000;
    if (!this.ready) { // the farm models are still loading
      this.renderer.render(this.scene, this.camera);
      return;
    }
    // Animate the world's moving parts whatever the state.
    for (const f of this.world.flickers) {
      const s = 1 + Math.sin(time * 11 + f.position.x * 7) * 0.16;
      f.scale.set(s, s, 1);
    }
    for (const l of this.world.flickerLights) {
      l.intensity = l.userData.base
        * (0.85 + Math.sin(time * 11 + l.position.x) * 0.1 + Math.sin(time * 23.7) * 0.07);
    }
    for (const s of this.world.smokes) {
      const cycle = (time * 0.14 + s.phase) % 1;
      s.mesh.position.set(s.x + cycle * 0.4, s.y + cycle * 1.6, s.z);
      s.mesh.scale.setScalar(0.6 + cycle * 1.0);
      s.mesh.material.opacity = 0.16 * (1 - cycle);
    }
    for (const m of Object.values(this.itemMeshes)) {
      if (m.visible) m.rotation.y = time * 2.2;
    }
    const d = this.world.door;
    if (d.open && d.openAmount < 1) {
      d.openAmount = Math.min(1, d.openAmount + dt * 1.4);
      d.pivot.rotation.y = d.openAmount * 1.85;
    }
    const bd = this.world.barnDoor;
    if (bd.open && bd.openAmount < 1) {
      bd.openAmount = Math.min(1, bd.openAmount + dt / 1.3);
      for (const m of bd.meshes) m.position.x = m.userData.closedX + bd.openAmount * 5.2;
    }

    if (this.state === 'title') {
      const r = 3.6;
      this.camera.position.set(9.5 + Math.sin(time * 0.1) * r, 1.85, -3.9 + Math.cos(time * 0.1) * r * 0.62);
      this.camera.lookAt(9.3, 1.0, -3.8);
      this.titleTurkey.rotation.y = 0.5 + Math.sin(time * 0.4) * 0.25;
    } else if (this.state === 'playing') {
      this.updatePlaying(dt, time);
    } else if (this.state === 'shot') {
      this.updateShotCamera();
      this.poseBody(time);
    }
    if (this.captiveTurkey) {
      // The prisoner shifts and looks around, hoping.
      this.captiveTurkey.rotation.y = 0.6 + Math.sin(time * 0.3) * 0.35;
      this.captiveTurkey.position.y = Math.sin(time * 1.7) * 0.012;
    }
    this.hud.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updatePlaying(dt, time) {
    const T = this.turkey, F = this.farmer;
    this.time += dt;
    this.input.update(dt);
    T.update(dt, this.input, this.world, this.sound);
    this.poseBody(time);

    // Movement noise: he hears sprinting through walls, walking up close.
    if (T.noiseRadius > 0) F.hearNoise(T.pos.x, T.pos.z, T.noiseRadius, this.world, T.pos.y);

    // The lit oven burns (ground floor only — the bedroom above is safe).
    for (const h of this.world.hazards) {
      if (h.kind !== 'oven') continue;
      if (Math.abs(T.pos.y) < 1 && Math.hypot(h.x - T.pos.x, h.z - T.pos.z) < h.r && T.invulnerable <= 0) {
        this.sound.ovenHiss();
        if (T.hurt(this.sound)) {
          this.hud.damageFlash();
          this.hud.setFeathers(T.feathers, 3);
          const away = new THREE.Vector3(T.pos.x - h.x, 0, T.pos.z - h.z).normalize();
          T.pos.addScaledVector(away, 1.4);
          if (T.feathers <= 0) { this.endRun(false); return; }
          this.hud.toast('🔥 THE OVEN! Stay back!');
        }
      }
    }

    // Interact: search containers (channeled), use the door, peck.
    if (this.input.takePeck()) this.interact();
    if (this.searching) {
      const c = this.searching.c;
      const dist = Math.hypot(c.x - T.pos.x, c.z - T.pos.z);
      if (dist > c.r + 0.5 || c.opened) {
        this.searching = null;
        this.hud.setSearch(null);
      } else {
        this.searching.progress += dt / MISSION.searchSeconds;
        this.hud.setSearch(Math.min(1, this.searching.progress));
        if (this.searching.progress >= 1) {
          this.searching = null;
          this.hud.setSearch(null);
          this.completeSearch(c);
        }
      }
    }

    // Gobble taunt: points and glory, at the price of every ear in the house.
    if (this.input.takeGobble() && T.gobbleCooldown <= 0) {
      T.gobbleCooldown = 2.5;
      this.sound.gobble();
      this.score += MISSION.gobbleScore;
      this.hud.setScore(this.score);
      F.hearNoise(T.pos.x, T.pos.z, 17, this.world, T.pos.y);
      this.hud.toast(`GOBBLE! +${MISSION.gobbleScore} — he heard that…`);
    }

    // The farmer hunts.
    let nearMissPending = false;
    F.update(dt, time, T, this.world, this.sound, {
      spotted: () => {
        this.sound.spottedSting();
        this.hud.banner('SPOTTED!', '#ff5c47', 1.4);
        this.nearMissArmed = true;
      },
      lost: () => {
        this.sound.lostHim();
        if (this.nearMissArmed) { nearMissPending = true; this.nearMissArmed = false; }
      },
      caught: () => this.onCaught(),
    });
    if (this.state !== 'playing') return; // a catch may have ended the run
    if (nearMissPending) {
      this.score += MISSION.nearMissScore;
      this.hud.setScore(this.score);
      this.hud.toast(`Narrow escape! +${MISSION.nearMissScore}`);
    }

    // Out the front door and off the porch.
    const d = this.world.door;
    if (d.open && T.pos.z < HOUSE.escape.z && Math.abs(T.pos.x - HOUSE.escape.x) < 2.4) {
      this.escapeVia = 'front';
      this.endRun(true);
      return;
    }

    // Out the barn door and into the yard.
    const bd = this.world.barnDoor;
    if (bd.open && T.pos.z < -8.4 && T.pos.x > -12.5 && T.pos.x < -4.5) {
      this.escapeVia = 'barn';
      this.endRun(true);
      return;
    }

    // HUD upkeep.
    this.hud.setTimer(this.time);
    this.hud.setStamina(T.stamina);
    const dist = F.distanceTo(T.pos);
    const closeness = Math.max(0, Math.min(1, 1 - dist / 22));
    this.hud.setFarmer(closeness, F.state);
    this.hud.setProgress(
      Math.min(1, (this.inventory.key ? 0.22 : 0) + (this.inventory.cutters ? 0.22 : 0)
        + (d.chainCut ? 0.22 : 0) + (d.unlocked ? 0.17 : 0) + (d.open ? 0.17 : 0)
        + (bd.unlocked ? 0.08 : 0) + (bd.open ? 0.09 : 0)),
      ROOM_OF(T.pos),
      bd.open ? 'BARN DOOR OPEN!' : bd.unlocked ? 'BARN UNLOCKED'
        : d.open ? 'DOOR OPEN!' : d.unlocked ? 'DOOR UNLOCKED' : d.chainCut ? 'CHAIN CUT · PADLOCKED' : 'DOOR CHAINED + PADLOCKED',
    );
    if (T.hidden) this.hud.setObjective('🤫 Hidden… stay crouched, stay quiet');
    else this.refreshMissionHudLight();

    // Heartbeat when he is close and hunting.
    if ((F.state === 'chase') && dist < 7) {
      this.heartTimer -= dt;
      if (this.heartTimer <= 0) { this.sound.heartbeat(); this.heartTimer = 0.55 + dist * 0.05; }
    }
  }

  // Objective line without rebuilding the inventory chips every frame.
  refreshMissionHudLight() {
    const d = this.world.door;
    const bd = this.world.barnDoor;
    let objective;
    if (bd.open) objective = '🎯 THE BARN DOOR IS OPEN — RUN OUT!';
    else if (bd.unlocked && !d.open) objective = '🎯 Barn door unlocked — slide it open and run!';
    else if (d.open) objective = '🎯 THE DOOR IS OPEN — RUN OUT!';
    else if (d.unlocked) objective = '🎯 Open the front door and run!';
    else if (d.chainCut && this.inventory.key) objective = '🎯 Unlock the front door padlock';
    else if (d.chainCut) objective = '🎯 Chain cut! Now find the padlock key';
    else if (this.inventory.key && this.inventory.cutters) objective = '🎯 To the front door — cut the chain, unlock, run!';
    else if (this.inventory.key) objective = '🎯 Key found! Find the chain cutters';
    else if (this.inventory.cutters) objective = '🎯 Cutters found! Find the padlock key';
    else objective = '🎯 Search the house: padlock key + chain cutters';
    this.hud.setObjective(objective);
  }
}
