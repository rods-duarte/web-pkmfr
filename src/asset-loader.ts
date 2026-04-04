import { createColoredTileset, parseColor, parseJascPal } from "./palette";
import {
  GameMap,
  LayoutItem,
  MapDefinition,
  MetatileDef,
  PlacedMap,
  TilesetAssets,
  WorldCluster,
  Palette,
  CachedTileset,
} from "../types";
import { Renderer } from "./renderer";

// Funções para calcular posições de mapas conectados
const CONNECTION_DIRECTIONS = {
  up: (_cw: number, _ch: number, _nw: number, nh: number, offset: number) => [
    offset,
    -nh,
  ],
  down: (_cw: number, ch: number, _nw: number, _nh: number, offset: number) => [
    offset,
    ch,
  ],
  left: (_cw: number, _ch: number, nw: number, _nh: number, offset: number) => [
    -nw,
    offset,
  ],
  right: (
    cw: number,
    _ch: number,
    _nw: number,
    _nh: number,
    offset: number,
  ) => [cw, offset],
};

export class AssetLoader {
  // Cache agora armazena o par de assets carregados para um mapa
  private mapAssetsCache = new Map<
    string,
    { primary: TilesetAssets; secondary: TilesetAssets }
  >();

  private individualTilesetCache = new Map<string, Promise<CachedTileset>>();
  private spriteCache = new Map<string, HTMLImageElement>();
  private mapCache = new Map<string, Promise<GameMap>>();
  private jsonCache = new Map<string, Promise<any>>();
  private idToNameMap: Record<string, string> | null = null;

  public async loadWorldCluster(
    centerMapId: string,
    render: Renderer,
    maxDepth = 1,
  ): Promise<WorldCluster> {
    await this.ensureIdMapLoaded();

    const centerName = this.idToNameMap![centerMapId];
    if (!centerName) throw new Error(`Map ID not found: ${centerMapId}`);

    const centerMapPath = `output/maps/${centerName}.json`;
    const centerMap = await this.loadMap(centerMapPath, render);

    const allPlacedMaps: PlacedMap[] = [{ map: centerMap, x: 0, y: 0 }];
    const visited = new Set<string>();
    visited.add(centerMapId);

    await this.loadConnectedMapsRecursive(
      centerMap,
      0,
      0,
      0,
      maxDepth,
      visited,
      allPlacedMaps,
      render,
    );

    let minX = 0,
      minY = 0,
      maxX = 0,
      maxY = 0;
    allPlacedMaps.forEach((pm) => {
      minX = Math.min(minX, pm.x);
      minY = Math.min(minY, pm.y);
      maxX = Math.max(maxX, pm.x + pm.map.width);
      maxY = Math.max(maxY, pm.y + pm.map.height);
    });

    const globalOffsetX = Math.abs(minX);
    const globalOffsetY = Math.abs(minY);

    allPlacedMaps.forEach((pm) => {
      pm.x += globalOffsetX;
      pm.y += globalOffsetY;
    });

    return {
      maps: allPlacedMaps,
      width: maxX - minX,
      height: maxY - minY,
      centerMapIndex: 0,
      globalOffsetX,
      globalOffsetY,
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
        this.loadJSON<LayoutItem[][]>(mapDef.mapPath),
        this.loadMapAssets(
          mapDef.primaryMetatilesPath,
          mapDef.secondaryMetatilesPath,
        ),
      ]);

      const map: GameMap = {
        definition: mapDef,
        layout,
        width: layout[0].length,
        height: layout.length,
        assets: assets, // assets já vem com { primary, secondary }
      };

