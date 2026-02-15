import { EntityState } from "../types";
import { CharAnimator, Direction } from "./animator";
import { AssetLoader } from "./asset-loader";
import { InputHandler } from "./input";
import { TILE_SIZE, WALK_SPEED, RUN_SPEED } from "./constants";

export class Player {
    x = 0;
    y = 0;
    width = 16;
    height = 16;
    isMoving = false;
    animator: CharAnimator;

    private moveDir: Direction | null = null;
    private facingDir: Direction = "down";
    private moveProgress = 0;
    private input: InputHandler;
    private defaultSpritesheet: HTMLImageElement | null = null;
    private runningSpritesheet: HTMLImageElement | null = null;
    private defaultSpritesheetPath = "./graphics/object_events/pics/people/red_normal.png";
    private runningSpritesheetPath = "./graphics/object_events/pics/people/red_surf_run.png";


    constructor(input: InputHandler) {
        this.input = input;
        this.animator = new CharAnimator();
    }

    public tryStartMove() {
        if (this.input.isKeyPressed("ArrowUp")) this.startMove("up");
        else if (this.input.isKeyPressed("ArrowDown")) this.startMove("down");
        else if (this.input.isKeyPressed("ArrowLeft")) this.startMove("left");
        else if (this.input.isKeyPressed("ArrowRight")) this.startMove("right");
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

    public continueMove(dt: number) {
        const isRunning = this.input.isKeyPressed("Shift") && this.isMoving;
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
        }
    }

    public async loadSpritesheets(assetLoader: AssetLoader) {
        this.defaultSpritesheet = await assetLoader.loadSpriteSheet(this.defaultSpritesheetPath);
        this.runningSpritesheet = await assetLoader.loadSpriteSheet(this.runningSpritesheetPath);
    }

    public getState(): EntityState | null {
        const isRunning = this.input.isKeyPressed("Shift") && this.isMoving;
        const spriteSheet = isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
        const { sx, sy, flip } = this.animator.getFrame();

        if (!spriteSheet) return null;

        return {
            image: spriteSheet,
            sx,
            sy,
            x: this.x,
            y: this.y,
            width: 16,
            height: 32,
            flip
        }
    }

    private snapToGrid() {
        this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
        this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
    }



}
