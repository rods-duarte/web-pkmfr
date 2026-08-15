import {
  Direction,
  PlacedMap,
  TerrainOverlay,
  WarpArrow,
  WarpEvent,
} from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { GameAction, InputHandler } from "./input";
import { Player } from "./player";
import { Renderer } from "./renderer";
import {
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  MB_TALL_GRASS,
  DOOR_ANIM_MAP,
} from "./constants";
import { EffectManager } from "./effects";
import { Physics } from "./physics";
import { MapManager } from "./map";
import { TransitionManager } from "./transitions";
import { DialogueManager } from "./dialogue-manager";
import EntityManager from "./entity-manager";
import ScriptRunner from "./script-runner";
import { UIManager } from "./ui-manager";
import { SaveManager } from "./save-manager";
import { MenuManager, StartMenu } from "./menu-manager";
import { AudioManager } from "./audio-manager";

export class Game {
  private renderer!: Renderer;
  private input!: InputHandler;
  private camera!: Camera;
  private player!: Player;
  private mapManager!: MapManager;
  private uiManager!: UIManager;
  private transitionManager!: TransitionManager;
  private menuManager!: MenuManager;
  private dialogueManager!: DialogueManager;
  private entityManager!: EntityManager;
  private scriptRunner!: ScriptRunner;
  private saveManager!: SaveManager;
  private audioManager!: AudioManager;
  private lastUpdateTime = 0;

  effectManager = new EffectManager();

  private constructor() {}

  public static async createInstance(): Promise<Game> {
    const game = new Game();
    game.audioManager = AudioManager.getInstance();
    game.uiManager = new UIManager();
    game.saveManager = await SaveManager.initialize();
    game.input = new InputHandler();
    game.camera = new Camera(SCREEN_WIDTH, SCREEN_HEIGHT);
    game.player = new Player(game.input, game.saveManager);
    game.dialogueManager = new DialogueManager(game.input);
    game.menuManager = new MenuManager();
    game.entityManager = new EntityManager(
      assetLoader,
      game.player,
      game.saveManager,
    );
    game.renderer = new Renderer(
      "game-canvas",
      SCREEN_WIDTH,
      SCREEN_HEIGHT,
      game.entityManager,
    );
    game.mapManager = new MapManager(game.renderer, game.player);
    game.scriptRunner = new ScriptRunner(
      assetLoader,
      game.entityManager,
      game.dialogueManager,
      game.effectManager,
      game.saveManager,
    );
    game.transitionManager = new TransitionManager(
      game.renderer,
      game.effectManager,
      game.player,
      game.camera,
      game.mapManager,
      game.entityManager,
      game.scriptRunner,
      game.uiManager,
    );
    game.player.onStepComplete = (gridX, gridY) => {
      game.onPlayerStep(gridX, gridY);
    };
    game.player.onBump = (targetGridX, targetGridY, direction) => {
      game.handlePlayerBump(targetGridX, targetGridY, direction);
    };

    return game;
  }

