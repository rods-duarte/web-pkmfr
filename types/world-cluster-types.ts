import { LayoutItem } from "./layout-types";
import { MapDefinition } from "./map-types";
import { TilesetAssets } from "./tileset-asset-types";

export interface GameMap {
  definition: MapDefinition;
  layout: LayoutItem[][];
  width: number;
  height: number;
  assets: {
    primary: TilesetAssets;
    secondary: TilesetAssets;
  };
  prerenderedCanvas?: WorldCanvas; 
}

export interface PlacedMap {
  map: GameMap;
  x: number;
  y: number;
}

export interface WorldCluster {
  maps: PlacedMap[];
  width: number;
  height: number;
  centerMapIndex: number;
  globalOffsetX: number;
  globalOffsetY: number;
}

export interface WorldCanvas {
  bg: HTMLCanvasElement;
  fg: HTMLCanvasElement;
}

export interface PreloadedWorld {
    cluster: WorldCluster;
    canvas: WorldCanvas;
}