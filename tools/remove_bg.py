import os
from PIL import Image

ROOT_DIR = "../graphics/text_window"
PREFIX="no_bg_"

TARGET_COLOR_BLACK = (0, 0, 0, 255) # RGBA for pure black
TARGET_COLOR_RED = (255, 0, 0, 255) # RGBA for pure red
TARGET_COLOR_YELLOW = (248, 248, 0, 255) 
TARGET_COLOR_GREEN = (115, 205, 164, 255) 
TOLERENCE = 0

# Criei essa funcao pra remover as cores de fundo que encontrei nos sprites de animacao das tiles
# em data/tilesets/.../.../anim/ 
def remove_background(image_path, output_path):
    try:
        img = Image.open(image_path).convert("RGBA")
        datas = img.getdata()

        new_data = []
        for item in datas:
            if(abs(item[0] - TARGET_COLOR_BLACK[0]) <= TOLERENCE and
               abs(item[1] - TARGET_COLOR_BLACK[1]) <= TOLERENCE and
               abs(item[2] - TARGET_COLOR_BLACK[2]) <= TOLERENCE):
                new_data.append((0, 0, 0, 0))
            elif (abs(item[0] - TARGET_COLOR_RED[0]) <= TOLERENCE and
               abs(item[1] - TARGET_COLOR_RED[1]) <= TOLERENCE and
               abs(item[2] - TARGET_COLOR_RED[2]) <= TOLERENCE):
                new_data.append((0, 0, 0, 0))
            elif (abs(item[0] - TARGET_COLOR_YELLOW[0]) <= TOLERENCE and
               abs(item[1] - TARGET_COLOR_YELLOW[1]) <= TOLERENCE and
               abs(item[2] - TARGET_COLOR_YELLOW[2]) <= TOLERENCE):
                new_data.append((0, 0, 0, 0))
            elif (abs(item[0] - TARGET_COLOR_GREEN[0]) <= TOLERENCE and
               abs(item[1] - TARGET_COLOR_GREEN[1]) <= TOLERENCE and
               abs(item[2] - TARGET_COLOR_GREEN[2]) <= TOLERENCE):
                new_data.append((0, 0, 0, 0))
            else:
                new_data.append(item)

        img.putdata(new_data)
        img.save(output_path, "PNG")
        print(f"Processed: {image_path}")
    except Exception as e:
        print(f"Error processing {image_path}: {e}")

def process_directory(dir):
    print(f"Processing directory: {dir}")
    count = 0

    for root, dirs, files in os.walk(dir):
        for file in files:
            if not file.endswith(".png"):
                continue
            if file == "tiles.png":
                continue
            if file.startswith(PREFIX):
                continue

            input_path = os.path.join(root, file)
            new_file_name = PREFIX + file
            output_path = os.path.join(root, new_file_name)
            remove_background(input_path, output_path)
            count += 1

    print(f"Total processed images: {count}")

if __name__ == "__main__":
    if(os.path.exists(ROOT_DIR)):
        process_directory(ROOT_DIR)
    else:
        print(f"Directory {ROOT_DIR} does not exist.")
