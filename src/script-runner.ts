import {
  BgEvent,
  BoxType,
  Direction,
  GameMap,
  NPCMovementType,
  ObjectEvent,
  PlacedMap,
} from "../types";
import { AssetLoader } from "./asset-loader";
import { TextColor } from "./config/text-colors";
import { RUN_SPEED, TILE_SIZE, WALK_SPEED } from "./constants";
import { DialogueManager, DialogueType } from "./dialogue-manager";
import { EffectManager } from "./effects";
import { Entity } from "./entity";
import EntityManager from "./entity-manager";
import { NPC } from "./npc";
import { SaveManager } from "./save-manager";

export type MovementCommand =
  | "walk_left"
  | "walk_right"
  | "walk_up"
  | "walk_down"
  | "walk_in_place_faster_right"
  | "walk_in_place_faster_left"
  | "walk_in_place_faster_down"
  | "walk_in_place_faster_up"
  | "walk_in_place_left"
  | "walk_in_place_right"
  | "walk_in_place_up"
  | "walk_in_place_down"
  | "face_left"
  | "face_player"
  | "step_end"
  | "delay_16"
  | "emote_exclamation_mark";

export type scriptCommand =
  | "call_if_eq"
  | "setvar"
  | "msgbox"
  | "applymovement"
  | "goto_if_eq"
  | "setflag"
  | "goto_if_set"
  | "setobjectxyperm"
  | "copyobjectxytoperm"
  | "setobjectmovementtype"
  | "call_if_set"
  | "return"
  | "end"
  | "setworldmapflag"
  | "lock"
  | "release"
  | "lockall"
  | "releaseall"
  | "call_if_ne"
  ;

export type Command = MovementCommand | scriptCommand;

export interface ScriptNode {
  command: Command;
  args?: any[];
}

export interface ScriptJSON {
  [scriptName: string]: ScriptNode[];
}

export default class ScriptRunner {
  private currentScriptSrc: string | null = null;
  private currentScriptJson: ScriptJSON | null = null;
  private currentPlacedMap: PlacedMap | null = null;
  private currentEvent: BgEvent | ObjectEvent | null = null;

  private currentTextSrc: string | null = null;
  private currentTextJson: Record<string, string> | null = null;

  private globalScriptSrc = "output/scripts/global_scripts.json";
  private globalScriptJson: ScriptJSON | null = null;
  private globalTextSrc = "output/text/global_text.json";
  private globalTextJson: Record<string, string> | null = null;

  private entityManager: EntityManager;
  private dialogueManager: DialogueManager;
  private effectManager: EffectManager;
  private assetLoader: AssetLoader;
  private saveManager: SaveManager;
  private activeEntityId: string | null = null;
  public isRunning: boolean = false;

  constructor(
    assetLoader: AssetLoader,
    entityManager: EntityManager,
    dialogueManager: DialogueManager,
    effectManager: EffectManager,
    saveManager: SaveManager,
  ) {
    this.assetLoader = assetLoader;
    this.entityManager = entityManager;
    this.dialogueManager = dialogueManager;
    this.effectManager = effectManager;
    this.saveManager = saveManager;
  }

