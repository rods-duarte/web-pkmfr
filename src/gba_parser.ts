export function parseGBARomHeader(buffer: ArrayBuffer) {
    const view = new DataView(buffer);

    const readString = (offset: number, length: number): string => {
        let result = '';
        for (let i = 0; i < length; i++) {
            const charCode = view.getUint8(offset + i);
            if (charCode === 0) break; 
            result += String.fromCharCode(charCode);
        }
        return result;
    };

    const gameTitle = readString(0xA0, 12);
    const gameCode = readString(0xAC, 4);
    const makerCode = readString(0xB0, 2);

    return {
        gameTitle,
        gameCode,
        makerCode,
        isValid: gameCode === 'BPRE'
    };
}