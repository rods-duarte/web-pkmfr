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

// src/constants.ts
var TILE_SIZE = 16;
var NUM_TILES_IN_PRIMARY = 640;
var SCREEN_WIDTH = 240;
var SCREEN_HEIGHT = 160;
var WALK_SPEED = 1;
var RUN_SPEED = 2;

// src/drawer.ts
var Drawer = class {
  static drawMetatile(fgCtx, bgCtx, map, globalMetatileID, x, y) {
    let definition;
    if (globalMetatileID < NUM_TILES_IN_PRIMARY) {
      definition = map.assets.primary.metatiles[globalMetatileID];
    } else {
      definition = map.assets.secondary.metatiles[globalMetatileID - NUM_TILES_IN_PRIMARY];
    }
    if (!definition) return;
    this.drawLayer(bgCtx, map, definition.layers.bottom, x, y);
    if (definition.layerType === 0) {
      this.drawLayer(fgCtx, map, definition.layers.top, x, y);
    } else {
      this.drawLayer(bgCtx, map, definition.layers.top, x, y);
    }
    this.drawMetatileInfo(fgCtx, x, y, globalMetatileID.toString());
  }
  static drawLayer(canvasCtx, map, tiles, x, y) {
    this.drawSubTile(canvasCtx, map, tiles[0], x, y);
    this.drawSubTile(canvasCtx, map, tiles[1], x + 8, y);
    this.drawSubTile(canvasCtx, map, tiles[2], x, y + 8);
    this.drawSubTile(canvasCtx, map, tiles[3], x + 8, y + 8);
  }
  static drawMetatileInfo(ctx, x, y, data) {
    ctx.fillStyle = "white";
    ctx.globalAlpha = 0.1;
    ctx.fillRect(x, y, 16, 16);
    ctx.globalAlpha = 1;
    ctx.font = "8px Arial";
    ctx.fillStyle = "black";
    ctx.fillText(data, x + 2, y + 10);
    ctx.strokeStyle = "red";
    ctx.strokeRect(x, y, 16, 16);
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
    if (rawTileId < NUM_TILES_IN_PRIMARY) {
      img = map.assets.primary.coloredTiles[paletteId];
      localX = rawTileId % tilesPerRow * 8;
      localY = Math.floor(rawTileId / tilesPerRow) * 8;
    } else {
      img = map.assets.secondary.coloredTiles[paletteId];
      if (!img) {
        console.log(`Paleta ${paletteId} n\xE3o encontrada para tile ${rawTileId}, usando fallback`);
        img = map.assets.secondary.coloredTiles.find((canvas) => canvas !== void 0);
      }
      const normalizedId = rawTileId - NUM_TILES_IN_PRIMARY;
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
  static drawSprite(ctx, entity) {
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
  static drawAnimatedFrame(ctx, image, x, y, srcY = 0) {
    ctx.drawImage(image, 0, srcY, 16, 16, x, y, 16, 16);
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
  async loadWorldCluster(centerMapId, render, maxDepth = 1) {
    await this.ensureIdMapLoaded();
    const centerName = this.idToNameMap[centerMapId];
    if (!centerName) throw new Error(`Map ID not found: ${centerMapId}`);
    const centerMapPath = `output/maps/${centerName}.json`;
    const centerMap = await this.loadMap(centerMapPath, render);
    const allPlacedMaps = [{ map: centerMap, x: 0, y: 0 }];
    const visited = /* @__PURE__ */ new Set();
    visited.add(centerMapId);
    await this.loadConnectedMapsRecursive(centerMap, 0, 0, 0, maxDepth, visited, allPlacedMaps, render);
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
  loadMap(mapJsonPath, render) {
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
      map.prerenderedCanvas = this.prerenderMapStaticLayer(map);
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
  async loadConnectedMapsRecursive(parentMap, parentX, parentY, currentDepth, maxDepth, visited, accumulator, render) {
    if (!parentMap.definition.connections) return;
    if (currentDepth >= maxDepth) return;
    const connectionPromises = parentMap.definition.connections.map(async (conn) => {
      if (visited.has(conn.map)) return;
      visited.add(conn.map);
      try {
        const neighborName = this.idToNameMap[conn.map];
        const connectedMapPath = `output/maps/${neighborName}.json`;
        const connectedMap = await this.loadMap(connectedMapPath, render);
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
          accumulator,
          render
        );
      } catch (error) {
        console.error(`Failed to load connection ${conn.map}`, error);
      }
    });
    await Promise.all(connectionPromises);
  }
  prerenderMapStaticLayer(map) {
    const bgCanvas = document.createElement("canvas");
    const fgCanvas = document.createElement("canvas");
    bgCanvas.width = map.width * 16;
    bgCanvas.height = map.height * 16;
    fgCanvas.width = map.width * 16;
    fgCanvas.height = map.height * 16;
    const bgCtx = bgCanvas.getContext("2d");
    const fgCtx = fgCanvas.getContext("2d");
    for (let y = 0; y < map.height; y++) {
      for (let x = 0; x < map.width; x++) {
        const metatileId = map.layout[y][x].id;
        Drawer.drawMetatile(fgCtx, bgCtx, map, metatileId, x * 16, y * 16);
      }
    }
    return { bg: bgCanvas, fg: fgCanvas };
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
    __publicField(this, "heldDirections", []);
    __publicField(this, "keys", /* @__PURE__ */ new Set());
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
  }
  isKeyPressed(key) {
    return this.keys.has(key);
  }
  // Retorna a direção mais recentemente pressionada
  getDirection() {
    return this.heldDirections.length > 0 ? this.heldDirections[this.heldDirections.length - 1] : null;
  }
  onKeyDown(e) {
    const dir = this.getDirectionFromKey(e.key);
    this.keys.add(e.key);
    if (dir && !this.heldDirections.includes(dir)) {
      this.heldDirections.push(dir);
    }
  }
  onKeyUp(e) {
    const dir = this.getDirectionFromKey(e.key);
    this.keys.delete(e.key);
    if (dir) {
      this.heldDirections = this.heldDirections.filter((d) => d !== dir);
    }
  }
  getDirectionFromKey(key) {
    if (key === "ArrowUp") return "up";
    if (key === "ArrowDown") return "down";
    if (key === "ArrowLeft") return "left";
    if (key === "ArrowRight") return "right";
    return null;
  }
};

// src/sprite-animator.ts
var CharAnimator = class {
  constructor() {
    __publicField(this, "isMoving", false);
    __publicField(this, "direction", "down");
    __publicField(this, "isRightFoot", false);
    __publicField(this, "moveProgress", 0);
    __publicField(this, "movementType", "walk");
    __publicField(this, "idleSpriteIndices", {
      "down": 0,
      "up": 1,
      "left": 2,
      "right": 2
    });
  }
  update(isMoving, direction, movementType, moveProgress) {
    this.isMoving = isMoving;
    this.direction = direction;
    this.moveProgress = moveProgress;
    this.movementType = movementType;
    if (!this.isMoving) {
      this.moveProgress = 0;
    }
  }
  onNewTile() {
    this.isRightFoot = !this.isRightFoot;
  }
  getFrame() {
    const w = 16;
    let spriteIndex = 0;
    const idleSpriteIndex = this.idleSpriteIndices[this.direction];
    if (!this.isMoving) {
      spriteIndex = idleSpriteIndex;
    } else {
      if (this.movementType === "run") {
        spriteIndex = this.getRunFrameIndex();
      } else {
        const isStepping = this.moveProgress < TILE_SIZE / 2;
        if (isStepping) {
          spriteIndex = this.getWalkFrameIndex();
        } else {
          spriteIndex = idleSpriteIndex;
        }
      }
    }
    const flip = this.direction === "right";
    return {
      sx: spriteIndex * w,
      sy: 0,
      flip
    };
  }
  getWalkFrameIndex() {
    let spriteIndex = 0;
    if (this.direction === "down") spriteIndex = this.isRightFoot ? 4 : 3;
    else if (this.direction === "up") spriteIndex = this.isRightFoot ? 6 : 5;
    else if (this.direction === "left") spriteIndex = this.isRightFoot ? 8 : 7;
    else if (this.direction === "right") spriteIndex = this.isRightFoot ? 8 : 7;
    return spriteIndex;
  }
  getRunFrameIndex() {
    let spriteIndex = 0;
    const isImpulsePhase = this.moveProgress < TILE_SIZE / 2;
    if (isImpulsePhase) {
      if (this.direction === "down") spriteIndex = 3;
      else if (this.direction === "up") spriteIndex = 6;
      else spriteIndex = 9;
    } else {
      const offset = this.isRightFoot ? 2 : 1;
      if (this.direction === "down") spriteIndex = 3 + offset;
      else if (this.direction === "up") spriteIndex = 6 + offset;
      else spriteIndex = 9 + offset;
    }
    return spriteIndex;
  }
};

// src/config/animations.ts
var ANIMATIONS = [
  {
    metatileId: 4,
    backgroundMetatileId: 17,
    tl: [{ sourceId: "FLOWER_RED", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "FLOWER_RED", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "FLOWER_RED", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "FLOWER_RED", srcY: 8, srcX: 8 }]
  },
  {
    metatileId: 264,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 0 }]
  },
  {
    metatileId: 265,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 8 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 268,
    tl: [
      { sourceId: "LAND_WATER", srcY: 48, srcX: 0, vFlip: true, hFlip: true }
    ],
    tr: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true, hFlip: true }
    ],
    br: void 0
  },
  {
    metatileId: 269,
    tl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    tr: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 0, vFlip: true }],
    bl: void 0,
    br: void 0
  },
  {
    metatileId: 270,
    tl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8, vFlip: true }],
    tr: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0, vFlip: true }],
    bl: void 0,
    br: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true }]
  },
  {
    metatileId: 272,
    tl: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 0 }
    ],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 0 }]
  },
  {
    metatileId: 273,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 }
    ],
    bl: [{ sourceId: "LAND_WATER", srcY: 16, srcX: 8 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 276,
    tl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0, hFlip: true }],
    tr: void 0,
    bl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, hFlip: true }],
    br: void 0
  },
  {
    metatileId: 278,
    tl: void 0,
    tr: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0 }],
    bl: void 0,
    br: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 280,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 24, srcX: 0 }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 }
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 281,
    tl: [{ sourceId: "LAND_WATER", srcY: 24, srcX: 8 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 }
    ]
  },
  {
    metatileId: 284,
    tl: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 0, hFlip: true }],
    tr: void 0,
    bl: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0, hFlip: true }],
    br: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }]
  },
  {
    metatileId: 285,
    tl: void 0,
    tr: void 0,
    bl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }]
  },
  {
    metatileId: 286,
    tl: void 0,
    tr: [{ sourceId: "LAND_WATER", srcY: 40, srcX: 8, vFlip: true }],
    bl: [{ sourceId: "LAND_WATER", srcY: 32, srcX: 8 }],
    br: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 0 }]
  },
  {
    metatileId: 291,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 8 }]
  },
  {
    metatileId: 294,
    tl: void 0,
    tr: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8, vFlip: true }],
    bl: void 0,
    br: void 0
  },
  {
    metatileId: 298,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 8 }]
  },
  {
    metatileId: 299,
    tl: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }]
  },
  {
    metatileId: 300,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 8 }]
  },
  {
    metatileId: 301,
    tl: void 0,
    tr: void 0,
    bl: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8, hFlip: true }],
    br: void 0
  },
  {
    metatileId: 304,
    tl: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 224, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }]
  },
  {
    metatileId: 305,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 208, srcX: 0 }],
    tr: [{ sourceId: "LAND_WATER", srcY: 0, srcX: 8 }],
    bl: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 0 }],
    br: [{ sourceId: "LAND_WATER", srcY: 8, srcX: 8 }]
  },
  {
    metatileId: 459,
    tl: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 0 }
    ],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: void 0
  },
  {
    metatileId: 460,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 }
    ],
    bl: void 0,
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 466,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [
      { sourceId: "LAND_WATER", srcY: 0, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 64, srcX: 8 }
    ],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 467,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: void 0,
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 }
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 468,
    tl: void 0,
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 }
    ]
  },
  {
    metatileId: 473,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 474,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 480,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 0 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 0 }
    ],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 481,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
  },
  {
    metatileId: 482,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
    br: [
      { sourceId: "LAND_WATER", srcY: 8, srcX: 8 },
      { sourceId: "OCEAN_WATER", srcY: 72, srcX: 8 }
    ]
  },
  {
    metatileId: 721,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 8 }]
  },
  {
    metatileId: 722,
    tl: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 0 }],
    tr: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 8 }],
    bl: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 0 }],
    br: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 8 }]
  }
];
var ANIMATION_SOURCES = {
  FLOWER_RED: {
    id: "FLOWER_RED",
    path: "./data/tilesets/primary/general/anim/flower",
    frames: 5,
    interval: 150
  },
  LAND_WATER: {
    id: "LAND_WATER",
    path: "./data/tilesets/primary/general/anim/water_current_landwatersedge",
    frames: 8,
    interval: 300
  },
  SAND_WATER: {
    id: "SAND_WATER",
    path: "./data/tilesets/primary/general/anim/sandwatersedge",
    frames: 8,
    interval: 300
  },
  OCEAN_WATER: {
    id: "OCEAN_WATER",
    path: "./data/tilesets/primary/general/anim/water_ocean",
    frames: 8,
    interval: 300
  }
};

