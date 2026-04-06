import { MetatileDef, GameMap, EntityState, Direction } from "../types";
import { assetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { NUM_TILES_IN_PRIMARY } from "./constants";

/**
 * Classe auxiliar responsavel pela logica de desenho mais complexa (metatiles, sprites, etc).
 */
export class Drawer {
  static drawMetatile(
    fgCtx: CanvasRenderingContext2D,
    bgCtx: CanvasRenderingContext2D,
    map: GameMap,
    globalMetatileID: number,
    x: number,
    y: number,
  ) {
    let definition: MetatileDef;

    if (globalMetatileID < NUM_TILES_IN_PRIMARY) {
      definition = map.assets.primary.metatiles[globalMetatileID];
    } else {
      definition =
        map.assets.secondary.metatiles[globalMetatileID - NUM_TILES_IN_PRIMARY];
    }

    if (!definition) {
      bgCtx.fillStyle = "magenta";
      bgCtx.fillRect(x, y, 16, 16);
      console.warn(`Definição de metatile não encontrada para ID ${globalMetatileID}`);
      return;
    }

    this.drawLayer(bgCtx, map, definition.layers.bottom, x, y);

    /**
     * Logica para determinar em qual camada (background e foreground) desenhar a camada de cima da metatile, baseada no Layer Type definido nos atributos da metatile.
     * Nao sei dizer se essa eh a forma correta de interpretar o Layer Type. Cheguei nesse resultado por tentativa e erro.
     */
    if (definition.layerType === 0) {
      this.drawLayer(fgCtx, map, definition.layers.top, x, y);
    } else {
      this.drawLayer(bgCtx, map, definition.layers.top, x, y);
    }

    // const currentLayoutItem = map.layout[Math.floor(y / 16)][Math.floor(x / 16)];
    // this.drawMetatileInfo(fgCtx, x, y, globalMetatileID.toString());
  }

  public static drawLayer(
    canvasCtx: CanvasRenderingContext2D,
    map: GameMap,
    tiles: number[],
    x: number,
    y: number,
  ) {
    this.drawSubTile(canvasCtx, map, tiles[0], x, y);
    this.drawSubTile(canvasCtx, map, tiles[1], x + 8, y);
    this.drawSubTile(canvasCtx, map, tiles[2], x, y + 8);
    this.drawSubTile(canvasCtx, map, tiles[3], x + 8, y + 8);
  }

  private static drawMetatileInfo(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    data: string,
  ) {
    // desenha o ID da metatile em cima
    // add um fundo branco transparente para o texto para melhorar a legibilidade
    ctx.fillStyle = "white";
    ctx.globalAlpha = 0.1;
    ctx.fillRect(x, y, 16, 16);
    ctx.globalAlpha = 1.0;
    ctx.font = "8px Arial";
    ctx.fillStyle = "black";
    ctx.fillText(data, x + 2, y + 10);
    // adiciona um retângulo ao redor da metatile para facilitar a visualização dos limites
    ctx.strokeStyle = "red";
    ctx.strokeRect(x, y, 16, 16);
  }

  private static drawSubTile(
    canvasCtx: CanvasRenderingContext2D,
    map: GameMap,
    tileValue: number,
    destX: number,
    destY: number,
  ) {
    const rawTileId = tileValue & 0x3ff; // Bits 0-9 para o ID do tile (0-1023)
    const hFlip = !!(tileValue & 0x400); // Bit 10
    const vFlip = !!(tileValue & 0x800); // Bit 11
    const paletteId = (tileValue >> 12) & 0xf; // Bits 12-15 para a paleta (0-15)

    if (rawTileId === 0) return; // Tile vazio, nada para desenhar

    let img: HTMLImageElement | HTMLCanvasElement;
    let localX = 0;
    let localY = 0;
    const tilesPerRow = 16;

    if (rawTileId < NUM_TILES_IN_PRIMARY) {
      img = map.assets.primary.coloredTiles[paletteId]!;

      if (!img) {
        console.warn(`Paleta ${paletteId} não encontrada para tile ${rawTileId} na primary, usando fallback`);
        img = map.assets.primary.coloredTiles.find((canvas) => canvas !== undefined)!;
      }

      localX = (rawTileId % tilesPerRow) * 8;
      localY = Math.floor(rawTileId / tilesPerRow) * 8;
    } else {
      img = map.assets.secondary.coloredTiles[paletteId]!;

      if (!img) {
        console.warn(
          `Paleta ${paletteId} não encontrada para tile ${rawTileId}, usando fallback`,
        );
        img = map.assets.secondary.coloredTiles.find(
          (canvas) => canvas !== undefined,
        )!;
      }
      const normalizedId = rawTileId - NUM_TILES_IN_PRIMARY;
      localX = (normalizedId % tilesPerRow) * 8;
      localY = Math.floor(normalizedId / tilesPerRow) * 8;
    }

    if (!hFlip && !vFlip) {
      canvasCtx.drawImage(img, localX, localY, 8, 8, destX, destY, 8, 8);
      return;
    }

    canvasCtx.save();
    canvasCtx.translate(destX + 4, destY + 4); // centro da tile = 4,4
    canvasCtx.scale(hFlip ? -1 : 1, vFlip ? -1 : 1);

    canvasCtx.drawImage(
      img,
      localX, localY,
      8, 8,
      -4, -4,
      8, 8, 
    );

    canvasCtx.restore();
  }

  static drawSprite(ctx: CanvasRenderingContext2D, entity: EntityState) {
    const { image, sx, sy, width, height, x, y, flip } = entity;
    if (!image) return;

    ctx.save();

    if (flip) {
      ctx.translate(x + width, y);
      ctx.scale(-1, 1);
      ctx.drawImage(image, sx, sy, width, height, 0, 0, width, height);
    } else {
      ctx.drawImage(image, sx, sy, width, height, x, y, width, height);
    }

    ctx.restore();
  }

  /**
   * Responsavel por desenhar frames animados de tiles animadas. A logica muda pois cada frame da animacao tem um png proprio.
   * @param ctx - canvas onde desenhar
   * @param image - imagem da tile animada (cada frame da animacao tem um png proprio)
   * @param x - coordenada x onde desenhar a tile animada
   * @param y - coordenada y onde desenhar a tile animada
   */
  static drawAnimatedFrame(
    ctx: CanvasRenderingContext2D,
    image: HTMLImageElement,
    x: number,
    y: number,
    srcY: number = 0,
  ) {
    ctx.drawImage(image, 0, srcY, 16, 16, x, y, 16, 16);
  }

  static drawWarpArrow(
    ctx: CanvasRenderingContext2D,
    dir: Direction,
    x: number,
    y: number,
    camera: Camera,
  ) {
    const img = assetLoader.getSprite("arrow");
    if (!img) return;

    const frameIndex = Math.floor(performance.now()/ 500) % 2; // alterna entre os dois frames a cada 500ms
    const dirRowMap = {
      'up': 0,
      'down': 2,
      'left': 4,
      'right': 6,
    };

    const srcY = (dirRowMap[dir] + frameIndex) * 16;
    const screenX = Math.floor(x - camera.x);
    const screenY = Math.floor(y - camera.y);

    ctx.drawImage(img, 0, srcY, 16, 16, screenX, screenY, 16, 16);
  }
}
