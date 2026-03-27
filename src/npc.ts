import { Direction, PlacedMap } from "../types";
import { TILE_SIZE } from "./constants";
import { Entity } from "./entity";

export class NPC extends Entity {
    public scriptId: string;
    public movementType: string;

    constructor(
        defaultSpritesheetPath: string,
        scriptId: string,
        movementType: string,
    ) {
        super(defaultSpritesheetPath);
        this.scriptId = scriptId;
        this.movementType = movementType;
    };

    public spawnAt(gridX: number, gridY: number) {
        this.x = gridX * TILE_SIZE;
        this.y = gridY * TILE_SIZE;
        this.snapToGrid();
    }

    public facePlayer(playerFacingDir: Direction) {
        if (playerFacingDir === "up") this.facingDir = "down";
        else if (playerFacingDir === "down") this.facingDir = "up";
        else if (playerFacingDir === "left") this.facingDir = "right";
        else if (playerFacingDir === "right") this.facingDir = "left";

        this.animator.update(false, this.facingDir, "walk", 0);
    }
}