// src/tile-animator.ts
var TileAnimator = class {
  constructor() {
    __publicField(this, "sources", /* @__PURE__ */ new Map());
    __publicField(this, "metatileConfigs", /* @__PURE__ */ new Map());
  }
  async loadAnimations(loader) {
    for (const key in ANIMATION_SOURCES) {
      const srcDef = ANIMATION_SOURCES[key];
      const frames = [];
      for (let i = 0; i < srcDef.frames; i++) {
        const path = `${srcDef.path}/no_bg_${i}.png`;
        frames.push(await loader.loadImage(path));
      }
      this.sources.set(srcDef.id, {
        frames,
        currentFrameIdx: 0,
        timer: 0,
        interval: srcDef.interval
      });
    }
    ANIMATIONS.forEach((config) => {
      this.metatileConfigs.set(config.metatileId, config);
    });
  }
  update(delta) {
    this.sources.forEach((source) => {
      source.timer += delta;
      if (source.timer >= source.interval) {
        source.timer = 0;
        source.currentFrameIdx = (source.currentFrameIdx + 1) % source.frames.length;
      }
    });
  }
  getConfig(metatileId) {
    return this.metatileConfigs.get(metatileId);
  }
  getFrameImage(sourceId) {
    return this.sources.get(sourceId)?.frames[this.sources.get(sourceId).currentFrameIdx];
  }
  // public getUnderlayTileId(tileId: number): number | undefined {
  //     const anim = this.metatileConfigs.get(tileId)?.instance;
  //     return anim?.underlayTileId;
  // }
};

