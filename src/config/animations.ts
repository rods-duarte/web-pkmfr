export interface MetatileAnimationConfig {
  metatileId: number;
  tl?: QuadrantAnim[];
  tr?: QuadrantAnim[];
  bl?: QuadrantAnim[];
  br?: QuadrantAnim[];
  backgroundMetatileId?: number;
}

export interface QuadrantAnim {
  sourceId: keyof typeof ANIMATION_SOURCES;
  srcX: number;
  srcY: number;
  hFlip?: boolean;
  vFlip?: boolean;
}

export interface AnimationSource {
  id: string;
  path: string;
  frames: number;
  interval: number;
}

export type Sources = Record<string, AnimationSource>;

export const ANIMATIONS: MetatileAnimationConfig[] = [
  {
    metatileId: 4,
    backgroundMetatileId: 17,
    tl: [{ sourceId: "FLOWER_RED", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "FLOWER_RED", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "FLOWER_RED", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "FLOWER_RED", srcY: 8, srcX: 8 }],
  },
  {
    metatileId: 264,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 0 }],
  },
  {
    metatileId: 265,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 8 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 268,
    tl: [
      { sourceId: "LAND_WATER", srcY: 48, srcX: 0, vFlip: true, hFlip: true },
    ],
    tr: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true, hFlip: true },
    ],
    br: undefined,
  },
  {
    metatileId: 269,
    tl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    tr: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 0, vFlip: true }],
    bl: undefined,
    br: undefined,
  },
  {
    metatileId: 270,
    tl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    tr: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0, vFlip: true }],
    bl: undefined,
    br: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true }],
  },
  {
    metatileId: 272,
    tl: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 0 },
    ],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 0 }],
  },
  {
    metatileId: 273,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 },
    ],
    bl: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 8 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 276,
    tl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0, hFlip: true }],
    tr: undefined,
    bl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, hFlip: true }],
    br: undefined,
  },
  {
    metatileId: 278,
    tl: undefined,
    tr: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0 }],
    bl: undefined,
    br: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 280,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 24, srcX: 0 }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 },
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 281,
    tl: [{ sourceId: "LAND_WATER", srcY: 24, srcX: 8 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 },
    ],
  },
  {
    metatileId: 284,
    tl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0, hFlip: true }],
    tr: undefined,
    bl: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0, hFlip: true }],
    br: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }],
  },
  {
    metatileId: 285,
    tl: undefined,
    tr: undefined,
    bl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }],
  },
  {
    metatileId: 286,
    tl: undefined,
    tr: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true }],
    bl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }],
    br: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0 }],
  },
  {
    metatileId: 291,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 8 }],
  },
  {
    metatileId: 294,
    tl: undefined,
    tr: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8, vFlip: true }],
    bl: undefined,
    br: undefined,
  },
  {
    metatileId: 298,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 8 }],
  },
  {
    metatileId: 299,
    tl: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }],
  },
  {
    metatileId: 300,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 8 }],
  },
  {
    metatileId: 301,
    tl: undefined,
    tr: undefined,
    bl: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8, hFlip: true }],
    br: undefined,
  },
  {
    metatileId: 304,
    tl: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 224, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }],
  },
  {
    metatileId: 305,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 208, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }],
  },
  {
    metatileId: 459,
    tl: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 0 },
    ],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: undefined,
  },
  {
    metatileId: 460,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 },
    ],
    bl: undefined,
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 466,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 },
    ],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 467,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: undefined,
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 },
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 468,
    tl: undefined,
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 },
    ],
  },
  {
    metatileId: 473,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 474,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 480,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 },
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 481,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }],
  },
  {
    metatileId: 482,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 },
    ],
  },
  {
    metatileId: 721,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 8 }],
  },
  {
    metatileId: 722,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 8 }],
  },
];

export const ANIMATION_SOURCES: Sources = {
  FLOWER_RED: {
    id: "FLOWER_RED",
    path: "./data/tilesets/primary/general/anim/flower",
    frames: 5,
    interval: 150,
  },
  LAND_WATER: {
    id: "LAND_WATER",
    path: "./data/tilesets/primary/general/anim/water_current_landwatersedge",
    frames: 8,
    interval: 300,
  },
  SAND_WATER: {
    id: "SAND_WATER",
    path: "./data/tilesets/primary/general/anim/sandwatersedge",
    frames: 8,
    interval: 300,
  },
  OCEAN_WATER: {
    id: "OCEAN_WATER",
    path: "./data/tilesets/primary/general/anim/water_ocean",
    frames: 8,
    interval: 300,
  },
};
