// Pure: what the shops on a ground floor are. A shop has the same kind for the sign over its door and for the room one sees at
// night. Made up and plain, no real names.
import { dice } from '../scene/dice.js';

/** The kinds of rooms, in the order the room() of skins.js knows them: shelves and a counter, tables, a bar, and games. */
export const ROOMS = ['goods', 'food', 'bar', 'games'];
const SHARE = [0.52, 0.22, 0.14, 0.12]; // of the shops
/** The signs, each with the room behind it. A new one goes at the end, so the others keep their place. */
export const SIGNS = [
  ...['Bakery', 'Coffee', 'Books', 'Flowers', 'Pizza', 'Deli', 'Barber', 'Toys', 'Pharmacy', 'Shoes', 'Yoga', 'Records', 'Tacos', 'Ice cream', 'Hardware', 'Gallery', 'Noodles', 'Bikes', 'Dentist', 'Tailor', 'Plants', 'Cheese', 'Bagels', 'Market', 'Optician', 'Pets', 'Tea room', 'Laundry', 'Fish', 'Art supply', 'Diner', 'Candy'].map((name) => [name, ['Coffee', 'Pizza', 'Tacos', 'Noodles', 'Tea room', 'Diner'].includes(name) ? 'food' : 'goods']),
  ...['Restaurant', 'Grill', 'Kitchen'].map((name) => [name, 'food']),
  ...['Bar', 'Pub', 'Wine bar', 'Taproom'].map((name) => [name, 'bar']),
  ...['Games', 'Arcade', 'Game store', 'Board games'].map((name) => [name, 'games']),
]; // prettier-ignore

/**
 * What a shop is, the same every time. at: what tells it from the others in its building: the wall it is on and its place
 * there. A building with one store has one kind, whatever the wall.
 */
export function roomOf(b, ...at) {
  const r = dice(b.id * 7919 + (b.single ? 5 : at.reduce((a, v) => a * 131 + v + 1, 0)))();
  let sum = 0;
  return Math.max(0, SHARE.findIndex((s) => r < (sum += s)));
}
/** The sign over a shop of some kind. n: one of the first 32, by chance. It stays where it fits the room. */
export function signOf(room, n) {
  const own = SIGNS.flatMap(([, kind], i) => (kind === ROOMS[room] ? [i] : []));
  return own.includes(n) ? n : own[n % own.length];
}
/** How many signs chance picks from. */
export const DEALT = 32;

const HIGH = 64; // more ft than any shop is high
/** What the glass of a shop tells its material in one number: how high it is, its room, and for a single store which one it is. */
export const told = (high, room, one) => high + HIGH * (room + 4 * (one === undefined ? 0 : 1 + (one % 8)));
/** The same for the graphics card: store.x the height, store.y the room, store.z 0 or the number of a single store. */
export const TOLD = `
vec3 toldStore(float v) { float n = floor(v / ${HIGH}.0), one = floor(n / 4.0); return vec3(v - n * ${HIGH}.0, n - one * 4.0, one); }
// one store has the same light at all its windows, and is always open
vec2 storeAt(vec3 store, vec2 at) { return store.z > 0.5 ? vec2(store.z * 37.0, -9999.0) : at; }`;
