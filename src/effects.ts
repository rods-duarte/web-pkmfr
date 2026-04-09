import { EmotionEffectType, StairDirection, VisualEffect, VisualEffectConfig, WarpEvent } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { MB_TALL_GRASS } from "./constants";

export class EffectManager {
  private activeEffects: VisualEffect[] = [];
  private emotionEffectYOffset: Record<EmotionEffectType, number> = {
    "exclamation": 0,
    "double_exclamation": 16,
    "x": 32,
    "smile": 48,
    "question": 64,
  }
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
    layer: "below",
    soundEffectKey: "door_open",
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
      sheetAxis: "y",
      ...effect,
      currentFrame: effect.currentFrame ?? 0,
      layer: effect.layer ?? "above",
      elapsedMs: 0,
      isFinished: false,

      currentYDrawOffset: 0,
      trajectoryIndex: 0,
      trajectoryElapsedMs: 0,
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

  public spawnEmoticonEffect(entityX: number, entityY: number, type: EmotionEffectType) {
    const emoticonX = entityX;
    const emoticonY = entityY - 16 - 8; // Aparece acima da entidade com um pequeno offset
    const img = assetLoader.getSprite("emoticons");

    if (!img) {
      console.error("Sprite 'emoticons' not found.");
      return;
    }
    const config: VisualEffectConfig & { x: number; y: number, sprite: HTMLImageElement } = {
      id: "emoticons",
      x: emoticonX,
      y: emoticonY,
      sprite: img,
      frameOffsetY: this.emotionEffectYOffset[type],
      frameWidth: 16,
      frameHeight: 16,
      totalFrames: 3,
      durationPerFrameMs: 100,
      holdLastFrame: true,
      holdLastFrameDurationMs: 800,
      sheetAxis: "x",
      yTrajectory: [{ targetOffset: -16, durationMs: 100 }, { targetOffset: 0, durationMs: 100 }],
    }

    this.spawnEffect(config);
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

      // Logica para efeitos com trajetória Y customizada
      if (effect.yTrajectory && effect.trajectoryIndex < effect.yTrajectory.length) {
        effect.trajectoryElapsedMs += delta;
        const currentStep = effect.yTrajectory[effect.trajectoryIndex];

        const startOffset = effect.trajectoryIndex === 0 ? 0 : effect.yTrajectory[effect.trajectoryIndex - 1].targetOffset;

        const progress = Math.min(effect.trajectoryElapsedMs / currentStep.durationMs, 1);

        effect.currentYDrawOffset = startOffset + ((currentStep.targetOffset - startOffset) * progress);

        if (progress >= 1) {
          effect.trajectoryIndex++;
          effect.trajectoryElapsedMs = 0;
        }
      }      

      // Logica para avançar os frames do sprite
      effect.elapsedMs += delta;

      if (effect.elapsedMs >= effect.durationPerFrameMs) {
        effect.elapsedMs -= effect.durationPerFrameMs;

        if (effect.reverse) {
          if (effect.currentFrame > 0) {
            effect.currentFrame--;
          } else if (effect.holdLastFrame) {
            if (effect.holdLastFrameDurationMs) {
                setTimeout(() => {
                  effect.isFinished = true;
                }, effect.holdLastFrameDurationMs);
                effect.holdLastFrameDurationMs = undefined; // Garantir que só conte uma vez
              }
          } else {
            effect.isFinished = true;
          }
        } else {
          if (effect.currentFrame < effect.totalFrames - 1) {
            effect.currentFrame++;
          } else if (effect.holdLastFrame) {
            if (effect.holdLastFrameDurationMs) {
              if (effect.holdLastFrameDurationMs) {
                setTimeout(() => {
                  effect.isFinished = true;
                }, effect.holdLastFrameDurationMs);
                effect.holdLastFrameDurationMs = undefined; // Garantir que só conte uma vez
              }
            }
          } else {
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

      const drawY = effect.y + (effect.currentYDrawOffset || 0);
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

      const srcX = effect.sheetAxis === "x" ? effect.currentFrame * effect.frameWidth : 0;
      const srcY = effect.sheetAxis === "y" ? effect.currentFrame * effect.frameHeight + offsetY : offsetY;

      ctx.drawImage(
        effect.sprite,
        srcX,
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
