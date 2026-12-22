// Pure: numbers that look random and are the same every time.
/** The same numbers every time for the same building, so nothing jumps when the board is drawn again. */
export const dice = (seed) => {
  const r = () => (seed = (seed * 48271 + 11) % 2147483647) / 2147483647;
  // numbers that are close to each other start out alike
  for (let i = 0; i < 4; i++) r();
  return r;
};
