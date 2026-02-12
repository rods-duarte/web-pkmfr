import path from 'path';
import { readdir } from 'fs/promises';
import { extractMapData } from './extract';
import { MapDefinition } from '../types';
import * as fs from 'fs';
import { ensureDirAndSaveFile } from './helper';


async function init() {
    const mapsDir = './data/maps';
    await walkMaps(mapsDir);
    await idToNameMapping('./output/maps');
}


async function walkMaps(dir: string) {
    const entries = await readdir(dir, { withFileTypes: true});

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

