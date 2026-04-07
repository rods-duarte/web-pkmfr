export class AudioManager {
  private sounds: Map<string, HTMLAudioElement> = new Map();

  constructor() {}

  public loadSound(key: string, path: string) {
    const audio = new Audio(path);
    audio.preload = "auto";
    this.sounds.set(key, audio);
    return audio;
  }

  public playSound(key: string, volume: number = 0.5) {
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
