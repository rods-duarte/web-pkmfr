import { Item, ItemPocketEnum, ItemSlot, PartyPokemon } from "../types";
import { assetLoader } from "./asset-loader";
import { itemIconsTable } from "./config/item-icons-table";
import { POCKET_ORDER } from "./constants";
import { SaveManager } from "./save-manager";

interface StartMenuElements {
  element: HTMLElement | null;
  cursorElements: NodeListOf<HTMLElement> | null;
}

interface BagMenuElements {
  element: HTMLElement | null;
  titleElement: HTMLElement | null;
  bagElement: HTMLElement | null;
  bagCurtainElement: HTMLElement | null;
  leftArrowElement: HTMLElement | null;
  rightArrowElement: HTMLElement | null;
  upArrowElement: HTMLElement | null;
  downArrowElement: HTMLElement | null;
  itemsListElement: HTMLElement | null;
  itemDetailsElement: HTMLElement | null;
  itemDetailsIconElement: HTMLElement | null;
  itemDetailsSummaryLinesElements: NodeListOf<HTMLElement> | null;
  cursorElements: NodeListOf<HTMLElement> | null;
}

interface PartyMenuElements {
  element: HTMLElement | null;
  slots: NodeListOf<HTMLElement> | null;
  cancel: HTMLElement | null;
}

export class UIManager {
  private mapSignpostElement: HTMLElement;
  private mapSignpostTextElement: HTMLElement;
  private mapSignpostTimeout: number | null = null;

  private readonly ANIMATION_DURATION_MS = 200;

  private startMenu: StartMenuElements = {
    element: null,
    cursorElements: null,
  };

  private partyActionMenuElements: StartMenuElements = {
    element: document.getElementById("party-action-menu"),
    cursorElements: null as NodeListOf<HTMLElement> | null,
  };

  private bagMenu: BagMenuElements | null = null;
  private partyMenu: PartyMenuElements | null = null;

  constructor() {
    this.mapSignpostElement = document.getElementById("map-signpost")!;
    this.mapSignpostTextElement =
      this.mapSignpostElement.querySelector("span")!;

    this.startMenu.element = document.getElementById("start-menu");

    this.setupBagMenu();
    this.setupPartyMenu();
  }

  public async showMapSignpost(text: string) {
    if (this.mapSignpostTimeout) {
      window.clearTimeout(this.mapSignpostTimeout);
      this.mapSignpostTimeout = null;
    }

    if (!this.mapSignpostElement.classList.contains("hidden")) {
      this.mapSignpostElement.classList.add("hidden");
      await new Promise((resolve) =>
        setTimeout(resolve, this.ANIMATION_DURATION_MS),
      );
    }

    this.mapSignpostTextElement.textContent = text;

    void this.mapSignpostElement.offsetWidth;

    this.mapSignpostElement.classList.remove("hidden");

    this.mapSignpostTimeout = window.setTimeout(() => {
      this.mapSignpostElement.classList.add("hidden");
      this.mapSignpostTimeout = null;
    }, 2500);
  }

  public buildStartMenu(options: string[]) {
    if (!this.startMenu.element) return;

    this.startMenu.element.innerHTML = "";

    options.forEach((option) => {
      const optionElement = document.createElement("div");
      optionElement.classList.add("menu-option");

      const cursor = document.createElement("span");
      cursor.textContent = "▶"; // in unicode
      cursor.classList.add("menu-cursor");

      const text = document.createElement("span");
      text.textContent = option;

      optionElement.appendChild(cursor);
      optionElement.appendChild(text);

      this.startMenu.element!.appendChild(optionElement);
    });

    this.startMenu.cursorElements =
      this.startMenu.element.querySelectorAll(".menu-cursor");
  }

  public buildPartyActionMenu(options: string[]) {
    if (!this.partyActionMenuElements.element) return;
    this.partyActionMenuElements.element.innerHTML = "";

    options.forEach((option) => {
      const optionElement = document.createElement("div");
      optionElement.classList.add("menu-option");

      const cursor = document.createElement("span");
      cursor.textContent = "▶";
      cursor.classList.add("menu-cursor");

      const text = document.createElement("span");
      text.textContent = option;

      optionElement.appendChild(cursor);
      optionElement.appendChild(text);
      this.partyActionMenuElements.element!.appendChild(optionElement);
    });

    this.partyActionMenuElements.cursorElements =
      this.partyActionMenuElements.element.querySelectorAll(".menu-cursor");
  }

