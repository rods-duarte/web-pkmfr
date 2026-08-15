import { AudioManager } from "./audio-manager";
import { GameAction, InputHandler } from "./input";
import { UIManager } from "./ui-manager";
import { IMenuState, ItemPocketEnum } from "../types";
import { SaveManager } from "./save-manager";
import { POCKET_ORDER } from "./constants";
export class MenuManager {
  private menuStack: IMenuState[] = [];

  public get isOpen() {
    return this.menuStack.length > 0;
  }

  public push(menu: IMenuState) {
    this.menuStack.push(menu);
    menu.open();
  }

  public pop() {
    const menu = this.menuStack.pop();
    if (menu) {
      menu.close();
    }
  }

  public closeAll() {
    while (this.menuStack.length > 0) {
      this.pop();
    }
  }

  public update() {
    if (!this.isOpen) return;

    const activeMenu = this.menuStack[this.menuStack.length - 1];
    activeMenu.update();
  }
}

export class BagMenu implements IMenuState {
  private currentPocket: ItemPocketEnum = ItemPocketEnum.POCKET_ITEMS;
  private currentPocketIndex = 0;
  private cursorIndex = 0;
  private windowStartIndex = 0;
  private isAnimating = false;
  private readonly MAX_VISIBLE_ITEMS = 6;
  private readonly SCROLL_UP_THRESHOLD = 2;
  private readonly SCROLL_DOWN_THRESHOLD = 3;
  private audioManager: AudioManager = AudioManager.getInstance();

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
  ) {
    this.currentPocket = saveManager.uiState.bag.lastPocket;
    this.currentPocketIndex = POCKET_ORDER.indexOf(this.currentPocket);
    this.cursorIndex = saveManager.uiState.bag.lastIndices[this.currentPocket];
    this.windowStartIndex = saveManager.uiState.bag.lastWindowStarts[this.currentPocket];
  }

  public async open() {
    this.isAnimating = true;
    this.updateItems();
    await this.uiManager.playBagOpenAnimation();
    this.isAnimating = false;
  }

  public close() {
    this.uiManager.toggleBagMenu(false);
  }

  public async update() {
    if (this.isAnimating) return;

    if (this.inputHandler.isActionJustPressed(GameAction.B)) {
      this.isAnimating = true;
      this.audioManager.playSFX("cursor_move"); 
      await this.uiManager.playBagCloseAnimation();
      this.menuManager.pop();
      return;
    }

    const currentItems = this.saveManager.bag[this.currentPocket] || [];

    const maxIndex = currentItems.length;
    const maxWindowIndex = Math.max(0, (currentItems.length + 1) - this.MAX_VISIBLE_ITEMS);
    let cursorMoved = false;

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      if (this.cursorIndex < maxIndex) {
        this.cursorIndex++;
        
        const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;

        if (relativeCursorIndex >= this.SCROLL_DOWN_THRESHOLD && this.windowStartIndex < maxWindowIndex) {
          this.windowStartIndex++;
        }

        cursorMoved = true;
      }
    } else if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      if (this.cursorIndex > 0) {
        this.cursorIndex--;

        const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;
        
        if (relativeCursorIndex < this.SCROLL_UP_THRESHOLD && this.windowStartIndex > 0) {
          this.windowStartIndex--;
        }
        cursorMoved = true;
      }
    }

    if (this.inputHandler.isActionJustPressed(GameAction.A)) {
       if (this.cursorIndex === currentItems.length) {
        this.isAnimating = true;
        this.audioManager.playSFX("cursor_move"); 
        await this.uiManager.playBagCloseAnimation();
        this.menuManager.pop(); // "Exit" option
        return;
       }
    }
    
    if (this.inputHandler.isActionJustPressed(GameAction.LEFT)) {
      await this.switchPocket("left");
    }

    if (this.inputHandler.isActionJustPressed(GameAction.RIGHT)) {
      await this.switchPocket("right");
    }

    if (cursorMoved) {
      this.saveManager.uiState.bag.lastIndices[this.currentPocket] = this.cursorIndex;
      this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] = this.windowStartIndex;
      this.audioManager.playSFX("bag_cursor");
      this.updateItems();
      this.uiManager.playBagWobbleAnimation();
    }
  }

  private async switchPocket(direction: "left" | "right") {
    if (direction === "left" && this.currentPocketIndex > 0) {
      this.currentPocketIndex--;
    } else if (
      direction === "right" &&
      this.currentPocketIndex < POCKET_ORDER.length - 1
    ) {
      this.currentPocketIndex++;
    } else {
      return; // can't move in that direction
    }

    this.isAnimating = true;
    this.currentPocket = POCKET_ORDER[this.currentPocketIndex];
    this.saveManager.uiState.bag.lastPocket = this.currentPocket;
    this.windowStartIndex = this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] || 0;

    this.cursorIndex = this.saveManager.uiState.bag.lastIndices[this.currentPocket] || 0;

    this.audioManager.playSFX("bag_pocket");
    await this.uiManager.playSwitchBagPocketAnimation(this.currentPocket, () => {
      this.updateItems();
      this.isAnimating = false;
    });
  }

  private updateItems() {
    const itemsToDisplay = this.saveManager.bag[this.currentPocket] || [];
    this.uiManager.buildBagMenu(
      itemsToDisplay,
      this.currentPocket,
      this.cursorIndex,
      this.windowStartIndex
    );
  }
}

