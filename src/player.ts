import { Direction, EntityState, PlacedMap, StairDirection, WorldCluster } from "../types";
import { CharAnimator } from "./sprite-animator";
import { AssetLoader } from "./asset-loader";
import { GameAction, InputHandler } from "./input";
import { TILE_SIZE, WALK_SPEED, RUN_SPEED } from "./constants";
import { Renderer } from "./renderer";
import { Physics } from "./physics";

export class Player {
    x = 0;
    y = 0;
    z = 0;
    width = 16;
    height = 16;
    isMoving = false;
    isVisible = true;
    facingDir: Direction = "down";
    animator: CharAnimator;
    isInTallGrass: boolean = false;
    onStepComplete?: (gridX: number, gridY: number) => void; 
    onBump?: (targetGridX: number, targetGridY: number, direction: Direction) => void;

    private moveDir: Direction | null = null;
    private moveProgress = 0;
    private isAnimationOverride = false;
    private isLockedRunning = false;
    private input: InputHandler;
    private defaultSpritesheet: HTMLImageElement | null = null;
    private runningSpritesheet: HTMLImageElement | null = null;
    private defaultSpritesheetPath = "./graphics/object_events/pics/people/red_normal.png";
    private runningSpritesheetPath = "./graphics/object_events/pics/people/red_surf_run.png";


    constructor(input: InputHandler) {
        this.input = input;
        this.animator = new CharAnimator();
    }

