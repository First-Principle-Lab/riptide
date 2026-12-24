#!/bin/sh
# Fetches what the asset scripts need into .tools/ (git-ignored, about 700 MB). Linux x64. Only for rebuilding assets: the game itself runs without it.
# Needs curl, tar, unzip and ffmpeg. Files already in .tools/dl are kept, and every download is checked against its hash.
set -e; cd "$(dirname "$0")/.."; mkdir -p .tools/dl .tools/tex .tools/shots .tools/mhassets
get() { # get file url sha256
  [ -f ".tools/dl/$1" ] || curl -fL -A asset-fetch/1.0 -o ".tools/dl/$1" "$2"
  echo "$3  .tools/dl/$1" | sha256sum -c -
}
get blender.tar.xz https://download.blender.org/release/Blender4.5/blender-4.5.18-linux-x64.tar.xz 1109ac2261edee8d1074283ddefc6f150a7590e1d6c73ac00144ce64cc81ffad
get mpfb.zip https://extensions.blender.org/download/sha256:c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad/add-on-mpfb-v2.0.18.zip c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad
get mhsys.zip http://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107
[ -x .tools/blender/blender ] || { mkdir -p .tools/blender; tar -xf .tools/dl/blender.tar.xz -C .tools/blender --strip-components=1; }
[ -d .tools/mpfb/data ] || unzip -q .tools/dl/mpfb.zip -d .tools/mpfb
[ -d .tools/mhassets/mhsys/skins ] || unzip -q .tools/dl/mhsys.zip -d .tools/mhassets/mhsys
F=https://raw.githubusercontent.com/google/fonts/ba5b6e57f9ba58c967fbe54dafb5eaa12fcc77c9/ofl; mkdir -p .tools/fonts # lettering on the skis and the logo
get Archivo-VF.ttf "$F/archivo/Archivo%5Bwdth%2Cwght%5D.ttf" 0e094a7d3c7c4c25cf1310c4b30014f1dae9332220b1c2c88f4fa996f0b05053
get BarlowCondensed-ExtraBoldItalic.ttf "$F/barlowcondensed/BarlowCondensed-ExtraBoldItalic.ttf" 331783dae9ec0c398f4d32c9fd5a56d4c602caa0c1628c2b9cbfe93f48eb68c9
get BarlowCondensed-SemiBold.ttf "$F/barlowcondensed/BarlowCondensed-SemiBold.ttf" 7b619d14bc2327509a9ef32b0890f709626f7ecc9ff61191c2a4314c5499d2d9
cp .tools/dl/*.ttf .tools/fonts/
mkdir -p .tools/blender/portable/extensions/user_default; ln -sfn "$PWD/.tools/mpfb" .tools/blender/portable/extensions/user_default/mpfb
echo ready
