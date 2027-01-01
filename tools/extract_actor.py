"""Cache the licensed source geometry for film_actor.py inside Blender.

blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
    --python tools/extract_actor.py -- BUNDLE.blend film/out/take [female|male]
"""
from pathlib import Path
import hashlib
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from film_person import from_blender

# Hash of the reviewed .blend, not the zip containing it.
BUNDLE = "d1049baddcb24d01d6ba60a21f0ee7bffc39a982b6fcf3241c7f21e83598489f"

def extract(source, directory, sex="female"):
    if sex not in ("female", "male"):
        raise ValueError("Expected female or male")
    with source.open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != BUNDLE:
            raise ValueError("Unrecognised bundle. Check the asset licence and version before using it.")
    geometry = from_blender(str(source.resolve()), sex)
    label = "Body " + sex.title() + " - Realistic"
    data = bpy.data.collections[label].asset_data
    if not data or data.license != "CC0" or data.author != "Dan Ulrich":
        raise ValueError("Asset metadata differs from the reviewed collection")
    directory.mkdir(parents=True, exist_ok=True)
    np.savez(directory / (sex + ".npz"), **geometry)
    print(label, data.author, data.license)

if __name__ == "__main__":
    bundle, out, *options = sys.argv[sys.argv.index("--") + 1:]
    extract(Path(bundle), Path(out), *options)
