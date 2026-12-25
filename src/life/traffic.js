/*
 * Pure: cars that keep to their lanes and keep their distance. At a crossing each one waits until its way over it is free: the
 * light is green or it stood at the stop sign, nobody is on a way that crosses its own, and there is room behind the last car on
 * the other side. So two cars are never in the same place. Someone who stands in the road is one more thing to stop for, and the
 * cars behind wait too. Moved a little at a time with step(dt, you).
 */
import { along, closest, green } from './roads.js';

const FASTER = 7, // ft in a second, each second
  BRAKE = 11,
  GAP = 8, // ft between two that stand still
  LINE = 2, // ft from the front of a car to the line it stops at
  PATIENCE = 6, // s. Who waits longer than this goes before those that come later
  STUCK = 60, // s. After this a car goes anyway, so nothing can lock up for good
  MORE = 6, // ft more than that to someone who stands in the road
  HALF = [2.95, 4.2], // ft from the middle of a car and of a bus to its side
  BESIDE = 2, // ft. Someone who is closer to the side of a car than this is in its way
  SWING = [1.6, 5], // ft, the same in a turn, where the front of a car and of a bus swings out
  HARD = 45, // ft in a second, each second: how hard it brakes when someone steps out right in front of it
  SPARE = 2; // ft. It never gets closer to anyone than this

/**
 * kinds: how long each kind of car is, in ft, and how many of a hundred are of it. onRoad(p): whether a point is where cars drive.
 * Someone who is not, on the sidewalk, is in nobody's way, however wide a bus turns.
 */
