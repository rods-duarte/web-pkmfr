// Metatile JSON

import { Palette } from "../src/palette";

export interface MapDefinitionRaw {
  id: string;
  name: string;
  layout: string;
  music: string;
  region_map_section: string;
  requires_flash: boolean;
  weather: string;
  map_type: string;
  allow_cycling: boolean;
  allow_escaping: boolean;
  allow_running: boolean;
  show_map_name: boolean;
  floor_number: number;
  battle_scene: string;

  connections: MapConnection[];
  object_events: ObjectEvent[];
  warp_events: WarpEvent[];
  coord_events: CoordEvent[];
  bg_events: BgEvent[];
}

export interface MapDefinition extends MapDefinitionRaw {
  primaryMetatilesPath: string;
  secondaryMetatilesPath: string;
  mapPath: string;
}

export interface MapConnection {
  map: string;
  offset: number;
  direction: "up" | "down" | "left" | "right";
}

export interface ObjectEvent {
  local_id: string;
  type: "object"; // pode virar union no futuro
  graphics_id: string;

  x: number;
  y: number;
  elevation: number;

  movement_type: string;
  movement_range_x: number;
  movement_range_y: number;

  trainer_type: string;
  trainer_sight_or_berry_tree_id: string;

  script: string;
  flag: string;
}

export interface WarpEvent {
  x: number;
  y: number;
  elevation: number;

  dest_map: string;
  dest_warp_id: string;
}

export interface CoordEvent {
  type: "trigger"; // pode virar union depois
  x: number;
  y: number;
  elevation: number;

  var: string;
  var_value: string;

  script: string;
}

export interface BgEvent {
  type: "sign"; // no futuro pode ter hidden_item, etc
  x: number;
  y: number;
  elevation: number;

  player_facing_dir: string;
  script: string;
}

// Metatile JSON

export interface MetatileDef {
  id: number;
  layers: {
    bottom: number[];
    top:  number[];
  },
  behavior: number;
  layerType: number; 
}

// Game interface

export interface TilesetAssets {
  path: string;
  img: HTMLImageElement;
  metatiles: MetatileDef[];
  palettes: Palette[];
  coloredTiles: HTMLCanvasElement[];
  totalTiles: number;
}

export interface AnimatedTileInstance {
  globalX: number;
  globalY: number;
  metatileId: number;
}

export interface LayoutItem {
  id: number;
  collision: number;
  elevation: number;
}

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

export interface EntityState {
    sx: number;
    sy: number;
    x: number;
    y: number;
    flip: boolean;
    width: number;
    height: number;
    image: HTMLImageElement;
}

// Layouts JSON

export interface MapLayoutsTable {
  layouts_table_label: string;
  layouts: MapLayout[];
}

export interface MapLayout {
  id: string;
  name: string;

  width: number;
  height: number;

  border_width: number;
  border_height: number;

  primary_tileset: string;
  secondary_tileset: string;

  border_filepath: string;
  blockdata_filepath: string;
}
