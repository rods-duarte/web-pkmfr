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

    private moveDir: "up" | "down" | "left" | "right" | null = null;
    private moveProgress = 0;
    private input: InputHandler;

    constructor(input: InputHandler) {
        this.input = input;
    }

    public tryStartMove() {
        if (this.input.isKeyPressed("ArrowUp")) this.startMove("up");
        else if (this.input.isKeyPressed("ArrowDown")) this.startMove("down");
        else if (this.input.isKeyPressed("ArrowLeft")) this.startMove("left");
        else if (this.input.isKeyPressed("ArrowRight")) this.startMove("right");
    }

    private startMove(dir: typeof this.moveDir) {
        if (!dir) return;

        // checa colisão aqui 👇
        // if (!this.canMove(dir)) return;

        this.isMoving = true;
        this.moveDir = dir;
        this.moveProgress = 0;
    }

    public continueMove() {
        const speed = this.input.isKeyPressed("Shift") ? RUN_SPEED : WALK_SPEED;

        switch (this.moveDir) {
            case "up": this.y -= speed; break;
            case "down": this.y += speed; break;
            case "left": this.x -= speed; break;
            case "right": this.x += speed; break;
        }

        this.moveProgress += speed;

        if (this.moveProgress >= TILE_SIZE) {
            this.isMoving = false;
            this.moveDir = null;
            this.snapToGrid();
        }
    }

    private snapToGrid() {
        this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
        this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
    }
}
