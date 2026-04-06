
import * as fs from 'fs';
import { ensureDirAndSaveFile } from './helper';
import { MapDefinition, MapDefinitionRaw, MapLayoutsTable } from '../types';
import { parseGbaScript, parseGbaText } from './parser';

export async function extractMapData(mapPath: string): Promise<MapDefinition> {
    const gameMap = JSON.parse(fs.readFileSync(mapPath, 'utf-8')) as MapDefinitionRaw;
    const layouts = JSON.parse(fs.readFileSync(`./data/layouts/layouts.json`, 'utf-8')) as MapLayoutsTable;
    const currentLayout = layouts.layouts.find(l => l.id === gameMap.layout);

    const mapName = gameMap.name;

    if (!currentLayout) {
        throw new Error(`Layout com id ${gameMap.layout} não encontrado para o mapa ${mapName}`);
    }

    const currentLayoutName = currentLayout.name.replace(/_Layout/, "");
    const primaryMetatilesPath = `./data/tilesets/primary/${tilesetIdToFolderName(currentLayout.primary_tileset)}`;
    const secondaryMetatilesPath = `./data/tilesets/secondary/${tilesetIdToFolderName(currentLayout.secondary_tileset)}`;

    const outputPrimaryMetatilesPath = `output/tilesets/primary/${tilesetIdToFolderName(currentLayout.primary_tileset)}_metatiles.json`;
    if (!fs.existsSync(outputPrimaryMetatilesPath)) {
        console.log(`Extraindo metatiles para o tileset primário: ${currentLayout.primary_tileset}`);
        extractMetatiles(primaryMetatilesPath, outputPrimaryMetatilesPath);
    } else {
        console.log(`Metatiles para o tileset primário ${currentLayout.primary_tileset} já extraídos. Pulando...`);
    }

    const outputSecondaryMetatilesPath = `output/tilesets/secondary/${tilesetIdToFolderName(currentLayout.secondary_tileset)}_metatiles.json`;
    if (!fs.existsSync(outputSecondaryMetatilesPath)) {
        console.log(`Extraindo metatiles para o tileset secundário: ${currentLayout.secondary_tileset}`);
        extractMetatiles(secondaryMetatilesPath, outputSecondaryMetatilesPath);
    } else {
        console.log(`Metatiles para o tileset secundário ${currentLayout.secondary_tileset} já extraídos. Pulando...`);
    }


    const outputMapPath = `output/layouts/${currentLayoutName}_map.json`;
    const outputBorderPath = `output/layouts/${currentLayoutName}_border.json`;

    if (!fs.existsSync(outputMapPath)) {
        console.log(`Extraindo mapa para ${mapName} usando layout ${currentLayout.name}`);
        extractMap(`./data/layouts/${currentLayoutName}/map.bin`, currentLayout.width, currentLayout.height, outputMapPath);
        extractMap(`./data/layouts/${currentLayoutName}/border.bin`, 2, 2, outputBorderPath);
    } else {
        console.log(`Mapa para ${mapName} usando layout ${currentLayout.name} já extraído. Pulando...`);
    }


    const data = { ...gameMap, primaryMetatilesPath, secondaryMetatilesPath, mapPath: outputMapPath };
    ensureDirAndSaveFile(`output/maps/${mapName}.json`, JSON.stringify(data, null, 2));
    return data;
}

export function extractMetatiles(path: string, outputPath: string) {
    const metaBuffer = fs.readFileSync(`${path}/metatiles.bin`);
    const attrBuffer = fs.readFileSync(`${path}/metatile_attributes.bin`);

    const metatiles = [];
    const totalMetatiles = metaBuffer.length / 16;

    for (let i = 0; i < totalMetatiles; i++) {

        const attribute = attrBuffer.readUInt32LE(i * 4); // 4 bytes por atributo

        // Extrai o Layer Type (Bits 29-30, conforme o código C)
        const layerType = (attribute & 0x60000000) >>> 29;
        const behavior = attribute & 0x1FF; // bits 0-8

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
        }


        metatiles.push({
            id: i,
            layers: layers,
            behavior: behavior,
            layerType: layerType
        })
    }

    ensureDirAndSaveFile(outputPath, JSON.stringify(metatiles, null, 2));
}

