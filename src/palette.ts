export type RBG = { r: number; g: number; b: number };
export type Palette = string[];

export function parseJascPal(fileContent: string): Palette {
  const lines = fileContent
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines[0] !== "JASC-PAL" && lines[1] !== "0100") {
    throw new Error("Invalid JASC-PAL file format");
  }

  const colorCount = parseInt(lines[2]);
  if (isNaN(colorCount) || colorCount <= 0) {
    throw new Error("Invalid color count in JASC-PAL file");
  }

  const palette: Palette = [];

  for (let i = 3; i < 3 + colorCount; i++) {
    // CORREÇÃO: Usa regex \s+ para separar por UM OU MAIS espaços em branco
    const parts = lines[i].trim().split(/\s+/);
    const r = parseInt(parts[0], 10);
    const g = parseInt(parts[1], 10);
    const b = parseInt(parts[2], 10);
    palette.push(`rgb(${r}, ${g}, ${b})`);
  }

  return palette;
}

export function createColoredTileset(
  baseImage: HTMLImageElement,
  palette: Palette,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = baseImage.width;
  canvas.height = baseImage.height;

  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(baseImage, 0, 0);

  const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const pixelData32 = new Uint32Array(imgData.data.buffer);

  // Encontrar valores únicos de cinza
  const uniqueGrays = new Set<number>();
  for (let i = 0; i < pixelData32.length; i++) {
    const pixel = pixelData32[i];
    if ((pixel & 0xff000000) === 0) continue; // ignora pixel transparente

    uniqueGrays.add(pixel & 0xff); // pega componente red
  }

  const sortedGrays = Array.from(uniqueGrays).sort((a, b) => b - a);

  const grayLUT = new Uint8Array(256).fill(0);

  if (sortedGrays.length > 0) {
    let currentIndex = 0;
    let previousVal = sortedGrays[0];

    grayLUT[previousVal] = 0;

    for (let i = 1; i < sortedGrays.length; i++) {
      const currentVal = sortedGrays[i];

      if (Math.abs(currentVal - previousVal) > 8) {
        currentIndex++;
      }

      const finalIndex = currentIndex > 15 ? 15 : currentIndex;
      grayLUT[currentVal] = finalIndex;

      previousVal = currentVal;
    }
  }

  const paletteLUT = new Uint32Array(16);

  paletteLUT[0] = 0;

  for (let i = 1; i < 16; i++) {
    if (i < palette.length) {
      paletteLUT[i] = colorToUint32(palette[i]);
    } else {
      paletteLUT[i] = 0;
    }
  }

  for (let i = 0; i < pixelData32.length; i++) {
    const pixel = pixelData32[i];

    if ((pixel & 0xff000000) === 0) continue;

    const grayVal = pixel & 0xff;

    const paletteIndex = grayLUT[grayVal];

    if (paletteIndex === 0) {
      pixelData32[i] = 0; // Fica Transparente
    } else if (paletteIndex < palette.length) {
        pixelData32[i] = paletteLUT[paletteIndex];
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function parseColor(color: string): RBG {
  if (color.startsWith("#")) {
    const hex =
      color.length === 4
        ? color[1] + color[1] + color[2] + color[2] + color[3] + color[3]
        : color.substring(1);

    const bigint = parseInt(hex, 16);
    return {
      r: (bigint >> 16) & 255,
      g: (bigint >> 8) & 255,
      b: bigint & 255,
    };
  }

  if (color.startsWith("rgb")) {
    // Volta do Regex seguro (Como só roda 16x, a performance não sofre nada)
    const match = color.match(/\d+/g);
    if (match && match.length >= 3) {
      return {
        r: parseInt(match[0], 10),
        g: parseInt(match[1], 10),
        b: parseInt(match[2], 10),
      };
    }
  }

  return { r: 0, g: 0, b: 0 };
}

// Para debug
export function analyzeTileImage(img: HTMLCanvasElement | HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);

  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const uniqueValues = new Set<number>();

  for (let i = 0; i < data.length; i += 4) {
    uniqueValues.add(data[i]);
  }

  const sorted = Array.from(uniqueValues).sort((a, b) => a - b);
  console.log("Valores de Cinza encontrados no PNG:", sorted);
}

function colorToUint32(color: string): number {
  const { r, g, b } = parseColor(color);
  // shift bit a bit;
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
}
