// tools/index.ts
import path from "path";
import { readdir } from "fs/promises";

// tools/extract.ts
import * as fs2 from "fs";

// tools/helper.ts
import * as fs from "fs";
function ensureDirAndSaveFile(path2, data) {
  const dir = path2.substring(0, path2.lastIndexOf("/"));
  if (!fs.existsSync(dir)) {
    console.log(`Diret\xF3rio ${dir} n\xE3o existe. Criando...`);
    fs.mkdirSync(dir, { recursive: true });
  }
  console.log(`Salvando arquivo em ${path2}...`);
  fs.writeFileSync(path2, data);
}

// tools/extract.ts
async function extractMapData(mapPath) {
  const gameMap = JSON.parse(fs2.readFileSync(mapPath, "utf-8"));
  const layouts = JSON.parse(fs2.readFileSync(`./data/layouts/layouts.json`, "utf-8"));
  const currentLayout = layouts.layouts.find((l) => l.id === gameMap.layout);
  const mapName = gameMap.name;
  if (!currentLayout) {
    throw new Error(`Layout com id ${gameMap.layout} n\xE3o encontrado para o mapa ${mapName}`);
  }
  const currentLayoutName = currentLayout.name.replace(/_Layout/, "");
  const primaryMetatilesPath = `./data/tilesets/primary/${tilesetIdToFolderName(currentLayout.primary_tileset)}`;
  const secondaryMetatilesPath = `./data/tilesets/secondary/${tilesetIdToFolderName(currentLayout.secondary_tileset)}`;
  const outputPrimaryMetatilesPath = `output/tilesets/primary/${tilesetIdToFolderName(currentLayout.primary_tileset)}_metatiles.json`;
  if (!fs2.existsSync(outputPrimaryMetatilesPath)) {
    console.log(`Extraindo metatiles para o tileset prim\xE1rio: ${currentLayout.primary_tileset}`);
    extractMetatiles(primaryMetatilesPath, outputPrimaryMetatilesPath);
  } else {
    console.log(`Metatiles para o tileset prim\xE1rio ${currentLayout.primary_tileset} j\xE1 extra\xEDdos. Pulando...`);
  }
  const outputSecondaryMetatilesPath = `output/tilesets/secondary/${tilesetIdToFolderName(currentLayout.secondary_tileset)}_metatiles.json`;
  if (!fs2.existsSync(outputSecondaryMetatilesPath)) {
    console.log(`Extraindo metatiles para o tileset secund\xE1rio: ${currentLayout.secondary_tileset}`);
    extractMetatiles(secondaryMetatilesPath, outputSecondaryMetatilesPath);
  } else {
    console.log(`Metatiles para o tileset secund\xE1rio ${currentLayout.secondary_tileset} j\xE1 extra\xEDdos. Pulando...`);
  }
  const outputMapPath = `output/layouts/${currentLayoutName}_map.json`;
  if (!fs2.existsSync(outputMapPath)) {
    console.log(`Extraindo mapa para ${mapName} usando layout ${currentLayout.name}`);
    extractMap(`./data/layouts/${currentLayoutName}/map.bin`, currentLayout.width, currentLayout.height, outputMapPath);
  } else {
    console.log(`Mapa para ${mapName} usando layout ${currentLayout.name} j\xE1 extra\xEDdo. Pulando...`);
  }
  const data = { ...gameMap, primaryMetatilesPath, secondaryMetatilesPath, mapPath: outputMapPath };
  ensureDirAndSaveFile(`output/maps/${mapName}.json`, JSON.stringify(data, null, 2));
  return data;
}
function extractMetatiles(path2, outputPath) {
  const metaBuffer = fs2.readFileSync(`${path2}/metatiles.bin`);
  const attrBuffer = fs2.readFileSync(`${path2}/metatile_attributes.bin`);
  const metatiles = [];
  const totalMetatiles = metaBuffer.length / 16;
  for (let i = 0; i < totalMetatiles; i++) {
    const attribute = attrBuffer.readUInt32LE(i * 4);
    const layerType = (attribute & 1610612736) >>> 29;
    const behavior = attribute & 511;
    const offset = i * 16;
    const layers = {
      bottom: [
        metaBuffer.readUInt16LE(offset),
        metaBuffer.readUInt16LE(offset + 2),
        metaBuffer.readUInt16LE(offset + 4),
        metaBuffer.readUInt16LE(offset + 6)
      ],
      top: [
        metaBuffer.readUInt16LE(offset + 8),
        metaBuffer.readUInt16LE(offset + 10),
        metaBuffer.readUInt16LE(offset + 12),
        metaBuffer.readUInt16LE(offset + 14)
      ]
    };
    metatiles.push({
      id: i,
      layers,
      behavior,
      layerType
    });
  }
  ensureDirAndSaveFile(outputPath, JSON.stringify(metatiles, null, 2));
}
function extractMap(path2, width, height, outputPath) {
  const buffer = fs2.readFileSync(path2);
  const size = width * height * 2;
  if (buffer.length < size) {
    throw new Error(`Arquivo de mapa muito pequeno. Esperado pelo menos ${size} bytes, mas recebeu ${buffer.length} bytes.`);
  }
  ;
  const mapMatrix = [];
  for (let y = 0; y < height; y++) {
    const row = [];
    for (let x = 0; x < width; x++) {
      const offset = (y * width + x) * 2;
      const rawValue = buffer.readUInt16LE(offset);
      const metatileId = rawValue & 1023;
      const collisionFlag = (rawValue & 3072) >>> 10;
      const elevationFlag = (rawValue & 61440) >>> 12;
      row.push({
        id: metatileId,
        collision: collisionFlag,
        elevation: elevationFlag
      });
    }
    mapMatrix.push(row);
  }
  ensureDirAndSaveFile(outputPath, JSON.stringify(mapMatrix, null, 2));
}
function tilesetIdToFolderName(id) {
  return id.replace(/^gTileset_/, "").replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2").replace(/([a-z0-9])([A-Z])/g, "$1_$2").replace(/([a-zA-Z])([0-9])/g, "$1_$2").toLowerCase();
}

// tools/index.ts
import * as fs3 from "fs";
async function init() {
  const mapsDir = "./data/maps";
  await walkMaps(mapsDir);
  await idToNameMapping("./output/maps");
}
async function walkMaps(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await walkMaps(fullPath);
    } else if (entry.isFile() && entry.name === "map.json") {
      console.log(`--------------------------- Processando mapa: ${fullPath} --------------------------`);
      await extractMapData(fullPath);
    }
  }
}
async function idToNameMapping(dir) {
  console.log("Gerando mapeamento de IDs para nomes dos mapas...");
  const entries = await readdir(dir, { withFileTypes: true });
  const mapping = {};
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await idToNameMapping(fullPath);
    } else if (entry.isFile()) {
      const mapData = JSON.parse(fs3.readFileSync(fullPath, "utf-8"));
      mapping[mapData.id] = mapData.name;
    }
  }
  ensureDirAndSaveFile("output/map_id_to_name.json", JSON.stringify(mapping, null, 2));
}
init().catch(console.error);
