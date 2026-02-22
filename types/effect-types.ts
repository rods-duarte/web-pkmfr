import { Direction } from ".";

export interface VisualEffect {
  id: string;
  x: number;
  y: number;
  sprite: HTMLImageElement | HTMLCanvasElement;
  frameWidth: number;
  frameHeight: number;
  totalFrames: number;
  durationPerFrameMs: number;

  currentFrame: number;
  elapsedMs: number;
  isFinished: boolean;
  holdLastFrame?: boolean; // Para efeitos que precisam segurar no ultimo frame (ex: porta aberta)
  frameOffsetY?: number; // Para pular frames iniciais (ex: grama = 1)
  yDrawOffset?: number; // Para ajustar o desenho na tela (ex: elevador = -16)
  reverse?: boolean; // Para efeitos que precisam tocar de tras pra frente (ex: porta fechando)
  layer?: "below" | "above" // Relativo ao Player
}

export type VisualEffectConfig = Partial<Omit<VisualEffect, "x" | "y" | "sprite" | "currentFrame" | "elapsedMs" | "isFinished">> & { id: string };

export interface TerrainOverlay {
  id: string;
  x: number;
  y: number;
}

export interface WarpArrow {
  dir: Direction;
  x: number;
  y: number;
}
