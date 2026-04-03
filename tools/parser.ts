import fs from "fs";

export interface CommandNode {
    command: string;
    args?: string[];
}

export type ScriptMap = Record<string, CommandNode[]>;

// extract the script from the .inc file, parse it and save it as JSON.
export function parseGbaScript(rawScript: string): ScriptMap {
    const scriptJson: ScriptMap = {};
    const aliases: Record<string, string> = {};
    const macros: ScriptMap = {};

    let currentLabel: string | null = null;
    let currentMacro: string | null = null;

    const lines = rawScript.split(/\r?\n/);

    for (const element of lines) {
        let line = element.split("@")[0].trim(); // remove comments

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
                    macros[currentMacro].push(...expandedCommands); // macro can call another macro
                } else if (currentLabel) {
                    scriptJson[currentLabel].push(...expandedCommands);
                }
                continue;
            }

            const commandNode: CommandNode = { command };

            if (argsString.length > 0) {
                const rawArgs = argsString.split(",");
                const cleanArgs = rawArgs.map(arg => {
                    let cleanArg = arg.trim();
                    return aliases[cleanArg] || cleanArg; // replace with alias if exists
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

export type TextMap = Record<string, string>;
export function parseGbaText(raw: string): TextMap {
    const textMap: TextMap = {};
    let currentLabel: string | null = null;

    const lines = raw.split(/\r?\n/);

    for (const element of lines) {
        let line = element.split("@")[0].trim(); // remove comments

        if (!line) continue;

        if (line.endsWith("::")) {
            currentLabel = line.replace("::", "").trim();
            textMap[currentLabel] = "";
            continue;
        }

        if (currentLabel && line.startsWith(".string")) {
            const firstQuote = line.indexOf('"');
            const lastQuote = line.lastIndexOf('"');

            if (firstQuote !== -1 && lastQuote !== -1 && lastQuote > firstQuote) {
                let stringContent = line.substring(firstQuote + 1, lastQuote);
                
                stringContent = stringContent.replace(/\\n/g, "\n");
                stringContent = stringContent.replace(/\\p/g, "|||");
                stringContent = stringContent.replace(/\\l/g, "|||");
                stringContent = stringContent.replace(/\$/g, "");
                textMap[currentLabel] += stringContent;
            }
        }
    }
    return textMap;
}