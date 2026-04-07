import { AssetLoader } from "./asset-loader";
import { ANIMATION_SOURCES, ANIMATIONS, MetatileAnimationConfig } from "./config/animations";
import { SourceState } from "../types";
import { NUM_TILES_IN_PRIMARY } from "./constants";

export class TileAnimator {
    private sources = new Map<string, SourceState>();
    private metatileConfigs: Map<string, MetatileAnimationConfig> = new Map();

    constructor() { }

    public async loadAnimations(loader: AssetLoader) {

        for (const key in ANIMATION_SOURCES) {
            const srcDef = ANIMATION_SOURCES[key as keyof typeof ANIMATION_SOURCES];
            const frames: HTMLImageElement[] = [];

            for (let i = 0; i < srcDef.frames; i++) {
                const path = `${srcDef.path}/no_bg_${i}.png`;
                frames.push(await loader.loadImage(path));
            }
            
            this.sources.set(srcDef.id, {
                frames,
                currentFrameIdx: 0,
                timer: 0,
                interval: srcDef.interval
            });
        }

        for (const [tilesetPath, configs] of Object.entries(ANIMATIONS)) {
            const normalizedPath = tilesetPath.replace(/^\.\//, "");

            configs.forEach(config => {
                const uniqueKey = `${normalizedPath}_${config.metatileId}`;
                this.metatileConfigs.set(uniqueKey, config);
            })
        }

    }

    public update(delta: number) {
        this.sources.forEach(source => {
            source.timer += delta;
            if (source.timer >= source.interval) {
                source.timer = 0;
                source.currentFrameIdx = (source.currentFrameIdx + 1) % source.frames.length;
            }
        })
    }

    public getConfig(metatileId: number, primaryPath: string, secondaryPath: string): MetatileAnimationConfig | undefined {
        const isPrimary = metatileId < NUM_TILES_IN_PRIMARY;
        const rawPath = isPrimary ? primaryPath : secondaryPath;
        const normalizedPath = rawPath.replace(/^\.\//, "");
        const uniqueKey = `${normalizedPath}_${metatileId}`;
        return this.metatileConfigs.get(uniqueKey);
    }

    public getFrameImage(sourceId: string): HTMLImageElement | undefined {
        return this.sources.get(sourceId)?.frames[this.sources.get(sourceId)!.currentFrameIdx];
    }



    // public getUnderlayTileId(tileId: number): number | undefined {
    //     const anim = this.metatileConfigs.get(tileId)?.instance;
    //     return anim?.underlayTileId;
    // }
}