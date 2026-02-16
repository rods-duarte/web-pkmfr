export class Physics {
    private static BEHAVIORS = [
        0x01, // parede generica
        0x10, // agua (surfável)
        0x30,0x31,0x32,0x33, // bloqueios
        0x58,0x59 // bloqueios de pulo
        //TODO ver o que mais tem
    ]

    static isTileSolid(behavior: number): boolean {
        return this.BEHAVIORS.includes(behavior);
    }
}