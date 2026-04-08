export class AudioManager {
  private static _instance: AudioManager | null = null;
  private sounds: Map<string, HTMLAudioElement> = new Map();
  private currentBGM: HTMLAudioElement | null = null;
  private currentBGMKey: string | null = null;
  private bgmVolume: number = 0.3;
  private isFading: boolean = false;
  private targetBGMKey: string | null = null;
  private fadeInterval: number | null = null;

  constructor() {}

  public static getInstance(): AudioManager {
    if (!AudioManager._instance) {
      AudioManager._instance = new AudioManager();
    }
    return AudioManager._instance;
  }

  public loadSound(key: string, path: string) {
    const audio = new Audio(path);
    audio.preload = "auto";
    this.sounds.set(key, audio);
    return audio;
  }

  public playBGM(key: string, loop: boolean = true) {
    if (this.currentBGMKey === key && !this.isFading) return;

    this.stopBGM();

    if (!key) return;

    const path = `sound/BGM/${key}.mp3`;

    this.currentBGM = new Audio(path);
    this.currentBGM.loop = loop;
    this.currentBGM.volume = this.bgmVolume;

    this.currentBGM.play().catch(err => {
      console.error(`[AudioManager] Error while trying to play BGM ${key}:`, err);
    });

    this.currentBGMKey = key;
  }

  public stopBGM() {
    if (this.fadeInterval) {
      window.clearInterval(this.fadeInterval);
      this.fadeInterval = null;
    }
    this.isFading = false;

    if (this.currentBGM) {
      this.currentBGM.pause();
      this.currentBGM.currentTime = 0;
      this.currentBGM = null;
      this.currentBGMKey = null;
    }
  }

  public fadeOutBGM(durationMs: number = 2000): Promise<void> {
    return new Promise<void>(resolve => {
      if (!this.currentBGM) {
        resolve();
        return;
      }

      this.isFading = true;

      if (this.fadeInterval) {
        window.clearInterval(this.fadeInterval);
      }

      const startVolume = this.currentBGM.volume;
      const steps = 20;
      const interval = durationMs / steps;
      const volumeStep = startVolume / steps;

      this.fadeInterval = setInterval(() => {
        if (this.currentBGM && this.currentBGM.volume - volumeStep > 0) {
          this.currentBGM.volume -= volumeStep;
        }
        else {
          this.stopBGM();
          resolve();
        }
      }, interval);
    })
  }

  public switchBGM(newKey: string) {
    if (this.currentBGMKey === newKey && !this.isFading) return;

    this.targetBGMKey = newKey;

    if (this.isFading) return;

    this.fadeOutBGM().then(() => {
      if (this.targetBGMKey) {
        this.playBGM(this.targetBGMKey);
      }
    });
  }

  public playSFX(key: string, volume: number = 0.5) {
    const sound = this.sounds.get(key);
    if (!sound) {
      console.warn(`[AudioManager] Could not find the audio ${key}`);
      return;
    }

    const clone = sound.cloneNode() as HTMLAudioElement;
    clone.volume = volume;

    clone.play().catch((err) => {
      console.error(
        `[AudioManager] Error while trying to play audio ${key}:`,
        err,
      );
    });
  }

  public async preloadSFX(key: string, path: string): Promise<void> {
    return new Promise<void>((resolve) => {
      const audio = this.loadSound(key, path);

      audio.oncanplaythrough = () => {
        resolve();
      };

      audio.onerror = (err) => {
        console.warn(
          `[AudioManager] Failed to load audio ${key} at ${path}`,
          err,
        );
        resolve();
      };
    });
  }

  public async preloadAllSFX(
    sfxList: { key: string; path: string }[],
  ): Promise<void> {
    const promises = sfxList.map((sfx) => this.preloadSFX(sfx.key, sfx.path));

    await Promise.all(promises);
    console.log(
      `[AudioManager] Successfully loaded ${this.sounds.size} sound effects!`,
    );
  }
}
