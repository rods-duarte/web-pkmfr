import { Direction } from "../types";
import { MB_DOOR, MB_EAST_ARROW_WARP, MB_NORTH_ARROW_WARP, MB_SOUTH_ARROW_WARP, MB_WEST_ARROW_WARP } from "./constants";

export class Physics {
    private static BEHAVIORS = [
        0x01, // parede generica
        0x10, // agua (surfável)
        0x30,0x31,0x32,0x33, // bloqueios
        0x58,0x59 // bloqueios de pulo
        //TODO ver o que mais tem
    ]

    static isTileSolid(behavior: number): boolean {
        return this.BEHAVIORS.includes(behavior);
    }

    static getArrowWarpDirection(behavior: number): Direction | null {
        switch (behavior) {
            case MB_EAST_ARROW_WARP: return "right"; // MB_EAST_ARROW_WARP
            case MB_WEST_ARROW_WARP: return "left";  // MB_WEST_ARROW_WARP
            case MB_NORTH_ARROW_WARP: return "up";    // MB_NORTH_ARROW_WARP
            case MB_SOUTH_ARROW_WARP: return "down";  // MB_SOUTH_ARROW_WARP
            default: return null;
        }
    }

    static isDoorWarp(behavior: number): boolean {
        // 0x69 é MB_WARP_DOOR. Se tiver outras portas (caverna, etc), adicione aqui!
        return behavior === MB_DOOR; 
    }

}