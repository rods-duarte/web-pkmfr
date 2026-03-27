import {
  Direction,
  PlacedMap,
  WorldCluster,
} from "../types";
import { GameAction, InputHandler } from "./input";
import { TILE_SIZE } from "./constants";
import { Renderer } from "./renderer";
import { Physics } from "./physics";
import { Entity } from "./entity";
import EntityManager from "./entity-manager";

export class Player extends Entity {
  onStepComplete?: (gridX: number, gridY: number) => void;
  onBump?: (
    targetGridX: number,
    targetGridY: number,
    direction: Direction,
  ) => void;

  private input: InputHandler;

  constructor(input: InputHandler) {
    super(
      "./graphics/object_events/pics/people/red_normal.png",
      "./graphics/object_events/pics/people/red_surf_run.png",
    );
    this.input = input;
  }

  public tryStartMove(worldCluster: WorldCluster, entityManager: EntityManager) {
    if (this.isMoving) return;

    const dir = this.input.getDirection();

    if (dir) {
      // Vira o personagem para a direção desejada, mesmo que ele não possa se mover nessa direção
      if (this.facingDir !== dir) {
        this.facingDir = dir;
        const isRunning = this.input.isActionHeld(GameAction.B);
        this.animator.update(
          false,
          this.facingDir,
          isRunning ? "run" : "walk",
          0,
        );
      }

      let nextX = this.x;
      let nextY = this.y;

      if (dir === "up") nextY -= TILE_SIZE;
      if (dir === "down") nextY += TILE_SIZE;
      if (dir === "left") nextX -= TILE_SIZE;
      if (dir === "right") nextX += TILE_SIZE;

      const targetGridX = Math.round(nextX / TILE_SIZE);
      const targetGridY = Math.round(nextY / TILE_SIZE);

      if (this.canMoveInWorld(worldCluster, nextX, nextY) && !entityManager.getEntityAt(nextX, nextY)) {
        this.startMove(dir);
      } else {
        //TODO tocar som de batida
        //TODO animação de batida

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
