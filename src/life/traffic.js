/* Pure: cars that keep to their lanes, keep their distance and stop for red. Moved a little at a time with step(dt). */
import { along, green } from './roads.js';

const FASTER = 7, // ft in a second, each second
  BRAKE = 11,
  GAP = 6; // ft between two that stand still

/** kinds: how long each kind of car is, in ft, and how many of a hundred are of it. */
export function traffic({ lanes, doors }, n, rnd, kinds) {
  const cars = [];
  let time = 0;
  const pick = (list, share) => {
    let k = rnd() * list.reduce((a, x) => a + share(x), 0);
    return list.find((x) => (k -= share(x)) <= 0) || list[list.length - 1];
  };
  const plan = (c) => (c.turn = c.on.turns.length ? pick(c.on.turns, (t) => t.share) : null);
  const kind = (lane) => {
    const k = pick(kinds.map((x, i) => ({ ...x, i })), (x) => (x.big && lane.street.w < 45 ? 0 : x.share));
    return { kind: k.i, long: k.long };
  };
  // more of them on the wide streets
  const start = lanes.filter((l) => l.len > 60);
  for (let i = 0; i < n * 4 && cars.length < n; i++) {
    const on = pick(start, (l) => l.len * l.street.w ** 1.3),
      s = 10 + rnd() * (on.len - 20);
    if (cars.some((c) => c.on === on && Math.abs(c.s - s) < 45)) continue;
    const c = { id: cars.length, on, lane: on, s, v: on.speed * 0.6, mood: 0.85 + 0.25 * rnd(), color: rnd(), ...kind(on) };
    plan(c);
    cars.push(c);
  }
  /** The free road ahead of a car, and how fast what is at its end goes. */
  function ahead(c, lists) {
    const mine = lists.get(c.on),
      next = mine[mine.indexOf(c) - 1];
    if (next) return [next.s - c.s - (next.long + c.long) / 2, next.v];
    const left = c.on.len - c.s;
    // a red light, when there is still room to stop
    if (!c.on.turning && c.on.to && !green(c.on.to, c.on.group, time) && left > (c.v * c.v) / (2.4 * BRAKE)) return [left - c.long / 2 + GAP - 2, 0];
    const path = c.on.turning ? c.then : c.turn?.path;
    if (!path) return [1e4, c.v];
    const there = lists.get(path) || [],
      last = there[there.length - 1];
    if (last) return [left + last.s - (last.long + c.long) / 2, last.v];
    if (!c.on.turning && c.turn) {
      const far = lists.get(c.turn.to) || [],
        l = far[far.length - 1];
      if (l) return [left + path.len + l.s - (l.long + c.long) / 2, l.v];
    }
    return [1e4, c.v];
  }
  function step(dt) {
    time += dt;
    const lists = new Map();
    for (const c of cars) lists.set(c.on, [...(lists.get(c.on) || []), c]);
    for (const l of lists.values()) l.sort((a, b) => b.s - a.s);
    for (const c of cars) {
      const [gap, v] = ahead(c, lists),
        // slows down for a turn before it gets there
        bend = !c.on.turning && c.turn && c.turn.path.speed < c.on.speed ? Math.sqrt(c.turn.path.speed ** 2 + 2 * 5 * Math.max(0, c.on.len - c.s)) : Infinity,
        want = Math.max(4, Math.min(c.on.speed * c.mood, bend)),
        near = GAP + c.v * 1.05 + (c.v * (c.v - v)) / (2 * Math.sqrt(FASTER * BRAKE)),
        a = FASTER * (1 - (c.v / want) ** 3 - (Math.max(0, near) / Math.max(1, gap)) ** 2);
      c.acc = Math.max(-2.2 * BRAKE, a);
    }
    for (const c of cars) {
      c.v = Math.max(0, c.v + c.acc * dt);
      c.s += c.v * dt;
      while (c.s > c.on.len) {
        const over = c.s - c.on.len;
        if (c.on.turning) {
          c.on = c.lane = c.then;
          c.then = null;
          plan(c);
        } else if (c.turn) {
          c.then = c.turn.to;
          c.on = c.turn.path;
        } else {
          // it left the board. Another one comes in where there is room
          const free = doors.filter((d) => !cars.some((o) => o !== c && o.on === d && o.s < 60));
          if (!free.length) {
            c.s = c.on.len;
            c.v = 0;
            break;
          }
          c.on = c.lane = pick(free, (d) => d.street.w ** 1.3);
          Object.assign(c, kind(c.on), { color: rnd(), fresh: true });
          plan(c);
          c.s = 0;
          break;
        }
        c.s = over;
      }
    }
  }
  /** Where a car is and the way it points. */
  const at = (c) => along(c.on, c.s);
  return { cars, step, at, get time() { return time; } }; // prettier-ignore
}
