/* Pure: how a body holds its legs and arms, walking or standing. All angles are in the plane one walks in. A hip or an arm
   turns forward above 0, a knee only bends back, an elbow only bends up, and a foot has its toe up above 0. figures.js has the
   bodies, and folk.js turns them this way. The walk is set by eye from how people walk. It is a look, not a measurement. */

/** Heights of the joints of someone 5.6 ft tall who stands straight, in ft. */
export const BODY = { tall: 5.6, head: 4.95, shoulder: 4.5, elbow: 3.48, wrist: 2.72, hip: 2.92, knee: 1.62, ankle: 0.28 };
/** From one foot to the next, in ft. */
export const STEP = 2.3;
const THIGH = BODY.hip - BODY.knee,
  SHIN = BODY.knee - BODY.ankle,
  HEEL = -0.22, // ft from the ankle, along the foot
  BALL = 0.46;

/** A smooth line through [when, what], over one round from 0 to 1, that never goes past what it is led through. */
function keys(list) {
  const n = list.length,
    at = (i) => [list[((i % n) + n) % n][0] + Math.floor(i / n), list[((i % n) + n) % n][1]],
    rise = (i) => (at(i + 1)[1] - at(i)[1]) / (at(i + 1)[0] - at(i)[0]),
    slope = (i) => (rise(i - 1) * rise(i) <= 0 ? 0 : (2 * rise(i - 1) * rise(i)) / (rise(i - 1) + rise(i)));
  return (t) => {
    let i = 0;
    while (i < n && at(i)[0] <= t) i++;
    i--;
    const [[t0, a], [t1, b]] = [at(i), at(i + 1)],
      l = t1 - t0,
      u = (t - t0) / l;
    return a * (2 * u ** 3 - 3 * u ** 2 + 1) + l * slope(i) * (u ** 3 - 2 * u ** 2 + u) + b * (3 * u ** 2 - 2 * u ** 3) + l * slope(i + 1) * (u ** 3 - u ** 2);
  };
}
// One round of a leg: it comes down at 0, carries until 0.5 and swings forward until 1.
const knee = keys([[0, 0.1], [0.1, 0.2], [0.3, 0.08], [0.42, 0.14], [0.5, 0.42], [0.65, 1.02], [0.8, 0.62], [0.94, 0.08]]),
  toe = keys([[0, 0.24], [0.07, 0], [0.34, 0], [0.5, -0.42], [0.58, -0.62], [0.74, -0.12], [0.88, 0.2]]);
/** How far ahead of the hip a foot is, in steps. On the ground it goes back as fast as the body goes on, so it does not slide. */
function ahead(t) {
  if (t <= 0.5) return 0.5 - 2 * t;
  const u = 2 * t - 1;
  return -0.5 * (2 * u ** 3 - 3 * u ** 2 + 1) - (u ** 3 - 2 * u ** 2 + u) + 0.5 * (3 * u ** 2 - 2 * u ** 3) - (u ** 3 - u ** 2);
}
/** Hip, knee and toe at a part of a round. */
function leg(t) {
  const k = knee(t),
    f = toe(t),
    // the ankle goes over the ball or the heel, whichever is on the ground
    over = f < 0 ? BALL * (1 - Math.cos(f)) - BODY.ankle * Math.sin(f) : HEEL * (1 - Math.cos(f)) - BODY.ankle * Math.sin(f),
    x = ahead(t) * STEP + over,
    far = Math.sqrt(THIGH ** 2 + SHIN ** 2 + 2 * THIGH * SHIN * Math.cos(k));
  return [Math.asin(Math.max(-1, Math.min(1, x / far))) + Math.atan2(SHIN * Math.sin(k), THIGH + SHIN * Math.cos(k)), k, f];
}
const N = 128,
  ROUND = Array.from({ length: N }, (_, i) => leg(i / N)),
  at = (t, k) => {
    const x = (((t / (2 * Math.PI)) % 1) + 1) % 1 * N,
      i = Math.floor(x);
    return ROUND[i % N][k] + (ROUND[(i + 1) % N][k] - ROUND[i % N][k]) * (x - i);
  };

