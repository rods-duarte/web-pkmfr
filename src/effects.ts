import { StairDirection, VisualEffect, VisualEffectConfig, WarpEvent } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { MB_TALL_GRASS } from "./constants";

export class EffectManager {
  private activeEffects: VisualEffect[] = [];
  public behaviorToEffect: Record<string, VisualEffectConfig> = {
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

  public BASE_DOOR_CONFIG: Omit<VisualEffectConfig, "id"> = {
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
    effect: VisualEffectConfig & {
      x: number;
      y: number;
      sprite: HTMLImageElement;
      reverse?: boolean;
      currentFrame?: number; 
    },
  ) {
    this.activeEffects.push({
      frameWidth: 16, // Fallbacks de segurança caso algo venha vazio
      frameHeight: 16,
      totalFrames: 1,
      durationPerFrameMs: 100,
      ...effect,
      currentFrame: effect.currentFrame ?? 0,
      layer: effect.layer ?? "above",
      elapsedMs: 0,
      isFinished: false,
    } as VisualEffect);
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

  public spawnDoorOpenEffect(x: number, y: number, config: VisualEffectConfig) {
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

  public spawnDoorCloseEffect(
    x: number,
    y: number,
    config: Partial<VisualEffect> & { id: string },
  ) {
    const img = assetLoader.getSprite(config.id);
    if (!img) {
      console.warn(
        `Sprite para efeito de porta "${config.id}" não encontrado.`,
      );
      return;
    }

    const safeTotalFrames = config.totalFrames ?? this.BASE_DOOR_CONFIG.totalFrames ?? 3;

    this.spawnEffect({
      ...this.BASE_DOOR_CONFIG,
      ...config,
      sprite: img,
      x: x,
      y: y,
      reverse: true,
      holdLastFrame: false,
      currentFrame: safeTotalFrames - 1,
      layer: "below",
    });
  }

  public spawnJumpDustEffect(x: number, y: number) {
    const img = assetLoader.getSprite("ground_impact_dust_brown");

    if (!img) {
      console.error("Sprite 'ground_impact_dust_brown' not found.");
      return;
    }

    this.spawnEffect({
      id: "jump_dust",
      x: x,
      y: y + 8, // Ajuste pois a imagem tem tamanho 16x8 
      sprite: img,
      frameWidth: 16,
      frameHeight: 8,
      totalFrames: 3,
      durationPerFrameMs: 120,
      layer: "above",
      holdLastFrame: false,
      frameOffsetY: 0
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

  public draw(
    ctx: CanvasRenderingContext2D,
    camera: Camera,
    targetLayer: "below" | "above",
  ) {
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
