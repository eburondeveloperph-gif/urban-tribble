from __future__ import annotations

import argparse
import json
import sys
from urllib import request as urlrequest


def main() -> int:
    parser = argparse.ArgumentParser(description="Smoke test the local FLUX image endpoint.")
    parser.add_argument("--url", default="http://127.0.0.1:8000/image/generate")
    parser.add_argument("--prompt", default="A polished product render of a small AI voice assistant device.")
    args = parser.parse_args()

    payload = json.dumps(
        {
            "prompt": args.prompt,
            "width": 512,
            "height": 512,
            "numInferenceSteps": 20,
            "guidanceScale": 3.5,
            "responseFormat": "b64_json",
        }
    ).encode("utf-8")

    req = urlrequest.Request(
        args.url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    with urlrequest.urlopen(req, timeout=240) as response:
        body = json.loads(response.read().decode("utf-8"))
        if not body.get("ok"):
            print(body, file=sys.stderr)
            return 1
        data = body["data"]
        print(json.dumps({"ok": True, "filePath": data.get("filePath"), "hasBase64": bool(data.get("b64Json"))}))
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