export class PartyMenu implements IMenuState {
  private cursorIndex = 0;
  private isAnimating = false;
  private audioManager: AudioManager = AudioManager.getInstance();

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
  ) {
  }

  public async open() {
    this.isAnimating = true;
    this.updateParty();
    await this.uiManager.playPartyOpenAnimation();
    this.isAnimating = false;
  }

  public close() {
    this.uiManager.togglePartyMenu(false);
  }

  public async update() {
    if (this.isAnimating) return;

    let cursorMoved = false;

    if (this.inputHandler.isActionJustPressed(GameAction.B)) {
      this.isAnimating = true;
      this.audioManager.playSFX("cursor_move"); 
      await this.uiManager.playPartyCloseAnimation();
      this.menuManager.pop();
      return;
    }

    if (this.inputHandler.isActionJustPressed(GameAction.A)) {
      // "Exit" option
      if (this.cursorIndex === this.saveManager.pokemonParty.length) {
        this.isAnimating = true;
        this.audioManager.playSFX("cursor_move"); 
        await this.uiManager.playPartyCloseAnimation();
        this.menuManager.pop(); 
        return;
      }
    }

    const party = this.saveManager.pokemonParty;

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      cursorMoved = true;
      this.audioManager.playSFX("cursor_move"); 
      if (this.cursorIndex < party.length) { // count + 1 index for "Exit" option
        this.cursorIndex++;
      } else {
        this.cursorIndex = 0; // wrap around to the top
      }
    } else if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      cursorMoved = true;
      this.audioManager.playSFX("cursor_move"); 
      if (this.cursorIndex > 0) {
        this.cursorIndex--;
      } else {
        this.cursorIndex = party.length; // wrap around to the bottom (Exit option)
      }
    }

    if (cursorMoved) {
      this.updateParty();
    }

  }

  private updateParty() {
    const party = this.saveManager.pokemonParty;
    this.uiManager.buildPartyMenu(party, this.cursorIndex);
  }
}

export class StartMenu implements IMenuState {
  private cursorIndex = 0;
  public readonly options = [
    "POKéDEX",
    "POKéMON",
    "BAG",
    "PLAYER",
    "SAVE",
    "OPTION",
    "EXIT",
  ];
  private audioManager: AudioManager = AudioManager.getInstance();

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
  ) {
    this.uiManager.buildStartMenu(this.options);
  }

  public open() {
    this.cursorIndex = 0;
    this.audioManager.playSFX("menu_open");
    this.uiManager.toggleStartMenu(true);
    this.uiManager.updateStartMenuCursor(this.cursorIndex);
  }

  public close() {
    this.uiManager.toggleStartMenu(false);
  }

  public update() {
    let moved = false;

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      this.cursorIndex = (this.cursorIndex + 1) % this.options.length;
      moved = true;
    }

    if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      this.cursorIndex =
        (this.cursorIndex - 1 + this.options.length) % this.options.length;
      moved = true;
    }

    if (this.inputHandler.isActionJustPressed(GameAction.A)) {
      this.selectCurrentOption();
    }

    // Aperto B ou Start fecha a pilha toda e volta pro jogo
    if (
      this.inputHandler.isActionJustPressed(GameAction.B) ||
      this.inputHandler.isActionJustPressed(GameAction.START)
    ) {
      this.menuManager.closeAll();
    }

    if (moved) {
      this.audioManager.playSFX("cursor_move");
      this.uiManager.updateStartMenuCursor(this.cursorIndex);
    }
  }

  private selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    console.log("🚀 ~ StartMenu ~ selectCurrentOption ~ selected:", selected)
    this.audioManager.playSFX("cursor_move"); // ou "menu_select"

    if (selected === "EXIT") {
      this.menuManager.closeAll();
    } else if (selected === "BAG") {
      this.menuManager.push(
        new BagMenu(
          this.menuManager,
          this.inputHandler,
          this.uiManager,
          this.saveManager,
        ),
      );
    } else if (selected === "POKéMON") {
      this.menuManager.push(
        new PartyMenu(
          this.menuManager,
          this.inputHandler,
          this.uiManager,
          this.saveManager
        )
      )
    }
  }
}
