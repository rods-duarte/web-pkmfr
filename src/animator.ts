export type Direction = "up" | "down" | "left" | "right";
export type MovementType = "walk" | "run";

export class CharAnimator {
    private currentFrame = 0;
    private frameTimer = 0;
    private isMoving = false;
    private direction: Direction = "down";

    private stepAlternate = false; 

    private readonly FRAMES_PER_ANIMATION = 4;
    private readonly FRAME_DELAY_WAK = 8;
    private readonly FRAME_DELAY_RUN = 4;

    constructor() {}

    public update(dt: number, isMoving: boolean, direction: Direction, movementType: MovementType) {
        this.isMoving = isMoving;
        this.direction = direction;

        if (!this.isMoving) {
            this.currentFrame = 0;
            this.frameTimer = 0;
            return;
        }

        const delay = movementType === "run" ? this.FRAME_DELAY_RUN : this.FRAME_DELAY_WAK;

        this.frameTimer++;
        if (this.frameTimer >= delay) {
            this.frameTimer = 0;
            this.currentFrame = (this.currentFrame + 1) % this.FRAMES_PER_ANIMATION;
        }
    }

    public getFrame(spritesheet: HTMLImageElement): { sx: number, sy: number, flip: boolean } {
        const w = 16;
        const h = 32;

        let spriteIndex = 0;
        let flip = false;

        if (this.direction === "down") {
            if (!this.isMoving) {
                spriteIndex = 0;
            } else {
                const walkCycle = [0, 3, 0, 4];
                spriteIndex = walkCycle[this.currentFrame];
            }
        }
        else if (this.direction === "up") {
            if (!this.isMoving) {
                spriteIndex = 1;
            } else {
                const walkCycle = [1, 5, 1, 6];
                spriteIndex = walkCycle[this.currentFrame];
            }
        }
        else if (this.direction === "left") {
            flip = false;
            if (!this.isMoving) {
                spriteIndex = 2;
            } else {
                const walkCycle = [2, 7, 2, 8];
                spriteIndex = walkCycle[this.currentFrame];
            }
        }
        else if (this.direction === "right") {
            flip = true;
            if (!this.isMoving) {
                spriteIndex = 2;
            } else {
                const walkCycle = [2, 7, 2, 8];
                spriteIndex = walkCycle[this.currentFrame];
            }
        }

        return {
            sx: spriteIndex * w,
            sy: 0,
            flip
        }
    }
}