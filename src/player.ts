import {
  BgEvent,
  Direction,
  ObjectEvent,
  PlacedMap,
  WorldCluster,
} from "../types";
import { GameAction, InputHandler } from "./input";
import { RUN_SPEED, TILE_SIZE, WALK_SPEED } from "./constants";
import { Entity } from "./entity";
import EntityManager from "./entity-manager";
import ScriptRunner from "./script-runner";
import { NPC } from "./npc";
import { SaveManager } from "./save-manager";
import { MapManager } from "./map";
import { Physics } from "./physics";

export class Player extends Entity {
  saveManager: SaveManager;
  onStepComplete?: (gridX: number, gridY: number) => void;
  onBump?: (
    targetGridX: number,
    targetGridY: number,
    direction: Direction,
  ) => void;

  private lastBumpedDirection: Direction | null = null;
  private lastBumpTime: number = 0;
  private readonly BUMP_COOLDOWN = 500; // ms
  private input: InputHandler;
  public activeEvent: BgEvent | ObjectEvent | null = null;

  constructor(input: InputHandler, saveManager: SaveManager) {
    super(
      "PLAYER",
      "./graphics/object_events/pics/people/red_normal.png",
      "./graphics/object_events/pics/people/red_surf_run.png",
    );
    this.saveManager = saveManager;
    this.input = input;
  }

  public tryInteract(
    entityManager: EntityManager,
    scriptRunner: ScriptRunner,
    mapManager: MapManager,
  ): BgEvent | ObjectEvent | null {
    const intendedDir = this.input.getDirection();
    const isTryingToLeave = intendedDir && intendedDir !== this.facingDir;

    if (this.isMoving || isTryingToLeave) {
      this.activeEvent = null;
      return null;
    }

    const targetPos = this.getTargetGridPosition();
    const currentMap = mapManager.getCurrentPlayerMap();

    if (!currentMap) {
      this.activeEvent = null;
      return null;
    }

    const isAPressed = this.input.isActionJustPressed(GameAction.A);

    if (isAPressed) {
      if (
        this.tryInteractWithEntity(
          targetPos.gridX,
          targetPos.gridY,
          entityManager,
          scriptRunner,
          currentMap,
        )
      )
        return this.activeEvent;
    }

    if (
      this.tryInteractWithBgEvent(
        targetPos.gridX,
        targetPos.gridY,
        mapManager,
        scriptRunner,
        isAPressed,
      )
    ) {
      return this.activeEvent;
    }

    this.activeEvent = null;
    return null;
  }

  public handlePlayerInputAndMove(
    worldCluster: WorldCluster,
    entityManager: EntityManager,
    mapManager: MapManager,
  ) {
    if (this.isMoving) return;

    const dir = this.input.getDirection();

    if (dir) {
      const isRunning = this.input.isActionHeld(GameAction.B);
      const hasMoved = this.tryStartMove(
        dir,
        isRunning,
        worldCluster,
        entityManager,
      );

      if (hasMoved) {
        this.lastBumpedDirection = null;
      } else {
        const currentTime = performance.now();
        if (
          this.lastBumpedDirection !== dir ||
          currentTime - this.lastBumpTime >= this.BUMP_COOLDOWN
        ) {
          let nextX = this.x;
          let nextY = this.y;

          if (dir === "up") nextY -= TILE_SIZE;
          if (dir === "down") nextY += TILE_SIZE;
          if (dir === "left") nextX -= TILE_SIZE;
          if (dir === "right") nextX += TILE_SIZE;

          const targetGridX = Math.round(nextX / TILE_SIZE);
          const targetGridY = Math.round(nextY / TILE_SIZE);

          const isSilentBump = this.shouldCancelBumpEffect(
            mapManager,
            Math.round(this.x / TILE_SIZE),
            Math.round(this.y / TILE_SIZE),
            targetGridX,
            targetGridY,
            dir,
          );

          if (!isSilentBump) {
            this.audioManager.playSFX("player_bump");
            this.playAnimationInPlace(
              this.isRunning ? "run" : "walk",
              this.isRunning ? RUN_SPEED : WALK_SPEED,
              500,
            );
          }

          // TODO: animação de batida

          if (this.onBump) {
            this.onBump(targetGridX, targetGridY, dir);
          }

          this.lastBumpedDirection = dir;
          this.lastBumpTime = currentTime;
        }
      }
    } else {
      this.lastBumpedDirection = null;
    }
  }

  public continueMove(dt: number) {
    const isRunning = this.input.isActionHeld(GameAction.B) && this.isMoving;
    super.continueMove(dt, isRunning);
  }

