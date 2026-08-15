import { ItemPocketEnum, VisualEffectConfig } from "../types";

// Configurações de Mapa e Tiles
export const TILE_SIZE = 16;
export const NUM_TILES_IN_PRIMARY = 640; // Numero de metatiles no tileset primário, usado para determinar a origem do metatile

// Configurações de Tela (GBA Resolution)
export const SCREEN_WIDTH = 240;
export const SCREEN_HEIGHT = 160;

// Configurações de Física/Movimento
export const WALK_SPEED = TILE_SIZE / 400;
export const RUN_SPEED = WALK_SPEED * 3; // botei 3x pq acho o original mt lento, ajustar dps

// Behaviors
export const MB_NORMAL = 0x00;
export const MB_TALL_GRASS = 0x02;
export const MB_PUDDLE = 0x16;
export const MB_ICE = 0x20;
export const MB_EAST_ARROW_WARP = 0x62;
export const MB_WEST_ARROW_WARP = 0x63;
export const MB_NORTH_ARROW_WARP = 0x64;
export const MB_SOUTH_ARROW_WARP = 0x65;
export const MB_DOOR = 0x69;
export const MB_WARP = 0x80;
export const MB_UP_RIGHT_STAIR_WARP = 0x6c;
export const MB_UP_LEFT_STAIR_WARP = 0x6d;
export const MB_DOWN_RIGHT_STAIR_WARP = 0x6e;
export const MB_DOWN_LEFT_STAIR_WARP = 0x6f;

export const MB_JUMP_EAST = 0x38;
export const MB_JUMP_WEST = 0x39;
export const MB_JUMP_NORTH = 0x3a;
export const MB_JUMP_SOUTH = 0x3b;

// Doors metatile IDs to animation keys
export const DOOR_ANIM_MAP: Record<number, VisualEffectConfig> = {
  675: { id: "pallet" },
  684: { id: "oaks_lab" },
};

// Bag UI
export const POCKET_ORDER = [
  ItemPocketEnum.POCKET_ITEMS,
  ItemPocketEnum.POCKET_KEY_ITEMS,
  ItemPocketEnum.POCKET_POKE_BALLS,
];
