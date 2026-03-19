import {
  WarpEvent,
  VisualEffectConfig,
  PlacedMap,
  StairDirection,
} from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { DOOR_ANIM_MAP } from "./constants";
import { EffectManager } from "./effects";
import { MapManager } from "./map";
import { Player } from "./player";
import { Renderer } from "./renderer";

export class TransitionManager {
  private isTransitioning: boolean = false;
  private isControlLocked: boolean = false;

  constructor(
    private renderer: Renderer,
    private effectManager: EffectManager,
    private player: Player,
    private camera: Camera,
    private mapManager: MapManager,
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

    const doorPixelX = gridX * 16;
    const doorPixelY = gridY * 16;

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

    const newCluster = await assetLoader.loadWorldCluster(
      warpEvent.dest_map,
      this.renderer,
    );
    this.mapManager.currentWorld = newCluster;
    this.mapManager.currentCenterId = warpEvent.dest_map;

    this.renderer.setWorld(newCluster, 0);
    const destPlacedMap = newCluster.maps.find(
      (m) => m.map.definition.id === warpEvent.dest_map,
    );

    if (!destPlacedMap) {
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

    this.player.x = spawnGridX * 16;
    this.player.y = spawnGridY * 16;

    this.camera.setMapSize(newCluster.width * 16, newCluster.height * 16);
    this.camera.follow(this.player.x + 8, this.player.y + 8);

    this.player.isVisible = true;
    await this.renderer.fadeIn(400);

    this.isControlLocked = false;
    this.isTransitioning = false;
    this.effectManager.clearEffects();
  }

  public async startExitTransition(warpEvent: WarpEvent) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.isTransitioning = true;
    this.isControlLocked = true;

    await this.renderer.fadeOut(400);

    const newCluster = await assetLoader.loadWorldCluster(
      warpEvent.dest_map,
      this.renderer,
    );
    this.mapManager.currentWorld = newCluster;
    this.mapManager.currentCenterId = warpEvent.dest_map;

    this.renderer.setWorld(newCluster, 0, this.camera);

    const destPlacedMap = newCluster.maps.find(
      (pm) => pm.map.definition.id === warpEvent.dest_map,
    );

    if (!destPlacedMap) {
      console.error(
        `Destination map ${warpEvent.dest_map} not found in loaded cluster`,
      );
      this.isTransitioning = false;
      this.isControlLocked = false;
      return;
    }

    const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
    const targetWarp =
      destPlacedMap.map.definition.warp_events[targetWarpIndex];

    if (!targetWarp) {
      console.error(
        `Target warp ${warpEvent.dest_warp_id} not found in destination map ${warpEvent.dest_map}`,
      );
      this.isTransitioning = false;
      this.isControlLocked = false;
      return;
    }

    const spawnGridX = targetWarp.x + destPlacedMap.x;
    const spawnGridY = targetWarp.y + destPlacedMap.y;

    this.player.x = spawnGridX * 16;
    this.player.y = spawnGridY * 16;
    this.player.isVisible = false;

    this.camera.setMapSize(newCluster.width * 16, newCluster.height * 16);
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

    const doorPixelX = spawnGridX * 16;
    const doorPixelY = spawnGridY * 16;

    if (doorConfig) {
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
    this.isControlLocked = false;
    this.isTransitioning = false;
  }

  public async startStairTransition(
    warpEvent: WarpEvent,
    stairDir: StairDirection,
  ) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.isTransitioning = true;
    this.isControlLocked = true;

    try {
        await Promise.all([
            this.renderer.fadeOut(400),
            this.player.forceStairMove(stairDir, 'entering', 600)
        ]);

        const newCluster = await assetLoader.loadWorldCluster(
          warpEvent.dest_map,
          this.renderer,
        );
        this.mapManager.currentWorld = newCluster;
        this.mapManager.currentCenterId = warpEvent.dest_map;
        this.renderer.setWorld(newCluster, 0);
    
        const destPlacedMap = newCluster.maps.find(
          (pm) => pm.map.definition.id === warpEvent.dest_map,
        );
        if (!destPlacedMap) return;
    
        const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
        const targetWarp =
          destPlacedMap.map.definition.warp_events[targetWarpIndex];
        
        if (!targetWarp) throw new Error(`Warp de destino ${warpEvent.dest_warp_id} não encontrado!`);
    
        const spawnGridX = targetWarp.x + destPlacedMap.x;
        const spawnGridY = targetWarp.y + destPlacedMap.y;
        
        const spawnOffsetX = stairDir.includes("right") ? -16 : 16;
        const spawnOffsetY = stairDir.includes("up") ? 8 : -8;
    
        this.player.x = spawnGridX * 16 + spawnOffsetX;
        this.player.y = spawnGridY * 16 + spawnOffsetY;
        
        this.camera.setMapSize(newCluster.width * 16, newCluster.height * 16);
        this.camera.follow(this.player.x + 8, this.player.y + 8);
    
        await Promise.all([
          this.renderer.fadeIn(400),
          this.player.forceStairMove(stairDir, 'exiting',400)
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
      const oldMapOriginX = newMapPlaced.x * 16;
      const oldMapOriginY = newMapPlaced.y * 16;

      const nextWorld = await assetLoader.loadWorldCluster(
        newCenterId,
        this.renderer,
      );

      const nextMapEntry = nextWorld.maps.find(
        (pm) => pm.map.definition.id === newCenterId,
      );

      if (!nextMapEntry) {
        console.error(
          `New center map ${newCenterId} not found in loaded world cluster`,
        );
        this.isTransitioning = false;
        return;
      }

      const newMapOriginX = nextMapEntry.x * 16;
      const newMapOriginY = nextMapEntry.y * 16;

      const worldShiftX = newMapOriginX - oldMapOriginX;
      const worldShiftY = newMapOriginY - oldMapOriginY;

      this.mapManager.currentCenterId = newCenterId;
      this.mapManager.currentWorld = nextWorld;

      this.player.x += worldShiftX;
      this.player.y += worldShiftY;

      this.camera.setMapSize(
        this.mapManager.currentWorld.width * 16,
        this.mapManager.currentWorld.height * 16,
      );
      this.camera.follow(this.player.x + 8, this.player.y + 8);

      this.renderer.setWorld(nextWorld, 0, this.camera);

      this.mapManager.updateNeighborCache();
    } catch (error) {
      console.error("Failed to switch maps:", error);
    } finally {
      this.isTransitioning = false;
      const now = Date.now();
      console.log("DEMOROU", (now - timestamp) / 1000, "SEGUNDOS.");
    }
  }

  public get isLocked() {
    return this.isControlLocked;
  }

  public setUnlocked() {
    this.isTransitioning = false;
    this.isControlLocked = false;
  }

  public setLocked() {
    this.isTransitioning = true;
    this.isControlLocked = true;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
