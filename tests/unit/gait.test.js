import { describe, expect, it } from 'vitest';
import { BODY, feet, JOINTS, pose, STEP, stand, stride } from '../../src/life/gait.js';

const round = Array.from({ length: 200 }, (_, i) => (i / 200) * 2 * Math.PI);

describe('the walk', () => {
  it('bends each knee one way only, the most while its foot is in the air', () => {
    for (const t of round) {
      const p = pose(t);
      for (const k of [p.kneeL, p.kneeR]) expect(k).toBeGreaterThanOrEqual(0);
    }
    const most = round.reduce((a, t) => (pose(t).kneeL > pose(a).kneeL ? t : a));
    expect(pose(most).kneeL).toBeGreaterThan(0.6);
    expect(feet(pose(most))[0].y).toBeGreaterThan(0.1);
  });

  it('has a foot on the ground at all times, and none in it', () => {
    for (const t of round) {
      const y = feet(pose(t)).map((f) => f.y);
      expect(Math.min(...y), `${t}`).toBeCloseTo(0, 2);
    }
  });

  it('does not let the foot on the ground slide', () => {
    // over the time it carries, against the ft that are walked
    const ft = (t) => (t / Math.PI) * STEP,
      at = Array.from({ length: 21 }, (_, i) => 0.12 + (i / 20) * (Math.PI - 0.24)).map((t) => feet(pose(t))[0].x + ft(t));
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(0.16);
  });

  it('is the same on the left and the right, half a round later', () => {
    for (const t of round) {
      const [a, b] = [pose(t), pose(t + Math.PI)];
      for (const k of ['hip', 'knee', 'toe', 'arm', 'elbow']) expect(a[`${k}L`]).toBeCloseTo(b[`${k}R`], 6);
    }
  });

  it('swings the arms a little, against the legs, and goes over without a jump', () => {
    for (const t of round) {
      const [a, b] = [pose(t), pose(t + round[1])];
      expect(Math.abs(a.armL)).toBeLessThan(0.4);
      const [{ x }] = feet(a);
      if (Math.abs(x) > 0.6) expect(Math.sign(a.armL), `${t}`).toBe(-Math.sign(x));
      for (const k in a) expect(Math.abs(a[k] - b[k]), k).toBeLessThan(0.09);
    }
  });

  it('comes to rest standing on both feet', () => {
    for (const t of [0, 1, 2.5, 4]) {
      const p = pose(t, 0);
      for (const f of feet(p)) expect(Math.abs(f.y)).toBeLessThan(0.03);
      expect(Math.abs(p.hipL) + Math.abs(p.hipR)).toBeLessThan(0.05);
    }
    for (let k = 0; k < 8; k++) expect(Math.min(...feet(stand(k)).map((f) => f.y))).toBeCloseTo(0, 2);
  });

  it('is the same when it is looked up', () => {
    const list = new Float32Array(30);
    for (const t of [-3, 0, 1.3, 6.28, 400.7]) {
      stride(t, list, 5);
      const p = pose(t);
      JOINTS.forEach((k, j) => expect(list[5 + j], k).toBeCloseTo(p[k], 1));
    }
    expect([list[4], list[17]]).toEqual([0, 0]);
  });

  it('fits a body that is 5.6 ft tall', () => {
    expect(BODY.hip).toBeGreaterThan(BODY.knee);
    expect(BODY.knee).toBeGreaterThan(BODY.ankle);
    expect(BODY.tall).toBeCloseTo(5.6);
  });
});
