/* Pure: people who walk along the sidewalks and cross at the corners, and around whoever stands there. Moved a little at a time with step(dt, you). */
import { along, beside, green, greenLeft, track, trimmed } from './roads.js';

/** The user's walking speed for the times on the cards is 3 mph, 4.4 ft in a second. People go a little faster or slower. */
const PACE = 4.4,
  CLEAR = 3, // ft from the middle of someone to the middle of whoever walks around them
  SEES = 16, // ft ahead, where they start to step aside
  TURN = 3.4, // how fast they turn around a corner, in a second
  POST = 1.35, // ft from the middle of someone to the middle of a bollard they pass
  EARLY = 5; // ft before it, where they start to go around

/**
 * The sidewalks: a path along each side of each street that has one, the widest where there are two. walk(p): true where a point
 * is on a sidewalk. Each path knows how wide it is, and the ends of other paths at the same corner.
 */
export function sidewalks({ streets }, walk) {
  const paths = [];
  for (const s of streets) {
    const room = (n) => (n.streets.length < 2 ? 6 : Math.max(...n.streets.filter((o) => o !== s).map((o) => o.w / 2)) + 9);
    for (const side of [1, -1]) {
      const best = s.walks[side > 0 ? 0 : 1],
        base = trimmed(s.pts, room(s.a), room(s.b));
      if (!best || track(base).len < 30) continue;
      const mid = (best[0] + best[1]) / 2;
      paths.push({ ...track(beside(base, side * mid)), street: s, wide: Math.min(11, best[1] - best[0] - 1), a: s.a, b: s.b, links: [[], []] });
    }
  }
  const ends = paths.flatMap((p) => [[p, 0, p.a], [p, 1, p.b]]),
    point = ([p, e]) => along(p, e ? p.len : 0).slice(0, 2);
  for (const e of ends)
    for (const f of ends) {
      if (e[0] === f[0] || e[2] !== f[2]) continue;
      const [p, q] = [point(e), point(f)],
        l = track([p, q]),
        // whether it goes over a street on the way
        over = [0.25, 0.5, 0.75].some((k) => !walk(along(l, k * l.len))),
        [, , dx, dy] = along(l, 0);
      if (l.len > 170 || l.len < 0.5) continue;
      // a wide street is only crossed at a light
      if (over && Math.max(...e[2].streets.map((s) => s.w)) > 60 && !e[2].light) continue;
      e[0].links[e[1]].push({ ...l, to: f[0], end: f[1], over, node: e[2], group: Math.abs(dx) > Math.abs(dy) ? 0 : 1 });
    }
  return paths;
}

/** How far to the right someone at p steps who walks along d, so as not to walk into one of some posts. */
export function past([x, y], [dx, dy], posts) {
  let left = 0,
    right = 0;
  for (const [a, b] of posts) {
    const ahead = Math.abs((a - x) * dx + (b - y) * dy),
      side = (a - x) * dy - (b - y) * dx,
      far = Math.abs(side);
    if (ahead >= EARLY || far >= POST) continue;
    const k = Math.min(1, (EARLY - ahead) / (EARLY - 1)),
      by = (POST - far) * k * k * (3 - 2 * k);
    side > 0 ? (left = Math.max(left, by)) : (right = Math.max(right, by));
  }
  return right - left;
}

