// What the player is pressing: keys and mouse on a computer, the stick, look area and buttons on a
// phone. The engine asks once a frame.

import type { MoveInput } from '../../../core/blocky/physics.ts';
import type { Controls } from './engine.ts';

const MOUSE_SPEED = 0.0024;
const TOUCH_SPEED = 0.0065;
const ARROW_SPEED = 2.2; // radians a second

export class Input implements Controls {
  private keys = new Set<string>();
  private yaw = 0;
  private pitch = 0;
  private lastTime = performance.now();
  /** Stick position, each axis -1..1 (up is forward). */
  stick = { x: 0, y: 0 };
  /** Phone buttons held down. */
  jumpHeld = false;
  downHeld = false;

  key(code: string, down: boolean): void {
    if (down) this.keys.add(code);
    else this.keys.delete(code);
  }

  /** Lets go of everything, e.g. when the window loses focus mid-step. */
  clear(): void {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.jumpHeld = false;
    this.downHeld = false;
  }

  mouse(dx: number, dy: number): void {
    this.yaw -= dx * MOUSE_SPEED;
    this.pitch -= dy * MOUSE_SPEED;
  }

  touchLook(dx: number, dy: number): void {
    this.yaw -= dx * TOUCH_SPEED;
    this.pitch -= dy * TOUCH_SPEED;
  }

  move(): MoveInput {
    const k = this.keys;
    const forward = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0) + this.stick.y;
    const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.stick.x;
    const shift = k.has('ShiftLeft') || k.has('ShiftRight');
    return {
      forward,
      strafe,
      jump: k.has('Space') || this.jumpHeld,
      down: shift || this.downHeld,
      sprint: shift || Math.hypot(this.stick.x, this.stick.y) > 0.97
    };
  }

  look(): { yaw: number; pitch: number } {
    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1);
    this.lastTime = now;
    const k = this.keys;
    const yaw = this.yaw + ((k.has('ArrowLeft') ? 1 : 0) - (k.has('ArrowRight') ? 1 : 0)) * ARROW_SPEED * dt;
    const pitch = this.pitch + ((k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0)) * ARROW_SPEED * dt;
    this.yaw = 0;
    this.pitch = 0;
    return { yaw, pitch };
  }
}