export function extractMap(path: string, width: number, height: number, outputPath: string) {
    const buffer = fs.readFileSync(path);

    const size = width * height * 2; // 2 bytes por metatile

    if (buffer.length < size) {
        throw new Error(`Arquivo de mapa muito pequeno. Esperado pelo menos ${size} bytes, mas recebeu ${buffer.length} bytes.`);
    };

    const mapMatrix = [];

    for (let y = 0; y < height; y++) {
        const row = [];
        for (let x = 0; x < width; x++) {
            const offset = (y * width + x) * 2;
            const rawValue = buffer.readUInt16LE(offset);
            const metatileId = rawValue & 0x3FF; // Os primeiros 10 bits representam o ID do metatile (0-1023)
            const collisionFlag = (rawValue & 0xC00) >>> 10; // Bits 10-11 representam o flag de colisão
            const elevationFlag = (rawValue & 0xF000) >>> 12; // Bits 12-15 representam o flag de elevação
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

export function extractGlobalScripts() {
    console.log("Extraindo scripts globais...");
    const scriptFiles = fs.readdirSync('./data/scripts').filter(file => file.endsWith('.inc'));

    if (scriptFiles.length === 0) {
        console.warn("Nenhum arquivo de script encontrado na pasta './data/scripts'. Certifique-se de que os arquivos .inc de script estejam presentes para extrair os scripts globais.");
        return;
    }
    
    let allScripts = {};

    for (const file of scriptFiles) {
        const content = fs.readFileSync(`./data/scripts/${file}`, 'utf-8');
        const scriptJson = parseGbaScript(content);
        allScripts = { ...allScripts, ...scriptJson };
    }

    const eventScriptFile = './data/event_scripts.s';
    const content = fs.readFileSync(eventScriptFile, 'utf-8');
    const eventScriptsJson = parseGbaScript(content);
    allScripts = { ...allScripts, ...eventScriptsJson };

    ensureDirAndSaveFile(`output/scripts/global_scripts.json`, JSON.stringify(allScripts, null, 2));
}

export function extractEventScripts() {
    console.log("Extraindo scripts de eventos...");
    const scriptFiles = fs.readdirSync('./data/event_scripts').filter(file => file.endsWith('.inc'));
}

export function extractGlobalText() {
    console.log("Extraindo textos globais...");
    const textFiles = fs.readdirSync('./data/text').filter(file => file.endsWith('.inc'));

    if (textFiles.length === 0) {
        console.warn("Nenhum arquivo de texto encontrado na pasta './data/text'. Certifique-se de que os arquivos .inc de texto estejam presentes para extrair os textos globais.");
        return;
    }

    let allText = {};

    for (const file of textFiles) {
        const content = fs.readFileSync(`./data/text/${file}`, 'utf-8');
        const textJson = parseGbaText(content);
        allText = { ...allText, ...textJson };
    }
    ensureDirAndSaveFile(`output/text/global_text.json`, JSON.stringify(allText, null, 2));
}

export async function extractMapScript(scriptPath: string, outputPath: string) {
    const scriptContent = fs.readFileSync(scriptPath, 'utf-8');
    const scriptJson = parseGbaScript(scriptContent);
    ensureDirAndSaveFile(outputPath, JSON.stringify(scriptJson, null, 2));
}

export async function extractMapText(textPath: string, outputPath: string) {
    const textContent = fs.readFileSync(textPath, 'utf-8');
    const textJson = parseGbaText(textContent);
    ensureDirAndSaveFile(outputPath, JSON.stringify(textJson, null, 2));
}

function tilesetIdToFolderName(id: string): string { // eg: MAP_ROUTE1
    return id
        .replace(/^gTileset_/, "")
        .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
        .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
        .replace(/([a-zA-Z])([0-9])/g, "$1_$2")
        .toLowerCase();
}


