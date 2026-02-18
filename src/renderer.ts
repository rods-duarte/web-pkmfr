import { AnimatedTileInstance, GameMap, WorldCanvas, WorldCluster } from "../types";
import { AssetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { QuadrantAnim } from "./config/animations";
import { NUM_TILES_IN_PRIMARY } from "./constants";
import { Drawer } from "./drawer";
import { Player } from "./player";
import { TileAnimator } from "./tile-animator";

/**
 * Responsavel por gerenciar o canvas principal, renderizar o mundo e as entidades. Ele recebe um cluster do mundo, prepara os canvases offscreen para background e foreground, e depois os desenha no canvas principal durante a renderização.
 */
export class Renderer {
    private tileAnimator: TileAnimator;
    private ctx: CanvasRenderingContext2D;
    private offscreenBackground: HTMLCanvasElement;
    private offscreenForeground: HTMLCanvasElement;
    private testCanvas: HTMLCanvasElement;
    private testCtx: CanvasRenderingContext2D;
    private activeAnimations: AnimatedTileInstance[] = [];


    constructor(canvasId: string, width: number, height: number) {
        const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        canvas.width = width;
        canvas.height = height;
        this.ctx = canvas.getContext('2d')!;
        this.tileAnimator = new TileAnimator();
        
        this.offscreenBackground = document.createElement('canvas');
        this.offscreenForeground = document.createElement('canvas');
        
        this.testCanvas = document.createElement('canvas');
        this.testCanvas.width = width;
        this.testCanvas.height = height;
        this.testCtx = this.testCanvas.getContext('2d')!;
    }

    public setWorld(cluster: WorldCluster, delta: number) {
        console.log("[Renderer] Setting world cluster...");
        const { bg, fg } = this.prepareWorldCanvas(cluster, delta);
        this.offscreenBackground = bg;
        this.offscreenForeground = fg;
    }

    public async loadAnimations(loader: AssetLoader) {
        await this.tileAnimator.loadAnimations(loader);
    }

    public updateAnimations(delta: number) {
        this.tileAnimator.update(delta);
    }

    // Prepara um novo canvas com o mundo carregado, mas não o desenha ainda. Chamado durante transições para evitar glitches.
    public prepareWorldCanvas(cluster: WorldCluster, delta: number): WorldCanvas {
        this.tileAnimator.update(delta);
        this.activeAnimations = [];

        const widthPixels = cluster.width * 16;
        const heightPixels = cluster.height * 16;

        this.testCanvas.width = widthPixels;
        this.testCanvas.height = heightPixels;

        const bgCanvas = document.createElement('canvas');
        const fgCanvas = document.createElement('canvas');
        bgCanvas.width = widthPixels;
        bgCanvas.height = heightPixels;
        fgCanvas.width = widthPixels;
        fgCanvas.height = heightPixels;

        const bgContext = bgCanvas.getContext('2d')!;
        const fgContext = fgCanvas.getContext('2d')!;

        console.log("[Renderer] Preparing world canvas...");

        bgContext.fillStyle = 'black';
        bgContext.fillRect(0, 0, widthPixels, heightPixels);

        cluster.maps.forEach((placedMap) => {
            const { map, x, y } = placedMap;
            const destX = x * 16;
            const destY = y * 16;

            if (map.prerenderedCanvas && false) {
                console.log(`[Renderer] Drawing prerendered canvas for map ${map.definition.id} at (${x}, ${y})`);
                bgContext.drawImage(
                    map.prerenderedCanvas.bg,
                    x * 16,
                    y * 16
                );
                fgContext.drawImage(
                    map.prerenderedCanvas.fg,
                    x * 16,
                    y * 16
                );
            } else {
                console.log(`[Renderer] No prerendered canvas for map ${map.definition.id}, drawing metatiles directly.`);
                const timestamp = Date.now();
                for (let my = 0; my < map.height; my++) {
                    for (let mx = 0; mx < map.width; mx++) {
                        const metatileId = map.layout[my][mx].id;

                        const px = destX + mx * 16;
                        const py = destY + my * 16;

                        Drawer.drawMetatile(fgContext, bgContext, map, metatileId, px, py);

                        const config = this.tileAnimator.getConfig(metatileId);

                        if (config) {
                            this.activeAnimations.push({
                                globalX: px,
                                globalY: py,
                                metatileId
                            });

                            if (config.backgroundMetatileId) {
                                Drawer.drawMetatile(fgContext, bgContext, map, config.backgroundMetatileId, px, py);
                            }
                            
                            console.log('ATUALIZANDO ANIMACOES', this.activeAnimations);
                        }
                    }
                }
                const now = Date.now();
                console.log("DEMOROU ", (now - timestamp)/1000, "segundos");
            }

        });

        return { bg: bgCanvas, fg: fgCanvas };
    };


    public useWorldCanvas({ bg, fg }: WorldCanvas) {
        this.offscreenBackground = bg;
        this.offscreenForeground = fg;
    }

    public render(camera: Camera, player: Player) {
        this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

        // draw background
        this.ctx.drawImage(
            this.offscreenBackground,
            camera.x, camera.y,
            camera.width, camera.height,
            0, 0,
            this.ctx.canvas.width, this.ctx.canvas.height
        );

        this.ctx.save();

        // draw active animations on top of background but below player and foreground
        this.renderActiveAnimations(camera);


        // draw player
        const pState = player.getState();

        if (pState) {
            this.ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
            Drawer.drawSprite(
                this.ctx,
                pState
            )
        }

        this.ctx.restore();

        // draw foreground
        this.ctx.drawImage(
            this.offscreenForeground,
            camera.x, camera.y,
            camera.width, camera.height,
            0, 0,
            this.ctx.canvas.width, this.ctx.canvas.height
        );
    }

    public renderCanvas(canvas: HTMLCanvasElement | HTMLCanvasElement[]) {
        this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

        if (Array.isArray(canvas)) {
            let offsetX = 0;

            canvas.forEach(c => {
                this.ctx.drawImage(c, offsetX, 0);
                offsetX += c.width;
            });

        } else {
            this.ctx.drawImage(canvas, 0, 0);
        }
    }

    private renderActiveAnimations(camera: Camera) {
        const camLeft = camera.x;
        const camRight = camera.x + camera.width;
        const camTop = camera.y;
        const camBottom = camera.y + camera.height;

        for (const anim of this.activeAnimations) {
            if (anim.globalX + 16 < camLeft || anim.globalX > camRight ||
                anim.globalY + 16 < camTop || anim.globalY > camBottom) {
                continue; // pular animações fora da tela
            }

            const config = this.tileAnimator.getConfig(anim.metatileId);
            // console.log("🚀 ~ Renderer ~ renderActiveAnimations ~ config:", config)

            if (config) {
                // console.log('ENCONTROU CONFIG', config);
                const screenX = Math.floor(anim.globalX - camera.x);
                const screenY = Math.floor(anim.globalY - camera.y);

                const drawLayers = (layers: QuadrantAnim[] | undefined, offsetX: number, offsetY: number) => {
                    if (!layers) return;

                    layers.forEach(layer => {
                        this.drawQuadrant(this.ctx, layer.sourceId, layer, screenX + offsetX, screenY + offsetY);
                    })
                }

                drawLayers(config.tl, 0, 0);
                drawLayers(config.tr, 8, 0);
                drawLayers(config.bl, 0, 8);
                drawLayers(config.br, 8, 8);
            }
        }
    }

    private drawQuadrant(ctx: CanvasRenderingContext2D, sourceId: string, quadrant: QuadrantAnim, destX: number, destY: number) {
        const img = this.tileAnimator.getFrameImage(sourceId);
        const { hFlip, vFlip } = quadrant;
        const centerX = destX + 4;
        const centerY = destY + 4;
        
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.scale(hFlip ? -1 : 1, vFlip ? -1 : 1);

        if (img) {
            ctx.drawImage(
                img,
                quadrant.srcX, quadrant.srcY, 8, 8,
                -4, -4, 8, 8
            )
        }

        ctx.restore();
    }

    static getMetatileDef(map: GameMap, metatileId: number) {
        if (metatileId < NUM_TILES_IN_PRIMARY) return map.assets.primary.metatiles[metatileId];

        return map.assets.secondary.metatiles[metatileId - NUM_TILES_IN_PRIMARY];
    }
}