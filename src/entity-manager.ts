import { ObjectEvent, PlacedMap } from "../types";
import { AssetLoader } from "./asset-loader";
import { Entity } from "./entity";
import { NPC } from "./npc";

export default class EntityManager {
    private entities: Map<string, Entity> = new Map();
    private assetLoader: AssetLoader;
    private graphicsMap: Record<string, string> = {
            "OBJ_EVENT_GFX_WOMAN_1": "graphics/object_events/pics/people/woman_1.png",
            "OBJ_EVENT_GFX_FAT_MAN": "graphics/object_events/pics/people/fat_man.png",
            "OBJ_EVENT_GFX_PROF_OAK": "graphics/object_events/pics/people/prof_oak.png"
        }

    constructor(assetLoader: AssetLoader) {
        this.assetLoader = assetLoader;
    }

    public getEntityById(id: string): Entity | undefined {
        return this.entities.get(id);
    }

    public async loadMapEntities(placedMap: PlacedMap): Promise<void> {
        this.clear();

        const loadPromises = [];
        for (const object of placedMap.map.definition.object_events) {
            const localId = object.local_id;
            const spritePath = this.getSpritePath(object.graphics_id);

            const npc = new NPC(spritePath, object.script, object.movement_type);
            
            npc.spawnAt(object.x + placedMap.x, object.y + placedMap.y);

            loadPromises.push(npc.loadSpritesheets(this.assetLoader));

            this.entities.set(localId, npc);
        }
        await Promise.all(loadPromises).then(() => console.log("Entities loaded successfully", this.entities)).catch((err) => console.error("Error loading entities", err));
    }

    public update(delta: number) {
        for (const entity of this.entities.values()) {
            if (entity.isMoving && !entity.isAnimationOverride) {
                entity.continueMove(delta, false);
            }
        }
    }

    public getRenderStates(isRunning: boolean = false) {
        const states = [];
        for (const entity of this.entities.values()) {
            if (entity.isVisible) {
                const state = entity.getState();
                if (state) states.push(state);
            }
        }
        return states;
    }

    public clear() {
        this.entities.clear();
    }

    public getEntityAt(globalX: number, globalY: number): Entity | undefined {
        for (const entity of this.entities.values()) {
            if (!entity.isVisible) continue;

            if (Math.round(entity.x) === Math.round(globalX) && Math.round(entity.y) === Math.round(globalY)) {
                return entity;
            }
        }
        return undefined;
    }

    private getSpritePath(graphicsId: string): string {
        return this.graphicsMap[graphicsId] || "graphics/object_events/pics/people/prof_oak.png";
    }
}