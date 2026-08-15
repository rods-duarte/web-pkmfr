export interface SpeciesInfo {
    id: number;
    
    baseHP: number;
    baseAttack: number;
    baseDefense: number;
    baseSpeed: number;
    baseSpAttack: number;
    baseSpDefense: number;
    
    type1: string;
    type2: string;

    catchRate: number;
    expYield: number;
    evYield: StatsMap;

    genderRatio: number;
    eggCycles: number;
    friendship: number;
    growthRate: number;
}

export interface StatsMap {
  hp: number;
  attack: number;
  defense: number;
  spAttack: number;
  spDefense: number;
  speed: number;
}

export interface PartyPokemon {
  // --- IDENTITY ---
  id: string;               
  speciesId: string;        
  nickname: string;         
  gender: "male" | "female";
  originalTrainer: string;  
  personality: number;      
  nature: string;           

  // --- PROGRESSION ---
  level: number;            
  experience: number;       
  friendship: number;       
  heldItem: string;         
  status: string;           
  
  // --- MOVESET ---
  moves: string[];          
  pp: number[];             
  ppMax: number[];          

  ivs: StatsMap;          
  evs: StatsMap;          

  // --- STATS ---
  currentHP: number;
  stats: StatsMap; 
}