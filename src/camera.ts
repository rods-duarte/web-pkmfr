export class Camera {
    x: number = 0;
    y: number = 0;
    readonly width: number;
    readonly height: number;
    private mapWidth: number = 0;
    private mapHeight: number = 0;

    constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
    }

    public setMapSize(mapWidth: number, mapHeight: number) {
        this.mapWidth = mapWidth;
        this.mapHeight = mapHeight;
    }

    public follow(targetX: number, targetY: number) {
        let desiredX = targetX - this.width / 2;
        let desiredY = targetY - this.height / 2;

        this.x = Math.max(0, Math.min(desiredX, this.mapWidth - this.width));
        this.y = Math.max(0, Math.min(desiredY, this.mapHeight - this.height));

        this.x = Math.floor(this.x);
        this.y = Math.floor(this.y);
    }

    public isVisible(objX: number, objY: number, objWidth: number, objHeight: number): boolean {
        return (
            objX + objWidth > this.x &&
            objX < this.x + this.width &&
            objY + objHeight > this.y &&
            objY < this.y + this.height
        )
    }
}