export function traffic({ lanes, doors }, n, rnd, kinds, onRoad = () => true) {
  const cars = [];
  let time = 0,
    was = null, // [x, y] of whoever stands on the street now, also on the sidewalk
    you = null, // the same, while they are in the road
    held = false; // whether a car waits for them. Then no car loses its patience and goes anyway
  const spots = new Map(); // by path: where on it they are
  const pick = (list, share) => {
    let k = rnd() * list.reduce((a, x) => a + share(x), 0);
    return list.find((x) => (k -= share(x)) <= 0) || list[list.length - 1];
  };
  const plan = (c) => {
    // buses keep to the avenues where they can
    const wide = c.big ? c.on.turns.filter((t) => t.to.street.w >= 45) : [];
    c.turn = c.on.turns.length ? pick(wide.length ? wide : c.on.turns, (t) => t.share) : null;
    c.pass = c.stood = false;
    c.asked = undefined;
    c.lost = 0;
  };
  const kind = (lane) => {
    const k = pick(kinds.map((x, i) => ({ ...x, i })), (x) => (x.big && lane.street.w < 45 ? 0 : x.share));
    return { kind: k.i, long: k.long, big: !!k.big };
  };
  // more of them on the wide streets
  const start = lanes.filter((l) => l.len > 60);
  for (let i = 0; i < n * 8 && cars.length < n; i++) {
    const on = pick(start, (l) => l.len * l.street.w ** 1.3),
      s = 20 + rnd() * (on.len - 45);
    if (cars.some((c) => c.on === on && Math.abs(c.s - s) < 50)) continue;
    // gone: how far it drove. held: the ways over crossings that it still covers a part of
    const c = { id: cars.length, on, lane: on, s, v: on.speed * 0.4, mood: 0.85 + 0.25 * rnd(), color: rnd(), gone: 0, held: [], ...kind(on) };
    plan(c);
    cars.push(c);
  }

  /** How far along a path someone stands who is in the way there, or nothing when a car can pass them. */
  function inWay(path, big) {
    if (!spots.has(path)) spots.set(path, closest(path, you));
    const [s, off] = spots.get(path);
    return off < HALF[+big] + BESIDE + (path.turning ? SWING[+big] : 0) ? s : null;
  }
  /** The free road from the front of a car to whoever stands in its way. */
  function toYou(c) {
    if (!you) return Infinity;
    let far = Infinity;
    const see = (path, from) => {
        const s = inWay(path, c.big);
        // once its front is past them it goes on
        if (s !== null && from + s > c.long / 2 - 1) far = Math.min(far, from + s - c.long / 2);
      },
      left = c.on.len - c.s;
    see(c.on, -c.s);
    if (c.on.turning) see(c.then, left);
    else if (c.pass) {
      see(c.turn.path, left);
      see(c.turn.to, left + c.turn.path.len);
    }
    return far;
  }
  /** Whether a point is in a car that is at a place, or within so many ft of it. */
  const covers = (c, [x, y, dx, dy], p, room = 0) =>
    Math.abs((p[0] - x) * dx + (p[1] - y) * dy) < c.long / 2 + room && Math.abs((p[0] - x) * dy - (p[1] - y) * dx) < HALF[+c.big] + room;
  /** The free road ahead of a car, and how fast what is at its end goes. */
  function ahead(c, lists) {
    const mine = lists.get(c.on),
      next = mine[mine.indexOf(c) - 1];
    if (next) return [next.s - c.s - (next.long + c.long) / 2, next.v];
    const left = c.on.len - c.s;
    let best = [1e4, c.v];
    const see = (o, far) => {
        const gap = far - (o.long + c.long) / 2;
        if (gap < best[0]) best = [gap, o.v];
      },
      last = (path, far) => {
        const l = lists.get(path);
        if (l) see(l[l.length - 1], far + l[l.length - 1].s);
        return !!l;
      };
    if (c.on.turning) last(c.then, left);
    else if (c.turn) {
      // the ones that left this lane before it, whichever way they went
      for (const t of c.on.turns) last(t.path, left);
      if (!c.pass) best = [Math.min(best[0], left - c.long / 2 + GAP - LINE), 0];
      else if (!lists.has(c.turn.path)) last(c.turn.to, left + c.turn.path.len);
    }
    return best;
  }

  const crosses = (c, o, path) => (c.big || o.big ? c.turn.path.wide : c.turn.path.hits).has(path);
  /** Lets cars onto the crossings, the ones that came first before the others. */
  function letIn(lists) {
    const asks = [],
      inside = new Map(), // by crossing: who is on which way over it
      bound = new Map(), // by lane: the cars on their way to it
      add = (m, k, v) => (m.has(k) ? m.get(k).push(v) : m.set(k, [v]));
    for (const c of cars) {
      c.held = c.held.filter((h) => c.gone < h.until);
      for (const h of c.held) add(inside, h.path.from.to, [c, h.path]);
      if (c.on.turning) add(bound, c.then, c);
      else if (c.pass) add(bound, c.turn.to, c);
    }
    for (const [lane, list] of lists) {
      if (lane.turning || !lane.turns.length) continue;
      for (const c of list) {
        if (c.pass) continue;
        const left = lane.len - c.s - c.long / 2;
        if (left > 14 + (c.v * c.v) / (1.1 * BRAKE)) break;
        if (lane.stop && !c.stood) {
          if (c.v > 1 || left > LINE + 5) break;
          c.stood = true;
        }
        c.asked = c.asked ?? time;
        asks.push(c);
      }
    }
    asks.sort((a, b) => a.asked - b.asked);
    const waits = [];
    for (const c of asks) {
      const { on: lane, turn } = c,
        list = lists.get(lane),
        before = list[list.indexOf(c) - 1];
      if ((before && !before.pass) || !green(lane.to, lane.group, time)) continue;
      // nor while someone stands on its way over it, or right behind it
      if (you && (inWay(turn.path, c.big) !== null || (inWay(turn.to, c.big) ?? Infinity) < c.long + 2 * GAP)) continue;
      // it does not stop on the crossing: there is room for it, and for those on their way there, on the other side
      const there = lists.get(turn.to),
        l = there && there[there.length - 1],
        need = (bound.get(turn.to) || []).reduce((a, o) => a + o.long + GAP, c.long + 3);
      if (l && l.s - l.long / 2 + l.v * 1.5 < need) continue;
      const taken = (inside.get(lane.to) || []).some(([o, path]) => o !== c && crosses(c, o, path)),
        late = waits.some((o) => o.on.to === lane.to && o.on !== lane && time - o.asked > PATIENCE && crosses(c, o, o.turn.path));
      if (held) c.lost = time - c.asked;
      if ((taken || late) && time - c.asked - c.lost < STUCK) {
        waits.push(c);
        continue;
      }
      c.pass = true;
      c.held.push({ path: turn.path, until: Infinity });
      add(inside, lane.to, [c, turn.path]);
      add(bound, turn.to, c);
    }
  }

  /** you: where someone stands on the street or the sidewalk, as [x, y], or nothing. */
  function step(dt, stands = null) {
    time += dt;
    if (stands?.[0] !== was?.[0] || stands?.[1] !== was?.[1]) {
      spots.clear();
      was = stands;
      you = stands && onRoad(stands) ? stands : null;
    }
    const lists = new Map();
    for (const c of cars) lists.has(c.on) ? lists.get(c.on).push(c) : lists.set(c.on, [c]);
    for (const l of lists.values()) l.sort((a, b) => b.s - a.s);
    letIn(lists);
    for (const c of cars) {
      const [road, speed] = ahead(c, lists),
        free = toYou(c),
        [gap, v] = free - MORE < road ? [free - MORE, 0] : [road, speed],
        // slows down for a turn before it gets there
        bend = !c.on.turning && c.turn && c.turn.path.speed < c.on.speed ? Math.sqrt(c.turn.path.speed ** 2 + 2 * 5 * Math.max(0, c.on.len - c.s)) : Infinity,
        want = Math.max(4, Math.min(c.on.speed * c.mood, bend)),
        near = GAP + c.v * 1.05 + (c.v * (c.v - v)) / (2 * Math.sqrt(FASTER * BRAKE)),
        a = FASTER * (1 - (c.v / want) ** 3 - (Math.max(0, near) / Math.max(1, gap)) ** 2);
      c.acc = Math.max(-2.2 * BRAKE, a);
      c.free = free;
      // the ones behind brake as hard as the first one does
      c.most = held ? Math.min(Math.sqrt(speed * speed + 2 * HARD * Math.max(0, road - 1)), Math.sqrt(2 * HARD * Math.max(0, free - SPARE))) : Math.sqrt(2 * HARD * Math.max(0, free - SPARE));
    }
    held = cars.some((c) => c.free < 60 + MORE);
    for (const c of cars) {
      c.v = Math.min(c.most, Math.max(0, c.v + c.acc * dt));
      // whatever else happens, nobody is driven over
      if (you && c.v && covers(c, along(c.on, c.s + c.v * dt), you, 1) && !covers(c, at(c), you, 1)) c.v = 0;
      c.s += c.v * dt;
      c.gone += c.v * dt;
      while (c.s > c.on.len) {
        const over = c.s - c.on.len;
        if (c.on.turning) {
          c.on = c.lane = c.then;
          c.then = null;
          plan(c);
        } else if (c.turn && c.pass) {
          c.then = c.turn.to;
          c.on = c.turn.path;
          // it covers this way until its back is off it
          c.held.find((h) => h.until === Infinity).until = c.gone - over + c.on.len + c.long / 2 + 1;
        } else {
          // it left the board. Another one comes in where there is room
          const free = c.turn ? [] : doors.filter((d) => !cars.some((o) => o !== c && o.on === d && o.s < 60) && !(you && Math.hypot(d.pts[0][0] - you[0], d.pts[0][1] - you[1]) < 70));
          if (!free.length) {
            c.s = c.on.len;
            c.v = 0;
            break;
          }
          c.on = c.lane = pick(free, (d) => d.street.w ** 1.3);
          Object.assign(c, kind(c.on), { color: rnd(), fresh: true, held: [] });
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
  /** The car that covers a point, or that is within so many ft of it. */
  const inside = (p, room = 0) => cars.find((c) => covers(c, at(c), p, room));
  return { cars, step, at, inside, get time() { return time; } }; // prettier-ignore
}
