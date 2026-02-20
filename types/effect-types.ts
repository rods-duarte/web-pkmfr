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
}

export interface TerrainOverlay {
    id: string; 
    x: number;         
    y: number;
}