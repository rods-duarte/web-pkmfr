import {
  Direction,
  EntityState,
  MovementType,
  PlacedMap,
  StairDirection,
  WorldCluster,
} from "../types";
import { AssetLoader } from "./asset-loader";
import { AudioManager } from "./audio-manager";
import { RUN_SPEED, WALK_SPEED, TILE_SIZE } from "./constants";
import EntityManager from "./entity-manager";
import { Physics } from "./physics";
import { Renderer } from "./renderer";
import { CharAnimator } from "./sprite-animator";

export class Entity {
  id: string;
  x = 0;
  y = 0;
  z = 0;
  width = 16;
  height = 16;
  isMoving = false;
  isVisible = true;
  facingDir: Direction = "down";
  animator: CharAnimator;
  isInTallGrass = false;
  isAnimationOverride = false;
  flag: string | null = null; // Uso geral para scripts
  protected audioManager: AudioManager = AudioManager.getInstance();

  protected isRunning = false;
  protected moveDir: Direction | null = null;
  protected moveProgress = 0;
  protected isLockedRunning = false;

  protected defaultSpritesheet: HTMLImageElement | null = null;
  protected runningSpritesheet: HTMLImageElement | null = null;

  protected defaultSpritesheetPath: string;
  protected runningSpritesheetPath: string;

  constructor(
    id: string,
    defaultSpritesheetPath: string,
    runningSpritesheetPath: string = "",
    flag: string | null = null,
  ) {
    this.id = id;
    this.defaultSpritesheetPath = defaultSpritesheetPath;
    this.runningSpritesheetPath = runningSpritesheetPath;
    this.flag = flag;
    this.animator = new CharAnimator();
  }

  public async loadSpritesheets(assetLoader: AssetLoader) {
    if (this.defaultSpritesheetPath)
      this.defaultSpritesheet = await assetLoader.loadSpriteSheet(
        this.defaultSpritesheetPath,
      );
    if (this.runningSpritesheetPath)
      this.runningSpritesheet = await assetLoader.loadSpriteSheet(
        this.runningSpritesheetPath,
      );
  }

  public startMove(dir: Direction) {
    if (!dir) return;

    // if (!this.canMove(dir)) return;

    this.isMoving = true;
    this.moveDir = dir;
    this.facingDir = dir;
    this.moveProgress = 0;

    this.animator.onNewTile();
  }

  public tryStartMove(
    dir: Direction,
    isRunning: boolean,
    worldCluster: WorldCluster,
    entityManager: EntityManager,
  ): boolean {
    if (this.isMoving) return false;
    if (!dir) return false;

    if (this.facingDir !== dir) {
      this.facingDir = dir;
      this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);
    }

    let nextX = this.x;
    let nextY = this.y;

    if (dir === "up") nextY -= TILE_SIZE;
    if (dir === "down") nextY += TILE_SIZE;
    if (dir === "left") nextX -= TILE_SIZE;
    if (dir === "right") nextX += TILE_SIZE;

    if (this.canMoveInWorld(worldCluster, nextX, nextY) && !entityManager.getEntityAt(nextX, nextY)) {
      this.startMove(dir);
      return true; 
    }

