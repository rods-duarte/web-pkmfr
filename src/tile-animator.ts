import { AssetLoader } from "./asset-loader";
import { ANIMATIONS } from "./config/animations";

interface LoadedAnimation {
    frames: HTMLImageElement[];
    interval: number;
    timer: number;
    currentFrame: number;
    underlayTileId?: number;
}

export class TileAnimator {
    private anims: Map<number, LoadedAnimation> = new Map();

    constructor() { }

    public async loadAnimations(loader: AssetLoader) {
        for (const config of ANIMATIONS) {
            const frames: HTMLImageElement[] = [];

            for (let i = 0; i < config.frameCount; i++) {
                const framePath = `${config.folderPath}/no_bg_${i}.png`;
                const img = await loader.loadImage(framePath);
                frames.push(img);
            }

            this.anims.set(config.tileId, {
                frames,
                interval: config.interval,
                timer: 0,
                currentFrame: 0,
                underlayTileId: config.underlayTileId

            });

            console.log(`Loaded animation "${config.name}" with ${frames.length} frames for tile ID ${config.tileId}`);
        }
    }

    public update(delta: number) {
        this.anims.forEach((anim, tileId) => {
            anim.timer += delta;

            if (anim.timer >= anim.interval) {
                anim.timer = 0;
                anim.currentFrame = (anim.currentFrame + 1) % anim.frames.length;
            }
        });
    }

    public getFrame(tileId: number): HTMLImageElement | null {
        const anim = this.anims.get(tileId);
        if (!anim) return null;
        return anim.frames[anim.currentFrame];
    }

    public getUnderlayTileId(tileId: number): number | undefined {
        const anim = this.anims.get(tileId);
        return anim?.underlayTileId;
    }
}