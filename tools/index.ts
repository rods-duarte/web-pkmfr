import path from 'path';
import { readdir } from 'fs/promises';
import { extractGlobalScripts, extractGlobalText, extractMapData, extractMapScript, extractMapText } from './extract';
import { MapDefinition } from '../types';
import * as fs from 'fs';
import { ensureDirAndSaveFile } from './helper';


async function init() {
    const mapsDir = './data/maps';
    await walkMaps(mapsDir);
    extractGlobalScripts();
    extractGlobalText();
    await idToNameMapping('./output/maps');
}


async function walkMaps(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true});

    for (const entry of entries) {
        const mapFolderPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            console.log(`---------------------------- Extracting data for map in folder: ${mapFolderPath} ----------------------------`);
            const mapJsonPath = path.join(mapFolderPath, 'map.json');
            const scriptsPath = path.join(mapFolderPath, 'scripts.inc');
            const textPath = path.join(mapFolderPath, 'text.inc');

            
            if (fs.existsSync(mapJsonPath)) {
                
                const map = await extractMapData(mapJsonPath);

                if (fs.existsSync(scriptsPath)) {
                    await extractMapScript(scriptsPath, `output/scripts/${map.name}_scripts.json`);
                } else {
                    console.warn(`Script file not found for map ${map.name} at path ${scriptsPath}`);
                }

                if (fs.existsSync(textPath)) {
                    await extractMapText(textPath, `output/text/${map.name}_text.json`);
                } else {
                    console.warn(`Text file not found for map ${map.name} at path ${textPath}`);
                }
            }
        }
    }
}

// cria um JSON que mapeia os IDs dos mapas para seus nomes, para facilitar a identificação ao carregar os clusters de mundo (pois os clusters referenciam os mapas apenas por ID, ex: "MAP_ROUTE1"). O JSON seria algo como { "MAP_ROUTE1": "Route 1", "MAP_PALLET_TOWN": "Pallet Town", ... }
async function idToNameMapping(dir: string) {
    console.log("Gerando mapeamento de IDs para nomes dos mapas...");
    const entries = await readdir(dir, { withFileTypes: true});
    const mapping: Record<string, string> = {};

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);

        if (entry.isDirectory()) {
            await idToNameMapping(fullPath);
        } else if (entry.isFile()) {
            const mapData = JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as MapDefinition;
            mapping[mapData.id] = mapData.name;
        }
    }

    ensureDirAndSaveFile('output/map_id_to_name.json', JSON.stringify(mapping, null, 2));
}

init().catch(console.error);

