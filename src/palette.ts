export type RBG = { r: number, g: number, b: number };
export type Palette = string[];

export function parseJascPal(fileContent: string): Palette {
    const lines = fileContent.split('\n').map(line => line.trim()).filter(line => line.length > 0);

    if (lines[0] !== 'JASC-PAL' && lines[1] !== '0100') {
        throw new Error('Invalid JASC-PAL file format');
    }

    const colorCount = parseInt(lines[2]);
    if (isNaN(colorCount) || colorCount <= 0) {
        throw new Error('Invalid color count in JASC-PAL file');
    }

    const palette: Palette = [];

    for (let i = 3; i < 3 + colorCount; i++) {
        const [r, g, b] = lines[i].split(' ').map(Number);
        palette.push(`rgb(${r}, ${g}, ${b})`);
    }

    return palette;
}

export function createColoredTileset(baseImage: HTMLImageElement, palette: Palette): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = baseImage.width;
    canvas.height = baseImage.height;
    
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(baseImage, 0, 0);

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    // 1. Encontrar valores únicos de cinza
    const uniqueGrays = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
        uniqueGrays.add(data[i]); 
    }

    const sortedGrays = Array.from(uniqueGrays).sort((a, b) => b - a);

    // Agrupamento (Clustering)
    const grayToIndex = new Map<number, number>();
    let currentIndex = 0;
    let previousVal = sortedGrays[0]; 
    
    grayToIndex.set(previousVal, 0);

    for (let i = 1; i < sortedGrays.length; i++) {
        const currentVal = sortedGrays[i];
        // Corrige ruido gerado quando o tileset foi ripado, onde existem valores muito próximos (ex: 248 e 249) que deveriam ser o mesmo índice de paleta
        if (Math.abs(currentVal - previousVal) > 8) {
            currentIndex++;
        }
        
        grayToIndex.set(currentVal, currentIndex);
        previousVal = currentVal;
    }

    for (let i = 0; i < data.length; i += 4) {
        const grayValue = data[i];
        
        //TODO revisar isso
        // Se o índice calculado for maior que 15, travamos no 15 por segurança,  
        let paletteIndex = grayToIndex.get(grayValue) ?? 0;
        if (paletteIndex > 15) paletteIndex = 15;

        if (paletteIndex === 0) {
            data[i + 3] = 0; // Transparente
        } 
        else if (paletteIndex < palette.length) {
            const color = palette[paletteIndex];
            if (color) {
                const { r, g, b } = parseColor(color);
                    data[i] = r;
                    data[i + 1] = g;
                    data[i + 2] = b;
                    data[i + 3] = 255;
            }
        }
    }

    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

export function parseColor(color: string): RBG {
    if (color.startsWith('rgb')) {
        const match = color.match(/\d+/g);
        if (match && match.length >= 3) {
            return { r: parseInt(match[0], 10), g: parseInt(match[1], 10), b: parseInt(match[2], 10) };
        }
    }

    if (color.startsWith('#')) {
        const hex = color.replace(/^#?([a-f\d])([a-f\d])([a-f\d])$/i, (m, r, g, b) => r + r + g + g + b + b);
        const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
        return result ? { r: parseInt(result[1], 16), g: parseInt(result[2], 16), b: parseInt(result[3], 16) } : { r: 0, g: 0, b: 0 };
    }

    return { r: 0, g: 0, b: 0 };
}

// Para debug
export function analyzeTileImage(img: HTMLCanvasElement | HTMLImageElement) {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const uniqueValues = new Set<number>();
    
    for(let i=0; i<data.length; i+=4) {
        uniqueValues.add(data[i]); 
    }
    
    const sorted = Array.from(uniqueValues).sort((a,b) => a-b);
    console.log("Valores de Cinza encontrados no PNG:", sorted);
}

