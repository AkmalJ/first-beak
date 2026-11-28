// FIRST BEAK — the farmer, Granny-style: he PATROLS the house room to
// room, INVESTIGATES noises and glimpses, SEARCHES the hiding spots near
// where he last saw you, and CHASES on sight. Every catch teaches him the
// house a little better — he gets faster. He hears through walls; he only
// sees through doorways.

import * as THREE from 'three';
import { FARMER, HOUSE } from './config.js';
import { buildFarmer, animateFarmer } from './models.js';
import { resolveCollisions, hasLineOfSight } from './world.js';

export class Farmer {
  constructor(scene, model = null) {
    // With a Blender model, an outer group carries the position (and the
    // floor height) while the model itself bobs and leans inside it.
    this.glb = !!model;
    this.inner = model || buildFarmer();
    this.group = new THREE.Group();
    this.group.add(this.inner);
    scene.add(this.group);
    this.pos = this.group.position;
    this.scene = scene;
    this.reset();
  }

  reset() {
    this.pos.set(HOUSE.farmerStart.x, 0, HOUSE.farmerStart.z);
    this.state = 'patrol';
    this.facing = 0;
    this.lastSeen = new THREE.Vector3(HOUSE.turkeyStart.x, 0, HOUSE.turkeyStart.z);
    this.timeSinceSeen = 0;
    this.searchTimer = 0;
    this.stun = 0;
    this.stepTimer = 0;
    this.catches = 0;
    this.patrolIndex = 0;
    this.investigatePoint = null;
    this.investigateTimer = 0;
    this.searchQueue = [];
    this.searchPause = 0;
    this.path = [];
    this.pathTimer = 0;
    this.pathGoal = null;
    this.stuckTimer = 1.2;
    this.lastPos = this.pos.clone();
    this.unstickT = 0;
    this.unstickPoint = null;
    this.unstickSide = 1;
    this.moveTarget = null;
  }

  distanceTo(p) {
    return Math.hypot(this.pos.x - p.x, this.pos.z - p.z);
  }

  canSee(turkey, world) {
    const dx = turkey.pos.x - this.pos.x, dz = turkey.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const range = turkey.hidden ? 5.5 : FARMER.sightRange;
    if (dist > range) return false;
    // Another floor entirely — unless he is close (a stairwell, a
    // landing edge), where the 3D sight line below decides.
    if (Math.abs(turkey.pos.y - this.pos.y) > 2.6 && dist > 7) return false;
    if (dist < 2.6) return true; // close enough to spot even a crouching bird
    const fx = Math.sin(this.facing), fz = Math.cos(this.facing);
    const dot = (dx * fx + dz * fz) / (dist || 1);
    if (dot < Math.cos(FARMER.sightHalfAngle)) return false;
    return hasLineOfSight(
      this.pos.x, this.pos.y + 1.55, this.pos.z,
      turkey.pos.x, turkey.pos.y + 0.45, turkey.pos.z, world.losWalls);
  }

  // A noise somewhere in the house: if it is loud enough to reach him, he
  // comes to look. radius = how far the sound carries; a floor between
  // him and the noise muffles it.
  hearNoise(x, z, radius, world, knownY = null) {
    const d = Math.hypot(this.pos.x - x, this.pos.z - z);
    // knownY: the caller's floor when it knows it (the turkey's own y).
    // Without it the noise is assumed to be on the farmer's floor —
    // groundHeight from his height cannot see another floor's surface.
    const noiseY = knownY !== null ? knownY : world.groundHeight(x, z, this.pos.y);
    const effRadius = Math.abs(noiseY - this.pos.y) > 2 ? radius * 0.5 : radius;
    if (d > effRadius) return false;
    if (this.state === 'chase') return true; // already on you; noted
    this.investigatePoint = new THREE.Vector3(x, noiseY, z);
    this.investigateTimer = 0;
    if (this.state !== 'investigate') this.state = 'investigate';
    return true;
  }

  stunFor(seconds) {
    this.stun = Math.max(this.stun, seconds);
  }

  chaseSpeed() {
    return FARMER.speeds.chase + this.catches * FARMER.chaseRampPerCatch;
  }

