"""Build the Netlify function zip with a Linux executable and preserve its mode."""
import pathlib
import sys
import zipfile

source = pathlib.Path(__file__).resolve().parent
runtime, output = map(pathlib.Path, sys.argv[1:])
with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    archive.write(source / "chat.cjs", "chat.js")
    archive.write(source.parent / "persona.mjs", "persona.mjs")
    binary = zipfile.ZipInfo("llama-server")
    binary.create_system = 3
    binary.external_attr = 0o100755 << 16
    archive.writestr(binary, runtime.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
