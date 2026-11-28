// FIRST BEAK — the player: a turkey trapped in the farmer's house, eye
// height 0.55 m standing, 0.33 m crouched. Owns movement, stamina,
// feathers (lives), the noise it makes, the camera-parented beak-and-wings
// viewmodel, and the feather-burst feedback when something hurts.

import * as THREE from 'three';
import { TURKEY, HOUSE } from './config.js';
import { buildViewmodel } from './models.js';
import { resolveCollisions } from './world.js';

export class Turkey {
  constructor(camera, scene) {
    this.pos = new THREE.Vector3(HOUSE.turkeyStart.x, HOUSE.turkeyStart.y, HOUSE.turkeyStart.z);
    this.vy = 0;
    this.grounded = true;
    this.feathers = TURKEY.startFeathers;
    this.stamina = 1;
    this.invulnerable = 0;
    this.peckCooldown = 0;
    this.gobbleCooldown = 0;
    this.dead = false;
    this.sprintingNow = false;
    this.movingNow = false;
    this.crouchingNow = false;
    this.eyeNow = TURKEY.eyeHeight;
    this.hidden = false;
    this.noiseRadius = 0;
    this.stepTimer = 0;
    this.bobPhase = 0;

    this.viewmodel = buildViewmodel();
    camera.add(this.viewmodel);
    this.viewmodel.visible = false; // third-person camera now: the bird has a real body (game.js)
    this.camera = camera;

    // Feather burst pool: soft sprites that puff out on a hit.
    this.featherBursts = [];
    const geo = new THREE.PlaneGeometry(0.09, 0.16);
    const material = new THREE.MeshBasicMaterial({ color: 0xe8dcc4, side: THREE.DoubleSide, transparent: true });
    for (let i = 0; i < 26; i++) {
      const f = new THREE.Mesh(geo, material.clone());
      f.visible = false;
      scene.add(f);
      this.featherBursts.push({ mesh: f, vel: new THREE.Vector3(), life: 0 });
    }
  }

  reset() {
    this.pos.set(HOUSE.turkeyStart.x, HOUSE.turkeyStart.y, HOUSE.turkeyStart.z);
    this.vy = 0;
    this.grounded = true;
    this.feathers = TURKEY.startFeathers;
    this.stamina = 1;
    this.invulnerable = 0;
    this.dead = false;
  }

  // After a catch: back to the bedroom, feathers as they are.
  respawn() {
    this.pos.set(HOUSE.turkeyStart.x, HOUSE.turkeyStart.y, HOUSE.turkeyStart.z);
    this.vy = 0;
    this.grounded = true;
    this.invulnerable = TURKEY.invulnerableSeconds + 1.5;
  }

  burstFeathers(fromPos) {
    let used = 0;
    for (const f of this.featherBursts) {
      if (f.life > 0) continue;
      f.life = 0.9;
      f.mesh.visible = true;
      f.mesh.position.copy(fromPos).add(new THREE.Vector3(0, 0.5, 0));
      f.vel.set((Math.random() - 0.5) * 2.4, Math.random() * 2.2 + 0.8, (Math.random() - 0.5) * 2.4);
      if (++used >= 9) break;
    }
  }

  // Returns false when the hit is ignored (invulnerable or already caught).
  hurt(sound) {
    if (this.invulnerable > 0 || this.dead) return false;
    this.feathers -= 1;
    this.invulnerable = TURKEY.invulnerableSeconds;
    this.burstFeathers(this.pos);
    sound.squawk();
    return true;
  }

  update(dt, input, world, sound) {
    if (this.dead) return;
    this.invulnerable = Math.max(0, this.invulnerable - dt);
    this.peckCooldown = Math.max(0, this.peckCooldown - dt);
    this.gobbleCooldown = Math.max(0, this.gobbleCooldown - dt);

    this.crouchingNow = input.crouching && this.grounded;
    const { forward, strafe } = input.moveAxes();
    const wantSprint = input.sprinting && forward > 0 && this.stamina > 0.02 && !this.crouchingNow;
    this.sprintingNow = wantSprint && (forward !== 0 || strafe !== 0);
    if (this.sprintingNow) {
      this.stamina = Math.max(0, this.stamina - dt / TURKEY.sprintStaminaSeconds);
      if (Math.random() < dt * 7) sound.flap();
    } else {
      this.stamina = Math.min(1, this.stamina + dt / TURKEY.staminaRegenSeconds);
    }

    const speedF = this.crouchingNow ? forward * TURKEY.crouchSpeed
      : forward > 0 ? (this.sprintingNow ? TURKEY.sprintSpeed : TURKEY.walkSpeed)
        : forward < 0 ? forward * TURKEY.backSpeed : 0;
    const speedS = strafe * (this.crouchingNow ? TURKEY.crouchSpeed : TURKEY.strafeSpeed) * (this.sprintingNow ? 1.25 : 1);
    const fx = -Math.sin(input.yaw), fz = -Math.cos(input.yaw);
    const rx = Math.cos(input.yaw), rz = -Math.sin(input.yaw);
    const moveX = fx * speedF + rx * speedS;
    const moveZ = fz * speedF + rz * speedS;
    this.pos.x += moveX * dt;
    this.pos.z += moveZ * dt;
    this.movingNow = Math.abs(moveX) + Math.abs(moveZ) > 0.1;

    // Jump and glide (no jumping while crouched under furniture).
    if (input.takeJump() && this.grounded && !this.crouchingNow) {
      this.vy = TURKEY.jumpVelocity;
      this.grounded = false;
      sound.flap();
    } else input.takeJump();

    resolveCollisions(this.pos, TURKEY.radius, world.colliders, 0.62);
    this.pos.x = Math.max(-19.9, Math.min(26.9, this.pos.x));
    this.pos.z = Math.max(-12.4, Math.min(12.4, this.pos.z));

    // Vertical, against the farm's real floors (ground, upper floor,
    // loft, stair ramps): fall to them, step up onto them, glide down.
    const floorY = world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (!this.grounded) {
      this.vy -= TURKEY.gravity * dt;
      if (input.gliding && this.vy < -TURKEY.glideFallSpeed) this.vy = -TURKEY.glideFallSpeed;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= floorY) { this.pos.y = floorY; this.vy = 0; this.grounded = true; }
    } else if (floorY > this.pos.y) {
      this.pos.y = floorY; // stepped up
    } else if (floorY < this.pos.y - 0.4) {
      this.grounded = false; // walked off an edge
      this.vy = 0;
    } else {
      this.pos.y = floorY; // eased down the stairs
    }

