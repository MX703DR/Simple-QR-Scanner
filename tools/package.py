"""Build the release ZIP, CRX3 and Chromium update manifest from the repository root."""
import base64
import hashlib
import io
import json
import re
import struct
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding


def varint(n):
    result = bytearray()
    while n >= 128:
        result.append((n & 127) | 128)
        n >>= 7
    result.append(n)
    return bytes(result)


def field(number, data):
    return varint((number << 3) | 2) + varint(len(data)) + data


def main():
    manifest = json.loads(Path("manifest.json").read_bytes())
    version = manifest["version"]
    if not re.fullmatch(r"[0-9]+(?:\.[0-9]+){1,3}", version):
        raise ValueError("Invalid release version")
    key = serialization.load_der_private_key(base64.b64decode(sys.stdin.readline()), None)
    public = key.public_key().public_bytes(
        serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    identity = hashlib.sha256(public).digest()[:16]
    app_id = "".join(chr(97 + int(digit, 16)) for digit in identity.hex())
    xml = Path("updates.xml")
    if xml.exists() and ET.parse(xml).find("{*}app").get("appid") != app_id:
        raise ValueError("Unexpected signing identity")

    payload = io.BytesIO()
    with zipfile.ZipFile(payload, "w") as archive:
        for name in ("manifest.json", "background.js", "scanner.js", "links.js", "popup.html", "popup.css",
                     "popup.js", "collect.js", "batch.js", "jsQR.js", "jsQR-LICENSE.txt", *manifest["icons"].values()):
            archive.writestr(zipfile.ZipInfo(name), Path(name).read_bytes(), zipfile.ZIP_DEFLATED)
    body = payload.getvalue()
    signed_header = field(1, identity)
    message = b"CRX3 SignedData\x00" + struct.pack("<I", len(signed_header)) + signed_header + body
    signature = key.sign(message, padding.PKCS1v15(), hashes.SHA256())
    key.public_key().verify(signature, message, padding.PKCS1v15(), hashes.SHA256())
    header = field(2, field(1, public) + field(2, signature)) + field(10000, signed_header)
    crx = b"Cr24" + struct.pack("<II", 3, len(header)) + header + body

    dist = Path("dist")
    dist.mkdir(exist_ok=True)
    name = "Simple-QR-Scanner"
    (dist / (name + ".zip")).write_bytes(body)
    (dist / (name + ".crx")).write_bytes(crx)
    url = f"https://github.com/MX703DR/{name}/releases/download/v{version}/{name}.crx"
    xml.write_text(f'''<?xml version="1.0" encoding="UTF-8"?>
<gupdate xmlns="http://www.google.com/update2/response" protocol="2.0">
  <app appid="{app_id}">
    <updatecheck codebase="{url}" version="{version}" />
  </app>
</gupdate>
''', encoding="utf-8", newline="\n")
    print(version, app_id, hashlib.sha256(crx).hexdigest())


if __name__ == "__main__":
    main()