  private movementCommands: Record<
    MovementCommand,
    (entity: Entity) => Promise<void>
  > = {
    walk_left: async (entity: Entity) => await this.stepAndWait(entity, "left"),
    walk_right: async (entity: Entity) => await this.stepAndWait(entity, "right"),
    walk_up: async (entity: Entity) => await this.stepAndWait(entity, "up"),
    walk_down: async (entity: Entity) => await this.stepAndWait(entity, "down"),
    walk_in_place_faster_right: async (entity: Entity) => {
      entity.facingDir = "right";
      await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
    },
    walk_in_place_faster_left:  async (entity: Entity) => {
      entity.facingDir = "left";
      await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
    },
    walk_in_place_faster_down:  async (entity: Entity) => {
      entity.facingDir = "down";
      await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
    },
    walk_in_place_faster_up:  async (entity: Entity) => {
      entity.facingDir = "up";
      await entity.playAnimationInPlace("walk", RUN_SPEED, 300);
     },
    walk_in_place_left: async (entity: Entity) => {
      entity.facingDir = "left";
      await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
    },
    walk_in_place_right: async (entity: Entity) => {
      entity.facingDir = "right";
      await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
    },
    walk_in_place_up: async (entity: Entity) => {
      entity.facingDir = "up";
      await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
    },
    walk_in_place_down: async (entity: Entity) => {
      entity.facingDir = "down";
      await entity.playAnimationInPlace("walk", WALK_SPEED, 300);
    },
    face_left: async (entity: Entity) => {
      entity.facingDir = "left";
      entity.animator.update(false, "left", "walk", 0);
    },
    face_player: async (entity: Entity) => {
      if (entity instanceof NPC) {
        const gbaDir = this.saveManager.getVariable("VAR_FACING");

        let playerFacingDir: Direction = "down"; // default fallback
        if (gbaDir === "DIR_NORTH") playerFacingDir = "up";
        else if (gbaDir === "DIR_SOUTH") playerFacingDir = "down";
        else if (gbaDir === "DIR_WEST") playerFacingDir = "left";
        else if (gbaDir === "DIR_EAST") playerFacingDir = "right";
        entity.facePlayer(playerFacingDir);
      }
    },
    step_end: async () => {},
    delay_16: async () => {
      await new Promise((resolve) => setTimeout(resolve, 16 * (1000 / 60))); // 16 frames at 60 FPS
    },
    emote_exclamation_mark: async (entity: Entity) => {
      if (entity instanceof NPC) {
        this.effectManager.spawnEmoticonEffect(
          entity.x,
          entity.y,
          "exclamation",
        );
      }
    },
  };
  private scriptCommands: Record<
    scriptCommand,
    (...args: any[]) => Promise<void>
  > = {
    call_if_eq: async (
      varName: string,
      expectedValue: any,
      callbackScript: string,
    ) => {
      const currentValue = String(this.saveManager.getVariable(varName) ?? "0");

      if (currentValue === expectedValue) {
        await this.executeScript(callbackScript);
      }
    },
    call_if_ne: async (varName: string, unexpectedValue: any, callbackScript: string) => {
      const currentValue = String(this.saveManager.getVariable(varName) ?? "0");

      if (currentValue !== String(unexpectedValue)) {
        await this.executeScript(callbackScript);
      }
    },
    call_if_set: async (flagName: string, callbackScript: string) => {
      const currentValue = String(this.saveManager.getFlag(flagName) ?? "0");

      if (currentValue === "1" || currentValue.toLowerCase() === "true") {
        await this.executeScript(callbackScript);
      }
    },
    return: async () => {
      throw new Error("RETURN_COMMAND"); //! Control flow exception to signal a return from the current script
    },
    end: async () => {
      throw new Error("END_COMMAND"); //! Control flow exception to signal the end of the current script
    },
    goto_if_eq: async (
      varName: string,
      expectedValue: any,
      targetScript: string,
    ) => {
      const currentValue = String(this.saveManager.getVariable(varName) ?? "0");

      if (currentValue === String(expectedValue)) {
        await this.executeScript(targetScript);
        throw new Error("GOTO_JUMP"); //! Control flow exception to prevent executing further commands in the current script after a jump
      }
    },
    goto_if_set: async (flagName: string, targetScript: string) => {
      const currentValue = String(this.saveManager.getFlag(flagName) ?? false);

      if (currentValue === "1" || currentValue.toLowerCase() === "true") {
        await this.executeScript(targetScript);
        throw new Error("GOTO_JUMP"); //! Control flow exception to prevent executing further commands in the current script after a jump
      }
    },
    setflag: async (flagName: string) => {
      this.saveManager.setFlag(flagName, true);
    },
    setworldmapflag: async (flagName: string) => {
      this.saveManager.setFlag(flagName, true);
    },
    setvar: async (varName: string, value: any) => {
      this.saveManager.setVariable(varName, value);
    },
    msgbox: async (textId: string, boxType: BoxType = "MSGBOX_DEFAULT") => {
      let rawText =
        this.currentTextJson?.[textId] ||
        this.globalTextJson?.[textId] ||
        `Text not found: ${textId}`;
      const pages = rawText.split("|||");
      const activeEntity = this.activeEntityId
        ? this.entityManager.getEntityById(this.activeEntityId)
        : null;

      let dialogueType: DialogueType = "speech";

      if (boxType === "MSGBOX_SIGN" || this.currentEvent?.type === "sign") { 
        dialogueType = "signpost";
        this.dialogueManager.setTextColor(TextColor.BLACK);
      }

      switch (boxType) {
        case "MSGBOX_NPC": {
          await this.scriptCommands.lock();
          
          if (activeEntity instanceof NPC) {
            const textColor = activeEntity.getTextColor();
            await this.movementCommands.face_player(activeEntity);
            this.dialogueManager.setTextColor(textColor);
          }

          await this.dialogueManager.startDialogueAsync(pages, "speech");
          await this.scriptCommands.release();
          break;
        }
        case "MSGBOX_SIGN":
          await this.scriptCommands.lockall();
          this.dialogueManager.setTextColor(TextColor.BLACK);
          await this.dialogueManager.startDialogueAsync(pages, "signpost");
          await this.scriptCommands.releaseall();
          break;
        case "MSGBOX_YESNO":
          console.warn(
            "Yes/No box type not implemented yet, defaulting to regular message box",
          );
          break;
        case "MSGBOX_DEFAULT":
        default:
          if (activeEntity instanceof NPC) {
            const textColor = activeEntity.getTextColor();
            this.dialogueManager.setTextColor(textColor);
          };
          
          await this.dialogueManager.startDialogueAsync(pages, dialogueType);
          break;
      }
    },
    setobjectxyperm: async (localId: string, x: string, y: string) => {
      const entity = this.entityManager.getEntityById(localId);
      if (!entity) {
        console.warn(`Entity not found for setobjectxyperm: ${localId}`);
        return;
      }
      if (!this.currentPlacedMap) {
        console.warn(`No current map context for setobjectxyperm command`);
        return;
      }
      console.log(
        `Entity ${localId} moved from (${entity.x}, ${entity.y}) to (${x}, ${y})`,
      );

      const parsedX = parseInt(x);
      const parsedY = parseInt(y);

      const worldGridX = this.currentPlacedMap.x + parsedX;
      const worldGridY = this.currentPlacedMap.y + parsedY;

      entity.x = worldGridX * TILE_SIZE;
      entity.y = worldGridY * TILE_SIZE;

      if (entity instanceof NPC) {
        entity.updateSpawnAnchor();
      }
    },
    copyobjectxytoperm: async (entityId: string) => {
      const entity = this.entityManager.getEntityById(entityId);

      if (!entity) {
        console.warn(`Entity not found for copyobjectxytoperm: ${entityId}`);
        return;
      }

      if (entity instanceof NPC) {
        entity.updateSpawnAnchor();
      }
    },
    setobjectmovementtype: async (
      localId: string,
      movementType: NPCMovementType,
    ) => {
      const entity = this.entityManager.getEntityById(localId);
      if (!entity) {
        console.warn(`Entity not found for setobjectmovementtype: ${localId}`);
        return;
      }

      if (entity instanceof NPC) {
        entity.setMovementType(movementType);
        console.log(`Entity ${localId} movement type set to ${movementType}`);
        return;
      }
    },
    lock: async () => {
      if (this.activeEntityId) {
        const entity = this.entityManager.getEntityById(this.activeEntityId);
        if (entity instanceof NPC) {
          entity.lock();
        }
      }
    },
    lockall: async () => {
      const allEntities = this.entityManager.getAllEntities();

      for (const entity of allEntities) {
        if (entity instanceof NPC) {
          entity.lock();
        }
      }

      this.isRunning = true; // Ensure the script runner is still considered active while all NPCs are locked
    },
    release: async () => {
      if (this.activeEntityId) {
        const entity = this.entityManager.getEntityById(this.activeEntityId);
        if (entity instanceof NPC) {
          entity.unlock();
        }
      }
    },
    releaseall: async () => {
      const allEntities = this.entityManager.getAllEntities();

      for (const entity of allEntities) {
        if (entity instanceof NPC) {
          entity.unlock();
        }
      }
    },
    applymovement: async (entityId: string, movementScriptId: string) => {
      const targetEntity = this.entityManager.getEntityById(entityId);
      if (!targetEntity) {
        console.warn(`Entity not found: ${entityId}`);
        return;
      }

      const movementArray =
        this.currentScriptJson?.[movementScriptId] ||
        this.globalScriptJson?.[movementScriptId];
      if (!movementArray) {
        console.warn(`Movement script not found: ${movementScriptId}`);
        return;
      }

      for (const step of movementArray) {
        const moveFunc = this.movementCommands[step.command as MovementCommand];
        if (moveFunc) {
          await moveFunc(targetEntity);
        } else {
          console.warn(`Unknown movement command in script: ${step.command}`);
        }
      }
    },
  };

