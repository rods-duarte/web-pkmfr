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
function createColoredTileset(sourceImage, palette) {
  const canvas = document.createElement("canvas");
  canvas.width = sourceImage.width;
  canvas.height = sourceImage.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(sourceImage, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const outputData = ctx.createImageData(canvas.width, canvas.height);
  const out = outputData.data;
  let needsNormalization = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 15 || data[i + 1] > 15 || data[i + 2] > 15) {
      needsNormalization = true;
      break;
    }
  }
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const a = data[i + 3];
    if (a === 0) continue;
    let colorIndex = 0;
    if (needsNormalization) {
      colorIndex = Math.floor(r / 16);
      if (colorIndex > 15) colorIndex = 15;
    } else {
      colorIndex = r;
    }
    const color = palette[colorIndex];
    const matches = color.match(/\d+/g);
    if (matches) {
      const [or, og, ob] = matches.map(Number);
      out[i] = or;
      out[i + 1] = og;
      out[i + 2] = ob;
      out[i + 3] = 255;
    } else {
      out[i] = 255;
      out[i + 1] = 0;
      out[i + 2] = 255;
      out[i + 3] = 255;
    }
  }
  ctx.putImageData(outputData, 0, 0);
  return canvas;
}

// src/mapDrawer.ts
var MapDrawer = class {
  static drawMetatile(canvasCtx, map, globalMetatileID, x, y) {
    let definition;
    if (globalMetatileID < map.assets.primary.metatiles.length) {
      definition = map.assets.primary.metatiles[globalMetatileID];
    } else {
      definition = map.assets.secondary.metatiles[globalMetatileID - map.assets.primary.metatiles.length];
    }
    if (!definition) return;
    this.drawLayer(canvasCtx, map, definition.layers.bottom, x, y);
    this.drawLayer(canvasCtx, map, definition.layers.top, x, y);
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
    __publicField(this, "tilesetCache", /* @__PURE__ */ new Map());
    __publicField(this, "mapCache", /* @__PURE__ */ new Map());
    __publicField(this, "idToNameMap", null);
  }
  /**
   * Carrega um cluster de mapas (Centro + Vizinhos) calculando posições e offsets.
   */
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
  /**
   * Carrega um mapa individual com cache e pré-renderização.
   */
  loadMap(mapJsonPath) {
    if (this.mapCache.has(mapJsonPath)) {
      return this.mapCache.get(mapJsonPath);
    }
    const loadPromise = (async () => {
      const mapDef = await this.loadJSON(mapJsonPath);
      const [layout, assets] = await Promise.all([
        this.loadJSON(mapDef.mapPath),
        this.loadTilesets(mapDef.primaryMetatilesPath, mapDef.secondaryMetatilesPath)
      ]);
      const map = {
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
  async preloadNeighbors(centerMap) {
    if (!centerMap.definition.connections) return;
    await this.ensureIdMapLoaded();
    centerMap.definition.connections.forEach((conn) => {
      const neighborName = this.idToNameMap[conn.map];
      if (!neighborName) return;
      const neighborMapPath = `output/maps/${neighborName}.json`;
      this.loadMap(neighborMapPath).catch((error) => {
        console.error(`[Loader] Failed to preload neighbor: ${conn.map}`, error);
      });
    });
  }
  /**
   * Carrega um Tileset completo.
   */
  async loadTileset(folderPath) {
    if (this.tilesetCache.has(folderPath)) {
      return this.tilesetCache.get(folderPath);
    }
    console.log(`[Loader] Loading tileset: ${folderPath}`);
    const imgPath = `${folderPath}/tiles.png`;
    const outputPath = folderPath.replace("./data", "./output");
    const metatilesPath = outputPath + "_metatiles.json";
    const [img, metatiles] = await Promise.all([
      this.loadImage(imgPath),
      this.loadJSON(metatilesPath)
    ]);
    const palettePromises = [];
    for (let i = 0; i < 16; i++) {
      const fileName = `${i.toString().padStart(2, "0")}.pal`;
      const palPath = `${folderPath}/palettes/${fileName}`;
      palettePromises.push(
        fetch(palPath).then((res) => res.ok ? res.text() : null).then((content) => content ? parseJascPal(content) : [])
      );
    }
    const palettes = await Promise.all(palettePromises);
    const coloredTiles = [];
    palettes.forEach((palette, i) => {
      if (palette && palette.length > 0) {
        coloredTiles[i] = createColoredTileset(img, palette);
      }
    });
    const assetData = {
      path: folderPath,
      img,
      metatiles,
      palettes,
      coloredTiles,
      totalTiles: img.width / 8 * (img.height / 8)
    };
    this.tilesetCache.set(folderPath, assetData);
    return assetData;
  }
  async loadTilesets(primaryPath, secondaryPath) {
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
    const palettePromises = [];
    for (let i = 0; i < 16; i++) {
      let palette;
      if (i < 7) palette = `${primaryPath}/palettes/${i.toString().padStart(2, "0")}.pal`;
      else palette = `${secondaryPath}/palettes/${i.toString().padStart(2, "0")}.pal`;
      palettePromises.push(
        fetch(palette).then((res) => res.ok ? res.text() : null).then((content) => content ? parseJascPal(content) : [])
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
        palettes,
        coloredTiles,
        totalTiles: pImg.width / 8 * (pImg.height / 8),
        path: primaryPath
      },
      secondary: {
        img: sImg,
        metatiles: sMetatiles,
        palettes,
        coloredTiles,
        totalTiles: sImg.width / 8 * (sImg.height / 8),
        path: secondaryPath
      }
    };
  }
  /**
   * Limpa toda a memória cacheada. Útil ao trocar de região.
   */
  clearCache() {
    this.mapCache.clear();
    this.tilesetCache.clear();
    console.log("[Loader] Cache cleared.");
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
    __publicField(this, "moveDir", null);
    __publicField(this, "moveProgress", 0);
    __publicField(this, "input");
    this.input = input;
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
  continueMove() {
    const speed = this.input.isKeyPressed("Shift") ? RUN_SPEED : WALK_SPEED;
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
    if (this.moveProgress >= TILE_SIZE) {
      this.isMoving = false;
      this.moveDir = null;
      this.snapToGrid();
    }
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
    __publicField(this, "activeOffscreenCanvas");
    const canvas = document.getElementById(canvasId);
    canvas.width = width;
    canvas.height = height;
    this.ctx = canvas.getContext("2d");
    this.activeOffscreenCanvas = document.createElement("canvas");
  }
  setWorld(cluster) {
    console.log("[Renderer] Setting world cluster...");
    const newCanvas = this.prepareWorldCanvas(cluster);
    this.activeOffscreenCanvas = newCanvas;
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
    const bufferCanvas = document.createElement("canvas");
    bufferCanvas.width = widthPixels;
    bufferCanvas.height = heightPixels;
    const bufferCtx = bufferCanvas.getContext("2d");
    console.log("[Renderer] Preparing world canvas...");
    bufferCtx.fillStyle = "black";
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
            MapDrawer.drawMetatile(bufferCtx, map, metatileId, (x + mx) * 16, (y + my) * 16);
          }
        }
      }
    });
    return bufferCanvas;
  }
  useWorldCanvas(newCanvas) {
    this.activeOffscreenCanvas = newCanvas;
  }
  render(camera, player) {
    this.ctx.clearRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    this.ctx.drawImage(
      this.activeOffscreenCanvas,
      camera.x,
      camera.y,
      camera.width,
      camera.height,
      0,
      0,
      this.ctx.canvas.width,
      this.ctx.canvas.height
    );
    const screenX = player.x - camera.x;
    const screenY = player.y - camera.y;
    this.ctx.fillStyle = "red";
    this.ctx.fillRect(screenX, screenY, player.width, player.height);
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
    this.renderer = new Renderer("gameCanvas", 900, 500);
    this.input = new InputHandler();
    this.camera = new Camera(900, 500);
    this.player = new Player(this.input);
  }
  async start() {
    try {
      this.currentCenterId = "MAP_VIRIDIAN_CITY";
      this.currentWorld = await assetLoader.loadWorldCluster(this.currentCenterId);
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
      this.updateNeighborCache();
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
      this.player.continueMove();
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