  public isCorrectFacingDir(requiredDirection: string): boolean {
    if (requiredDirection === "BG_EVENT_PLAYER_FACING_ANY") return true;

    const dirMap: Record<string, Direction> = {
      BG_EVENT_PLAYER_FACING_UP: "up",
      BG_EVENT_PLAYER_FACING_DOWN: "down",
      BG_EVENT_PLAYER_FACING_LEFT: "left",
      BG_EVENT_PLAYER_FACING_RIGHT: "right",
    };

    return this.facingDir === dirMap[requiredDirection];
  }

  private getTargetGridPosition(): { gridX: number; gridY: number } {
    let targetX = this.x;
    let targetY = this.y;

    if (this.facingDir === "up") targetY -= TILE_SIZE;
    if (this.facingDir === "down") targetY += TILE_SIZE;
    if (this.facingDir === "left") targetX -= TILE_SIZE;
    if (this.facingDir === "right") targetX += TILE_SIZE;

    const gridX = Math.round(targetX / TILE_SIZE);
    const gridY = Math.round(targetY / TILE_SIZE);

    return { gridX, gridY };
  }

  private tryInteractWithEntity(
    targetGridX: number,
    targetGridY: number,
    entityManager: EntityManager,
    scriptRunner: ScriptRunner,
    currentMap: PlacedMap,
  ): boolean {
    const targetEntity = entityManager.getEntityAt(
      targetGridX * TILE_SIZE,
      targetGridY * TILE_SIZE,
    ) as NPC | undefined;

    if (targetEntity?.scriptId && targetEntity.scriptId !== "0x0") {
      let gbaDir = "DIR_SOUTH";
      if (this.facingDir === "up") gbaDir = "DIR_NORTH";
      else if (this.facingDir === "down") gbaDir = "DIR_SOUTH";
      else if (this.facingDir === "left") gbaDir = "DIR_WEST";
      else if (this.facingDir === "right") gbaDir = "DIR_EAST";

      this.saveManager.setVariable("VAR_FACING", gbaDir);

      if (targetEntity.objectEvent) {
        this.activeEvent = targetEntity.objectEvent;
        scriptRunner.executeEvent(targetEntity.objectEvent, currentMap);
      }
      return true;
    }

    return false;
  }

  private tryInteractWithBgEvent(
    targetGridX: number,
    targetGridY: number,
    mapManager: MapManager,
    scriptRunner: ScriptRunner,
    isAPressed: boolean,
  ): boolean {
    const bgEventHit = mapManager.getBgEventAt(targetGridX, targetGridY);

    if (bgEventHit) {
      const { event, placedMap } = bgEventHit;

      let canInteract = this.isCorrectFacingDir(event.player_facing_dir);

      // Don't allow interaction with signs if the player isn't facing the correct direction
      if (
        event.type === "sign" &&
        (this.facingDir === "left" || this.facingDir === "right")
      ) {
        canInteract = false;
      }

      if (canInteract) {
        if (this.activeEvent !== event || isAPressed) {
          this.activeEvent = event;
          scriptRunner.executeEvent(event, placedMap);
        }
        return true;
      }
    }
    return false;
  }

  private shouldCancelBumpEffect(
    mapManager: MapManager,
    currentGridX: number,
    currentGridY: number,
    targetGridX: number,
    targetGridY: number,
    direction: Direction,
  ): boolean {
    const bgEventHit = mapManager.getBgEventAt(targetGridX, targetGridY);
    if (bgEventHit) {
      const { event } = bgEventHit;
      let isInteractingWithEvent = this.isCorrectFacingDir(
        event.player_facing_dir,
      );

      if (
        event.type === "sign" &&
        (this.facingDir === "left" || this.facingDir === "right")
      ) {
        isInteractingWithEvent = false;
      }

      if (isInteractingWithEvent) {
        return true;
      }
    }

    const currentMap = mapManager.getCurrentPlayerMap();
    const targetMap = mapManager.getMapAtGrid(targetGridX, targetGridY);

    if (currentMap) {
      const currentBehaviorId = mapManager.getMetatileBehavior(
        currentMap,
        currentGridX,
        currentGridY,
      );

      const stairDir = Physics.getStairWarpDirection(currentBehaviorId);
      if (stairDir) {
        if (stairDir.includes("right") && direction === "right") return true;
        if (stairDir.includes("left") && direction === "left") return true;
      }

      const expectedExitDir = Physics.getArrowWarpDirection(currentBehaviorId);
      if (expectedExitDir && expectedExitDir === direction) return true;
    }

    if (targetMap) {
      const targetBehaviorId = mapManager.getMetatileBehavior(
        targetMap,
        targetGridX,
        targetGridY,
      );

      if (Physics.isDoorWarp(targetBehaviorId)) {
        return true;
      }
    }

    return false;
  }

  protected finishMove(wasRunning: boolean = false) {
    super.finishMove(wasRunning);

    if (this.onStepComplete) {
      const currentGridX = Math.round(this.x / TILE_SIZE);
      const currentGridY = Math.round(this.y / TILE_SIZE);
      this.onStepComplete(currentGridX, currentGridY);
    }
  }
}
