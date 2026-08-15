import { Game } from './game';

async function main() {
    const game = await Game.createInstance();
    game.start()
};

main();