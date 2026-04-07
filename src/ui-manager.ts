export class UIManager {
    private mapSignpostElement: HTMLElement;
    private mapSignpostTextElement: HTMLElement;
    private mapSignpostTimeout: number | null = null;
    private startMenuElement: HTMLElement | null = null;
    private cursorElements: NodeListOf<HTMLElement> | null = null;
    private readonly ANIMATION_DURATION_MS = 200;

    constructor() {
        this.mapSignpostElement = document.getElementById("map-signpost")!;
        this.mapSignpostTextElement = this.mapSignpostElement.querySelector("span")!;

        this.startMenuElement = document.getElementById("start-menu");
    }

    public buildStartMenu(options: string[]) {
        if (!this.startMenuElement) return;

        this.startMenuElement.innerHTML = "";

        options.forEach(option => {
            const optionElement = document.createElement("div");
            optionElement.classList.add("start-menu-option");
            
            const cursor = document.createElement("span");
            cursor.textContent = "▶"; // in unicode
            cursor.classList.add("start-menu-cursor");
            
            const text = document.createElement("span");
            text.textContent = option;
            
            optionElement.appendChild(cursor);
            optionElement.appendChild(text);
            this.startMenuElement!.appendChild(optionElement);
        })

        this.cursorElements = this.startMenuElement.querySelectorAll(".start-menu-cursor");
    }

    public async showMapSignpost(text: string) {     
        if (this.mapSignpostTimeout) {
            window.clearTimeout(this.mapSignpostTimeout);
            this.mapSignpostTimeout = null;
        }

        if (!this.mapSignpostElement.classList.contains("hidden")) {
            this.mapSignpostElement.classList.add("hidden");
            await new Promise(resolve => setTimeout(resolve, this.ANIMATION_DURATION_MS));
        }

        this.mapSignpostTextElement.textContent = text;
        
        void this.mapSignpostElement.offsetWidth;
        
        this.mapSignpostElement.classList.remove("hidden");

        this.mapSignpostTimeout = window.setTimeout(() => {
            this.mapSignpostElement.classList.add("hidden");
            this.mapSignpostTimeout = null;
        }, 2500);
    }

    public toggleStartMenu(isOpen: boolean) {
        if (!this.startMenuElement) return;

        if (isOpen) {
            this.startMenuElement.classList.remove("hidden");
        } else {
            this.startMenuElement.classList.add("hidden");
        }
    }

    public updateStartMenuCursor(positionIndex: number) {
        this.cursorElements?.forEach(el => el.classList.remove("active"));

        if (this.cursorElements && this.cursorElements[positionIndex]) {
            this.cursorElements[positionIndex].classList.add("active");
        }
    }
}