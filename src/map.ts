import { WorldCluster, PlacedMap, BgEvent } from "../types";
import { assetLoader } from "./asset-loader";
import { Player } from "./player";
import { Renderer } from "./renderer";

export class MapManager {
  public currentWorld: WorldCluster | null = null;
  public currentCenterId: string = "";

  constructor(private renderer: Renderer, private player: Player) {}

  public getMapAtGrid(
    globalGridX: number,
    globalGridY: number,
  ): PlacedMap | undefined {
    if (!this.currentWorld) return undefined;

    return this.currentWorld.maps.find((pm) => {
      return (
        globalGridX >= pm.x &&
        globalGridX < pm.x + pm.map.width &&
        globalGridY >= pm.y &&
        globalGridY < pm.y + pm.map.height
      );
    });
  }

  public getBgEventAt(globalGridX: number, globalGridY: number): { event: BgEvent, placedMap: PlacedMap} | undefined {
    const targetMap = this.getMapAtGrid(globalGridX, globalGridY);

    if (!targetMap || !targetMap.map.definition.bg_events) return undefined;

    const localX = globalGridX - targetMap.x;
    const localY = globalGridY - targetMap.y;

    const bgEvent = targetMap.map.definition.bg_events.find(
      (event) => event.x === localX && event.y === localY,
    );

    if (!bgEvent) return undefined;

    return { event: bgEvent, placedMap: targetMap };
  }

  public getCurrentPlayerMap(): PlacedMap | undefined {
    if (!this.currentWorld) return undefined;

    const playerX = this.player.x + 8;
    const playerY = this.player.y + 8;

    return this.currentWorld.maps.find((pm) => {
      const mapPixelX = pm.x * 16;
      const mapPixelY = pm.y * 16;
      const mapPixelW = pm.map.width * 16;
      const mapPixelH = pm.map.height * 16;

      return (
        playerX >= mapPixelX &&
        playerX < mapPixelX + mapPixelW &&
        playerY >= mapPixelY &&
        playerY < mapPixelY + mapPixelH
      );
    });
  }

  public getMetatileBehavior(
    placedMap: PlacedMap,
    globalGridX: number,
    globalGridY: number,
  ): number {
    const gridX = globalGridX - placedMap.x;
    const gridY = globalGridY - placedMap.y;
    const metatileId = placedMap.map.layout[gridY][gridX].id;

    const metatileDef = Renderer.getMetatileDef(placedMap.map, metatileId);

    return metatileDef.behavior;
  }

  public async updateNeighborCache() {
    if (!this.currentWorld) return;

    const centerEntry = this.currentWorld.maps.find(
      (pm) => pm.map.definition.id === this.currentCenterId,
    );

    if (!centerEntry || !centerEntry.map.definition.connections) return;

    console.log(
      `[Cache] Initiating background pre-loading of the neighbors of ${this.currentCenterId}...`,
    );

    for (const conn of centerEntry.map.definition.connections) {
      const neighborId = conn.map;

      try {
        const neighborCluster = await assetLoader.loadWorldCluster(
          neighborId,
          this.renderer,
        );

        neighborCluster.maps.forEach((placedMap) => {
          if (!placedMap.map.prerenderedCanvas) {
            this.renderer
              .prerenderMapAsync(placedMap.map)
              ?.catch(console.error);
          }
        });
      } catch (error) {
        console.warn(
          `[Cache] Failed to pre-load neighbor ${neighborId}:`,
          error,
        );
      }
    }
  }

  public async loadMapData(destMapId: string) {
    const newCluster = await assetLoader.loadWorldCluster(destMapId, this.renderer);
    this.currentWorld = newCluster;
    this.currentCenterId = destMapId;

    const destPlacedMap = newCluster.maps.find(
      (pm) => pm.map.definition.id === destMapId,
    );

    if (!destPlacedMap) {
      console.error(`Destination map ${destMapId} not found in loaded cluster`);
    }

    return { newCluster, destPlacedMap };
  }

  static async getDisplayNameForMap(placedMap: PlacedMap): Promise<string> {
    const regionSectionId = placedMap.map.definition.region_map_section;

    if (!regionSectionId) {
      console.warn(`Map ${placedMap.map.definition.id} does not have a region map section defined.`);
      return placedMap.map.definition.name;
    }

    const sectionsFile = await assetLoader.loadJSON("data/region_map/region_map_sections.json") as any;

    if (!sectionsFile) {
      console.warn(`Failed to load region map sections data.`);
      return placedMap.map.definition.name;
    }

    const section = sectionsFile.map_sections.find((s: any) => s.id === regionSectionId);
    return section ? section.name : placedMap.map.definition.name;
  }
}