      return map;
    })();

    this.mapCache.set(mapJsonPath, loadPromise);
    return loadPromise;
  }

  public async preloadSprite(
    key: string,
    path: string,
  ): Promise<HTMLImageElement> {
    if (this.spriteCache.has(key)) {
      return this.spriteCache.get(key)!;
    }

    const img = await this.loadImage(path);
    this.spriteCache.set(key, img);
    return img;
  }

  public getSprite(key: string) {
    const img = this.spriteCache.get(key);
    if (!img) {
      console.warn(
        `[Loader Warning] Sprite '${key}' não foi pre-carregado! Reações visuais podem falhar.`,
      );
      return new Image();
    }

    return img;
  }

  /**
   * Carrega os tilesets Primário e Secundário e unifica as paletas.
   */
  private async loadMapAssets(
    primaryPath: string,
    secondaryPath: string,
  ): Promise<{ primary: TilesetAssets; secondary: TilesetAssets }> {
    // Cache Key baseada na combinação dos dois paths
    const [primaryData, secondaryData] = await Promise.all([
      this.loadIndividualTileset(primaryPath),
      this.loadIndividualTileset(secondaryPath),
    ]);

    const mapPalettes: string[][] = [];

    for (let i = 0; i < 16; i++) {
      if (i < 6) {
        // Slots 0-5 sempre vêm do Primário
        mapPalettes[i] = primaryData.palettes[i];
      } else {
        // Slots 6-15: Tenta o Secundário, se falhar tenta o Primário (fallback)
        const secPal = secondaryData.palettes[i];
        if (this.isValidPalette(secPal)) {
          mapPalettes[i] = secPal;
        } else {
          const primPal = primaryData.palettes[i];
          mapPalettes[i] = this.isValidPalette(primPal) ? primPal : secPal;
        }
      }
    }

    const getCompleteColoredTiles = (
      cachedData: CachedTileset,
      palettes: Palette[],
    ) => {
      const result = [...cachedData.coloredTiles];

      palettes.forEach((palette, i) => {
        if (!result[i] && this.isValidPalette(palette)) {
          result[i] = createColoredTileset(cachedData.img, palette);
        }
      });
      return result;
    };

    const primaryColoredTiles = getCompleteColoredTiles(
      primaryData,
      mapPalettes,
    );
    const secondaryColoredTiles = getCompleteColoredTiles(
      secondaryData,
      mapPalettes,
    );

    return {
      primary: {
        path: primaryPath,
        img: primaryData.img,
        metatiles: primaryData.metatiles,
        palettes: mapPalettes,
        coloredTiles: primaryColoredTiles,
        totalTiles: (primaryData.img.width / 8) * (primaryData.img.height / 8),
      },
      secondary: {
        path: secondaryPath,
        img: secondaryData.img,
        metatiles: secondaryData.metatiles,
        palettes: mapPalettes,
        coloredTiles: secondaryColoredTiles,
        totalTiles:
          (secondaryData.img.width / 8) * (secondaryData.img.height / 8),
      },
    };
  }

  public clearCache() {
    this.mapCache.clear();
    this.mapAssetsCache.clear();
    console.log("[Loader] Cache cleared.");
  }

  public loadSpriteSheet(path: string): Promise<HTMLImageElement> {
    return this.loadImage(path);
  }

  private loadIndividualTileset(path: string): Promise<CachedTileset> {
    if (this.individualTilesetCache.has(path)) {
      return this.individualTilesetCache.get(path)!;
    }

    console.log(`[Loader] Loading and caching unique tileset:`, path);

    const loadPromise = (async () => {
      const imgPath = `${path}/tiles.png`;
      const outputPath = path.replace("./data", "./output");
      const metatilesPath = outputPath + "_metatiles.json";

      const [img, metatiles] = await Promise.all([
        this.loadImage(imgPath),
        this.loadJSON<MetatileDef[]>(metatilesPath),
      ]);

      const palettePromises = [];
      for (let i = 0; i < 16; i++) {
        const fileName = `${i.toString().padStart(2, "0")}.pal`;
        const palFileUrl = `${path}/palettes/${fileName}`;
        palettePromises.push(
          fetch(palFileUrl)
            .then((res) => (res.ok ? res.text() : null))
            .then((content) => (content ? parseJascPal(content) : [])),
        );
      }
      const rawPalettes = await Promise.all(palettePromises);

      const coloredTiles: HTMLCanvasElement[] = [];

      rawPalettes.forEach((palette, i) => {
        if (this.isValidPalette(palette)) {
          coloredTiles[i] = createColoredTileset(img, palette);
        }
      });

      return {
        path,
        img,
        metatiles,
        palettes: rawPalettes,
        coloredTiles,
      };
    })();

    this.individualTilesetCache.set(path, loadPromise);
    return loadPromise;
  }

  private isValidPalette(palette: Palette): boolean {
    if (!palette || palette.length === 0) return false;
    const visibleColors = palette.slice(1).map((color) => parseColor(color));

    const isAllBlack = visibleColors.every(
      (color) => color.r === 0 && color.g === 0 && color.b === 0,
    );
    if (isAllBlack) return false;
    const isAllDebugBlue = visibleColors.every(
      (color) => color.r === 0 && color.g === 0 && color.b === 255,
    );
    if (isAllDebugBlue) return false;
    const isAllDebugPink = visibleColors.every(
      (color) => color.r === 255 && color.g === 0 && color.b === 255,
    );
    if (isAllDebugPink) return false;

    return true;
  }

  private async ensureIdMapLoaded() {
    if (!this.idToNameMap) {
      this.idToNameMap = await this.loadJSON<Record<string, string>>(
        "output/map_id_to_name.json",
      );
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
    render: Renderer,
  ) {
    if (!parentMap.definition.connections) return;
    if (currentDepth >= maxDepth) return;

    const connectionPromises = parentMap.definition.connections.map(
      async (conn) => {
        if (visited.has(conn.map)) return;
        visited.add(conn.map);

        try {
          const neighborName = this.idToNameMap![conn.map];
          const connectedMapPath = `output/maps/${neighborName}.json`;
          const connectedMap = await this.loadMap(connectedMapPath, render);

          const [nX, nY] = CONNECTION_DIRECTIONS[conn.direction](
            parentMap.width,
            parentMap.height,
            connectedMap.width,
            connectedMap.height,
            conn.offset,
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
            render,
          );
        } catch (error) {
          console.error(`Failed to load connection ${conn.map}`, error);
        }
      },
    );

    await Promise.all(connectionPromises);
  }

  public loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load image from ${src}`));
      img.src = src;
    });
  }

  public async loadJSON<T>(src: string): Promise<T> {
    if (this.jsonCache.has(src)) {
      return this.jsonCache.get(src)!;
    }

    const response = await fetch(src);
    if (!response.ok)
      throw new Error(
        `Failed to load JSON from ${src}: ${response.status} ${response.statusText}`,
      );

    this.jsonCache.set(src, response.json());

    return this.jsonCache.get(src)!;
  }
}

export const assetLoader = new AssetLoader();
