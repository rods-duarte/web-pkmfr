export interface IMenuState {
    open(): void;
    close(): void;
    update(delta: number): void;
}