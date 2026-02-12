import * as fs from 'fs';

export function ensureDirAndSaveFile(path: string, data: string) {
    const dir = path.substring(0, path.lastIndexOf('/'));
    if (!fs.existsSync(dir)) {
        console.log(`Diretório ${dir} não existe. Criando...`);
        fs.mkdirSync(dir, { recursive: true });
    }
    console.log(`Salvando arquivo em ${path}...`);
    fs.writeFileSync(path, data);
}