  public toggleStartMenu(isOpen: boolean) {
    if (!this.startMenu.element) return;

    if (isOpen) {
      this.startMenu.element.classList.remove("hidden");
    } else {
      this.startMenu.element.classList.add("hidden");
    }
  }

  public togglePartyActionMenu(isOpen: boolean) {
    if (!this.partyActionMenuElements.element) return;
    if (isOpen) {
      this.partyActionMenuElements.element.classList.remove("hidden");
    } else {
      this.partyActionMenuElements.element.classList.add("hidden");
    }
  }

  public toggleBagMenu(isOpen: boolean) {
    if (!this.bagMenu || !this.bagMenu.element) return;

    if (isOpen) {
      this.bagMenu.element.classList.remove("hidden");
    } else {
      this.bagMenu.element.classList.add("hidden");
    }
  }

  public togglePartyMenu(isOpen: boolean) {
    if (!this.partyMenu || !this.partyMenu.element) return;

    if (isOpen) {
      this.partyMenu.element.classList.remove("hidden");
    } else {
      this.partyMenu.element.classList.add("hidden");
    }
  }

  public updateStartMenuCursor(positionIndex: number) {
    this.startMenu.cursorElements?.forEach((el) =>
      el.classList.remove("active"),
    );

    if (
      this.startMenu.cursorElements &&
      this.startMenu.cursorElements[positionIndex]
    ) {
      this.startMenu.cursorElements[positionIndex].classList.add("active");
    }
  }

  public updatePartyActionMenuCursor(positionIndex: number) {
    this.partyActionMenuElements.cursorElements?.forEach((el) => el.classList.remove("active"));
    if (this.partyActionMenuElements.cursorElements?.[positionIndex]) {
      this.partyActionMenuElements.cursorElements[positionIndex].classList.add("active");
    }
  }

  private setupBagMenu() {
    this.bagMenu = {
      element: document.getElementById("bag-menu"),
      titleElement: document.getElementById("bag-menu-title"),
      bagElement: document.getElementById("bag"),
      bagCurtainElement: document.getElementById("bag-curtain"),
      leftArrowElement: document.getElementById("bag-left-arrow"),
      rightArrowElement: document.getElementById("bag-right-arrow"),
      upArrowElement: document.getElementById("bag-up-arrow"),
      downArrowElement: document.getElementById("bag-down-arrow"),
      itemsListElement: document.getElementById("bag-items-list"),
      itemDetailsElement: document.getElementById("bag-item-details"),
      itemDetailsIconElement: document.querySelector("#bag-item-icon"),
      itemDetailsSummaryLinesElements: document.querySelectorAll(
        "#bag-item-summary span",
      ),
      cursorElements: null,
    };
  }

