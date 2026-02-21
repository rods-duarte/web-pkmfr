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

export interface TerrainOverlay {
  id: string;
  x: number;
  y: number;
}

export interface DoorConfig {
  id: string;
  frameWidth?: number; // Opcional
  frameHeight?: number; // Opcional
  totalFrames?: number; // Opcional
  durationMs?: number; // Opcional
  yDrawOffset?: number; // Crucial para portas maiores!
}
