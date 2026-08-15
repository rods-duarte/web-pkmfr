export enum ItemPocketEnum {
    POCKET_POKE_BALLS = "POCKET_POKE_BALLS",
    POCKET_ITEMS = "POCKET_ITEMS",
    POCKET_KEY_ITEMS = "POCKET_KEY_ITEMS",
    POCKET_BERRY_POUCH = "POCKET_BERRY_POUCH",
    POCKET_TM_CASE = "POCKET_TM_CASE",
}

export interface Item {
    english: string;
    itemId: string;
    price: number;
    holdEffect: string;
    holdEffectParam: number;
    description_english: string;
    importance: number;
    registrability: number;
    pocket: ItemPocketEnum;
    type: string | number;
    fieldUseFunc: string;
    battleUsage: number;
    battleUseFunc: string;
    secondaryId: number;
}

export interface ItemSlot {
    itemId: string;
    quantity: number;
}

export interface ItemData {
    items: Item[];
}

export interface PlayerBag {
    [ItemPocketEnum.POCKET_POKE_BALLS]: ItemSlot[];
    [ItemPocketEnum.POCKET_ITEMS]: ItemSlot[];
    [ItemPocketEnum.POCKET_KEY_ITEMS]: ItemSlot[];
    [ItemPocketEnum.POCKET_BERRY_POUCH]: ItemSlot[];
    [ItemPocketEnum.POCKET_TM_CASE]: ItemSlot[];
}

