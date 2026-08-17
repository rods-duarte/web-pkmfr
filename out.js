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
    const parts = lines[i].trim().split(/\s+/);
    const r = parseInt(parts[0], 10);
    const g = parseInt(parts[1], 10);
    const b = parseInt(parts[2], 10);
    palette.push(`rgb(${r}, ${g}, ${b})`);
  }
  return palette;
}
function createColoredTileset(baseImage, palette) {
  const canvas = document.createElement("canvas");
  canvas.width = baseImage.width;
  canvas.height = baseImage.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(baseImage, 0, 0);
  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const pixelData32 = new Uint32Array(imgData.data.buffer);
  const paletteLUT = new Uint32Array(16);
  paletteLUT[0] = 0;
  for (let i = 1; i < 16; i++) {
    if (i < palette.length) {
      paletteLUT[i] = colorToUint32(palette[i]);
    } else {
      paletteLUT[i] = 0;
    }
  }
  for (let i = 0; i < pixelData32.length; i++) {
    const pixel = pixelData32[i];
    if ((pixel & 4278190080) === 0) continue;
    const grayVal = pixel & 255;
    let paletteIndex = 15 - Math.round(grayVal / 17);
    if (paletteIndex < 0) paletteIndex = 0;
    if (paletteIndex > 15) paletteIndex = 15;
    if (paletteIndex === 0) {
      pixelData32[i] = 0;
    } else {
      pixelData32[i] = paletteLUT[paletteIndex];
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
function parseColor(color) {
  if (color.startsWith("#")) {
    const hex = color.length === 4 ? color[1] + color[1] + color[2] + color[2] + color[3] + color[3] : color.substring(1);
    const bigint = parseInt(hex, 16);
    return {
      r: bigint >> 16 & 255,
      g: bigint >> 8 & 255,
      b: bigint & 255
    };
  }
  if (color.startsWith("rgb")) {
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      return {
        r: parseInt(match[0], 10),
        g: parseInt(match[1], 10),
        b: parseInt(match[2], 10)
      };
    }
  }
  return { r: 0, g: 0, b: 0 };
}
function colorToUint32(color) {
  const { r, g, b } = parseColor(color);
  return (255 << 24 | b << 16 | g << 8 | r) >>> 0;
}

// src/asset-loader.ts
var CONNECTION_DIRECTIONS = {
  up: (_cw, _ch, _nw, nh, offset) => [
    offset,
    -nh
  ],
  down: (_cw, ch, _nw, _nh, offset) => [
    offset,
    ch
  ],
  left: (_cw, _ch, nw, _nh, offset) => [
    -nw,
    offset
  ],
  right: (cw, _ch, _nw, _nh, offset) => [cw, offset]
};
var AssetLoader = class {
  constructor() {
    // Cache agora armazena o par de assets carregados para um mapa
    __publicField(this, "mapAssetsCache", /* @__PURE__ */ new Map());
    __publicField(this, "individualTilesetCache", /* @__PURE__ */ new Map());
    __publicField(this, "spriteCache", /* @__PURE__ */ new Map());
    __publicField(this, "mapCache", /* @__PURE__ */ new Map());
    __publicField(this, "jsonCache", /* @__PURE__ */ new Map());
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
    await this.loadConnectedMapsRecursive(
      centerMap,
      0,
      0,
      0,
      maxDepth,
      visited,
      allPlacedMaps,
      render
    );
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
        this.loadMapAssets(
          mapDef.primaryMetatilesPath,
          mapDef.secondaryMetatilesPath
        )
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
  async preloadSprite(key, path) {
    if (this.spriteCache.has(key)) {
      return this.spriteCache.get(key);
    }
    const img = await this.loadImage(path);
    this.spriteCache.set(key, img);
    return img;
  }
  getSprite(key) {
    const img = this.spriteCache.get(key);
    if (!img) {
      console.warn(
        `[Loader Warning] Sprite '${key}' n\xE3o foi pre-carregado! Rea\xE7\xF5es visuais podem falhar.`
      );
      return new Image();
    }
    return img;
  }
  /**
   * Carrega os tilesets Primário e Secundário e unifica as paletas.
   */
  async loadMapAssets(primaryPath, secondaryPath) {
    const [primaryData, secondaryData] = await Promise.all([
      this.loadIndividualTileset(primaryPath),
      this.loadIndividualTileset(secondaryPath)
    ]);
    const mapPalettes = [];
    for (let i = 0; i < 16; i++) {
      if (i < 6) {
        mapPalettes[i] = primaryData.palettes[i];
      } else {
        const secPal = secondaryData.palettes[i];
        if (this.isValidPalette(secPal)) {
          mapPalettes[i] = secPal;
        } else {
          const primPal = primaryData.palettes[i];
          mapPalettes[i] = this.isValidPalette(primPal) ? primPal : secPal;
        }
      }
    }
    const getCompleteColoredTiles = (cachedData, palettes) => {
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
      mapPalettes
    );
    const secondaryColoredTiles = getCompleteColoredTiles(
      secondaryData,
      mapPalettes
    );
    return {
      primary: {
        path: primaryPath,
        img: primaryData.img,
        metatiles: primaryData.metatiles,
        palettes: mapPalettes,
        coloredTiles: primaryColoredTiles,
        totalTiles: primaryData.img.width / 8 * (primaryData.img.height / 8)
      },
      secondary: {
        path: secondaryPath,
        img: secondaryData.img,
        metatiles: secondaryData.metatiles,
        palettes: mapPalettes,
        coloredTiles: secondaryColoredTiles,
        totalTiles: secondaryData.img.width / 8 * (secondaryData.img.height / 8)
      }
    };
  }
  clearCache() {
    this.mapCache.clear();
    this.mapAssetsCache.clear();
    console.log("[Loader] Cache cleared.");
  }
  loadSpriteSheet(path) {
    return this.loadImage(path);
  }
  loadIndividualTileset(path) {
    if (this.individualTilesetCache.has(path)) {
      return this.individualTilesetCache.get(path);
    }
    console.log(`[Loader] Loading and caching unique tileset:`, path);
    const loadPromise = (async () => {
      const imgPath = `${path}/tiles.png`;
      const outputPath = path.replace("./data", "./output");
      const metatilesPath = outputPath + "_metatiles.json";
      const [img, metatiles] = await Promise.all([
        this.loadImage(imgPath),
        this.loadJSON(metatilesPath)
      ]);
      const palettePromises = [];
      for (let i = 0; i < 16; i++) {
        const fileName = `${i.toString().padStart(2, "0")}.pal`;
        const palFileUrl = `${path}/palettes/${fileName}`;
        palettePromises.push(
          fetch(palFileUrl).then((res) => res.ok ? res.text() : null).then((content) => content ? parseJascPal(content) : [])
        );
      }
      const rawPalettes = await Promise.all(palettePromises);
      const coloredTiles = [];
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
        coloredTiles
      };
    })();
    this.individualTilesetCache.set(path, loadPromise);
    return loadPromise;
  }
  isValidPalette(palette) {
    if (!palette || palette.length === 0) return false;
    const visibleColors = palette.slice(1).map((color) => parseColor(color));
    const isAllBlack = visibleColors.every(
      (color) => color.r === 0 && color.g === 0 && color.b === 0
    );
    if (isAllBlack) return false;
    const isAllDebugBlue = visibleColors.every(
      (color) => color.r === 0 && color.g === 0 && color.b === 255
    );
    if (isAllDebugBlue) return false;
    const isAllDebugPink = visibleColors.every(
      (color) => color.r === 255 && color.g === 0 && color.b === 255
    );
    if (isAllDebugPink) return false;
    return true;
  }
  async ensureIdMapLoaded() {
    if (!this.idToNameMap) {
      this.idToNameMap = await this.loadJSON(
        "output/map_id_to_name.json"
      );
    }
  }
  async loadConnectedMapsRecursive(parentMap, parentX, parentY, currentDepth, maxDepth, visited, accumulator, render) {
    if (!parentMap.definition.connections) return;
    if (currentDepth >= maxDepth) return;
    const connectionPromises = parentMap.definition.connections.map(
      async (conn) => {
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
      }
    );
    await Promise.all(connectionPromises);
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
    if (this.jsonCache.has(src)) {
      return this.jsonCache.get(src);
    }
    const response = await fetch(src);
    if (!response.ok)
      throw new Error(
        `Failed to load JSON from ${src}: ${response.status} ${response.statusText}`
      );
    this.jsonCache.set(src, response.json());
    return this.jsonCache.get(src);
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
var DefaultControls = {
  ["UP" /* UP */]: ["ArrowUp"],
  ["DOWN" /* DOWN */]: ["ArrowDown"],
  ["LEFT" /* LEFT */]: ["ArrowLeft"],
  ["RIGHT" /* RIGHT */]: ["ArrowRight"],
  ["A" /* A */]: ["z"],
  ["B" /* B */]: ["x"],
  ["START" /* START */]: ["Enter"],
  ["SELECT" /* SELECT */]: ["Shift"]
};
var InputHandler = class {
  constructor(customControls) {
    __publicField(this, "heldDirections", []);
    __publicField(this, "keysHeld", /* @__PURE__ */ new Set());
    __publicField(this, "keysJustPressed", /* @__PURE__ */ new Set());
    __publicField(this, "controlMap");
    window.addEventListener("keydown", (e) => this.onKeyDown(e));
    window.addEventListener("keyup", (e) => this.onKeyUp(e));
    this.controlMap = customControls || DefaultControls;
  }
  isActionHeld(action) {
    const keys = this.controlMap[action];
    return keys.some((key) => this.keysHeld.has(key));
  }
  isActionJustPressed(action) {
    const keys = this.controlMap[action];
    for (const key of keys) {
      if (this.keysJustPressed.has(key)) {
        this.keysJustPressed.delete(key);
        return true;
      }
    }
    return false;
  }
  getDirection() {
    if (this.isActionHeld("UP" /* UP */)) return "up";
    if (this.isActionHeld("DOWN" /* DOWN */)) return "down";
    if (this.isActionHeld("LEFT" /* LEFT */)) return "left";
    if (this.isActionHeld("RIGHT" /* RIGHT */)) return "right";
    return null;
  }
  clearJustPressed() {
    this.keysJustPressed.clear();
  }
  onKeyDown(e) {
    if (!e.repeat) {
      this.keysJustPressed.add(e.key);
    }
    this.keysHeld.add(e.key);
    const dir = this.getDirectionFromKey(e.key);
    if (dir && !this.heldDirections.includes(dir)) {
      this.heldDirections.push(dir);
    }
  }
  onKeyUp(e) {
    const dir = this.getDirectionFromKey(e.key);
    this.keysHeld.delete(e.key);
    this.keysJustPressed.delete(e.key);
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

// src/constants.ts
var TILE_SIZE = 16;
var NUM_TILES_IN_PRIMARY = 640;
var SCREEN_WIDTH = 240;
var SCREEN_HEIGHT = 160;
var WALK_SPEED = TILE_SIZE / 400;
var RUN_SPEED = WALK_SPEED * 3;
var MB_TALL_GRASS = 2;
var MB_EAST_ARROW_WARP = 98;
var MB_WEST_ARROW_WARP = 99;
var MB_NORTH_ARROW_WARP = 100;
var MB_SOUTH_ARROW_WARP = 101;
var MB_DOOR = 105;
var MB_UP_RIGHT_STAIR_WARP = 108;
var MB_UP_LEFT_STAIR_WARP = 109;
var MB_DOWN_RIGHT_STAIR_WARP = 110;
var MB_DOWN_LEFT_STAIR_WARP = 111;
var MB_JUMP_EAST = 56;
var MB_JUMP_WEST = 57;
var MB_JUMP_NORTH = 58;
var MB_JUMP_SOUTH = 59;
var DOOR_ANIM_MAP = {
  675: { id: "pallet" },
  684: { id: "oaks_lab" }
};
var POCKET_ORDER = [
  "POCKET_ITEMS" /* POCKET_ITEMS */,
  "POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */,
  "POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */
];

// src/audio-manager.ts
var _AudioManager = class _AudioManager {
  constructor() {
    __publicField(this, "sounds", /* @__PURE__ */ new Map());
    __publicField(this, "currentBGM", null);
    __publicField(this, "currentBGMKey", null);
    __publicField(this, "bgmVolume", 0.3);
    __publicField(this, "isFading", false);
    __publicField(this, "targetBGMKey", null);
    __publicField(this, "fadeInterval", null);
  }
  static getInstance() {
    if (!_AudioManager._instance) {
      _AudioManager._instance = new _AudioManager();
    }
    return _AudioManager._instance;
  }
  loadSound(key, path) {
    const audio = new Audio(path);
    audio.preload = "auto";
    this.sounds.set(key, audio);
    return audio;
  }
  playBGM(key, loop = true) {
    if (this.currentBGMKey === key && !this.isFading) return;
    this.stopBGM();
    if (!key) return;
    const path = `sound/BGM/${key}.mp3`;
    this.currentBGM = new Audio(path);
    this.currentBGM.loop = loop;
    this.currentBGM.volume = this.bgmVolume;
    this.currentBGM.play().catch((err) => {
      console.error(`[AudioManager] Error while trying to play BGM ${key}:`, err);
    });
    this.currentBGMKey = key;
  }
  stopBGM() {
    if (this.fadeInterval) {
      window.clearInterval(this.fadeInterval);
      this.fadeInterval = null;
    }
    this.isFading = false;
    if (this.currentBGM) {
      this.currentBGM.pause();
      this.currentBGM.currentTime = 0;
      this.currentBGM = null;
      this.currentBGMKey = null;
    }
  }
  fadeOutBGM(durationMs = 2e3) {
    return new Promise((resolve) => {
      if (!this.currentBGM) {
        resolve();
        return;
      }
      this.isFading = true;
      if (this.fadeInterval) {
        window.clearInterval(this.fadeInterval);
      }
      const startVolume = this.currentBGM.volume;
      const steps = 20;
      const interval = durationMs / steps;
      const volumeStep = startVolume / steps;
      this.fadeInterval = setInterval(() => {
        if (this.currentBGM && this.currentBGM.volume - volumeStep > 0) {
          this.currentBGM.volume -= volumeStep;
        } else {
          this.stopBGM();
          resolve();
        }
      }, interval);
    });
  }
  switchBGM(newKey) {
    if (this.currentBGMKey === newKey && !this.isFading) return;
    this.targetBGMKey = newKey;
    if (this.isFading) return;
    this.fadeOutBGM().then(() => {
      if (this.targetBGMKey) {
        this.playBGM(this.targetBGMKey);
      }
    });
  }
  playSFX(key, volume = 0.5) {
    const sound = this.sounds.get(key);
    if (!sound) {
      console.warn(`[AudioManager] Could not find the audio ${key}`);
      return;
    }
    const clone = sound.cloneNode();
    clone.volume = volume;
    clone.play().catch((err) => {
      console.error(
        `[AudioManager] Error while trying to play audio ${key}:`,
        err
      );
    });
  }
  async preloadSFX(key, path) {
    return new Promise((resolve) => {
      const audio = this.loadSound(key, path);
      audio.oncanplaythrough = () => {
        resolve();
      };
      audio.onerror = (err) => {
        console.warn(
          `[AudioManager] Failed to load audio ${key} at ${path}`,
          err
        );
        resolve();
      };
    });
  }
  async preloadAllSFX(sfxList) {
    const promises = sfxList.map((sfx) => this.preloadSFX(sfx.key, sfx.path));
    await Promise.all(promises);
    console.log(
      `[AudioManager] Successfully loaded ${this.sounds.size} sound effects!`
    );
  }
};
__publicField(_AudioManager, "_instance", null);
var AudioManager = _AudioManager;

// src/physics.ts
var Physics = class {
  static isTileSolid(behavior) {
    return this.BEHAVIORS.includes(behavior);
  }
  static getArrowWarpDirection(behavior) {
    switch (behavior) {
      case MB_EAST_ARROW_WARP:
        return "right";
      // MB_EAST_ARROW_WARP
      case MB_WEST_ARROW_WARP:
        return "left";
      // MB_WEST_ARROW_WARP
      case MB_NORTH_ARROW_WARP:
        return "up";
      // MB_NORTH_ARROW_WARP
      case MB_SOUTH_ARROW_WARP:
        return "down";
      // MB_SOUTH_ARROW_WARP
      default:
        return null;
    }
  }
  static isDoorWarp(behavior) {
    return behavior === MB_DOOR;
  }
  static getStairWarpDirection(behavior) {
    switch (behavior) {
      case MB_UP_LEFT_STAIR_WARP:
        return "up-left";
      case MB_UP_RIGHT_STAIR_WARP:
        return "up-right";
      case MB_DOWN_LEFT_STAIR_WARP:
        return "down-left";
      case MB_DOWN_RIGHT_STAIR_WARP:
        return "down-right";
      default:
        return null;
    }
  }
  static isLedge(behavior, direction) {
    if (behavior === MB_JUMP_NORTH && direction === "up") return true;
    if (behavior === MB_JUMP_SOUTH && direction === "down") return true;
    if (behavior === MB_JUMP_EAST && direction === "right") return true;
    if (behavior === MB_JUMP_WEST && direction === "left") return true;
    return false;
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

// src/drawer.ts
var Drawer = class {
  static drawMetatile(fgCtx, bgCtx, map, globalMetatileID, x, y) {
    let definition;
    if (globalMetatileID < NUM_TILES_IN_PRIMARY) {
      definition = map.assets.primary.metatiles[globalMetatileID];
    } else {
      definition = map.assets.secondary.metatiles[globalMetatileID - NUM_TILES_IN_PRIMARY];
    }
    if (!definition) {
      bgCtx.fillStyle = "magenta";
      bgCtx.fillRect(x, y, 16, 16);
      console.warn(`Defini\xE7\xE3o de metatile n\xE3o encontrada para ID ${globalMetatileID}`);
      return;
    }
    this.drawLayer(bgCtx, map, definition.layers.bottom, x, y);
    if (definition.layerType === 0) {
      this.drawLayer(fgCtx, map, definition.layers.top, x, y);
    } else {
      this.drawLayer(bgCtx, map, definition.layers.top, x, y);
    }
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
      if (!img) {
        console.warn(`Paleta ${paletteId} n\xE3o encontrada para tile ${rawTileId} na primary, usando fallback`);
        img = map.assets.primary.coloredTiles.find((canvas) => canvas !== void 0);
      }
      localX = rawTileId % tilesPerRow * 8;
      localY = Math.floor(rawTileId / tilesPerRow) * 8;
    } else {
      img = map.assets.secondary.coloredTiles[paletteId];
      if (!img) {
        console.warn(
          `Paleta ${paletteId} n\xE3o encontrada para tile ${rawTileId}, usando fallback`
        );
        img = map.assets.secondary.coloredTiles.find(
          (canvas) => canvas !== void 0
        );
      }
      const normalizedId = rawTileId - NUM_TILES_IN_PRIMARY;
      localX = normalizedId % tilesPerRow * 8;
      localY = Math.floor(normalizedId / tilesPerRow) * 8;
    }
    if (!hFlip && !vFlip) {
      canvasCtx.drawImage(img, localX, localY, 8, 8, destX, destY, 8, 8);
      return;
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
  static drawWarpArrow(ctx, dir, x, y, camera) {
    const img = assetLoader.getSprite("arrow");
    if (!img) return;
    const frameIndex = Math.floor(performance.now() / 500) % 2;
    const dirRowMap = {
      "up": 0,
      "down": 2,
      "left": 4,
      "right": 6
    };
    const srcY = (dirRowMap[dir] + frameIndex) * 16;
    const screenX = Math.floor(x - camera.x);
    const screenY = Math.floor(y - camera.y);
    ctx.drawImage(img, 0, srcY, 16, 16, screenX, screenY, 16, 16);
  }
};

// src/config/animations.ts
var ANIMATIONS = {
  "data/tilesets/primary/general": [
    {
      metatileId: 4,
      tl: [
        { sourceId: "STATIC", srcY: 0, srcX: 0 },
        { sourceId: "FLOWER_RED", srcY: 0, srcX: 0 }
      ],
      tr: [
        { sourceId: "STATIC", srcY: 0, srcX: 8 },
        { sourceId: "FLOWER_RED", srcY: 0, srcX: 8 }
      ],
      bl: [
        { sourceId: "STATIC", srcY: 8, srcX: 0 },
        { sourceId: "FLOWER_RED", srcY: 8, srcX: 0 }
      ],
      br: [
        { sourceId: "STATIC", srcY: 0, srcX: 8 },
        { sourceId: "FLOWER_RED", srcY: 8, srcX: 8 }
      ]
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
      metatileId: 274,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 0 }],
      br: [
        { sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 },
        { sourceId: "LAND_WATER", srcY: 16, srcX: 0 }
      ]
    },
    {
      metatileId: 275,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 8 }],
      bl: [
        { sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 },
        { sourceId: "LAND_WATER", srcY: 16, srcX: 8 }
      ],
      br: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 8 }]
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
      metatileId: 282,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 160, srcX: 0 }],
      tr: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 },
        { sourceId: "LAND_WATER", srcY: 24, srcX: 0 }
      ],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 168, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
    },
    {
      metatileId: 283,
      tl: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 },
        { sourceId: "LAND_WATER", srcY: 24, srcX: 8 }
      ],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 8 }]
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
      metatileId: 288,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 8 }]
    },
    {
      metatileId: 289,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 8 }]
    },
    {
      metatileId: 291,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 192, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 200, srcX: 8 }]
    },
    {
      metatileId: 293,
      tl: [
        { sourceId: "LAND_WATER", srcY: 48, srcX: 8, vFlip: true, hFlip: true }
      ],
      tr: void 0,
      bl: void 0,
      br: void 0
    },
    {
      metatileId: 294,
      tl: void 0,
      tr: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8, vFlip: true }],
      bl: void 0,
      br: void 0
    },
    {
      metatileId: 296,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 176, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 184, srcX: 8 }]
    },
    {
      metatileId: 297,
      tl: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 },
        { sourceId: "STATIC", srcY: 80, srcX: 0 }
      ],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 0, srcX: 8 }],
      bl: [
        { sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 },
        { sourceId: "STATIC", srcY: 88, srcX: 0 }
      ],
      br: [{ sourceId: "OCEAN_WATER", srcY: 8, srcX: 8 }]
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
      metatileId: 302,
      tl: void 0,
      tr: void 0,
      bl: void 0,
      br: [{ sourceId: "LAND_WATER", srcY: 48, srcX: 8 }]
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
      metatileId: 464,
      tl: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 },
        { sourceId: "OCEAN_WATER", srcY: 64, srcX: 0 }
      ],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 8 }]
    },
    {
      metatileId: 465,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 }],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 40, srcX: 0 }],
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
    }
  ],
  "data/tilesets/secondary/pallet_town": [
    {
      metatileId: 721,
      tl: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 0 },
        { sourceId: "STATIC", srcY: 16, srcX: 0 }
      ],
      tr: [{ sourceId: "OCEAN_WATER", srcY: 240, srcX: 8 }],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 248, srcX: 8 }]
    },
    {
      metatileId: 722,
      tl: [{ sourceId: "OCEAN_WATER", srcY: 256, srcX: 0 }],
      tr: [
        { sourceId: "OCEAN_WATER", srcY: 32, srcX: 8 },
        { sourceId: "STATIC", srcY: 32, srcX: 8 }
      ],
      bl: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 0 }],
      br: [{ sourceId: "OCEAN_WATER", srcY: 264, srcX: 8 }]
    }
  ]
};
var ANIMATION_SOURCES = {
  FLOWER_RED: {
    id: "FLOWER_RED",
    path: "./data/tilesets/primary/general/anim/flower",
    frames: 5,
    interval: 300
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
  },
  STATIC: {
    id: "STATIC",
    path: "./data/tilesets/primary/general/anim/static",
    frames: 1,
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
    for (const [tilesetPath, configs] of Object.entries(ANIMATIONS)) {
      const normalizedPath = tilesetPath.replace(/^\.\//, "");
      configs.forEach((config) => {
        const uniqueKey = `${normalizedPath}_${config.metatileId}`;
        this.metatileConfigs.set(uniqueKey, config);
      });
    }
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
  getConfig(metatileId, primaryPath, secondaryPath) {
    const isPrimary = metatileId < NUM_TILES_IN_PRIMARY;
    const rawPath = isPrimary ? primaryPath : secondaryPath;
    const normalizedPath = rawPath.replace(/^\.\//, "");
    const uniqueKey = `${normalizedPath}_${metatileId}`;
    return this.metatileConfigs.get(uniqueKey);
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
  constructor(canvasId, width, height, entityManager) {
    __publicField(this, "tileAnimator");
    __publicField(this, "ctx");
    __publicField(this, "offscreenBackground");
    __publicField(this, "offscreenForeground");
    __publicField(this, "activeAnimations", []);
    __publicField(this, "fadeAlpha", 0);
    // 0 = totalmente transparente, 1 = totalmente
    __publicField(this, "entityManager");
    __publicField(this, "canvasPool", []);
    const canvas = document.getElementById(canvasId);
    canvas.width = width;
    canvas.height = height;
    this.ctx = canvas.getContext("2d");
    this.tileAnimator = new TileAnimator();
    this.entityManager = entityManager;
    this.offscreenBackground = document.createElement("canvas");
    this.offscreenForeground = document.createElement("canvas");
  }
  setWorld(cluster, delta, camera) {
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
  async loadAnimations(loader) {
    await this.tileAnimator.loadAnimations(loader);
  }
  updateAnimations(delta) {
    this.tileAnimator.update(delta);
  }
  // Prepara um novo canvas com o mundo carregado, mas não o desenha ainda. Chamado durante transições para evitar glitches.
  prepareWorldCanvas(cluster, delta, camera) {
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
    const bgContext = bgCanvas.getContext("2d");
    const fgContext = fgCanvas.getContext("2d");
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
          `[Renderer] Drawing prerendered canvas for map ${map.definition.id} at (${x}, ${y})`
        );
        bgContext.drawImage(map.prerenderedCanvas.bg, destX, destY);
        fgContext.drawImage(map.prerenderedCanvas.fg, destX, destY);
        return;
      }
      this.prerenderMapAsync(map);
      let startTx = 0;
      let startTy = 0;
      let endTx = map.width;
      let endTy = map.height;
      if (camera) {
        const camRelX = camera.x - destX;
        const camRelY = camera.y - destY;
        const margin = 2;
        startTx = Math.max(0, Math.floor(camRelX / 16) - margin);
        startTy = Math.max(0, Math.floor(camRelY / 16) - margin);
        endTx = Math.min(
          map.width,
          Math.ceil((camRelX + camera.width) / 16) + margin
        );
        endTy = Math.min(
          map.height,
          Math.ceil((camRelY + camera.height) / 16) + margin
        );
      }
      for (let my = startTy; my < endTy; my++) {
        for (let mx = startTx; mx < endTx; mx++) {
          const metatileId = map.layout[my][mx].id;
          const px = destX + mx * 16;
          const py = destY + my * 16;
          const config = this.tileAnimator.getConfig(metatileId, map.assets.primary.path, map.assets.secondary.path);
          if (config?.backgroundMetatileId) {
            Drawer.drawMetatile(
              fgContext,
              bgContext,
              map,
              config.backgroundMetatileId,
              px,
              py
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
  scanAnimationsAsync(cluster) {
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
            const config = this.tileAnimator.getConfig(metatileId, map.assets.primary.path, map.assets.secondary.path);
            if (config) {
              const px = destX + mx * 16;
              const py = destY + currentY * 16;
              this.activeAnimations.push({
                globalX: px,
                globalY: py,
                config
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
  render(camera, player, effectManager, activeOverlay, activeWarpArrow) {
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
    effectManager.draw(this.ctx, camera, "below");
    this.entityManager.draw(this.ctx, camera);
    if (activeOverlay) {
      const img = assetLoader.getSprite(activeOverlay.id);
      const screenX = Math.floor(activeOverlay.x - camera.x);
      const screenY = Math.floor(activeOverlay.y - camera.y);
      this.ctx.drawImage(img, 0, 0, 16, 16, screenX, screenY, 16, 16);
    }
    effectManager.draw(this.ctx, camera, "above");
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
    if (activeWarpArrow) {
      Drawer.drawWarpArrow(
        this.ctx,
        activeWarpArrow.dir,
        activeWarpArrow.x,
        activeWarpArrow.y,
        camera
      );
    }
    if (this.fadeAlpha > 0) {
      this.ctx.fillStyle = `rgba(0, 0, 0, ${this.fadeAlpha})`;
      this.ctx.fillRect(0, 0, this.ctx.canvas.width, this.ctx.canvas.height);
    }
  }
  fadeOut(ms) {
    return new Promise((resolve) => {
      const start = performance.now();
      const animate = (time) => {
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
  fadeIn(ms) {
    return new Promise((resolve) => {
      const start = performance.now();
      const animate = (time) => {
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
  prerenderMapAsync(map) {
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
    const bgCtx = bgCanvas.getContext("2d", { alpha: false });
    const fgCtx = fgCanvas.getContext("2d");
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
  renderActiveAnimations(camera) {
    const camLeft = camera.x;
    const camRight = camera.x + camera.width;
    const camTop = camera.y;
    const camBottom = camera.y + camera.height;
    for (const anim of this.activeAnimations) {
      if (anim.globalX + 16 < camLeft || anim.globalX > camRight || anim.globalY + 16 < camTop || anim.globalY > camBottom) {
        continue;
      }
      const config = anim.config;
      if (config) {
        const screenX = Math.floor(anim.globalX - camera.x);
        const screenY = Math.floor(anim.globalY - camera.y);
        const drawLayers = (layers, offsetX, offsetY) => {
          if (!layers) return;
          layers.forEach((layer) => {
            this.drawQuadrant(
              this.ctx,
              layer.sourceId,
              layer,
              screenX + offsetX,
              screenY + offsetY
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
  drawQuadrant(ctx, sourceId, quadrant, destX, destY) {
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
          8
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
  acquireCanvas(width, height) {
    let canvas = this.canvasPool.pop();
    if (!canvas) {
      console.log(`[Renderer] Allocating new Canvas in memory...`);
      canvas = document.createElement("canvas");
    }
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }
  releaseCanvas(canvas) {
    this.canvasPool.push(canvas);
  }
  static getMetatileDef(map, metatileId) {
    if (metatileId < NUM_TILES_IN_PRIMARY)
      return map.assets.primary.metatiles[metatileId];
    return map.assets.secondary.metatiles[metatileId - NUM_TILES_IN_PRIMARY];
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
      } else if (this.movementType === "jump") {
        spriteIndex = this.getJumpFrameIndex();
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
  getJumpFrameIndex() {
    let phase = 0;
    if (this.moveProgress < 0.33) phase = 0;
    else if (this.moveProgress < 0.66) phase = 1;
    else phase = 2;
    if (phase === 2) return this.idleSpriteIndices[this.direction];
    let isRightFoot;
    if (phase === 0) {
      isRightFoot = this.isRightFoot;
    } else {
      isRightFoot = !this.isRightFoot;
    }
    if (this.direction === "down") return isRightFoot ? 4 : 3;
    else if (this.direction === "up") return isRightFoot ? 6 : 5;
    else if (this.direction === "left") return isRightFoot ? 8 : 7;
    else if (this.direction === "right") return isRightFoot ? 8 : 7;
    return this.idleSpriteIndices[this.direction];
  }
};

// src/entity.ts
var Entity = class {
  constructor(id, defaultSpritesheetPath, runningSpritesheetPath = "", flag = null) {
    __publicField(this, "id");
    __publicField(this, "x", 0);
    __publicField(this, "y", 0);
    __publicField(this, "z", 0);
    __publicField(this, "width", 16);
    __publicField(this, "height", 16);
    __publicField(this, "isMoving", false);
    __publicField(this, "isVisible", true);
    __publicField(this, "facingDir", "down");
    __publicField(this, "animator");
    __publicField(this, "isInTallGrass", false);
    __publicField(this, "isAnimationOverride", false);
    __publicField(this, "flag", null);
    // Uso geral para scripts
    __publicField(this, "audioManager", AudioManager.getInstance());
    __publicField(this, "isRunning", false);
    __publicField(this, "moveDir", null);
    __publicField(this, "moveProgress", 0);
    __publicField(this, "isLockedRunning", false);
    __publicField(this, "defaultSpritesheet", null);
    __publicField(this, "runningSpritesheet", null);
    __publicField(this, "defaultSpritesheetPath");
    __publicField(this, "runningSpritesheetPath");
    this.id = id;
    this.defaultSpritesheetPath = defaultSpritesheetPath;
    this.runningSpritesheetPath = runningSpritesheetPath;
    this.flag = flag;
    this.animator = new CharAnimator();
  }
  async loadSpritesheets(assetLoader2) {
    if (this.defaultSpritesheetPath)
      this.defaultSpritesheet = await assetLoader2.loadSpriteSheet(
        this.defaultSpritesheetPath
      );
    if (this.runningSpritesheetPath)
      this.runningSpritesheet = await assetLoader2.loadSpriteSheet(
        this.runningSpritesheetPath
      );
  }
  startMove(dir) {
    if (!dir) return;
    this.isMoving = true;
    this.moveDir = dir;
    this.facingDir = dir;
    this.moveProgress = 0;
    this.animator.onNewTile();
  }
  tryStartMove(dir, isRunning, worldCluster, entityManager) {
    if (this.isMoving) return false;
    if (!dir) return false;
    if (this.facingDir !== dir) {
      this.facingDir = dir;
      this.animator.update(false, this.facingDir, isRunning ? "run" : "walk", 0);
    }
    let nextX = this.x;
    let nextY = this.y;
    if (dir === "up") nextY -= TILE_SIZE;
    if (dir === "down") nextY += TILE_SIZE;
    if (dir === "left") nextX -= TILE_SIZE;
    if (dir === "right") nextX += TILE_SIZE;
    if (this.canMoveInWorld(worldCluster, nextX, nextY) && !entityManager.getEntityAt(nextX, nextY)) {
      this.startMove(dir);
      return true;
    }
    return false;
  }
  continueMove(dt, isRunning = false) {
    if (this.isAnimationOverride) return;
    this.isRunning = isRunning;
    const speed = isRunning ? RUN_SPEED : WALK_SPEED;
    let step = speed * dt;
    if (this.moveProgress + step >= TILE_SIZE) {
      step = TILE_SIZE - this.moveProgress;
      this.moveProgress = TILE_SIZE;
    } else {
      this.moveProgress += step;
    }
    switch (this.moveDir) {
      case "up":
        this.y -= step;
        break;
      case "down":
        this.y += step;
        break;
      case "left":
        this.x -= step;
        break;
      case "right":
        this.x += step;
        break;
    }
    this.animator.update(
      this.isMoving,
      this.facingDir,
      isRunning ? "run" : "walk",
      this.moveProgress
    );
    if (this.moveProgress >= TILE_SIZE) {
      this.finishMove(isRunning);
    }
  }
  finishMove(wasRunning = false) {
    this.isMoving = false;
    this.isRunning = false;
    this.moveDir = null;
    this.snapToGrid();
    this.animator.update(false, this.facingDir, wasRunning ? "run" : "walk", 0);
  }
  getState() {
    const spriteSheet = this.isRunning ? this.runningSpritesheet : this.defaultSpritesheet;
    const { sx, sy, flip } = this.animator.getFrame();
    if (!spriteSheet) return null;
    return {
      image: spriteSheet,
      sx,
      sy,
      x: Math.floor(this.x),
      y: Math.floor(this.y - 16 - this.z),
      width: 16,
      height: 32,
      flip,
      isVisible: this.isVisible
    };
  }
  snapToGrid() {
    this.x = Math.round(this.x / TILE_SIZE) * TILE_SIZE;
    this.y = Math.round(this.y / TILE_SIZE) * TILE_SIZE;
  }
  forceMove(dir) {
    this.moveDir = dir;
    this.facingDir = dir;
    this.isMoving = true;
    this.moveProgress = 0;
    this.animator.onNewTile();
  }
  async forceStairMove(stairDir, variation = "entering", duration = 400) {
    return new Promise((resolve) => {
      const startX = this.x;
      const startY = this.y;
      const moveX = stairDir.includes("right") ? TILE_SIZE : -TILE_SIZE;
      let moveY;
      if (variation === "entering") {
        moveY = stairDir.includes("down") ? TILE_SIZE / 4 : -TILE_SIZE / 2;
      } else {
        moveY = stairDir.includes("down") ? TILE_SIZE / 2 : -TILE_SIZE / 2;
      }
      this.facingDir = stairDir.includes("right") ? "right" : "left";
      this.isLockedRunning = false;
      this.isAnimationOverride = true;
      this.isMoving = true;
      const startTime = performance.now();
      const animate = (timestamp) => {
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);
        this.x = startX + moveX * progress;
        this.y = startY + moveY * progress;
        const walkCycle = [0, 1, 2, 1];
        const phase = Math.floor(progress * walkCycle.length) % walkCycle.length;
        this.animator.update(
          true,
          this.facingDir,
          "walk",
          phase * (TILE_SIZE / walkCycle.length)
        );
        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          this.x = startX + moveX;
          this.y = startY + moveY;
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }
  async forceJump(dir, durationMs = 300) {
    return new Promise((resolve) => {
      const startX = this.x;
      const startY = this.y;
      let moveX = 0;
      let moveY = 0;
      const jumpDistance = TILE_SIZE * 2;
      if (dir === "up") moveY = -jumpDistance;
      if (dir === "down") moveY = jumpDistance;
      if (dir === "left") moveX = -jumpDistance;
      if (dir === "right") moveX = jumpDistance;
      this.facingDir = dir;
      this.isLockedRunning = false;
      this.isAnimationOverride = true;
      this.isMoving = true;
      const startTime = performance.now();
      const animate = (timestamp) => {
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / durationMs, 1);
        this.x = startX + moveX * progress;
        this.y = startY + moveY * progress;
        this.z = Math.sin(progress * Math.PI) * 16;
        this.animator.update(true, this.facingDir, "jump", progress);
        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          this.x = startX + moveX;
          this.y = startY + moveY;
          this.z = 0;
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);
          resolve();
        }
      };
      this.audioManager.playSFX("player_jump");
      requestAnimationFrame(animate);
    });
  }
  async playAnimationInPlace(animation, speed, duration) {
    return new Promise((resolve) => {
      this.isMoving = true;
      this.isAnimationOverride = true;
      const startTime = performance.now();
      let lastTimestamp = startTime;
      let fakeProgress = 0;
      const animate = (timestamp) => {
        const elapsed = timestamp - startTime;
        const dt = timestamp - lastTimestamp;
        lastTimestamp = timestamp;
        fakeProgress += speed * dt;
        if (fakeProgress >= TILE_SIZE) {
          fakeProgress -= TILE_SIZE;
          this.animator.onNewTile();
        }
        this.animator.update(true, this.facingDir, animation, fakeProgress);
        if (elapsed < duration) {
          requestAnimationFrame(animate);
        } else {
          this.isMoving = false;
          this.isAnimationOverride = false;
          this.animator.update(false, this.facingDir, "walk", 0);
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }
  canMoveInWorld(worldCluster, targetGlobalX, targetGlobalY) {
    const targetMap = this.getMapForPosition(
      worldCluster,
      targetGlobalX,
      targetGlobalY
    );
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
};

// src/player.ts
var Player = class extends Entity {
  constructor(input, saveManager) {
    super(
      "PLAYER",
      "./graphics/object_events/pics/people/red_normal.png",
      "./graphics/object_events/pics/people/red_surf_run.png"
    );
    __publicField(this, "saveManager");
    __publicField(this, "onStepComplete");
    __publicField(this, "onBump");
    __publicField(this, "lastBumpedDirection", null);
    __publicField(this, "lastBumpTime", 0);
    __publicField(this, "BUMP_COOLDOWN", 500);
    // ms
    __publicField(this, "input");
    __publicField(this, "activeEvent", null);
    this.saveManager = saveManager;
    this.input = input;
  }
  tryInteract(entityManager, scriptRunner, mapManager) {
    const intendedDir = this.input.getDirection();
    const isTryingToLeave = intendedDir && intendedDir !== this.facingDir;
    if (this.isMoving || isTryingToLeave) {
      this.activeEvent = null;
      return null;
    }
    const targetPos = this.getTargetGridPosition();
    const currentMap = mapManager.getCurrentPlayerMap();
    if (!currentMap) {
      this.activeEvent = null;
      return null;
    }
    const isAPressed = this.input.isActionJustPressed("A" /* A */);
    if (isAPressed) {
      if (this.tryInteractWithEntity(
        targetPos.gridX,
        targetPos.gridY,
        entityManager,
        scriptRunner,
        currentMap
      ))
        return this.activeEvent;
    }
    if (this.tryInteractWithBgEvent(
      targetPos.gridX,
      targetPos.gridY,
      mapManager,
      scriptRunner,
      isAPressed
    )) {
      return this.activeEvent;
    }
    this.activeEvent = null;
    return null;
  }
  handlePlayerInputAndMove(worldCluster, entityManager, mapManager) {
    if (this.isMoving) return;
    const dir = this.input.getDirection();
    if (dir) {
      const isRunning = this.input.isActionHeld("B" /* B */);
      const hasMoved = this.tryStartMove(
        dir,
        isRunning,
        worldCluster,
        entityManager
      );
      if (hasMoved) {
        this.lastBumpedDirection = null;
      } else {
        const currentTime = performance.now();
        if (this.lastBumpedDirection !== dir || currentTime - this.lastBumpTime >= this.BUMP_COOLDOWN) {
          let nextX = this.x;
          let nextY = this.y;
          if (dir === "up") nextY -= TILE_SIZE;
          if (dir === "down") nextY += TILE_SIZE;
          if (dir === "left") nextX -= TILE_SIZE;
          if (dir === "right") nextX += TILE_SIZE;
          const targetGridX = Math.round(nextX / TILE_SIZE);
          const targetGridY = Math.round(nextY / TILE_SIZE);
          const isSilentBump = this.shouldCancelBumpEffect(
            mapManager,
            Math.round(this.x / TILE_SIZE),
            Math.round(this.y / TILE_SIZE),
            targetGridX,
            targetGridY,
            dir
          );
          if (!isSilentBump) {
            this.audioManager.playSFX("player_bump");
            this.playAnimationInPlace(
              this.isRunning ? "run" : "walk",
              this.isRunning ? RUN_SPEED : WALK_SPEED,
              500
            );
          }
          if (this.onBump) {
            this.onBump(targetGridX, targetGridY, dir);
          }
          this.lastBumpedDirection = dir;
          this.lastBumpTime = currentTime;
        }
      }
    } else {
      this.lastBumpedDirection = null;
    }
  }
  continueMove(dt) {
    const isRunning = this.input.isActionHeld("B" /* B */) && this.isMoving;
    super.continueMove(dt, isRunning);
  }
  isCorrectFacingDir(requiredDirection) {
    if (requiredDirection === "BG_EVENT_PLAYER_FACING_ANY") return true;
    const dirMap = {
      BG_EVENT_PLAYER_FACING_UP: "up",
      BG_EVENT_PLAYER_FACING_DOWN: "down",
      BG_EVENT_PLAYER_FACING_LEFT: "left",
      BG_EVENT_PLAYER_FACING_RIGHT: "right"
    };
    return this.facingDir === dirMap[requiredDirection];
  }
  getTargetGridPosition() {
    let targetX = this.x;
    let targetY = this.y;
    if (this.facingDir === "up") targetY -= TILE_SIZE;
    if (this.facingDir === "down") targetY += TILE_SIZE;
    if (this.facingDir === "left") targetX -= TILE_SIZE;
    if (this.facingDir === "right") targetX += TILE_SIZE;
    const gridX = Math.round(targetX / TILE_SIZE);
    const gridY = Math.round(targetY / TILE_SIZE);
    return { gridX, gridY };
  }
  tryInteractWithEntity(targetGridX, targetGridY, entityManager, scriptRunner, currentMap) {
    const targetEntity = entityManager.getEntityAt(
      targetGridX * TILE_SIZE,
      targetGridY * TILE_SIZE
    );
    if (targetEntity?.scriptId && targetEntity.scriptId !== "0x0") {
      let gbaDir = "DIR_SOUTH";
      if (this.facingDir === "up") gbaDir = "DIR_NORTH";
      else if (this.facingDir === "down") gbaDir = "DIR_SOUTH";
      else if (this.facingDir === "left") gbaDir = "DIR_WEST";
      else if (this.facingDir === "right") gbaDir = "DIR_EAST";
      this.saveManager.setVariable("VAR_FACING", gbaDir);
      if (targetEntity.objectEvent) {
        this.activeEvent = targetEntity.objectEvent;
        scriptRunner.executeEvent(targetEntity.objectEvent, currentMap);
      }
      return true;
    }
    return false;
  }
  tryInteractWithBgEvent(targetGridX, targetGridY, mapManager, scriptRunner, isAPressed) {
    const bgEventHit = mapManager.getBgEventAt(targetGridX, targetGridY);
    if (bgEventHit) {
      const { event, placedMap } = bgEventHit;
      let canInteract = this.isCorrectFacingDir(event.player_facing_dir);
      if (event.type === "sign" && (this.facingDir === "left" || this.facingDir === "right")) {
        canInteract = false;
      }
      if (canInteract) {
        if (this.activeEvent !== event || isAPressed) {
          this.activeEvent = event;
          scriptRunner.executeEvent(event, placedMap);
        }
        return true;
      }
    }
    return false;
  }
  shouldCancelBumpEffect(mapManager, currentGridX, currentGridY, targetGridX, targetGridY, direction) {
    const bgEventHit = mapManager.getBgEventAt(targetGridX, targetGridY);
    if (bgEventHit) {
      const { event } = bgEventHit;
      let isInteractingWithEvent = this.isCorrectFacingDir(
        event.player_facing_dir
      );
      if (event.type === "sign" && (this.facingDir === "left" || this.facingDir === "right")) {
        isInteractingWithEvent = false;
      }
      if (isInteractingWithEvent) {
        return true;
      }
    }
    const currentMap = mapManager.getCurrentPlayerMap();
    const targetMap = mapManager.getMapAtGrid(targetGridX, targetGridY);
    if (currentMap) {
      const currentBehaviorId = mapManager.getMetatileBehavior(
        currentMap,
        currentGridX,
        currentGridY
      );
      const stairDir = Physics.getStairWarpDirection(currentBehaviorId);
      if (stairDir) {
        if (stairDir.includes("right") && direction === "right") return true;
        if (stairDir.includes("left") && direction === "left") return true;
      }
      const expectedExitDir = Physics.getArrowWarpDirection(currentBehaviorId);
      if (expectedExitDir && expectedExitDir === direction) return true;
    }
    if (targetMap) {
      const targetBehaviorId = mapManager.getMetatileBehavior(
        targetMap,
        targetGridX,
        targetGridY
      );
      if (Physics.isDoorWarp(targetBehaviorId)) {
        return true;
      }
    }
    return false;
  }
  finishMove(wasRunning = false) {
    super.finishMove(wasRunning);
    if (this.onStepComplete) {
      const currentGridX = Math.round(this.x / TILE_SIZE);
      const currentGridY = Math.round(this.y / TILE_SIZE);
      this.onStepComplete(currentGridX, currentGridY);
    }
  }
};

// src/effects.ts
var EffectManager = class {
  constructor() {
    __publicField(this, "activeEffects", []);
    __publicField(this, "emotionEffectYOffset", {
      "exclamation": 0,
      "double_exclamation": 16,
      "x": 32,
      "smile": 48,
      "question": 64
    });
    __publicField(this, "behaviorToEffect", {
      [MB_TALL_GRASS]: {
        id: "grass_rustle",
        frameWidth: 16,
        frameHeight: 16,
        totalFrames: 4,
        durationPerFrameMs: 100,
        frameOffsetY: 1,
        layer: "above"
      }
    });
    __publicField(this, "BASE_DOOR_CONFIG", {
      frameWidth: 16,
      frameHeight: 16,
      totalFrames: 3,
      durationPerFrameMs: 100,
      holdLastFrame: true,
      frameOffsetY: 0,
      layer: "below",
      soundEffectKey: "door_open"
    });
  }
  spawnEffect(effect) {
    this.activeEffects.push({
      frameWidth: 16,
      // Fallbacks de segurança caso algo venha vazio
      frameHeight: 16,
      totalFrames: 1,
      durationPerFrameMs: 100,
      sheetAxis: "y",
      ...effect,
      currentFrame: effect.currentFrame ?? 0,
      layer: effect.layer ?? "above",
      elapsedMs: 0,
      isFinished: false,
      currentYDrawOffset: 0,
      trajectoryIndex: 0,
      trajectoryElapsedMs: 0
    });
  }
  spawnStepEffect(behaviorId, pixelX, pixelY) {
    const effect = this.behaviorToEffect[behaviorId];
    if (!effect) {
      return;
    }
    const img = assetLoader.getSprite(effect.id);
    if (!img) {
      return;
    }
    this.spawnEffect({
      ...effect,
      sprite: img,
      x: pixelX,
      y: pixelY
    });
  }
  spawnDoorOpenEffect(x, y, config) {
    const img = assetLoader.getSprite(config.id);
    if (!img) {
      console.warn(
        `Sprite para efeito de porta "${config.id}" n\xE3o encontrado.`
      );
      return;
    }
    this.spawnEffect({
      ...this.BASE_DOOR_CONFIG,
      ...config,
      sprite: img,
      x,
      y
    });
  }
  spawnDoorCloseEffect(x, y, config) {
    const img = assetLoader.getSprite(config.id);
    if (!img) {
      console.warn(
        `Sprite para efeito de porta "${config.id}" n\xE3o encontrado.`
      );
      return;
    }
    const safeTotalFrames = config.totalFrames ?? this.BASE_DOOR_CONFIG.totalFrames ?? 3;
    this.spawnEffect({
      ...this.BASE_DOOR_CONFIG,
      ...config,
      sprite: img,
      x,
      y,
      reverse: true,
      holdLastFrame: false,
      currentFrame: safeTotalFrames - 1,
      layer: "below"
    });
  }
  spawnJumpDustEffect(x, y) {
    const img = assetLoader.getSprite("ground_impact_dust_brown");
    if (!img) {
      console.error("Sprite 'ground_impact_dust_brown' not found.");
      return;
    }
    this.spawnEffect({
      id: "jump_dust",
      x,
      y: y + 8,
      // Ajuste pois a imagem tem tamanho 16x8 
      sprite: img,
      frameWidth: 16,
      frameHeight: 8,
      totalFrames: 3,
      durationPerFrameMs: 120,
      layer: "above",
      holdLastFrame: false,
      frameOffsetY: 0
    });
  }
  spawnEmoticonEffect(entityX, entityY, type) {
    const emoticonX = entityX;
    const emoticonY = entityY - 16 - 8;
    const img = assetLoader.getSprite("emoticons");
    if (!img) {
      console.error("Sprite 'emoticons' not found.");
      return;
    }
    const config = {
      id: "emoticons",
      x: emoticonX,
      y: emoticonY,
      sprite: img,
      frameOffsetY: this.emotionEffectYOffset[type],
      frameWidth: 16,
      frameHeight: 16,
      totalFrames: 3,
      durationPerFrameMs: 100,
      holdLastFrame: true,
      holdLastFrameDurationMs: 800,
      sheetAxis: "x",
      yTrajectory: [{ targetOffset: -16, durationMs: 100 }, { targetOffset: 0, durationMs: 100 }]
    };
    this.spawnEffect(config);
  }
  clearEffects() {
    this.activeEffects = [];
  }
  /**
   * Atualiza os efeitos, avançando os frames conforme o tempo decorrido.
   * @param delta Tempo em milissegundos desde a última atualização.
   */
  update(delta) {
    for (const effect of this.activeEffects) {
      if (effect.isFinished) continue;
      if (effect.yTrajectory && effect.trajectoryIndex < effect.yTrajectory.length) {
        effect.trajectoryElapsedMs += delta;
        const currentStep = effect.yTrajectory[effect.trajectoryIndex];
        const startOffset = effect.trajectoryIndex === 0 ? 0 : effect.yTrajectory[effect.trajectoryIndex - 1].targetOffset;
        const progress = Math.min(effect.trajectoryElapsedMs / currentStep.durationMs, 1);
        effect.currentYDrawOffset = startOffset + (currentStep.targetOffset - startOffset) * progress;
        if (progress >= 1) {
          effect.trajectoryIndex++;
          effect.trajectoryElapsedMs = 0;
        }
      }
      effect.elapsedMs += delta;
      if (effect.elapsedMs >= effect.durationPerFrameMs) {
        effect.elapsedMs -= effect.durationPerFrameMs;
        if (effect.reverse) {
          if (effect.currentFrame > 0) {
            effect.currentFrame--;
          } else if (effect.holdLastFrame) {
            if (effect.holdLastFrameDurationMs) {
              setTimeout(() => {
                effect.isFinished = true;
              }, effect.holdLastFrameDurationMs);
              effect.holdLastFrameDurationMs = void 0;
            }
          } else {
            effect.isFinished = true;
          }
        } else {
          if (effect.currentFrame < effect.totalFrames - 1) {
            effect.currentFrame++;
          } else if (effect.holdLastFrame) {
            if (effect.holdLastFrameDurationMs) {
              if (effect.holdLastFrameDurationMs) {
                setTimeout(() => {
                  effect.isFinished = true;
                }, effect.holdLastFrameDurationMs);
                effect.holdLastFrameDurationMs = void 0;
              }
            }
          } else {
            effect.isFinished = true;
          }
        }
      }
    }
    this.activeEffects = this.activeEffects.filter((e) => !e.isFinished);
  }
  draw(ctx, camera, targetLayer) {
    for (const effect of this.activeEffects) {
      if (effect.layer !== targetLayer) continue;
      const drawY = effect.y + (effect.currentYDrawOffset || 0);
      const screenX = effect.x - camera.x;
      const screenY = drawY - camera.y;
      if (screenX < -effect.frameWidth || screenX > camera.width || screenY < -effect.frameHeight || screenY > camera.height) {
        continue;
      }
      const offsetY = effect.frameOffsetY || 0;
      const srcX = effect.sheetAxis === "x" ? effect.currentFrame * effect.frameWidth : 0;
      const srcY = effect.sheetAxis === "y" ? effect.currentFrame * effect.frameHeight + offsetY : offsetY;
      ctx.drawImage(
        effect.sprite,
        srcX,
        srcY,
        effect.frameWidth,
        effect.frameHeight,
        screenX,
        screenY,
        effect.frameWidth,
        effect.frameHeight
      );
    }
  }
};

// src/map.ts
var MapManager = class {
  constructor(renderer, player) {
    this.renderer = renderer;
    this.player = player;
    __publicField(this, "currentWorld", null);
    __publicField(this, "currentCenterId", "");
  }
  getMapAtGrid(globalGridX, globalGridY) {
    if (!this.currentWorld) return void 0;
    return this.currentWorld.maps.find((pm) => {
      return globalGridX >= pm.x && globalGridX < pm.x + pm.map.width && globalGridY >= pm.y && globalGridY < pm.y + pm.map.height;
    });
  }
  getBgEventAt(globalGridX, globalGridY) {
    const targetMap = this.getMapAtGrid(globalGridX, globalGridY);
    if (!targetMap || !targetMap.map.definition.bg_events) return void 0;
    const localX = globalGridX - targetMap.x;
    const localY = globalGridY - targetMap.y;
    const bgEvent = targetMap.map.definition.bg_events.find(
      (event) => event.x === localX && event.y === localY
    );
    if (!bgEvent) return void 0;
    return { event: bgEvent, placedMap: targetMap };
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
  getMetatileBehavior(placedMap, globalGridX, globalGridY) {
    const gridX = globalGridX - placedMap.x;
    const gridY = globalGridY - placedMap.y;
    const metatileId = placedMap.map.layout[gridY][gridX].id;
    const metatileDef = Renderer.getMetatileDef(placedMap.map, metatileId);
    return metatileDef.behavior;
  }
  async updateNeighborCache() {
    if (!this.currentWorld) return;
    const centerEntry = this.currentWorld.maps.find(
      (pm) => pm.map.definition.id === this.currentCenterId
    );
    if (!centerEntry || !centerEntry.map.definition.connections) return;
    console.log(
      `[Cache] Initiating background pre-loading of the neighbors of ${this.currentCenterId}...`
    );
    for (const conn of centerEntry.map.definition.connections) {
      const neighborId = conn.map;
      try {
        const neighborCluster = await assetLoader.loadWorldCluster(
          neighborId,
          this.renderer
        );
        neighborCluster.maps.forEach((placedMap) => {
          if (!placedMap.map.prerenderedCanvas) {
            this.renderer.prerenderMapAsync(placedMap.map)?.catch(console.error);
          }
        });
      } catch (error) {
        console.warn(
          `[Cache] Failed to pre-load neighbor ${neighborId}:`,
          error
        );
      }
    }
  }
  async loadMapData(destMapId) {
    const newCluster = await assetLoader.loadWorldCluster(destMapId, this.renderer);
    this.currentWorld = newCluster;
    this.currentCenterId = destMapId;
    const destPlacedMap = newCluster.maps.find(
      (pm) => pm.map.definition.id === destMapId
    );
    if (!destPlacedMap) {
      console.error(`Destination map ${destMapId} not found in loaded cluster`);
    }
    return { newCluster, destPlacedMap };
  }
  static async getDisplayNameForMap(placedMap) {
    const regionSectionId = placedMap.map.definition.region_map_section;
    if (!regionSectionId) {
      console.warn(`Map ${placedMap.map.definition.id} does not have a region map section defined.`);
      return placedMap.map.definition.name;
    }
    const sectionsFile = await assetLoader.loadJSON("data/region_map/region_map_sections.json");
    if (!sectionsFile) {
      console.warn(`Failed to load region map sections data.`);
      return placedMap.map.definition.name;
    }
    const section = sectionsFile.map_sections.find((s) => s.id === regionSectionId);
    return section ? section.name : placedMap.map.definition.name;
  }
};

// src/transitions.ts
var TransitionManager = class {
  constructor(renderer, effectManager, player, camera, mapManager, entityManager, scriptRunner, uiManager) {
    this.renderer = renderer;
    this.effectManager = effectManager;
    this.player = player;
    this.camera = camera;
    this.mapManager = mapManager;
    this.entityManager = entityManager;
    this.scriptRunner = scriptRunner;
    this.uiManager = uiManager;
    __publicField(this, "isTransitioning", false);
    __publicField(this, "isControlLocked", false);
    __publicField(this, "audioManager", AudioManager.getInstance());
    __publicField(this, "previousRegion", null);
  }
  async startDoorTransition(gridX, gridY, warpEvent, doorInitialConfig) {
    const doorConfig = {
      ...this.effectManager.BASE_DOOR_CONFIG,
      ...doorInitialConfig
    };
    if (this.isTransitioning || this.isControlLocked) return;
    this.isTransitioning = true;
    this.isControlLocked = true;
    const doorPixelX = gridX * TILE_SIZE;
    const doorPixelY = gridY * TILE_SIZE;
    this.audioManager.playSFX(doorConfig.soundEffectKey);
    this.effectManager.spawnDoorOpenEffect(doorPixelX, doorPixelY, doorConfig);
    const isDelayDefined = doorConfig.totalFrames && doorConfig.durationPerFrameMs;
    if (!isDelayDefined) {
      console.warn(
        `[Transition] Door config for ${warpEvent.dest_map} is missing frame or duration info, using fallback delay`
      );
    }
    const doorDelay = isDelayDefined ? doorConfig.totalFrames * doorConfig.durationPerFrameMs : 400;
    await this.delay(doorDelay);
    this.player.forceMove("up");
    await this.delay(300);
    this.player.isVisible = false;
    this.effectManager.clearEffects();
    this.effectManager.spawnDoorCloseEffect(doorPixelX, doorPixelY, doorConfig);
    await this.delay(doorDelay);
    await this.renderer.fadeOut(400);
    const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);
    if (!destPlacedMap || !newCluster) {
      console.error(
        `Destination map ${warpEvent.dest_map} not found in loaded cluster`
      );
      return;
    }
    const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
    const targetWarp = destPlacedMap.map.definition.warp_events[targetWarpIndex];
    if (!targetWarp) {
      console.error(
        `Target warp ${warpEvent.dest_warp_id} not found in destination map ${warpEvent.dest_map}`
      );
      return;
    }
    const spawnGridX = targetWarp.x + destPlacedMap.x;
    const spawnGridY = targetWarp.y + destPlacedMap.y;
    this.player.x = spawnGridX * TILE_SIZE;
    this.player.y = spawnGridY * TILE_SIZE;
    this.camera.follow(this.player.x + 8, this.player.y + 8);
    await this.setupMapState(newCluster, destPlacedMap);
    this.player.isVisible = true;
    await this.renderer.fadeIn(400);
    this.isControlLocked = false;
    this.isTransitioning = false;
    this.effectManager.clearEffects();
  }
  async startExitTransition(warpEvent) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.setLocked();
    this.audioManager.playSFX("exit_building");
    await this.renderer.fadeOut(400);
    const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);
    if (!destPlacedMap || !newCluster) {
      this.setUnlocked();
      return;
    }
    await this.setupMapState(newCluster, destPlacedMap);
    const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
    const targetWarp = destPlacedMap.map.definition.warp_events[targetWarpIndex];
    if (!targetWarp) {
      console.error(
        `Target warp ${warpEvent.dest_warp_id} not found in destination map ${warpEvent.dest_map}`
      );
      this.setUnlocked();
      return;
    }
    const spawnGridX = targetWarp.x + destPlacedMap.x;
    const spawnGridY = targetWarp.y + destPlacedMap.y;
    this.player.x = spawnGridX * TILE_SIZE;
    this.player.y = spawnGridY * TILE_SIZE;
    this.player.isVisible = false;
    this.camera.follow(this.player.x + 8, this.player.y + 8);
    const destMetatileId = destPlacedMap.map.layout[targetWarp.y][targetWarp.x].id;
    let doorConfig = void 0;
    const rawDoorConfig = DOOR_ANIM_MAP[destMetatileId];
    if (rawDoorConfig) {
      doorConfig = {
        ...this.effectManager.BASE_DOOR_CONFIG,
        ...rawDoorConfig
      };
    }
    await this.renderer.fadeIn(400);
    const doorPixelX = spawnGridX * TILE_SIZE;
    const doorPixelY = spawnGridY * TILE_SIZE;
    if (doorConfig) {
      this.audioManager.playSFX(doorConfig.soundEffectKey);
      this.effectManager.spawnDoorOpenEffect(
        doorPixelX,
        doorPixelY,
        doorConfig
      );
      const doorDelay = doorConfig.totalFrames * doorConfig.durationPerFrameMs || 400;
      await this.delay(doorDelay);
    }
    this.player.isVisible = true;
    this.player.forceMove("down");
    await this.delay(300);
    if (doorConfig) {
      this.effectManager.clearEffects();
      this.effectManager.spawnDoorCloseEffect(
        doorPixelX,
        doorPixelY,
        doorConfig
      );
      const doorDelay = doorConfig.totalFrames * doorConfig.durationPerFrameMs || 400;
      await this.delay(doorDelay);
    }
    this.effectManager.clearEffects();
    this.setUnlocked();
  }
  async startStairTransition(warpEvent, stairDir) {
    if (this.isTransitioning || this.isControlLocked) return;
    this.setLocked();
    try {
      this.audioManager.playSFX("exit_building");
      await Promise.all([
        this.renderer.fadeOut(400),
        this.player.forceStairMove(stairDir, "entering", 600)
      ]);
      const { destPlacedMap, newCluster } = await this.mapManager.loadMapData(warpEvent.dest_map);
      if (!destPlacedMap || !newCluster) {
        console.error(
          `Destination map ${warpEvent.dest_map} not found in loaded cluster`
        );
        this.setUnlocked();
        return;
      }
      await this.setupMapState(newCluster, destPlacedMap);
      const targetWarpIndex = parseInt(warpEvent.dest_warp_id, 10);
      const targetWarp = destPlacedMap.map.definition.warp_events[targetWarpIndex];
      if (!targetWarp)
        throw new Error(
          `Warp de destino ${warpEvent.dest_warp_id} n\xE3o encontrado!`
        );
      const spawnGridX = targetWarp.x + destPlacedMap.x;
      const spawnGridY = targetWarp.y + destPlacedMap.y;
      const spawnOffsetX = stairDir.includes("right") ? -TILE_SIZE : TILE_SIZE;
      const spawnOffsetY = stairDir.includes("up") ? 8 : -8;
      this.player.x = spawnGridX * TILE_SIZE + spawnOffsetX;
      this.player.y = spawnGridY * TILE_SIZE + spawnOffsetY;
      this.camera.follow(this.player.x + 8, this.player.y + 8);
      await Promise.all([
        this.renderer.fadeIn(400),
        this.player.forceStairMove(stairDir, "exiting", 400)
      ]);
    } catch (error) {
      console.error("Erro durante transi\xE7\xE3o de escada:", error);
      await this.renderer.fadeIn(200);
    } finally {
      this.setUnlocked();
    }
  }
  async animatePlayerOnStairs(stairDir, durationMs, distancePixels) {
    return new Promise((resolve) => {
      const startX = this.player.x;
      const startY = this.player.y;
      const moveX = stairDir.includes("right") ? distancePixels : -distancePixels;
      const moveY = stairDir.includes("up") ? -distancePixels : distancePixels;
      this.player.isMoving = true;
      let startTimestamp = null;
      const animate = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const elapsed = timestamp - startTimestamp;
        const progress = Math.min(elapsed / durationMs, 1);
        this.player.x = startX + moveX * progress;
        this.player.y = startY + moveY * progress;
        if (progress < 1) {
          requestAnimationFrame(animate);
        } else {
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }
  async checkMapTransition() {
    if (this.isTransitioning || !this.mapManager.currentWorld) return;
    const activeMap = this.mapManager.getCurrentPlayerMap();
    if (activeMap && activeMap.map.definition.id !== this.mapManager.currentCenterId) {
      console.log(`[Game] Transitioning to map ${activeMap.map.definition.id}`);
      await this.handleMapSwitch(activeMap.map.definition.id, activeMap);
    }
  }
  async handleMapSwitch(newCenterId, newMapPlaced) {
    console.log("HANDLE MAP SWITCH");
    const timestamp = Date.now();
    this.isTransitioning = true;
    try {
      const oldMapOriginX = newMapPlaced.x * TILE_SIZE;
      const oldMapOriginY = newMapPlaced.y * TILE_SIZE;
      const { destPlacedMap: nextMapEntry, newCluster } = await this.mapManager.loadMapData(newCenterId);
      if (!nextMapEntry || !newCluster) {
        console.error(
          `New center map ${newCenterId} not found in loaded world cluster`
        );
        this.isTransitioning = false;
        return;
      }
      const newMapOriginX = nextMapEntry.x * TILE_SIZE;
      const newMapOriginY = nextMapEntry.y * TILE_SIZE;
      const worldShiftX = newMapOriginX - oldMapOriginX;
      const worldShiftY = newMapOriginY - oldMapOriginY;
      this.entityManager.shiftAllEntities(worldShiftX, worldShiftY);
      this.camera.follow(this.player.x + 8, this.player.y + 8);
      await this.setupMapState(newCluster, nextMapEntry);
      this.mapManager.updateNeighborCache();
    } catch (error) {
      console.error("Failed to switch maps:", error);
    } finally {
      this.isTransitioning = false;
      const now = Date.now();
      console.log("DEMOROU", (now - timestamp) / 1e3, "SEGUNDOS.");
    }
  }
  async setupMapState(newCluster, destPlacedMap) {
    console.log("\u{1F680} ~ TransitionManager ~ setupMapState ~ newCluster:", newCluster);
    this.camera.setMapSize(newCluster.width * TILE_SIZE, newCluster.height * TILE_SIZE);
    this.camera.follow(this.player.x + 8, this.player.y + 8);
    if (!destPlacedMap.map.prerenderedCanvas) {
      console.log(`[Transition] Aguardando prerenderiza\xE7\xE3o do mapa ${destPlacedMap.map.definition.id}...`);
      await this.renderer.prerenderMapAsync(destPlacedMap.map);
    }
    this.renderer.setWorld(newCluster, 0, this.camera);
    this.mapManager.updateNeighborCache();
    await this.entityManager.syncClusterEntities(newCluster);
    if (destPlacedMap.map.definition.music) {
      this.audioManager.switchBGM(destPlacedMap.map.definition.music);
    } else {
      this.audioManager.stopBGM();
    }
    const mapName = destPlacedMap.map.definition.name;
    if (mapName) {
      await this.setupMapSignpost(destPlacedMap);
      const transitionScript = `${mapName}_OnTransition`;
      try {
        await this.scriptRunner.executeScript(transitionScript, destPlacedMap);
      } catch (error) {
        console.warn(
          `[Transition] Failed to execute transition script ${transitionScript}:`,
          error
        );
      }
    }
  }
  async setupMapSignpost(placedMap) {
    const regionId = placedMap.map.definition.region_map_section;
    const mapType = placedMap.map.definition.map_type;
    if (mapType === "MAP_TYPE_INDOOR" || mapType === "MAP_TYPE_NONE") {
      return;
    }
    const displayName = await MapManager.getDisplayNameForMap(placedMap);
    this.uiManager.showMapSignpost(displayName);
  }
  get isLocked() {
    return this.isControlLocked;
  }
  setUnlocked() {
    this.isTransitioning = false;
    this.isControlLocked = false;
    this.entityManager.unfreeze();
  }
  setLocked() {
    this.isTransitioning = true;
    this.isControlLocked = true;
    this.entityManager.freeze();
  }
  delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
};

// src/dialogue-manager.ts
var DialogueManager = class {
  constructor(input) {
    __publicField(this, "uiContainer");
    __publicField(this, "backgroundElement");
    __publicField(this, "line1Element");
    __publicField(this, "line2Element");
    __publicField(this, "arrowElement");
    __publicField(this, "input");
    __publicField(this, "dialogueType", "speech");
    __publicField(this, "pages", []);
    __publicField(this, "currentPageIndex", 0);
    __publicField(this, "currentCharIndex", 0);
    __publicField(this, "isActive", false);
    __publicField(this, "isTyping", false);
    __publicField(this, "timeAccumulator", 0);
    __publicField(this, "normalTypingSpeedMs", 60);
    // velocidade de cada letra
    __publicField(this, "fastTypingSpeedMs", 30);
    // velocidade ao acelerar
    __publicField(this, "onCompleteCallback", null);
    this.input = input;
    this.uiContainer = document.getElementById("dialogue-ui");
    this.backgroundElement = document.getElementById("dialogue-box");
    this.line1Element = document.getElementById("line-1");
    this.line2Element = document.getElementById("line-2");
    this.arrowElement = document.getElementById("dialogue-arrow");
  }
  startDialogue(pages, type, onComplete) {
    if (this.isActive) return;
    this.setType(type);
    this.pages = pages;
    this.currentPageIndex = 0;
    this.onCompleteCallback = onComplete || null;
    this.isActive = true;
    this.uiContainer.style.display = "flex";
    this.arrowElement.style.display = "none";
    this.typeCurrentPage();
  }
  setTextColor(color) {
    this.line1Element.style.color = color;
    this.line2Element.style.color = color;
  }
  async startDialogueAsync(pages, type) {
    return new Promise((resolve) => {
      this.startDialogue(pages, type, resolve);
    });
  }
  abortDialogue() {
    if (!this.isActive) return;
    this.isActive = false;
    this.isTyping = false;
    this.uiContainer.style.display = "none";
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";
    if (this.onCompleteCallback) {
      this.onCompleteCallback();
      this.onCompleteCallback = null;
    }
  }
  setType(type) {
    this.dialogueType = type;
    if (type === "speech") {
      this.backgroundElement.classList.remove("signpost-box");
      this.backgroundElement.classList.add("speech-box");
    } else {
      this.backgroundElement.classList.remove("speech-box");
      this.backgroundElement.classList.add("signpost-box");
    }
  }
  typeCurrentPage() {
    this.isTyping = true;
    this.currentCharIndex = 0;
    this.timeAccumulator = 0;
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";
    this.arrowElement.style.display = "none";
  }
  finishTyping() {
    this.isTyping = false;
    const fullText = this.pages[this.currentPageIndex];
    const lines = fullText.split("\n");
    this.line1Element.textContent = lines[0] || "";
    this.line2Element.textContent = lines[1] || "";
    if (lines.length > 1) {
      this.line2Element.appendChild(this.arrowElement);
    } else {
      this.line1Element.appendChild(this.arrowElement);
    }
    if (this.currentPageIndex !== this.pages.length - 1) {
      this.arrowElement.style.display = "block";
    }
  }
  //   public goToNextPage(actionPressed: boolean) {
  //     if (!this.isActive || !actionPressed) return;
  //     if (this.isTyping) {
  //       // speed up typing speed
  //       this.typingSpeedMs = 5; // adjust this value as needed
  //     } else {
  //       this.currentPageIndex++;
  //       if (this.currentPageIndex < this.pages.length) {
  //         this.typeCurrentPage();
  //       } else {
  //         this.endDialogue();
  //       }
  //     }
  //   }
  endDialogue() {
    this.isActive = false;
    this.uiContainer.style.display = "none";
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";
    this.arrowElement.style.display = "none";
    if (this.onCompleteCallback) {
      this.onCompleteCallback();
    }
  }
  update(delta) {
    if (!this.isActive) return;
    if (!this.isTyping) {
      const advancePressed = this.input.isActionJustPressed("A" /* A */);
      if (advancePressed) {
        this.currentPageIndex++;
        if (this.currentPageIndex < this.pages.length) {
          this.typeCurrentPage();
        } else {
          this.endDialogue();
        }
      }
      return;
    }
    const isHoldingAdvance = this.input.isActionHeld("B" /* B */) || this.input.isActionHeld("A" /* A */);
    const currentSpeed = isHoldingAdvance ? this.fastTypingSpeedMs : this.normalTypingSpeedMs;
    this.timeAccumulator += delta;
    let charsToAdd = 0;
    while (this.timeAccumulator >= currentSpeed) {
      this.timeAccumulator -= currentSpeed;
      charsToAdd++;
    }
    if (charsToAdd > 0) {
      const fullText = this.pages[this.currentPageIndex];
      this.currentCharIndex += charsToAdd;
      if (this.currentCharIndex > fullText.length) {
        this.currentCharIndex = fullText.length;
      }
      const visibleText = fullText.substring(0, this.currentCharIndex);
      const lines = visibleText.split("\n");
      this.line1Element.textContent = lines[0] || "";
      this.line2Element.textContent = lines[1] || "";
      if (this.currentCharIndex >= fullText.length) {
        this.finishTyping();
        this.input.clearJustPressed();
      }
    }
  }
};

// src/config/text-colors.ts
var NPC_TEXT_COLORS = {
  "OBJ_EVENT_GFX_WOMAN_1": "rgb(224, 8, 8)" /* RED */,
  "OBJ_EVENT_GFX_FAT_MAN": "rgb(48, 80, 200)" /* BLUE */,
  "OBJ_EVENT_GFX_PROF_OAK": "rgb(48, 80, 200)" /* BLUE */
};

// src/npc.ts
var NPC = class extends Entity {
  constructor(defaultSpritesheetPath, objectEvent, mapName) {
    super(objectEvent.local_id, defaultSpritesheetPath, void 0, objectEvent.flag);
    __publicField(this, "scriptId");
    __publicField(this, "graphicsId");
    __publicField(this, "mapName");
    __publicField(this, "objectEvent", null);
    __publicField(this, "movementType");
    __publicField(this, "movementRangeX");
    __publicField(this, "movementRangeY");
    __publicField(this, "spawnGridX", 0);
    __publicField(this, "spawnGridY", 0);
    __publicField(this, "movementTypeFunctions", {
      "MOVEMENT_TYPE_WANDER_AROUND": this.wanderAround.bind(this),
      "MOVEMENT_TYPE_LOOK_AROUND": this.lookAround.bind(this),
      "MOVEMENT_TYPE_FACE_DOWN": () => {
      },
      // Tipo de movimento passivo, nao precisa de logica aqui
      "MOVEMENT_TYPE_FACE_UP": () => {
      }
    });
    __publicField(this, "actionTimer", 0);
    __publicField(this, "isLocked", false);
    this.scriptId = objectEvent.script;
    this.graphicsId = objectEvent.graphics_id;
    this.objectEvent = objectEvent;
    this.mapName = mapName;
    this.movementRangeX = objectEvent.movement_range_x;
    this.movementRangeY = objectEvent.movement_range_y;
    this.setMovementType(objectEvent.movement_type);
  }
  spawnAt(gridX, gridY) {
    this.spawnGridX = gridX;
    this.spawnGridY = gridY;
    this.x = gridX * TILE_SIZE;
    this.y = gridY * TILE_SIZE;
    this.snapToGrid();
  }
  facePlayer(playerFacingDir) {
    if (playerFacingDir === "up") this.facingDir = "down";
    else if (playerFacingDir === "down") this.facingDir = "up";
    else if (playerFacingDir === "left") this.facingDir = "right";
    else if (playerFacingDir === "right") this.facingDir = "left";
    this.animator.update(false, this.facingDir, "walk", 0);
  }
  updateBehavior(dt, worldCluster, entityManager) {
    if (this.isMoving || this.isLocked) return;
    this.actionTimer -= dt;
    if (this.actionTimer <= 0) {
      this.decideNextAction(worldCluster, entityManager);
      this.resetActionTimer();
    }
  }
  decideNextAction(worldCluster, entityManager) {
    const dirs = ["up", "down", "left", "right"];
    const randomDir = dirs[Math.floor(Math.random() * dirs.length)];
    this.movementTypeFunctions[this.movementType]?.(randomDir, false, worldCluster, entityManager);
  }
  resetActionTimer() {
    this.actionTimer = 1500 + Math.random() * 3e3;
  }
  isWithinMovementRange(dir) {
    let nextGridX = Math.round(this.x / TILE_SIZE);
    let nextGridY = Math.round(this.y / TILE_SIZE);
    if (dir === "up") nextGridY -= 1;
    else if (dir === "down") nextGridY += 1;
    else if (dir === "left") nextGridX -= 1;
    else if (dir === "right") nextGridX += 1;
    const minX = this.spawnGridX - this.movementRangeX;
    const maxX = this.spawnGridX + this.movementRangeX;
    const minY = this.spawnGridY - this.movementRangeY;
    const maxY = this.spawnGridY + this.movementRangeY;
    return nextGridX >= minX && nextGridX <= maxX && nextGridY >= minY && nextGridY <= maxY;
  }
  wanderAround(dir, isRunning, worldCluster, entityManager) {
    if (Math.random() > 0.5) {
      if (this.isWithinMovementRange(dir)) {
        const hasMoved = this.tryStartMove(dir, isRunning, worldCluster, entityManager);
        if (!hasMoved) {
          this.facingDir = dir;
          this.animator.update(false, this.facingDir, "walk", 0);
        }
      } else {
        this.facingDir = dir;
        this.animator.update(false, this.facingDir, "walk", 0);
      }
    } else {
      this.facingDir = dir;
      this.animator.update(false, this.facingDir, "walk", 0);
    }
  }
  lookAround(dir, isRunning, worldCluster, entityManager) {
    this.facingDir = dir;
    this.animator.update(false, this.facingDir, "walk", 0);
  }
  getTextColor() {
    const textColor = NPC_TEXT_COLORS[this.graphicsId];
    return textColor || "rgb(0, 255, 0)";
  }
  lock() {
    this.isLocked = true;
  }
  unlock() {
    this.isLocked = false;
  }
  updateSpawnAnchor() {
    this.spawnGridX = Math.round(this.x / TILE_SIZE);
    this.spawnGridY = Math.round(this.y / TILE_SIZE);
  }
  setMovementType(movementType) {
    this.movementType = movementType;
    switch (movementType) {
      case "MOVEMENT_TYPE_FACE_DOWN":
        this.facingDir = "down";
        break;
      case "MOVEMENT_TYPE_FACE_UP":
        this.facingDir = "up";
        break;
    }
    if (this.animator) {
      this.animator.update(false, this.facingDir, "walk", 0);
    }
  }
};

// src/entity-manager.ts
var EntityManager = class {
  constructor(assetLoader2, player, saveManager) {
    __publicField(this, "entities", /* @__PURE__ */ new Map());
    __publicField(this, "isFrozen", false);
    __publicField(this, "player");
    __publicField(this, "assetLoader");
    __publicField(this, "saveManager");
    __publicField(this, "graphicsMap", {
      "OBJ_EVENT_GFX_WOMAN_1": "graphics/object_events/pics/people/woman_1.png",
      "OBJ_EVENT_GFX_FAT_MAN": "graphics/object_events/pics/people/fat_man.png",
      "OBJ_EVENT_GFX_PROF_OAK": "graphics/object_events/pics/people/prof_oak.png"
    });
    this.assetLoader = assetLoader2;
    this.player = player;
    this.saveManager = saveManager;
  }
  getEntityById(id) {
    return this.entities.get(id);
  }
  getPlayer() {
    return this.player;
  }
  getAllEntities() {
    return [this.player, ...Array.from(this.entities.values())];
  }
  async syncClusterEntities(newCluster) {
    const loadPromises = [];
    const activeMapNames = new Set(newCluster.maps.map((pm) => pm.map.definition.name));
    for (const [localId, entity] of this.entities.entries()) {
      if (entity instanceof NPC && !activeMapNames.has(entity.mapName)) {
        this.entities.delete(localId);
      }
    }
    for (const placedMap of newCluster.maps) {
      const mapName = placedMap.map.definition.name;
      for (const object of placedMap.map.definition.object_events) {
        const localId = object.local_id;
        if (this.entities.has(localId)) continue;
        const spritePath = this.getSpritePath(object.graphics_id);
        const npc = new NPC(spritePath, object, mapName);
        npc.spawnAt(object.x + placedMap.x, object.y + placedMap.y);
        this.updateNPCVisibility(npc);
        loadPromises.push(npc.loadSpritesheets(this.assetLoader));
        this.entities.set(localId, npc);
      }
    }
    await Promise.all(loadPromises).then(() => console.log("Entities synced successfully", this.entities)).catch((err) => console.error("Error syncing entities", err));
  }
  shiftAllEntities(shiftX, shiftY) {
    for (const entity of this.getAllEntities()) {
      entity.x += shiftX;
      entity.y += shiftY;
      if (entity instanceof NPC) {
        entity.spawnGridX = Math.round(entity.x / TILE_SIZE);
        entity.spawnGridY = Math.round(entity.y / TILE_SIZE);
      }
    }
  }
  update(delta, worldCluster) {
    if (this.isFrozen) return;
    for (const entity of this.entities.values()) {
      if (entity instanceof NPC && !entity.isMoving) {
        this.updateNPCVisibility(entity);
        entity.updateBehavior(delta, worldCluster, this);
      }
      if (entity.isMoving && !entity.isAnimationOverride) {
        entity.continueMove(delta, false);
      }
    }
  }
  updateNPCVisibility(npc) {
    if (npc.flag && this.saveManager.getFlag(npc.flag)) {
      npc.isVisible = false;
    } else {
      npc.isVisible = true;
    }
  }
  draw(ctx, camera) {
    const renderStates = this.getRenderStates();
    if (this.player.isVisible) {
      if (this.player.z > 0) {
        const shadowImg = assetLoader.getSprite("shadow_medium");
        if (shadowImg) {
          const shadowX = Math.floor(this.player.x - camera.x);
          const shadowY = Math.floor(this.player.y - camera.y) + 8;
          ctx.drawImage(shadowImg, shadowX, shadowY);
        }
      }
    }
    ctx.translate(-Math.floor(camera.x), -Math.floor(camera.y));
    renderStates.sort((a, b) => a.y - b.y).forEach((eState) => {
      if (eState.isVisible) {
        Drawer.drawSprite(ctx, eState);
      }
    });
    ctx.restore();
  }
  getRenderStates(isRunning = false) {
    const states = [];
    for (const entity of this.getAllEntities()) {
      if (entity.isVisible) {
        const state = entity.getState();
        if (state) states.push(state);
      }
    }
    return states;
  }
  clear() {
    this.entities.clear();
  }
  freeze() {
    this.isFrozen = true;
  }
  unfreeze() {
    this.isFrozen = false;
  }
  getEntityAt(globalX, globalY) {
    for (const entity of this.getAllEntities()) {
      if (!entity.isVisible) continue;
      if (Math.round(entity.x) === Math.round(globalX) && Math.round(entity.y) === Math.round(globalY)) {
        return entity;
      }
    }
    return void 0;
  }
  getSpritePath(graphicsId) {
    return this.graphicsMap[graphicsId] || "graphics/object_events/pics/people/prof_oak.png";
  }
};

// src/script-runner.ts
var ScriptRunner = class {
  constructor(assetLoader2, entityManager, dialogueManager, effectManager, saveManager) {
    __publicField(this, "currentScriptSrc", null);
    __publicField(this, "currentScriptJson", null);
    __publicField(this, "currentPlacedMap", null);
    __publicField(this, "currentEvent", null);
    __publicField(this, "currentTextSrc", null);
    __publicField(this, "currentTextJson", null);
    __publicField(this, "globalScriptSrc", "output/scripts/global_scripts.json");
    __publicField(this, "globalScriptJson", null);
    __publicField(this, "globalTextSrc", "output/text/global_text.json");
    __publicField(this, "globalTextJson", null);
    __publicField(this, "entityManager");
    __publicField(this, "dialogueManager");
    __publicField(this, "effectManager");
    __publicField(this, "assetLoader");
    __publicField(this, "saveManager");
    __publicField(this, "activeEntityId", null);
    __publicField(this, "isRunning", false);
    __publicField(this, "movementCommands", {
      walk_left: async (entity) => await this.stepAndWait(entity, "left"),
      walk_right: async (entity) => await this.stepAndWait(entity, "right"),
      walk_up: async (entity) => await this.stepAndWait(entity, "up"),
      walk_down: async (entity) => await this.stepAndWait(entity, "down"),
      walk_in_place_faster_right: async (entity) => {
        entity.facingDir = "right";
        await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
      },
      walk_in_place_faster_left: async (entity) => {
        entity.facingDir = "left";
        await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
      },
      walk_in_place_faster_down: async (entity) => {
        entity.facingDir = "down";
        await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
      },
      walk_in_place_faster_up: async (entity) => {
        entity.facingDir = "up";
        await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
      },
      walk_in_place_left: async (entity) => {
        entity.facingDir = "left";
        await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
      },
      walk_in_place_right: async (entity) => {
        entity.facingDir = "right";
        await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
      },
      walk_in_place_up: async (entity) => {
        entity.facingDir = "up";
        await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
      },
      walk_in_place_down: async (entity) => {
        entity.facingDir = "down";
        await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
      },
      face_left: async (entity) => {
        entity.facingDir = "left";
        entity.animator.update(false, "left", "walk", 0);
      },
      face_player: async (entity) => {
        if (entity instanceof NPC) {
          const gbaDir = this.saveManager.getVariable("VAR_FACING");
          let playerFacingDir = "down";
          if (gbaDir === "DIR_NORTH") playerFacingDir = "up";
          else if (gbaDir === "DIR_SOUTH") playerFacingDir = "down";
          else if (gbaDir === "DIR_WEST") playerFacingDir = "left";
          else if (gbaDir === "DIR_EAST") playerFacingDir = "right";
          entity.facePlayer(playerFacingDir);
        }
      },
      step_end: async () => {
      },
      delay_16: async () => {
        await new Promise((resolve) => setTimeout(resolve, 16 * (1e3 / 60)));
      },
      emote_exclamation_mark: async (entity) => {
        if (entity instanceof NPC) {
          this.effectManager.spawnEmoticonEffect(
            entity.x,
            entity.y,
            "exclamation"
          );
        }
      }
    });
    __publicField(this, "scriptCommands", {
      call_if_eq: async (varName, expectedValue, callbackScript) => {
        const currentValue = String(this.saveManager.getVariable(varName) ?? "0");
        if (currentValue === expectedValue) {
          await this.executeScript(callbackScript);
        }
      },
      call_if_ne: async (varName, unexpectedValue, callbackScript) => {
        const currentValue = String(this.saveManager.getVariable(varName) ?? "0");
        if (currentValue !== String(unexpectedValue)) {
          await this.executeScript(callbackScript);
        }
      },
      call_if_set: async (flagName, callbackScript) => {
        const currentValue = String(this.saveManager.getFlag(flagName) ?? "0");
        if (currentValue === "1" || currentValue.toLowerCase() === "true") {
          await this.executeScript(callbackScript);
        }
      },
      return: async () => {
        throw new Error("RETURN_COMMAND");
      },
      end: async () => {
        throw new Error("END_COMMAND");
      },
      goto_if_eq: async (varName, expectedValue, targetScript) => {
        const currentValue = String(this.saveManager.getVariable(varName) ?? "0");
        if (currentValue === String(expectedValue)) {
          await this.executeScript(targetScript);
          throw new Error("GOTO_JUMP");
        }
      },
      goto_if_set: async (flagName, targetScript) => {
        const currentValue = String(this.saveManager.getFlag(flagName) ?? false);
        if (currentValue === "1" || currentValue.toLowerCase() === "true") {
          await this.executeScript(targetScript);
          throw new Error("GOTO_JUMP");
        }
      },
      setflag: async (flagName) => {
        this.saveManager.setFlag(flagName, true);
      },
      setworldmapflag: async (flagName) => {
        this.saveManager.setFlag(flagName, true);
      },
      setvar: async (varName, value) => {
        this.saveManager.setVariable(varName, value);
      },
      msgbox: async (textId, boxType = "MSGBOX_DEFAULT") => {
        let rawText = this.currentTextJson?.[textId] || this.globalTextJson?.[textId] || `Text not found: ${textId}`;
        const pages = rawText.split("|||");
        const activeEntity = this.activeEntityId ? this.entityManager.getEntityById(this.activeEntityId) : null;
        let dialogueType = "speech";
        if (boxType === "MSGBOX_SIGN" || this.currentEvent?.type === "sign") {
          dialogueType = "signpost";
          this.dialogueManager.setTextColor("rgb(96, 96, 96)" /* BLACK */);
        }
        switch (boxType) {
          case "MSGBOX_NPC": {
            await this.scriptCommands.lock();
            if (activeEntity instanceof NPC) {
              const textColor = activeEntity.getTextColor();
              await this.movementCommands.face_player(activeEntity);
              this.dialogueManager.setTextColor(textColor);
            }
            await this.dialogueManager.startDialogueAsync(pages, "speech");
            await this.scriptCommands.release();
            break;
          }
          case "MSGBOX_SIGN":
            await this.scriptCommands.lockall();
            this.dialogueManager.setTextColor("rgb(96, 96, 96)" /* BLACK */);
            await this.dialogueManager.startDialogueAsync(pages, "signpost");
            await this.scriptCommands.releaseall();
            break;
          case "MSGBOX_YESNO":
            console.warn(
              "Yes/No box type not implemented yet, defaulting to regular message box"
            );
            break;
          case "MSGBOX_DEFAULT":
          default:
            if (activeEntity instanceof NPC) {
              const textColor = activeEntity.getTextColor();
              this.dialogueManager.setTextColor(textColor);
            }
            ;
            await this.dialogueManager.startDialogueAsync(pages, dialogueType);
            break;
        }
      },
      setobjectxyperm: async (localId, x, y) => {
        const entity = this.entityManager.getEntityById(localId);
        if (!entity) {
          console.warn(`Entity not found for setobjectxyperm: ${localId}`);
          return;
        }
        if (!this.currentPlacedMap) {
          console.warn(`No current map context for setobjectxyperm command`);
          return;
        }
        console.log(
          `Entity ${localId} moved from (${entity.x}, ${entity.y}) to (${x}, ${y})`
        );
        const parsedX = parseInt(x);
        const parsedY = parseInt(y);
        const worldGridX = this.currentPlacedMap.x + parsedX;
        const worldGridY = this.currentPlacedMap.y + parsedY;
        entity.x = worldGridX * TILE_SIZE;
        entity.y = worldGridY * TILE_SIZE;
        if (entity instanceof NPC) {
          entity.updateSpawnAnchor();
        }
      },
      copyobjectxytoperm: async (entityId) => {
        const entity = this.entityManager.getEntityById(entityId);
        if (!entity) {
          console.warn(`Entity not found for copyobjectxytoperm: ${entityId}`);
          return;
        }
        if (entity instanceof NPC) {
          entity.updateSpawnAnchor();
        }
      },
      setobjectmovementtype: async (localId, movementType) => {
        const entity = this.entityManager.getEntityById(localId);
        if (!entity) {
          console.warn(`Entity not found for setobjectmovementtype: ${localId}`);
          return;
        }
        if (entity instanceof NPC) {
          entity.setMovementType(movementType);
          console.log(`Entity ${localId} movement type set to ${movementType}`);
          return;
        }
      },
      lock: async () => {
        if (this.activeEntityId) {
          const entity = this.entityManager.getEntityById(this.activeEntityId);
          if (entity instanceof NPC) {
            entity.lock();
          }
        }
      },
      lockall: async () => {
        const allEntities = this.entityManager.getAllEntities();
        for (const entity of allEntities) {
          if (entity instanceof NPC) {
            entity.lock();
          }
        }
        this.isRunning = true;
      },
      release: async () => {
        if (this.activeEntityId) {
          const entity = this.entityManager.getEntityById(this.activeEntityId);
          if (entity instanceof NPC) {
            entity.unlock();
          }
        }
      },
      releaseall: async () => {
        const allEntities = this.entityManager.getAllEntities();
        for (const entity of allEntities) {
          if (entity instanceof NPC) {
            entity.unlock();
          }
        }
      },
      applymovement: async (entityId, movementScriptId) => {
        const targetEntity = this.entityManager.getEntityById(entityId);
        if (!targetEntity) {
          console.warn(`Entity not found: ${entityId}`);
          return;
        }
        const movementArray = this.currentScriptJson?.[movementScriptId] || this.globalScriptJson?.[movementScriptId];
        if (!movementArray) {
          console.warn(`Movement script not found: ${movementScriptId}`);
          return;
        }
        for (const step of movementArray) {
          const moveFunc = this.movementCommands[step.command];
          if (moveFunc) {
            await moveFunc(targetEntity);
          } else {
            console.warn(`Unknown movement command in script: ${step.command}`);
          }
        }
      }
    });
    this.assetLoader = assetLoader2;
    this.entityManager = entityManager;
    this.dialogueManager = dialogueManager;
    this.effectManager = effectManager;
    this.saveManager = saveManager;
  }
  async executeMovement(entity, movementCommand) {
    const commandFunction = this.movementCommands[movementCommand];
    if (commandFunction) {
      await commandFunction(entity);
    } else {
      console.warn(`Unknown movement command: ${movementCommand}`);
    }
  }
  async executeScript(script, placedMapContext, entityId) {
    const previousPlacedMap = this.currentPlacedMap;
    const previousEntityId = this.activeEntityId;
    try {
      if (!this.currentPlacedMap) {
        this.currentPlacedMap = placedMapContext || null;
      }
      if (!this.activeEntityId) {
        this.activeEntityId = entityId || null;
      }
      if (!this.globalScriptJson) {
        try {
          const [globalScriptJson, globalTextJson] = await Promise.all([
            this.assetLoader.loadJSON(this.globalScriptSrc),
            this.assetLoader.loadJSON(this.globalTextSrc)
          ]);
          this.globalScriptJson = globalScriptJson;
          this.globalTextJson = globalTextJson;
        } catch (error) {
          console.error("Failed to load global scripts or text", error);
          return;
        }
      }
      if (placedMapContext) {
        const expectedScriptSrc = `${placedMapContext.map.definition.name}_scripts.json`;
        if (!this.currentScriptSrc || this.currentScriptSrc !== expectedScriptSrc) {
          this.currentScriptSrc = `${placedMapContext.map.definition.name}_scripts.json`;
          this.currentTextSrc = `${placedMapContext.map.definition.name}_text.json`;
          try {
            const promises = [
              this.assetLoader.loadJSON("output/scripts/" + this.currentScriptSrc),
              this.assetLoader.loadJSON("output/text/" + this.currentTextSrc)
            ];
            const [scriptJson, textJson] = await Promise.all(promises);
            this.currentScriptJson = scriptJson;
            this.currentTextJson = textJson;
          } catch (error) {
            console.error(`[ScriptRunner] Map script not found: ${this.currentScriptSrc}`, error);
            this.currentScriptSrc = null;
            this.currentTextSrc = null;
          }
        }
      }
      const currentScript = this.currentScriptJson?.[script] || this.globalScriptJson?.[script];
      if (!currentScript) {
        console.error(`Script not found: ${script}`);
        return;
      }
      this.isRunning = true;
      try {
        await this.executeNode(script);
      } catch (e) {
        if (e.message === "GOTO_JUMP" || e.message === "RETURN_COMMAND") {
          return;
        } else if (e.message === "END_COMMAND") {
          return;
        } else {
          console.error(`Error executing script ${script}:`, e);
        }
      }
    } finally {
      this.isRunning = false;
      this.currentPlacedMap = previousPlacedMap;
      this.activeEntityId = previousEntityId;
    }
  }
  async executeEvent(event, placedMapContext) {
    this.currentEvent = event;
    if (event.type === "object") {
      await this.executeScript(event.script, placedMapContext, event.local_id);
    } else if (event.type === "sign") {
      await this.executeScript(event.script, placedMapContext);
    }
    this.currentEvent = null;
  }
  async stepAndWait(entity, dir) {
    entity.forceMove(dir);
    while (entity.isMoving) {
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }
  clearMapContext() {
    this.currentPlacedMap = null;
    this.currentScriptSrc = null;
    this.currentScriptJson = null;
    this.currentTextSrc = null;
    this.currentTextJson = null;
    this.saveManager.clearTemp();
  }
  async executeNode(scriptId) {
    console.log(`[ScriptRunner] Executing script: ${scriptId} with context:`, {
      currentPlacedMap: this.currentPlacedMap,
      activeEntityId: this.activeEntityId
    });
    const currentScript = this.currentScriptJson?.[scriptId] || this.globalScriptJson?.[scriptId];
    if (!currentScript) {
      console.error(`Script not found: ${scriptId}`);
      return;
    }
    try {
      for (const node of currentScript) {
        const command = this.scriptCommands[node.command];
        if (!command) {
          console.warn(`Unknown command in script: ${node.command}`);
          continue;
        }
        console.log(
          `[ScriptRunner] Executing command: ${node.command} with args: ${node.args}`
        );
        await command(...node.args || []);
      }
    } catch (e) {
      if (e.message === "GOTO_JUMP" || e.message === "RETURN_COMMAND") {
        return;
      } else if (e.message === "END_COMMAND") {
        throw e;
      } else {
        console.error(`Error executing script ${scriptId}:`, e);
      }
    }
  }
  async initGlobals() {
    this.globalScriptJson = await this.assetLoader.loadJSON(
      "output/scripts/global_scripts.json"
    );
    this.globalTextJson = await this.assetLoader.loadJSON(
      "output/scripts/global_texts.json"
    );
  }
};

// src/config/item-icons-table.ts
var itemIconsTable = {
  "ITEM_NONE": "-5448px 0px",
  "ITEM_CANCEL": "-5424px 0px ",
  "ITEM_MASTER_BALL": "-0px 0px",
  "ITEM_ULTRA_BALL": "-24px 0px",
  "ITEM_GREAT_BALL": "-48px 0px",
  "ITEM_POKE_BALL": "-72px 0px",
  "ITEM_SAFARI_BALL": "-96px 0px",
  "ITEM_NET_BALL": "-120px 0px",
  "ITEM_DIVE_BALL": "-144px 0px",
  "ITEM_NEST_BALL": "-168px 0px",
  "ITEM_REPEAT_BALL": "-192px 0px",
  "ITEM_TIMER_BALL": "-216px 0px",
  "ITEM_LUXURY_BALL": "-240px 0px",
  "ITEM_PREMIER_BALL": "-264px 0px",
  "ITEM_POTION": "-288px 0px",
  "ITEM_SUPER_POTION": "-312px 0px",
  "ITEM_HYPER_POTION": "-336px 0px",
  "ITEM_MAX_POTION": "-360px 0px",
  "ITEM_FULL_RESTORE": "-384px 0px",
  "ITEM_ANTIDOTE": "-408px 0px",
  "ITEM_BURN_HEAL": "-432px 0px",
  "ITEM_ICE_HEAL": "-456px 0px",
  "ITEM_AWAKENING": "-480px 0px",
  "ITEM_PARALYZE_HEAL": "-504px 0px",
  "ITEM_FULL_HEAL": "-528px 0px",
  "ITEM_REVIVE": "-552px 0px",
  "ITEM_MAX_REVIVE": "-576px 0px",
  "ITEM_FRESH_WATER": "-600px 0px",
  "ITEM_SODA_POP": "-624px 0px",
  "ITEM_LEMONADE": "-648px 0px",
  "ITEM_MOOMOO_MILK": "-672px 0px",
  "ITEM_ENERGY_POWDER": "-696px 0px",
  "ITEM_ENERGY_ROOT": "-720px 0px",
  "ITEM_HEAL_POWDER": "-744px 0px",
  "ITEM_REVIVAL_HERB": "-768px 0px",
  "ITEM_ETHER": "-792px 0px",
  "ITEM_MAX_ETHER": "-816px 0px",
  "ITEM_ELIXIR": "-840px 0px",
  "ITEM_MAX_ELIXIR": "-864px 0px",
  "ITEM_LAVA_COOKIE": "-1944px 0px",
  "ITEM_BLUE_FLUTE": "-2112px 0px",
  "ITEM_YELLOW_FLUTE": "-2136px 0px",
  "ITEM_RED_FLUTE": "-2160px 0px",
  "ITEM_BLACK_FLUTE": "-2184px 0px",
  "ITEM_WHITE_FLUTE": "-2208px 0px",
  "ITEM_BERRY_JUICE": "-6000px 0px",
  "ITEM_SACRED_ASH": "-1968px 0px",
  // #region MISSING ICONS
  //todo - the rest of these item icons need to be filled in, but for now this is enough to get the bag menu working
  "ITEM_SHOAL_SALT": "-5448px 0px",
  "ITEM_SHOAL_SHELL": "-5448px 0px",
  "ITEM_RED_SHARD": "-5448px 0px",
  "ITEM_BLUE_SHARD": "-5448px 0px",
  "ITEM_YELLOW_SHARD": "-5448px 0px",
  "ITEM_GREEN_SHARD": "-5448px 0px",
  "ITEM_HP_UP": "-5448px 0px",
  "ITEM_PROTEIN": "-5448px 0px",
  "ITEM_IRON": "-5448px 0px",
  "ITEM_CARBOS": "-5448px 0px",
  "ITEM_CALCIUM": "-5448px 0px",
  "ITEM_RARE_CANDY": "-5448px 0px",
  "ITEM_PP_UP": "-5448px 0px",
  "ITEM_ZINC": "-5448px 0px",
  "ITEM_PP_MAX": "-5448px 0px",
  "ITEM_GUARD_SPEC": "-5448px 0px",
  "ITEM_DIRE_HIT": "-5448px 0px",
  "ITEM_X_ATTACK": "-5448px 0px",
  "ITEM_X_DEFEND": "-5448px 0px",
  "ITEM_X_SPEED": "-5448px 0px",
  "ITEM_X_ACCURACY": "-5448px 0px",
  "ITEM_X_SPECIAL": "-5448px 0px",
  "ITEM_POKE_DOLL": "-5448px 0px",
  "ITEM_FLUFFY_TAIL": "-5448px 0px",
  "ITEM_SUPER_REPEL": "-5448px 0px",
  "ITEM_MAX_REPEL": "-5448px 0px",
  "ITEM_ESCAPE_ROPE": "-5448px 0px",
  "ITEM_REPEL": "-5448px 0px",
  "ITEM_SUN_STONE": "-5448px 0px",
  "ITEM_MOON_STONE": "-5448px 0px",
  "ITEM_FIRE_STONE": "-5448px 0px",
  "ITEM_THUNDER_STONE": "-5448px 0px",
  "ITEM_WATER_STONE": "-5448px 0px",
  "ITEM_LEAF_STONE": "-5448px 0px",
  "ITEM_TINY_MUSHROOM": "-5448px 0px",
  "ITEM_BIG_MUSHROOM": "-5448px 0px",
  "ITEM_PEARL": "-5448px 0px",
  "ITEM_BIG_PEARL": "-5448px 0px",
  "ITEM_STARDUST": "-5448px 0px",
  "ITEM_STAR_PIECE": "-5448px 0px",
  "ITEM_NUGGET": "-5448px 0px",
  "ITEM_HEART_SCALE": "-5448px 0px",
  "ITEM_ORANGE_MAIL": "-5448px 0px",
  "ITEM_HARBOR_MAIL": "-5448px 0px",
  "ITEM_GLITTER_MAIL": "-5448px 0px",
  "ITEM_MECH_MAIL": "-5448px 0px",
  "ITEM_WOOD_MAIL": "-5448px 0px",
  "ITEM_WAVE_MAIL": "-5448px 0px",
  "ITEM_BEAD_MAIL": "-5448px 0px",
  "ITEM_SHADOW_MAIL": "-5448px 0px",
  "ITEM_TROPIC_MAIL": "-5448px 0px",
  "ITEM_DREAM_MAIL": "-5448px 0px",
  "ITEM_FAB_MAIL": "-5448px 0px",
  "ITEM_RETRO_MAIL": "-5448px 0px",
  "ITEM_CHERI_BERRY": "-5448px 0px",
  "ITEM_CHESTO_BERRY": "-5448px 0px",
  "ITEM_PECHA_BERRY": "-5448px 0px",
  "ITEM_RAWST_BERRY": "-5448px 0px",
  "ITEM_ASPEAR_BERRY": "-5448px 0px",
  "ITEM_LEPPA_BERRY": "-5448px 0px",
  "ITEM_ORAN_BERRY": "-5448px 0px",
  "ITEM_PERSIM_BERRY": "-5448px 0px",
  "ITEM_LUM_BERRY": "-5448px 0px",
  "ITEM_SITRUS_BERRY": "-5448px 0px",
  "ITEM_FIGY_BERRY": "-5448px 0px",
  "ITEM_WIKI_BERRY": "-5448px 0px",
  "ITEM_MAGO_BERRY": "-5448px 0px",
  "ITEM_AGUAV_BERRY": "-5448px 0px",
  "ITEM_IAPAPA_BERRY": "-5448px 0px",
  "ITEM_RAZZ_BERRY": "-5448px 0px",
  "ITEM_BLUK_BERRY": "-5448px 0px",
  "ITEM_NANAB_BERRY": "-5448px 0px",
  "ITEM_WEPEAR_BERRY": "-5448px 0px",
  "ITEM_PINAP_BERRY": "-5448px 0px",
  "ITEM_POMEG_BERRY": "-5448px 0px",
  "ITEM_KELPSY_BERRY": "-5448px 0px",
  "ITEM_QUALOT_BERRY": "-5448px 0px",
  "ITEM_HONDEW_BERRY": "-5448px 0px",
  "ITEM_GREPA_BERRY": "-5448px 0px",
  "ITEM_TAMATO_BERRY": "-5448px 0px",
  "ITEM_CORNN_BERRY": "-5448px 0px",
  "ITEM_MAGOST_BERRY": "-5448px 0px",
  "ITEM_RABUTA_BERRY": "-5448px 0px",
  "ITEM_NOMEL_BERRY": "-5448px 0px",
  "ITEM_SPELON_BERRY": "-5448px 0px",
  "ITEM_PAMTRE_BERRY": "-5448px 0px",
  "ITEM_WATMEL_BERRY": "-5448px 0px",
  "ITEM_DURIN_BERRY": "-5448px 0px",
  "ITEM_BELUE_BERRY": "-5448px 0px",
  "ITEM_LIECHI_BERRY": "-5448px 0px",
  "ITEM_GANLON_BERRY": "-5448px 0px",
  "ITEM_SALAC_BERRY": "-5448px 0px",
  "ITEM_PETAYA_BERRY": "-5448px 0px",
  "ITEM_APICOT_BERRY": "-5448px 0px",
  "ITEM_LANSAT_BERRY": "-5448px 0px",
  "ITEM_STARF_BERRY": "-5448px 0px",
  "ITEM_ENIGMA_BERRY": "-5448px 0px",
  "ITEM_BRIGHT_POWDER": "-5448px 0px",
  "ITEM_WHITE_HERB": "-5448px 0px",
  "ITEM_MACHO_BRACE": "-5448px 0px",
  "ITEM_EXP_SHARE": "-5448px 0px",
  "ITEM_QUICK_CLAW": "-5448px 0px",
  "ITEM_SOOTHE_BELL": "-5448px 0px",
  "ITEM_MENTAL_HERB": "-5448px 0px",
  "ITEM_CHOICE_BAND": "-5448px 0px",
  "ITEM_KINGS_ROCK": "-5448px 0px",
  "ITEM_SILVER_POWDER": "-5448px 0px",
  "ITEM_AMULET_COIN": "-5448px 0px",
  "ITEM_CLEANSE_TAG": "-5448px 0px",
  "ITEM_SOUL_DEW": "-5448px 0px",
  "ITEM_DEEP_SEA_TOOTH": "-5448px 0px",
  "ITEM_DEEP_SEA_SCALE": "-5448px 0px",
  "ITEM_SMOKE_BALL": "-5448px 0px",
  "ITEM_EVERSTONE": "-5448px 0px",
  "ITEM_FOCUS_BAND": "-5448px 0px",
  "ITEM_LUCKY_EGG": "-5448px 0px",
  "ITEM_SCOPE_LENS": "-5448px 0px",
  "ITEM_METAL_COAT": "-5448px 0px",
  "ITEM_LEFTOVERS": "-5448px 0px",
  "ITEM_DRAGON_SCALE": "-5448px 0px",
  "ITEM_LIGHT_BALL": "-5448px 0px",
  "ITEM_SOFT_SAND": "-5448px 0px",
  "ITEM_HARD_STONE": "-5448px 0px",
  "ITEM_MIRACLE_SEED": "-5448px 0px",
  "ITEM_BLACK_GLASSES": "-5448px 0px",
  "ITEM_BLACK_BELT": "-5448px 0px",
  "ITEM_MAGNET": "-5448px 0px",
  "ITEM_MYSTIC_WATER": "-5448px 0px",
  "ITEM_SHARP_BEAK": "-5448px 0px",
  "ITEM_POISON_BARB": "-5448px 0px",
  "ITEM_NEVER_MELT_ICE": "-5448px 0px",
  "ITEM_SPELL_TAG": "-5448px 0px",
  "ITEM_TWISTED_SPOON": "-5448px 0px",
  "ITEM_CHARCOAL": "-5448px 0px",
  "ITEM_DRAGON_FANG": "-5448px 0px",
  "ITEM_SILK_SCARF": "-5448px 0px",
  "ITEM_UP_GRADE": "-5448px 0px",
  "ITEM_SHELL_BELL": "-5448px 0px",
  "ITEM_SEA_INCENSE": "-5448px 0px",
  "ITEM_LAX_INCENSE": "-5448px 0px",
  "ITEM_LUCKY_PUNCH": "-5448px 0px",
  "ITEM_METAL_POWDER": "-5448px 0px",
  "ITEM_THICK_CLUB": "-5448px 0px",
  "ITEM_STICK": "-5448px 0px",
  "ITEM_RED_SCARF": "-5448px 0px",
  "ITEM_BLUE_SCARF": "-5448px 0px",
  "ITEM_PINK_SCARF": "-5448px 0px",
  "ITEM_GREEN_SCARF": "-5448px 0px",
  "ITEM_YELLOW_SCARF": "-5448px 0px",
  "ITEM_MACH_BIKE": "-5448px 0px",
  "ITEM_COIN_CASE": "-5448px 0px",
  "ITEM_ITEMFINDER": "-5448px 0px",
  "ITEM_OLD_ROD": "-5448px 0px",
  "ITEM_GOOD_ROD": "-5448px 0px",
  "ITEM_SUPER_ROD": "-5448px 0px",
  "ITEM_SS_TICKET": "-5448px 0px",
  "ITEM_CONTEST_PASS": "-5448px 0px",
  "ITEM_WAILMER_PAIL": "-5448px 0px",
  "ITEM_DEVON_GOODS": "-5448px 0px",
  "ITEM_SOOT_SACK": "-5448px 0px",
  "ITEM_BASEMENT_KEY": "-5448px 0px",
  "ITEM_ACRO_BIKE": "-5448px 0px",
  "ITEM_POKEBLOCK_CASE": "-5448px 0px",
  "ITEM_LETTER": "-5448px 0px",
  "ITEM_EON_TICKET": "-5448px 0px",
  "ITEM_RED_ORB": "-5448px 0px",
  "ITEM_BLUE_ORB": "-5448px 0px",
  "ITEM_SCANNER": "-5448px 0px",
  "ITEM_GO_GOGGLES": "-5448px 0px",
  "ITEM_METEORITE": "-5448px 0px",
  "ITEM_ROOM_1_KEY": "-5448px 0px",
  "ITEM_ROOM_2_KEY": "-5448px 0px",
  "ITEM_ROOM_4_KEY": "-5448px 0px",
  "ITEM_ROOM_6_KEY": "-5448px 0px",
  "ITEM_STORAGE_KEY": "-5448px 0px",
  "ITEM_ROOT_FOSSIL": "-5448px 0px",
  "ITEM_CLAW_FOSSIL": "-5448px 0px",
  "ITEM_DEVON_SCOPE": "-5448px 0px",
  "ITEM_TM01": "-5448px 0px",
  "ITEM_TM02": "-5448px 0px",
  "ITEM_TM03": "-5448px 0px",
  "ITEM_TM04": "-5448px 0px",
  "ITEM_TM05": "-5448px 0px",
  "ITEM_TM06": "-5448px 0px",
  "ITEM_TM07": "-5448px 0px",
  "ITEM_TM08": "-5448px 0px",
  "ITEM_TM09": "-5448px 0px",
  "ITEM_TM10": "-5448px 0px",
  "ITEM_TM11": "-5448px 0px",
  "ITEM_TM12": "-5448px 0px",
  "ITEM_TM13": "-5448px 0px",
  "ITEM_TM14": "-5448px 0px",
  "ITEM_TM15": "-5448px 0px",
  "ITEM_TM16": "-5448px 0px",
  "ITEM_TM17": "-5448px 0px",
  "ITEM_TM18": "-5448px 0px",
  "ITEM_TM19": "-5448px 0px",
  "ITEM_TM20": "-5448px 0px",
  "ITEM_TM21": "-5448px 0px",
  "ITEM_TM22": "-5448px 0px",
  "ITEM_TM23": "-5448px 0px",
  "ITEM_TM24": "-5448px 0px",
  "ITEM_TM25": "-5448px 0px",
  "ITEM_TM26": "-5448px 0px",
  "ITEM_TM27": "-5448px 0px",
  "ITEM_TM28": "-5448px 0px",
  "ITEM_TM29": "-5448px 0px",
  "ITEM_TM30": "-5448px 0px",
  "ITEM_TM31": "-5448px 0px",
  "ITEM_TM32": "-5448px 0px",
  "ITEM_TM33": "-5448px 0px",
  "ITEM_TM34": "-5448px 0px",
  "ITEM_TM35": "-5448px 0px",
  "ITEM_TM36": "-5448px 0px",
  "ITEM_TM37": "-5448px 0px",
  "ITEM_TM38": "-5448px 0px",
  "ITEM_TM39": "-5448px 0px",
  "ITEM_TM40": "-5448px 0px",
  "ITEM_TM41": "-5448px 0px",
  "ITEM_TM42": "-5448px 0px",
  "ITEM_TM43": "-5448px 0px",
  "ITEM_TM44": "-5448px 0px",
  "ITEM_TM45": "-5448px 0px",
  "ITEM_TM46": "-5448px 0px",
  "ITEM_TM47": "-5448px 0px",
  "ITEM_TM48": "-5448px 0px",
  "ITEM_TM49": "-5448px 0px",
  "ITEM_TM50": "-5448px 0px",
  "ITEM_HM01": "-5448px 0px",
  "ITEM_HM02": "-5448px 0px",
  "ITEM_HM03": "-5448px 0px",
  "ITEM_HM04": "-5448px 0px",
  "ITEM_HM05": "-5448px 0px",
  "ITEM_HM06": "-5448px 0px",
  "ITEM_HM07": "-5448px 0px",
  "ITEM_HM08": "-5448px 0px",
  "ITEM_OAKS_PARCEL": "-5448px 0px",
  "ITEM_POKE_FLUTE": "-5448px 0px",
  "ITEM_SECRET_KEY": "-5448px 0px",
  "ITEM_BIKE_VOUCHER": "-5448px 0px",
  "ITEM_GOLD_TEETH": "-5448px 0px",
  "ITEM_OLD_AMBER": "-5448px 0px",
  "ITEM_CARD_KEY": "-5448px 0px",
  "ITEM_LIFT_KEY": "-5448px 0px",
  "ITEM_HELIX_FOSSIL": "-5448px 0px",
  "ITEM_DOME_FOSSIL": "-5448px 0px",
  "ITEM_SILPH_SCOPE": "-5448px 0px",
  "ITEM_BICYCLE": "-5448px 0px",
  "ITEM_TOWN_MAP": "-5448px 0px",
  "ITEM_VS_SEEKER": "-5448px 0px",
  "ITEM_FAME_CHECKER": "-5448px 0px",
  "ITEM_TM_CASE": "-5448px 0px",
  "ITEM_BERRY_POUCH": "-5448px 0px",
  "ITEM_TEACHY_TV": "-5448px 0px",
  "ITEM_TRI_PASS": "-5448px 0px",
  "ITEM_RAINBOW_PASS": "-5448px 0px",
  "ITEM_TEA": "-5448px 0px",
  "ITEM_MYSTIC_TICKET": "-5448px 0px",
  "ITEM_AURORA_TICKET": "-5448px 0px",
  "ITEM_POWDER_JAR": "-5448px 0px",
  "ITEM_RUBY": "-5448px 0px",
  "ITEM_SAPPHIRE": "-5448px 0px"
};

// src/save-manager.ts
var _SaveManager = class _SaveManager {
  constructor() {
    __publicField(this, "flags", /* @__PURE__ */ new Map());
    __publicField(this, "variables", /* @__PURE__ */ new Map());
    __publicField(this, "bag", {
      ["POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */]: [],
      ["POCKET_ITEMS" /* POCKET_ITEMS */]: [],
      ["POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */]: [],
      ["POCKET_BERRY_POUCH" /* POCKET_BERRY_POUCH */]: [],
      ["POCKET_TM_CASE" /* POCKET_TM_CASE */]: []
    });
    __publicField(this, "pokemonParty", [
      {
        id: "random-uuid-1",
        speciesId: "SPECIES_BULBASAUR",
        nickname: "Bulby",
        gender: "male",
        originalTrainer: "Player",
        personality: 123456789,
        nature: "NATURE_ADAMANT",
        level: 5,
        experience: 0,
        friendship: 70,
        heldItem: "ITEM_NONE",
        status: "STATUS_NONE",
        moves: ["MOVE_TACKLE", "MOVE_GROWL", "MOVE_NONE", "MOVE_NONE"],
        pp: [35, 40, 0, 0],
        ppMax: [35, 40, 0, 0],
        ivs: { hp: 10, attack: 10, defense: 10, spAttack: 10, spDefense: 10, speed: 10 },
        evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
        currentHP: 20,
        stats: { hp: 20, attack: 11, defense: 11, spAttack: 11, spDefense: 11, speed: 11 }
      },
      {
        id: "random-uuid-2",
        speciesId: "SPECIES_CHARIZARD",
        nickname: "Charry",
        gender: "female",
        originalTrainer: "Player",
        personality: 987654321,
        nature: "NATURE_MODEST",
        level: 36,
        experience: 5e3,
        friendship: 70,
        heldItem: "ITEM_NONE",
        status: "STATUS_NONE",
        moves: ["MOVE_FLAMETHROWER", "MOVE_FLY", "MOVE_DRAGON_CLAW", "MOVE_NONE"],
        pp: [15, 15, 15, 0],
        ppMax: [15, 15, 15, 0],
        ivs: { hp: 20, attack: 20, defense: 20, spAttack: 20, spDefense: 20, speed: 20 },
        evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
        currentHP: 80,
        stats: { hp: 80, attack: 30, defense: 30, spAttack: 30, spDefense: 30, speed: 30 }
      },
      {
        id: "random-uuid-3",
        speciesId: "SPECIES_SCEPTILE",
        nickname: "Scepty",
        gender: "male",
        originalTrainer: "Player",
        personality: 192837465,
        nature: "NATURE_JOLLY",
        level: 50,
        experience: 1e4,
        friendship: 70,
        heldItem: "ITEM_NONE",
        status: "STATUS_NONE",
        moves: ["MOVE_LEAF_BLADE", "MOVE_DRAGON_CLAW", "MOVE_EARTHQUAKE", "MOVE_NONE"],
        pp: [15, 15, 15, 0],
        ppMax: [15, 15, 15, 0],
        ivs: { hp: 25, attack: 25, defense: 25, spAttack: 25, spDefense: 25, speed: 25 },
        evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
        currentHP: 100,
        stats: { hp: 100, attack: 40, defense: 40, spAttack: 40, spDefense: 40, speed: 40 }
      },
      {
        id: "random-uuid-4",
        speciesId: "SPECIES_LUGIA",
        nickname: "Luggy",
        gender: "female",
        originalTrainer: "Player",
        personality: 564738291,
        nature: "NATURE_CALM",
        level: 70,
        experience: 2e4,
        friendship: 70,
        heldItem: "ITEM_NONE",
        status: "STATUS_NONE",
        moves: ["MOVE_AEROBLAST", "MOVE_PSYCHIC", "MOVE_SURF", "MOVE_NONE"],
        pp: [5, 10, 15, 0],
        ppMax: [5, 10, 15, 0],
        ivs: { hp: 30, attack: 30, defense: 30, spAttack: 30, spDefense: 30, speed: 30 },
        evs: { hp: 0, attack: 0, defense: 0, spAttack: 0, spDefense: 0, speed: 0 },
        currentHP: 150,
        stats: { hp: 150, attack: 50, defense: 50, spAttack: 50, spDefense: 50, speed: 50 }
      }
    ]);
    __publicField(this, "uiState", {
      bag: {
        lastPocket: "POCKET_ITEMS" /* POCKET_ITEMS */,
        lastIndices: {
          ["POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */]: 0,
          ["POCKET_ITEMS" /* POCKET_ITEMS */]: 0,
          ["POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */]: 0,
          ["POCKET_BERRY_POUCH" /* POCKET_BERRY_POUCH */]: 0,
          ["POCKET_TM_CASE" /* POCKET_TM_CASE */]: 0
        },
        lastWindowStarts: {
          ["POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */]: 0,
          ["POCKET_ITEMS" /* POCKET_ITEMS */]: 0,
          ["POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */]: 0,
          ["POCKET_BERRY_POUCH" /* POCKET_BERRY_POUCH */]: 0,
          ["POCKET_TM_CASE" /* POCKET_TM_CASE */]: 0
        }
      }
    });
    window["saveManager"] = this;
  }
  static async initialize() {
    const saveManager = new _SaveManager();
    _SaveManager.itemsJson = await assetLoader.loadJSON("/data/items.json");
    _SaveManager.speciesJson = await assetLoader.loadJSON("/data/species.json");
    for (const item of _SaveManager.itemsJson?.items) {
      const { itemId } = item;
      saveManager.giveItem(itemId, 1);
    }
    return saveManager;
  }
  setFlag(flagName, value) {
    this.flags.set(flagName, value);
  }
  getFlag(flagName) {
    return this.flags.get(flagName) || false;
  }
  setVariable(varName, value) {
    this.variables.set(varName, value);
  }
  getVariable(varName) {
    return this.variables.get(varName);
  }
  clearTemp() {
    this.clearTemporaryFlags();
    this.clearTemporaryVariables();
  }
  clearTemporaryFlags() {
    for (const flagName of this.flags.keys()) {
      if (flagName.includes("TEMP")) {
        this.flags.delete(flagName);
      }
    }
  }
  clearTemporaryVariables() {
    for (const varName of this.variables.keys()) {
      if (varName.includes("TEMP")) {
        this.variables.delete(varName);
      }
    }
  }
  exportSaveData() {
    return {
      flags: Object.fromEntries(this.flags),
      variables: Object.fromEntries(this.variables)
    };
  }
  giveItem(itemId, amount = 1) {
    if (!_SaveManager.itemsJson) {
      console.error("Items data not loaded yet!");
      return;
    }
    const item = _SaveManager.itemsJson.items.find((i) => i.itemId === itemId);
    if (!item) {
      console.error(`Item with ID ${itemId} not found!`);
      return;
    }
    const pocket = item.pocket;
    const existingSlot = this.bag[pocket].find((slot) => slot.itemId === itemId);
    if (existingSlot) {
      existingSlot.quantity += amount;
    } else {
      this.bag[pocket].push({ itemId, quantity: amount });
    }
  }
  takeItem(itemId, amount = 1) {
    if (!_SaveManager.itemsJson) {
      console.error("Items data not loaded yet!");
      return;
    }
    const item = _SaveManager.itemsJson.items.find((i) => i.itemId === itemId);
    if (!item) {
      console.error(`Item with ID ${itemId} not found!`);
      return;
    }
    const pocket = item.pocket;
    const existingSlot = this.bag[pocket].find((slot) => slot.itemId === itemId);
    if (existingSlot) {
      existingSlot.quantity -= amount;
      if (existingSlot.quantity <= 0) {
        this.bag[pocket] = this.bag[pocket].filter((slot) => slot.itemId !== itemId);
      }
    } else {
      console.warn(`Trying to take item ${itemId} that player doesn't have!`);
    }
  }
};
__publicField(_SaveManager, "itemsJson", null);
__publicField(_SaveManager, "speciesJson", null);
var SaveManager = _SaveManager;

// src/ui-manager.ts
var UIManager = class {
  constructor() {
    __publicField(this, "mapSignpostElement");
    __publicField(this, "mapSignpostTextElement");
    __publicField(this, "mapSignpostTimeout", null);
    __publicField(this, "ANIMATION_DURATION_MS", 200);
    __publicField(this, "startMenu", {
      element: null,
      cursorElements: null
    });
    __publicField(this, "partyActionMenuElements", {
      element: document.getElementById("party-action-menu"),
      cursorElements: null
    });
    __publicField(this, "bagMenu", null);
    __publicField(this, "partyMenu", null);
    this.mapSignpostElement = document.getElementById("map-signpost");
    this.mapSignpostTextElement = this.mapSignpostElement.querySelector("span");
    this.startMenu.element = document.getElementById("start-menu");
    this.setupBagMenu();
    this.setupPartyMenu();
  }
  async showMapSignpost(text) {
    if (this.mapSignpostTimeout) {
      window.clearTimeout(this.mapSignpostTimeout);
      this.mapSignpostTimeout = null;
    }
    if (!this.mapSignpostElement.classList.contains("hidden")) {
      this.mapSignpostElement.classList.add("hidden");
      await new Promise(
        (resolve) => setTimeout(resolve, this.ANIMATION_DURATION_MS)
      );
    }
    this.mapSignpostTextElement.textContent = text;
    void this.mapSignpostElement.offsetWidth;
    this.mapSignpostElement.classList.remove("hidden");
    this.mapSignpostTimeout = window.setTimeout(() => {
      this.mapSignpostElement.classList.add("hidden");
      this.mapSignpostTimeout = null;
    }, 2500);
  }
  buildStartMenu(options) {
    if (!this.startMenu.element) return;
    this.startMenu.element.innerHTML = "";
    options.forEach((option) => {
      const optionElement = document.createElement("div");
      optionElement.classList.add("menu-option");
      const cursor = document.createElement("span");
      cursor.textContent = "\u25B6";
      cursor.classList.add("menu-cursor");
      const text = document.createElement("span");
      text.textContent = option;
      optionElement.appendChild(cursor);
      optionElement.appendChild(text);
      this.startMenu.element.appendChild(optionElement);
    });
    this.startMenu.cursorElements = this.startMenu.element.querySelectorAll(".menu-cursor");
  }
  buildPartyActionMenu(options) {
    if (!this.partyActionMenuElements.element) return;
    this.partyActionMenuElements.element.innerHTML = "";
    options.forEach((option) => {
      const optionElement = document.createElement("div");
      optionElement.classList.add("menu-option");
      const cursor = document.createElement("span");
      cursor.textContent = "\u25B6";
      cursor.classList.add("menu-cursor");
      const text = document.createElement("span");
      text.textContent = option;
      optionElement.appendChild(cursor);
      optionElement.appendChild(text);
      this.partyActionMenuElements.element.appendChild(optionElement);
    });
    this.partyActionMenuElements.cursorElements = this.partyActionMenuElements.element.querySelectorAll(".menu-cursor");
  }
  toggleStartMenu(isOpen) {
    if (!this.startMenu.element) return;
    if (isOpen) {
      this.startMenu.element.classList.remove("hidden");
    } else {
      this.startMenu.element.classList.add("hidden");
    }
  }
  togglePartyActionMenu(isOpen) {
    if (!this.partyActionMenuElements.element) return;
    if (isOpen) {
      this.partyActionMenuElements.element.classList.remove("hidden");
    } else {
      this.partyActionMenuElements.element.classList.add("hidden");
    }
  }
  toggleBagMenu(isOpen) {
    if (!this.bagMenu || !this.bagMenu.element) return;
    if (isOpen) {
      this.bagMenu.element.classList.remove("hidden");
    } else {
      this.bagMenu.element.classList.add("hidden");
    }
  }
  togglePartyMenu(isOpen) {
    if (!this.partyMenu || !this.partyMenu.element) return;
    if (isOpen) {
      this.partyMenu.element.classList.remove("hidden");
    } else {
      this.partyMenu.element.classList.add("hidden");
    }
  }
  updateStartMenuCursor(positionIndex) {
    this.startMenu.cursorElements?.forEach(
      (el) => el.classList.remove("active")
    );
    if (this.startMenu.cursorElements && this.startMenu.cursorElements[positionIndex]) {
      this.startMenu.cursorElements[positionIndex].classList.add("active");
    }
  }
  updatePartyActionMenuCursor(positionIndex) {
    this.partyActionMenuElements.cursorElements?.forEach((el) => el.classList.remove("active"));
    if (this.partyActionMenuElements.cursorElements?.[positionIndex]) {
      this.partyActionMenuElements.cursorElements[positionIndex].classList.add("active");
    }
  }
  setupBagMenu() {
    this.bagMenu = {
      element: document.getElementById("bag-menu"),
      titleElement: document.getElementById("bag-menu-title"),
      bagElement: document.getElementById("bag"),
      bagCurtainElement: document.getElementById("bag-curtain"),
      leftArrowElement: document.getElementById("bag-left-arrow"),
      rightArrowElement: document.getElementById("bag-right-arrow"),
      upArrowElement: document.getElementById("bag-up-arrow"),
      downArrowElement: document.getElementById("bag-down-arrow"),
      itemsListElement: document.getElementById("bag-items-list"),
      itemDetailsElement: document.getElementById("bag-item-details"),
      itemDetailsIconElement: document.querySelector("#bag-item-icon"),
      itemDetailsSummaryLinesElements: document.querySelectorAll(
        "#bag-item-summary span"
      ),
      cursorElements: null
    };
  }
  buildBagMenu(itemSlots, selectedPocket, selectedItemIndex, windowStartIndex) {
    if (!this.bagMenu || !this.bagMenu.element || !this.bagMenu.itemsListElement)
      return;
    if (!SaveManager.itemsJson) {
      console.error("Items data not loaded yet!");
      return;
    }
    const pocketNameMap = {
      ["POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */]: "poke-balls",
      ["POCKET_ITEMS" /* POCKET_ITEMS */]: "items",
      ["POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */]: "key-items",
      ["POCKET_BERRY_POUCH" /* POCKET_BERRY_POUCH */]: "berry-pouch",
      ["POCKET_TM_CASE" /* POCKET_TM_CASE */]: "tm-case"
    };
    if (this.bagMenu.titleElement) {
      this.bagMenu.titleElement.classList.remove(
        ...Object.values(pocketNameMap),
        "hidden"
      );
      this.bagMenu.titleElement.classList.add(pocketNameMap[selectedPocket]);
      this.bagMenu.bagElement?.classList.remove(
        ...Object.values(pocketNameMap),
        "closed"
      );
      this.bagMenu.bagElement?.classList.add(pocketNameMap[selectedPocket]);
    }
    const MAX_VISIBLE_ITEMS = 6;
    const totalItemsCount = itemSlots.length + 1;
    const startIndex = Math.max(
      0,
      Math.min(
        windowStartIndex,
        Math.max(0, totalItemsCount - MAX_VISIBLE_ITEMS)
      )
    );
    this.bagMenu.itemsListElement.innerHTML = "";
    for (let i = 0; i < MAX_VISIBLE_ITEMS; i++) {
      const realIndex = startIndex + i;
      if (realIndex >= totalItemsCount) break;
      const itemElement = document.createElement("div");
      itemElement.classList.add("bag-item");
      const cursor = document.createElement("span");
      cursor.textContent = "\u25B6";
      cursor.classList.add("bag-menu-cursor");
      if (realIndex === selectedItemIndex) {
        cursor.classList.add("active");
      }
      const text = document.createElement("span");
      const quantity = document.createElement("span");
      quantity.classList.add("bag-item-quantity");
      if (realIndex === itemSlots.length) {
        text.textContent = "CANCEL";
      } else {
        const itemSlot = itemSlots[realIndex];
        const item = SaveManager.itemsJson?.items.find(
          (i2) => i2.itemId === itemSlot.itemId
        );
        if (!item) {
          console.error(
            `Item with ID ${itemSlot.itemId} not found in items data!`
          );
          text.textContent = "???";
        } else {
          text.textContent = `${item.english}`;
          quantity.textContent = itemSlot.quantity > 1 ? `x ${itemSlot.quantity}` : "";
        }
      }
      itemElement.appendChild(cursor);
      itemElement.appendChild(text);
      itemElement.appendChild(quantity);
      this.bagMenu.itemsListElement.appendChild(itemElement);
    }
    this.bagMenu.itemDetailsIconElement?.setAttribute("hidden", "true");
    this.bagMenu.itemDetailsSummaryLinesElements?.forEach(
      (el) => el.textContent = ""
    );
    if (selectedItemIndex === itemSlots.length) {
      if (this.bagMenu.itemDetailsIconElement) {
        this.bagMenu.itemDetailsIconElement.style.backgroundPosition = itemIconsTable["ITEM_CANCEL"];
        this.bagMenu.itemDetailsIconElement.removeAttribute("hidden");
      }
      if (this.bagMenu.itemDetailsSummaryLinesElements) {
        this.bagMenu.itemDetailsSummaryLinesElements[0].textContent = "Close the BAG.";
      }
    } else {
      const selectedItem = SaveManager.itemsJson?.items.find(
        (i) => i.itemId === itemSlots[selectedItemIndex]?.itemId
      );
      if (selectedItem) {
        if (this.bagMenu.itemDetailsIconElement) {
          this.bagMenu.itemDetailsIconElement.style.backgroundPosition = itemIconsTable?.[selectedItem.itemId] || itemIconsTable["ITEM_NONE"];
          this.bagMenu.itemDetailsIconElement.removeAttribute("hidden");
        }
        if (this.bagMenu.itemDetailsSummaryLinesElements) {
          const summaryLines = selectedItem.description_english.replaceAll("\\n", "\n").split("\n");
          this.bagMenu.itemDetailsSummaryLinesElements[0].textContent = summaryLines[0] || "";
          this.bagMenu.itemDetailsSummaryLinesElements[1].textContent = summaryLines[1] || "";
          this.bagMenu.itemDetailsSummaryLinesElements[2].textContent = summaryLines[2] || "";
        }
      }
    }
    if (this.bagMenu.upArrowElement && this.bagMenu.downArrowElement) {
      this.bagMenu.upArrowElement.style.visibility = startIndex > 0 ? "visible" : "hidden";
      this.bagMenu.downArrowElement.style.visibility = startIndex + MAX_VISIBLE_ITEMS < totalItemsCount ? "visible" : "hidden";
    }
    if (this.bagMenu.leftArrowElement && this.bagMenu.rightArrowElement) {
      const currentPocketIndex = POCKET_ORDER.indexOf(selectedPocket);
      this.bagMenu.leftArrowElement.style.visibility = currentPocketIndex > 0 ? "visible" : "hidden";
      this.bagMenu.rightArrowElement.style.visibility = currentPocketIndex < POCKET_ORDER.length - 1 ? "visible" : "hidden";
    }
  }
  clearBagMenuData() {
    if (!this.bagMenu) return;
    if (this.bagMenu.titleElement)
      this.bagMenu.titleElement.className = "hidden";
    if (this.bagMenu.itemsListElement)
      this.bagMenu.itemsListElement.innerHTML = "";
    if (this.bagMenu.itemDetailsIconElement) {
      this.bagMenu.itemDetailsIconElement.style.backgroundPosition = "";
      this.bagMenu.itemDetailsIconElement.setAttribute("hidden", "true");
    }
    if (this.bagMenu.itemDetailsSummaryLinesElements) {
      this.bagMenu.itemDetailsSummaryLinesElements.forEach(
        (el) => el.textContent = ""
      );
    }
    if (this.bagMenu.upArrowElement)
      this.bagMenu.upArrowElement.style.visibility = "hidden";
    if (this.bagMenu.downArrowElement)
      this.bagMenu.downArrowElement.style.visibility = "hidden";
    if (this.bagMenu.leftArrowElement)
      this.bagMenu.leftArrowElement.style.visibility = "hidden";
    if (this.bagMenu.rightArrowElement)
      this.bagMenu.rightArrowElement.style.visibility = "hidden";
  }
  async playSwitchBagPocketAnimation(targetPocket, onComplete) {
    if (!this.bagMenu || !this.bagMenu.element || !this.bagMenu.bagCurtainElement || !this.bagMenu.bagElement)
      return;
    const targetPocketClassMap = {
      ["POCKET_POKE_BALLS" /* POCKET_POKE_BALLS */]: "poke-balls",
      ["POCKET_ITEMS" /* POCKET_ITEMS */]: "items",
      ["POCKET_KEY_ITEMS" /* POCKET_KEY_ITEMS */]: "key-items",
      ["POCKET_BERRY_POUCH" /* POCKET_BERRY_POUCH */]: "berry-pouch",
      ["POCKET_TM_CASE" /* POCKET_TM_CASE */]: "tm-case"
    };
    const targetPocketClass = targetPocketClassMap[targetPocket];
    const curtain = this.bagMenu.bagCurtainElement;
    const bag = this.bagMenu.bagElement;
    this.clearBagMenuData();
    bag.style.transition = "none";
    bag.classList.remove("items", "key-items", "poke-balls");
    bag.classList.add("closed", "bag-up");
    curtain.style.transition = "none";
    curtain.classList.add("closed");
    void curtain.offsetWidth;
    bag.style.transition = "transform 83ms linear";
    curtain.style.transition = "height 200ms linear";
    bag.classList.remove("bag-up");
    curtain.classList.remove("closed");
    await this.waitFrames(5);
    bag.classList.remove("closed");
    bag.classList.add(targetPocketClass);
    await this.waitFrames(7);
    await this.waitFrames(11);
    onComplete();
  }
  waitFrames(frames) {
    const msPerFrame = 1e3 / 60;
    return new Promise((resolve) => setTimeout(resolve, frames * msPerFrame));
  }
  async playBagOpenAnimation() {
    await this.playSlideOpenAnimation(() => {
      this.toggleBagMenu(true);
    });
  }
  async playPartyOpenAnimation() {
    await this.playFadeAnimation(() => {
      this.togglePartyMenu(true);
    });
  }
  async playSlideOpenAnimation(action) {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;
    transitionElement.style.transition = `opacity ${10 * 1e3 / 60}ms steps(10, end)`;
    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.opacity = "1";
    await this.waitFrames(10);
    action();
    await this.waitFrames(18);
    transitionElement.style.transition = `transform ${10 * 1e3 / 60}ms steps(10, end), opacity ${16 * 1e3 / 60}ms steps(16, end)`;
    transitionElement.style.transform = "translateY(-100%)";
    await this.waitFrames(16);
  }
  async playBagCloseAnimation() {
    await this.playSlideCloseAnimation(() => {
      this.toggleBagMenu(false);
    });
  }
  async playPartyCloseAnimation() {
    await this.playFadeAnimation(() => {
      this.togglePartyMenu(false);
    });
  }
  async playSlideCloseAnimation(action) {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;
    transitionElement.style.transition = `transform ${10 * 1e3 / 60}ms steps(10, end), opacity ${16 * 1e3 / 60}ms steps(16, end)`;
    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.opacity = "1";
    await this.waitFrames(16);
    action();
    await this.waitFrames(18);
    transitionElement.style.transition = `opacity ${10 * 1e3 / 60}ms steps(10, end)`;
    transitionElement.style.opacity = "0";
    await this.waitFrames(10);
  }
  async playFadeAnimation(action) {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;
    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.transition = `opacity ${10 * 1e3 / 60}ms steps(10, end)`;
    transitionElement.style.opacity = "1";
    await this.waitFrames(10);
    action();
    await this.waitFrames(5);
    transitionElement.style.opacity = "0";
    await this.waitFrames(10);
  }
  async playBagWobbleAnimation() {
    if (!this.bagMenu || !this.bagMenu.bagElement) return;
    const bag = this.bagMenu.bagElement;
    bag.classList.remove("bag-wobbling");
    void bag.offsetWidth;
    bag.classList.add("bag-wobbling");
  }
  setupPartyMenu() {
    this.partyMenu = {
      element: document.getElementById("party-menu"),
      slots: document.querySelectorAll(
        "#party-menu .slot, #party-menu .main-slot"
      ),
      cancel: document.querySelector("#party-menu .cancel")
    };
  }
  buildPartyMenu(party, currentIndex) {
    if (!this.partyMenu || !this.partyMenu.slots || !this.partyMenu.cancel)
      return;
    for (let i = 0; i < 6; i++) {
      const slotElement = this.partyMenu.slots[i];
      const pkmn = party[i];
      if (!pkmn) {
        slotElement.classList.add("empty");
        continue;
      }
      let icon = slotElement.querySelector(".icon");
      if (!icon) {
        slotElement.innerHTML = `
          <div class="icon"></div>
          <div class="item"></div>
          <span class="nickname"></span>
          <span class="level"></span>
          <div class="gender"></div>
          <span class="currentHP"></span>
          <span class="maxHP"></span>
          <div class="health"></div>
        `;
        icon = slotElement.querySelector(".icon");
      }
      const speciesName = pkmn.speciesId.replace("SPECIES_", "").toLowerCase();
      icon.style.backgroundImage = `url('./graphics/pokemon/${speciesName}/icon.png')`;
      slotElement.querySelector(".nickname").textContent = pkmn.nickname;
      slotElement.querySelector(".level").textContent = pkmn.level.toString();
      slotElement.querySelector(".currentHP").textContent = pkmn.currentHP.toString();
      slotElement.querySelector(".maxHP").textContent = pkmn.stats.hp.toString();
      const genderEl = slotElement.querySelector(".gender");
      genderEl.className = `gender ${pkmn.gender === "male" ? "gender-male" : "gender-female"}`;
      if (currentIndex === i) {
        slotElement.classList.add("current");
      } else {
        slotElement.classList.remove("current");
      }
      slotElement.classList.remove("empty");
    }
    if (currentIndex === party.length) {
      this.partyMenu.cancel.classList.add("active");
    } else {
      this.partyMenu.cancel.classList.remove("active");
    }
  }
};

// src/menu-manager.ts
var MenuManager = class {
  constructor() {
    __publicField(this, "menuStack", []);
  }
  get isOpen() {
    return this.menuStack.length > 0;
  }
  push(menu) {
    this.menuStack.push(menu);
    menu.open();
  }
  pop() {
    const menu = this.menuStack.pop();
    if (menu) {
      menu.close();
    }
  }
  closeAll() {
    while (this.menuStack.length > 0) {
      this.pop();
    }
  }
  update(delta) {
    if (!this.isOpen) return;
    const activeMenu = this.menuStack[this.menuStack.length - 1];
    activeMenu.update(delta);
  }
};
var BagMenu = class {
  constructor(menuManager, inputHandler, uiManager, saveManager) {
    this.menuManager = menuManager;
    this.inputHandler = inputHandler;
    this.uiManager = uiManager;
    this.saveManager = saveManager;
    __publicField(this, "currentPocket", "POCKET_ITEMS" /* POCKET_ITEMS */);
    __publicField(this, "currentPocketIndex", 0);
    __publicField(this, "cursorIndex", 0);
    __publicField(this, "windowStartIndex", 0);
    __publicField(this, "isAnimating", false);
    __publicField(this, "MAX_VISIBLE_ITEMS", 6);
    __publicField(this, "SCROLL_UP_THRESHOLD", 2);
    __publicField(this, "SCROLL_DOWN_THRESHOLD", 3);
    __publicField(this, "audioManager", AudioManager.getInstance());
    __publicField(this, "repeatTimer", 0);
    __publicField(this, "INITIAL_DELAY", 400);
    __publicField(this, "REPEAT_RATE", 100);
    __publicField(this, "lastAction", null);
    this.currentPocket = saveManager.uiState.bag.lastPocket;
    this.currentPocketIndex = POCKET_ORDER.indexOf(this.currentPocket);
    this.cursorIndex = saveManager.uiState.bag.lastIndices[this.currentPocket];
    this.windowStartIndex = saveManager.uiState.bag.lastWindowStarts[this.currentPocket];
  }
  async open() {
    this.isAnimating = true;
    this.updateItems();
    await this.uiManager.playBagOpenAnimation();
    this.isAnimating = false;
  }
  close() {
    this.uiManager.toggleBagMenu(false);
  }
  async update(delta) {
    if (this.isAnimating) return;
    if (this.inputHandler.isActionJustPressed("B" /* B */)) {
      this.isAnimating = true;
      this.audioManager.playSFX("cursor_move");
      await this.uiManager.playBagCloseAnimation();
      this.menuManager.pop();
      return;
    }
    const currentItems = this.saveManager.bag[this.currentPocket] || [];
    let cursorMoved = false;
    if (this.inputHandler.isActionJustPressed("DOWN" /* DOWN */)) {
      cursorMoved = this.moveCursorDown(currentItems);
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = "DOWN" /* DOWN */;
    } else if (this.inputHandler.isActionJustPressed("UP" /* UP */)) {
      cursorMoved = this.moveCursorUp(currentItems);
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = "UP" /* UP */;
    } else if (this.inputHandler.isActionJustPressed("LEFT" /* LEFT */)) {
      await this.switchPocket("left");
      this.lastAction = null;
    } else if (this.inputHandler.isActionJustPressed("RIGHT" /* RIGHT */)) {
      await this.switchPocket("right");
      this.lastAction = null;
    } else if (this.lastAction && this.inputHandler.isActionHeld(this.lastAction)) {
      this.repeatTimer -= delta;
      if (this.repeatTimer <= 0) {
        if (this.lastAction === "DOWN" /* DOWN */) {
          cursorMoved = this.moveCursorDown(currentItems);
        }
        if (this.lastAction === "UP" /* UP */) {
          cursorMoved = this.moveCursorUp(currentItems);
        }
        this.repeatTimer = this.REPEAT_RATE;
      }
    } else {
      this.lastAction = null;
    }
    if (this.inputHandler.isActionJustPressed("A" /* A */)) {
      if (this.cursorIndex === currentItems.length) {
        this.isAnimating = true;
        this.audioManager.playSFX("cursor_move");
        await this.uiManager.playBagCloseAnimation();
        this.menuManager.pop();
        return;
      }
    }
    if (cursorMoved) {
      this.saveManager.uiState.bag.lastIndices[this.currentPocket] = this.cursorIndex;
      this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] = this.windowStartIndex;
      this.audioManager.playSFX("bag_cursor");
      this.updateItems();
      this.uiManager.playBagWobbleAnimation();
    }
  }
  moveCursorDown(currentItems) {
    const maxIndex = currentItems.length;
    const maxWindowIndex = Math.max(
      0,
      currentItems.length + 1 - this.MAX_VISIBLE_ITEMS
    );
    if (this.cursorIndex < maxIndex) {
      this.cursorIndex++;
      const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;
      if (relativeCursorIndex >= this.SCROLL_DOWN_THRESHOLD && this.windowStartIndex < maxWindowIndex) {
        this.windowStartIndex++;
      }
      return true;
    }
    return false;
  }
  moveCursorUp(currentItems) {
    if (this.cursorIndex > 0) {
      this.cursorIndex--;
      const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;
      if (relativeCursorIndex < this.SCROLL_UP_THRESHOLD && this.windowStartIndex > 0) {
        this.windowStartIndex--;
      }
      return true;
    }
    return false;
  }
  async switchPocket(direction) {
    if (direction === "left" && this.currentPocketIndex > 0) {
      this.currentPocketIndex--;
    } else if (direction === "right" && this.currentPocketIndex < POCKET_ORDER.length - 1) {
      this.currentPocketIndex++;
    } else {
      return;
    }
    this.isAnimating = true;
    this.currentPocket = POCKET_ORDER[this.currentPocketIndex];
    this.saveManager.uiState.bag.lastPocket = this.currentPocket;
    this.windowStartIndex = this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] || 0;
    this.cursorIndex = this.saveManager.uiState.bag.lastIndices[this.currentPocket] || 0;
    this.audioManager.playSFX("bag_pocket");
    await this.uiManager.playSwitchBagPocketAnimation(
      this.currentPocket,
      () => {
        this.updateItems();
        this.isAnimating = false;
      }
    );
  }
  updateItems() {
    const itemsToDisplay = this.saveManager.bag[this.currentPocket] || [];
    this.uiManager.buildBagMenu(
      itemsToDisplay,
      this.currentPocket,
      this.cursorIndex,
      this.windowStartIndex
    );
  }
};
var PartyMenu = class {
  constructor(menuManager, inputHandler, uiManager, saveManager) {
    this.menuManager = menuManager;
    this.inputHandler = inputHandler;
    this.uiManager = uiManager;
    this.saveManager = saveManager;
    __publicField(this, "cursorIndex", 0);
    __publicField(this, "isAnimating", false);
    __publicField(this, "audioManager", AudioManager.getInstance());
    __publicField(this, "repeatTimer", 0);
    __publicField(this, "INITIAL_DELAY", 400);
    __publicField(this, "REPEAT_RATE", 100);
    __publicField(this, "lastAction", null);
    __publicField(this, "lastRightSideIndex", 1);
  }
  async open() {
    this.isAnimating = true;
    this.updateParty();
    await this.uiManager.playPartyOpenAnimation();
    this.isAnimating = false;
  }
  close() {
    this.uiManager.togglePartyMenu(false);
  }
  async update(delta) {
    if (this.isAnimating) return;
    let cursorMoved = false;
    const partySize = this.saveManager.pokemonParty.length;
    if (this.inputHandler.isActionJustPressed("B" /* B */)) {
      this.isAnimating = true;
      this.audioManager.playSFX("cursor_move");
      await this.uiManager.playPartyCloseAnimation();
      this.menuManager.pop();
      return;
    }
    if (this.inputHandler.isActionJustPressed("A" /* A */)) {
      if (this.cursorIndex === this.saveManager.pokemonParty.length) {
        this.isAnimating = true;
        this.audioManager.playSFX("cursor_move");
        await this.uiManager.playPartyCloseAnimation();
        this.menuManager.pop();
        return;
      }
      this.menuManager.push(new PartyActionMenu(this.menuManager, this.inputHandler, this.uiManager, this.saveManager, this.cursorIndex));
    }
    if (this.inputHandler.isActionJustPressed("DOWN" /* DOWN */)) {
      cursorMoved = this.moveCursorDown();
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = "DOWN" /* DOWN */;
    } else if (this.inputHandler.isActionJustPressed("UP" /* UP */)) {
      cursorMoved = this.moveCursorUp();
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = "UP" /* UP */;
    } else if (this.inputHandler.isActionJustPressed("LEFT" /* LEFT */)) {
      cursorMoved = this.moveCursorLeft();
      this.lastAction = null;
    } else if (this.inputHandler.isActionJustPressed("RIGHT" /* RIGHT */)) {
      cursorMoved = this.moveCursorRight();
      this.lastAction = null;
    } else if (this.lastAction && this.inputHandler.isActionHeld(this.lastAction)) {
      this.repeatTimer -= delta;
      if (this.repeatTimer <= 0) {
        if (this.lastAction === "DOWN" /* DOWN */)
          cursorMoved = this.moveCursorDown();
        if (this.lastAction === "UP" /* UP */)
          cursorMoved = this.moveCursorUp();
        this.repeatTimer = this.REPEAT_RATE;
      }
    } else {
      this.lastAction = null;
    }
    if (cursorMoved) {
      if (this.cursorIndex >= 1 && this.cursorIndex <= partySize) {
        this.lastRightSideIndex = this.cursorIndex;
      }
      this.audioManager.playSFX("cursor_move");
      this.updateParty();
    }
  }
  updateParty() {
    const party = this.saveManager.pokemonParty;
    this.uiManager.buildPartyMenu(party, this.cursorIndex);
  }
  moveCursorDown() {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex < party.length) {
      this.cursorIndex++;
    } else {
      this.cursorIndex = 0;
    }
    return true;
  }
  moveCursorUp() {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex > 0) {
      this.cursorIndex--;
    } else {
      this.cursorIndex = party.length;
    }
    return true;
  }
  moveCursorLeft() {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex >= 1 && this.cursorIndex < party.length) {
      this.cursorIndex = 0;
      return true;
    }
    return false;
  }
  moveCursorRight() {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex === 0 && party.length > 0) {
      this.cursorIndex = this.lastRightSideIndex;
      return true;
    }
    return false;
  }
};
var StartMenu = class {
  constructor(menuManager, inputHandler, uiManager, saveManager) {
    this.menuManager = menuManager;
    this.inputHandler = inputHandler;
    this.uiManager = uiManager;
    this.saveManager = saveManager;
    __publicField(this, "cursorIndex", 0);
    __publicField(this, "options", [
      "POK\xE9DEX",
      "POK\xE9MON",
      "BAG",
      "PLAYER",
      "SAVE",
      "OPTION",
      "EXIT"
    ]);
    __publicField(this, "audioManager", AudioManager.getInstance());
    this.uiManager.buildStartMenu(this.options);
  }
  open() {
    this.cursorIndex = 0;
    this.audioManager.playSFX("menu_open");
    this.uiManager.toggleStartMenu(true);
    this.uiManager.updateStartMenuCursor(this.cursorIndex);
  }
  close() {
    this.uiManager.toggleStartMenu(false);
  }
  update() {
    let moved = false;
    if (this.inputHandler.isActionJustPressed("DOWN" /* DOWN */)) {
      this.cursorIndex = (this.cursorIndex + 1) % this.options.length;
      moved = true;
    }
    if (this.inputHandler.isActionJustPressed("UP" /* UP */)) {
      this.cursorIndex = (this.cursorIndex - 1 + this.options.length) % this.options.length;
      moved = true;
    }
    if (this.inputHandler.isActionJustPressed("A" /* A */)) {
      this.selectCurrentOption();
    }
    if (this.inputHandler.isActionJustPressed("B" /* B */) || this.inputHandler.isActionJustPressed("START" /* START */)) {
      this.audioManager.playSFX("cursor_move");
      this.menuManager.closeAll();
    }
    if (moved) {
      this.audioManager.playSFX("cursor_move");
      this.uiManager.updateStartMenuCursor(this.cursorIndex);
    }
  }
  selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    console.log("\u{1F680} ~ StartMenu ~ selectCurrentOption ~ selected:", selected);
    this.audioManager.playSFX("cursor_move");
    if (selected === "EXIT") {
      this.menuManager.closeAll();
    } else if (selected === "BAG") {
      this.menuManager.push(
        new BagMenu(
          this.menuManager,
          this.inputHandler,
          this.uiManager,
          this.saveManager
        )
      );
    } else if (selected === "POK\xE9MON") {
      this.menuManager.push(
        new PartyMenu(
          this.menuManager,
          this.inputHandler,
          this.uiManager,
          this.saveManager
        )
      );
    }
  }
};
var PartyActionMenu = class {
  constructor(menuManager, inputHandler, uiManager, saveManager, selectedPokemonIndex) {
    this.menuManager = menuManager;
    this.inputHandler = inputHandler;
    this.uiManager = uiManager;
    this.saveManager = saveManager;
    this.selectedPokemonIndex = selectedPokemonIndex;
    __publicField(this, "cursorIndex", 0);
    __publicField(this, "options", ["SUMMARY", "SWITCH", "ITEM", "CANCEL"]);
    __publicField(this, "audioManager", AudioManager.getInstance());
    this.uiManager.buildPartyActionMenu(this.options);
  }
  open() {
    this.cursorIndex = 0;
    this.audioManager.playSFX("cursor_move");
    this.uiManager.togglePartyActionMenu(true);
    this.uiManager.updatePartyActionMenuCursor(this.cursorIndex);
  }
  close() {
    this.uiManager.togglePartyActionMenu(false);
  }
  update(delta) {
    let moved = false;
    if (this.inputHandler.isActionJustPressed("DOWN" /* DOWN */)) {
      this.cursorIndex = (this.cursorIndex + 1) % this.options.length;
      moved = true;
    }
    if (this.inputHandler.isActionJustPressed("UP" /* UP */)) {
      this.cursorIndex = (this.cursorIndex - 1 + this.options.length) % this.options.length;
      moved = true;
    }
    if (this.inputHandler.isActionJustPressed("A" /* A */)) {
      this.selectCurrentOption();
    }
    if (this.inputHandler.isActionJustPressed("B" /* B */)) {
      this.audioManager.playSFX("cursor_move");
      this.menuManager.pop();
    }
    if (moved) {
      this.audioManager.playSFX("cursor_move");
      this.uiManager.updatePartyActionMenuCursor(this.cursorIndex);
    }
  }
  selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    this.audioManager.playSFX("cursor_move");
    if (selected === "CANCEL") {
      this.menuManager.pop();
    } else if (selected === "SUMMARY") {
      console.log(`Abrindo Summary do Pok\xE9mon no slot ${this.selectedPokemonIndex}`);
    }
  }
};

// src/game.ts
var Game = class _Game {
  constructor() {
    __publicField(this, "renderer");
    __publicField(this, "input");
    __publicField(this, "camera");
    __publicField(this, "player");
    __publicField(this, "mapManager");
    __publicField(this, "uiManager");
    __publicField(this, "transitionManager");
    __publicField(this, "menuManager");
    __publicField(this, "dialogueManager");
    __publicField(this, "entityManager");
    __publicField(this, "scriptRunner");
    __publicField(this, "saveManager");
    __publicField(this, "audioManager");
    __publicField(this, "lastUpdateTime", 0);
    __publicField(this, "effectManager", new EffectManager());
  }
  static async createInstance() {
    const game = new _Game();
    game.audioManager = AudioManager.getInstance();
    game.uiManager = new UIManager();
    game.saveManager = await SaveManager.initialize();
    game.input = new InputHandler();
    game.camera = new Camera(SCREEN_WIDTH, SCREEN_HEIGHT);
    game.player = new Player(game.input, game.saveManager);
    game.dialogueManager = new DialogueManager(game.input);
    game.menuManager = new MenuManager();
    game.entityManager = new EntityManager(
      assetLoader,
      game.player,
      game.saveManager
    );
    game.renderer = new Renderer(
      "game-canvas",
      SCREEN_WIDTH,
      SCREEN_HEIGHT,
      game.entityManager
    );
    game.mapManager = new MapManager(game.renderer, game.player);
    game.scriptRunner = new ScriptRunner(
      assetLoader,
      game.entityManager,
      game.dialogueManager,
      game.effectManager,
      game.saveManager
    );
    game.transitionManager = new TransitionManager(
      game.renderer,
      game.effectManager,
      game.player,
      game.camera,
      game.mapManager,
      game.entityManager,
      game.scriptRunner,
      game.uiManager
    );
    game.player.onStepComplete = (gridX, gridY) => {
      game.onPlayerStep(gridX, gridY);
    };
    game.player.onBump = (targetGridX, targetGridY, direction) => {
      game.handlePlayerBump(targetGridX, targetGridY, direction);
    };
    return game;
  }
  async start() {
    await this.scriptRunner.executeScript("EventScript_ResetAllMapFlags");
    try {
      this.mapManager.currentCenterId = "MAP_PALLET_TOWN";
      this.mapManager.currentWorld = await assetLoader.loadWorldCluster(
        this.mapManager.currentCenterId,
        this.renderer
      );
      await this.player.loadSpritesheets(assetLoader);
      await this.renderer.loadAnimations(assetLoader);
      await this.preloadGlobalAssets();
      const mapW = this.mapManager.currentWorld.width * 16;
      const mapH = this.mapManager.currentWorld.height * 16;
      this.camera.setMapSize(mapW, mapH);
      this.renderer.setWorld(this.mapManager.currentWorld, 0);
      const centerMapPixelX = Math.round(
        this.mapManager.currentWorld.globalOffsetX * 16
      );
      const centerMapPixelY = Math.round(
        this.mapManager.currentWorld.globalOffsetY * 16
      );
      const playerLocalX = 10 * 16;
      const playerLocalY = 10 * 16;
      this.player.x = centerMapPixelX + playerLocalX;
      this.player.y = centerMapPixelY + playerLocalY;
      this.camera.follow(this.player.x + 8, this.player.y + 8);
      if (this.mapManager.getCurrentPlayerMap()?.map.definition.object_events) {
        console.log(
          "\u{1F680} ~ Game ~ start ~ this.mapManager.getCurrentPlayerMap()!.map.definition.object_events:",
          this.mapManager.getCurrentPlayerMap().map.definition.object_events
        );
        await this.entityManager.syncClusterEntities(
          this.mapManager.currentWorld
        );
      }
      this.mapManager.updateNeighborCache();
      const currentMap = this.mapManager.getCurrentPlayerMap();
      this.audioManager.playBGM(currentMap?.map.definition.music || "");
      const mapName = currentMap?.map.definition.name;
      if (mapName) {
        const transitionScript = `${mapName}_OnTransition`;
        try {
          await this.scriptRunner.executeScript(transitionScript, currentMap);
        } catch (error) {
          console.warn(
            `[Transition] Failed to execute transition script ${transitionScript}:`,
            error
          );
        }
      }
      console.log("Game initialized successfully");
      requestAnimationFrame((timestamp) => this.loop(timestamp));
    } catch (error) {
      console.error("Game failed to start:", error);
    }
  }
  onPlayerStep(globalGridX, globalGridY) {
    const placedMap = this.mapManager.getMapAtGrid(globalGridX, globalGridY);
    if (!placedMap) return;
    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      globalGridX,
      globalGridY
    );
    const pixelX = globalGridX * 16;
    const pixelY = globalGridY * 16;
    this.player.isInTallGrass = behaviorId === MB_TALL_GRASS;
    this.effectManager.spawnStepEffect(behaviorId, pixelX, pixelY);
  }
  loop(timestamp) {
    let delta = timestamp - this.lastUpdateTime;
    this.lastUpdateTime = timestamp;
    if (delta > 32) {
      delta = 32;
    }
    this.effectManager.update(delta);
    this.update(delta);
    this.draw();
    requestAnimationFrame((ts) => this.loop(ts));
  }
  update(delta) {
    this.renderer.updateAnimations(delta);
    if (this.dialogueManager.isActive) {
      if (this.input.isActionJustPressed("START" /* START */)) {
        if (this.dialogueManager.dialogueType === "signpost") {
          this.dialogueManager.abortDialogue();
          this.menuManager.push(new StartMenu(this.menuManager, this.input, this.uiManager, this.saveManager));
          return;
        }
      }
      const shouldLockGame = this.processDialogue(delta);
      if (shouldLockGame) return;
    }
    if (!this.menuManager.isOpen) {
      if (this.input.isActionJustPressed("START" /* START */) && !this.player.isMoving) {
        this.menuManager.push(new StartMenu(this.menuManager, this.input, this.uiManager, this.saveManager));
        return;
      }
    } else {
      this.menuManager.update(delta);
      return;
    }
    this.processPlayerLogic(delta);
    if (this.mapManager.currentWorld) {
      const mapW = this.mapManager.currentWorld.width * 16;
      const mapH = this.mapManager.currentWorld.height * 16;
      this.camera.setMapSize(mapW, mapH);
      this.entityManager.update(delta, this.mapManager.currentWorld);
    }
    this.transitionManager.checkMapTransition().catch(console.error);
    this.camera.follow(this.player.x + 8, this.player.y + 8);
  }
  processDialogue(delta) {
    if (!this.dialogueManager.isActive) return false;
    this.dialogueManager.update(delta);
    return this.dialogueManager.dialogueType === "speech";
  }
  processPlayerLogic(delta) {
    if (this.transitionManager.isLocked || this.player.isMoving) {
      this.player.continueMove(delta);
      return;
    }
    const interactedEvent = this.player.tryInteract(this.entityManager, this.scriptRunner, this.mapManager);
    if (!interactedEvent && this.dialogueManager.isActive && this.dialogueManager.dialogueType === "signpost") {
      this.dialogueManager.abortDialogue();
    }
    const isLockedBySpeech = this.dialogueManager.isActive && this.dialogueManager.dialogueType === "speech";
    if (!isLockedBySpeech && this.mapManager.currentWorld) {
      this.player.handlePlayerInputAndMove(this.mapManager.currentWorld, this.entityManager, this.mapManager);
    }
  }
  draw() {
    const [playerGridX, playerGridY] = [
      Math.round(this.player.x / 16),
      Math.round(this.player.y / 16)
    ];
    const placedMap = this.mapManager.getMapAtGrid(playerGridX, playerGridY);
    let activeOverlay = null;
    let activeWarpArrow = null;
    if (placedMap) {
      const behaviorId = this.mapManager.getMetatileBehavior(
        placedMap,
        playerGridX,
        playerGridY
      );
      if (behaviorId) {
        const overlaySpriteKey = this.effectManager.behaviorToEffect[behaviorId]?.id;
        if (overlaySpriteKey) {
          activeOverlay = {
            id: overlaySpriteKey,
            x: playerGridX * 16,
            y: playerGridY * 16
          };
        }
        const expectedExitDir = Physics.getArrowWarpDirection(behaviorId);
        if (expectedExitDir && expectedExitDir === this.player.facingDir) {
          let arrowGridX = playerGridX;
          let arrowGridY = playerGridY;
          switch (expectedExitDir) {
            case "up":
              arrowGridY -= 1;
              break;
            case "down":
              arrowGridY += 1;
              break;
            case "left":
              arrowGridX -= 1;
              break;
            case "right":
              arrowGridX += 1;
              break;
          }
          activeWarpArrow = {
            dir: expectedExitDir,
            x: arrowGridX * 16,
            y: arrowGridY * 16
          };
        }
      }
    }
    this.renderer.render(
      this.camera,
      this.player,
      this.effectManager,
      activeOverlay,
      activeWarpArrow
    );
  }
  async preloadGlobalAssets() {
    console.log("[AssetLoader] Pre-loading global assets...");
    await assetLoader.preloadSprite(
      "grass_rustle",
      "./graphics/field_effects/pics/tall_grass.png"
    );
    await assetLoader.preloadSprite(
      "arrow",
      "./graphics/field_effects/pics/arrow.png"
    );
    await assetLoader.preloadSprite(
      "ground_impact_dust_brown",
      "./graphics/field_effects/pics/ground_impact_dust_brown.png"
    );
    await assetLoader.preloadSprite(
      "shadow_medium",
      "./graphics/field_effects/pics/shadow_medium.png"
    );
    await assetLoader.preloadSprite(
      "emoticons",
      "./graphics/misc/emoticons.png"
    );
    await assetLoader.loadJSON("data/region_map/region_map_sections.json");
    const doorPreloadPromises = [];
    const uniqueDoors = /* @__PURE__ */ new Set();
    for (const key in DOOR_ANIM_MAP) {
      const config = DOOR_ANIM_MAP[key];
      if (config.id && !uniqueDoors.has(config.id)) {
        uniqueDoors.add(config.id);
        doorPreloadPromises.push(
          assetLoader.preloadSprite(
            config.id,
            `./graphics/door_anims/${config.id}.png`
          )
        );
      }
    }
    await Promise.all(doorPreloadPromises);
    console.log("[AssetLoader] Global assets pre-loaded.");
    await this.audioManager.preloadAllSFX([
      { key: "cursor_move", path: "./sound/SE/Tile Game cursor.ogg" },
      { key: "menu_open", path: "./sound/SE/GUI menu open.ogg" },
      { key: "player_jump", path: "./sound/SE/player_jump.wav" },
      { key: "player_bump", path: "./sound/SE/Player bump.ogg" },
      { key: "door_open", path: "./sound/SE/door_open.wav" },
      { key: "exit_building", path: "./sound/SE/exit_building.wav" },
      { key: "bag_cursor", path: "./sound/SE/bag_cursor.wav" },
      { key: "bag_pocket", path: "./sound/SE/bag_pocket.wav" }
    ]);
  }
  async handlePlayerBump(targetGridX, targetGridY, direction) {
    console.log(
      `[Player] Bumped into (${targetGridX}, ${targetGridY}) facing ${direction}`
    );
    const currentGridX = Math.round(this.player.x / 16);
    const currentGridY = Math.round(this.player.y / 16);
    if (await this.checkCurrentTileBump(currentGridX, currentGridY, direction))
      return;
    if (await this.checkTargetTileBump(targetGridX, targetGridY, direction))
      return;
    const placedMap = this.mapManager.getMapAtGrid(currentGridX, currentGridY);
    if (placedMap) {
      const currentBehaviorId2 = this.mapManager.getMetatileBehavior(
        placedMap,
        currentGridX,
        currentGridY
      );
      const expectedExitDir = Physics.getArrowWarpDirection(currentBehaviorId2);
      if (expectedExitDir && expectedExitDir === direction) {
        const localX = currentGridX - placedMap.x;
        const localY = currentGridY - placedMap.y;
        const exitWarpEvent = placedMap.map.definition.warp_events.find(
          (we) => we.x === localX && we.y === localY
        );
        if (exitWarpEvent) {
          await this.transitionManager.startExitTransition(exitWarpEvent).catch((error) => this.handleTransitionError(error));
          return;
        }
      }
    }
    const targetPlacedMap = this.mapManager.getMapAtGrid(
      targetGridX,
      targetGridY
    );
    if (!targetPlacedMap) return;
    const targetBehaviorId = this.mapManager.getMetatileBehavior(
      targetPlacedMap,
      targetGridX,
      targetGridY
    );
    let currentBehaviorId = null;
    if (placedMap) {
      currentBehaviorId = this.mapManager.getMetatileBehavior(
        placedMap,
        currentGridX,
        currentGridY
      );
    }
    const stairDir = Physics.getStairWarpDirection(currentBehaviorId);
    if (stairDir && placedMap) {
      const isHittingStairs = stairDir.includes("right") && direction === "right" || stairDir.includes("left") && direction === "left";
      if (isHittingStairs) {
        const localX = currentGridX - placedMap.x;
        const localY = currentGridY - placedMap.y;
        const stairWarpEvent = placedMap.map.definition.warp_events?.find(
          (we) => we.x === localX && we.y === localY
        );
        if (stairWarpEvent) {
          await this.transitionManager.startStairTransition(stairWarpEvent, stairDir).catch((error) => this.handleTransitionError(error));
        }
        return;
      }
    }
    if (Physics.isDoorWarp(targetBehaviorId) && direction === "up") {
      const targetLocalX = targetGridX - targetPlacedMap.x;
      const targetLocalY = targetGridY - targetPlacedMap.y;
      const enterWarpEvent = targetPlacedMap.map.definition.warp_events?.find(
        (we) => we.x === targetLocalX && we.y === targetLocalY
      );
      if (enterWarpEvent) {
        const metatileId = targetPlacedMap.map.layout[targetLocalY][targetLocalX].id;
        const doorConfig = DOOR_ANIM_MAP[metatileId];
        await this.transitionManager.startDoorTransition(
          targetGridX,
          targetGridY,
          enterWarpEvent,
          doorConfig
        ).catch((error) => this.handleTransitionError(error));
      }
    }
  }
  async checkCurrentTileBump(gridX, gridY, direction) {
    const placedMap = this.mapManager.getMapAtGrid(gridX, gridY);
    if (!placedMap) return false;
    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      gridX,
      gridY
    );
    const expectedExitDir = Physics.getArrowWarpDirection(behaviorId);
    if (expectedExitDir && expectedExitDir === direction) {
      const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
      if (warpEvent) {
        await this.transitionManager.startExitTransition(warpEvent).catch((error) => this.handleTransitionError(error));
        return true;
      }
    }
    const stairDir = Physics.getStairWarpDirection(behaviorId);
    if (stairDir) {
      const isHittingStairs = stairDir.includes("right") && direction === "right" || stairDir.includes("left") && direction === "left";
      if (isHittingStairs) {
        const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
        if (warpEvent) {
          await this.transitionManager.startStairTransition(warpEvent, stairDir).catch((error) => this.handleTransitionError(error));
          return true;
        }
      }
    }
    return false;
  }
  async checkTargetTileBump(gridX, gridY, direction) {
    const placedMap = this.mapManager.getMapAtGrid(gridX, gridY);
    if (!placedMap) return false;
    const behaviorId = this.mapManager.getMetatileBehavior(
      placedMap,
      gridX,
      gridY
    );
    if (Physics.isDoorWarp(behaviorId) && direction === "up") {
      const warpEvent = this.getWarpEventAt(placedMap, gridX, gridY);
      if (warpEvent) {
        const localX = gridX - placedMap.x;
        const localY = gridY - placedMap.y;
        const metatileId = placedMap.map.layout[localY][localX].id;
        const doorConfig = DOOR_ANIM_MAP[metatileId];
        await this.transitionManager.startDoorTransition(gridX, gridY, warpEvent, doorConfig).catch((error) => this.handleTransitionError(error));
        return true;
      }
    }
    if (Physics.isLedge(behaviorId, direction)) {
      this.transitionManager.setLocked();
      try {
        await this.player.forceJump(direction, 500);
        this.effectManager.spawnJumpDustEffect(this.player.x, this.player.y);
      } catch (error) {
        console.error("Jump error:", error);
      } finally {
        this.transitionManager.setUnlocked();
      }
      return true;
    }
    return false;
  }
  getWarpEventAt(placedMap, globalGridX, globalGridY) {
    const localX = globalGridX - placedMap.x;
    const localY = globalGridY - placedMap.y;
    return placedMap.map.definition.warp_events?.find(
      (we) => we.x === localX && we.y === localY
    ) || null;
  }
  handleTransitionError(error) {
    console.error("Transition error:", error);
    this.transitionManager.setUnlocked();
  }
};

// src/index.ts
async function main() {
  const game = await Game.createInstance();
  game.start();
}
main();
//! Control flow exception to signal a return from the current script
//! Control flow exception to signal the end of the current script
//! Control flow exception to prevent executing further commands in the current script after a jump
//! gives 1 of each item for testing
