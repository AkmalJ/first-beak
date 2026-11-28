// FIRST BEAK — keyboard and mouse input. Mouse look runs on pointer lock;
// Q is the look-back key, held to glance over your shoulder at the farmer.

export class Input {
  constructor(element) {
    this.keys = new Set();
    this.yaw = Math.PI; // facing +z, down the track (three.js looks down -z, so PI turns us around)
    this.pitch = 0;
    this.lookBackBlend = 0; // 0 = looking forward, 1 = fully turned around
    this.locked = false;
    this.peckQueued = false;
    this.gobbleQueued = false;
    this.jumpQueued = false;

    addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      if (e.code === 'KeyE') this.peckQueued = true;
      if (e.code === 'KeyF') this.gobbleQueued = true;
      if (e.code === 'Space') { this.jumpQueued = true; e.preventDefault(); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());

    element.addEventListener('click', () => {
      if (!this.locked) element.requestPointerLock();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === element;
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.yaw -= e.movementX * 0.0021;
      this.pitch -= e.movementY * 0.0021;
      this.pitch = Math.max(-1.1, Math.min(1.1, this.pitch));
    });
  }

  down(code) { return this.keys.has(code); }

  // Movement axes relative to where the turkey is facing.
  moveAxes() {
    const forward = (this.down('KeyW') || this.down('ArrowUp') ? 1 : 0)
      - (this.down('KeyS') || this.down('ArrowDown') ? 1 : 0);
    const strafe = (this.down('KeyD') || this.down('ArrowRight') ? 1 : 0)
      - (this.down('KeyA') || this.down('ArrowLeft') ? 1 : 0);
    return { forward, strafe };
  }

  get sprinting() { return this.down('ShiftLeft') || this.down('ShiftRight'); }
  get crouching() { return this.down('KeyC') || this.down('ControlLeft'); }
  get gliding() { return this.down('Space'); }
  get lookingBack() { return this.down('KeyQ'); }

  update(dt) {
    const target = this.lookingBack ? 1 : 0;
    const step = dt * 7;
    this.lookBackBlend += Math.max(-step, Math.min(step, target - this.lookBackBlend));
  }

  // The yaw the camera should actually use, with the look-back turn blended in.
  cameraYaw() { return this.yaw + this.lookBackBlend * Math.PI; }

  takePeck() { const v = this.peckQueued; this.peckQueued = false; return v; }
  takeGobble() { const v = this.gobbleQueued; this.gobbleQueued = false; return v; }
  takeJump() { const v = this.jumpQueued; this.jumpQueued = false; return v; }
}
