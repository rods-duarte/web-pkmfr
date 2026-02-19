export interface EntityState {
    sx: number;
    sy: number;
    x: number;
    y: number;
    flip: boolean;
    width: number;
    height: number;
    image: HTMLImageElement;
}

export interface AnimatedTileInstance {
  globalX: number;
  globalY: number;
  metatileId: number;
}

export interface SourceState {
    frames: HTMLImageElement[];
    currentFrameIdx: number;
    timer: number;
    interval: number;
}