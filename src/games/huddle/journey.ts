/** Numbers that decide how the game feels. Distances are game pixels, times are seconds. */
export const TUNING = {
  speed: 130, // how fast the wood goes by
  gravity: 430,
  lift: 620, // upward push while holding, before gravity
  drag: 1.5, // higher feels floatier and slows sudden moves
  maxFall: 170,
  maxRise: 190,
  ceiling: 50,
  ground: 412,
  reach: 62, // how close you must fly to a friend
  spacing: 41, // gap between birds in the line
  settle: 2.6, // how quickly a new friend falls into line
} as const;

export const START_HEIGHT = 250;
export const JOURNEY_LENGTH = 19200;

export interface Point {
  x: number;
  y: number;
}

export interface Friend extends Point {
  id: number;
}

const toPoints = (places: readonly (readonly [x: number, y: number])[]): readonly Point[] => places.map(([x, y]) => ({ x, y }));

/** Where each friend is waiting. The first is level with the start, so you find it by flying. */
export const FRIENDS: readonly Friend[] = toPoints([
  [620, 250],
  [2100, 200],
  [3700, 310],
  [5300, 160],
  [7000, 330],
  [8600, 220],
  [10300, 130],
  [12000, 300],
  [13700, 180],
  [15500, 340],
  [17300, 210],
]).map((place, id) => ({ id, ...place }));

/** Empty branches. A bird that gets knocked out of line flies ahead to one of these. */
export const SPARE_PERCHES: readonly Point[] = toPoints([
  [2900, 270],
  [4500, 220],
  [6150, 280],
  [7800, 180],
  [9450, 300],
  [11150, 210],
  [12850, 250],
  [14600, 290],
  [16400, 170],
  [18100, 280],
  [18650, 200],
]);
