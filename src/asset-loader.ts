import { createColoredTileset, parseJascPal, Palette, analyzeTileImage } from "./palette";
import { GameMap, MapDefinition, MetatileDef, PlacedMap, TilesetAssets, WorldCluster } from "../types";
import { MapDrawer } from "./mapDrawer";

const CONNECTION_DIRECTIONS = {
    up: (_cw: number, _ch: number, _nw: number, nh: number, offset: number) => [offset, -nh],
    down: (_cw: number, ch: number, _nw: number, _nh: number, offset: number) => [offset, ch],
    left: (_cw: number, _ch: number, nw: number, _nh: number, offset: number) => [-nw, offset],
    right: (cw: number, _ch: number, _nw: number, _nh: number, offset: number) => [cw, offset],
};

export class AssetLoader {
    private tilesetCache = new Map<string, TilesetAssets>();
    private mapCache = new Map<string, Promise<GameMap>>();
    private idToNameMap: Record<string, string> | null = null;

    /**
     * Carrega um cluster de mapas (Centro + Vizinhos) calculando posições e offsets.
     */
    public async loadWorldCluster(centerMapId: string, maxDepth = 1): Promise<WorldCluster> {
        await this.ensureIdMapLoaded();

        const centerName = this.idToNameMap![centerMapId];
        if (!centerName) throw new Error(`Map ID not found: ${centerMapId}`);

        const centerMapPath = `output/maps/${centerName}.json`;
        const centerMap = await this.loadMap(centerMapPath);

        const allPlacedMaps: PlacedMap[] = [{ map: centerMap, x: 0, y: 0 }];
        const visited = new Set<string>();
        visited.add(centerMapId);

        await this.loadConnectedMapsRecursive(centerMap, 0, 0, 0, maxDepth, visited, allPlacedMaps);

        let minX = 0, minY = 0, maxX = 0, maxY = 0;
        allPlacedMaps.forEach(pm => {
            minX = Math.min(minX, pm.x);
            minY = Math.min(minY, pm.y);
            maxX = Math.max(maxX, pm.x + pm.map.width);
            maxY = Math.max(maxY, pm.y + pm.map.height);
        });

        const globalOffsetX = Math.abs(minX);
        const globalOffsetY = Math.abs(minY);

        allPlacedMaps.forEach(pm => {
            pm.x += globalOffsetX;
            pm.y += globalOffsetY;
        });

        return {
            maps: allPlacedMaps,
            width: maxX - minX,
            height: maxY - minY,
            centerMapIndex: 0,
            globalOffsetX,
            globalOffsetY
        };
    }

    /**
     * Carrega um mapa individual com cache e pré-renderização.
     */
    public loadMap(mapJsonPath: string): Promise<GameMap> {
        // Cache Hit
        if (this.mapCache.has(mapJsonPath)) {
            return this.mapCache.get(mapJsonPath)!;
        }

        const loadPromise = (async () => {

            const mapDef = await this.loadJSON<MapDefinition>(mapJsonPath);

            const [layout, assets] = await Promise.all([
                this.loadJSON<number[][]>(mapDef.mapPath),
                this.loadTilesets(mapDef.primaryMetatilesPath, mapDef.secondaryMetatilesPath)
            ]);

            const map: GameMap = {
                definition: mapDef,
                layout,
                width: layout[0].length,
                height: layout.length,
                assets
            };

            map.prerenderedCanvas = this.prerenderMapStaticLayer(map);

            return map;
        })();

        this.mapCache.set(mapJsonPath, loadPromise);
        return loadPromise;
    }

    /**
     * Pré-carrega vizinhos silenciosamente (sem await no retorno).
     */
    public async preloadNeighbors(centerMap: GameMap) {
        if (!centerMap.definition.connections) return;

        await this.ensureIdMapLoaded();

        centerMap.definition.connections.forEach(conn => {
            const neighborName = this.idToNameMap![conn.map];
            if (!neighborName) return;

            const neighborMapPath = `output/maps/${neighborName}.json`;

            this.loadMap(neighborMapPath).catch(error => {
                console.error(`[Loader] Failed to preload neighbor: ${conn.map}`, error);
            });
        });
    }

    /**
     * Carrega um Tileset completo.
     */
    public async loadTileset(folderPath: string): Promise<TilesetAssets> {
        if (this.tilesetCache.has(folderPath)) {
            return this.tilesetCache.get(folderPath)!;
        }

        console.log(`[Loader] Loading tileset: ${folderPath}`);

        const imgPath = `${folderPath}/tiles.png`;
        const outputPath = folderPath.replace("./data", "./output");
        const metatilesPath = outputPath + "_metatiles.json";

        const [img, metatiles] = await Promise.all([
            this.loadImage(imgPath),
            this.loadJSON<MetatileDef[]>(metatilesPath)
        ]);

        // Carregamento de Paletas
        const palettePromises = [];
        for (let i = 0; i < 16; i++) {
            const fileName = `${i.toString().padStart(2, '0')}.pal`;
            const palPath = `${folderPath}/palettes/${fileName}`;

            palettePromises.push(
                fetch(palPath)
                    .then(res => res.ok ? res.text() : null)
                    .then(content => content ? parseJascPal(content) : [])
            );
        }
        const palettes = await Promise.all(palettePromises);

        // Geração de Tiles Coloridos
        const coloredTiles: HTMLCanvasElement[] = [];
        palettes.forEach((palette, i) => {
            if (palette && palette.length > 0) {
                coloredTiles[i] = createColoredTileset(img, palette);
            }
        });

        const assetData: TilesetAssets = {
            path: folderPath,
            img,
            metatiles,
            palettes,
            coloredTiles,
            totalTiles: (img.width / 8) * (img.height / 8)
        };

        this.tilesetCache.set(folderPath, assetData);
        return assetData;
    }

