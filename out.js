var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// src/palette.ts
function parseJascPal(fileContent) {
  const lines = fileContent.split("\n").map((line) => line.trim()).filter((line) => line.length > 0);
  if (lines[0] !== "JASC-PAL" && lines[1] !== "0100") {
    throw new Error("Invalid JASC-PAL file format");
  }
  const colorCount = parseInt(lines[2]);
  if (isNaN(colorCount) || colorCount <= 0) {
    throw new Error("Invalid color count in JASC-PAL file");
  }
  const palette = [];
  for (let i = 3; i < 3 + colorCount; i++) {
    const [r, g, b] = lines[i].split(" ").map(Number);
    palette.push(`rgb(${r}, ${g}, ${b})`);
  }
  return palette;
}
function createColoredTileset(baseImage, palette) {
  const canvas = document.createElement("canvas");
  canvas.width = baseImage.width;
  canvas.height = baseImage.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(baseImage, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imgData.data;
  const uniqueGrays = /* @__PURE__ */ new Set();
  for (let i = 0; i < data.length; i += 4) {
    uniqueGrays.add(data[i]);
  }
  const sortedGrays = Array.from(uniqueGrays).sort((a, b) => b - a);
  const grayToIndex = /* @__PURE__ */ new Map();
  let currentIndex = 0;
  let previousVal = sortedGrays[0];
  grayToIndex.set(previousVal, 0);
  for (let i = 1; i < sortedGrays.length; i++) {
    const currentVal = sortedGrays[i];
    if (Math.abs(currentVal - previousVal) > 8) {
      currentIndex++;
    }
    grayToIndex.set(currentVal, currentIndex);
    previousVal = currentVal;
  }
  for (let i = 0; i < data.length; i += 4) {
    const grayValue = data[i];
    let paletteIndex = grayToIndex.get(grayValue) ?? 0;
    if (paletteIndex > 15) paletteIndex = 15;
    if (paletteIndex === 0) {
      data[i + 3] = 0;
    } else if (paletteIndex < palette.length) {
      const color = palette[paletteIndex];
      if (color) {
        const { r, g, b } = parseColor(color);
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
function parseColor(color) {
  if (color.startsWith("rgb")) {
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      return { r: parseInt(match[0], 10), g: parseInt(match[1], 10), b: parseInt(match[2], 10) };
    }
  }
  if (color.startsWith("#")) {
    const hex = color.replace(/^#?([a-f\d])([a-f\d])([a-f\d])$/i, (m, r, g, b) => r + r + g + g + b + b);
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : { r: 0, g: 0, b: 0 };
  }
  return { r: 0, g: 0, b: 0 };
}

// src/map-drawer.ts
var PRIMARY_LIMIT = 640;
var MapDrawer = class {
  static drawMetatile(canvasCtx, map, globalMetatileID, x, y) {
    let definition;
    if (globalMetatileID < PRIMARY_LIMIT) {
      definition = map.assets.primary.metatiles[globalMetatileID];
    } else {
      definition = map.assets.secondary.metatiles[globalMetatileID - PRIMARY_LIMIT];
    }
    if (!definition) return;
    this.drawLayer(canvasCtx, map, definition.layers.bottom, x, y);
    this.drawLayer(canvasCtx, map, definition.layers.top, x, y);
    canvasCtx.fillStyle = "black";
    canvasCtx.font = "8px Arial";
    canvasCtx.fillText(globalMetatileID.toString(), x + 2, y + 10);
    canvasCtx.strokeStyle = "red";
    canvasCtx.strokeRect(x, y, 16, 16);
  }
  static drawLayer(canvasCtx, map, tiles, x, y) {
    this.drawSubTile(canvasCtx, map, tiles[0], x, y);
    this.drawSubTile(canvasCtx, map, tiles[1], x + 8, y);
    this.drawSubTile(canvasCtx, map, tiles[2], x, y + 8);
    this.drawSubTile(canvasCtx, map, tiles[3], x + 8, y + 8);
  }
  static drawSubTile(canvasCtx, map, tileValue, destX, destY) {
    const rawTileId = tileValue & 1023;
    const hFlip = !!(tileValue & 1024);
    const vFlip = !!(tileValue & 2048);
    const paletteId = tileValue >> 12 & 15;
    if (rawTileId === 0) return;
    let img;
    let localX = 0;
    let localY = 0;
    const tilesPerRow = 16;
    if (rawTileId < map.assets.primary.totalTiles) {
      img = map.assets.primary.coloredTiles[paletteId];
      localX = rawTileId % tilesPerRow * 8;
      localY = Math.floor(rawTileId / tilesPerRow) * 8;
    } else {
      img = map.assets.secondary.coloredTiles[paletteId];
      if (!img) {
        console.log(`Paleta ${paletteId} n\xE3o encontrada para tile ${rawTileId}, usando fallback`);
        img = map.assets.secondary.coloredTiles.find((canvas) => canvas !== void 0);
      }
      const normalizedId = rawTileId - map.assets.primary.totalTiles;
      localX = normalizedId % tilesPerRow * 8;
      localY = Math.floor(normalizedId / tilesPerRow) * 8;
    }
    canvasCtx.save();
    canvasCtx.translate(destX + 4, destY + 4);
    canvasCtx.scale(hFlip ? -1 : 1, vFlip ? -1 : 1);
    canvasCtx.drawImage(
      img,
      localX,
      localY,
      8,
      8,
      -4,
      -4,
      8,
      8
    );
    canvasCtx.restore();
  }
};

// src/asset-loader.ts
var CONNECTION_DIRECTIONS = {
  up: (_cw, _ch, _nw, nh, offset) => [offset, -nh],
  down: (_cw, ch, _nw, _nh, offset) => [offset, ch],
  left: (_cw, _ch, nw, _nh, offset) => [-nw, offset],
  right: (cw, _ch, _nw, _nh, offset) => [cw, offset]
};
var AssetLoader = class {
  constructor() {
    // Cache agora armazena o par de assets carregados para um mapa
    __publicField(this, "mapAssetsCache", /* @__PURE__ */ new Map());
    __publicField(this, "mapCache", /* @__PURE__ */ new Map());
    __publicField(this, "idToNameMap", null);
  }
  async loadWorldCluster(centerMapId, maxDepth = 1) {
    await this.ensureIdMapLoaded();
    const centerName = this.idToNameMap[centerMapId];
    if (!centerName) throw new Error(`Map ID not found: ${centerMapId}`);
    const centerMapPath = `output/maps/${centerName}.json`;
    const centerMap = await this.loadMap(centerMapPath);
    const allPlacedMaps = [{ map: centerMap, x: 0, y: 0 }];
    const visited = /* @__PURE__ */ new Set();
    visited.add(centerMapId);
    await this.loadConnectedMapsRecursive(centerMap, 0, 0, 0, maxDepth, visited, allPlacedMaps);
    let minX = 0, minY = 0, maxX = 0, maxY = 0;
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
      globalOffsetY
    };
  }
  loadMap(mapJsonPath) {
    if (this.mapCache.has(mapJsonPath)) {
      return this.mapCache.get(mapJsonPath);
    }
    const loadPromise = (async () => {
      const mapDef = await this.loadJSON(mapJsonPath);
      const [layout, assets] = await Promise.all([
        this.loadJSON(mapDef.mapPath),
        this.loadMapAssets(mapDef.primaryMetatilesPath, mapDef.secondaryMetatilesPath)
      ]);
      const map = {
        definition: mapDef,
        layout,
        width: layout[0].length,
        height: layout.length,
        assets
        // assets já vem com { primary, secondary }
      };
      return map;
    })();
    this.mapCache.set(mapJsonPath, loadPromise);
    return loadPromise;
  }
  /**
   * Carrega os tilesets Primário e Secundário e unifica as paletas.
   */
  async loadMapAssets(primaryPath, secondaryPath) {
    const cacheKey = `${primaryPath}|${secondaryPath}`;
    if (this.mapAssetsCache.has(cacheKey)) {
      return this.mapAssetsCache.get(cacheKey);
    }
    console.log(`[Loader] Loading assets for map: P=${primaryPath}, S=${secondaryPath}`);
    const primaryImgPath = `${primaryPath}/tiles.png`;
    const secondaryImgPath = `${secondaryPath}/tiles.png`;
    const primaryOutputPath = primaryPath.replace("./data", "./output");
    const secondaryOutputPath = secondaryPath.replace("./data", "./output");
    const primaryMetatilesPath = primaryOutputPath + "_metatiles.json";
    const secondaryMetatilesPath = secondaryOutputPath + "_metatiles.json";
    const [pImg, sImg, pMetatiles, sMetatiles] = await Promise.all([
      this.loadImage(primaryImgPath),
      this.loadImage(secondaryImgPath),
      this.loadJSON(primaryMetatilesPath),
      this.loadJSON(secondaryMetatilesPath)
    ]);
    const fetchPalettes = async (basePath) => {
      const promises = [];
      for (let i = 0; i < 16; i++) {
        const fileName = `${i.toString().padStart(2, "0")}.pal`;
        const palFileUrl = `${basePath}/palettes/${fileName}`;
        promises.push(
          fetch(palFileUrl).then((res) => res.ok ? res.text() : null).then((content) => content ? parseJascPal(content) : [])
        );
      }
      return Promise.all(promises);
    };
    const [primaryPalettesRaw, secondaryPalettesRaw] = await Promise.all([
      fetchPalettes(primaryPath),
      fetchPalettes(secondaryPath)
    ]);
    const mapPalettes = [];
    for (let i = 0; i < 16; i++) {
      if (i < 6) {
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
    const primaryColoredTiles = [];
    const secondaryColoredTiles = [];
    mapPalettes.forEach((palette, i) => {
      if (palette && palette.length > 0) {
        primaryColoredTiles[i] = createColoredTileset(pImg, palette);
        secondaryColoredTiles[i] = createColoredTileset(sImg, palette);
      }
    });
    const result = {
      primary: {
        path: primaryPath,
        img: pImg,
        metatiles: pMetatiles,
        palettes: mapPalettes,
        // Compartilha o mesmo array de paletas
        coloredTiles: primaryColoredTiles,
        totalTiles: pImg.width / 8 * (pImg.height / 8)
        // Se precisar de hard limit 640, coloque aqui
      },
      secondary: {
        path: secondaryPath,
        img: sImg,
        metatiles: sMetatiles,
        palettes: mapPalettes,
        // Compartilha o mesmo array de paletas
        coloredTiles: secondaryColoredTiles,
        totalTiles: sImg.width / 8 * (sImg.height / 8)
      }
    };
    this.mapAssetsCache.set(cacheKey, result);
    return result;
  }
  preloadNeighbors(centerMap) {
    if (!centerMap.definition.connections) return;
  }
  clearCache() {
    this.mapCache.clear();
    this.mapAssetsCache.clear();
    console.log("[Loader] Cache cleared.");
  }
  loadSpriteSheet(path) {
    return this.loadImage(path);
  }
  isValidPalette(palette) {
    if (!palette || palette.length === 0) return false;
    const visibleColors = palette.slice(1).map((color) => parseColor(color));
    const isAllBlack = visibleColors.every((color) => color.r === 0 && color.g === 0 && color.b === 0);
    if (isAllBlack) return false;
    const isAllDebugBlue = visibleColors.every((color) => color.r === 0 && color.g === 0 && color.b === 255);
    if (isAllDebugBlue) return false;
    const isAllDebugPink = visibleColors.every((color) => color.r === 255 && color.g === 0 && color.b === 255);
    if (isAllDebugPink) return false;
    return true;
  }
  async ensureIdMapLoaded() {
    if (!this.idToNameMap) {
      this.idToNameMap = await this.loadJSON("output/map_id_to_name.json");
    }
  }
  async loadConnectedMapsRecursive(parentMap, parentX, parentY, currentDepth, maxDepth, visited, accumulator) {
    if (!parentMap.definition.connections) return;
    if (currentDepth >= maxDepth) return;
    const connectionPromises = parentMap.definition.connections.map(async (conn) => {
      if (visited.has(conn.map)) return;
      visited.add(conn.map);
      try {
        const neighborName = this.idToNameMap[conn.map];
        const connectedMapPath = `output/maps/${neighborName}.json`;
        const connectedMap = await this.loadMap(connectedMapPath);
        const [nX, nY] = CONNECTION_DIRECTIONS[conn.direction](
          parentMap.width,
          parentMap.height,
          connectedMap.width,
          connectedMap.height,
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
  prerenderMapStaticLayer(map) {
    const canvas = document.createElement("canvas");
    canvas.width = map.width * 16;
    canvas.height = map.height * 16;
    const ctx = canvas.getContext("2d");
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const metatileId = map.layout[y][x];
        MapDrawer.drawMetatile(ctx, map, metatileId, x * 16, y * 16);
      }
    }
    return canvas;
  }
  loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`Failed to load image from ${src}`));
      img.src = src;
    });
  }
  async loadJSON(src) {
    const response = await fetch(src);
    if (!response.ok) throw new Error(`Failed to load JSON from ${src}: ${response.status} ${response.statusText}`);
    return response.json();
  }
};
var assetLoader = new AssetLoader();

// src/camera.ts
var Camera = class {
  constructor(width, height) {
    __publicField(this, "x", 0);
    __publicField(this, "y", 0);
    __publicField(this, "width");
    __publicField(this, "height");
    __publicField(this, "mapWidth", 0);
    __publicField(this, "mapHeight", 0);
    this.width = width;
    this.height = height;
  }
  setMapSize(mapWidth, mapHeight) {
    this.mapWidth = mapWidth;
    this.mapHeight = mapHeight;
  }
  follow(targetX, targetY) {
    let desiredX = targetX - this.width / 2;
    let desiredY = targetY - this.height / 2;
    this.x = Math.max(0, Math.min(desiredX, this.mapWidth - this.width));
    this.y = Math.max(0, Math.min(desiredY, this.mapHeight - this.height));
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
  }
  isVisible(objX, objY, objWidth, objHeight) {
    return objX + objWidth > this.x && objX < this.x + this.width && objY + objHeight > this.y && objY < this.y + this.height;
  }
};

// src/input.ts
var InputHandler = class {
  constructor() {
    __publicField(this, "keys", /* @__PURE__ */ new Set());
    window.addEventListener("keydown", (e) => this.keys.add(e.key));
    window.addEventListener("keyup", (e) => this.keys.delete(e.key));
  }
  isKeyPressed(key) {
    return this.keys.has(key);
  }
};

// src/animator.ts
var CharAnimator = class {
  constructor() {
    __publicField(this, "currentFrame", 0);
    __publicField(this, "frameTimer", 0);
    __publicField(this, "isMoving", false);
    __publicField(this, "direction", "down");
    __publicField(this, "stepAlternate", false);
    __publicField(this, "FRAMES_PER_ANIMATION", 4);
    __publicField(this, "FRAME_DELAY_WAK", 8);
    __publicField(this, "FRAME_DELAY_RUN", 4);
  }
  update(dt, isMoving, direction, movementType) {
    this.isMoving = isMoving;
    this.direction = direction;
    if (!this.isMoving) {
      this.currentFrame = 0;
      this.frameTimer = 0;
      return;
    }
    const delay = movementType === "run" ? this.FRAME_DELAY_RUN : this.FRAME_DELAY_WAK;
    this.frameTimer++;
    if (this.frameTimer >= delay) {
      this.frameTimer = 0;
      this.currentFrame = (this.currentFrame + 1) % this.FRAMES_PER_ANIMATION;
    }
  }
  getFrame(spritesheet) {
    const w = 16;
    const h = 32;
    let spriteIndex = 0;
    let flip = false;
    if (this.direction === "down") {
      if (!this.isMoving) {
        spriteIndex = 0;
      } else {
        const walkCycle = [0, 3, 0, 4];
        spriteIndex = walkCycle[this.currentFrame];
      }
    } else if (this.direction === "up") {
      if (!this.isMoving) {
        spriteIndex = 1;
      } else {
        const walkCycle = [1, 5, 1, 6];
        spriteIndex = walkCycle[this.currentFrame];
      }
    } else if (this.direction === "left") {
      flip = false;
      if (!this.isMoving) {
        spriteIndex = 2;
      } else {
        const walkCycle = [2, 7, 2, 8];
        spriteIndex = walkCycle[this.currentFrame];
      }
    } else if (this.direction === "right") {
      flip = true;
      if (!this.isMoving) {
        spriteIndex = 2;
      } else {
        const walkCycle = [2, 7, 2, 8];
        spriteIndex = walkCycle[this.currentFrame];
      }
    }
    return {
      sx: spriteIndex * w,
      sy: 0,
      flip
    };
  }
};

// src/player.ts
var TILE_SIZE = 16;
var WALK_SPEED = 2;
var RUN_SPEED = 4;
var Player = class {
  constructor(input) {
    __publicField(this, "x", 0);
    __publicField(this, "y", 0);
    __publicField(this, "width", 16);
    __publicField(this, "height", 16);
    __publicField(this, "isMoving", false);
    __publicField(this, "animator");
    __publicField(this, "moveDir", null);
    __publicField(this, "moveProgress", 0);
    __publicField(this, "input");
    __publicField(this, "defaultSpritesheet", null);
    __publicField(this, "runningSpritesheet", null);
    __publicField(this, "defaultSpritesheetPath", "./graphics/object_events/pics/people/red_normal.png");
    __publicField(this, "runningSpritesheetPath", "./graphics/object_events/pics/people/red_surf_run.png");
    this.input = input;
    this.animator = new CharAnimator();
  }
  tryStartMove() {
    if (this.input.isKeyPressed("ArrowUp")) this.startMove("up");
    else if (this.input.isKeyPressed("ArrowDown")) this.startMove("down");
    else if (this.input.isKeyPressed("ArrowLeft")) this.startMove("left");
    else if (this.input.isKeyPressed("ArrowRight")) this.startMove("right");
  }
  startMove(dir) {
    if (!dir) return;
    this.isMoving = true;
    this.moveDir = dir;
    this.moveProgress = 0;
  }
  continueMove(dt) {
    const isRunning = this.input.isKeyPressed("Shift");
    const speed = isRunning ? RUN_SPEED : WALK_SPEED;
    switch (this.moveDir) {
      case "up":
        this.y -= speed;
        break;
      case "down":
        this.y += speed;
        break;
      case "left":
        this.x -= speed;
        break;
      case "right":
        this.x += speed;
        break;
    }
    this.moveProgress += speed;
    this.animator.update(dt, this.isMoving, this.moveDir || "down", isRunning ? "run" : "walk");
    if (this.moveProgress >= TILE_SIZE) {
      this.isMoving = false;
      this.moveDir = null;
      this.snapToGrid();
    }
  }
  async loadSpritesheets(assetLoader2) {
    this.defaultSpritesheet = await assetLoader2.loadSpriteSheet(this.defaultSpritesheetPath);
    this.runningSpritesheet = await assetLoader2.loadSpriteSheet(this.runningSpritesheetPath);
  }
  render(ctx) {
    const isRunning = this.input.isKeyPressed("Shift");
    const spriteSheet = isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
    if (!spriteSheet) return;
    const { sx, sy, flip } = this.animator.getFrame(spriteSheet);
    ctx.save();
    const destX = this.x;
    const destY = this.y - 16;
    if (flip) {
      ctx.translate(destX + 16, destY);
      ctx.scale(-1, 1);
      ctx.drawImage(spriteSheet, sx, sy, 16, 32, 0, 0, 16, 32);
    } else {
      ctx.drawImage(spriteSheet, sx, sy, 16, 32, destX, destY, 16, 32);
    }
    ctx.restore();
  }
  snapToGrid() {
    this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
    this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
  }
};

// src/renderer.ts
var Renderer = class {
  constructor(canvasId, width, height) {
    __publicField(this, "ctx");
    __publicField(this, "offscreenBackground");
    __publicField(this, "offscreenForeground");
    const canvas = document.getElementById(canvasId);
    canvas.width = width;
    canvas.height = height;
    this.ctx = canvas.getContext("2d");
    this.offscreenBackground = document.createElement("canvas");
    this.offscreenForeground = document.createElement("canvas");
  }
  setWorld(cluster) {
    console.log("[Renderer] Setting world cluster...");
    const { bg, fg } = this.prepareWorldCanvas(cluster);
    this.offscreenBackground = bg;
    this.offscreenForeground = fg;
  }
  setMap(map) {
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const metatileId = map.layout[y][x];
        MapDrawer.drawMetatile(this.ctx, map, metatileId, x * 16, y * 16);
      }
    }
  }
  // Prepara um novo canvas com o mundo carregado, mas não o desenha ainda. Chamado durante transições para evitar glitches.
  prepareWorldCanvas(cluster) {
    const widthPixels = cluster.width * 16;
    const heightPixels = cluster.height * 16;
    const bgCanvas = document.createElement("canvas");
    const fgCanvas = document.createElement("canvas");
    bgCanvas.width = widthPixels;
    bgCanvas.height = heightPixels;
    fgCanvas.width = widthPixels;
    fgCanvas.height = heightPixels;
    const bgContext = bgCanvas.getContext("2d");
    const fgContext = fgCanvas.getContext("2d");
    console.log("[Renderer] Preparing world canvas...");
    bgContext.fillStyle = "black";
    bgContext.fillRect(0, 0, widthPixels, heightPixels);
    cluster.maps.forEach((placedMap) => {
      const { map, x, y } = placedMap;
      const destX = x * 16;
      const destY = y * 16;
      if (map.prerenderedCanvas) {
        console.log("\u{1F680} ~ Renderer ~ prepareWorldCanvas ~ map:", map);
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
  }
  useWorldCanvas({ bg, fg }) {
    this.offscreenBackground = bg;
    this.offscreenForeground = fg;
  }
  render(camera, player) {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    this.ctx.drawImage(
      this.offscreenBackground,
      camera.x,
      camera.y,
      camera.width,
      camera.height,
      0,
      0,
      this.ctx.canvas.width,
      this.ctx.canvas.height
    );
    this.ctx.save();
    this.ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    player.render(this.ctx);
    this.ctx.restore();
    this.ctx.drawImage(
      this.offscreenForeground,
      camera.x,
      camera.y,
      camera.width,
      camera.height,
      0,
      0,
      this.ctx.canvas.width,
      this.ctx.canvas.height
    );
  }
  renderCanvas(canvas) {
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
  getMetatileDef(map, metatileId) {
    const PRIMARY_LIMIT2 = 640;
    if (metatileId < PRIMARY_LIMIT2) return map.assets.primary.metatiles[metatileId];
    return map.assets.secondary.metatiles[metatileId - PRIMARY_LIMIT2];
  }
};

// src/game.ts
var Game = class {
  constructor() {
    __publicField(this, "renderer");
    __publicField(this, "input");
    __publicField(this, "camera");
    __publicField(this, "player");
    __publicField(this, "currentMap", null);
    __publicField(this, "currentWorld", null);
    __publicField(this, "worldCache", /* @__PURE__ */ new Map());
    __publicField(this, "lastUpdateTime", 0);
    __publicField(this, "currentCenterId", "");
    __publicField(this, "isTransitioning", false);
    this.renderer = new Renderer("gameCanvas", 240, 160);
    this.input = new InputHandler();
    this.camera = new Camera(240, 160);
    this.player = new Player(this.input);
  }
  async start() {
    try {
      this.currentCenterId = "MAP_PALLET_TOWN";
      this.currentWorld = await assetLoader.loadWorldCluster(this.currentCenterId);
      await this.player.loadSpritesheets(assetLoader);
      const mapW = this.currentWorld.width * 16;
      const mapH = this.currentWorld.height * 16;
      this.camera.setMapSize(mapW, mapH);
      this.renderer.setWorld(this.currentWorld);
      const centerMapPixelX = this.currentWorld.globalOffsetX * 16;
      const centerMapPixelY = this.currentWorld.globalOffsetY * 16;
      const playerLocalX = 10 * 16;
      const playerLocalY = 10 * 16;
      this.player.x = centerMapPixelX + playerLocalX;
      this.player.y = centerMapPixelY + playerLocalY;
      this.camera.follow(this.player.x + 8, this.player.y + 8);
      console.log("Game initialized successfully");
      requestAnimationFrame((timestamp) => this.loop(timestamp));
    } catch (error) {
      console.error("Game failed to start:", error);
    }
  }
  async startWithMap() {
    const mapData = await assetLoader.loadMap("./output/maps/ViridianCity.json");
    this.currentMap = mapData;
    this.renderer.setMap(mapData);
    this.player.x = 10 * 16;
    this.player.y = 10 * 16;
    this.camera.setMapSize(mapData.width * 16, mapData.height * 16);
    this.camera.follow(this.player.x + 8, this.player.y + 8);
  }
  loop(timestamp) {
    const delta = timestamp - this.lastUpdateTime;
    this.lastUpdateTime = timestamp;
    this.update(delta);
    this.draw();
    requestAnimationFrame((ts) => this.loop(ts));
  }
  update(delta) {
    if (!this.player.isMoving) {
      this.player.tryStartMove();
    } else {
      this.player.continueMove(delta);
    }
    this.checkMapTransition().catch(console.error);
    this.camera.follow(this.player.x + 8, this.player.y + 8);
  }
  draw() {
    this.renderer.render(this.camera, this.player);
  }
  async checkMapTransition() {
    if (this.isTransitioning || !this.currentWorld) return;
    const playerCenterX = this.player.x + this.player.width / 2;
    const playerCenterY = this.player.y + this.player.height / 2;
    const activeMap = this.currentWorld.maps.find((pm) => {
      const mapPixelX = pm.x * 16;
      const mapPixelY = pm.y * 16;
      const mapPixelW = pm.map.width * 16;
      const mapPixelH = pm.map.height * 16;
      return playerCenterX >= mapPixelX && playerCenterX < mapPixelX + mapPixelW && playerCenterY >= mapPixelY && playerCenterY < mapPixelY + mapPixelH;
    });
    if (activeMap && activeMap.map.definition.id !== this.currentCenterId) {
      console.log(`[Game] Transitioning to map ${activeMap.map.definition.id}`);
      await this.handleMapSwitch(activeMap.map.definition.id, activeMap);
    }
  }
  async handleMapSwitch(newCenterId, newMapPlaced) {
    this.isTransitioning = true;
    try {
      const oldMapOriginX = newMapPlaced.x * 16;
      const oldMapOriginY = newMapPlaced.y * 16;
      let nextWorld;
      let nextOffscreenCanvas;
      if (this.worldCache.has(newCenterId)) {
        console.log(`[Game] Using cached world cluster for ${newCenterId}`);
        const cached = this.worldCache.get(newCenterId);
        this.renderer.useWorldCanvas(cached.canvas);
        nextWorld = cached.cluster;
        nextOffscreenCanvas = cached.canvas;
      } else {
        nextWorld = await assetLoader.loadWorldCluster(newCenterId);
        nextOffscreenCanvas = this.renderer.prepareWorldCanvas(nextWorld);
      }
      const nextMapEntry = nextWorld.maps.find((pm) => pm.map.definition.id === newCenterId);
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
  async updateNeighborCache() {
    if (!this.currentWorld) return;
    this.worldCache.clear();
    const centerPlacedMap = this.currentWorld.maps.find((pm) => pm.map.definition.id === this.currentCenterId);
    if (!centerPlacedMap || !centerPlacedMap.map.definition.connections) return;
    console.log(`[Cache] Updating neighbor cache for center map ${this.currentCenterId}...`);
    for (const conn of centerPlacedMap.map.definition.connections) {
      const neighborId = conn.map;
      try {
        const nextCluster = await assetLoader.loadWorldCluster(neighborId);
        const nextCanvas = this.renderer.prepareWorldCanvas(nextCluster);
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
};

// src/index.ts
var game = new Game();
game.start();
