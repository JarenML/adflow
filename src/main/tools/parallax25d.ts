// The 2.5D tool AdFlow writes next to its DepthFlow install and runs with that venv's Python.
// Kept as a string so it ships inside the bundle (no extra files in the installer).
export const PARALLAX_PY = String.raw`"""2.5D parallax clips from images (DepthFlow + Depth Anything V2), written by AdFlow.

    python parallax_25d.py plan.json

plan.json: {"width": 720, "height": 1280, "fps": 24,
            "clips": [{"image": "...png", "out": "...mp4", "move": "empuje", "seconds": 4.5}]}
One eased camera move per clip, no loop. The depth model loads once for all clips.
Prints "OK <out>" or "ERR <out> <reason>" per clip.
"""
import json
import math
import sys
from pathlib import Path

from attrs import define
from depthflow.scene import DepthScene


def ease(t):
    t = min(max(t, 0.0), 1.0)
    return 0.5 - 0.5 * math.cos(math.pi * t)


@define
class Move(DepthScene):
    move: str = "empuje"

    def update(self):
        p = ease(self.tau)
        s = self.state
        # every value every frame: one scene renders all clips, nothing carries over between moves
        s.offset = (0.0, 0.0)
        s.dolly = 0.0
        s.zoom = 1.0
        s.steady = 0.30
        s.focus = 0.30
        s.height = 0.25
        s.isometric = 0.6
        if self.move == "empuje":
            s.zoom = 1.0 - 0.10 * p
            s.dolly = 0.6 * p
        elif self.move == "paneo":
            s.zoom = 0.90  # margin: the sides never show stretched edge pixels
            s.offset = (0.45 * (2 * p - 1), 0.0)
        elif self.move == "orbita":
            a = math.pi * (p - 0.5) * 0.8
            s.isometric = 0.55
            s.zoom = 0.97 - 0.04 * p
            s.offset = (0.5 * math.sin(a), 0.12 * (1 - math.cos(a)))
        elif self.move == "subida":
            s.zoom = 0.95
            s.offset = (0.0, 0.5 * (1 - 2 * p))
        else:  # alejar
            s.zoom = 0.90 + 0.10 * p
            s.dolly = 0.6 * (1 - p)


def main():
    plan = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    estimator = None  # the depth model, loaded once and shared by every clip
    for c in plan["clips"]:
        try:
            Path(c["out"]).parent.mkdir(parents=True, exist_ok=True)
            # a new scene per clip: a DepthFlow scene renders only once
            scene = Move(backend="headless") if estimator is None else Move(backend="headless", estimator=estimator)
            estimator = scene.estimator
            scene.ffmpeg.h264(preset="slow", crf=17)
            scene.move = c["move"]
            scene.input(image=Path(c["image"]))
            scene.main(output=Path(c["out"]), width=plan["width"], height=plan["height"],
                       fps=plan["fps"], time=c["seconds"], ssaa=1.5)
            print("OK", c["out"], flush=True)
        except Exception as err:
            print("ERR", c["out"], str(err).replace("\n", " ")[:300], flush=True)


if __name__ == "__main__":
    main()
`;
