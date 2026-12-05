"""Transfer northern Sakhalin between country outlines without stroking state boundaries."""

import json
from pathlib import Path

from shapely.geometry import mapping, shape


def main():
    public = Path(__file__).resolve().parents[1] / "public"
    world = json.loads((public / "world.json").read_text(encoding="utf-8"))
    north = shape(next(s["geometry"] for s in world["states"] if s["id"] == "JPN-state-0237"))
    countries = {c["id"]: shape(c["geometry"]) for c in world["countries"] if c["id"] in ("JPN", "SOV")}
    japan, soviet = countries["JPN"], countries["SOV"]
    if north.difference(japan).area > 0.01:
        raise ValueError("North Sakhalin input is outside the expected Japanese outline")
    outlines = {"JPN": japan.difference(north), "SOV": soviet.union(north)}
    if any(not outline.is_valid for outline in outlines.values()):
        raise ValueError("Invalid country outline")
    (public / "sakhalin-borders.json").write_text(
        json.dumps({key: mapping(value) for key, value in outlines.items()}, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