  public async start() {
    await this.scriptRunner.executeScript("EventScript_ResetAllMapFlags");
    try {
      // Carregamento inicial do mapa
      this.mapManager.currentCenterId = "MAP_PALLET_TOWN";
      this.mapManager.currentWorld = await assetLoader.loadWorldCluster(
        this.mapManager.currentCenterId,
        this.renderer,
      );

      await this.player.loadSpritesheets(assetLoader);
      await this.renderer.loadAnimations(assetLoader);
      await this.preloadGlobalAssets();

      const mapW = this.mapManager.currentWorld.width * 16;
      const mapH = this.mapManager.currentWorld.height * 16;

      this.camera.setMapSize(mapW, mapH);
      this.renderer.setWorld(this.mapManager.currentWorld, 0);

      const centerMapPixelX = Math.round(
        this.mapManager.currentWorld.globalOffsetX * 16,
      );
      const centerMapPixelY = Math.round(
        this.mapManager.currentWorld.globalOffsetY * 16,
      );
      const playerLocalX = 10 * 16;
      const playerLocalY = 10 * 16;
      this.player.x = centerMapPixelX + playerLocalX;
      this.player.y = centerMapPixelY + playerLocalY;
      this.camera.follow(this.player.x + 8, this.player.y + 8);

      if (this.mapManager.getCurrentPlayerMap()?.map.definition.object_events) {
        console.log(
          "🚀 ~ Game ~ start ~ this.mapManager.getCurrentPlayerMap()!.map.definition.object_events:",
          this.mapManager.getCurrentPlayerMap()!.map.definition.object_events,
        );
        await this.entityManager.syncClusterEntities(
          this.mapManager.currentWorld,
        );
      }

      this.mapManager.updateNeighborCache();
      const currentMap = this.mapManager.getCurrentPlayerMap();
      this.audioManager.playBGM(currentMap?.map.definition.music || "");
      const mapName = currentMap?.map.definition.name;
      if (mapName) {
        const transitionScript = `${mapName}_OnTransition`;
        try {
          await this.scriptRunner.executeScript(transitionScript, currentMap);
        } catch (error) {
          console.warn(
            `[Transition] Failed to execute transition script ${transitionScript}:`,
            error,
          );
        }
      }

      console.log("Game initialized successfully");
      requestAnimationFrame((timestamp) => this.loop(timestamp));
    } catch (error) {
      console.error("Game failed to start:", error);
    }
  }

  public onPlayerStep(globalGridX: number, globalGridY: number) {
    const placedMap = this.mapManager.getMapAtGrid(globalGridX, globalGridY);
    if (!placedMap) return;

    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      globalGridX,
      globalGridY,
    );

