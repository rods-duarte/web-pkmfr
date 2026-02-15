import { GameMap, WorldCanvas, WorldCluster } from "../types";
import { Camera } from "./camera";
import { MapDrawer } from "./map-drawer";
import { Player } from "./player";

export class Renderer {
    private ctx: CanvasRenderingContext2D;
    private offscreenBackground: HTMLCanvasElement;
    private offscreenForeground: HTMLCanvasElement;


    constructor(canvasId: string, width: number, height: number) {
        const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        canvas.width = width;
        canvas.height = height;
        this.ctx = canvas.getContext('2d')!;

        this.offscreenBackground = document.createElement('canvas');
        this.offscreenForeground = document.createElement('canvas');
    }

    public setWorld(cluster: WorldCluster) {
        console.log("[Renderer] Setting world cluster...");
        const { bg, fg } = this.prepareWorldCanvas(cluster);
        this.offscreenBackground = bg;
        this.offscreenForeground = fg;
    }

    public setMap(map: GameMap) {
        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const metatileId = map.layout[y][x];
                MapDrawer.drawMetatile(this.ctx, map, metatileId, x * 16, y * 16);
            }
        }
    }

    // Prepara um novo canvas com o mundo carregado, mas não o desenha ainda. Chamado durante transições para evitar glitches.
    public prepareWorldCanvas(cluster: WorldCluster): WorldCanvas {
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

            if (map.prerenderedCanvas) {
                console.log("🚀 ~ Renderer ~ prepareWorldCanvas ~ map:", map)
                console.log(`[Renderer] Drawing prerendered canvas for map ${map.definition.id} at (${x}, ${y})`);
                    bgContext.drawImage(
                        map.prerenderedCanvas.bg,
                        x * 16,
                        y * 16
                    );
            } else {
                console.log(`[Renderer] No prerendered canvas for map ${map.definition.id}, drawing metatiles directly.`);
                for (let my = 0; my < map.height; my++) {
                    for (let mx = 0; mx < map.width; mx++) {
                        const metatileId = map.layout[my][mx];
                        const metatileDef = this.getMetatileDef(map, metatileId);

                        if (!metatileDef) continue;

                        const px = destX + mx * 16;
                        const py = destY + my * 16;

                        MapDrawer.drawLayer(bgContext, map, metatileDef.layers.bottom, px, py);

                        /**
                         * Logica para determinar em qual camada (background e foreground) desenhar a camada de cima da metatile, baseada no Layer Type definido nos atributos da metatile.
                         * Nao sei dizer se essa eh a forma correta de interpretar o Layer Type. Cheguei nesse resultado por tentativa e erro.
                         */
                        if (metatileDef.layerType === 0) { 
                            MapDrawer.drawLayer(fgContext, map, metatileDef.layers.top, px, py);
                        } else {
                            MapDrawer.drawLayer(bgContext, map, metatileDef.layers.top, px, py);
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

        // draw player
        this.ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
        player.render(this.ctx);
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

    private getMetatileDef(map: GameMap, metatileId: number) {
        const PRIMARY_LIMIT = 640;
        if (metatileId < PRIMARY_LIMIT) return map.assets.primary.metatiles[metatileId];

        return map.assets.secondary.metatiles[metatileId - PRIMARY_LIMIT];
    }


}