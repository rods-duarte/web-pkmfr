export type Direction = "up" | "down" | "left" | "right";
export type StairDirection = "up-right" | "up-left" | "down-right" | "down-left";
export type MovementType = "walk" | "run" | "jump";
export type NPCMovementType = "MOVEMENT_TYPE_WANDER_AROUND" | "MOVEMENT_TYPE_LOOK_AROUND" | "MOVEMENT_TYPE_FACE_DOWN" | "MOVEMENT_TYPE_FACE_UP";
export type BoxType = "MSGBOX_DEFAULT" | "MSGBOX_SIGN" | "MSGBOX_YESNO" | "MSGBOX_NPC";
export type RBG = { r: number; g: number; b: number };
export type Palette = string[];