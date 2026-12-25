/* Pure: which cars one hears on the street, how loud, and on which side. How loud is a look of sorts: set by ear, not measured. */

const MOST = 3, // cars at once. The rest is the hum of the street
  FAR = 220, // ft
  SOFT = 28, // ft at which a car is half as loud as right beside one
  FAST = 35, // ft in a second, for the full sound of the tires
  IDLE = 0.12; // of that, for a car that stands

/**
 * cars: [{ id, at: [x, y], v, big }]. you: [x, y]. ahead: the way one looks, as [x, y].
 * Returns [{ id, loud: 0 to 1.4, pan: -1 for the left to 1 for the right }], the loudest first.
 */
export function heard(cars, you, [fx, fy]) {
  return cars
    .map(({ id, at, v, big }) => {
      const [x, y] = [at[0] - you[0], at[1] - you[1]],
        d = Math.hypot(x, y);
      return {
        id,
        loud: d > FAR ? 0 : ((big ? 1.4 : 1) * (IDLE + (1 - IDLE) * Math.min(1, v / FAST)) * (1 - d / FAR)) / (1 + (d / SOFT) ** 2),
        // a car that is very close goes from one side to the other without a jump
        pan: (0.9 * (x * fy - y * fx)) / Math.max(d, 12),
      };
    })
    .filter((c) => c.loud > 0)
    .sort((a, b) => b.loud - a.loud)
    .slice(0, MOST);
}