const sole = (hip, knee_, toe_, x) => {
  const low = hip - knee_;
  return [THIGH * Math.sin(hip) + SHIN * Math.sin(low) + x * Math.cos(toe_) + BODY.ankle * Math.sin(toe_), -THIGH * Math.cos(hip) - SHIN * Math.cos(low) + x * Math.sin(toe_) - BODY.ankle * Math.cos(toe_)];
};
/** The lowest point of a foot under the hip, and how far ahead the foot is. */
function down(hip, knee_, toe_) {
  const [h, b] = [HEEL, BALL].map((x) => sole(hip, knee_, toe_, x));
  return h[1] < b[1] ? [h[0] - HEEL, h[1]] : [b[0] - BALL, b[1]];
}
/** Lets the body down until the lower foot is on the ground. */
function grounded(p) {
  p.sink = BODY.hip + Math.min(down(p.hipL, p.kneeL, p.toeL)[1], down(p.hipR, p.kneeR, p.toeR)[1]);
  return p;
}
/** Where the left and the right foot are: ft ahead of the hip, and over the ground. */
export const feet = (p) => ['L', 'R'].map((s) => {
  const [x, y] = down(p[`hip${s}`], p[`knee${s}`], p[`toe${s}`]);
  return { x, y: BODY.hip - p.sink + y };
});

const STILL = [
  {},
  { hipR: 0.2, kneeR: 0.34, toeR: 0 }, // weight on one leg
  { armR: 0.42, elbowR: 1.75, armL: 0.02 }, // looks at a phone
  { hipL: 0.16, kneeL: 0.28, toeL: 0, armL: -0.12, elbowL: 0.75, armR: -0.12, elbowR: 0.75 }, // hands in pockets
  { armL: 0.3, elbowL: 1.5, hipL: 0.14, kneeL: 0.26, twist: 0.12 }, // talks with a hand
  { armL: -0.05, elbowL: 0.5, twist: -0.1, hipR: 0.12, kneeR: 0.2 },
];
/** How someone stands who is not on their way. n: any number, always the same for one person. */
export const stand = (n) => grounded({ hipL: 0, kneeL: 0, toeL: 0, hipR: 0, kneeR: 0, toeR: 0, armL: 0, elbowL: 0.24, armR: 0, elbowR: 0.24, twist: 0, ...STILL[n % STILL.length], sink: 0 });

/** Someone at t of a round, from 0 to 2 pi, which is two steps. go: 1 walks and 0 stands as stand(n), for when they start and stop. */
export function pose(t, go = 1, n = 0) {
  const o = t + Math.PI,
    c = Math.cos(t),
    walk = {
      hipL: at(t, 0), kneeL: at(t, 1), toeL: at(t, 2),
      hipR: at(o, 0), kneeR: at(o, 1), toeR: at(o, 2),
      armL: -0.27 * c, elbowL: 0.32 - 0.14 * c,
      armR: 0.27 * c, elbowR: 0.32 + 0.14 * c,
      twist: 0.07 * c,
      sink: 0,
    };
  if (go < 1) {
    const rest = stand(n);
    for (const k in walk) walk[k] = walk[k] * go + rest[k] * (1 - go);
  }
  return grounded(walk);
}

/** The parts of a pose, in the order in which the bodies are given them. */
export const JOINTS = ['hipL', 'kneeL', 'toeL', 'hipR', 'kneeR', 'toeR', 'armL', 'elbowL', 'armR', 'elbowR', 'twist', 'sink'];
const FINE = 512;
let table;
/** Writes the pose of someone who walks into list, from the place o on. It is looked up, as this is asked for hundreds of people each frame. */
export function stride(t, list, o) {
  if (!table) {
    table = new Float32Array(FINE * JOINTS.length);
    for (let i = 0; i < FINE; i++) {
      const p = pose((i / FINE) * 2 * Math.PI);
      JOINTS.forEach((k, j) => (table[i * JOINTS.length + j] = p[k]));
    }
  }
  const from = (((Math.round((t / (2 * Math.PI)) * FINE) % FINE) + FINE) % FINE) * JOINTS.length;
  for (let j = 0; j < JOINTS.length; j++) list[o + j] = table[from + j];
}
