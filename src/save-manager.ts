export class SaveManager {
    private flags: Map<string, boolean> = new Map();
    private variables: Map<string, any> = new Map();

    constructor() {
        // @ts-ignore
        window["saveManager"] = this; // for debugging purposes
    }

    public setFlag(flagName: string, value: boolean) {
        this.flags.set(flagName, value);
    }

    public getFlag(flagName: string): boolean {
        return this.flags.get(flagName) || false;
    }

    public setVariable(varName: string, value: any) {
        this.variables.set(varName, value);
    }

    public getVariable(varName: string): any {
        return this.variables.get(varName);
    }

    public clearTemp() {
        this.clearTemporaryFlags();
        this.clearTemporaryVariables();
    }

    public clearTemporaryFlags() {
        for (const flagName of this.flags.keys()) {
            if (flagName.includes("TEMP")) {
                this.flags.delete(flagName);
            }
        }
    }

    public clearTemporaryVariables() {
        for (const varName of this.variables.keys()) {
            if (varName.includes("TEMP")) {
                this.variables.delete(varName);
            }
        }
    }

    public exportSaveData() {
        return {
            flags: Object.fromEntries(this.flags),
            variables: Object.fromEntries(this.variables),
        };
    }
}