    public async loadTilesets(primaryPath: string, secondaryPath: string): Promise<{ primary: TilesetAssets, secondary: TilesetAssets }> {
        const primaryImgPath = `${primaryPath}/tiles.png`;
        const secondaryImgPath = `${secondaryPath}/tiles.png`;

        const primaryOutputPath = primaryPath.replace("./data", "./output");
        const secondaryOutputPath = secondaryPath.replace("./data", "./output");

        const primaryMetatilesPath = primaryOutputPath + "_metatiles.json";
        const secondaryMetatilesPath = secondaryOutputPath + "_metatiles.json";

        const [pImg, sImg, pMetatiles, sMetatiles] = await Promise.all([
            this.loadImage(primaryImgPath),
            this.loadImage(secondaryImgPath),
            this.loadJSON<MetatileDef[]>(primaryMetatilesPath),
            this.loadJSON<MetatileDef[]>(secondaryMetatilesPath)
        ]);

        const palettePromises = [];

        for (let i = 0; i < 16; i++) {
            let palette;
            if (i < 7) palette = `${primaryPath}/palettes/${i.toString().padStart(2, '0')}.pal`;
            else palette = `${secondaryPath}/palettes/${(i).toString().padStart(2, '0')}.pal`;

            palettePromises.push(
                fetch(palette)
                    .then(res => res.ok ? res.text() : null)
                    .then(content => content ? parseJascPal(content) : [])
            );
        }

        const palettes = await Promise.all(palettePromises);

        const coloredTiles = palettes.map((palette, i) => {
            if (palette && palette.length > 0) {
                const baseImg = i < 7 ? pImg : sImg;
                return createColoredTileset(baseImg, palette);
            }
        });

        return {
            primary: {
                img: pImg,
                metatiles: pMetatiles,
                palettes: palettes,
                coloredTiles: coloredTiles as HTMLCanvasElement[],
                totalTiles: (pImg.width / 8) * (pImg.height / 8),
                path: primaryPath
            },
            secondary: {
                img: sImg,
                metatiles: sMetatiles,
                palettes: palettes,
                coloredTiles: coloredTiles as HTMLCanvasElement[],
                totalTiles: (sImg.width / 8) * (sImg.height / 8),
                path: secondaryPath
            }
        }
    }

    /**
     * Limpa toda a memória cacheada. Útil ao trocar de região.
     */
    public clearCache() {
        this.mapCache.clear();
        this.tilesetCache.clear();
        console.log("[Loader] Cache cleared.");
    }

    private async ensureIdMapLoaded() {
        if (!this.idToNameMap) {
            this.idToNameMap = await this.loadJSON<Record<string, string>>("output/map_id_to_name.json");
        }
    }

    private async loadConnectedMapsRecursive(
        parentMap: GameMap,
        parentX: number,
        parentY: number,
        currentDepth: number,
        maxDepth: number,
        visited: Set<string>,
        accumulator: PlacedMap[]
    ) {
        if (!parentMap.definition.connections) return;
        if (currentDepth >= maxDepth) return;

        const connectionPromises = parentMap.definition.connections.map(async (conn) => {
            // Evita ciclos e re-processamento
            if (visited.has(conn.map)) return;
            visited.add(conn.map); // Marca imediatamente

            try {
                const neighborName = this.idToNameMap![conn.map];
                const connectedMapPath = `output/maps/${neighborName}.json`;
                const connectedMap = await this.loadMap(connectedMapPath);

                const [nX, nY] = CONNECTION_DIRECTIONS[conn.direction](
                    parentMap.width, parentMap.height,
                    connectedMap.width, connectedMap.height,
                    conn.offset
                );

                const absoluteX = nX + parentX;
                const absoluteY = nY + parentY;

                accumulator.push({ map: connectedMap, x: absoluteX, y: absoluteY });

                await this.loadConnectedMapsRecursive(
                    connectedMap,
                    absoluteX,
                    absoluteY,
                    currentDepth + 1,
                    maxDepth,
                    visited,
                    accumulator
                );

            } catch (error) {
                console.error(`Failed to load connection ${conn.map}`, error);
            }
        });

        await Promise.all(connectionPromises);
    }

    private prerenderMapStaticLayer(map: GameMap): HTMLCanvasElement {
        const canvas = document.createElement('canvas');
        canvas.width = map.width * 16;
        canvas.height = map.height * 16;
        const ctx = canvas.getContext('2d')!;

        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const metatileId = map.layout[y][x];
                MapDrawer.drawMetatile(ctx, map, metatileId, x * 16, y * 16);
            }
        }
        return canvas;
    }

    private loadImage(src: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error(`Failed to load image from ${src}`));
            img.src = src;
        });
    }

    private async loadJSON<T>(src: string): Promise<T> {
        const response = await fetch(src);
        if (!response.ok) throw new Error(`Failed to load JSON from ${src}: ${response.status} ${response.statusText}`);
        return response.json();
    }
}

// Exporta uma instância Singleton para facilitar o import nos outros arquivos
export const assetLoader = new AssetLoader();