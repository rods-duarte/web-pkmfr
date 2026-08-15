import fs from 'fs';

const INPUT_FILE = 'species_info.h';
const OUTPUT_FILE = 'pokemon_base_stats.json';

function parseGender(val) {
    if (val === 'MON_FEMALE') return 254;
    if (val === 'MON_GENDERLESS') return 255;
    if (val === 'MON_MALE') return 0;
    
    const match = val.match(/PERCENT_FEMALE\(([\d.]+)\)/);
    if (match) {
        const percent = parseFloat(match[1]);
        return Math.floor(Math.min(254, (percent * 255) / 100));
    }
    return val;
}

function parseValue(key, val) {
    if (val === 'TRUE') return true;
    if (val === 'FALSE') return false;
    if (key === 'genderRatio') return parseGender(val);
    if (!isNaN(val)) return Number(val); 
    
    if (val.startsWith('{') && val.endsWith('}')) {
        return val.slice(1, -1).split(',').map(s => s.trim());
    }
    return val; 
}

function run() {
    console.log(`Lendo o arquivo ${INPUT_FILE}...`);
    const fileContent = fs.readFileSync(INPUT_FILE, 'utf-8');
    const lines = fileContent.split('\n');

    const pokedex = {};
    let currentSpecies = null;
    let oldUnownInfo = {};
    let inOldUnownMacro = false;

    lines.forEach(line => {
        const trimmed = line.trim();

        // 1. Extração da anomalia do Macro OLD_UNOWN
        if (trimmed.startsWith('#define OLD_UNOWN_SPECIES_INFO')) {
            inOldUnownMacro = true;
            return;
        }

        if (inOldUnownMacro) {
            if (trimmed.startsWith('}')) {
                inOldUnownMacro = false;
                return;
            }
            const propMatch = trimmed.match(/^\.([a-zA-Z0-9_]+)\s*=\s*(.*)$/);
            if (propMatch) {
                let val = propMatch[2].trim();
                if (val.endsWith('\\')) val = val.slice(0, -1).trim();
                if (val.endsWith(',')) val = val.slice(0, -1).trim();
                oldUnownInfo[propMatch[1]] = parseValue(propMatch[1], val);
            }
            return; // Continua no loop do macro
        }

        // 2. Detecção CORRIGIDA do começo de um Pokémon
        // Trocamos (.+) por (.*) para aceitar que depois do '=' não tenha nada
        const speciesMatch = trimmed.match(/^\[(SPECIES_[A-Z0-9_]+)\]\s*=(.*)$/);
        if (speciesMatch) {
            currentSpecies = speciesMatch[1];
            const initializer = speciesMatch[2].trim();

            if (initializer === 'OLD_UNOWN_SPECIES_INFO,') {
                pokedex[currentSpecies] = { ...oldUnownInfo };
                currentSpecies = null; 
            } 
            else if (initializer.startsWith('{0}')) {
                currentSpecies = null;
            } 
            else {
                pokedex[currentSpecies] = {};
            }
            return;
        }

        // 3. Extração das propriedades
        if (currentSpecies && pokedex[currentSpecies]) {
            if (trimmed === '},' || trimmed === '}') {
                currentSpecies = null;
                return;
            }

            const propMatch = trimmed.match(/^\.([a-zA-Z0-9_]+)\s*=\s*(.*)$/);
            if (propMatch) {
                const key = propMatch[1];
                let val = propMatch[2].trim();
                
                if (val.endsWith(',')) {
                    val = val.slice(0, -1).trim();
                }
                
                pokedex[currentSpecies][key] = parseValue(key, val);
            }
        }
    });

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(pokedex, null, 2));
    console.log(`✅ Sucesso! ${Object.keys(pokedex).length} Pokémon mapeados em ${OUTPUT_FILE}.`);
}

run();