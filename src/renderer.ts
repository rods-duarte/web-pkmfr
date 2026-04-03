import {
  AnimatedTileInstance,
  Direction,
  GameMap,
  TerrainOverlay,
  WarpArrow,
  WorldCanvas,
  WorldCluster,
} from "../types";
import { assetLoader, AssetLoader } from "./asset-loader";
import { Camera } from "./camera";
import { QuadrantAnim } from "./config/animations";
import { NUM_TILES_IN_PRIMARY } from "./constants";
import { Drawer } from "./drawer";
import { EffectManager } from "./effects";
import EntityManager from "./entity-manager";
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
  private fadeAlpha: number = 0; // 0 = totalmente transparente, 1 = totalmente
  private entityManager: EntityManager;

  private canvasPool: HTMLCanvasElement[] = [];

  constructor(
    canvasId: string,
    width: number,
    height: number,
    entityManager: EntityManager,
  ) {
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement;
    canvas.width = width;
    canvas.height = height;
    this.ctx = canvas.getContext("2d")!;
    this.tileAnimator = new TileAnimator();
    this.entityManager = entityManager;

    this.offscreenBackground = document.createElement("canvas");
    this.offscreenForeground = document.createElement("canvas");
  }

  public setWorld(cluster: WorldCluster, delta: number, camera?: Camera) {
    console.log("[Renderer] Setting world cluster...");
    const { bg, fg } = this.prepareWorldCanvas(cluster, delta, camera);

    if (this.offscreenBackground) {
      this.releaseCanvas(this.offscreenBackground);
    }

    if (this.offscreenForeground) {
      this.releaseCanvas(this.offscreenForeground);
    }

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
  public prepareWorldCanvas(
    cluster: WorldCluster,
    delta: number,
    camera?: Camera,
  ): WorldCanvas {
    this.tileAnimator.update(delta);
    this.activeAnimations = [];

    const widthPixels = cluster.width * 16;
    const heightPixels = cluster.height * 16;

    const bgCanvas = this.acquireCanvas(widthPixels, heightPixels);
    const fgCanvas = this.acquireCanvas(widthPixels, heightPixels);
    bgCanvas.width = widthPixels;
    bgCanvas.height = heightPixels;
    fgCanvas.width = widthPixels;
    fgCanvas.height = heightPixels;

    const bgContext = bgCanvas.getContext("2d")!;
    const fgContext = fgCanvas.getContext("2d")!;

    bgContext.imageSmoothingEnabled = false;
    fgContext.imageSmoothingEnabled = false;

    console.log("[Renderer] Preparing world canvas...");

    bgContext.fillStyle = "black";
    bgContext.fillRect(0, 0, widthPixels, heightPixels);

    cluster.maps.forEach((placedMap) => {
      const { map, x, y } = placedMap;
      const destX = x * 16;
      const destY = y * 16;

      if (map.prerenderedCanvas) {
        console.log(
          `[Renderer] Drawing prerendered canvas for map ${map.definition.id} at (${x}, ${y})`,
        );
        bgContext.drawImage(map.prerenderedCanvas.bg, destX, destY);
        fgContext.drawImage(map.prerenderedCanvas.fg, destX, destY);
      }
      this.prerenderMapAsync(map);

      let startTx = 0;
      let startTy = 0;
      let endTx = map.width;
      let endTy = map.height;

      if (camera) {
        const camRelX = camera.x - destX;
        const camRelY = camera.y - destY;

        // Margem de segurança de 2 tiles para não ver borda preta
        const margin = 2;

        startTx = Math.max(0, Math.floor(camRelX / 16) - margin);
        startTy = Math.max(0, Math.floor(camRelY / 16) - margin);

        endTx = Math.min(
          map.width,
          Math.ceil((camRelX + camera.width) / 16) + margin,
        );
        endTy = Math.min(
          map.height,
          Math.ceil((camRelY + camera.height) / 16) + margin,
        );
      }

      for (let my = startTy; my < endTy; my++) {
        for (let mx = startTx; mx < endTx; mx++) {
          const metatileId = map.layout[my][mx].id;
          const px = destX + mx * 16;
          const py = destY + my * 16;

          const config = this.tileAnimator.getConfig(metatileId);
          if (config?.backgroundMetatileId) {
            Drawer.drawMetatile(
              fgContext,
              bgContext,
              map,
              config.backgroundMetatileId,
              px,
              py,
            );
          } else {
            Drawer.drawMetatile(fgContext, bgContext, map, metatileId, px, py);
          }
        }
      }
    });

    this.scanAnimationsAsync(cluster);
    return { bg: bgCanvas, fg: fgCanvas };
  }

  private scanAnimationsAsync(cluster: WorldCluster) {
    let mapIndex = 0;
    let currentY = 0;
    const ROWS_PER_FRAME = 20;

    const processChunk = () => {
      const startParams = performance.now();

      let rowsProcessed = 0;

      while (mapIndex < cluster.maps.length) {
        const placedMap = cluster.maps[mapIndex];
        const { map, x, y } = placedMap;
        const destX = x * 16;
        const destY = y * 16;

        while (currentY < map.height) {
          for (let mx = 0; mx < map.width; mx++) {
            const metatileId = map.layout[currentY][mx].id;
            const config = this.tileAnimator.getConfig(metatileId);

            if (config) {
              const px = destX + mx * 16;
              const py = destY + currentY * 16;

              this.activeAnimations.push({
                globalX: px,
                globalY: py,
                metatileId,
              });
            }
          }
          currentY++;
          rowsProcessed++;

          if (rowsProcessed >= ROWS_PER_FRAME) {
            requestAnimationFrame(processChunk);
            return;
          }
        }
        mapIndex++;
        currentY = 0;
      }
      console.log("Todas as animacoes foram carregadas.");
    };

    processChunk();
  }

  public render(
    camera: Camera,
    player: Player,
    effectManager: EffectManager,
    activeOverlay: TerrainOverlay | null,
    activeWarpArrow: WarpArrow | null,
  ) {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

    // draw background
    this.ctx.drawImage(
      this.offscreenBackground,
      camera.x,
      camera.y,
      camera.width,
      camera.height,
      0,
      0,
      this.ctx.canvas.width,
      this.ctx.canvas.height,
    );

    this.ctx.save();

    // draw active animations on top of background but below player and foreground
    this.renderActiveAnimations(camera);

    // draw effects (e.g: door opening) below player
    effectManager.draw(this.ctx, camera, "below");

    // draw player and entities
    const renderStates = this.entityManager.getRenderStates();
    if (player.isVisible) {
      if (player.z > 0) {
        const shadowImg = assetLoader.getSprite("shadow_medium");
        if (shadowImg) {
          const shadowX = Math.floor(player.x - camera.x);
          const shadowY = Math.floor(player.y - camera.y) + 8;
          this.ctx.drawImage(shadowImg, shadowX, shadowY);
        }
      }

      renderStates.push(player.getState()!);
    }

    this.ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    renderStates
      .sort((a, b) => a!.y - b!.y)
      .forEach((eState) => {
        Drawer.drawSprite(this.ctx, eState!);
      });

    this.ctx.restore();

    // draw player overlay
    if (activeOverlay) {
      const img = assetLoader.getSprite(activeOverlay.id);
      const screenX = Math.floor(activeOverlay.x - camera.x);
      const screenY = Math.floor(activeOverlay.y - camera.y);

      this.ctx.drawImage(img, 0, 0, 16, 16, screenX, screenY, 16, 16);
    }

    // draw effects (e.g: grass rustle) above player
    effectManager.draw(this.ctx, camera, "above");

    // draw foreground
    this.ctx.drawImage(
      this.offscreenForeground,
      camera.x,
      camera.y,
      camera.width,
      camera.height,
      0,
      0,
      this.ctx.canvas.width,
      this.ctx.canvas.height,
    );

    if (activeWarpArrow) {
      Drawer.drawWarpArrow(
        this.ctx,
        activeWarpArrow.dir,
        activeWarpArrow.x,
        activeWarpArrow.y,
        camera,
      );
    }

    // draw fade effect
    if (this.fadeAlpha > 0) {
      this.ctx.fillStyle = `rgba(0, 0, 0, ${this.fadeAlpha})`;
      this.ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    }
  }

  public fadeOut(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();

      const animate = (time: number) => {
        const elapsed = time - start;
        this.fadeAlpha = Math.min(elapsed / ms, 1);

        if (elapsed < ms) {
          requestAnimationFrame(animate);
        } else {
          this.fadeAlpha = 1;
          resolve();
        }
      };

      requestAnimationFrame(animate);
    });
  }

  public fadeIn(ms: number): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();

      const animate = (time: number) => {
        const elapsed = time - start;
        this.fadeAlpha = 1 - Math.min(elapsed / ms, 1);

        if (elapsed < ms) {
          requestAnimationFrame(animate);
        } else {
          this.fadeAlpha = 0;
          resolve();
        }
      };

      requestAnimationFrame(animate);
    });
  }

  public renderCanvas(canvas: HTMLCanvasElement | HTMLCanvasElement[]) {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);

    if (Array.isArray(canvas)) {
      let offsetX = 0;

      canvas.forEach((c) => {
        this.ctx.drawImage(c, offsetX, 0);
        offsetX += c.width;
      });
    } else {
      this.ctx.drawImage(canvas, 0, 0);
    }
  }

  public prerenderMapAsync(map: GameMap): Promise<void> | undefined {
    if (map.prerenderedCanvas) return;

    console.log(`[Renderer] Creating cache for map ${map.definition.id}...`);

    const width = map.width * 16;
    const height = map.height * 16;

    const bgCanvas = document.createElement("canvas");
    const fgCanvas = document.createElement("canvas");
    bgCanvas.width = width;
    bgCanvas.height = height;
    fgCanvas.width = width;
    fgCanvas.height = height;

    const bgCtx = bgCanvas.getContext("2d", { alpha: false })!; // Otimização: alpha false no BG
    const fgCtx = fgCanvas.getContext("2d")!;

    const ROWS_PER_FRAME = 20;
    let currentY = 0;

    return new Promise((resolve) => {
      const processChunk = () => {
        let rowsProcessed = 0;

        while (currentY < map.height && rowsProcessed < ROWS_PER_FRAME) {
          for (let x = 0; x < map.width; x++) {
            const metatileId = map.layout[currentY][x].id;
            const px = x * 16;
            const py = currentY * 16;

            // Desenha no canvas temporário
            Drawer.drawMetatile(fgCtx, bgCtx, map, metatileId, px, py);
          }
          currentY++;
          rowsProcessed++;
        }

        if (currentY < map.height) {
          requestAnimationFrame(processChunk);
        } else {
          map.prerenderedCanvas = { bg: bgCanvas, fg: fgCanvas };
          console.log(`[Renderer] Cache done for map ${map.definition.id}.`);
          resolve();
        }
      };
      processChunk();
    });
  }

  private renderActiveAnimations(camera: Camera) {
    const camLeft = camera.x;
    const camRight = camera.x + camera.width;
    const camTop = camera.y;
    const camBottom = camera.y + camera.height;

    for (const anim of this.activeAnimations) {
      if (
        anim.globalX + 16 < camLeft ||
        anim.globalX > camRight ||
        anim.globalY + 16 < camTop ||
        anim.globalY > camBottom
      ) {
        continue; // pular animações fora da tela
      }

      const config = this.tileAnimator.getConfig(anim.metatileId);

      if (config) {
        const screenX = Math.floor(anim.globalX - camera.x);
        const screenY = Math.floor(anim.globalY - camera.y);

        const drawLayers = (
          layers: QuadrantAnim[] | undefined,
          offsetX: number,
          offsetY: number,
        ) => {
          if (!layers) return;

          layers.forEach((layer) => {
            this.drawQuadrant(
              this.ctx,
              layer.sourceId,
              layer,
              screenX + offsetX,
              screenY + offsetY,
            );
          });
        };

        drawLayers(config.tl, 0, 0);
        drawLayers(config.tr, 8, 0);
        drawLayers(config.bl, 0, 8);
        drawLayers(config.br, 8, 8);
      }
    }
  }

  private drawQuadrant(
    ctx: CanvasRenderingContext2D,
    sourceId: string,
    quadrant: QuadrantAnim,
    destX: number,
    destY: number,
  ) {
    const img = this.tileAnimator.getFrameImage(sourceId);
    const { hFlip, vFlip } = quadrant;
    const centerX = destX + 4;
    const centerY = destY + 4;

    if (img) {
      if (!hFlip && !vFlip) {
        ctx.drawImage(
          img,
          quadrant.srcX,
          quadrant.srcY,
          8,
          8,
          destX,
          destY,
          8,
          8,
        );
        return;
      }

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.scale(hFlip ? -1 : 1, vFlip ? -1 : 1);

      ctx.drawImage(img, quadrant.srcX, quadrant.srcY, 8, 8, -4, -4, 8, 8);
      ctx.restore();
    }
  }

  private acquireCanvas(width: number, height: number): HTMLCanvasElement {
    let canvas = this.canvasPool.pop();

    if (!canvas) {
      console.log(`[Renderer] Allocating new Canvas in memory...`);
      canvas = document.createElement("canvas");
    }

    canvas.width = width;
    canvas.height = height;

    return canvas;
  }

  public releaseCanvas(canvas: HTMLCanvasElement) {
    this.canvasPool.push(canvas);
  }

  static getMetatileDef(map: GameMap, metatileId: number) {
    if (metatileId < NUM_TILES_IN_PRIMARY)
      return map.assets.primary.metatiles[metatileId];

    return map.assets.secondary.metatiles[metatileId - NUM_TILES_IN_PRIMARY];
  }
}
