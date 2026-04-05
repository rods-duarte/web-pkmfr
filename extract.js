// tools/extract.ts
import * as fs2 from "fs";

// tools/helper.ts
import * as fs from "fs";
function ensureDirAndSaveFile(path, data) {
  const dir = path.substring(0, path.lastIndexOf("/"));
  if (!fs.existsSync(dir)) {
    console.log(`Diret\xF3rio ${dir} n\xE3o existe. Criando...`);
    fs.mkdirSync(dir, { recursive: true });
  }
  console.log(`Salvando arquivo em ${path}...`);
  fs.writeFileSync(path, data);
}

// tools/parser.ts
function parseGbaScript(rawScript) {
  const scriptJson = {};
  const aliases = {};
  const macros = {};
  let currentLabel = null;
  let currentMacro = null;
  const lines = rawScript.split(/\r?\n/);
  for (const element of lines) {
    let line = element.split("@")[0].trim();
    if (!line) continue;
    if (line.startsWith(".byte") || line.startsWith(".2byte") || line.startsWith(".4byte")) {
      continue;
    }
    if (line.startsWith(".equ")) {
      const content = line.replace(".equ", "").trim();
      const parts = content.split(",");
      if (parts.length >= 2) {
        const key = parts[0].trim();
        const value = parts[1].trim();
        aliases[key] = value;
      }
      continue;
    }
    if (line.startsWith(".macro")) {
      const macroName = line.replace(".macro", "").trim();
      currentMacro = macroName;
      macros[currentMacro] = [];
      continue;
    }
    if (line.startsWith(".endm")) {
      currentMacro = null;
      continue;
    }
    if (line.endsWith("::")) {
      currentLabel = line.replace("::", "").trim();
      scriptJson[currentLabel] = [];
      continue;
    }
    if (currentLabel || currentMacro) {
      const firstSpaceIndex = line.search(/\s/);
      let command = line;
      let argsString = "";
      if (firstSpaceIndex !== -1) {
        command = line.substring(0, firstSpaceIndex).trim();
        argsString = line.substring(firstSpaceIndex + 1).trim();
      }
      if (macros[command]) {
        const expandedCommands = JSON.parse(JSON.stringify(macros[command]));
        if (currentMacro) {
          macros[currentMacro].push(...expandedCommands);
        } else if (currentLabel) {
          scriptJson[currentLabel].push(...expandedCommands);
        }
        continue;
      }
      const commandNode = { command };
      if (argsString.length > 0) {
        const rawArgs = argsString.split(",");
        const cleanArgs = rawArgs.map((arg) => {
          let cleanArg = arg.trim();
          return aliases[cleanArg] || cleanArg;
        });
        commandNode.args = cleanArgs;
      }
      if (currentMacro) {
        macros[currentMacro].push(commandNode);
      } else if (currentLabel) {
        scriptJson[currentLabel].push(commandNode);
      }
    }
  }
  return scriptJson;
}

// tools/extract.ts
function extractGlobalScripts() {
  console.log("Extraindo scripts globais...");
  const scriptFiles = fs2.readdirSync("./data/scripts").filter((file) => file.endsWith(".inc"));
  if (scriptFiles.length === 0) {
    console.warn("Nenhum arquivo de script encontrado na pasta './data/scripts'. Certifique-se de que os arquivos .inc de script estejam presentes para extrair os scripts globais.");
    return;
  }
  let allScripts = {};
  for (const file of scriptFiles) {
    const content2 = fs2.readFileSync(`./data/scripts/${file}`, "utf-8");
    const scriptJson = parseGbaScript(content2);
    allScripts = { ...allScripts, ...scriptJson };
  }
  const eventScriptFile = "./data/event_scripts.s";
  const content = fs2.readFileSync(eventScriptFile, "utf-8");
  const eventScriptsJson = parseGbaScript(content);
  allScripts = { ...allScripts, ...eventScriptsJson };
  ensureDirAndSaveFile(`output/scripts/global_scripts.json`, JSON.stringify(allScripts, null, 2));
}

// tools/index.ts
async function init() {
  const mapsDir = "./data/maps";
  extractGlobalScripts();
}
init().catch(console.error);