    const pixelX = globalGridX * 16;
    const pixelY = globalGridY * 16;
    this.player.isInTallGrass = behaviorId === MB_TALL_GRASS;
    this.effectManager.spawnStepEffect(behaviorId, pixelX, pixelY);
  }

  private loop(timestamp: number) {
    let delta = timestamp - this.lastUpdateTime;
    this.lastUpdateTime = timestamp;

    if (delta > 32) {
      delta = 32; // Cap delta to avoid big jumps (e.g. when debugging or if the tab was inactive)
    }

    this.effectManager.update(delta);
    this.update(delta);
    this.draw();

    requestAnimationFrame((ts) => this.loop(ts));
  }

  private update(delta: number) {
    // always update global animations
    this.renderer.updateAnimations(delta);

    if (this.dialogueManager.isActive) {
      if (this.input.isActionJustPressed(GameAction.START)) {
        if (this.dialogueManager.dialogueType === "signpost") {
          this.dialogueManager.abortDialogue();
          this.menuManager.push(new StartMenu(this.menuManager, this.input, this.uiManager, this.saveManager));
          return;
        }
      }
      const shouldLockGame = this.processDialogue(delta);

      if (shouldLockGame) return;
      
    }

    if (!this.menuManager.isOpen) {
      // if start menu button is pressed, toggle the menu and skip the rest of the update logic
      if (this.input.isActionJustPressed(GameAction.START) && !this.player.isMoving) {
        this.menuManager.push(new StartMenu(this.menuManager, this.input, this.uiManager, this.saveManager));
        return;
      }
    } else {
      this.menuManager.update(delta);
      return; // if menu is open, skip the rest of the game update logic
    }

    // updates player movement and checks for step events
    this.processPlayerLogic(delta);

    // updates entities, camera, etc
    if (this.mapManager.currentWorld) {
      const mapW = this.mapManager.currentWorld.width * 16;
      const mapH = this.mapManager.currentWorld.height * 16;
      this.camera.setMapSize(mapW, mapH);
      this.entityManager.update(delta, this.mapManager.currentWorld);
    }
    this.transitionManager.checkMapTransition().catch(console.error);
    this.camera.follow(this.player.x + 8, this.player.y + 8);
  }

  private processDialogue(delta: number): boolean {
    if (!this.dialogueManager.isActive) return false;

    this.dialogueManager.update(delta);

    // If dialogue is 'speech', we want to skip the rest of the game logic but still render the dialogue box and effects
    // If dialogue is 'sign', we want to allow player movement and other game logic to continue while showing the dialogue box
    return this.dialogueManager.dialogueType === "speech";
  }

  private processPlayerLogic(delta: number) {
    // If we're in the middle of a transition or the player is currently moving, 
    // we want to continue updating the player's position until 
    // they finish their movement/transition before allowing new input or actions
    if (this.transitionManager.isLocked || this.player.isMoving) {
      this.player.continueMove(delta);
      return;
    }

    // If the player is not currently moving, we want to check for input and handle interactions
    const interactedEvent = this.player.tryInteract(this.entityManager, this.scriptRunner, this.mapManager);

    // If the sign is open, but the player is not looking at it anymore, we want to close the dialogue box
    if (!interactedEvent && this.dialogueManager.isActive && this.dialogueManager.dialogueType === "signpost") {
      this.dialogueManager.abortDialogue();
    }

    const isLockedBySpeech = this.dialogueManager.isActive && this.dialogueManager.dialogueType === "speech";

    // Only allow player input and movement if we're not in a transition and not locked by a speech dialogue
    if (!isLockedBySpeech && this.mapManager.currentWorld) {
      this.player.handlePlayerInputAndMove(this.mapManager.currentWorld, this.entityManager, this.mapManager);
    }
  }

  private draw() {
    const [playerGridX, playerGridY] = [
      Math.round(this.player.x / 16),
      Math.round(this.player.y / 16),
    ];
    const placedMap = this.mapManager.getMapAtGrid(playerGridX, playerGridY);
    let activeOverlay: TerrainOverlay | null = null;
    let activeWarpArrow: WarpArrow | null = null;
    if (placedMap) {
      const behaviorId = this.mapManager.getMetatileBehavior(
        placedMap,
        playerGridX,
        playerGridY,
      );
      if (behaviorId) {
        const overlaySpriteKey =
          this.effectManager.behaviorToEffect[behaviorId]?.id;

        if (overlaySpriteKey) {
          activeOverlay = {
            id: overlaySpriteKey,
            x: playerGridX * 16,
            y: playerGridY * 16,
          };
        }

        const expectedExitDir = Physics.getArrowWarpDirection(behaviorId);

        if (expectedExitDir && expectedExitDir === this.player.facingDir) {
          let arrowGridX = playerGridX;
          let arrowGridY = playerGridY;

          switch (expectedExitDir) {
            case "up":
              arrowGridY -= 1;
              break;
            case "down":
              arrowGridY += 1;
              break;
            case "left":
              arrowGridX -= 1;
              break;
            case "right":
              arrowGridX += 1;
              break;
          }

          activeWarpArrow = {
            dir: expectedExitDir,
            x: arrowGridX * 16,
            y: arrowGridY * 16,
          };
        }
      }
    }

    this.renderer.render(
      this.camera,
      this.player,
      this.effectManager,
      activeOverlay,
      activeWarpArrow,
    );
  }

  private async preloadGlobalAssets() {
    console.log("[AssetLoader] Pre-loading global assets...");
    await assetLoader.preloadSprite(
      "grass_rustle",
      "./graphics/field_effects/pics/tall_grass.png",
    );

    await assetLoader.preloadSprite(
      "arrow",
      "./graphics/field_effects/pics/arrow.png",
    );

    await assetLoader.preloadSprite(
      "ground_impact_dust_brown",
      "./graphics/field_effects/pics/ground_impact_dust_brown.png",
    );

    await assetLoader.preloadSprite(
      "shadow_medium",
      "./graphics/field_effects/pics/shadow_medium.png",
    );

    await assetLoader.preloadSprite(
      "emoticons",
      "./graphics/misc/emoticons.png",
    );

    await assetLoader.loadJSON("data/region_map/region_map_sections.json");

    const doorPreloadPromises = [];

    const uniqueDoors = new Set<string>();

    for (const key in DOOR_ANIM_MAP) {
      const config = DOOR_ANIM_MAP[key];
      if (config.id && !uniqueDoors.has(config.id)) {
        uniqueDoors.add(config.id);
        doorPreloadPromises.push(
          assetLoader.preloadSprite(
            config.id,
            `./graphics/door_anims/${config.id}.png`,
          ),
        );
      }
    }

    await Promise.all(doorPreloadPromises);
    console.log("[AssetLoader] Global assets pre-loaded.");

    // Preload sound effects
    await this.audioManager.preloadAllSFX([
      { key: "cursor_move", path: "./sound/SE/Tile Game cursor.ogg"},
      { key: "menu_open", path: "./sound/SE/GUI menu open.ogg"},
      { key: "player_jump", path: "./sound/SE/player_jump.wav"},
      { key: "player_bump", path: "./sound/SE/Player bump.ogg"},
      { key: "door_open", path: "./sound/SE/door_open.wav"},
      { key: "exit_building", path: "./sound/SE/exit_building.wav"},
      { key: "bag_cursor", path: "./sound/SE/bag_cursor.wav" },
      { key: "bag_pocket", path: "./sound/SE/bag_pocket.wav" }
    ])
  }

  private async handlePlayerBump(
    targetGridX: number,
    targetGridY: number,
    direction: Direction,
  ) {
    console.log(
      `[Player] Bumped into (${targetGridX}, ${targetGridY}) facing ${direction}`,
    );

    const currentGridX = Math.round(this.player.x / 16);
    const currentGridY = Math.round(this.player.y / 16);

    if (await this.checkCurrentTileBump(currentGridX, currentGridY, direction))
      return;

    if (await this.checkTargetTileBump(targetGridX, targetGridY, direction))
      return;

    const placedMap = this.mapManager.getMapAtGrid(currentGridX, currentGridY);

    if (placedMap) {
      const currentBehaviorId = this.mapManager.getMetatileBehavior(
        placedMap,
        currentGridX,
        currentGridY,
      );
      const expectedExitDir = Physics.getArrowWarpDirection(currentBehaviorId);

      if (expectedExitDir && expectedExitDir === direction) {
        const localX = currentGridX - placedMap.x;
        const localY = currentGridY - placedMap.y;
        const exitWarpEvent = placedMap.map.definition.warp_events.find(
          (we) => we.x === localX && we.y === localY,
        );

        if (exitWarpEvent) {
          await this.transitionManager
            .startExitTransition(exitWarpEvent)
            .catch((error) => this.handleTransitionError(error));
          return;
        }
      }
    }

    const targetPlacedMap = this.mapManager.getMapAtGrid(
      targetGridX,
      targetGridY,
    );
    if (!targetPlacedMap) return;

    const targetBehaviorId = this.mapManager.getMetatileBehavior(
      targetPlacedMap,
      targetGridX,
      targetGridY,
    );
    let currentBehaviorId = null;
    if (placedMap) {
      currentBehaviorId = this.mapManager.getMetatileBehavior(
        placedMap,
        currentGridX,
        currentGridY,
      );
    }
    // bump na escada
    const stairDir = Physics.getStairWarpDirection(currentBehaviorId!);
    if (stairDir && placedMap) {
      const isHittingStairs =
        (stairDir.includes("right") && direction === "right") ||
        (stairDir.includes("left") && direction === "left");

      if (isHittingStairs) {
        const localX = currentGridX - placedMap.x;
        const localY = currentGridY - placedMap.y;
        const stairWarpEvent = placedMap.map.definition.warp_events?.find(
          (we) => we.x === localX && we.y === localY,
        );

        if (stairWarpEvent) {
          await this.transitionManager
            .startStairTransition(stairWarpEvent, stairDir)
            .catch((error) => this.handleTransitionError(error));
        }
        return;
      }
    }

    // bump na porta
    if (Physics.isDoorWarp(targetBehaviorId) && direction === "up") {
      const targetLocalX = targetGridX - targetPlacedMap.x;
      const targetLocalY = targetGridY - targetPlacedMap.y;
      const enterWarpEvent = targetPlacedMap.map.definition.warp_events?.find(
        (we) => we.x === targetLocalX && we.y === targetLocalY,
      );

      if (enterWarpEvent) {
        const metatileId =
          targetPlacedMap.map.layout[targetLocalY][targetLocalX].id;
        const doorConfig = DOOR_ANIM_MAP[metatileId];

        await this.transitionManager
          .startDoorTransition(
            targetGridX,
            targetGridY,
            enterWarpEvent,
            doorConfig,
          )
          .catch((error) => this.handleTransitionError(error));
      }
    }
  }

  private async checkCurrentTileBump(
    gridX: number,
    gridY: number,
    direction: Direction,
  ): Promise<boolean> {
    const placedMap = this.mapManager.getMapAtGrid(gridX, gridY);
    if (!placedMap) return false;

    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      gridX,
      gridY,
    );

    // Warp de saidas
    const expectedExitDir = Physics.getArrowWarpDirection(behaviorId);
    if (expectedExitDir && expectedExitDir === direction) {
      const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
      if (warpEvent) {
        await this.transitionManager
          .startExitTransition(warpEvent)
          .catch((error) => this.handleTransitionError(error));
        return true;
      }
    }

    // Escadas
    const stairDir = Physics.getStairWarpDirection(behaviorId);
    if (stairDir) {
      const isHittingStairs =
        (stairDir.includes("right") && direction === "right") ||
        (stairDir.includes("left") && direction === "left");

      if (isHittingStairs) {
        const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
        if (warpEvent) {
          await this.transitionManager
            .startStairTransition(warpEvent, stairDir)
            .catch((error) => this.handleTransitionError(error));
          return true;
        }
      }
    }

    return false;
  }

  private async checkTargetTileBump(
    gridX: number,
    gridY: number,
    direction: Direction,
  ): Promise<boolean> {
    const placedMap = this.mapManager.getMapAtGrid(gridX, gridY);
    if (!placedMap) return false;

    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      gridX,
      gridY,
    );

    // Portas
    if (Physics.isDoorWarp(behaviorId) && direction === "up") {
      const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
      if (warpEvent) {
        const localX = gridX - placedMap.x;
        const localY = gridY - placedMap.y;
        const metatileId = placedMap.map.layout[localY][localX].id;
        const doorConfig = DOOR_ANIM_MAP[metatileId];

        await this.transitionManager
          .startDoorTransition(gridX, gridY, warpEvent, doorConfig)
          .catch((error) => this.handleTransitionError(error));
        return true;
      }
    }

    // Pulos
    if (Physics.isLedge(behaviorId, direction)) {
      this.transitionManager.setLocked();

      try {
        await this.player.forceJump(direction, 500);
        this.effectManager.spawnJumpDustEffect(this.player.x, this.player.y);
      } catch (error) {
        console.error("Jump error:", error);
      } finally {
        this.transitionManager.setUnlocked();
      }

      return true;
    }

    return false;
  }

  private getWarpEventAt(
    placedMap: PlacedMap,
    globalGridX: number,
    globalGridY: number,
  ): WarpEvent | null {
    const localX = globalGridX - placedMap.x;
    const localY = globalGridY - placedMap.y;
    return (
      placedMap.map.definition.warp_events?.find(
        (we) => we.x === localX && we.y === localY,
      ) || null
    );
  }

  private handleTransitionError(error: any) {
    console.error("Transition error:", error);
    this.transitionManager.setUnlocked();
  }
}
