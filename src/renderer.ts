import { GameMap, WorldCluster } from "../types";
import { Camera } from "./camera";
import { MapDrawer } from "./mapDrawer";
import { Player } from "./player";

export class Renderer {
    private ctx: CanvasRenderingContext2D;
    private activeOffscreenCanvas: HTMLCanvasElement;

    constructor(canvasId: string, width: number, height: number) {
        const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
        canvas.width = width;
        canvas.height = height;
        this.ctx = canvas.getContext('2d')!;

        this.activeOffscreenCanvas = document.createElement('canvas');
    }

    public setWorld(cluster: WorldCluster) {
        console.log("[Renderer] Setting world cluster...");
        const newCanvas = this.prepareWorldCanvas(cluster);
        this.activeOffscreenCanvas = newCanvas;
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
    public prepareWorldCanvas(cluster: WorldCluster): HTMLCanvasElement {
        const widthPixels = cluster.width * 16;
        const heightPixels = cluster.height * 16;

        const bufferCanvas = document.createElement('canvas');
        bufferCanvas.width = widthPixels;
        bufferCanvas.height = heightPixels;
        const bufferCtx = bufferCanvas.getContext('2d')!;

        console.log("[Renderer] Preparing world canvas...");

        bufferCtx.fillStyle = 'black';
        bufferCtx.fillRect(0, 0, widthPixels, heightPixels);

        cluster.maps.forEach((placedMap) => {
            const { map, x, y } = placedMap;

            if (map.prerenderedCanvas) {
                console.log(`[Renderer] Drawing prerendered canvas for map ${map.definition.id} at (${x}, ${y})`);
                bufferCtx.drawImage(
                    map.prerenderedCanvas,
                    x * 16,
                    y * 16
                );
            } else {
                console.log(`[Renderer] No prerendered canvas for map ${map.definition.id}, drawing metatiles directly.`);
                for (let my = 0; my < map.height; my++) {
                    for (let mx = 0; mx < map.width; mx++) {
                        const metatileId = map.layout[my][mx];
                        MapDrawer.drawMetatile(bufferCtx, map, metatileId, (x + mx) * 16, (y + my) * 16)
                    }
                }
            }
        });

        return bufferCanvas;
    };

    public useWorldCanvas(newCanvas: HTMLCanvasElement) {
        this.activeOffscreenCanvas = newCanvas;
    }

    public render(camera: Camera, player: Player) {
        this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

        this.ctx.drawImage(
            this.activeOffscreenCanvas,
            camera.x, camera.y,
            camera.width, camera.height,
            0, 0,
            this.ctx.canvas.width, this.ctx.canvas.height
        );

        const screenX = player.x - camera.x;
        const screenY = player.y - camera.y;
        this.ctx.fillStyle = 'red';
        this.ctx.fillRect(screenX, screenY, player.width, player.height);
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


}