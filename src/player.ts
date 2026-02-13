import { CharAnimator } from "./animator";
import { AssetLoader } from "./asset-loader";
import { InputHandler } from "./input";

const TILE_SIZE = 16;
const WALK_SPEED = 2; // pixels por frame (FireRed é ~2)
const RUN_SPEED = 4; // pixels por frame (FireRed é ~4)

export class Player {
    x = 0;
    y = 0;
    width = 16;
    height = 16;
    isMoving = false;
    animator: CharAnimator;

    private moveDir: "up" | "down" | "left" | "right" | null = null;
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
        this.moveProgress = 0;
    }

    public continueMove(dt: number) {
        const isRunning = this.input.isKeyPressed("Shift");
        const speed = isRunning ? RUN_SPEED : WALK_SPEED;

        switch (this.moveDir) {
            case "up": this.y -= speed; break;
            case "down": this.y += speed; break;
            case "left": this.x -= speed; break;
            case "right": this.x += speed; break;
        }
        this.moveProgress += speed;

        this.animator.update(dt, this.isMoving, this.moveDir || "down", isRunning ? "run" : "walk");

        if (this.moveProgress >= TILE_SIZE) {
            this.isMoving = false;
            this.moveDir = null;
            this.snapToGrid();
        }
    }
    
    public async loadSpritesheets(assetLoader: AssetLoader) {
        this.defaultSpritesheet = await assetLoader.loadSpriteSheet(this.defaultSpritesheetPath);
        this.runningSpritesheet = await assetLoader.loadSpriteSheet(this.runningSpritesheetPath);
    }

    public render(ctx: CanvasRenderingContext2D) {
        const isRunning = this.input.isKeyPressed("Shift");
        const spriteSheet = isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
        if (!spriteSheet) return;

        const { sx, sy, flip } = this.animator.getFrame(spriteSheet);

        ctx.save();

        const destX = this.x;
        const destY = this.y - 16; // Ajuste para alinhar os pés do personagem com a posição x,y

        if (flip) {
            ctx.translate(destX + 16, destY); // Translada para o lado direito do sprite
            ctx.scale(-1, 1); // Inverte horizontalmente
            ctx.drawImage(spriteSheet, sx, sy, 16, 32, 0, 0, 16, 32);
        } else {
            ctx.drawImage(spriteSheet, sx, sy, 16, 32, destX, destY, 16, 32);
        }

        ctx.restore();
    }

    private snapToGrid() {
        this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
        this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
    }



}
