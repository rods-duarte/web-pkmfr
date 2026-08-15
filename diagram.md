```mermaid
classDiagram
    %% ==========================================
    %% CORE & ORCHESTRATION
    %% ==========================================
    class Game {
        -renderer: Renderer
        -input: InputHandler
        -camera: Camera
        -player: Player
        -mapManager: MapManager
        -uiManager: UIManager
        -menuManager: MenuManager
        -audioManager: AudioManager
        -saveManager: SaveManager
        -scriptRunner: ScriptRunner
        -transitionManager: TransitionManager
        -dialogueManager: DialogueManager
        +start()
        -loop(timestamp)
        -update(delta)
        -draw()
    }

    class InputHandler {
        -keys: Map
        -actionBinds: Map
        +isActionPressed(action)
        +isActionJustPressed(action)
    }

    class SaveManager {
        -flags: Map~string, boolean~
        -variables: Map~string, number~
        -bag: BagData
        +setFlag(flagId, value)
        +getFlag(flagId)
        +saveGame()
        +loadGame()
    }

    %% ==========================================
    %% EVENTOS E NARRATIVA (LOGIC & SCRIPTING)
    %% ==========================================
    class ScriptRunner {
        -isRunning: boolean
        -currentScript: any[]
        +runScript(scriptJson)
        +update()
        -lockGame()
        -releaseGame()
    }

    class DialogueManager {
        -isShowing: boolean
        -currentText: string
        +showDialog(text, type)
        +update()
        +close()
    }

    class TransitionManager {
        -isTransitioning: boolean
        +playWarpTransition(destMap, destX, destY)
        +update(delta)
        -doFadeIn()
        -doFadeOut()
    }

    %% ==========================================
    %% GERENCIAMENTO DE INTERFACE E MENUS
    %% ==========================================
    class UIManager {
        <<DOM Manipulation>>
        -mapSignpostElement: HTMLElement
        -startMenu: StartMenuElements
        -bagMenu: BagMenuElements
        +showMapSignpost(text)
        +buildStartMenu(options)
        +buildBagMenu(itemSlots, pocket)
        +playBagOpenAnimation()
    }

    class MenuManager {
        -menuStack: IMenuState[]
        +isOpen: boolean
        +push(menu: IMenuState)
        +pop()
        +closeAll()
        +update()
    }

    class IMenuState {
        <<Interface>>
        +open()
        +close()
        +update()
    }

    class BagMenu {
        -currentPocket: ItemPocketEnum
        -cursorIndex: number
    }
    
    class StartMenu {
        -cursorIndex: number
        -options: string[]
    }

    %% ==========================================
    %% AUDIO SYSTEM
    %% ==========================================
    class AudioManager {
        <<Singleton>>
        -sounds: Map~string, HTMLAudioElement~
        -currentBGM: HTMLAudioElement
        +getInstance() AudioManager
        +playBGM(key, loop)
        +playSFX(key, volume)
        +switchBGM(newKey)
    }

    %% ==========================================
    %% ASSETS E GRÁFICOS (ASSETS & GRAPHICS)
    %% ==========================================
    namespace AssetsAndGraphics {
        class PaletteUtils {
            <<palette.ts>>
            +parseJascPal(fileContent) Palette
            +createColoredTileset(baseImage, palette) HTMLCanvasElement
            +parseColor(color) RBG
        }
        
        class AssetLoader {
            -mapCache: Map
            -spriteCache: Map
            +loadWorldCluster()
            +loadMapAssets()
        }
    }

    %% ==========================================
    %% MUNDO E RENDENRIZAÇÃO (WORLD & RENDERING)
    %% ==========================================
    class MapManager {
        -currentMap: MapData
        -worldCluster: MapData[]
        +loadCluster(mapId)
        +getTileAt(x, y)
        +checkCollision(x, y, dir)
    }

    class Camera {
        +x: number
        +y: number
        +width: number
        +height: number
        +follow(entity)
        +update(worldLimits)
    }

    class Renderer {
        -offscreenBackground: HTMLCanvasElement
        -offscreenForeground: HTMLCanvasElement
        -tileAnimator: TileAnimator
        +setWorld(cluster, delta, camera)
        +render()
        +prerenderMapAsync(map)
        -renderActiveAnimations(camera)
    }

    class Drawer {
        <<Static Helper>>
        +drawTile(ctx, image, srcX, srcY, destX, destY, flip)
        +drawMetatile(ctx, metatile, destX, destY)
    }

    class TileAnimator {
        -sources: Map
        -metatileConfigs: Map
        +loadAnimations(loader)
        +update(delta)
        +getConfig(metatileId)
        +getFrameImage(sourceId)
    }

    %% ==========================================
    %% ENTIDADES (ENTITIES)
    %% ==========================================
    class EntityManager {
        -entities: Map~string, Entity~
        +syncClusterEntities(newCluster)
        +update(delta, worldCluster)
        +draw(ctx, camera)
    }

    class Entity {
        +x: number
        +y: number
        +facingDir: Direction
        #animator: CharAnimator
        +forceMove(dir)
    }

    class Player
    class NPC

    %% ==========================================
    %% RELACIONAMENTOS (RELATIONSHIPS)
    %% ==========================================
    
    %% Game Aggregations (O Maestro controlando os módulos)
    Game *-- AudioManager : consome
    Game *-- UIManager : consome
    Game *-- MenuManager : atualiza
    Game *-- Renderer : orquestra
    Game *-- AssetLoader : carrega
    Game *-- EntityManager : atualiza
    Game *-- InputHandler : delega teclas
    Game *-- Camera : posiciona
    Game *-- MapManager : gerencia cenários
    Game *-- SaveManager : sincroniza estados
    Game *-- ScriptRunner : invoca roteiros
    Game *-- TransitionManager : delega transições
    Game *-- DialogueManager : controla balões

    %% UI & Menus
    MenuManager o-- IMenuState : gerencia pilha
    IMenuState <|.. BagMenu
    IMenuState <|.. StartMenu
    BagMenu --> UIManager : delega renderização HTML
    StartMenu --> UIManager : delega renderização HTML

    %% Rendering Pipeline e Helper
    Renderer *-- TileAnimator : anima tiles
    Renderer ..> Camera : usa limites para recortar tela
    Renderer ..> Drawer : usa para bitwise e colagem
    AssetLoader ..> PaletteUtils : processa cores JASC-PAL

    %% Map, World e Entities
    MapManager ..> SaveManager : checa flags (ex. rotas bloqueadas)
    EntityManager o-- Entity : gerencia
    Entity <|-- Player
    Entity <|-- NPC
    Player ..> InputHandler : escuta direções
    Player ..> MapManager : checa colisão para andar

    %% Lógica e Eventos
    ScriptRunner ..> DialogueManager : envia comandos de texto
    ScriptRunner ..> EntityManager : manipula NPCs/Player via scripts
    TransitionManager ..> MapManager : pede carregamento de novo mapa
    TransitionManager ..> Renderer : aplica efeito de Alpha/Fade
```