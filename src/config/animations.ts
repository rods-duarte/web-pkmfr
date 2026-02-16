export interface TileAnimationConfig {
    name: string;
    tileId: number;
    folderPath: string;
    frameCount: number;
    interval: number;
    underlayTileId?: number;
}

export const ANIMATIONS: TileAnimationConfig[] = [
    {
        name: "flower_red",
        tileId: 4,
        folderPath: "./data/tilesets/primary/general/anim/flower",
        frameCount: 5,
        interval: 150,
        underlayTileId: 17
    }
]