    public tryStartMove(worldCluster: WorldCluster) {
        if (this.isMoving) return;

        const dir = this.input.getDirection();

        if (dir) {

            // Vira o personagem para a direção desejada, mesmo que ele não possa se mover nessa direção
            if (this.facingDir !== dir) {
                this.facingDir = dir;
                const isRunning = this.input.isActionHeld(GameAction.B);
                this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);
            }

            let nextX = this.x;
            let nextY = this.y;

            if (dir === "up") nextY -= TILE_SIZE;
            if (dir === "down") nextY += TILE_SIZE;
            if (dir === "left") nextX -= TILE_SIZE;
            if (dir === "right") nextX += TILE_SIZE;

            const targetGridX = Math.round(nextX / TILE_SIZE);
            const targetGridY = Math.round(nextY / TILE_SIZE);

            if (this.canMoveInWorld(worldCluster, nextX, nextY)) {
                this.startMove(dir);
            } else {
                //TODO tocar som de batida
                //TODO animação de batida 

                if (this.onBump) {
                    this.onBump(targetGridX, targetGridY, dir);
                }
            }
        }
    }

    public continueMove(dt: number) {
        if (this.isAnimationOverride) return;
        const isRunning = this.input.isActionHeld(GameAction.B) && this.isMoving;
        const speed = isRunning ? RUN_SPEED : WALK_SPEED;

        switch (this.moveDir) {
            case "up": this.y -= speed; break;
            case "down": this.y += speed; break;
            case "left": this.x -= speed; break;
            case "right": this.x += speed; break;
        }
        this.moveProgress += speed;

        this.animator.update(this.isMoving, this.facingDir, isRunning ? "run" : "walk", this.moveProgress);

        if (this.moveProgress >= TILE_SIZE) {
            this.isMoving = false;
            this.moveDir = null;
            this.snapToGrid();
            this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);

            if (this.onStepComplete) {
                const currentGridX = Math.floor(this.x / TILE_SIZE);
                const currentGridY = Math.floor(this.y / TILE_SIZE);
                this.onStepComplete(currentGridX, currentGridY);
            }
        }
    }

    public forceMove(dir: Direction) {
        this.moveDir = dir;
        this.facingDir = dir;
        this.isMoving = true;
        this.moveProgress = 0;
        this.animator.onNewTile();
    }

    public async forceStairMove(stairDir: StairDirection, variation: 'entering' | 'exiting' = 'entering', duration: number = 400): Promise<void> {
        return new Promise((resolve) => {
            const startX = this.x;
            const startY = this.y;

            const moveX = stairDir.includes("right") ? TILE_SIZE : -TILE_SIZE;
            let moveY;
            if (variation === 'entering') {
                moveY = stairDir.includes("down") ? TILE_SIZE/4 : -TILE_SIZE/2;
            } else {
                moveY = stairDir.includes("down") ? TILE_SIZE/2 : -TILE_SIZE/2;
            }

            this.facingDir = stairDir.includes("right") ? "right" : "left";
            this.isLockedRunning = false;
            this.isAnimationOverride = true;
            this.isMoving = true;
            
            const startTime = performance.now();

            const animate = (timestamp: number) => {
                const elapsed = timestamp - startTime;
                const progress = Math.min(elapsed / duration, 1);

                this.x = startX + moveX * progress;
                this.y = startY + moveY * progress;

                const walkCycle = [0,1,2,1];
                const phase = Math.floor(progress * walkCycle.length) % walkCycle.length;
                this.animator.update(true, this.facingDir, "walk", phase * (TILE_SIZE / walkCycle.length));

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    this.x = startX + moveX;
                    this.y = startY + moveY;
                    this.isMoving = false;
                    this.isAnimationOverride = false;
                    this.animator.update(false, this.facingDir, "walk", 0);
                    
                    resolve();
                }
            }

            requestAnimationFrame(animate);
        })
    }

    public async forceJump(dir: Direction, durationMs: number = 300): Promise<void> {
        return new Promise((resolve) => {
            const startX = this.x;
            const startY = this.y;

            let moveX = 0;
            let moveY = 0;

            const jumpDistance = TILE_SIZE * 2; 
            if (dir === "up") moveY = -jumpDistance;
            if (dir === "down") moveY = jumpDistance;
            if (dir === "left") moveX = -jumpDistance;
            if (dir === "right") moveX = jumpDistance;

            this.facingDir = dir;
            this.isLockedRunning = false;
            this.isAnimationOverride = true;
            this.isMoving = true;

            const startTime = performance.now();

            const animate = (timestamp: number) => {
                const elapsed = timestamp - startTime;
                const progress = Math.min(elapsed / durationMs, 1);

                // Movimento horizontal linear
                this.x = startX + moveX * progress;
                this.y = startY + moveY * progress;

                this.z = Math.sin(progress * Math.PI) * 16; // Movimento vertical em forma de arco
                
                this.animator.update(true, this.facingDir, "jump", progress);

                if (progress < 1) {
                    requestAnimationFrame(animate);
                } else {
                    this.x = startX + moveX;
                    this.y = startY + moveY;
                    this.z = 0;
                    this.isMoving = false;
                    this.isAnimationOverride = false;
                    this.animator.update(false, this.facingDir, "walk", 0);
                    resolve();
                }
            }

            requestAnimationFrame(animate);
        })
    };

    public async loadSpritesheets(assetLoader: AssetLoader) {
        this.defaultSpritesheet = await assetLoader.loadSpriteSheet(this.defaultSpritesheetPath);
        this.runningSpritesheet = await assetLoader.loadSpriteSheet(this.runningSpritesheetPath);
    }

    public getState(): EntityState | null {
        const isRunning = this.isAnimationOverride ? this.isLockedRunning : (this.input.isActionHeld(GameAction.B) && this.isMoving);
        const spriteSheet = isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
        const { sx, sy, flip } = this.animator.getFrame();

        if (!spriteSheet) return null;

        return {
            image: spriteSheet,
            sx,
            sy,
            x: Math.round(this.x),
            y: Math.round(this.y - 16 - this.z), // ajuste para alinhar os pés do personagem com o chão
            width: 16,
            height: 32,
            flip
        }
    }

    private canMoveInWorld(worldCluster: WorldCluster, targetGlobalX: number, targetGlobalY: number): boolean {
        const targetMap = this.getMapForPosition(worldCluster, targetGlobalX, targetGlobalY);

        if (!targetMap) {
            return false;
        }

        return this.checkCollision(targetMap, targetGlobalX, targetGlobalY);
    }

    private getMapForPosition(worldCluster: WorldCluster, x: number, y: number): PlacedMap | undefined {
        return worldCluster.maps.find((placedMap) => {
            const mapPixelX = placedMap.x * 16;
            const mapPixelY = placedMap.y * 16;
            const mapPixelWidth = placedMap.map.width * 16;
            const mapPixelHeight = placedMap.map.height * 16;

            return (
                x >= mapPixelX &&
                x < mapPixelX + mapPixelWidth &&
                y >= mapPixelY &&
                y < mapPixelY + mapPixelHeight
            );
        });
    }

    private checkCollision(placedMap: PlacedMap, globalX: number, globalY: number): boolean {
        const map = placedMap.map;
        const mapOriginX = placedMap.x * 16;
        const mapOriginY = placedMap.y * 16;

        const localX = Math.round(globalX - mapOriginX);
        const localY = Math.round(globalY - mapOriginY);
        const tileX = Math.floor(localX / TILE_SIZE);
        const tileY = Math.floor(localY / TILE_SIZE);

        if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) {
            return false;
        }

        const { id: metatileId, collision } = map.layout[tileY][tileX];

        if (collision > 0) return false;

        const def = Renderer.getMetatileDef(map, metatileId);
        if (def && Physics.isTileSolid(def.behavior)) {
            return false;
        }

        return true;
    }

    private startMove(dir: typeof this.moveDir) {
        if (!dir) return;

        // if (!this.canMove(dir)) return;

        this.isMoving = true;
        this.moveDir = dir;
        this.facingDir = dir;
        this.moveProgress = 0;

        this.animator.onNewTile();
    }

    private snapToGrid() {
        this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
        this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
    }



}
