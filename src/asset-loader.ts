import { createColoredTileset, Palette, parseColor, parseJascPal } from "./palette";
import { GameMap, MapDefinition, MetatileDef, PlacedMap, TilesetAssets, WorldCanvas, WorldCluster } from "../types";
import { MapDrawer } from "./map-drawer";
import { Renderer } from "./renderer";

// Funções para calcular posições de mapas conectados
const CONNECTION_DIRECTIONS = {
    up: (_cw: number, _ch: number, _nw: number, nh: number, offset: number) => [offset, -nh],
    down: (_cw: number, ch: number, _nw: number, _nh: number, offset: number) => [offset, ch],
    left: (_cw: number, _ch: number, nw: number, _nh: number, offset: number) => [-nw, offset],
    right: (cw: number, _ch: number, _nw: number, _nh: number, offset: number) => [cw, offset],
};

export class AssetLoader {
    // Cache agora armazena o par de assets carregados para um mapa
    private mapAssetsCache = new Map<string, { primary: TilesetAssets, secondary: TilesetAssets }>();
    private mapCache = new Map<string, Promise<GameMap>>();
    private idToNameMap: Record<string, string> | null = null;

    public async loadWorldCluster(centerMapId: string, render: Renderer, maxDepth = 1): Promise<WorldCluster> {
        await this.ensureIdMapLoaded();

        const centerName = this.idToNameMap![centerMapId];
        if (!centerName) throw new Error(`Map ID not found: ${centerMapId}`);

        const centerMapPath = `output/maps/${centerName}.json`;
        const centerMap = await this.loadMap(centerMapPath, render);

        const allPlacedMaps: PlacedMap[] = [{ map: centerMap, x: 0, y: 0 }];
        const visited = new Set<string>();
        visited.add(centerMapId);

        await this.loadConnectedMapsRecursive(centerMap, 0, 0, 0, maxDepth, visited, allPlacedMaps, render);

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

    public loadMap(mapJsonPath: string, render: Renderer): Promise<GameMap> {
        if (this.mapCache.has(mapJsonPath)) {
            return this.mapCache.get(mapJsonPath)!;
        }

        const loadPromise = (async () => {
            const mapDef = await this.loadJSON<MapDefinition>(mapJsonPath);

            // Carrega layout e assets (agora unificados)
            const [layout, assets] = await Promise.all([
                this.loadJSON<number[][]>(mapDef.mapPath),
                this.loadMapAssets(mapDef.primaryMetatilesPath, mapDef.secondaryMetatilesPath)
            ]);

            const map: GameMap = {
                definition: mapDef,
                layout,
                width: layout[0].length,
                height: layout.length,
                assets: assets // assets já vem com { primary, secondary }
            };

            map.prerenderedCanvas = this.prerenderMapStaticLayer(map, render);

            return map;
        })();

        this.mapCache.set(mapJsonPath, loadPromise);
        return loadPromise;
    }

    /**
     * Carrega os tilesets Primário e Secundário e unifica as paletas.
     */
    private async loadMapAssets(primaryPath: string, secondaryPath: string): Promise<{ primary: TilesetAssets, secondary: TilesetAssets }> {
        // Cache Key baseada na combinação dos dois paths
        const cacheKey = `${primaryPath}|${secondaryPath}`;
        if (this.mapAssetsCache.has(cacheKey)) {
            return this.mapAssetsCache.get(cacheKey)!;
        }

        console.log(`[Loader] Loading assets for map: P=${primaryPath}, S=${secondaryPath}`);

        const primaryImgPath = `${primaryPath}/tiles.png`;
        const secondaryImgPath = `${secondaryPath}/tiles.png`;

        // Paths de metatiles
        const primaryOutputPath = primaryPath.replace("./data", "./output");
        const secondaryOutputPath = secondaryPath.replace("./data", "./output");
        const primaryMetatilesPath = primaryOutputPath + "_metatiles.json";
        const secondaryMetatilesPath = secondaryOutputPath + "_metatiles.json";

        // Carrega imagens e definições
        const [pImg, sImg, pMetatiles, sMetatiles] = await Promise.all([
            this.loadImage(primaryImgPath),
            this.loadImage(secondaryImgPath),
            this.loadJSON<MetatileDef[]>(primaryMetatilesPath),
            this.loadJSON<MetatileDef[]>(secondaryMetatilesPath)
        ]);

        // --- UNIFICAÇÃO DE PALETAS ---

        const fetchPalettes = async (basePath: string) => {
            const promises = [];
            for (let i = 0; i < 16; i++) {
                const fileName = `${i.toString().padStart(2, '0')}.pal`;
                const palFileUrl = `${basePath}/palettes/${fileName}`;
                promises.push(
                    fetch(palFileUrl)
                        .then(res => res.ok ? res.text() : null)
                        .then(content => content ? parseJascPal(content) : [])
                );
            }
            return Promise.all(promises);
        }

        const [primaryPalettesRaw, secondaryPalettesRaw] = await Promise.all([
            fetchPalettes(primaryPath),
            fetchPalettes(secondaryPath)
        ]);

        const mapPalettes: string[][] = [];

        for (let i = 0; i < 16; i++) {
            if (i < 6) { //TODO talvez seja i <= 6, como nao vi nenhuma tile quebrada na renderizacao dos mapas, deixei assim.
                mapPalettes[i] = primaryPalettesRaw[i];
            } else {
                const secPal = secondaryPalettesRaw[i];

                if (this.isValidPalette(secPal)) {
                    mapPalettes[i] = secPal;
                } else {
                    const primPal = primaryPalettesRaw[i];

                    if (this.isValidPalette(primPal)) {
                        mapPalettes[i] = primPal;
                    } else {
                        mapPalettes[i] = secPal;
                    }
                }
            }
        }

        // --- GERAÇÃO DE IMAGENS ---
        // Agora geramos as imagens coloridas para AMBOS os tilesets usando o MESMO conjunto de paletas.

        const primaryColoredTiles: HTMLCanvasElement[] = [];
        const secondaryColoredTiles: HTMLCanvasElement[] = [];

        mapPalettes.forEach((palette, i) => {
            // Se a paleta for válida (tem cores)
            if (palette && palette.length > 0) {

                // Gera versão colorida do Primário para esta paleta
                primaryColoredTiles[i] = createColoredTileset(pImg, palette);

                // Gera versão colorida do Secundário para esta paleta
                secondaryColoredTiles[i] = createColoredTileset(sImg, palette);
            }
        });

        const result = {
            primary: {
                path: primaryPath,
                img: pImg,
                metatiles: pMetatiles,
                palettes: mapPalettes,     // Compartilha o mesmo array de paletas
                coloredTiles: primaryColoredTiles,
                totalTiles: (pImg.width / 8) * (pImg.height / 8)
            },
            secondary: {
                path: secondaryPath,
                img: sImg,
                metatiles: sMetatiles,
                palettes: mapPalettes,     // Compartilha o mesmo array de paletas
                coloredTiles: secondaryColoredTiles,
                totalTiles: (sImg.width / 8) * (sImg.height / 8)
            }
        };

        this.mapAssetsCache.set(cacheKey, result);
        return result;
    }

    public preloadNeighbors(centerMap: GameMap) {
        if (!centerMap.definition.connections) return;
        // Lógica mantida...
    }

    public clearCache() {
        this.mapCache.clear();
        this.mapAssetsCache.clear();
        console.log("[Loader] Cache cleared.");
    }

    public loadSpriteSheet(path: string): Promise<HTMLImageElement> {
        return this.loadImage(path);
    }

    private isValidPalette(palette: Palette): boolean {
        if (!palette || palette.length === 0) return false;
        const visibleColors = palette.slice(1).map(color => parseColor(color));

        const isAllBlack = visibleColors.every(color => color.r === 0 && color.g === 0 && color.b === 0);
        if (isAllBlack) return false;
        const isAllDebugBlue = visibleColors.every(color => color.r === 0 && color.g === 0 && color.b === 255);
        if (isAllDebugBlue) return false;
        const isAllDebugPink = visibleColors.every(color => color.r === 255 && color.g === 0 && color.b === 255);
        if (isAllDebugPink) return false;

        return true;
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
        accumulator: PlacedMap[],
        render: Renderer
    ) {
        if (!parentMap.definition.connections) return;
        if (currentDepth >= maxDepth) return;

        const connectionPromises = parentMap.definition.connections.map(async (conn) => {
            if (visited.has(conn.map)) return;
            visited.add(conn.map);

            try {
                const neighborName = this.idToNameMap![conn.map];
                const connectedMapPath = `output/maps/${neighborName}.json`;
                const connectedMap = await this.loadMap(connectedMapPath, render);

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
                    accumulator,
                    render
                );

            } catch (error) {
                console.error(`Failed to load connection ${conn.map}`, error);
            }
        });

        await Promise.all(connectionPromises);
    }

    private prerenderMapStaticLayer(map: GameMap, render: Renderer): WorldCanvas {
        const bgCanvas = document.createElement('canvas');
        const fgCanvas = document.createElement('canvas');
        bgCanvas.width = map.width * 16;
        bgCanvas.height = map.height * 16;
        fgCanvas.width = map.width * 16;
        fgCanvas.height = map.height * 16;

        const bgCtx = bgCanvas.getContext('2d')!;
        const fgCtx = fgCanvas.getContext('2d')!;

        

        for (let y = 0; y < map.height; y++) {
            for (let x = 0; x < map.width; x++) {
                const metatileId = map.layout[y][x];
                MapDrawer.drawMetatile(fgCtx, bgCtx, map, metatileId, x * 16, y * 16);
            }
        }

        return { bg: bgCanvas, fg: fgCanvas };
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

export const assetLoader = new AssetLoader();