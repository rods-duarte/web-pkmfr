import { Direction, WorldCluster } from "../types";
import { TILE_SIZE } from "./constants";
import { Entity } from "./entity";
import EntityManager from "./entity-manager";
import { NPCMovementType } from "../types";

export class NPC extends Entity {
    public scriptId: string;
    public mapName: string;
    private movementType!: NPCMovementType;
    
    public movementRangeX: number;
    public movementRangeY: number;
    public spawnGridX: number = 0;
    public spawnGridY: number = 0;
    
    private movementTypeFunctions: Record<NPCMovementType, (dir: Direction, isRunning: boolean, worldCluster: WorldCluster, entityManager: EntityManager) => void> = {
        "MOVEMENT_TYPE_WANDER_AROUND": this.wanderAround.bind(this),
        "MOVEMENT_TYPE_LOOK_AROUND": this.lookAround.bind(this),
        "MOVEMENT_TYPE_FACE_DOWN": () => {}, // Tipo de movimento passivo, nao precisa de logica aqui
        "MOVEMENT_TYPE_FACE_UP": () => {},
    }

    private actionTimer: number = 0;
    private isLocked: boolean = false;

    constructor(
        defaultSpritesheetPath: string,
        scriptId: string,
        id: string,
        movementType: NPCMovementType,
        mapName: string,
        movementRangeX: number = 0,
        movementRangeY: number = 0
    ) {
        super(id, defaultSpritesheetPath);
        this.scriptId = scriptId;
        this.mapName = mapName;
        this.movementRangeX = movementRangeX;
        this.movementRangeY = movementRangeY;
        this.setMovementType(movementType);
    };

    public spawnAt(gridX: number, gridY: number) {
        this.spawnGridX = gridX;
        this.spawnGridY = gridY;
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

    public updateBehavior(dt: number, worldCluster: WorldCluster, entityManager: EntityManager) {
        if (this.isMoving || this.isLocked) return;

        this.actionTimer -= dt;

        if (this.actionTimer <= 0) {
            this.decideNextAction(worldCluster, entityManager);
            this.resetActionTimer();
        }
    }

    private decideNextAction(worldCluster: WorldCluster, entityManager: EntityManager) {
        const dirs = ["up", "down", "left", "right"] as Direction[];
        const randomDir = dirs[Math.floor(Math.random() * dirs.length)];
        
        this.movementTypeFunctions[this.movementType]?.(randomDir, false, worldCluster, entityManager);
    }

    private resetActionTimer() {
        this.actionTimer = 1500 + Math.random() * 3000; // Entre 1.5s e 4.5s
    }

    private isWithinMovementRange(dir: Direction): boolean {
        let nextGridX = Math.round(this.x / TILE_SIZE);
        let nextGridY = Math.round(this.y / TILE_SIZE);

        if (dir === "up") nextGridY -= 1;
        else if (dir === "down") nextGridY += 1;
        else if (dir === "left") nextGridX -= 1;
        else if (dir === "right") nextGridX += 1;

        const minX = this.spawnGridX - this.movementRangeX;
        const maxX = this.spawnGridX + this.movementRangeX;
        const minY = this.spawnGridY - this.movementRangeY;
        const maxY = this.spawnGridY + this.movementRangeY;

        return nextGridX >= minX && nextGridX <= maxX && nextGridY >= minY && nextGridY <= maxY;
    }

    private wanderAround(dir: Direction, isRunning: boolean, worldCluster: WorldCluster, entityManager: EntityManager) {
        if (Math.random() > 0.5) {
            if (this.isWithinMovementRange(dir)) {
                const hasMoved = this.tryStartMove(dir, isRunning, worldCluster, entityManager);
                if (!hasMoved) {
                    this.facingDir = dir;
                    this.animator.update(false, this.facingDir, "walk", 0);
                }
            } else {
                this.facingDir = dir;
                this.animator.update(false, this.facingDir, "walk", 0);
            }
        } else {
            this.facingDir = dir;
            this.animator.update(false, this.facingDir, "walk", 0);
        }
    }

    private lookAround(dir: Direction, isRunning: boolean, worldCluster: WorldCluster, entityManager: EntityManager) {
        this.facingDir = dir;
        this.animator.update(false, this.facingDir, "walk", 0);
    }

    private faceDown(dir: Direction, isRunning: boolean, worldCluster: WorldCluster, entityManager: EntityManager) {
        this.facingDir = "down";
        this.animator.update(false, this.facingDir, "walk", 0);
    }

    private faceUp(dir: Direction, isRunning: boolean, worldCluster: WorldCluster, entityManager: EntityManager) {
        this.facingDir = "up";
        this.animator.update(false, this.facingDir, "walk", 0);
    }

    public lock() {
        this.isLocked = true;
    }

    public unlock() {
        this.isLocked = false;
    }

    public updateSpawnAnchor() {
        this.spawnGridX = Math.round(this.x / TILE_SIZE);
        this.spawnGridY = Math.round(this.y / TILE_SIZE);
    }

    public setMovementType(movementType: NPCMovementType) {
        this.movementType = movementType;

        switch (movementType) {
            case "MOVEMENT_TYPE_FACE_DOWN":
                this.facingDir = "down";
                break;
            case "MOVEMENT_TYPE_FACE_UP":
                this.facingDir = "up";
                break;
        }

        if (this.animator) {
            this.animator.update(false, this.facingDir, "walk", 0);
        }
    }
}