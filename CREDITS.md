# Credits and licences

Everything the game ships is either made for it by the scripts in this repository or free to redistribute.

## Shipped with the game

| What | Source | Licence |
|---|---|---|
| Rider base mesh, face and body shape targets, skeleton weights | [MPFB 2.0.18](https://extensions.blender.org/add-ons/mpfb/) (MakeHuman), run through `tools/blender/riders.py` | Output and base assets CC0. The add-on itself is GPL-3.0-or-later and is not shipped |
| Rider skins (`young_asian_female`, `young_caucasian_male2`), hair (`ponytail01`, `short04`), brows (`eyebrow010`, `eyebrow012`), lashes (`eyelashes03`, `eyelashes04`), eyes, teeth | [MakeHuman system assets](http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/): © 2020 Data Collection AB, Joel Palmius, Jonas Hauquier | CC0 |
| Photographic source for 24 surface textures (list below) | [Poly Haven](https://polyhaven.com/textures) | CC0 |
| Photoscanned plants, rocks and cliffs, 25 models (list below) | [Poly Haven](https://polyhaven.com/models) | CC0 |
| Spectators: six figures from the same MPFB generator, through `tools/blender/crowd.py` | MPFB 2.0.18 | CC0 |
| Archivo, variable (interface and logo) | The Archivo Project Authors, <https://github.com/Omnibus-Type/Archivo> | SIL OFL 1.1, text in `public/fonts/OFL-Archivo.txt` |
| Barlow Condensed (lettering modelled into the skis; the font file is not shipped) | The Barlow Project Authors, <https://github.com/jpt/barlow> | SIL OFL 1.1 |

The rider textures are recoloured, evened out and packed; the Poly Haven textures are recoloured, resized to 1024² and packed. The scanned trees are photographed as leaf sprays and rebuilt from cards, and the scanned rocks are cut down to a few hundred triangles. The font is converted to WOFF2 and is otherwise unchanged.

**Poly Haven textures used:**
[aerial_beach_01](https://polyhaven.com/a/aerial_beach_01), [sand_03](https://polyhaven.com/a/sand_03), [rock_face_03](https://polyhaven.com/a/rock_face_03), [rock_08](https://polyhaven.com/a/rock_08), [brown_mud](https://polyhaven.com/a/brown_mud), [leafy_grass](https://polyhaven.com/a/leafy_grass), [forrest_ground_01](https://polyhaven.com/a/forrest_ground_01), [coast_sand_05](https://polyhaven.com/a/coast_sand_05), [dark_rock_02](https://polyhaven.com/a/dark_rock_02), [snow_02](https://polyhaven.com/a/snow_02), [gravel_floor](https://polyhaven.com/a/gravel_floor), [concrete_wall_004](https://polyhaven.com/a/concrete_wall_004), [asphalt_04](https://polyhaven.com/a/asphalt_04), [wood_planks_grey](https://polyhaven.com/a/wood_planks_grey), [plastered_wall](https://polyhaven.com/a/plastered_wall), [clay_roof_tiles](https://polyhaven.com/a/clay_roof_tiles), [rusty_metal_04](https://polyhaven.com/a/rusty_metal_04), [box_profile_metal_sheet](https://polyhaven.com/a/box_profile_metal_sheet), [bark_willow](https://polyhaven.com/a/bark_willow), [palm_tree_bark](https://polyhaven.com/a/palm_tree_bark), [denim_fabric_04](https://polyhaven.com/a/denim_fabric_04), [factory_brick](https://polyhaven.com/a/factory_brick), [coral_mud_01](https://polyhaven.com/a/coral_mud_01), [reed_roof_04](https://polyhaven.com/a/reed_roof_04).

**Poly Haven models used:**
[jacaranda_tree](https://polyhaven.com/a/jacaranda_tree), [island_tree_01](https://polyhaven.com/a/island_tree_01), [island_tree_02](https://polyhaven.com/a/island_tree_02), [tree_small_02](https://polyhaven.com/a/tree_small_02), [searsia_burchellii](https://polyhaven.com/a/searsia_burchellii), [searsia_lucida](https://polyhaven.com/a/searsia_lucida), [pachira_aquatica_01](https://polyhaven.com/a/pachira_aquatica_01), [fern_02](https://polyhaven.com/a/fern_02), [anthurium_botany_01](https://polyhaven.com/a/anthurium_botany_01), [grass_medium_01](https://polyhaven.com/a/grass_medium_01), [grass_medium_02](https://polyhaven.com/a/grass_medium_02), [shrub_02](https://polyhaven.com/a/shrub_02), [periwinkle_plant](https://polyhaven.com/a/periwinkle_plant), [boulder_01](https://polyhaven.com/a/boulder_01), [namaqualand_boulder_02](https://polyhaven.com/a/namaqualand_boulder_02), [namaqualand_boulder_03](https://polyhaven.com/a/namaqualand_boulder_03), [namaqualand_boulder_04](https://polyhaven.com/a/namaqualand_boulder_04), [namaqualand_boulder_05](https://polyhaven.com/a/namaqualand_boulder_05), [coast_rocks_05](https://polyhaven.com/a/coast_rocks_05), [coast_land_rocks_02](https://polyhaven.com/a/coast_land_rocks_02), [rock_face_02](https://polyhaven.com/a/rock_face_02), [coastal_cliff_02](https://polyhaven.com/a/coastal_cliff_02), [coastal_cliff_04](https://polyhaven.com/a/coastal_cliff_04), [namaqualand_cliff_01](https://polyhaven.com/a/namaqualand_cliff_01), [mountainside](https://polyhaven.com/a/mountainside).

## Made for this game

- **Models:** jet skis, tracks, buildings, boats, wrecks, palms, reeds, reefs, animals, gates, props, rider outfits and helmets, all from the Python scripts in `tools/blender/`.
- **Other textures:** the remaining material layers, leaf cards, signs and flags come from `tools/assets/textures.py` and `tools/blender/atlas.py`.
- **Terrain:** `tools/bake/`.
- **Sound and music:** synthesised in the browser by `src/audio/`. There are no recordings.
- **Sky, clouds, water, spray, logo and interface:** drawn by code in `src/gfx/` and `src/ui/`.
- **Code:** no runtime dependencies. The simulation, renderer and audio were written for the game.

## Used to build, not shipped

Blender 4.5 LTS (GPL), MPFB (GPL-3.0-or-later), FFmpeg, clang, TypeScript, Vite, Puppeteer.

RIPTIDE's people, places, brands and signs are invented.
