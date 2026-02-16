import { Direction } from "./sprite-animator";

export class InputHandler {
    private heldDirections: Direction[] = [];
    private keys: Set<string> = new Set();

    constructor() {
        window.addEventListener('keydown', (e) => this.onKeyDown(e));
        window.addEventListener('keyup', (e) => this.onKeyUp(e));
    }
    
    public isKeyPressed(key: string): boolean {
        return this.keys.has(key);
    }

    // Retorna a direção mais recentemente pressionada
    public getDirection(): Direction | null {
        return this.heldDirections.length > 0 ? this.heldDirections[this.heldDirections.length - 1] : null;
    }

    private onKeyDown(e: KeyboardEvent) {
        const dir = this.getDirectionFromKey(e.key);
        
        this.keys.add(e.key);
        if (dir && !this.heldDirections.includes(dir)) {
            this.heldDirections.push(dir);
        }
    }
    
    private onKeyUp(e: KeyboardEvent) {
        const dir = this.getDirectionFromKey(e.key);
        
        this.keys.delete(e.key);
        if (dir) {
            this.heldDirections = this.heldDirections.filter(d => d !== dir);
        }
    }
    

    private getDirectionFromKey(key: string): Direction | null {
        if (key === "ArrowUp") return "up";
        if (key === "ArrowDown") return "down";
        if (key === "ArrowLeft") return "left";
        if (key === "ArrowRight") return "right";
        return null;
    }


}