// src/renderer.ts
var Renderer = class {
  constructor(canvasId, width, height) {
    __publicField(this, "tileAnimator");
    __publicField(this, "ctx");
    __publicField(this, "offscreenBackground");
    __publicField(this, "offscreenForeground");
    __publicField(this, "testCanvas");
    __publicField(this, "testCtx");
    __publicField(this, "activeAnimations", []);
    const canvas = document.getElementById(canvasId);
    canvas.width = width;
    canvas.height = height;
    this.ctx = canvas.getContext("2d");
    this.tileAnimator = new TileAnimator();
    this.offscreenBackground = document.createElement("canvas");
    this.offscreenForeground = document.createElement("canvas");
    this.testCanvas = document.createElement("canvas");
    this.testCanvas.width = width;
    this.testCanvas.height = height;
    this.testCtx = this.testCanvas.getContext("2d");
  }
  setWorld(cluster, delta) {
    console.log("[Renderer] Setting world cluster...");
    const { bg, fg } = this.prepareWorldCanvas(cluster, delta);
    this.offscreenBackground = bg;
    this.offscreenForeground = fg;
  }
  async loadAnimations(loader) {
    await this.tileAnimator.loadAnimations(loader);
  }
  updateAnimations(delta) {
    this.tileAnimator.update(delta);
  }
  // Prepara um novo canvas com o mundo carregado, mas não o desenha ainda. Chamado durante transições para evitar glitches.
  prepareWorldCanvas(cluster, delta) {
    this.tileAnimator.update(delta);
    this.activeAnimations = [];
    const widthPixels = cluster.width * 16;
    const heightPixels = cluster.height * 16;
    this.testCanvas.width = widthPixels;
    this.testCanvas.height = heightPixels;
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
        const timestamp = Date.now();
        for (let my = 0; my < map.height; my++) {
          for (let mx = 0; mx < map.width; mx++) {
            const metatileId = map.layout[my][mx].id;
            const px = destX + mx * 16;
            const py = destY + my * 16;
            Drawer.drawMetatile(fgContext, bgContext, map, metatileId, px, py);
            const config = this.tileAnimator.getConfig(metatileId);
            if (config) {
              this.activeAnimations.push({
                globalX: px,
                globalY: py,
                metatileId
              });
              if (config.backgroundMetatileId) {
                Drawer.drawMetatile(fgContext, bgContext, map, config.backgroundMetatileId, px, py);
              }
              console.log("ATUALIZANDO ANIMACOES", this.activeAnimations);
            }
          }
        }
        const now = Date.now();
        console.log("DEMOROU ", (now - timestamp) / 1e3, "segundos");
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
    this.renderActiveAnimations(camera);
    const pState = player.getState();
    if (pState) {
      this.ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
      Drawer.drawSprite(
        this.ctx,
        pState
      );
    }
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
  renderActiveAnimations(camera) {
    const camLeft = camera.x;
    const camRight = camera.x + camera.width;
    const camTop = camera.y;
    const camBottom = camera.y + camera.height;
    for (const anim of this.activeAnimations) {
      if (anim.globalX + 16 < camLeft || anim.globalX > camRight || anim.globalY + 16 < camTop || anim.globalY > camBottom) {
        continue;
      }
      const config = this.tileAnimator.getConfig(anim.metatileId);
      if (config) {
        const screenX = Math.floor(anim.globalX - camera.x);
        const screenY = Math.floor(anim.globalY - camera.y);
        const drawLayers = (layers, offsetX, offsetY) => {
          if (!layers) return;
          layers.forEach((layer) => {
            this.drawQuadrant(this.ctx, layer.sourceId, layer, screenX + offsetX, screenY + offsetY);
          });
        };
        drawLayers(config.tl, 0, 0);
        drawLayers(config.tr, 8, 0);
        drawLayers(config.bl, 0, 8);
        drawLayers(config.br, 8, 8);
      }
    }
  }
  drawQuadrant(ctx, sourceId, quadrant, destX, destY) {
    const img = this.tileAnimator.getFrameImage(sourceId);
    const { hFlip, vFlip } = quadrant;
    const centerX = destX + 4;
    const centerY = destY + 4;
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(hFlip ? -1 : 1, vFlip ? -1 : 1);
    if (img) {
      ctx.drawImage(
        img,
        quadrant.srcX,
        quadrant.srcY,
        8,
        8,
        -4,
        -4,
        8,
        8
      );
    }
    ctx.restore();
  }
  static getMetatileDef(map, metatileId) {
    const PRIMARY_LIMIT = 640;
    if (metatileId < PRIMARY_LIMIT) return map.assets.primary.metatiles[metatileId];
    return map.assets.secondary.metatiles[metatileId - PRIMARY_LIMIT];
  }
};

// src/physics.ts
var Physics = class {
  static isTileSolid(behavior) {
    return this.BEHAVIORS.includes(behavior);
  }
};
__publicField(Physics, "BEHAVIORS", [
  1,
  // parede generica
  16,
  // agua (surfável)
  48,
  49,
  50,
  51,
  // bloqueios
  88,
  89
  // bloqueios de pulo
  //TODO ver o que mais tem
]);

// src/player.ts
var Player = class {
  constructor(input) {
    __publicField(this, "x", 0);
    __publicField(this, "y", 0);
    __publicField(this, "width", 16);
    __publicField(this, "height", 16);
    __publicField(this, "isMoving", false);
    __publicField(this, "animator");
    __publicField(this, "moveDir", null);
    __publicField(this, "facingDir", "down");
    __publicField(this, "moveProgress", 0);
    __publicField(this, "input");
    __publicField(this, "defaultSpritesheet", null);
    __publicField(this, "runningSpritesheet", null);
    __publicField(this, "defaultSpritesheetPath", "./graphics/object_events/pics/people/red_normal.png");
    __publicField(this, "runningSpritesheetPath", "./graphics/object_events/pics/people/red_surf_run.png");
    this.input = input;
    this.animator = new CharAnimator();
  }
  tryStartMove(worldCluster) {
    if (this.isMoving) return;
    const dir = this.input.getDirection();
    if (dir) {
      if (this.facingDir !== dir) {
        this.facingDir = dir;
        const isRunning = this.input.isKeyPressed("Shift");
        this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);
      }
      let nextX = this.x;
      let nextY = this.y;
      if (dir === "up") nextY -= TILE_SIZE;
      if (dir === "down") nextY += TILE_SIZE;
      if (dir === "left") nextX -= TILE_SIZE;
      if (dir === "right") nextX += TILE_SIZE;
      if (this.canMoveInWorld(worldCluster, nextX, nextY)) {
        this.startMove(dir);
      } else {
      }
    }
  }
  canMoveInWorld(worldCluster, targetGlobalX, targetGlobalY) {
    const targetMap = this.getMapForPosition(worldCluster, targetGlobalX, targetGlobalY);
    if (!targetMap) {
      return false;
    }
    return this.checkCollision(targetMap, targetGlobalX, targetGlobalY);
  }
  getMapForPosition(worldCluster, x, y) {
    return worldCluster.maps.find((placedMap) => {
      const mapPixelX = placedMap.x * 16;
      const mapPixelY = placedMap.y * 16;
      const mapPixelWidth = placedMap.map.width * 16;
      const mapPixelHeight = placedMap.map.height * 16;
      return x >= mapPixelX && x < mapPixelX + mapPixelWidth && y >= mapPixelY && y < mapPixelY + mapPixelHeight;
    });
  }
  checkCollision(placedMap, globalX, globalY) {
    const map = placedMap.map;
    const mapOriginX = placedMap.x * 16;
    const mapOriginY = placedMap.y * 16;
    const localX = Math.round(globalX - mapOriginX);
    const localY = Math.round(globalY - mapOriginY);
    const tileX = Math.floor(localX / TILE_SIZE);
    const tileY = Math.floor(localY / TILE_SIZE);
    if (tileX < 0 || tileY < 0 || tileX >= map.width || tileY >= map.height) {
      return false;
    }
    const { id: metatileId, collision } = map.layout[tileY][tileX];
    if (collision > 0) return false;
    const def = Renderer.getMetatileDef(map, metatileId);
    if (def && Physics.isTileSolid(def.behavior)) {
      return false;
    }
    return true;
  }
  startMove(dir) {
    if (!dir) return;
    this.isMoving = true;
    this.moveDir = dir;
    this.facingDir = dir;
    this.moveProgress = 0;
    this.animator.onNewTile();
  }
  continueMove(dt) {
    const isRunning = this.input.isKeyPressed("Shift") && this.isMoving;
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
    this.animator.update(this.isMoving, this.facingDir, isRunning ? "run" : "walk", this.moveProgress);
    if (this.moveProgress >= TILE_SIZE) {
      this.isMoving = false;
      this.moveDir = null;
      this.snapToGrid();
      this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);
    }
  }
  async loadSpritesheets(assetLoader2) {
    this.defaultSpritesheet = await assetLoader2.loadSpriteSheet(this.defaultSpritesheetPath);
    this.runningSpritesheet = await assetLoader2.loadSpriteSheet(this.runningSpritesheetPath);
  }
  getState() {
    const isRunning = this.input.isKeyPressed("Shift") && this.isMoving;
    const spriteSheet = isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
    const { sx, sy, flip } = this.animator.getFrame();
    if (!spriteSheet) return null;
    return {
      image: spriteSheet,
      sx,
      sy,
      x: this.x,
      y: this.y - 16,
      // ajuste para alinhar os pés do personagem com o chão
      width: 16,
      height: 32,
      flip
    };
  }
  snapToGrid() {
    this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
    this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
  }
};

