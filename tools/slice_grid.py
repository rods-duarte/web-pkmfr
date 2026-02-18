import os
from PIL import Image

# --- CONFIGURAÇÃO ---
INPUT_IMAGE = "water_ocean.png"  # Nome do arquivo que você baixou
OUTPUT_DIR = "./"    # Pasta onde vão ficar os arquivos 0.png, 1.png...

TILE_WIDTH = 16   # Largura do tile
TILE_HEIGHT = 16  # Altura do tile
SPACING = 1       # Tamanho da linha laranja (separador)

def slice_columns():
    if not os.path.exists(OUTPUT_DIR):
        os.makedirs(OUTPUT_DIR)

    try:
        source_img = Image.open(INPUT_IMAGE).convert("RGBA")
        width, height = source_img.size
        print(f"Imagem carregada: {width}x{height}")

        # Calcula automaticamente quantas colunas e linhas cabem
        # Fórmula: (Tamanho + Spacing) * Qtd - Spacing = Total
        # Qtd approx = (Total + Spacing) / (Tamanho + Spacing)
        n_cols = (width + SPACING) // (TILE_WIDTH + SPACING)
        n_rows = (height + SPACING) // (TILE_HEIGHT + SPACING)

        print(f"Detectado: {n_cols} Colunas x {n_rows} Linhas")

        # Loop pelas COLUNAS (Cada coluna vira um arquivo 0.png, 1.png...)
        for col in range(n_cols):
            # Cria uma nova tira VERTICAL para esta coluna
            # Largura = 16, Altura = 10 tiles * 16px = 160px
            new_strip = Image.new("RGBA", (TILE_WIDTH, n_rows * TILE_HEIGHT))

            # Loop pelas linhas dessa coluna (para pegar cada frame verticalmente)
            for row in range(n_rows):
                # Posição de origem (pula os pixels laranja)
                src_x = col * (TILE_WIDTH + SPACING)
                src_y = row * (TILE_HEIGHT + SPACING)

                # Recorta o tile
                tile = source_img.crop((src_x, src_y, src_x + TILE_WIDTH, src_y + TILE_HEIGHT))

                # Cola na nova tira (sem espaçamento)
                # O destino Y vai descendo: 0, 16, 32...
                dest_y = row * TILE_HEIGHT
                new_strip.paste(tile, (0, dest_y))

            # Salva a COLUNA como arquivo
            output_filename = f"{col}.png"
            output_path = os.path.join(OUTPUT_DIR, output_filename)
            new_strip.save(output_path)
            print(f"[OK] Coluna {col} salva em: {output_path}")

        print("\nProcesso concluído! Verifique a pasta output_anims.")

    except Exception as e:
        print(f"[ERRO] {e}")

if __name__ == "__main__":
    slice_columns()