import { AudioManager } from "./audio-manager";
import { GameAction, InputHandler } from "./input";
import { UIManager } from "./ui-manager";

export class MenuManager {
  public isOpen = false;
  public cursorIndex = 0;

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

  constructor(private inputHandler: InputHandler, private uiManager: UIManager) {
    this.uiManager.buildStartMenu(this.options);
  }

  public toggle() {
    this.isOpen = !this.isOpen;
    
    if (this.isOpen) {
      this.audioManager.playSFX("menu_open");
    } else {
      this.audioManager.playSFX("cursor_move");
    }

    this.cursorIndex = 0;
    this.uiManager.toggleStartMenu(this.isOpen);
    this.uiManager.updateStartMenuCursor(this.cursorIndex);
  }

  public close() {
    this.isOpen = false;
    this.cursorIndex = 0;
    this.uiManager.toggleStartMenu(false);
    this.uiManager.updateStartMenuCursor(this.cursorIndex);
  }

  public update() {
    if (!this.isOpen) return;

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

    if (this.inputHandler.isActionJustPressed(GameAction.B) || this.inputHandler.isActionJustPressed(GameAction.START)) {
        this.close();
    }

    if (moved) {
        this.audioManager.playSFX("cursor_move");
        this.uiManager.updateStartMenuCursor(this.cursorIndex);
    }
  }

  private selectCurrentOption() {
    const selected = this.options[this.cursorIndex];
    console.log(`[MenuManager] Selected option: ${selected}`);

    this.audioManager.playSFX("cursor_move");
    if (selected === "EXIT") {
        this.close();
    }
  }
}