  async executeMovement(entity: Entity, movementCommand: MovementCommand) {
    const commandFunction = this.movementCommands[movementCommand];

    if (commandFunction) {
      await commandFunction(entity);
    } else {
      console.warn(`Unknown movement command: ${movementCommand}`);
    }
  }

  async executeScript(
    script: string,
    placedMapContext?: PlacedMap,
    entityId?: string,
  ) {

    const previousPlacedMap = this.currentPlacedMap;
    const previousEntityId = this.activeEntityId;

    try {
      if (!this.currentPlacedMap) {
        this.currentPlacedMap = placedMapContext || null;
      }

      if (!this.activeEntityId) {
      this.activeEntityId = entityId || null;
      }

      if (!this.globalScriptJson) {
        try {
          const [globalScriptJson, globalTextJson] = (await Promise.all([
            this.assetLoader.loadJSON(this.globalScriptSrc),
            this.assetLoader.loadJSON(this.globalTextSrc),
          ])) as [ScriptJSON, Record<string, string>];
          this.globalScriptJson = globalScriptJson;
          this.globalTextJson = globalTextJson;
        } catch (error) {
          console.error("Failed to load global scripts or text", error);
          return;
        }
      }
  
      if (placedMapContext) {
        const expectedScriptSrc = `${placedMapContext.map.definition.name}_scripts.json`;

        if (!this.currentScriptSrc || this.currentScriptSrc !== expectedScriptSrc) {
          this.currentScriptSrc = `${placedMapContext.map.definition.name}_scripts.json`;
          this.currentTextSrc = `${placedMapContext.map.definition.name}_text.json`;
          try {
            const promises = [
              this.assetLoader.loadJSON("output/scripts/" + this.currentScriptSrc),
              this.assetLoader.loadJSON("output/text/" + this.currentTextSrc),
            ];
            const [scriptJson, textJson] = (await Promise.all(promises)) as [
              ScriptJSON,
              Record<string, string>,
            ];
            this.currentScriptJson = scriptJson;
            this.currentTextJson = textJson;
          } catch (error) {
            console.error(`[ScriptRunner] Map script not found: ${this.currentScriptSrc}`, error);
            this.currentScriptSrc = null;
            this.currentTextSrc = null;
          }
        }
      }
  
      const currentScript =
      this.currentScriptJson?.[script] || this.globalScriptJson?.[script];
      
      if (!currentScript) {
        console.error(`Script not found: ${script}`);
        return;
      }
      
      this.isRunning = true;
      
      try {
        await this.executeNode(script);
      } catch (e: any) {
        if (e.message === "GOTO_JUMP" || e.message === "RETURN_COMMAND") {
          return;
        } else if (e.message === "END_COMMAND") {
          return;
        } else {
          console.error(`Error executing script ${script}:`, e);
        }
      } 
    } finally {
      this.isRunning = false;
      this.currentPlacedMap = previousPlacedMap;
      this.activeEntityId = previousEntityId;
    }
  }

