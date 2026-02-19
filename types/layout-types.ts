export interface LayoutItem {
  id: number;
  collision: number;
  elevation: number;
}

export interface MapLayoutsTable {
  layouts_table_label: string;
  layouts: MapLayout[];
}

export interface MapLayout {
  id: string;
  name: string;

  width: number;
  height: number;

  border_width: number;
  border_height: number;

  primary_tileset: string;
  secondary_tileset: string;

  border_filepath: string;
  blockdata_filepath: string;
}