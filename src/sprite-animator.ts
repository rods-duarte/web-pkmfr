import { TILE_SIZE } from "./constants";
import { Direction, MovementType } from '../types';

export class CharAnimator {
    private isMoving = false;
    private direction: Direction = "down";
    private isRightFoot = false;
    private moveProgress = 0;
    private movementType: MovementType = "walk";
    private idleSpriteIndices = {
        "down": 0,
        "up": 1,
        "left": 2,
        "right": 2
    }

    constructor() { }

    public update(isMoving: boolean, direction: Direction, movementType: MovementType, moveProgress: number) {
        this.isMoving = isMoving;
        this.direction = direction;
        this.moveProgress = moveProgress;
        this.movementType = movementType;

        if (!this.isMoving) {
            this.moveProgress = 0;
        }

    }

    public onNewTile() {
        this.isRightFoot = !this.isRightFoot;
    }

    public getFrame(): { sx: number, sy: number, flip: boolean } {
        const w = 16;
        let spriteIndex = 0;
        const idleSpriteIndex = this.idleSpriteIndices[this.direction];

        if (!this.isMoving) {
            spriteIndex = idleSpriteIndex;
        } else {
            
            
            if (this.movementType === "run") {
                spriteIndex = this.getRunFrameIndex();
            } else if(this.movementType === "jump") {
                spriteIndex = this.getJumpFrameIndex();
            } else {
                
                const isStepping = this.moveProgress < TILE_SIZE / 2;
                if (isStepping) {
                    spriteIndex = this.getWalkFrameIndex();
                } else {
                    spriteIndex = idleSpriteIndex;
                }
            }

        }

        const flip = this.direction === "right";

        return {
            sx: spriteIndex * w,
            sy: 0,
            flip
        }
    }

    private getWalkFrameIndex() {
        let spriteIndex = 0;
        if (this.direction === "down") spriteIndex = this.isRightFoot ? 4 : 3;
        else if (this.direction === "up") spriteIndex = this.isRightFoot ? 6 : 5;
        else if (this.direction === "left") spriteIndex = this.isRightFoot ? 8 : 7;
        else if (this.direction === "right") spriteIndex = this.isRightFoot ? 8 : 7;
        return spriteIndex;
    }

    private getRunFrameIndex() {
        let spriteIndex = 0;
        const isImpulsePhase = this.moveProgress < TILE_SIZE / 2;
        if (isImpulsePhase) {
            if (this.direction === "down") spriteIndex = 3;
            else if (this.direction === "up") spriteIndex = 6;
            else spriteIndex = 9; // left e right usam os mesmos sprites, flipados
        } else {
            const offset = this.isRightFoot ? 2 : 1;
            if (this.direction === "down") spriteIndex = 3 + offset;
            else if (this.direction === "up") spriteIndex = 6 + offset;
            else spriteIndex = 9 + offset;
        }
        return spriteIndex;
    }

    private getJumpFrameIndex() {
        let phase = 0;
        
        if (this.moveProgress < 0.33) phase = 0;
        else if (this.moveProgress < 0.66) phase = 1;
        else phase = 2;

        if (phase === 2) return this.idleSpriteIndices[this.direction]; 

        let isRightFoot;
        if (phase === 0) {
            isRightFoot = this.isRightFoot;
        } else {
            isRightFoot = !this.isRightFoot;
        }

        if (this.direction === "down") return isRightFoot ? 4 : 3;
        else if (this.direction === "up") return isRightFoot ? 6 : 5;
        else if (this.direction === "left") return isRightFoot ? 8 : 7;
        else if (this.direction === "right") return isRightFoot ? 8 : 7;

        return this.idleSpriteIndices[this.direction];
    }
}