  public buildBagMenu(
    itemSlots: ItemSlot[],
    selectedPocket: ItemPocketEnum,
    selectedItemIndex: number,
    windowStartIndex: number,
  ) {
    if (
      !this.bagMenu ||
      !this.bagMenu.element ||
      !this.bagMenu.itemsListElement
    )
      return;

    if (!SaveManager.itemsJson) {
      console.error("Items data not loaded yet!");
      return;
    }

    const pocketNameMap: Record<ItemPocketEnum, string> = {
      [ItemPocketEnum.POCKET_POKE_BALLS]: "poke-balls",
      [ItemPocketEnum.POCKET_ITEMS]: "items",
      [ItemPocketEnum.POCKET_KEY_ITEMS]: "key-items",
      [ItemPocketEnum.POCKET_BERRY_POUCH]: "berry-pouch",
      [ItemPocketEnum.POCKET_TM_CASE]: "tm-case",
    };

    // update pocket title
    if (this.bagMenu.titleElement) {
      this.bagMenu.titleElement.classList.remove(
        ...Object.values(pocketNameMap),
        "hidden",
      );
      this.bagMenu.titleElement.classList.add(pocketNameMap[selectedPocket]);
      this.bagMenu.bagElement?.classList.remove(
        ...Object.values(pocketNameMap),
        "closed",
      );
      this.bagMenu.bagElement?.classList.add(pocketNameMap[selectedPocket]);
    }

    // items list logic
    const MAX_VISIBLE_ITEMS = 6;

    // total items + 1 for the "CANCEL" option at the end of the list
    const totalItemsCount = itemSlots.length + 1;
    const startIndex = Math.max(
      0,
      Math.min(
        windowStartIndex,
        Math.max(0, totalItemsCount - MAX_VISIBLE_ITEMS),
      ),
    );

    this.bagMenu.itemsListElement.innerHTML = "";

    // build visible items based on the current windowStartIndex and MAX_VISIBLE_ITEMS
    for (let i = 0; i < MAX_VISIBLE_ITEMS; i++) {
      const realIndex = startIndex + i;

      if (realIndex >= totalItemsCount) break;

      const itemElement = document.createElement("div");
      itemElement.classList.add("bag-item");

      const cursor = document.createElement("span");
      cursor.textContent = "▶";
      cursor.classList.add("bag-menu-cursor");
      if (realIndex === selectedItemIndex) {
        cursor.classList.add("active");
      }

      const text = document.createElement("span");
      const quantity = document.createElement("span");
      quantity.classList.add("bag-item-quantity");

      // if the realIndex is equal to itemSlots.length, it means it's the "CANCEL" option
      if (realIndex === itemSlots.length) {
        text.textContent = "CANCEL";
      } else {
        const itemSlot = itemSlots[realIndex];
        const item = SaveManager.itemsJson?.items.find(
          (i) => i.itemId === itemSlot.itemId,
        );

        if (!item) {
          console.error(
            `Item with ID ${itemSlot.itemId} not found in items data!`,
          );
          text.textContent = "???";
        } else {
          text.textContent = `${item.english}`;
          quantity.textContent =
            itemSlot.quantity > 1 ? `x ${itemSlot.quantity}` : "";
        }
      }

      itemElement.appendChild(cursor);
      itemElement.appendChild(text);
      itemElement.appendChild(quantity);
      this.bagMenu!.itemsListElement!.appendChild(itemElement);
    }

    // update item details section
    this.bagMenu.itemDetailsIconElement?.setAttribute("hidden", "true"); // hide icon by default
    this.bagMenu.itemDetailsSummaryLinesElements?.forEach(
      (el) => (el.textContent = ""),
    );

    if (selectedItemIndex === itemSlots.length) {
      if (this.bagMenu.itemDetailsIconElement) {
        this.bagMenu.itemDetailsIconElement.style.backgroundPosition =
          itemIconsTable["ITEM_CANCEL"];
        this.bagMenu.itemDetailsIconElement.removeAttribute("hidden");
      }

      if (this.bagMenu.itemDetailsSummaryLinesElements) {
        this.bagMenu.itemDetailsSummaryLinesElements[0].textContent =
          "Close the BAG.";
      }
    } else {
      const selectedItem = SaveManager.itemsJson?.items.find(
        (i) => i.itemId === itemSlots[selectedItemIndex]?.itemId,
      );

      if (selectedItem) {
        if (this.bagMenu.itemDetailsIconElement) {
          this.bagMenu.itemDetailsIconElement.style.backgroundPosition =
            itemIconsTable?.[selectedItem.itemId] ||
            itemIconsTable["ITEM_NONE"];
          this.bagMenu.itemDetailsIconElement.removeAttribute("hidden"); // show icon if item exists
        }

        if (this.bagMenu.itemDetailsSummaryLinesElements) {
          const summaryLines = selectedItem.description_english
            .replaceAll("\\n", "\n")
            .split("\n");
          this.bagMenu.itemDetailsSummaryLinesElements[0].textContent =
            summaryLines[0] || "";
          this.bagMenu.itemDetailsSummaryLinesElements[1].textContent =
            summaryLines[1] || "";
          this.bagMenu.itemDetailsSummaryLinesElements[2].textContent =
            summaryLines[2] || "";
        }
      }
    }

    // arrow visibility logic
    if (this.bagMenu.upArrowElement && this.bagMenu.downArrowElement) {
      this.bagMenu.upArrowElement.style.visibility =
        startIndex > 0 ? "visible" : "hidden";
      this.bagMenu.downArrowElement.style.visibility =
        startIndex + MAX_VISIBLE_ITEMS < totalItemsCount ? "visible" : "hidden";
    }

    if (this.bagMenu.leftArrowElement && this.bagMenu.rightArrowElement) {
      const currentPocketIndex = POCKET_ORDER.indexOf(selectedPocket);

      this.bagMenu.leftArrowElement.style.visibility =
        currentPocketIndex > 0 ? "visible" : "hidden";
      this.bagMenu.rightArrowElement.style.visibility =
        currentPocketIndex < POCKET_ORDER.length - 1 ? "visible" : "hidden";
    }
  }