/** draw(path): how many people a sidewalk draws, against the others. posts: what they walk around, as [[x, y], …]. */
export function crowd(paths, n, rnd, draw, posts = []) {
  const near = new Map(),
    cell = (x, y) => `${Math.floor(x / 20)} ${Math.floor(y / 20)}`;
  for (const q of posts)
    for (const k of new Set([-EARLY - 3, EARLY + 3].flatMap((u) => [-EARLY - 3, EARLY + 3].map((v) => cell(q[0] + u, q[1] + v))))) near.set(k, [...(near.get(k) || []), q]);
  const pick = (list, share) => {
      let k = rnd() * list.reduce((a, x) => a + share(x), 0);
      return list.find((x) => (k -= share(x)) <= 0) || list[list.length - 1];
    },
    people = [];
  let time = 0;
  for (let i = 0; i < n && paths.length; i++) {
    const on = pick(paths, (p) => p.len * draw(p));
    people.push({ id: i, on, s: rnd() * on.len, way: rnd() < 0.5 ? 1 : -1, pace: PACE * (0.75 + 0.45 * rnd()), aside: rnd() - 0.5, dodge: 0, gone: rnd() * 9, wait: 0, tall: 0.9 + 0.2 * rnd(), go: 1 });
  }
  /** How far to the right of the middle of the path someone walks when nobody is in the way. */
  const offset = (p) => p.aside * (p.on.wide || 4) * (p.link || p.next ? 0.25 : 1);
  /** Steps aside for someone who stands there. True while it has to wait for that. */
  function around(p, you, dt) {
    let to = 0,
      wait = false;
    if (you) {
      const [x, y, dx, dy] = along(p.on, p.s),
        [rx, ry] = [you[0] - x, you[1] - y],
        ahead = (rx * dx + ry * dy) * p.way,
        side = rx * dy - ry * dx,
        off = offset(p);
      if (ahead > -CLEAR && ahead < SEES && Math.abs(side - off) < CLEAR) {
        // on the closer side, if the sidewalk goes that far
        const half = (p.on.wide || 4) / 2 + 0.5,
          cost = (t) => Math.abs(t - off) + 4 * Math.max(0, Math.abs(t) - half);
        to = (cost(side - CLEAR) < cost(side + CLEAR) ? side - CLEAR : side + CLEAR) - off;
      }
      wait = ahead > 0 && ahead < 2.4 && Math.abs(side - off - p.dodge) < 2;
    }
    p.dodge += Math.max(-CLEAR * dt, Math.min(CLEAR * dt, to - p.dodge));
    return wait;
  }
  /** One of them goes on, if nothing is in the way. */
  function go(p, dt, you) {
    if ((you || p.dodge) && around(p, you, dt)) return;
    if (p.wait > 0) {
      p.wait -= dt;
      return;
    }
    if (p.next) {
      // at the curb, until it is green for long enough to get across
      const { next } = p;
      if (next.over && next.node.light && !(green(next.node, next.group, time) && greenLeft(next.node, next.group, time) > next.len / (p.pace * 1.6))) {
        p.wait = 0.4 + rnd() * 0.5;
        return;
      }
      p.link = next;
      p.next = null;
      p.on = next;
      p.s = 0;
      p.way = 1;
    }
    const d = p.pace * (p.link?.over ? 1.35 : 1) * dt;
    p.s += d * p.way;
    p.gone += d;
    if (p.link && p.s >= p.link.len) {
      const { to, end } = p.link;
      p.link = null;
      p.on = to;
      p.s = end ? to.len : 0;
      p.way = end ? -1 : 1;
    } else if (!p.link && (p.s <= 0 || p.s >= p.on.len)) {
      const end = p.s <= 0 ? 0 : 1,
        links = p.on.links[end];
      p.s = end ? p.on.len : 0;
      if (links.length && rnd() < 0.85) p.next = pick(links, (l) => draw(l.to) * (l.over ? 0.6 : 1));
      else p.way = end ? -1 : 1;
    }
  }
  /** Where the paths have someone, and the way they go there. */
  function on(p) {
    const [x, y, dx, dy] = along(p.on, p.s),
      off = offset(p) + p.dodge,
      to = [x + dy * off, y - dx * off],
      way = [dx * p.way, dy * p.way],
      at = near.get(cell(...to)),
      aside = at ? past(to, way, at) : 0;
    return [to[0] + way[1] * aside, to[1] - way[0] * aside, ...way];
  }
  /** you: where someone stands, as [x, y], or nothing. */
  function step(dt, you = null) {
    time += dt;
    for (const p of people) {
      const { gone, dodge, was } = p;
      go(p, dt, you);
      const now = (p.was = on(p)),
        walked = p.gone - gone,
        [x, y] = [now[0] - was[0], now[1] - was[1]];
      // they start and stop walking within a step
      p.go = Math.max(0, Math.min(1, p.go + (walked > 0 ? 3 : -3) * dt));
      // the paths do not meet at the same place on a corner. What is missing there is walked, and not jumped
      if (Math.hypot(x, y) > walked + Math.abs(p.dodge - dodge) + 0.01) (p.off[0] -= x, p.off[1] -= y);
      if (p.off[0] || p.off[1]) {
        const left = Math.hypot(...p.off),
          keep = Math.max(0, 1 - (p.pace * 0.8 * dt) / left);
        p.off = p.off.map((v) => v * keep);
      }
      // and they turn, on the shorter side
      const [ahead, side] = [p.face[0] * now[2] + p.face[1] * now[3], p.face[0] * now[3] - p.face[1] * now[2]];
      if (ahead < 0.99999) {
        const turn = Math.max(-TURN * dt, Math.min(TURN * dt, Math.atan2(side, ahead))),
          [c, s] = [Math.cos(turn), Math.sin(turn)];
        p.face = [p.face[0] * c - p.face[1] * s, p.face[0] * s + p.face[1] * c];
      }
    }
  }
  /** Where someone is, and the way they face. */
  const at = (p) => [p.was[0] + p.off[0], p.was[1] + p.off[1], p.face[0], p.face[1]];
  for (const p of people) {
    p.was = on(p);
    p.off = [0, 0];
    p.face = p.was.slice(2);
  }
  return { people, step, at };
}
