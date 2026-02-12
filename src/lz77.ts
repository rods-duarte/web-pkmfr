/**
 * Descomprime dados LZ77 (padrão GBA/NDS 0x10)
 * @param inputBuffer O Buffer ou Uint8Array com os dados do .lz
 * @returns Uint8Array com os dados .4bpp descomprimidos
 */
export function decompressLZ77(inputBuffer: Buffer | Uint8Array): Uint8Array {
    let offset = 0;

    // Lógica do Header (32-bit: 0x10 + 24-bit size)
    const header = (inputBuffer[offset++] | (inputBuffer[offset++] << 8) | (inputBuffer[offset++] << 16) | (inputBuffer[offset++] << 24)) >>> 0;
    
    const magic = header & 0xFF;
    const decompressedLength = header >>> 8;

    if (magic !== 0x10) {
        throw new Error(`Formato inválido: Esperado 0x10, mas recebeu 0x${magic.toString(16)}`);
    }

    const output = new Uint8Array(decompressedLength);
    let outIdx = 0;

    while (outIdx < decompressedLength) {
        const flags = inputBuffer[offset++];

        for (let i = 0; i < 8 && outIdx < decompressedLength; i++) {
            // Verifica o bit mais significativo para cada bloco
            const isCompressed = (flags & (0x80 >>> i)) !== 0;

            if (!isCompressed) {
                output[outIdx++] = inputBuffer[offset++];
            } else {
                // No GBA, o bloco comprimido de 16-bit é Big Endian no processamento de flags
                const byte1 = inputBuffer[offset++];
                const byte2 = inputBuffer[offset++];
                
                // Monta o valor de 16 bits
                const value = (byte1 << 8) | byte2;

                // n = comprimento da repetição, disp = distância para trás
                const n = (byte1 >>> 4) & 0xF;
                const disp = ((byte1 & 0xF) << 8) | byte2;
                
                const count = n + 3;
                const sourcePos = outIdx - disp - 1;

                for (let j = 0; j < count; j++) {
                    if (outIdx < decompressedLength) {
                        output[outIdx++] = output[sourcePos + j];
                    }
                }
            }
        }
    }

    return output;
}