  public clearBagMenuData() {
    if (!this.bagMenu) return;

    if (this.bagMenu.titleElement)
      this.bagMenu.titleElement.className = "hidden";
    if (this.bagMenu.itemsListElement)
      this.bagMenu.itemsListElement.innerHTML = "";
    if (this.bagMenu.itemDetailsIconElement) {
      this.bagMenu.itemDetailsIconElement.style.backgroundPosition = "";
      this.bagMenu.itemDetailsIconElement.setAttribute("hidden", "true");
    }
    if (this.bagMenu.itemDetailsSummaryLinesElements) {
      this.bagMenu.itemDetailsSummaryLinesElements.forEach(
        (el) => (el.textContent = ""),
      );
    }
    if (this.bagMenu.upArrowElement)
      this.bagMenu.upArrowElement.style.visibility = "hidden";
    if (this.bagMenu.downArrowElement)
      this.bagMenu.downArrowElement.style.visibility = "hidden";
    if (this.bagMenu.leftArrowElement)
      this.bagMenu.leftArrowElement.style.visibility = "hidden";
    if (this.bagMenu.rightArrowElement)
      this.bagMenu.rightArrowElement.style.visibility = "hidden";
  }

  public async playSwitchBagPocketAnimation(
    targetPocket: ItemPocketEnum,
    onComplete: () => void,
  ): Promise<void> {
    if (
      !this.bagMenu ||
      !this.bagMenu.element ||
      !this.bagMenu.bagCurtainElement ||
      !this.bagMenu.bagElement
    )
      return;

    const targetPocketClassMap: Record<ItemPocketEnum, string> = {
      [ItemPocketEnum.POCKET_POKE_BALLS]: "poke-balls",
      [ItemPocketEnum.POCKET_ITEMS]: "items",
      [ItemPocketEnum.POCKET_KEY_ITEMS]: "key-items",
      [ItemPocketEnum.POCKET_BERRY_POUCH]: "berry-pouch",
      [ItemPocketEnum.POCKET_TM_CASE]: "tm-case",
    };

    const targetPocketClass = targetPocketClassMap[targetPocket];
    const curtain = this.bagMenu.bagCurtainElement;
    const bag = this.bagMenu.bagElement;

    this.clearBagMenuData();

    bag.style.transition = "none";
    bag.classList.remove("items", "key-items", "poke-balls");
    bag.classList.add("closed", "bag-up");

    curtain.style.transition = "none";
    curtain.classList.add("closed");

    void curtain.offsetWidth; // force reflow to apply the initial styles before starting the animation

    bag.style.transition = "transform 83ms linear";
    curtain.style.transition = "height 200ms linear";

    bag.classList.remove("bag-up");
    curtain.classList.remove("closed");

    await this.waitFrames(5); // wait for the first part of the animation to finish

    bag.classList.remove("closed");
    bag.classList.add(targetPocketClass);

    await this.waitFrames(7); // wait for the second part of the animation to finish

    await this.waitFrames(11); // add small delay to look similar to the original game

    onComplete();
  }

  private waitFrames(frames: number): Promise<void> {
    const msPerFrame = 1000 / 60; // gba runs at ~ 60fps
    return new Promise((resolve) => setTimeout(resolve, frames * msPerFrame));
  }

  public async playBagOpenAnimation(): Promise<void> {
    await this.playSlideOpenAnimation(() => {
      this.toggleBagMenu(true);
    });
  }

  public async playPartyOpenAnimation(): Promise<void> {
    await this.playFadeAnimation(() => {
      this.togglePartyMenu(true);
    });
  }

  private async playSlideOpenAnimation(action: () => void): Promise<void> {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;

    transitionElement.style.transition = `opacity ${(10 * 1000) / 60}ms steps(10, end)`;
    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.opacity = "1";

    await this.waitFrames(10); // wait for the animation to finish

    action();

    await this.waitFrames(18);

    transitionElement.style.transition = `transform ${(10 * 1000) / 60}ms steps(10, end), opacity ${(16 * 1000) / 60}ms steps(16, end)`;
    transitionElement.style.transform = "translateY(-100%)";

    await this.waitFrames(16); // wait for the animation to finish
  }

