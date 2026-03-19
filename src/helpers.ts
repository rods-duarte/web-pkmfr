export function parseGbaText(raw: string): string[] {
    const cleanText = raw.replace('$', '');
    const pages = cleanText.split('\p');
    return pages;
}