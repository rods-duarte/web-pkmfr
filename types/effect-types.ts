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
  soundEffectKey: string; // Para efeitos que tocam um som específico (ex: porta abrindo)
  
  yTrajectory?: YTrajectoryStep[]; // Para efeitos que precisam de uma trajetória customizada 
  currentYDrawOffset: number;  // Deslocamento Y atual, calculado a partir da trajetória
  trajectoryIndex: number; // Em qual passo da trajetória o efeito está
  trajectoryElapsedMs: number; // Tempo gasto no passo atual da trajetória

  currentFrame: number;
  elapsedMs: number;
  isFinished: boolean;
  holdLastFrame?: boolean; // Para efeitos que precisam segurar no ultimo frame (ex: porta aberta)
  holdLastFrameDurationMs?: number;
  frameOffsetY?: number; // Para pular frames iniciais (ex: grama = 1)
  
  reverse?: boolean; // Para efeitos que precisam tocar de tras pra frente (ex: porta fechando)
  sheetAxis?: "x" | "y"; // Para efeitos que tem os frames organizados em uma única linha ou coluna (ex: grama tem tudo na vertical, emoticons tem tudo na horizontal)
  layer?: "below" | "above" // Relativo ao Player
}

export interface YTrajectoryStep {
  targetOffset: number; 
  durationMs: number;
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

export type EmotionEffectType = "exclamation" | "double_exclamation" | "question" | "smile" | "x";