  async executeEvent(event: BgEvent | ObjectEvent, placedMapContext: PlacedMap) {
    this.currentEvent = event;
    if (event.type === "object") {
      await this.executeScript(event.script, placedMapContext, event.local_id);
    } 
    else if (event.type === "sign") {
      await this.executeScript(event.script, placedMapContext);
    }

    this.currentEvent = null;
  }

  private async stepAndWait(entity: Entity, dir: Direction) {
    entity.forceMove(dir);

    while (entity.isMoving) {
      await new Promise((resolve) => setTimeout(resolve, 16)); // wait for next frame, 60 FPS
    }
  }

  public clearMapContext() {
    this.currentPlacedMap = null;
    this.currentScriptSrc = null;
    this.currentScriptJson = null;
    this.currentTextSrc = null;
    this.currentTextJson = null;
    this.saveManager.clearTemp();
  }

  public async executeNode(scriptId: string) {
    console.log(`[ScriptRunner] Executing script: ${scriptId} with context:`, {
      currentPlacedMap: this.currentPlacedMap,
      activeEntityId: this.activeEntityId,
    });
    const currentScript =
      this.currentScriptJson?.[scriptId] || this.globalScriptJson?.[scriptId];

    if (!currentScript) {
      console.error(`Script not found: ${scriptId}`);
      return;
    }

    try {
      for (const node of currentScript) {
        const command = this.scriptCommands[node.command as scriptCommand];
        if (!command) {
          console.warn(`Unknown command in script: ${node.command}`);
          continue;
        }
        console.log(
          `[ScriptRunner] Executing command: ${node.command} with args: ${node.args}`,
        );
        await command(...(node.args || []));
      }
    } catch (e: any) {
      if (e.message === "GOTO_JUMP" || e.message === "RETURN_COMMAND") {
        return;
      } else if (e.message === "END_COMMAND") {
        throw e;
      } else {
        console.error(`Error executing script ${scriptId}:`, e);
      }
    }
  }

  public async initGlobals() {
    this.globalScriptJson = await this.assetLoader.loadJSON(
      "output/scripts/global_scripts.json",
    );
    this.globalTextJson = await this.assetLoader.loadJSON(
      "output/scripts/global_texts.json",
    );
  }
}
