"""Read the requested libraries and check which presets can be built."""
import argparse
import json
import os
from pathlib import Path
import re
import sys
from spatial_effects import spatial_filter
from print_effect import print_filter
from silhouette_effect import silhouette_filter

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "preset-packs/v2"
ANIMATED_TRANSITIONS = {"t023", "t024"}
TEXT_ANIMATION_PLAN = SOURCE / "100-TEXT-ANIMATION-STYLES.md"
STYLE_SOURCE = ROOT / "preset-packs/v3"
CREATOR_PACK = ROOT / "preset-packs/v4/CREATOR-PACK.md"


def read_plan(pattern, kind, prefix, count):
    category = ""
    entries = []
    for line in next(SOURCE.glob(pattern)).read_text(encoding="utf-8").splitlines():
        if line.startswith("## ") and re.search(r" — \d+", line):
            category = re.sub(r"^\w+\.\s+| — \d+.*$", "", line[3:])
        if re.match(rf"^\| {prefix}\d{{3}} \|", line):
            fields = [field.strip() for field in line.split("|")]
            entries.append(dict(id=fields[1].lower(), kind=kind, name=fields[2],
                                category=category, description=fields[3]))
    expected = [f"{prefix.lower()}{n:03}" for n in range(1, count + 1)]
    if [entry["id"] for entry in entries] != expected or not all(e["category"] for e in entries):
        raise ValueError(f"Incomplete {kind} plan")
    return entries


def text_animation_entries():
    entries = []
    category = ""
    for line in TEXT_ANIMATION_PLAN.read_text(encoding="utf-8").splitlines():
        section = re.match(r"^## \d+ · (.+?) \(T\d{3}–T\d{3}\)$", line)
        if section:
            category = f"Text animation · {section[1]}"
        item = re.match(r"^- \*\*T(\d{3}) · (.+?)\*\* — (.+)$", line)
        if item:
            entries.append(dict(id=f"ta{item[1]}", kind="text", name=item[2],
                                category=category, description=item[3]))
    if [entry["id"] for entry in entries] != [f"ta{index:03}" for index in range(1, 101)]:
        raise ValueError("Incomplete 100-style text animation document")
    return entries



def style_entries(name, source_prefix, output_prefix):
    category = ""
    items = []
    for line in (STYLE_SOURCE / name).read_text(encoding="utf-8").splitlines():
        section = re.match(r"^## \d+ · (.+?) \(\w\d{3}–\w\d{3}\)$", line)
        if section:
            category = section[1]
        row = re.match(rf"^- \*\*{source_prefix}(\d{{3}}) · (.+?)\*\* — (.+)$", line)
        if row:
            items.append(dict(id=f"{output_prefix}{row[1]}", name=row[2], description=row[3],
                              category=f"Style library · {category}"))
    if [item["id"] for item in items] != [f"{output_prefix}{i:03}" for i in range(1, 101)]:
        raise ValueError(f"Incomplete style document: {name}")
    return items


def add_style_sources(recipes, plans):
    clip_styles = json.loads((ROOT / "src/clip-motion-styles.json").read_text(encoding="utf-8"))
    effect_styles = json.loads((ROOT / "src/effect-styles.json").read_text(encoding="utf-8"))
    existing = json.loads((STYLE_SOURCE / "existing-styles.json").read_text(encoding="utf-8"))
    for item in style_entries("100-ANIMATION-STYLES.md", "A", "a"):
        key = item["id"]
        kind = "animation" if int(key[1:]) <= 76 else "transition"
        reused = existing["animation"].get(key)
        if reused:
            if key in clip_styles or key in recipes["transition"] or reused not in recipes[kind]:
                raise ValueError(f"Invalid equivalent animation for {key}: {reused}")
            continue
        if kind == "animation" and key in clip_styles:
            style = clip_styles[key]
            if style["name"] != item["name"]:
                raise ValueError(f"Animation name differs from the document: {key}")
            recipes[kind][key] = dict(operation=key, duration=style["duration"])
        if key not in recipes[kind]:
            raise ValueError(f"Missing animation recipe: {key}")
        plans[kind].append(dict(item, kind=kind))
    for item in style_entries("100-EFFECT-STYLES.md", "E", "fx"):
        key = item["id"]
        reused = existing["effect"].get("e" + key[2:])
        if reused:
            if key in effect_styles or reused not in recipes["effect"]:
                raise ValueError(f"Invalid equivalent effect for {key}: {reused}")
            continue
        if key not in effect_styles or key not in recipes["effect"]:
            raise ValueError(f"Missing effect recipe: {key}")
        plans["effect"].append(dict(item, kind="effect", name=effect_styles[key]["name"]))


