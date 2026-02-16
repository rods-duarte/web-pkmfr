import { GameMap, PlacedMap, PreloadedWorld, WorldCanvas, WorldCluster } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { InputHandler } from "./input";
import { Player } from "./player";
import { Renderer } from "./renderer";
import { SCREEN_WIDTH, SCREEN_HEIGHT, NUM_TILES_IN_PRIMARY } from "./constants";

export class Game {
    private renderer: Renderer;
    private input: InputHandler;
    private camera: Camera;
    private player: Player;
    private currentWorld: WorldCluster | null = null;
    private worldCache = new Map<string, PreloadedWorld>();
    private lastUpdateTime = 0;
    private currentCenterId: string = "";
    private isTransitioning: boolean = false;

    constructor() {
        //TODO tamanho tela do gba = (240x160), fazer scale depois
        this.renderer = new Renderer('gameCanvas', SCREEN_WIDTH, SCREEN_HEIGHT);
        this.input = new InputHandler();
        this.camera = new Camera(SCREEN_WIDTH, SCREEN_HEIGHT);
        this.player = new Player(this.input);
    }

    public async start() {
        try {
            this.currentCenterId = "MAP_PALLET_TOWN";
            await this.renderer.loadAnimations(assetLoader);
            this.currentWorld = await assetLoader.loadWorldCluster(this.currentCenterId, this.renderer);
            await this.player.loadSpritesheets(assetLoader);

            const mapW = this.currentWorld.width * 16;
            const mapH = this.currentWorld.height * 16;

            this.camera.setMapSize(mapW, mapH);
            this.renderer.setWorld(this.currentWorld, 0);
            // const { bg, fg } = this.renderer.prepareWorldCanvas(this.currentWorld);
            // this.renderer.renderCanvas([bg, fg]);

            const centerMapPixelX = Math.round(this.currentWorld.globalOffsetX * 16);
            const centerMapPixelY = Math.round(this.currentWorld.globalOffsetY * 16);
            const playerLocalX = 10 * 16;
            const playerLocalY = 10 * 16;
            this.player.x = centerMapPixelX + playerLocalX;
            this.player.y = centerMapPixelY + playerLocalY;
            this.camera.follow(this.player.x + 8, this.player.y + 8);

            // this.updateNeighborCache();

            console.log("Game initialized successfully");
            requestAnimationFrame((timestamp) => this.loop(timestamp));
        } catch (error) {
            console.error("Game failed to start:", error);
        }
    }

    private loop(timestamp: number) {
        const delta = timestamp - this.lastUpdateTime;
        this.lastUpdateTime = timestamp;

        this.update(delta);
        this.draw();

        requestAnimationFrame((ts) => this.loop(ts));
    }

    private update(delta: number) {
        this.renderer.updateAnimations(delta);

        if (!this.player.isMoving) {
            if (this.currentWorld) this.player.tryStartMove(this.currentWorld);
        } else {
            this.player.continueMove(delta);
        }
        this.checkMapTransition().catch(console.error);

        // console.log(`[Player] Position: (${this.player.x.toFixed(2)}, ${this.player.y.toFixed(2)})`);
        this.camera.follow(this.player.x + 8, this.player.y + 8);
    }

    private draw() {
        this.renderer.render(this.camera, this.player);
    }

    private async checkMapTransition() {
        if (this.isTransitioning || !this.currentWorld) return;

        const playerCenterX = this.player.x + this.player.width / 2;
        const playerCenterY = this.player.y + this.player.height / 2;

        const activeMap = this.getCurrentPlayerMap();

        if (activeMap && activeMap.map.definition.id !== this.currentCenterId) {
            console.log(`[Game] Transitioning to map ${activeMap.map.definition.id}`);
            await this.handleMapSwitch(activeMap.map.definition.id, activeMap);
        }
    }

    private async handleMapSwitch(newCenterId: string, newMapPlaced: PlacedMap) {
        this.isTransitioning = true;

        try {
            const oldMapOriginX = newMapPlaced.x * 16;
            const oldMapOriginY = newMapPlaced.y * 16;

            let nextWorld: WorldCluster;
            let nextOffscreenCanvas: WorldCanvas;

            if (this.worldCache.has(newCenterId)) {
                console.log(`[Game] Using cached world cluster for ${newCenterId}`);
                const cached = this.worldCache.get(newCenterId)!;
                this.renderer.useWorldCanvas(cached.canvas);
                nextWorld = cached.cluster;
                nextOffscreenCanvas = cached.canvas;

            } else {
                nextWorld = await assetLoader.loadWorldCluster(newCenterId, this.renderer);
                nextOffscreenCanvas = this.renderer.prepareWorldCanvas(nextWorld, 0);
            }

            const nextMapEntry = nextWorld.maps.find(pm => pm.map.definition.id === newCenterId);

            if (!nextMapEntry) {
                console.error(`New center map ${newCenterId} not found in loaded world cluster`);
                this.isTransitioning = false;
                return;
            }

            const newMapOriginX = nextMapEntry.x * 16;
            const newMapOriginY = nextMapEntry.y * 16;

            const worldShiftX = newMapOriginX - oldMapOriginX;
            const worldShiftY = newMapOriginY - oldMapOriginY;

            this.currentCenterId = newCenterId;
            this.currentWorld = nextWorld;
            this.renderer.useWorldCanvas(nextOffscreenCanvas);

            this.player.x += worldShiftX;
            this.player.y += worldShiftY;

            this.camera.setMapSize(this.currentWorld.width * 16, this.currentWorld.height * 16);
            this.camera.follow(this.player.x + 8, this.player.y + 8);

            this.updateNeighborCache();

        } catch (error) {
            console.error("Failed to switch maps:", error);
        } finally {
            this.isTransitioning = false;
        }
    }

    private async updateNeighborCache() {
        if (!this.currentWorld) return;

        this.worldCache.clear();

        const centerPlacedMap = this.currentWorld.maps.find(pm => pm.map.definition.id === this.currentCenterId);

        if (!centerPlacedMap || !centerPlacedMap.map.definition.connections) return;

        console.log(`[Cache] Updating neighbor cache for center map ${this.currentCenterId}...`);

        for (const conn of centerPlacedMap.map.definition.connections) {
            const neighborId = conn.map;

            try {
                const nextCluster = await assetLoader.loadWorldCluster(neighborId, this.renderer);
                const nextCanvas = this.renderer.prepareWorldCanvas(nextCluster, 0);

                this.worldCache.set(neighborId, {
                    cluster: nextCluster,
                    canvas: nextCanvas
                });

                console.log(`[Cache] Cached neighbor ${neighborId} successfully.`);
            } catch (error) {
                console.error(`[Cache] Failed to cache neighbor ${neighborId}:`, error);
            }
        }
    }

    private getCurrentPlayerMap(): PlacedMap | undefined {
        if (!this.currentWorld) return undefined;
        
        const playerX = this.player.x + 8;
        const playerY = this.player.y + 8; 

        return this.currentWorld.maps.find(pm => {
            const mapPixelX = pm.x * 16;
            const mapPixelY = pm.y * 16;
            const mapPixelW = pm.map.width * 16;
            const mapPixelH = pm.map.height * 16;

            return (
                playerX >= mapPixelX &&
                playerX < mapPixelX + mapPixelW &&
                playerY >= mapPixelY &&
                playerY < mapPixelY + mapPixelH
            );
        });
    }
}