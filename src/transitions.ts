import {
  WarpEvent,
  VisualEffectConfig,
  PlacedMap,
  StairDirection,
  WorldCluster,
} from "../types";
import { AudioManager } from "./audio-manager";
import { Camera } from "./camera";
import { DOOR_ANIM_MAP, TILE_SIZE } from "./constants";
import { EffectManager } from "./effects";
import EntityManager from "./entity-manager";
import { MapManager } from "./map";
import { Player } from "./player";
import { Renderer } from "./renderer";
import ScriptRunner from "./script-runner";
import { UIManager } from "./ui-manager";

export class TransitionManager {
  private isTransitioning: boolean = false;
  private isControlLocked: boolean = false;
  private audioManager: AudioManager = AudioManager.getInstance();
  private previousRegion: string | null = null;

  constructor(
    private renderer: Renderer,
    private effectManager: EffectManager,
    private player: Player,
    private camera: Camera,
    private mapManager: MapManager,
    private entityManager: EntityManager,
    private scriptRunner: ScriptRunner,
    private uiManager: UIManager,
  ) {}

  public async startDoorTransition(
    gridX: number,
    gridY: number,
    warpEvent: WarpEvent,
    doorInitialConfig: VisualEffectConfig,
  ) {
    const doorConfig = {
      ...this.effectManager.BASE_DOOR_CONFIG,
      ...doorInitialConfig,
    };
    if (this.isTransitioning || this.isControlLocked) return;
    this.isTransitioning = true;
    this.isControlLocked = true;

    const doorPixelX = gridX * TILE_SIZE;
    const doorPixelY = gridY * TILE_SIZE;

    this.audioManager.playSFX(doorConfig.soundEffectKey!);
    this.effectManager.spawnDoorOpenEffect(doorPixelX, doorPixelY, doorConfig);
    const isDelayDefined =
      doorConfig.totalFrames && doorConfig.durationPerFrameMs;

    if (!isDelayDefined) {
      console.warn(
        `[Transition] Door config for ${warpEvent.dest_map} is missing frame or duration info, using fallback delay`,
      );
    }

    const doorDelay = isDelayDefined
      ? doorConfig.totalFrames! * doorConfig.durationPerFrameMs!
      : 400;

    await this.delay(doorDelay);

    this.player.forceMove("up");
    await this.delay(300);

    this.player.isVisible = false;

    this.effectManager.clearEffects();
    this.effectManager.spawnDoorCloseEffect(doorPixelX, doorPixelY, doorConfig);
    await this.delay(doorDelay);

    await this.renderer.fadeOut(400);

    const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);

    if (!destPlacedMap || !newCluster) {
      console.error(
        `Destination map ${warpEvent.dest_map} not found in loaded cluster`,
      );
      return;
    }

    const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
    const targetWarp =
      destPlacedMap.map.definition.warp_events[targetWarpIndex];

    if (!targetWarp) {
      console.error(
        `Target warp ${warpEvent.dest_warp_id} not found in destination map ${warpEvent.dest_map}`,
      );
      return;
    }

    const spawnGridX = targetWarp.x + destPlacedMap.x;
    const spawnGridY = targetWarp.y + destPlacedMap.y;

    this.player.x = spawnGridX * TILE_SIZE;
    this.player.y = spawnGridY * TILE_SIZE;

    this.camera.follow(this.player.x + 8, this.player.y + 8);
    await this.setupMapState(newCluster, destPlacedMap);

    this.player.isVisible = true;
    await this.renderer.fadeIn(400);

