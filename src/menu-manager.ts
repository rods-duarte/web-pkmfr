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

  public update(delta: number) {
    if (!this.isOpen) return;

    const activeMenu = this.menuStack[this.menuStack.length - 1];
    activeMenu.update(delta);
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

  private repeatTimer = 0;
  private readonly INITIAL_DELAY = 400;
  private readonly REPEAT_RATE = 100;
  private lastAction: GameAction | null = null;

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
  ) {
    this.currentPocket = saveManager.uiState.bag.lastPocket;
    this.currentPocketIndex = POCKET_ORDER.indexOf(this.currentPocket);
    this.cursorIndex = saveManager.uiState.bag.lastIndices[this.currentPocket];
    this.windowStartIndex =
      saveManager.uiState.bag.lastWindowStarts[this.currentPocket];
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

  public async update(delta: number) {
    if (this.isAnimating) return;

    if (this.inputHandler.isActionJustPressed(GameAction.B)) {
      this.isAnimating = true;
      this.audioManager.playSFX("cursor_move");
      await this.uiManager.playBagCloseAnimation();
      this.menuManager.pop();
      return;
    }

    const currentItems = this.saveManager.bag[this.currentPocket] || [];

    let cursorMoved = false;

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      cursorMoved = this.moveCursorDown(currentItems);
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = GameAction.DOWN;
    } else if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      cursorMoved = this.moveCursorUp(currentItems);
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = GameAction.UP;
    } else if (this.inputHandler.isActionJustPressed(GameAction.LEFT)) {
      await this.switchPocket("left");
      this.lastAction = null;
    } else if (this.inputHandler.isActionJustPressed(GameAction.RIGHT)) {
      await this.switchPocket("right");
      this.lastAction = null;
    } else if (
      this.lastAction &&
      this.inputHandler.isActionHeld(this.lastAction)
    ) {
      this.repeatTimer -= delta;

      if (this.repeatTimer <= 0) {
        if (this.lastAction === GameAction.DOWN) {
          cursorMoved = this.moveCursorDown(currentItems);
        }
        if (this.lastAction === GameAction.UP) {
          cursorMoved = this.moveCursorUp(currentItems);
        }
        this.repeatTimer = this.REPEAT_RATE;
      }
    } else {
      this.lastAction = null;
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

    if (cursorMoved) {
      this.saveManager.uiState.bag.lastIndices[this.currentPocket] =
        this.cursorIndex;
      this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] =
        this.windowStartIndex;
      this.audioManager.playSFX("bag_cursor");
      this.updateItems();
      this.uiManager.playBagWobbleAnimation();
    }
  }

  private moveCursorDown(currentItems: any[]): boolean {
    const maxIndex = currentItems.length;
    const maxWindowIndex = Math.max(
      0,
      currentItems.length + 1 - this.MAX_VISIBLE_ITEMS,
    );

    if (this.cursorIndex < maxIndex) {
      this.cursorIndex++;
      const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;

      if (
        relativeCursorIndex >= this.SCROLL_DOWN_THRESHOLD &&
        this.windowStartIndex < maxWindowIndex
      ) {
        this.windowStartIndex++;
      }
      return true;
    }
    return false;
  }

  private moveCursorUp(currentItems: any[]): boolean {
    if (this.cursorIndex > 0) {
      this.cursorIndex--;
      const relativeCursorIndex = this.cursorIndex - this.windowStartIndex;

      if (
        relativeCursorIndex < this.SCROLL_UP_THRESHOLD &&
        this.windowStartIndex > 0
      ) {
        this.windowStartIndex--;
      }
      return true;
    }
    return false;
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
    this.windowStartIndex =
      this.saveManager.uiState.bag.lastWindowStarts[this.currentPocket] || 0;

    this.cursorIndex =
      this.saveManager.uiState.bag.lastIndices[this.currentPocket] || 0;

    this.audioManager.playSFX("bag_pocket");
    await this.uiManager.playSwitchBagPocketAnimation(
      this.currentPocket,
      () => {
        this.updateItems();
        this.isAnimating = false;
      },
    );
  }

  private updateItems() {
    const itemsToDisplay = this.saveManager.bag[this.currentPocket] || [];
    this.uiManager.buildBagMenu(
      itemsToDisplay,
      this.currentPocket,
      this.cursorIndex,
      this.windowStartIndex,
    );
  }
}

export class PartyMenu implements IMenuState {
  private cursorIndex = 0;
  private isAnimating = false;
  private audioManager: AudioManager = AudioManager.getInstance();

