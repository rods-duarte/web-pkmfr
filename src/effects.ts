import { VisualEffect } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { MB_TALL_GRASS } from "./constants";

export class EffectManager {
  private activeEffects: VisualEffect[] = [];
  public behaviorToEffect: Record<string, Omit<VisualEffect, "currentFrame" | "elapsedMs" | "isFinished" | "x" | "y" | "sprite">> = {
    [MB_TALL_GRASS]: {
        id: 'grass_rustle',
        frameWidth: 16,
        frameHeight: 16,
        totalFrames: 4,
        durationPerFrameMs: 100,
    }
  }

  public spawnEffect(
    effect: Omit<VisualEffect, "currentFrame" | "elapsedMs" | "isFinished">,
  ) {
    this.activeEffects.push({
      ...effect,
      currentFrame: 0,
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
        y: pixelY
    })
  }

  public update(delta: number) {
    for (const effect of this.activeEffects) {
      effect.elapsedMs += delta;

      if (effect.elapsedMs >= effect.durationPerFrameMs) {
        effect.elapsedMs -= effect.durationPerFrameMs;
        effect.currentFrame++;

        if (effect.currentFrame >= effect.totalFrames) {
          effect.isFinished = true;
        }
      }
    }

    this.activeEffects = this.activeEffects.filter((e) => !e.isFinished);
  }

  public draw(ctx: CanvasRenderingContext2D, camera: Camera) {
    for (const effect of this.activeEffects) {
      const screenX = effect.x - camera.x;
      const screenY = effect.y - camera.y;

      if (
        screenX < -effect.frameWidth ||
        screenX > camera.width ||
        screenY < -effect.frameHeight ||
        screenY > camera.height
      ) {
        continue;
      }

      const srcY = (effect.currentFrame + 1) * effect.frameHeight;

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