    this.isControlLocked = false;
    this.isTransitioning = false;
    this.effectManager.clearEffects();
  }

  public async startExitTransition(warpEvent: WarpEvent) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.setLocked();

    this.audioManager.playSFX("exit_building");
    await this.renderer.fadeOut(400);

    const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);

    if (!destPlacedMap || !newCluster) {
      this.setUnlocked();
      return;
    }
    
    await this.setupMapState(newCluster, destPlacedMap);

    const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
    const targetWarp =
      destPlacedMap.map.definition.warp_events[targetWarpIndex];

    if (!targetWarp) {
      console.error(
        `Target warp ${warpEvent.dest_warp_id} not found in destination map ${warpEvent.dest_map}`,
      );
      this.setUnlocked();
      return;
    }

    const spawnGridX = targetWarp.x + destPlacedMap.x;
    const spawnGridY = targetWarp.y + destPlacedMap.y;

    this.player.x = spawnGridX * TILE_SIZE;
    this.player.y = spawnGridY * TILE_SIZE;
    this.player.isVisible = false;
    this.camera.follow(this.player.x + 8, this.player.y + 8);

    const destMetatileId =
      destPlacedMap.map.layout[targetWarp.y][targetWarp.x].id;

    let doorConfig = undefined;
    const rawDoorConfig = DOOR_ANIM_MAP[destMetatileId];

    // Se exister, entao a saida é por uma porta, e devemos usar a animacao de porta.
    if (rawDoorConfig) {
      doorConfig = {
        ...this.effectManager.BASE_DOOR_CONFIG,
        ...rawDoorConfig,
      };
    }

    await this.renderer.fadeIn(400);

    const doorPixelX = spawnGridX * TILE_SIZE;
    const doorPixelY = spawnGridY * TILE_SIZE;

    if (doorConfig) {
      this.audioManager.playSFX(doorConfig.soundEffectKey!);
      this.effectManager.spawnDoorOpenEffect(
        doorPixelX,
        doorPixelY,
        doorConfig,
      );

      const doorDelay =
        doorConfig.totalFrames! * doorConfig.durationPerFrameMs! || 400;

      await this.delay(doorDelay);
    }

    this.player.isVisible = true;
    this.player.forceMove("down");
    await this.delay(300);

    if (doorConfig) {
      this.effectManager.clearEffects();
      this.effectManager.spawnDoorCloseEffect(
        doorPixelX,
        doorPixelY,
        doorConfig,
      );

      const doorDelay =
        doorConfig.totalFrames! * doorConfig.durationPerFrameMs! || 400;

      await this.delay(doorDelay);
    }

    this.effectManager.clearEffects();
    this.setUnlocked();
  }

  public async startStairTransition(
    warpEvent: WarpEvent,
    stairDir: StairDirection,
  ) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.setLocked();

    try {
      this.audioManager.playSFX("exit_building");
      await Promise.all([
        this.renderer.fadeOut(400),
        this.player.forceStairMove(stairDir, "entering", 600),
      ]);

      const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);
      
      if (!destPlacedMap || !newCluster) {
        console.error(
          `Destination map ${warpEvent.dest_map} not found in loaded cluster`,
        );
        this.setUnlocked();
        return;
      }
      await this.setupMapState(newCluster, destPlacedMap);

      const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
      const targetWarp =
        destPlacedMap.map.definition.warp_events[targetWarpIndex];

      if (!targetWarp)
        throw new Error(
          `Warp de destino ${warpEvent.dest_warp_id} não encontrado!`,
        );

      const spawnGridX = targetWarp.x + destPlacedMap.x;
      const spawnGridY = targetWarp.y + destPlacedMap.y;

      const spawnOffsetX = stairDir.includes("right") ? -TILE_SIZE : TILE_SIZE;
      const spawnOffsetY = stairDir.includes("up") ? 8 : -8;

      this.player.x = spawnGridX * TILE_SIZE + spawnOffsetX;
      this.player.y = spawnGridY * TILE_SIZE + spawnOffsetY;

      this.camera.follow(this.player.x + 8, this.player.y + 8);
      
      await Promise.all([
        this.renderer.fadeIn(400),
        this.player.forceStairMove(stairDir, "exiting", 400),
      ]);


    } catch (error) {
      console.error("Erro durante transição de escada:", error);
      await this.renderer.fadeIn(200); // Garante que a tela volte a ser visível mesmo se algo der errado
    } finally {
      this.setUnlocked();
    }
  }

  public async animatePlayerOnStairs(
    stairDir: StairDirection,
    durationMs: number,
    distancePixels: number,
  ) {
    return new Promise<void>((resolve) => {
      // Salva a posição exata de onde o boneco começou
      const startX = this.player.x;
      const startY = this.player.y;

      // Define se a distância é positiva ou negativa baseado na direção
      const moveX = stairDir.includes("right")
        ? distancePixels
        : -distancePixels;
      const moveY = stairDir.includes("up") ? -distancePixels : distancePixels;

      this.player.isMoving = true;

      let startTimestamp: number | null = null;

      const animate = (timestamp: number) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const elapsed = timestamp - startTimestamp;

        // Vai de 0 a 1 (0% a 100% da animação)
        const progress = Math.min(elapsed / durationMs, 1);

        // Calcula a posição exata baseada na porcentagem do tempo (Pixel Perfect)
        this.player.x = startX + moveX * progress;
        this.player.y = startY + moveY * progress;

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve(); // Finaliza a promise com segurança
        }
      };

      requestAnimationFrame(animate);
    });
  }

  public async checkMapTransition() {
    if (this.isTransitioning || !this.mapManager.currentWorld) return;

    const activeMap = this.mapManager.getCurrentPlayerMap();

    if (
      activeMap &&
      activeMap.map.definition.id !== this.mapManager.currentCenterId
    ) {
      console.log(`[Game] Transitioning to map ${activeMap.map.definition.id}`);
      await this.handleMapSwitch(activeMap.map.definition.id, activeMap);
    }
  }

  public async handleMapSwitch(newCenterId: string, newMapPlaced: PlacedMap) {
    console.log("HANDLE MAP SWITCH");
    const timestamp = Date.now();
    this.isTransitioning = true;

    try {
      const oldMapOriginX = newMapPlaced.x * TILE_SIZE;
      const oldMapOriginY = newMapPlaced.y * TILE_SIZE;

      const { destPlacedMap: nextMapEntry, newCluster } = await this.mapManager.loadMapData(newCenterId);

      if (!nextMapEntry || !newCluster) {
        console.error(
          `New center map ${newCenterId} not found in loaded world cluster`,
        );
        this.isTransitioning = false;
        return;
      }

      const newMapOriginX = nextMapEntry.x * TILE_SIZE;
      const newMapOriginY = nextMapEntry.y * TILE_SIZE;

      const worldShiftX = newMapOriginX - oldMapOriginX;
      const worldShiftY = newMapOriginY - oldMapOriginY;

      this.entityManager.shiftAllEntities(worldShiftX, worldShiftY);

      this.camera.follow(this.player.x + 8, this.player.y + 8);
      await this.setupMapState(newCluster, nextMapEntry);

      this.mapManager.updateNeighborCache();
    } catch (error) {
      console.error("Failed to switch maps:", error);
    } finally {
      this.isTransitioning = false;
      const now = Date.now();
      console.log("DEMOROU", (now - timestamp) / 1000, "SEGUNDOS.");
    }
  }

  private async setupMapState(
    newCluster: WorldCluster,
    destPlacedMap: PlacedMap,
  ) {
    console.log("🚀 ~ TransitionManager ~ setupMapState ~ newCluster:", newCluster)

    this.camera.setMapSize(newCluster.width * TILE_SIZE, newCluster.height * TILE_SIZE);
    this.camera.follow(this.player.x + 8, this.player.y + 8);

    if (!destPlacedMap.map.prerenderedCanvas) {
      console.log(`[Transition] Aguardando prerenderização do mapa ${destPlacedMap.map.definition.id}...`);
      await this.renderer.prerenderMapAsync(destPlacedMap.map);
    } 

    this.renderer.setWorld(newCluster, 0, this.camera);
    this.mapManager.updateNeighborCache();

    await this.entityManager.syncClusterEntities(newCluster);
    
    if (destPlacedMap.map.definition.music) {
      this.audioManager.switchBGM(destPlacedMap.map.definition.music);
    } else {
      this.audioManager.stopBGM();
    }
    

    const mapName = destPlacedMap.map.definition.name;
    if (mapName) {
      await this.setupMapSignpost(destPlacedMap);
      const transitionScript = `${mapName}_OnTransition`;
      try {
        await this.scriptRunner.executeScript(transitionScript, destPlacedMap);
      } catch (error) {
        console.warn(
          `[Transition] Failed to execute transition script ${transitionScript}:`,
          error,
        );
      }
    }
  }

  private async setupMapSignpost(placedMap: PlacedMap) {
    const regionId = placedMap.map.definition.region_map_section;
    const mapType = placedMap.map.definition.map_type;
    
    if (mapType === "MAP_TYPE_INDOOR" || mapType === "MAP_TYPE_NONE") {
      return; // Não mostra o letreiro para mapas indoor
    }

    const displayName = await MapManager.getDisplayNameForMap(placedMap);
    this.uiManager.showMapSignpost(displayName);
  }

  public get isLocked() {
    return this.isControlLocked;
  }

  public setUnlocked() {
    this.isTransitioning = false;
    this.isControlLocked = false;
    this.entityManager.unfreeze();
  }

  public setLocked() {
    this.isTransitioning = true;
    this.isControlLocked = true;
    this.entityManager.freeze();
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
