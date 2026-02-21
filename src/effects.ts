import { DoorConfig, VisualEffect } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { MB_TALL_GRASS } from "./constants";

type VisualEffectInput = Omit<
  VisualEffect,
  "elapsedMs" | "isFinished" | "x" | "y" | "sprite" | "currentFrame"
> & {
  currentFrame?: VisualEffect["currentFrame"];
  layer?: "below" | "above"
};

export class EffectManager {
  private activeEffects: VisualEffect[] = [];
  public behaviorToEffect: Record<string, VisualEffectInput> = {
    [MB_TALL_GRASS]: {
      id: "grass_rustle",
      frameWidth: 16,
      frameHeight: 16,
      totalFrames: 4,
      durationPerFrameMs: 100,
      frameOffsetY: 1,
      layer: "above",
    },
  };

  private BASE_DOOR_CONFIG: Omit<VisualEffectInput, "id"> = {
    frameWidth: 16,
    frameHeight: 16,
    totalFrames: 3,
    durationPerFrameMs: 100,
    holdLastFrame: true,
    frameOffsetY: 0,
    yDrawOffset: 0,
    layer: "below",
  };

  public spawnEffect(
    effect: VisualEffectInput & {
      x: number;
      y: number;
      sprite: HTMLImageElement;
    },
  ) {
    this.activeEffects.push({
      ...effect,
      currentFrame: effect.currentFrame ?? 0,
      layer: effect.layer ?? "above",
      elapsedMs: 0,
      isFinished: false,
    });
  }

  public spawnStepEffect(behaviorId: number, pixelX: number, pixelY: number) {
    const effect = this.behaviorToEffect[behaviorId];

    if (!effect) {
      return;
    }

    const img = assetLoader.getSprite(effect.id);

    if (!img) {
      return;
    }

    this.spawnEffect({
      ...effect,
      sprite: img,
      x: pixelX,
      y: pixelY,
    });
  }

  public spawnDoorOpenEffect(x: number, y: number, config: DoorConfig) {
    const img = assetLoader.getSprite(config.id);
    if (!img) {
      console.warn(
        `Sprite para efeito de porta "${config.id}" não encontrado.`,
      );
      return;
    }

    this.spawnEffect({
      ...this.BASE_DOOR_CONFIG,
      ...config,
      sprite: img,
      x: x,
      y: y,
    });
  }

  public spawnDoorCloseEffect(x: number, y: number, config: DoorConfig) {
    const img = assetLoader.getSprite(config.id);
    if (!img) {
      console.warn(
        `Sprite para efeito de porta "${config.id}" não encontrado.`,
      );
      return;
    }

    this.spawnEffect({
      ...this.BASE_DOOR_CONFIG,
      ...config,
      sprite: img,
      x: x,
      y: y,
      reverse: true,
      holdLastFrame: false,
      currentFrame: this.BASE_DOOR_CONFIG.totalFrames - 1,
      layer: "above",
    });
  }

  public clearEffects() {
    this.activeEffects = [];
  }

  /**
   * Atualiza os efeitos, avançando os frames conforme o tempo decorrido.
   * @param delta Tempo em milissegundos desde a última atualização.
   */
  public update(delta: number) {
    for (const effect of this.activeEffects) {
      if (effect.isFinished) continue;

      effect.elapsedMs += delta;

      if (effect.elapsedMs >= effect.durationPerFrameMs) {
        effect.elapsedMs -= effect.durationPerFrameMs;

        if (effect.reverse) {
          if (effect.currentFrame > 0) {
            effect.currentFrame--;
          } else if (!effect.holdLastFrame) {
            effect.isFinished = true;
          }
        } else {
          if (effect.currentFrame < effect.totalFrames - 1) {
            effect.currentFrame++;
          } else if (!effect.holdLastFrame) {
            effect.isFinished = true;
          }
        }
      }
    }

    this.activeEffects = this.activeEffects.filter((e) => !e.isFinished);
  }

  public draw(ctx: CanvasRenderingContext2D, camera: Camera, targetLayer: "below" | "above") {
    for (const effect of this.activeEffects) {

      if (effect.layer !== targetLayer) continue;

      const drawY = effect.y + (effect.yDrawOffset || 0);
      const screenX = effect.x - camera.x;
      const screenY = drawY - camera.y;

      if (
        screenX < -effect.frameWidth ||
        screenX > camera.width ||
        screenY < -effect.frameHeight ||
        screenY > camera.height
      ) {
        continue;
      }

      const offsetY = effect.frameOffsetY || 0;
      const srcY = (effect.currentFrame + offsetY) * effect.frameHeight;

      ctx.drawImage(
        effect.sprite,
        0,
        srcY,
        effect.frameWidth,
        effect.frameHeight,
        screenX,
        screenY,
        effect.frameWidth,
        effect.frameHeight,
      );
    }
  }
}
