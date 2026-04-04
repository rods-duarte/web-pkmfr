export class UIManager {
    private mapSignpostElement: HTMLElement;
    private mapSignpostTextElement: HTMLElement;
    private mapSignpostTimeout: number | null = null;
    private readonly ANIMATION_DURATION_MS = 200;

    constructor() {
        this.mapSignpostElement = document.getElementById("map-signpost")!;
        this.mapSignpostTextElement = this.mapSignpostElement.querySelector("span")!;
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
}