import { WorldCluster } from "../types";
import { assetLoader, AssetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { TILE_SIZE } from "./constants";
import { Drawer } from "./drawer";
import { Entity } from "./entity";
import { NPC } from "./npc";
import { Player } from "./player";
import { SaveManager } from "./save-manager";

export default class EntityManager {
    private entities: Map<string, Entity> = new Map();
    private isFrozen = false;
    private player: Player;
    private assetLoader: AssetLoader;
    private saveManager: SaveManager;
    private graphicsMap: Record<string, string> = {
            "OBJ_EVENT_GFX_WOMAN_1": "graphics/object_events/pics/people/woman_1.png",
            "OBJ_EVENT_GFX_FAT_MAN": "graphics/object_events/pics/people/fat_man.png",
            "OBJ_EVENT_GFX_PROF_OAK": "graphics/object_events/pics/people/prof_oak.png"
        }

    constructor(assetLoader: AssetLoader, player: Player, saveManager: SaveManager) {
        this.assetLoader = assetLoader;
        this.player = player;
        this.saveManager = saveManager;
    }

    public getEntityById(id: string): Entity | undefined {
        return this.entities.get(id);
    }

    public getPlayer(): Player {
        return this.player;
    }

    public getAllEntities(): Entity[] {
        return [this.player, ...Array.from(this.entities.values())]
    }

    public async syncClusterEntities(newCluster: WorldCluster): Promise<void> {
        const loadPromises = [];

        const activeMapNames = new Set(newCluster.maps.map(pm => pm.map.definition.name));

        // clean up entities that are not in active maps
        for (const [localId, entity] of this.entities.entries()) {
            if (entity instanceof NPC && !activeMapNames.has(entity.mapName)) {
                this.entities.delete(localId);
            }
        }

        for (const placedMap of newCluster.maps) {
            const mapName = placedMap.map.definition.name;

            for (const object of placedMap.map.definition.object_events) {
                const localId = object.local_id;

                if (this.entities.has(localId)) continue; 

                const spritePath = this.getSpritePath(object.graphics_id);

                const npc = new NPC(spritePath, object.graphics_id, object.script, object.local_id, object.movement_type, mapName, object.movement_range_x, object.movement_range_y, object.flag);

                npc.spawnAt(object.x + placedMap.x, object.y + placedMap.y);
                
                loadPromises.push(npc.loadSpritesheets(this.assetLoader));
                this.entities.set(localId, npc);
            }
        }

        await Promise.all(loadPromises).then(() => console.log("Entities synced successfully", this.entities)).catch((err) => console.error("Error syncing entities", err));
    }

    public shiftAllEntities(shiftX: number, shiftY: number) {
        for (const entity of this.getAllEntities()) {
            entity.x += shiftX;
            entity.y += shiftY;
            
            if (entity instanceof NPC) {
                entity.spawnGridX = Math.round(entity.x / TILE_SIZE);
                entity.spawnGridY = Math.round(entity.y / TILE_SIZE);
            }
        }
    }

    public update(delta: number, worldCluster: WorldCluster) {
        if (this.isFrozen) return;

        for (const entity of this.entities.values()) {

            if (entity instanceof NPC && !entity.isMoving) {
                entity.updateBehavior(delta, worldCluster, this);

                if (entity.flag && this.saveManager.getFlag(entity.flag)) {
                    entity.isVisible = false;
                } else {
                    entity.isVisible = true;
                }
            }

            if (entity.isMoving && !entity.isAnimationOverride) {
                entity.continueMove(delta, false);
            }
        }
    }

    public draw(ctx: CanvasRenderingContext2D, camera: Camera) {
        // draw player and entities
            const renderStates = this.getRenderStates();
            if (this.player.isVisible) {
              
              if (this.player.z > 0) {
                const shadowImg = assetLoader.getSprite("shadow_medium");
                if (shadowImg) {
                  const shadowX = Math.floor(this.player.x - camera.x);
                  const shadowY = Math.floor(this.player.y - camera.y) + 8;
                  ctx.drawImage(shadowImg, shadowX, shadowY);
                }
              }
            }
        
            ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
            renderStates
              .sort((a, b) => a!.y - b!.y)
              .forEach((eState) => {
                if (eState.isVisible) {
                  Drawer.drawSprite(ctx, eState!);
                }
              });
        
            ctx.restore();
    }

    public getRenderStates(isRunning: boolean = false) {
        const states = [];
        for (const entity of this.getAllEntities()) {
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

    public freeze() {
        this.isFrozen = true;
    }

    public unfreeze() {
        this.isFrozen = false;
    }

    public getEntityAt(globalX: number, globalY: number): Entity | undefined {
        for (const entity of this.getAllEntities()) {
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