// src/game.ts
var Game = class {
  constructor() {
    __publicField(this, "renderer");
    __publicField(this, "input");
    __publicField(this, "camera");
    __publicField(this, "player");
    __publicField(this, "currentWorld", null);
    __publicField(this, "lastUpdateTime", 0);
    __publicField(this, "currentCenterId", "");
    __publicField(this, "isTransitioning", false);
    this.renderer = new Renderer("gameCanvas", SCREEN_WIDTH, SCREEN_HEIGHT);
    this.input = new InputHandler();
    this.camera = new Camera(SCREEN_WIDTH, SCREEN_HEIGHT);
    this.player = new Player(this.input);
  }
  async start() {
    try {
      this.currentCenterId = "MAP_ROUTE21_SOUTH";
      this.currentWorld = await assetLoader.loadWorldCluster(this.currentCenterId, this.renderer);
      await this.player.loadSpritesheets(assetLoader);
      await this.renderer.loadAnimations(assetLoader);
      const mapW = this.currentWorld.width * 16;
      const mapH = this.currentWorld.height * 16;
      this.camera.setMapSize(mapW, mapH);
      this.renderer.setWorld(this.currentWorld, 0);
      const centerMapPixelX = Math.round(this.currentWorld.globalOffsetX * 16);
      const centerMapPixelY = Math.round(this.currentWorld.globalOffsetY * 16);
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
  loop(timestamp) {
    const delta = timestamp - this.lastUpdateTime;
    this.lastUpdateTime = timestamp;
    this.update(delta);
    this.draw();
    requestAnimationFrame((ts) => this.loop(ts));
  }
  update(delta) {
    this.renderer.updateAnimations(delta);
    if (!this.player.isMoving) {
      if (this.currentWorld) this.player.tryStartMove(this.currentWorld);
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
    const activeMap = this.getCurrentPlayerMap();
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
      const nextWorld = await assetLoader.loadWorldCluster(newCenterId, this.renderer);
      const nextOffscreenCanvas = this.renderer.prepareWorldCanvas(nextWorld, 0);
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
    } catch (error) {
      console.error("Failed to switch maps:", error);
    } finally {
      this.isTransitioning = false;
    }
  }
  getCurrentPlayerMap() {
    if (!this.currentWorld) return void 0;
    const playerX = this.player.x + 8;
    const playerY = this.player.y + 8;
    return this.currentWorld.maps.find((pm) => {
      const mapPixelX = pm.x * 16;
      const mapPixelY = pm.y * 16;
      const mapPixelW = pm.map.width * 16;
      const mapPixelH = pm.map.height * 16;
      return playerX >= mapPixelX && playerX < mapPixelX + mapPixelW && playerY >= mapPixelY && playerY < mapPixelY + mapPixelH;
    });
  }
};

// src/index.ts
var game = new Game();
game.start();
