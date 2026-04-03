import { NPCMovementType } from "./common-types";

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
  type: "object"; 
  graphics_id: string;

  x: number;
  y: number;
  elevation: number;

  movement_type: NPCMovementType;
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