// Self-check for walk-motion. From apps/client: tsx src/engine/walk-motion.check.ts
import { PLAYER_RUN_SPEED } from '@aethelore/shared';
import { WalkMotion } from './walk-motion.js';

const DT = 1 / 60;
const check = (ok: boolean, what: string) => {
  if (!ok) throw new Error(what);
};

/** Runs a hero against a server that ticks every 100 ms and hears orders `latency` seconds late. */
function run(opts: { seconds: number; latency: number; predict: boolean; jitter?: number; orders: Array<{ at: number; x: number }> }) {
  const motion = new WalkMotion(0, 0);
  const orders = opts.orders.map((o) => ({ ...o, sent: false, heard: false }));
  const server = { x: 0, y: 0 };
  let seen = { ...server };
  const updates: Array<{ at: number; x: number }> = [];
  let target = 0;
  let nextTick = 0.1;
  const xs: number[] = [];
  const moving: boolean[] = [];
  for (let t = 0; t < opts.seconds; t += DT) {
    for (const o of orders) {
      if (!o.sent && t >= o.at) {
        o.sent = true;
        if (opts.predict) motion.walkTo({ x: o.x, y: 0 });
      }
      if (!o.heard && t >= o.at + opts.latency) {
        o.heard = true;
        target = o.x;
      }
    }
    if (t >= nextTick) {
      const d = target - server.x;
      server.x += Math.sign(d) * Math.min(Math.abs(d), PLAYER_RUN_SPEED * 0.1);
      const late = (Math.round(nextTick * 10) % 3 === 0 ? 1 : 0) * (opts.jitter ?? 0);
      updates.push({ at: nextTick + opts.latency + late, x: server.x });
      nextTick += 0.1;
    }
    while (updates.length && updates[0]!.at <= t) seen = { x: updates.shift()!.x, y: 0 };
    motion.update(DT, seen);
    xs.push(motion.x);
    moving.push(motion.moving);
  }
  return { xs, moving, motion };
}

const FULL = PLAYER_RUN_SPEED * DT;
for (const [predict, jitter] of [[true, 0], [true, 0.05], [false, 0], [false, 0.05]] as const) {
  const { xs, motion } = run({ seconds: 4, latency: 0.04, predict, jitter, orders: [{ at: 0.05, x: 600 }] });
  const name = `${predict ? 'own' : 'other'} hero, jitter ${jitter}`;
  const steps = xs.slice(1).map((x, i) => x - xs[i]!);
  const first = steps.findIndex((s) => s > 0.01);
  const last = steps.length - 1 - [...steps].reverse().findIndex((s) => s > 0.01);
  for (const s of steps.slice(first + 1, last)) check(s > FULL * 0.99 && s < FULL * 1.31, `${name}: uneven step ${s.toFixed(2)}`);
  check(Math.abs(motion.x - 600) < 0.01 && !motion.moving, `${name}: ends at ${motion.x}`);
  check(first * DT < (predict ? 0.07 : 0.4), `${name}: starts after ${(first * DT).toFixed(2)} s`);
}

// Letting go of the key stops within a few pixels, and never walks back
const held = run({ seconds: 3, latency: 0.04, predict: true, orders: [{ at: 0, x: 400 }, { at: 0.6, x: 175 }] });
check(Math.abs(held.motion.x - 175) < 0.01, `release: ends at ${held.motion.x}`);

// An order the server ignores is undone
const ignored = new WalkMotion(0, 0);
ignored.walkTo({ x: 200, y: 0 });
for (let t = 0; t < 2; t += DT) ignored.update(DT, { x: 0, y: 0 });
check(ignored.x === 0 && !ignored.moving, `ignored order: stays at ${ignored.x}`);

// A run elsewhere, such as to a monster, takes over from an earlier order
const taken = new WalkMotion(0, 0);
taken.walkTo({ x: 100, y: 0 });
let sx = 0;
for (let t = 0, next = 0.1; t < 3; t += DT) {
  if (t >= next && sx > -400) {
    sx -= PLAYER_RUN_SPEED * 0.1;
    next += 0.1;
  }
  taken.update(DT, { x: sx, y: 0 });
}
check(taken.x === sx, `other run: ends at ${taken.x}, server at ${sx}`);

const respawned = new WalkMotion(0, 0);
respawned.update(DT, { x: 900, y: 0 });
check(respawned.x === 900 && respawned.snapped, 'respawn does not slide');
console.log('walk-motion ok');
