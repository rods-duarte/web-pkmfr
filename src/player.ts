import {
  Direction,
  PlacedMap,
  WorldCluster,
} from "../types";
import { GameAction, InputHandler } from "./input";
import { TILE_SIZE } from "./constants";
import { Entity } from "./entity";
import EntityManager from "./entity-manager";
import ScriptRunner from "./script-runner";
import { NPC } from "./npc";
import { SaveManager } from "./save-manager";

export class Player extends Entity {
  saveManager: SaveManager;
  onStepComplete?: (gridX: number, gridY: number) => void;
  onBump?: (
    targetGridX: number,
    targetGridY: number,
    direction: Direction,
  ) => void;

  private input: InputHandler;

  constructor(input: InputHandler, saveManager: SaveManager) {
    super(
      "PLAYER",
      "./graphics/object_events/pics/people/red_normal.png",
      "./graphics/object_events/pics/people/red_surf_run.png",
    );
    this.saveManager = saveManager;
    this.input = input;
  }

  public tryInteract(entityManager: EntityManager, scriptRunner: ScriptRunner, currentMap: PlacedMap) {
    if (this.isMoving) return;

    if (this.input.isActionJustPressed(GameAction.A)) {
      let targetX = this.x;
      let targetY = this.y;

      if (this.facingDir === "up") targetY -= TILE_SIZE;
      if (this.facingDir === "down") targetY += TILE_SIZE;
      if (this.facingDir === "left") targetX -= TILE_SIZE;
      if (this.facingDir === "right") targetX += TILE_SIZE;

      const targetEntity = entityManager.getEntityAt(targetX, targetY) as NPC | undefined;

      if (targetEntity?.scriptId && targetEntity.scriptId !== "0x0") {

        let gbaDir;
        if (this.facingDir === "up") gbaDir = "DIR_NORTH";
        else if (this.facingDir === "down") gbaDir = "DIR_SOUTH";
        else if (this.facingDir === "left") gbaDir = "DIR_WEST";
        else if (this.facingDir === "right") gbaDir = "DIR_EAST";

        this.saveManager.setVariable("VAR_FACING", gbaDir);
        scriptRunner.executeScript(targetEntity.scriptId, currentMap, targetEntity.id);
        return true;
      }
    }

    return false;
  }

  public handlePlayerInputAndMove(worldCluster: WorldCluster, entityManager: EntityManager) {
    if (this.isMoving) return;

    const dir = this.input.getDirection();
    
    if (dir) {
      const isRunning = this.input.isActionHeld(GameAction.B);

      // A MÁGICA: O Player usa a física herdada da Entity!
      // Ele já vira pro lado certo lá dentro e tenta andar.
      const hasMoved = this.tryStartMove(dir, isRunning, worldCluster, entityManager);

      // Se a Entity retornou 'false', significa que o caminho estava bloqueado
      if (!hasMoved) {
        // Calcula o bloco da frente apenas para o evento de colisão
        let nextX = this.x;
        let nextY = this.y;

        if (dir === "up") nextY -= TILE_SIZE;
        if (dir === "down") nextY += TILE_SIZE;
        if (dir === "left") nextX -= TILE_SIZE;
        if (dir === "right") nextX += TILE_SIZE;

        const targetGridX = Math.round(nextX / TILE_SIZE);
        const targetGridY = Math.round(nextY / TILE_SIZE);

        // TODO: tocar som de batida
        // TODO: animação de batida

        if (this.onBump) {
          this.onBump(targetGridX, targetGridY, dir);
        }
      }
    }
  }

  public continueMove(dt: number) {
    const isRunning = this.input.isActionHeld(GameAction.B) && this.isMoving;
    super.continueMove(dt, isRunning);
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
