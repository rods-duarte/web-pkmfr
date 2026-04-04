import { Direction } from "../types";

export const enum GameAction {
    UP = "UP",
    DOWN = "DOWN",
    LEFT = "LEFT",
    RIGHT = "RIGHT",
    A = "A",
    B = "B",
    START = "START",
    SELECT = "SELECT"
}

export const DefaultControls: Record<GameAction, string[]> = {
    [GameAction.UP]: ["ArrowUp"],
    [GameAction.DOWN]: ["ArrowDown"],
    [GameAction.LEFT]: ["ArrowLeft"],
    [GameAction.RIGHT]: ["ArrowRight"],
    [GameAction.A]: ["z"],
    [GameAction.B]: ["x"],
    [GameAction.START]: ["Enter"],
    [GameAction.SELECT]: ["Shift"]
}

export class InputHandler {
    private heldDirections: Direction[] = [];
    private keysHeld: Set<string> = new Set();
    private keysJustPressed: Set<string> = new Set();
    private controlMap: Record<GameAction, string[]>;

    constructor(customControls?: Record<GameAction, string[]>) {
        window.addEventListener('keydown', (e) => this.onKeyDown(e));
        window.addEventListener('keyup', (e) => this.onKeyUp(e));
        this.controlMap = customControls || DefaultControls;
    }

    public isActionHeld(action: GameAction): boolean {
        const keys = this.controlMap[action];
        return keys.some(key => this.keysHeld.has(key));
    }

    public isActionJustPressed(action: GameAction): boolean {
        const keys = this.controlMap[action];
        for (const key of keys) {
            if (this.keysJustPressed.has(key)) {
                this.keysJustPressed.delete(key); // Evita múltiplas detecções para a mesma ação
                return true;
            }
        }
        return false;
    }

    public getDirection(): "up" | "down" | "left" | "right" | null {
        if (this.isActionHeld(GameAction.UP)) return "up";
        if (this.isActionHeld(GameAction.DOWN)) return "down";
        if (this.isActionHeld(GameAction.LEFT)) return "left";
        if (this.isActionHeld(GameAction.RIGHT)) return "right";
        return null;
    }

    public clearJustPressed() {
        this.keysJustPressed.clear();
    }

    private onKeyDown(e: KeyboardEvent) {

        if (!e.repeat) {
            this.keysJustPressed.add(e.key);
        }
        this.keysHeld.add(e.key);

        const dir = this.getDirectionFromKey(e.key);
        if (dir && !this.heldDirections.includes(dir)) {
            this.heldDirections.push(dir);
        }
    }
    
    private onKeyUp(e: KeyboardEvent) {
        const dir = this.getDirectionFromKey(e.key);
        
        this.keysHeld.delete(e.key);
        this.keysJustPressed.delete(e.key);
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