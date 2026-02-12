// tools/index.ts
import path from "path";
import { readdir } from "fs/promises";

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

// tools/index.ts
import * as fs2 from "fs";
async function init() {
  const mapsDir = "./data/maps";
  await idToNameMapping("./output/maps");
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
      const mapData = JSON.parse(fs2.readFileSync(fullPath, "utf-8"));
      mapping[mapData.id] = mapData.name;
    }
  }
  ensureDirAndSaveFile("output/map_id_to_name.json", JSON.stringify(mapping, null, 2));
}
init().catch(console.error);