    // Hidden = crouched inside a hiding spot on your own floor (under a
    // bed, in the wardrobe, under a table, behind the tractor...).
    this.hidden = false;
    if (this.crouchingNow) {
      for (const h of world.hideZones) {
        if (Math.abs(this.pos.y - h.floorY) > 1.1) continue;
        const dx = this.pos.x - h.x, dz = this.pos.z - h.z;
        if (dx * dx + dz * dz < h.r * h.r) { this.hidden = true; break; }
      }
    }

    // How much noise the farmer can hear from this movement.
    this.noiseRadius = !this.movingNow ? TURKEY.noise.still
      : this.crouchingNow ? TURKEY.noise.crouchMove
        : this.sprintingNow ? TURKEY.noise.sprintMove : TURKEY.noise.walkMove;

    // Head-bob and footstep sounds.
    if (this.movingNow && this.grounded) {
      this.bobPhase += dt * (this.sprintingNow ? 13 : 9);
      this.stepTimer -= dt;
      if (this.stepTimer <= 0) { sound.turkeyStep(); this.stepTimer = this.sprintingNow ? 0.24 : 0.34; }
    }

    // Camera height reference eases between standing and crouched.
    const eyeTarget = this.crouchingNow ? TURKEY.crouchEyeHeight : TURKEY.eyeHeight;
    this.eyeNow += (eyeTarget - this.eyeNow) * Math.min(1, dt * 10);
    const bob = this.movingNow && this.grounded ? Math.sin(this.bobPhase) * 0.035 : 0;
    this.bobNow = bob;

    // Third-person camera: a boom behind the turkey, swung by the
    // same yaw/pitch as the old eye camera (Q still glances back —
    // the boom swings around to the front). The boom shortens when
    // a wall is in the way, sampled against the collision boxes so
    // it never pokes through into the next room.
    const camYaw = input.cameraYaw();
    const cp = Math.cos(input.pitch), sp = Math.sin(input.pitch);
    const fwd = { x: -Math.sin(camYaw) * cp, y: sp, z: -Math.cos(camYaw) * cp };
    const anchor = { x: this.pos.x, y: this.pos.y + 1.25 + bob, z: this.pos.z };
    const BOOM = this.sprintingNow ? 3.4 : 3.1;
    let frac = 0.12;
    for (let s = 1; s >= 0.12; s -= 0.11) {
      let clear = true;
      for (let k = 1; k <= 4 && clear; k++) {
        const t = s * (k / 4);
        const px = anchor.x - fwd.x * BOOM * t;
        const py = anchor.y - fwd.y * BOOM * t + 0.5 * t;
        const pz = anchor.z - fwd.z * BOOM * t;
        for (const c of world.colliders) {
          if (px > c.minX - 0.26 && px < c.maxX + 0.26 && pz > c.minZ - 0.26 && pz < c.maxZ + 0.26
            && py > (c.minY ?? 0) - 0.1 && py < (c.maxY ?? 3) + 0.26) { clear = false; break; }
        }
      }
      if (clear) { frac = s; break; }
    }
    const cxp = anchor.x - fwd.x * BOOM * frac;
    const czp = anchor.z - fwd.z * BOOM * frac;
    let cyp = anchor.y - fwd.y * BOOM * frac + 0.5 * frac;
    const gY = world.groundHeight(cxp, czp, this.pos.y + 3) + 0.3;
    if (cyp < gY) cyp = gY;
    this.camera.position.set(cxp, cyp, czp);
    this.camera.lookAt(anchor.x + fwd.x * 2.5, anchor.y + fwd.y * 2.5 - 0.15, anchor.z + fwd.z * 2.5);
    // A touch of speed feel: the view widens a little at full sprint.
    const targetFov = this.sprintingNow ? 79 : 74;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
    const wings = this.viewmodel.userData.wings;
    const flapAmt = this.sprintingNow ? Math.sin(performance.now() * 0.03) * 0.55
      : !this.grounded ? 0.5 : Math.sin(this.bobPhase * 0.5) * 0.06;
    wings.left.rotation.z = 0.25 + flapAmt;
    wings.right.rotation.z = -0.25 - flapAmt;
    this.viewmodel.position.y = bob * 1.4 - (this.crouchingNow ? 0.16 : 0);
    this.viewmodel.rotation.x = this.invulnerable > 0 ? Math.sin(performance.now() * 0.05) * 0.02 : 0;

    // Feather bursts drift and fade.
    for (const f of this.featherBursts) {
      if (f.life <= 0) continue;
      f.life -= dt;
      f.vel.y -= 2.2 * dt;
      f.mesh.position.addScaledVector(f.vel, dt);
      f.mesh.rotation.x += dt * 5; f.mesh.rotation.y += dt * 4;
      f.mesh.material.opacity = Math.max(0, f.life);
      if (f.life <= 0) f.mesh.visible = false;
    }
  }
}