def add_creator_pack_sources(recipes, plans):
    if not CREATOR_PACK.is_file():
        return
    clip_styles = json.loads((ROOT / "src/clip-motion-styles.json").read_text(encoding="utf-8"))
    effect_styles = json.loads((ROOT / "src/effect-styles.json").read_text(encoding="utf-8"))
    title_motion = text_motion_profiles()
    section_map = {
        "Transitions": ("transition", "Creator Pack · Transitions"),
        "Animations": ("animation", "Creator Pack · Animations"),
        "Effects": ("effect", "Creator Pack · Effects"),
        "Text Animations": ("text", "Creator Pack · Text"),
    }
    current_kind = None
    current_cat = ""
    for line in CREATOR_PACK.read_text(encoding="utf-8").splitlines():
        sec = re.match(r"^## (.+)$", line)
        if sec and sec[1] in section_map:
            current_kind, current_cat = section_map[sec[1]]
            continue
        row = re.match(r"^- \*\*([a-z0-9]+) · (.+?)\*\* — (.+)$", line)
        if not row or not current_kind:
            continue
        key, name, description = row[1], row[2], row[3]
        if current_kind == "animation":
            if key not in clip_styles:
                raise ValueError(f"Missing Creator Pack clip animation: {key}")
            recipes["animation"][key] = dict(operation=key, duration=clip_styles[key]["duration"])
        elif current_kind == "effect":
            if key not in effect_styles or key not in recipes["effect"]:
                raise ValueError(f"Missing Creator Pack effect: {key}")
        elif current_kind == "transition":
            if key not in recipes["transition"]:
                raise ValueError(f"Missing Creator Pack transition: {key}")
        elif current_kind == "text":
            if key not in title_motion:
                raise ValueError(f"Missing Creator Pack text animation: {key}")
            recipes["text"][key] = dict(
                sample=name,
                duration=4,
                size=8,
                x=0,
                y=0,
                color="#f5ebd4",
                visual=dict(animation=dict(id=key)),
            )
        plans[current_kind].append(dict(id=key, kind=current_kind, name=name, category=current_cat, description=description))


def text_motion_profiles():
    return json.loads((ROOT / "src/text-animations.json").read_text(encoding="utf-8"))


def fringe_filter(fringe, strength="1"):
    return "geq=" + ":".join(
        f"{plane}='{plane}(X-({x})*W*({strength}),Y-({y})*H*({strength}))'"
        for plane, (x, y) in zip("rgb", fringe["offsets"])
    ) + ":a='alpha(X,Y)'"


EDITOR_EFFECTS = frozenset({
    "recipe-grain", "luma-key", "difference-key", "track-matte", "secondary-grade", "input-lut", "output-lut",
    "cutout-edge-refine", "portrait-retouch", "portrait-relight", "object-repair", "subject-isolation",
    "point-mask", "point-repair", "eye-contact", "face-obscure", "screen-obscure", "plate-obscure",
    "restore-detail", "video-denoise",
})


def catalog_effects():
    effects = json.loads((ROOT / "src/preset-effects.json").read_text(encoding="utf-8"))
    return {key: effect for key, effect in effects.items() if key not in EDITOR_EFFECTS}