  // Is the straight segment (ax,az) -> (bx,bz) walkable for a farmer
  // standing at height ay? The floor must stay level-ish along it, and
  // no solid box may poke into his span: a counter, a bed, the tractor
  // all have level floor beyond them, so a floor-only check waves him
  // straight into the furniture.
  corridorClear(world, ax, az, ay, bx, bz) {
    const dx = bx - ax, dz = bz - az;
    const d = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(d / 0.5));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = ax + dx * t, sz = az + dz * t;
      const h = world.groundHeight(sx, sz, ay);
      if (Math.abs(h - ay) > 0.65) return false;
      for (const c of world.colliders) {
        if (sx > c.minX - FARMER.radius && sx < c.maxX + FARMER.radius
          && sz > c.minZ - FARMER.radius && sz < c.maxZ + FARMER.radius
          && (c.maxY ?? 3) > h + 0.03 && (c.minY ?? 0) < h + 1.77) return false;
      }
    }
    return true;
  }

  // BFS over the room graph: a waypoint chain from near the farmer to near
  // the target, used whenever a wall blocks the straight line.
  computePath(world, target) {
    const nodes = world.nodes, adj = world.adjacency;
    // Nearest node on the same floor as refY — without the floor penalty
    // a ground target under the loft would snap to a loft node.
    const nearest = (p, refY) => {
      let best = 0, bd = Infinity;
      nodes.forEach((n, i) => {
        const d = Math.hypot(n.x - p.x, n.z - p.z) + (Math.abs(n.y - refY) > 2 ? 25 : 0);
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    };
    // The graph only vouches for its own edges — the final leg from
    // the last node to the target is unauthored and can cross a bed
    // or a counter, leaving him grinding on the furniture while the
    // turkey waits on the other side. If that leg is blocked, splice
    // in a flank node: the closest node he can reach AND that can
    // reach the target, both by clear corridors.
    const finish = (chain) => {
      const ty = target.y ?? this.pos.y;
      const lastPt = chain.length >= 2 ? chain[chain.length - 2] : this.pos;
      const ly = lastPt.y ?? this.pos.y;
      if (this.corridorClear(world, lastPt.x, lastPt.z, ly, target.x, target.z)) return chain;
      const cands = nodes
        .map((n) => ({ n, cost: Math.hypot(n.x - lastPt.x, n.z - lastPt.z) + Math.hypot(n.x - target.x, n.z - target.z) }))
        .filter((c) => Math.abs(c.n.y - ty) < 2 && Math.hypot(c.n.x - lastPt.x, c.n.z - lastPt.z) > 0.4)
        .sort((a, b) => a.cost - b.cost);
      for (const c of cands) {
        if (this.corridorClear(world, lastPt.x, lastPt.z, ly, c.n.x, c.n.z)
          && this.corridorClear(world, c.n.x, c.n.z, c.n.y, target.x, target.z)) {
          chain.splice(chain.length - 1, 0, c.n.clone());
          break;
        }
      }
      return chain;
    };
    const start = nearest(this.pos, this.pos.y), goal = nearest(target, target.y ?? this.pos.y);
    if (start === goal) return finish([target.clone()]);
    const prev = new Array(nodes.length).fill(-1);
    const queue = [start];
    prev[start] = start;
    while (queue.length) {
      const cur = queue.shift();
      if (cur === goal) break;
      for (const nb of adj[cur]) {
        if (prev[nb] === -1) { prev[nb] = cur; queue.push(nb); }
      }
    }
    if (prev[goal] === -1) return finish([target.clone()]);
    const chain = [];
    let cur = goal;
    while (cur !== start) { chain.unshift(nodes[cur].clone()); cur = prev[cur]; }
    chain.push(target.clone());
    return finish(chain);
  }

  // Move toward a point, pathfinding around walls when needed.
  moveToward(dt, world, target, speed, sound) {
    // "Direct" needs a clear sight line AND a compatible floor: a
    // turkey visible on the landing through the stairwell is NOT
    // directly reachable — beelining at her walks him into the side
    // of the staircase, under the ramp, where he flip-flops forever.
    // With more than ~a metre of height between them he must path
    // (which routes him up the ramps); on the ramp itself the gap
    // closes under the threshold and the beeline takes over.
    // "Direct" also needs the straight line to be WALKABLE: sample
    // the floor along it. Mid-ramp, a turkey on the loft is within
    // the height gate and visible, but the beeline leaves the narrow
    // ramp sideways and drops him to the barn floor underneath her.
    const direct = (() => {
      if (Math.abs((target.y ?? 0) - this.pos.y) >= 1.2) return false;
      if (!this.corridorClear(world, this.pos.x, this.pos.z, this.pos.y, target.x, target.z)) return false;
      return hasLineOfSight(
        this.pos.x, this.pos.y + 1.0, this.pos.z,
        target.x, (target.y ?? 0) + 1.0, target.z,
        world.losWalls);
    })();
    // Wedged (no real progress for a while — a chair gap, a box
    // corner): sidestep perpendicular to the goal for a beat, then
    // resume. Alternates sides so repeated wedges walk him around.
    this.stuckTimer -= dt;
    this.clock = (this.clock || 0) + dt;
    if (this.unstickT <= 0 && this.stuckTimer <= 0 && speed > 0) {
      const gx = target.x - this.pos.x, gz = target.z - this.pos.z;
      const gl = Math.hypot(gx, gz);
      if (gl > 0.5) {
        this.unstickSide *= -1;
        // Escalate: a 1.3 m sidestep does not clear a bed or a long
        // counter — if he wedges again right after a sidestep, step
        // wider, and wider again, until he is around the obstacle.
        this.unstickChain = (this.clock - (this.lastUnstickClock ?? -99) < 4)
          ? (this.unstickChain || 0) + 1 : 1;
        this.lastUnstickClock = this.clock;
        const step = Math.min(2.8, 1.3 * (1 + 0.45 * (this.unstickChain - 1)));
        this.unstickPoint = new THREE.Vector3(
          this.pos.x + (-gz / gl) * step * this.unstickSide,
          this.pos.y,
          this.pos.z + (gx / gl) * step * this.unstickSide);
        this.unstickT = 0.8;
        this.path = [];
        this.pathGoal = null;
      }
      this.stuckTimer = 1.2;
      this.lastPos.copy(this.pos);
    }
    if (this.unstickT > 0) {
      this.unstickT -= dt;
      this.moveTarget = this.unstickPoint;
    } else if (direct) {
      this.path = [];
      this.pathGoal = null;
      this.moveTarget = target;
    } else {
      // Keep a computed path while it still leads to this target: a
      // timed replan re-snaps the start node and can drop the very
      // approach waypoint he is walking to (a stair foot), making him
      // cut the corner into the staircase curb and grind there.
      // Replan only for a moved goal, an exhausted path, or no
      // measurable progress for a while (genuinely stuck).
      const goalMoved = !this.pathGoal
        || (this.pathGoal.x - target.x) ** 2 + (this.pathGoal.z - target.z) ** 2 > 4;
      if (!this.path.length || goalMoved || this.stuckTimer <= 0) {
        this.path = this.computePath(world, target);
        this.pathGoal = target.clone();
        this.stuckTimer = 1.2;
        this.lastPos.copy(this.pos);
      }
      this.moveTarget = this.path[0] || target;
      // Consume a waypoint only when genuinely at it: 2D-close AND on
      // its floor. A generous radius lets him "reach" the stair-foot
      // node while still north of the ramp, then cut the corner into
      // the staircase's side — the ramp must be entered at the foot
      // and followed along its axis.
      const wdx = this.moveTarget.x - this.pos.x, wdz = this.moveTarget.z - this.pos.z;
      if (this.moveTarget !== target && wdx * wdx + wdz * wdz < 0.45 * 0.45
        && Math.abs((this.moveTarget.y ?? 0) - this.pos.y) < 1.0) {
        this.path.shift();
        this.moveTarget = this.path[0] || target;
      }
    }
    const dx = this.moveTarget.x - this.pos.x, dz = this.moveTarget.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.05 || speed <= 0) return;
    const dir = new THREE.Vector3(dx / d, 0, dz / d);
    this.facing = Math.atan2(dir.x, dir.z);
    this.pos.addScaledVector(dir, Math.min(speed * dt, d));
    // Follow the floor FIRST: step up stairs instantly, drop off edges
    // fast. Collisions must see the NEW height — checked at the old
    // height, a ramp-side curb traps him at its corner (his feet are
    // still below its top on the step where he reaches it).
    const gy = world.groundHeight(this.pos.x, this.pos.z, this.pos.y);
    if (gy > this.pos.y) this.pos.y = gy;
    else this.pos.y = Math.max(gy, this.pos.y - 7 * dt);
    resolveCollisions(this.pos, FARMER.radius, world.colliders, 1.8);
    // Progress bookkeeping for the stuck-replan above.
    if (this.lastPos && this.pos.distanceToSquared(this.lastPos) > 0.09) {
      this.lastPos.copy(this.pos);
      this.stuckTimer = 1.2;
    }
    this.stepTimer -= dt;
    if (this.stepTimer <= 0) {
      sound.bootStep(speed > 4);
      this.stepTimer = speed > 4 ? 0.3 : 0.48;
    }
  }

  // events: { spotted(), lost(), caught() }
  update(dt, t, turkey, world, sound, events) {
    const dist = this.distanceTo(turkey.pos);

    if (this.stun > 0) {
      this.stun -= dt;
      this.animate(t, 0, true);
      this.group.rotation.y = this.facing;
      return;
    }

    const sees = this.canSee(turkey, world);

    // --- state transitions ---
    if (sees) {
      if (this.state !== 'chase') events.spotted();
      this.state = 'chase';
      this.lastSeen.copy(turkey.pos);
      this.timeSinceSeen = 0;
    } else if (this.state === 'chase') {
      this.timeSinceSeen += dt;
      if (this.timeSinceSeen > FARMER.loseSightSeconds) {
        this.state = 'search';
        this.searchTimer = FARMER.searchSeconds;
        // Check the hiding spots nearest to where you vanished (spots on
        // another floor count double — he checks his own floor first).
        this.searchQueue = world.hideZones
          .map((h) => ({
            h,
            d: Math.hypot(h.x - this.lastSeen.x, h.z - this.lastSeen.z)
              + (Math.abs(h.floorY - this.pos.y) > 2 ? 12 : 0),
          }))
          .sort((a, b) => a.d - b.d)
          .slice(0, 3)
          .map((e) => e.h);
        this.searchPause = 0;
        events.lost();
      }
    }

    let speed = 0;
    if (this.state === 'patrol') {
      const nodes = world.nodes;
      const loop = world.patrolLoop;
      const target = nodes[loop[this.patrolIndex % loop.length]];
      speed = FARMER.speeds.patrol;
      this.moveToward(dt, world, target, speed, sound);
      if (this.distanceTo(target) < 0.9) this.patrolIndex++;
    } else if (this.state === 'investigate') {
      const target = this.investigatePoint || this.lastSeen;
      if (this.distanceTo(target) > 1.1) {
        speed = FARMER.speeds.investigate;
        this.moveToward(dt, world, target, speed, sound);
      } else {
        // Arrived: stand and turn, lantern sweeping the room.
        this.investigateTimer += dt;
        this.facing += dt * 1.5;
        if (this.investigateTimer > FARMER.investigateLookSeconds) {
          this.state = 'patrol';
          this.investigatePoint = null;
        }
      }
    } else if (this.state === 'search') {
      this.searchTimer -= dt;
      if (this.searchTimer <= 0) {
        this.state = 'patrol';
      } else if (this.searchQueue.length) {
        const spot = this.searchQueue[0];
        const spotPos = new THREE.Vector3(spot.x, spot.floorY, spot.z);
        if (this.distanceTo(spotPos) > 0.95) {
          speed = FARMER.speeds.search;
          this.moveToward(dt, world, spotPos, speed, sound);
        } else {
          // Peer into the spot: if you're in it, the grab check below ends it.
          this.facing = Math.atan2(spot.x - this.pos.x, spot.z - this.pos.z);
          this.searchPause += dt;
          if (this.searchPause > FARMER.searchSpotPauseSeconds) {
            this.searchQueue.shift();
            this.searchPause = 0;
          }
        }
      } else {
        speed = FARMER.speeds.search;
        this.moveToward(dt, world, this.lastSeen, speed, sound);
      }
    } else if (this.state === 'chase') {
      speed = this.chaseSpeed();
      this.moveToward(dt, world, turkey.pos, speed, sound);
    }

    this.group.rotation.y = this.facing;
    this.animate(t, speed / 7, false);

    // --- the grab ---
    if (dist < FARMER.catchRadius && Math.abs(turkey.pos.y - this.pos.y) < 1.7
      && turkey.invulnerable <= 0 && !turkey.dead) {
      events.caught();
    }
  }

  // The procedural farmer swings its built limbs; the Blender farmer is a
  // static mesh, so it bobs, rocks and leans as one piece instead.
  animate(t, speedFactor, stunned) {
    if (!this.glb) {
      animateFarmer(this.inner, t, speedFactor, stunned);
      return;
    }
    const g = this.inner;
    const step = 6 + speedFactor * 4;
    g.position.y = Math.abs(Math.sin(t * step)) * 0.045 * (speedFactor > 0.02 ? 1 : 0);
    g.rotation.z = stunned ? Math.sin(t * 30) * 0.04 : Math.sin(t * step) * 0.02;
    g.rotation.x = stunned ? 0 : 0.05 + speedFactor * 0.04;
  }
}