  private repeatTimer = 0;
  private readonly INITIAL_DELAY = 400;
  private readonly REPEAT_RATE = 100;
  private lastAction: GameAction | null = null;
  private lastRightSideIndex = 1;

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
  ) {}

  public async open() {
    this.isAnimating = true;
    this.updateParty();
    await this.uiManager.playPartyOpenAnimation();
    this.isAnimating = false;
  }

  public close() {
    this.uiManager.togglePartyMenu(false);
  }

  public async update(delta: number) {
    if (this.isAnimating) return;

    let cursorMoved = false;
    const partySize = this.saveManager.pokemonParty.length;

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

      this.menuManager.push(new PartyActionMenu(this.menuManager, this.inputHandler, this.uiManager, this.saveManager, this.cursorIndex))
    }

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      cursorMoved = this.moveCursorDown();
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = GameAction.DOWN;
    } else if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      cursorMoved = this.moveCursorUp();
      this.repeatTimer = this.INITIAL_DELAY;
      this.lastAction = GameAction.UP;
    } else if (this.inputHandler.isActionJustPressed(GameAction.LEFT)) {
      cursorMoved = this.moveCursorLeft();
      this.lastAction = null;
    } else if (this.inputHandler.isActionJustPressed(GameAction.RIGHT)) {
      cursorMoved = this.moveCursorRight();
      this.lastAction = null;
    } else if (
      this.lastAction &&
      this.inputHandler.isActionHeld(this.lastAction)
    ) {
      this.repeatTimer -= delta;

      if (this.repeatTimer <= 0) {
        if (this.lastAction === GameAction.DOWN)
          cursorMoved = this.moveCursorDown();
        if (this.lastAction === GameAction.UP)
          cursorMoved = this.moveCursorUp();
        this.repeatTimer = this.REPEAT_RATE;
      }
    } else {
      this.lastAction = null;
    }

    if (cursorMoved) {

      if (this.cursorIndex >= 1 && this.cursorIndex <= partySize) {
        this.lastRightSideIndex = this.cursorIndex;
      }

      this.audioManager.playSFX("cursor_move");
      this.updateParty();
    }
  }

  private updateParty() {
    const party = this.saveManager.pokemonParty;
    this.uiManager.buildPartyMenu(party, this.cursorIndex);
  }

  private moveCursorDown(): boolean {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex < party.length) {
      this.cursorIndex++;
    } else {
      this.cursorIndex = 0; // wrap around to the top
    }
    return true;
  }

  private moveCursorUp(): boolean {
    const party = this.saveManager.pokemonParty;
    if (this.cursorIndex > 0) {
      this.cursorIndex--;
    } else {
      this.cursorIndex = party.length; // wrap around to the bottom (Exit option)
    }
    return true;
  }

  private moveCursorLeft(): boolean {
    const party = this.saveManager.pokemonParty;
    // only moves to the left if the cursor is on the right side (1,2,3,4,5)
    if (this.cursorIndex >= 1 && this.cursorIndex < party.length) {
      this.cursorIndex = 0; // Move to the first slot
      return true;
    }
    return false;
  }

  private moveCursorRight(): boolean {
    const party = this.saveManager.pokemonParty;
    // only moves to the right if the cursor is on the left side (0)
    if (this.cursorIndex === 0 && party.length > 0) {
      this.cursorIndex = this.lastRightSideIndex; // Move to the last right side index
      return true;
    }
    return false;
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
      this.audioManager.playSFX("cursor_move");
      this.menuManager.closeAll();
    }

    if (moved) {
      this.audioManager.playSFX("cursor_move");
      this.uiManager.updateStartMenuCursor(this.cursorIndex);
    }
  }

  private selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    console.log("🚀 ~ StartMenu ~ selectCurrentOption ~ selected:", selected);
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
          this.saveManager,
        ),
      );
    }
  }
}

export class PartyActionMenu implements IMenuState {
  private cursorIndex = 0;
  public readonly options = ["SUMMARY", "SWITCH", "ITEM", "CANCEL"];
  private audioManager: AudioManager = AudioManager.getInstance();

  constructor(
    private menuManager: MenuManager,
    private inputHandler: InputHandler,
    private uiManager: UIManager,
    private saveManager: SaveManager,
    private selectedPokemonIndex: number // Guarda em qual Pokémon apertamos A
  ) {
    this.uiManager.buildPartyActionMenu(this.options);
  }

  public open() {
    this.cursorIndex = 0;
    this.audioManager.playSFX("cursor_move");
    this.uiManager.togglePartyActionMenu(true);
    this.uiManager.updatePartyActionMenuCursor(this.cursorIndex);
  }

  public close() {
    this.uiManager.togglePartyActionMenu(false);
  }

  public update(delta: number) {
    let moved = false;

    if (this.inputHandler.isActionJustPressed(GameAction.DOWN)) {
      this.cursorIndex = (this.cursorIndex + 1) % this.options.length;
      moved = true;
    }

    if (this.inputHandler.isActionJustPressed(GameAction.UP)) {
      this.cursorIndex = (this.cursorIndex - 1 + this.options.length) % this.options.length;
      moved = true;
    }

    if (this.inputHandler.isActionJustPressed(GameAction.A)) {
      this.selectCurrentOption();
    }

    // Apertar B cancela e fecha só a caixinha
    if (this.inputHandler.isActionJustPressed(GameAction.B)) {
      this.audioManager.playSFX("cursor_move");
      this.menuManager.pop();
    }

    if (moved) {
      this.audioManager.playSFX("cursor_move");
      this.uiManager.updatePartyActionMenuCursor(this.cursorIndex);
    }
  }

  private selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    this.audioManager.playSFX("cursor_move");

    if (selected === "CANCEL") {
      this.menuManager.pop();
    } else if (selected === "SUMMARY") {
      console.log(`Abrindo Summary do Pokémon no slot ${this.selectedPokemonIndex}`);
      // this.menuManager.push(new SummaryMenu(...));
    }
    // Lógica futura de SWITCH e ITEM aqui
  }
}