  public async playBagCloseAnimation(): Promise<void> {
    await this.playSlideCloseAnimation(() => {
      this.toggleBagMenu(false);
    });
  }

  public async playPartyCloseAnimation(): Promise<void> {
    await this.playFadeAnimation(() => {
      this.togglePartyMenu(false);
    });
  }

  private async playSlideCloseAnimation(action: () => void): Promise<void> {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;

    transitionElement.style.transition = `transform ${(10 * 1000) / 60}ms steps(10, end), opacity ${(16 * 1000) / 60}ms steps(16, end)`;
    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.opacity = "1";

    await this.waitFrames(16); // wait for the animation to finish

    action();

    await this.waitFrames(18);

    transitionElement.style.transition = `opacity ${(10 * 1000) / 60}ms steps(10, end)`;
    transitionElement.style.opacity = "0";

    await this.waitFrames(10); // wait for the animation to finish
  }

  private async playFadeAnimation(action: () => void): Promise<void> {
    const transitionElement = document.getElementById("screen-transition");
    if (!transitionElement) return;

    transitionElement.style.transform = "translateY(0)";
    transitionElement.style.transition = `opacity ${(10 * 1000) / 60}ms steps(10, end)`;
    transitionElement.style.opacity = "1";

    await this.waitFrames(10); // wait for the animation to finish

    action();
    await this.waitFrames(5);
    transitionElement.style.opacity = "0";

    await this.waitFrames(10); // wait for the animation to finish
  }

  public async playBagWobbleAnimation(): Promise<void> {
    if (!this.bagMenu || !this.bagMenu.bagElement) return;

    const bag = this.bagMenu.bagElement;

    bag.classList.remove("bag-wobbling");

    void bag.offsetWidth;

    bag.classList.add("bag-wobbling");
  }

  private setupPartyMenu() {
    this.partyMenu = {
      element: document.getElementById("party-menu"),
      slots: document.querySelectorAll(
        "#party-menu .slot, #party-menu .main-slot",
      ),
      cancel: document.querySelector("#party-menu .cancel"),
    };
  }

  public buildPartyMenu(party: PartyPokemon[], currentIndex: number) {
    if (!this.partyMenu || !this.partyMenu.slots || !this.partyMenu.cancel)
      return;

    for (let i = 0; i < 6; i++) {
      // 6 slots for party
      const slotElement = this.partyMenu.slots[i];
      const pkmn = party[i];

      if (!pkmn) {
        slotElement.classList.add("empty");
        continue;
      }

      let icon = slotElement.querySelector(".icon") as HTMLElement;
      if (!icon) {
        slotElement.innerHTML = `
          <div class="icon"></div>
          <div class="item"></div>
          <span class="nickname"></span>
          <span class="level"></span>
          <div class="gender"></div>
          <span class="currentHP"></span>
          <span class="maxHP"></span>
          <div class="health"></div>
        `;
        icon = slotElement.querySelector(".icon") as HTMLElement;
      }

      const speciesName = pkmn.speciesId.replace("SPECIES_", "").toLowerCase();
      icon.style.backgroundImage = `url('./graphics/pokemon/${speciesName}/icon.png')`;

      slotElement.querySelector(".nickname")!.textContent = pkmn.nickname;
      slotElement.querySelector(".level")!.textContent = pkmn.level.toString();
      slotElement.querySelector(".currentHP")!.textContent =
        pkmn.currentHP.toString();
      slotElement.querySelector(".maxHP")!.textContent =
        pkmn.stats.hp.toString();

      const genderEl = slotElement.querySelector(".gender") as HTMLElement;
      genderEl.className = `gender ${pkmn.gender === "male" ? "gender-male" : "gender-female"}`;

      if (currentIndex === i) {
        slotElement.classList.add("current");
      } else {
        slotElement.classList.remove("current");
      }
      slotElement.classList.remove("empty");
    }

    // Handle the "CANCEL" option at the end of the party menu
    if (currentIndex === party.length) {
      this.partyMenu.cancel.classList.add("active");
    } else {
      this.partyMenu.cancel.classList.remove("active");
    }
  }
}
