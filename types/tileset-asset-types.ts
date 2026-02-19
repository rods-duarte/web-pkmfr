import { Palette } from "./common-types";
import { MetatileDef } from "./metatile-types";

export interface TilesetAssets {
  path: string;
  img: HTMLImageElement;
  metatiles: MetatileDef[];
  palettes: Palette[];
  coloredTiles: HTMLCanvasElement[];
  totalTiles: number;
}

export interface CachedTileset {
  path: string;
  img: HTMLImageElement;
  metatiles: MetatileDef[];
  palettes: Palette[];
  coloredTiles: HTMLCanvasElement[];
}