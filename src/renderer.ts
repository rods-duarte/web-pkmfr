import { AnimatedTileInstance, GameMap, WorldCanvas, WorldCluster } from "../types";
import { AssetLoader } from "./asset-loader";
import { Camera } from "./camera";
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
    private activeAnimations: AnimatedTileInstance[] = [];


    constructor(canvasId: string, width: number, height: number) {
        const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        canvas.width = width;
        canvas.height = height;
        this.ctx = canvas.getContext('2d')!;
        this.tileAnimator = new TileAnimator();

        this.offscreenBackground = document.createElement('canvas');
        this.offscreenForeground = document.createElement('canvas');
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

        const widthPixels = cluster.width * 16;
        const heightPixels = cluster.height * 16;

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
                for (let my = 0; my < map.height; my++) {
                    for (let mx = 0; mx < map.width; mx++) {
                        const metatileId = map.layout[my][mx].id;

                        const px = destX + mx * 16;
                        const py = destY + my * 16;

                        const animFrame = this.tileAnimator.getFrame(metatileId);

                        if (animFrame) {
                            const underlayTileId = this.tileAnimator.getUnderlayTileId(metatileId);

                            if (underlayTileId !== undefined) {
                                console.log(`[Renderer] Drawing underlay tile ${underlayTileId} for animated metatile ${metatileId} at (${px}, ${py})`);
                                Drawer.drawMetatile(bgContext, bgContext, map, underlayTileId, px, py);
                            } else {
                                console.log(`[Renderer] No underlay tile for animated metatile ${metatileId} at (${px}, ${py}), drawing base metatile`);
                                Drawer.drawMetatile(bgContext, bgContext, map, metatileId, px, py);
                            }

                            this.activeAnimations.push({
                                globalX: px,
                                globalY: py,
                                metatileId
                            })
                        } else {
                            Drawer.drawMetatile(fgContext, bgContext, map, metatileId, px, py);
                        }

                    }
                }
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

            const frame = this.tileAnimator.getFrame(anim.metatileId);

            if (frame) {
                const screenX = Math.floor(anim.globalX - camera.x);
                const screenY = Math.floor(anim.globalY - camera.y);
                Drawer.drawAnimatedFrame(this.ctx, frame, screenX, screenY);
            }
        }
    }

    static getMetatileDef(map: GameMap, metatileId: number) {
        const PRIMARY_LIMIT = 640;
        if (metatileId < PRIMARY_LIMIT) return map.assets.primary.metatiles[metatileId];

        return map.assets.secondary.metatiles[metatileId - PRIMARY_LIMIT];
    }
}