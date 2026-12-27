// Turns the server's 10 position updates per second into an even run.
// The local hero starts at once towards the ordered spot; everyone else follows the server's path a little behind.
import { PLAYER_RUN_SPEED } from '@aethelore/shared';

/** Distance kept behind the server while following, so that a late update does not stop the run. */
const FOLLOW_GAP = 40;
/** Further behind than this, a follower hurries. */
const CATCH_UP_GAP = 90;
/** Further apart than this is a teleport or a respawn. */
const SNAP_DISTANCE = 250;
/** Time for an order to reach the server and come back. */
const ORDER_GRACE = 0.5;
/** The server counts as moving this long after its last step. */
const SERVER_STEP_TIMEOUT = 0.2;

interface Spot {
  x: number;
  y: number;
}

const gap = (a: Spot, b: Spot): number => Math.hypot(a.x - b.x, a.y - b.y);

export class WalkMotion {
  x: number;
  y: number;
  moving = false;
  /** Horizontal direction of the ordered run, or null when the server decides where the hero looks. */
  facing: 1 | -1 | null = null;
  /** The last update moved the hero without walking. */
  snapped = false;
  private order: Spot | null = null;
  private orderAge = 0;
  private server: Spot;
  private serverStill = Number.POSITIVE_INFINITY;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.server = { x, y };
  }

  walkTo(spot: Spot): void {
    // A held key renews the order; its age still counts from the first one
    if (!this.order) this.orderAge = 0;
    else if ((spot.x - this.x) * (this.order.x - this.x) + (spot.y - this.y) * (this.order.y - this.y) <= 0) this.orderAge = 0;
    this.order = spot;
    if (Math.abs(spot.x - this.x) > 4) this.facing = spot.x > this.x ? 1 : -1;
  }

  cancelOrder(): void {
    this.order = null;
    this.facing = null;
  }

  update(dt: number, server: Spot): void {
    const stepped = server.x !== this.server.x || server.y !== this.server.y;
    const before = this.server;
    this.server = { x: server.x, y: server.y };
    this.serverStill = stepped ? 0 : this.serverStill + dt;
    this.orderAge += dt;
    const serverMoving = this.serverStill < SERVER_STEP_TIMEOUT;

    if (this.order && this.orderAge > ORDER_GRACE) {
      // The server has stopped, or it now runs somewhere else, such as to a monster
      const leaving = stepped && gap(server, this.order) > gap(before, this.order) + 1;
      if (!serverMoving || leaving) this.cancelOrder();
    }

    this.snapped = gap(this, server) > SNAP_DISTANCE;
    if (this.snapped) {
      this.cancelOrder();
      this.x = server.x;
      this.y = server.y;
      this.moving = false;
      return;
    }

    const goal = this.order ?? server;
    const left = gap(this, goal);
    if (!this.order && !this.moving && serverMoving && left < FOLLOW_GAP) return;
    const hurry = !this.order && left > CATCH_UP_GAP ? 1.3 : 1;
    const step = PLAYER_RUN_SPEED * hurry * dt;
    this.moving = left > 0.5;
    if (left <= step) {
      this.x = goal.x;
      this.y = goal.y;
    } else {
      this.x += ((goal.x - this.x) / left) * step;
      this.y += ((goal.y - this.y) / left) * step;
    }
  }
}