def load_sources():
    recipes = json.loads((SOURCE / "recipes.json").read_text(encoding="utf-8"))
    cut_specs = json.loads((ROOT / "src/preset-cuts.json").read_text(encoding="utf-8"))
    title_specs = json.loads((SOURCE / "text-recipes.json").read_text(encoding="utf-8"))
    for key, definition in cut_specs.items():
        if key in recipes["transition"]:
            raise ValueError(f"Duplicate compiled transition: {key}")
        recipes["transition"][key] = [key, definition["duration"]]
    visual_fields = ("style","layout","align","font","plate","boxColor","reveal","revealTime","count","scrollPeriod","mask","axis","blurIn","animation")
    for key, definition in title_specs.items():
        if key in recipes["text"]:
            raise ValueError(f"Duplicate compiled title: {key}")
        visual = {field: definition.pop(field) for field in visual_fields if field in definition}
        recipes["text"][key] = {**definition, "visual": visual} if visual else definition
    title_motion = text_motion_profiles()
    animation_entries = [entry for entry in text_animation_entries() if entry["id"] in title_motion]
    for entry in animation_entries:
        key, name = entry["id"], entry["name"]
        spec = title_motion[key]
        if name != spec["name"] or key in recipes["text"]:
            raise ValueError(f"Invalid title animation definition: {key}")
        multilined = spec["unit"] == "line" or key == "ta044"
        sample = "Look closer\nFollow the light\nFind the story" if multilined else name
        if spec.get("renderer") == "canvas":
            if spec.get("speech"):
                sample = "Make a great idea happen!"
            elif spec["unit"] == "word":
                sample = "Ready Set Create" if key != "ta062" else "Make Contact"
            elif spec["unit"] == "letter":
                sample = name.replace(" Letters", "")
        if key == "ta074":
            sample = "Make the cut\nFind the light\nKeep moving"
        if key == "ta083":
            sample = "> cutlane preview\n  Loading footage\n  Ready"
        recipes["text"][key] = dict(sample=sample, duration=4, size=8, x=0, y=0, color="#f5ebd4",
                                    visual=dict(animation=dict(id=key)))
        if key == "ta083":
            recipes["text"][key]["visual"]["font"] = "mono"
    for key, recipe in recipes["text"].items():
        animation = recipe.get("visual", {}).get("animation")
        if animation and animation["id"] not in title_motion:
            raise ValueError(f"Unknown text animation for {key}: {animation['id']}")
    for key, definition in catalog_effects().items():
        if key in recipes["effect"]:
            raise ValueError(f"Duplicate compiled effect: {key}")
        native = [*definition["filters"]]
        if definition.get("fringe"):
            native.extend(["format=gbrap", fringe_filter(definition["fringe"])])
        if definition.get("silhouette"):
            native.extend(["format=gbrap", silhouette_filter(definition["silhouette"])])
        if definition.get("print"):
            native.extend(["format=gbrap", print_filter(definition["print"])])
        if definition.get("geometry"):
            sample = ".22+.72*pow(abs(sin(3.2*PI*T)),3)" if definition.get("audio") else "1"
            native.append(spatial_filter(definition["geometry"], strength=sample))
        parts = [filter_spec if filter_spec.startswith("format=") else
                 f"{filter_spec}{':' if '=' in filter_spec else '='}enable='gte(t,0)'"
                 for filter_spec in native]
        chain = ",".join(parts)
        for index, glow in enumerate(definition.get("glow", [])):
            name = f"glow{index}"
            branch = ",".join(glow["filters"])
            split = f"format=gbrap,split=2[{name}_base][{name}_copy]"
            pass_line = f"[{name}_copy]{branch},format=gbrap[{name}_light]"
            if glow.get("pulse"):
                hz, minimum = glow["pulse"]
                expr = f"A+(255-A)*B/255*{glow['opacity']}*({minimum}+(1-{minimum})*(.5+.5*sin(2*PI*{hz}*T)))"
                lanes = ":".join(f"c{channel}_expr='{expr}'" for channel in range(3))
            else:
                lanes = ":".join(f"c{channel}_mode=screen:c{channel}_opacity={glow['opacity']}" for channel in range(3))
            blend = f"[{name}_base][{name}_light]blend={lanes}:c3_expr='A'"
            stage = ";".join([split, pass_line, blend])
            chain = f"{chain},{stage}" if chain else stage
        recipes["effect"][key] = [key, chain]
    plans = {
        "text": read_plan("200-*.md", "text", "X", 200) + animation_entries,
        "effect": read_plan("500-EFFECTS-*.md", "effect", "E", 500),
        "transition": read_plan("500-TRANSITIONS-*.md", "transition", "T", 500),
        "animation": [], "filter": [],
    }
    add_style_sources(recipes, plans)
    add_creator_pack_sources(recipes, plans)
    return recipes, cut_specs, plans


def missing_presets(recipes, plans):
    return {
        kind: [
            entry["id"] for entry in plans[kind]
            if entry["id"] not in recipes[kind]
            and not (kind == "transition" and entry["id"] in ANIMATED_TRANSITIONS
                     and entry["id"] in recipes["animation"])
        ]
        for kind in ("text", "effect", "transition")
    }


def assert_complete(recipes, plans):
    missing = missing_presets(recipes, plans)
    total = sum(map(len, missing.values()))
    pending_animation = [entry["id"] for entry in text_animation_entries() if entry["id"] not in recipes["text"]]
    if total or pending_animation:
        detail = ", ".join(f"{kind}: {len(ids)}" for kind, ids in missing.items())
        raise ValueError(f"The complete preset release needs {total} more original recipes ({detail}) "
                         f"and {len(pending_animation)} more document text animations.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--github-output", action="store_true", help="Report readiness to GitHub Actions.")
    args = parser.parse_args()
    recipes, _, plans = load_sources()
    try:
        assert_complete(recipes, plans)
    except ValueError as error:
        print(error, file=sys.stderr)
        complete = False
    else:
        print("The master libraries and all 300 entries in the supplemental style documents are covered.")
        complete = True
    if args.github_output:
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            print(f"complete={str(complete).lower()}", file=output)
    else:
        raise SystemExit(0 if complete else 1)
