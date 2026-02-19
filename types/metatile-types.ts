export interface MetatileDef {
  id: number;
  layers: {
    bottom: number[];
    top:  number[];
  },
  behavior: number;
  layerType: number; 
}