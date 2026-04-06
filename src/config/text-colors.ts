export enum TextColor {
    RED = "rgb(224, 8, 8)",
    BLUE = "rgb(48, 80, 200)",
    BLACK = "rgb(96, 96, 96)",
}

// map of NPC graphics IDs to dialogue text colors. 
export const NPC_TEXT_COLORS: Record<string, TextColor> = {
    "OBJ_EVENT_GFX_WOMAN_1": TextColor.RED,
    "OBJ_EVENT_GFX_FAT_MAN": TextColor.BLUE,
    "OBJ_EVENT_GFX_PROF_OAK": TextColor.BLUE
}