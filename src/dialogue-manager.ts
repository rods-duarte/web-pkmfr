import { GameAction, InputHandler } from "./input";

export type DialogueType = "speech" | "signpost";

export class DialogueManager {
  private uiContainer: HTMLElement;
  private backgroundElement: HTMLElement;
  private line1Element: HTMLElement;
  private line2Element: HTMLElement;
  private arrowElement: HTMLElement;
  private input: InputHandler;
  public dialogueType: DialogueType = "speech";

  private pages: string[] = [];
  private currentPageIndex: number = 0;
  private currentCharIndex: number = 0;

  public isActive: boolean = false;
  private isTyping: boolean = false;

  private timeAccumulator: number = 0;
  private normalTypingSpeedMs: number = 60; // velocidade de cada letra
  private fastTypingSpeedMs: number = 30; // velocidade ao acelerar

  private onCompleteCallback: (() => void) | null = null;

  constructor(input: InputHandler) {
    this.input = input;
    this.uiContainer = document.getElementById("dialogue-ui")!;
    this.backgroundElement = document.getElementById("dialogue-box")!;
    this.line1Element = document.getElementById("line-1")!;
    this.line2Element = document.getElementById("line-2")!;
    this.arrowElement = document.getElementById("dialogue-arrow")!;
  }

  public startDialogue(pages: string[], type: DialogueType, onComplete?: () => void) {
    if (this.isActive) return;

    this.setType(type);
    this.pages = pages;
    this.currentPageIndex = 0;
    this.onCompleteCallback = onComplete || null;
    this.isActive = true;

    this.uiContainer.style.display = "flex";
    this.arrowElement.style.display = "none";

    this.typeCurrentPage();
  }

  public setTextColor(color: string) {
    this.line1Element.style.color = color;
    this.line2Element.style.color = color;
  }

  public async startDialogueAsync(pages: string[], type: DialogueType): Promise<void> {
    return new Promise((resolve) => {
      this.startDialogue(pages, type, resolve);
    })
  }

  public abortDialogue() {
    if (!this.isActive) return;

    this.isActive = false;
    this.isTyping = false;
    this.uiContainer.style.display = "none";
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";

    // Resolve a Promise pendente para o script poder continuar
    if (this.onCompleteCallback) {
        this.onCompleteCallback();
        this.onCompleteCallback = null;
    }
  }

  private setType(type: DialogueType) {
    this.dialogueType = type;
    if (type === "speech") {
      this.backgroundElement.classList.remove("signpost-box");
      this.backgroundElement.classList.add("speech-box");
    } else {
      this.backgroundElement.classList.remove("speech-box");
      this.backgroundElement.classList.add("signpost-box");
    }
  }

  private typeCurrentPage() {
    this.isTyping = true;
    this.currentCharIndex = 0;
    this.timeAccumulator = 0;
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";
    this.arrowElement.style.display = "none";
  }

  private finishTyping() {
    this.isTyping = false;
    const fullText = this.pages[this.currentPageIndex];
    const lines = fullText.split('\n');
    this.line1Element.textContent = lines[0] || "";
    this.line2Element.textContent = lines[1] || "";

    if (lines.length > 1) {
        this.line2Element.appendChild(this.arrowElement);
    } else {
        this.line1Element.appendChild(this.arrowElement);
    }

    if (this.currentPageIndex !== this.pages.length - 1) {
      this.arrowElement.style.display = "block";
    }
  }

//   public goToNextPage(actionPressed: boolean) {
//     if (!this.isActive || !actionPressed) return;

//     if (this.isTyping) {
//       // speed up typing speed
//       this.typingSpeedMs = 5; // adjust this value as needed
//     } else {
//       this.currentPageIndex++;
//       if (this.currentPageIndex < this.pages.length) {
//         this.typeCurrentPage();
//       } else {
//         this.endDialogue();
//       }
//     }
//   }

  private endDialogue() {
    this.isActive = false;
    this.uiContainer.style.display = "none";
    this.line1Element.textContent = "";
    this.line2Element.textContent = "";
    this.arrowElement.style.display = "none";

    if (this.onCompleteCallback) {
      this.onCompleteCallback();
    }
  }

  public update(delta: number) {
    if (!this.isActive) return;

    if (!this.isTyping) {
      const advancePressed = this.input.isActionJustPressed(GameAction.A);

      if (advancePressed) {
        this.currentPageIndex++;
        if (this.currentPageIndex < this.pages.length) {
          this.typeCurrentPage();
        } else {
          this.endDialogue();
        }
      }
      return;
    }

    const isHoldingAdvance = this.input.isActionHeld(GameAction.B) || this.input.isActionHeld(GameAction.A);
    const currentSpeed = isHoldingAdvance ? this.fastTypingSpeedMs : this.normalTypingSpeedMs;

    this.timeAccumulator += delta;

    let charsToAdd = 0;
    while (this.timeAccumulator >= currentSpeed) {
        this.timeAccumulator -= currentSpeed;
        charsToAdd++;
    }

    if (charsToAdd > 0) {
        const fullText = this.pages[this.currentPageIndex];
        this.currentCharIndex += charsToAdd;

        if (this.currentCharIndex > fullText.length) {
            this.currentCharIndex = fullText.length;
        }

        const visibleText = fullText.substring(0, this.currentCharIndex);
        const lines = visibleText.split('\n');
        
        this.line1Element.textContent = lines[0] || "";
        this.line2Element.textContent = lines[1] || "";

        if (this.currentCharIndex >= fullText.length) {
            this.finishTyping();
            this.input.clearJustPressed(); 
        }
    }
  }
}
