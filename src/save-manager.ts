import { Item, ItemData, ItemPocketEnum, PlayerBag, PartyPokemon, SpeciesInfo } from "../types";
import { assetLoader } from "./asset-loader";

export class SaveManager {
    private flags: Map<string, boolean> = new Map();
    private variables: Map<string, any> = new Map();
    public static itemsJson: ItemData | null = null;
    public static speciesJson: SpeciesInfo | null = null; 
    public bag: PlayerBag = {
        [ItemPocketEnum.POCKET_POKE_BALLS]: [],
        [ItemPocketEnum.POCKET_ITEMS]: [],
        [ItemPocketEnum.POCKET_KEY_ITEMS]: [],
        [ItemPocketEnum.POCKET_BERRY_POUCH]: [],
        [ItemPocketEnum.POCKET_TM_CASE]: [],
    }
    
    public pokemonParty: PartyPokemon[] = [
        {
            id: "random-uuid-1",
            speciesId: "SPECIES_BULBASAUR",
            nickname: "Bulby",
            gender: "male",
            originalTrainer: "Player",
            personality: 123456789,
            nature: "NATURE_ADAMANT",
            level: 5,
            experience: 0,
            friendship: 70,
            heldItem: "ITEM_NONE",
            status: "STATUS_NONE",
            moves: ["MOVE_TACKLE", "MOVE_GROWL", "MOVE_NONE", "MOVE_NONE"],
            pp: [35, 40, 0, 0],
            ppMax: [35, 40, 0, 0],
            ivs: { hp: 10, attack: 10, defense: 10, spAttack: 10, spDefense: 10, speed: 10 },
            evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
            currentHP: 20,
            stats: { hp: 20, attack: 11, defense: 11, spAttack: 11, spDefense: 11, speed: 11 }
        },
        {
            id: "random-uuid-2",
            speciesId: "SPECIES_CHARIZARD",
            nickname: "Charry",
            gender: "female",
            originalTrainer: "Player",
            personality: 987654321,
            nature: "NATURE_MODEST",
            level: 36,
            experience: 5000,
            friendship: 70,
            heldItem: "ITEM_NONE",
            status: "STATUS_NONE",
            moves: ["MOVE_FLAMETHROWER", "MOVE_FLY", "MOVE_DRAGON_CLAW", "MOVE_NONE"],
            pp: [15, 15, 15, 0],
            ppMax: [15, 15, 15, 0],
            ivs: { hp: 20, attack: 20, defense: 20, spAttack: 20, spDefense: 20, speed: 20 },
            evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
            currentHP: 80,
            stats: { hp: 80, attack: 30, defense: 30, spAttack: 30, spDefense: 30, speed: 30 }
        },
        {
            id: "random-uuid-3",
            speciesId: "SPECIES_SCEPTILE",
            nickname: "Scepty",
            gender: "male",
            originalTrainer: "Player",
            personality: 192837465,
            nature: "NATURE_JOLLY",
            level: 50,
            experience: 10000,
            friendship: 70,
            heldItem: "ITEM_NONE",
            status: "STATUS_NONE",
            moves: ["MOVE_LEAF_BLADE", "MOVE_DRAGON_CLAW", "MOVE_EARTHQUAKE", "MOVE_NONE"],
            pp: [15, 15, 15, 0],
            ppMax: [15, 15, 15, 0],
            ivs: { hp: 25, attack: 25, defense: 25, spAttack: 25, spDefense: 25, speed: 25 },
            evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
            currentHP: 100,
            stats: { hp: 100, attack: 40, defense: 40, spAttack: 40, spDefense: 40, speed: 40 }
        },
        {
            id: "random-uuid-4",
            speciesId: "SPECIES_LUGIA",
            nickname: "Luggy",
            gender: "female",
            originalTrainer: "Player",
            personality: 564738291,
            nature: "NATURE_CALM",
            level: 70,
            experience: 20000,
            friendship: 70,
            heldItem: "ITEM_NONE",
            status: "STATUS_NONE",
            moves: ["MOVE_AEROBLAST", "MOVE_PSYCHIC", "MOVE_SURF", "MOVE_NONE"],
            pp: [5, 10, 15, 0],
            ppMax: [5, 10, 15, 0],
            ivs: { hp: 30, attack: 30, defense: 30, spAttack: 30, spDefense: 30, speed: 30 },
            evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
            currentHP: 150,
            stats: { hp: 150, attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 }
        },
    ];

    public uiState = {
        bag: {
            lastPocket: ItemPocketEnum.POCKET_ITEMS,
            lastIndices: {
                [ItemPocketEnum.POCKET_POKE_BALLS]: 0,
                [ItemPocketEnum.POCKET_ITEMS]: 0,
                [ItemPocketEnum.POCKET_KEY_ITEMS]: 0,
                [ItemPocketEnum.POCKET_BERRY_POUCH]: 0,
                [ItemPocketEnum.POCKET_TM_CASE]: 0,
            },
            lastWindowStarts: {
                [ItemPocketEnum.POCKET_POKE_BALLS]: 0,
                [ItemPocketEnum.POCKET_ITEMS]: 0,
                [ItemPocketEnum.POCKET_KEY_ITEMS]: 0,
                [ItemPocketEnum.POCKET_BERRY_POUCH]: 0,
                [ItemPocketEnum.POCKET_TM_CASE]: 0,
            }
        },
    }

    private constructor() {
        // @ts-ignore
        window["saveManager"] = this; // for debugging purposes        
    }

    public static async initialize() {
        const saveManager = new SaveManager();
        SaveManager.itemsJson = await assetLoader.loadJSON<ItemData>("/data/items.json");
        SaveManager.speciesJson = await assetLoader.loadJSON<SpeciesInfo>("/data/species.json");

        //! gives 1 of each item for testing
        for (const item of SaveManager.itemsJson?.items) {
            const { itemId } = item;
            saveManager.giveItem(itemId, 1);
        }

        return saveManager;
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

    public giveItem(itemId: string, amount: number = 1) {
        if (!SaveManager.itemsJson) {
            console.error("Items data not loaded yet!");
            return;
        }

        const item = SaveManager.itemsJson.items.find(i => i.itemId === itemId);

        if (!item) {
            console.error(`Item with ID ${itemId} not found!`);
            return;
        }

        const pocket = item.pocket;

        const existingSlot = this.bag[pocket].find(slot => slot.itemId === itemId);

        if (existingSlot) {
            existingSlot.quantity += amount;
        } else {
            this.bag[pocket].push({ itemId, quantity: amount });
        }
    }

    public takeItem(itemId: string, amount: number = 1) {
        if (!SaveManager.itemsJson) {
            console.error("Items data not loaded yet!");
            return;
        }

        const item = SaveManager.itemsJson.items.find(i => i.itemId === itemId);

        if (!item) {
            console.error(`Item with ID ${itemId} not found!`);
            return;
        }

        const pocket = item.pocket;

        const existingSlot = this.bag[pocket].find(slot => slot.itemId === itemId);

        if (existingSlot) {
            existingSlot.quantity -= amount;
            if (existingSlot.quantity <= 0) {
                this.bag[pocket] = this.bag[pocket].filter(slot => slot.itemId !== itemId);
            }
        } else {
            console.warn(`Trying to take item ${itemId} that player doesn't have!`);
        }
    }
}