    return false; 
  }

  public continueMove(dt: number, isRunning: boolean = false) {
    if (this.isAnimationOverride) return;

    this.isRunning = isRunning;

    const speed = isRunning ? RUN_SPEED : WALK_SPEED;
    let step = speed * dt;

    // IMPEDE O OVERSHOOT: Se o passo for passar do tamanho do tile, 
    // andamos apenas a diferença exata que falta para chegar nele.
    if (this.moveProgress + step >= TILE_SIZE) {
      step = TILE_SIZE - this.moveProgress;
      this.moveProgress = TILE_SIZE; // Crava o progresso no limite
    } else {
      this.moveProgress += step;
    }

    switch (this.moveDir) {
      case "up":
        this.y -= step;
        break;
      case "down":
        this.y += step;
        break;
      case "left":
        this.x -= step;
        break;
      case "right":
        this.x += step;
        break;
    }

    this.animator.update(
      this.isMoving,
      this.facingDir,
      isRunning ? "run" : "walk",
      this.moveProgress,
    );

    if (this.moveProgress >= TILE_SIZE) {
      this.finishMove(isRunning);
    }
  }

  protected finishMove(wasRunning: boolean = false) {
    this.isMoving = false;
    this.isRunning = false;
    this.moveDir = null;
    this.snapToGrid();
    this.animator.update(false, this.facingDir, wasRunning ? "run" : "walk", 0);
  }

  public getState(): EntityState | null {
    const spriteSheet = this.isRunning
      ? this.runningSpritesheet
      : this.defaultSpritesheet;
    const { sx, sy, flip } = this.animator.getFrame();

    if (!spriteSheet) return null;

    return {
      image: spriteSheet,
      sx,
      sy,
      x: Math.floor(this.x),
      y: Math.floor(this.y - 16 - this.z),
      width: 16,
      height: 32,
      flip,
      isVisible: this.isVisible,
    };
  }

  protected snapToGrid() {
    this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
    this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
  }

  public forceMove(dir: Direction) {
    this.moveDir = dir;
    this.facingDir = dir;
    this.isMoving = true;
    this.moveProgress = 0;
    this.animator.onNewTile();
  }

  public async forceStairMove(
    stairDir: StairDirection,
    variation: "entering" | "exiting" = "entering",
    duration: number = 400,
  ): Promise<void> {
    return new Promise((resolve) => {
      const startX = this.x;
      const startY = this.y;

      const moveX = stairDir.includes("right") ? TILE_SIZE : -TILE_SIZE;
      let moveY;
      if (variation === "entering") {
        moveY = stairDir.includes("down") ? TILE_SIZE / 4 : -TILE_SIZE / 2;
      } else {
        moveY = stairDir.includes("down") ? TILE_SIZE / 2 : -TILE_SIZE / 2;
      }

      this.facingDir = stairDir.includes("right") ? "right" : "left";
      this.isLockedRunning = false;
      this.isAnimationOverride = true;
      this.isMoving = true;

      const startTime = performance.now();

      const animate = (timestamp: number) => {
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);

        this.x = startX + moveX * progress;
        this.y = startY + moveY * progress;

        const walkCycle = [0, 1, 2, 1];
        const phase =
          Math.floor(progress * walkCycle.length) % walkCycle.length;
        this.animator.update(
          true,
          this.facingDir,
          "walk",
          phase * (TILE_SIZE / walkCycle.length),
        );

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          this.x = startX + moveX;
          this.y = startY + moveY;
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);

          resolve();
        }
      };

      requestAnimationFrame(animate);
    });
  }

  public async forceJump(
    dir: Direction,
    durationMs: number = 300,
  ): Promise<void> {
    return new Promise((resolve) => {
      const startX = this.x;
      const startY = this.y;

      let moveX = 0;
      let moveY = 0;

      const jumpDistance = TILE_SIZE * 2;
      if (dir === "up") moveY = -jumpDistance;
      if (dir === "down") moveY = jumpDistance;
      if (dir === "left") moveX = -jumpDistance;
      if (dir === "right") moveX = jumpDistance;

      this.facingDir = dir;
      this.isLockedRunning = false;
      this.isAnimationOverride = true;
      this.isMoving = true;

      const startTime = performance.now();

      const animate = (timestamp: number) => {
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / durationMs, 1);

        // Movimento horizontal linear
        this.x = startX + moveX * progress;
        this.y = startY + moveY * progress;

        this.z = Math.sin(progress * Math.PI) * 16; // Movimento vertical em forma de arco

        this.animator.update(true, this.facingDir, "jump", progress);

        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          this.x = startX + moveX;
          this.y = startY + moveY;
          this.z = 0;
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);
          resolve();
        }
      };

      this.audioManager.playSFX("player_jump");
      requestAnimationFrame(animate);
    });
  }

  public async playAnimationInPlace(
    animation: MovementType,
    speed: number,
    duration: number,
  ): Promise<void> {
    return new Promise((resolve) => {
      this.isMoving = true;
      this.isAnimationOverride = true;
      const startTime = performance.now();
      let lastTimestamp = startTime; // Guarda o último frame
      let fakeProgress = 0;

      const animate = (timestamp: number) => {
        const elapsed = timestamp - startTime;
        
        // Calcula o dt específico desta animação
        const dt = timestamp - lastTimestamp;
        lastTimestamp = timestamp;

        fakeProgress += speed * dt;

        if (fakeProgress >= TILE_SIZE) {
          fakeProgress -= TILE_SIZE;
          this.animator.onNewTile();
        }

        this.animator.update(true, this.facingDir, animation, fakeProgress);

        if (elapsed < duration) {
          requestAnimationFrame(animate);
        } else {
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);
          resolve();
        }
      };
      
      requestAnimationFrame(animate);
    });
  }

  protected canMoveInWorld(
    worldCluster: WorldCluster,
    targetGlobalX: number,
    targetGlobalY: number,
  ): boolean {
    const targetMap = this.getMapForPosition(
      worldCluster,
      targetGlobalX,
      targetGlobalY,
    );

    if (!targetMap) {
      return false;
    }

    return this.checkCollision(targetMap, targetGlobalX, targetGlobalY);
  }

  protected getMapForPosition(
    worldCluster: WorldCluster,
    x: number,
    y: number,
  ): PlacedMap | undefined {
    return worldCluster.maps.find((placedMap) => {
      const mapPixelX = placedMap.x * 16;
      const mapPixelY = placedMap.y * 16;
      const mapPixelWidth = placedMap.map.width * 16;
      const mapPixelHeight = placedMap.map.height * 16;

      return (
        x >= mapPixelX &&
        x < mapPixelX + mapPixelWidth &&
        y >= mapPixelY &&
        y < mapPixelY + mapPixelHeight
      );
    });
  }

  protected checkCollision(
    placedMap: PlacedMap,
    globalX: number,
    globalY: number,
  ): boolean {
    const map = placedMap.map;
    const mapOriginX = placedMap.x * 16;
    const mapOriginY = placedMap.y * 16;

    const localX = Math.round(globalX - mapOriginX);
    const localY = Math.round(globalY - mapOriginY);
    const tileX = Math.floor(localX / TILE_SIZE);
    const tileY = Math.floor(localY / TILE_SIZE);

    if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) {
      return false;
    }

    const { id: metatileId, collision } = map.layout[tileY][tileX];

    if (collision > 0) return false;

    const def = Renderer.getMetatileDef(map, metatileId);
    if (def && Physics.isTileSolid(def.behavior)) {
      return false;
    }

    return true;
  }
}
