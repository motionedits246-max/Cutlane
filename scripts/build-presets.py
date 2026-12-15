"""Build the release catalog, individually addressed recipes and WebP preview sheets."""
import argparse
import hashlib
from io import BytesIO
import json
import math
import os
from pathlib import Path
import re
import subprocess

from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont, ImageOps

from preset_sources import ANIMATED_TRANSITIONS, ROOT, assert_complete, catalog_effects, fringe_filter, load_sources, text_motion_profiles
from canvas_previews import render as render_canvas_previews
from spatial_effects import spatial_filter
from print_effect import print_filter
SIZE = (160, 90)
COLUMNS = 5
TILES_PER_ATLAS = 50
RECIPE_DURATION_RANGE = (0.05, 30)
FFMPEG = os.environ.get("CUTLANE_PREVIEW_FFMPEG", "ffmpeg")
FONT = os.environ.get("CUTLANE_PREVIEW_FONT", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")
TITLE_MOTION = text_motion_profiles()


def json_bytes(data):
    return (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode()


def release_asset(destination, prefix, extension, data):
    filename = f"{prefix}-{hashlib.sha256(data).hexdigest()}.{extension}"
    (destination / filename).write_bytes(data)
    return filename


def art(name):
    return ImageOps.fit(Image.open(ROOT / f"public/art/{name}.webp").convert("RGB"), SIZE)


def filtered(name, filters, frames):
    frame_bytes = SIZE[0] * SIZE[1] * 3
    motion = ["-loop", "1", "-framerate", "10"] if frames > 1 else []
    sample = ",select='not(mod(n,4))'" if frames > 1 else ""
    output = subprocess.run(
        [FFMPEG, "-v", "error", "-threads", "1", *motion, "-i", str(ROOT / f"public/art/{name}.webp"),
         "-filter_threads", "1", "-vf", f"scale={SIZE[0]}:{SIZE[1]}:force_original_aspect_ratio=increase,"
         f"crop={SIZE[0]}:{SIZE[1]},{filters}{sample}", "-frames:v", str(frames), "-fps_mode", "passthrough",
         "-threads", "1", "-pix_fmt", "rgb24",
         "-f", "rawvideo", "pipe:1"], capture_output=True,
    )
    if output.returncode:
        raise ValueError(f"Cannot preview {filters}: {output.stderr.decode(errors='replace')}")
    if len(output.stdout) != frames * frame_bytes:
        raise ValueError(f"Preview rendered {len(output.stdout) // frame_bytes} of {frames} frames")
    return [Image.frombytes("RGB", SIZE, output.stdout[offset:offset + frame_bytes])
            for offset in range(0, len(output.stdout), frame_bytes)]


def transition_frame(a, b, operation, progress):
    if operation == "dissolve":
        return Image.blend(a, b, progress)
    if operation == "remove":
        return b if progress >= .5 else a
    mask = Image.new("L", SIZE)
    width, height = SIZE
    values = []
    for y in range(height):
        for x in range(width):
            u, v = x / width, y / height
            position = {
                "wipe": u, "wipe-left": 1-u, "wipe-down": v, "wipe-up": 1-v,
                "diagonal": (u+v)/2, "iris": math.hypot(2*u-1, 2*v-1)/math.sqrt(2),
                "box": max(abs(2*u-1), abs(2*v-1)), "barn": abs(2*u-1),
            }[operation]
            values.append(255 if progress > 0 and position <= progress else 0)
    mask.putdata(values)
    return Image.composite(b, a, mask)


def ease(p):
    return p * p * (3 - 2 * p)


def mask_rank(shape, n, u, v, p):
    x, y = 2 * u - 1, 2 * v - 1
    r = math.hypot(x, y)
    if shape == "angle": return (u + v*n)/(1+n)
    if shape == "clock": return (math.atan2(x,-y)/(2*math.pi)) % 1
    if shape == "radial": return r/math.sqrt(2)
    if shape == "slats": return (v*n)%1
    if shape == "slats-vertical": return (u*n)%1
    if shape == "check": return ((math.floor(u*n)+math.floor(v*n))%2+(v*n)%1)/2
    if shape == "grid": return (math.floor(u*n)+math.floor(v*n)+(u*n)%1)/(2*n-1)
    if shape == "noise":
        i, j = math.floor(u*n), math.floor(v*n)
        return (i*73+j*151+i*j*61)%251/250
    if shape == "star": return r/(1.3+.36*math.cos(n*math.atan2(x,-y)))
    if shape == "heart":
        theta = math.atan2(-y,x)
        return r/(.98+.32*math.sin(theta)+.23*math.cos(2*theta))
    if shape == "torn": return (u+n*(1+.64*math.sin(v*57)+.36*math.sin(v*219)))/(1+2*n)
    if shape == "shred": return (v+.155*(math.floor(u*n)%3))/1.31
    if shape == "split": return abs(x)
    if shape == "center-y": return abs(y)
    if shape == "edge": return 1-min(abs(x),abs(y))
    if shape == "polygon":
        sector = 2*math.pi/n
        return r*math.cos((math.atan2(y,x)+sector/2)%sector-sector/2)/math.sqrt(2)
    if shape == "dots": return math.hypot(2*((u*n)%1)-1,2*((v*n)%1)-1)/math.sqrt(2)
    if shape == "brush": return (u+n*(1+.21*math.sin(v*300)+.08*math.sin(v*1190)-.66*((math.floor(v*5)*3)%5)/4))/(1+2*n)
    if shape == "curtain": return (abs(x)+n*(1+.68*math.sin(v*math.pi)+.2*math.sin(v*3*math.pi)))/(1+2*n)
    if shape == "diamond": return (abs(x)+abs(y))/2
    if shape == "outside": return 1-r/math.sqrt(2)
    if shape == "rotating":
        c,s = math.cos(p*math.pi/2),math.sin(p*math.pi/2)
        return (abs(x*c+y*s)+abs(y*c-x*s))/2
    if shape == "blob":
        theta = math.atan2(y,x)
        return r/(1.5+n*(.66*math.sin(3*theta)+.34*math.cos(5*theta)))
    if shape == "liquid": return (v+n*(1+.7*math.sin(u*12+p*9)+.3*math.cos(u*31-p*6)))/(1+2*n)
    if shape == "ink": return min(math.hypot(u-.18,v-.35),math.hypot(u-.65,v-.15)+.08,math.hypot(u-.79,v-.73)+.14)*(1+.12*math.sin(u*81)*math.sin(v*67))/n
    raise ValueError(f"Unknown cut shape {shape}")


def transition_pose(keys, p, smooth):
    if not keys:
        return [0, 1, 1, 0, 0, 0, 1]
    for left, right in zip(keys, keys[1:]):
        if p < right[0]:
            phase = max(0, (p - left[0]) / (right[0] - left[0]))
            blend = ease(phase) if smooth else phase
            return [a + (b - a) * blend for a, b in zip(left, right)]
    return keys[-1]


def warp_transition_sample(image, keys, p, smooth):
    _, sx, sy, angle, x, y, alpha = transition_pose(keys, p, smooth)
    width, height = SIZE
    translated_x = width * (.5 + x / 100)
    translated_y = height * (.5 + y / 100)
    angle = math.radians(angle)
    co, sn = math.cos(angle), math.sin(angle)
    a, b, d, e = co / sx, sn / sx, -sn / sy, co / sy
    matrix = (a, b, width / 2 - a * translated_x - b * translated_y,
              d, e, height / 2 - d * translated_x - e * translated_y)
    output = image.convert("RGBA").transform(SIZE, Image.Transform.AFFINE, matrix,
                                               resample=Image.Resampling.BILINEAR)
    if alpha < 1:
        output.putalpha(output.getchannel("A").point(lambda value: round(value * alpha)))
    return output


def filter_sample(image, chain):
    width, height = SIZE
    pixel_format = "rgba" if image.mode == "RGBA" else "rgb24"
    output = subprocess.run(
        [FFMPEG, "-v", "error", "-filter_threads", "1", "-f", "rawvideo", "-pixel_format", pixel_format,
         "-video_size", f"{width}x{height}", "-i", "pipe:0", "-vf", chain,
         "-frames:v", "1", "-threads", "1", "-pix_fmt", pixel_format, "-f", "rawvideo", "pipe:1"],
        input=image.tobytes(), capture_output=True,
    )
    if output.returncode or len(output.stdout) != width * height * len(image.getbands()):
        raise ValueError(f"Cannot render preset preview: {output.stderr.decode(errors='replace')}")
    return Image.frombytes(image.mode, SIZE, output.stdout)


def matte_sample(source, filters, time=0):
    backing = Image.new("RGBA", SIZE, "#20283b")
    paint = ImageDraw.Draw(backing)
    for row in range(0, SIZE[1], 10):
        for col in range((row // 10 % 2) * 10, SIZE[0], 20):
            paint.rectangle((col, row, col + 9, row + 9), fill="#43546b")
    matte = Image.new("L", SIZE)
    draw = ImageDraw.Draw(matte)
    draw.rounded_rectangle((20, 12, 139, 77), radius=13, fill=255)
    for x, y, radius in ((55, 42, 2), (82, 30, 2), (92, 60, 1), (106, 57, 3), (120, 31, 1)):
        draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=0)
    foreground = source.convert("RGBA")
    foreground.putalpha(matte)
    return Image.alpha_composite(backing, filter_sample(foreground, f"setpts=PTS+{time}/TB,{filters}")).convert("RGB")


def composite_cut(outgoing, incoming, reveal):
    plate = Image.alpha_composite(Image.new("RGBA", SIZE, "black"), outgoing)
    if incoming is not None:
        if reveal < 1:
            incoming.putalpha(incoming.getchannel("A").point(lambda value: round(value * reveal)))
        plate = Image.alpha_composite(plate, incoming)
    return plate.convert("RGB")


def cut_preview(a, b, cut, p, effect_specs):
    if p <= 0: return a
    if p >= 1: return b
    mode = cut["mode"]
    if mode == "field":
        if "surfaces" in cut:
            out, incoming = cut["surfaces"]
            def face(image, shape):
                return filter_sample(image.convert("RGBA"), "format=gbrap," + spatial_filter(shape, str(p)))
            return composite_cut(face(a, out), face(b, incoming), 1)
        amount = math.sin(math.pi * p) ** cut["power"]
        if cut.get("audio"):
            amount *= .38+.61*abs(math.sin(math.pi*3.36*p))**3
        parts = ["format=gbrap"]
        if cut.get("effect"):
            effect = effect_specs[cut["effect"]]
            if effect.get("geometry"):
                parts.append(spatial_filter(effect["geometry"], str(p * cut["rate"]), str(amount)))
            if effect.get("fringe"):
                parts.append(fringe_filter(effect["fringe"], str(amount)))
        if cut.get("print"):
            parts.append(print_filter(effect_specs[cut["print"]]["print"],str(amount)))
        if cut.get("blur"):
            band = math.ceil(amount * 3) / 3
            width, height = [max(1, round(value * SIZE[1] * band / 1080)) for value in cut["blur"]]
            parts.append(f"avgblur=sizeX={width}:sizeY={height}:planes=7")
        blend_at = cut["fade"]
        reveal = float(p >= .5) if blend_at == "cut" else ease(max(0, (p - .38) / .6) if blend_at == "late" else p)
        def plate(image, direction):
            chain = parts.copy()
            if cut.get("pan") or cut.get("spin"):
                dx, dy = (value * direction for value in cut.get("pan", [0, 0]))
                turn = f"{cut.get('spin', 0) * direction}*PI/180"
                camera = {
                    "x": f"clip(.5+(u-.5)*cos({turn})+(v-.5)*sin({turn})+({dx}),0,.9999)",
                    "y": f"clip(.5+(v-.5)*cos({turn})-(u-.5)*sin({turn})+({dy}),0,.9999)",
                }
                chain.insert(2 if cut.get("effect") else 1, spatial_filter(camera, "0", str(amount)))
            return filter_sample(image.convert("RGBA"), ",".join(chain))
        return composite_cut(plate(a, 1), plate(b, -1) if reveal else None, reveal)
    if mode == "mix":
        output = []
        for channel, left, right in zip((-1,0,1),a.split(),b.split()):
            x = 1-p
            y = p
            if cut["formula"] == "additive":
                x, y = x**.66,y**.66
            else:
                y = min(1,max(0,p+channel*.26*math.sin(math.pi*p)))
                x = 1-y
            component = Image.new("L",SIZE)
            component.putdata([round(min(255,before*x+after*y)) for before,after in zip(left.getdata(),right.getdata())])
            output.append(component)
        return Image.merge("RGB",output)
    if mode == "edit":
        return a if p < .5 else b
    if mode == "luma":
        plate = a.convert("L")
        source = cut.get("source")
        if source:
            w,h = SIZE
            plate = Image.new("L",SIZE)
            draw = ImageDraw.Draw(plate)
            if source in ("shape","path"):
                count = 5 if source == "path" else 4
                points = [(w*.5 + (14+66*p)*math.cos(math.pi*.5+i*2*math.pi/count),
                           h*.5 + (9+43*p)*math.sin(math.pi*.5+i*2*math.pi/count)) for i in range(count)]
                draw.polygon(points,fill=255)
            elif source == "text":
                font = ImageFont.truetype(FONT,round(20+7*p))
                draw.text((w/2,h/2),"CUTLANE",font=font,anchor="mm",fill=255)
            elif source == "sky":
                draw.polygon([(0,h*.43),(w*.25,h*.32),(w*.48,h*.37),(w*.69,h*.23),(w,h*.30),(w,0),(0,0)],fill=255)
            elif source == "depth":
                plate.putdata([round(255*(.15+.85*(y/h))) for y in range(h) for _ in range(w)])
            elif source in ("image","asset"):
                plate = b.convert("L").filter(ImageFilter.GaussianBlur(2 if source == "asset" else .5))
            else:
                shift = w * .12 * (p-.48) if source == "tracked" else 0
                draw.rounded_rectangle((w*.28+shift,h*.26,w*.72+shift,h*.74),radius=round(h*.21),fill=255)
        ranks = (0.5 + ((value if cut["reverse"] else 1-value) - 0.5) * cut["span"]
                 for value in (sample / 255 for sample in plate.getdata()))
        values = (max(0,min(1,(p*(1+cut["soft"])-rank)/cut["soft"])) for rank in ranks)
        alpha = Image.new("L",SIZE)
        alpha.putdata([round(255*(cut["blend"]*p+(1-cut["blend"])*value)) for value in values])
        return Image.composite(b,a,alpha)
    if mode == "grade":
        weight = math.sin(math.pi*p)
        curve = cut["curve"]
        if curve == "flash": weight = 1 if .44 <= p <= .66 else 0
        elif curve == "strobe": weight *= .16+.84*abs(math.cos(math.pi*3*(p-.1)))**7
        elif curve == "flicker": weight *= .27+.73*math.cos(math.pi*2.3*p)**2
        elif curve == "pulse": weight *= .4+.6*math.sin(math.pi*2*p)**2
        elif curve == "attack": weight = 1-abs(p-.48)*(2.25 if p<.48 else 2)
        clamp = lambda value: min(1,max(0,value))
        amount = clamp(weight)**cut["power"]
        look = cut["look"]
        switch = cut["switch"]
        reveal = float(p >= .5) if switch == "cut" else ease(clamp((p-.38)/.6) if switch == "late" else p)
        saturation = look.get("sat",0) * amount
        color = ImageColor.getrgb("#"+look.get("wash","000000"))
        wash = look.get("washStrength",0) * amount
        tables = []
        for channel in range(3):
            tint = 1 + (look.get("tint",[1,1,1])[channel]-1)*amount
            for sample in range(256):
                value = clamp((sample/255-.5)*(1+look.get("contrast",0)*amount)+.5)
                value = clamp(value**(2**(look.get("gamma",0)*amount))*2**(look.get("gain",0)*amount)+look.get("lift",0)*amount)
                if "levels" in look: value += (round(value*(look["levels"]-1))/(look["levels"]-1)-value)*amount
                if "threshold" in look: value += (int(value>=look["threshold"])-value)*amount
                if "solarize" in look and value >= 1-(1-look["solarize"])*amount: value += (1-2*value)*amount
                value += (1-2*value)*look.get("invert",0)*amount
                tables.append(round(255*clamp(value*tint*(1-wash)+color[channel]/255*wash)))
        def grade(image):
            if saturation:
                image = Image.blend(image,image.convert("L").convert("RGB"),saturation)
            return image.point(tables)
        return Image.blend(grade(a),grade(b),reveal)
    if mode == "dip":
        field = Image.new("RGB", SIZE, "#" + cut["color"])
        midpoint = (1-cut["hold"])/2
        if p < midpoint: return Image.blend(a,field,p/midpoint)
        return Image.blend(field,b,max(0,(p+midpoint-1)/midpoint))
    if mode == "transform":
        smooth = cut["curve"] == "smooth"
        plate = warp_transition_sample(a, cut["exit"], p, smooth)
        layer = warp_transition_sample(b, cut["enter"], p, smooth)
        return Image.alpha_composite(plate, layer).convert("RGB")
    if mode == "blend":
        return Image.blend(a,b,ease(p) if cut["curve"] == "smooth" else p)
    if mode == "slide":
        p = ease(p) if cut["smooth"] else p
        dx, dy = cut["x"] * SIZE[0], cut["y"] * SIZE[1]
        plate = Image.new("RGB", SIZE)
        plate.paste(a,(round(-dx*p),round(-dy*p)) if cut["push"] else (0,0))
        plate.paste(b,(round(dx*(1-p)),round(dy*(1-p))))
        return plate
    if mode != "mask":
        raise ValueError(f"Unknown cut mode {mode}")
    w,h = SIZE
    matte = Image.new("L", SIZE)
    soft = cut["soft"]
    values = [mask_rank(cut["shape"],cut["amount"],i/w,j/h,p) for j in range(h) for i in range(w)]
    matte.putdata([round(255*max(0,min(1,(p*(1+soft)-val)/soft))) if soft else 255*int(val<=p) for val in values])
    return Image.composite(b,a,matte)


def title_pose(recipe, progress):
    values = dict(x=recipe.get("x",0),y=recipe["y"],scale=100,rotation=0,opacity=100)
    keys = recipe.get("keys", [])
    if not keys: return values
    time = progress * (keys[-1]["at"] or .01)
    for field, initial in values.items():
        previous_time, previous = 0, initial
        for key in (key for key in keys if field in key):
            end, target = key["at"], key[field]
            if end > time:
                previous += (target-previous) * ease((time-previous_time)/(end-previous_time))
                break
            previous_time, previous = end, target
        values[field] = previous
    return values


def title_motion_frame(base, recipe, settings, progress):
    spec = TITLE_MOTION[settings["id"]]
    plate = Image.blend(base, Image.new("RGB", SIZE, "#05141c"), .62).convert("RGBA")
    layer = Image.new("RGBA", SIZE)
    w, h = SIZE
    font_size = recipe["size"] * h / 100
    ink = ImageColor.getrgb(settings.get("tint", spec.get("color", recipe["color"])))
    lines = recipe["sample"].split("\n") if spec["unit"] == "line" else [recipe["sample"]]
    duration = spec["seconds"]
    typing = spec.get("typing")
    if typing:
        parts = lines[0].splitlines(keepends=True) if typing == "lines" else list(lines[0])
        lines[0] = "".join(parts[:int(len(parts)*progress)])
        if spec.get("cursor"):
            lines[0] += "▮" if typing == "lines" else "▏"
    extra = spec["stagger"] * (len(lines) - 1)
    clock = progress * (duration + extra)
    phase = progress
    width = 1
    tilt = 0
    for index, line in enumerate(lines):
        p = max(0, min(1, (clock - spec["stagger"] * index) / duration))
        phase = {"out": 1 - (1-p)**3, "in": p**3, "smooth": ease(p)}.get(spec["ease"],p)
        def field(name, rest=0):
            track = spec["tracks"].get(name)
            if not track: return rest
            for (a, start), (b, end) in zip(track, track[1:]):
                if phase < b: return start + (end - start) * max(0, (phase-a)/(b-a))
            return track[-1][1]
        width = max(.01, field("width", 1))
        tilt = field("tilt")
        draw = ImageDraw.Draw(layer)
        font_path = str(Path(FONT).with_name("DejaVuSansMono-Bold.ttf")) if recipe.get("visual", {}).get("font") == "mono" else FONT
        font = ImageFont.truetype(font_path, max(1, round(font_size * field("scale", 1))))
        x = w*((.2 if typing else .5)+recipe.get("x",0)/100+field("travel")) + field("x")*h/1080
        anchor = "lm" if typing else "mm"
        y = h*(.5+recipe["y"]/100) + (index-(len(lines)-1)/2) * font_size * 1.15
        y += field("y") * h/1080 + field("rise") * font_size * 1.15
        alpha = round(255 * max(0, min(1, field("alpha", 1))))
        if field("shadow"):
            draw.multiline_text((x, y+font_size*.15), line, font=font, fill=(23,16,20,round(alpha*field("shadow"))), anchor="mm")
        rgb = field("rgb")
        if rgb:
            distance = max(1, round(rgb*6*h/1080))
            for sign, color in [(-1,(255,50,85)),(1,(26,204,236))]:
                draw.multiline_text((x+sign*distance,y),line,font=font,fill=(*color,round(alpha*rgb)),anchor="mm")
        if spec.get("style") == "neon":
            glow = Image.new("RGBA", SIZE)
            ImageDraw.Draw(glow).multiline_text((x,y),line,font=font,fill=(*ink,round(alpha*.72*field("glow",1))),anchor="mm",stroke_width=1)
            layer = Image.alpha_composite(layer,glow.filter(ImageFilter.GaussianBlur(1.9)))
            draw = ImageDraw.Draw(layer)
        draw.multiline_text((x,y),line,font=font,fill=(*ink,alpha),anchor=anchor)
        blur = field("blur") * h/1080
        if blur:
            layer = layer.convert("RGBa").filter(ImageFilter.GaussianBlur(blur)).convert("RGBA")
    if width != 1 or tilt:
        cosine = max(.006,math.cos(math.radians(tilt)))
        slope = math.sin(math.radians(tilt))/(.36*h)
        cx, cy = w/2, h/2+.575*font_size
        offset = cosine - slope*cy
        matrix = (cosine/width/offset, cx*slope/offset, cx-cx*cosine/width/offset,
                  0, (1+cy*slope)/offset, cy-cy/offset, 0, slope/offset)
        layer = layer.transform(SIZE,Image.Transform.PERSPECTIVE,matrix,resample=Image.Resampling.BILINEAR)
    shape = spec.get("shape")
    if shape:
        pixels = layer.load()
        for y in range(h):
            for x in range(w):
                r,g,b,a = pixels[x,y]
                if not a: continue
                u,v = x/w,y/h
                if shape == "wipe":
                    amount = 1 if phase == 1 else int(0 < phase and u <= phase)
                    if spec["phase"] == "exit": amount = 1 - amount
                elif shape == "baseline": amount = int(v <= .5+font_size*.575/h)
                elif shape == "scanlines": amount = 1 if v%.004 < .0024 else .44
                elif shape == "spot":
                    radius = .05+.95*phase
                    amount = 1 if phase == 1 else max(0,min(1,(1-math.hypot((u-.05-.9*phase)/radius,(v-.5)/(1.5*radius)))/.25))
                elif shape == "shine":
                    gain = .85*max(0,1-abs(u+math.tan(math.radians(22))*(v-.5)-(1.32*phase-.16))/.14)
                    r,g,b = (round(channel+(255-channel)*gain) for channel in (r,g,b))
                    amount = 1
                else:
                    raise ValueError(f"Unknown text animation shader {shape}")
                pixels[x,y] = r,g,b,round(a*amount)
    return Image.alpha_composite(plate,layer).convert("RGB")


def text_frame(base, recipe, progress):
    pose = title_pose(recipe, progress)
    visual = recipe.get("visual", {})
    if visual.get("animation"):
        return title_motion_frame(base, recipe, visual["animation"], progress)
    x, y = .5 + pose["x"]/100, .5 + pose["y"]/100
    size = recipe["size"] * SIZE[1] * pose["scale"] / 10000
    alpha = pose["opacity"]/100
    motion = recipe.get("motion")
    if motion == "scale":
        size *= max(.1, progress)
    if motion == "slide":
        x -= (1-progress) * .7
    if motion in ("rise", "drop"):
        y += (1-progress) * (.18 if motion == "rise" else -.18)
        alpha = progress
    if visual.get("scrollPeriod"):
        x += 1.1 - 2.2 * progress
    if motion == "roll":
        y += (.5-progress)*1.5
    plate = Image.new("RGB", SIZE, visual["plate"]) if visual.get("plate") else Image.blend(base, Image.new("RGB", SIZE, "#05141c"), .62)
    layer = Image.new("RGBA", SIZE)
    draw = ImageDraw.Draw(layer)
    font_path = str(Path(FONT).with_name("DejaVuSansMono-Bold.ttf")) if visual.get("font") == "mono" else FONT
    font = ImageFont.truetype(font_path, max(1, round(size)))
    center = (SIZE[0]*x, SIZE[1]*y)
    sample = recipe["sample"]
    counter = visual.get("count")
    if counter == "timestamp":
        sample = f"00:00:{int(progress * recipe['duration']):02}"
    elif counter == "countdown":
        sample = str(max(0, int(sample)-int(progress * recipe["duration"])))
    elif counter == "counter":
        sample = str(round(int(sample) * min(1, progress*recipe["duration"]/1.2)))
    reveal = visual.get("reveal")
    if reveal == "decode":
        step = min(24, int(progress * 24))
        locked = len(sample) * step // 24
        glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        sample = "".join(character if index < locked or character.isspace()
                         else glyphs[(index * 17 + step * 11) % len(glyphs)] for index, character in enumerate(sample))
        center = (SIZE[0]*(x-.3), center[1])
    elif reveal and reveal != "stagger":
        parts = sample.splitlines(keepends=True) if reveal == "lines" else re.findall(r"\S+\s*|\s+",sample) if reveal == "words" else list(sample)
        count = int(len(parts)*progress)
        sample = "".join(parts[:len(parts)-count if reveal == "erase" else count])
        center = (SIZE[0]*(x-.3), center[1])
    anchor = "lm" if reveal and reveal != "stagger" else "mm"
    if recipe.get("box") and sample:
        l,t,r,b = draw.multiline_textbbox(center,sample,font=font,anchor=anchor,align="center")
        draw.rectangle((l-4,t-3,r+4,b+3),fill=visual.get("boxColor",(0,0,0,184)))
    style = visual.get("style")
    fill = recipe["color"]
    if style in ("shadow", "extrude", "sticker"):
        depth = 4 if style == "extrude" else 2
        for step in range(depth,0,-1):
            draw.multiline_text((center[0]+step,center[1]+step),sample,font=font,fill="#352831",anchor=anchor)
    elif style == "rgb":
        for dx,color in [(-2,"#ff3355"),(2,"#16ecec")]:
            draw.multiline_text((center[0]+dx,center[1]),sample,font=font,fill=color,anchor=anchor)
    stroke = int(bool(recipe.get("outline") or style in ("stroke","sticker","neon","glow")))
    outline = "#ffffff" if style == "sticker" else fill if style in ("stroke", "neon", "glow") else "#000000"
    if style == "stroke":
        rgb = Image.new("RGB",(1,1),fill).getpixel((0,0))
        fill = (*rgb,0)
    if reveal == "stagger":
        lines = sample.split("\n")
        for index, line in enumerate(lines):
            delay = .65 * index / max(1, len(lines) - 1)
            opacity = max(0, min(1, (progress - delay) / .35))
            down = (index - (len(lines)-1)/2) * 1.15 * size
            color = (*ImageColor.getrgb(fill), round(opacity * 255))
            draw.text((center[0], center[1]+down),line,font=font,fill=color,anchor=anchor)
    elif visual.get("layout") == "headline" and "\n" in sample:
        headline, detail = sample.split("\n",1)
        draw.multiline_text((center[0],center[1]-.29*size), headline, font=font, fill=fill, anchor=anchor, align="center", stroke_width=stroke, stroke_fill=outline)
        smaller=ImageFont.truetype(font_path,max(1,round(size*.55)))
        draw.multiline_text((center[0],center[1]+.49*size),detail,font=smaller,fill=fill,anchor=anchor,align="center")
    else:
        draw.multiline_text(center,sample,font=font,fill=fill,anchor=anchor,align="center",stroke_width=stroke,stroke_fill=outline)
    if pose["rotation"]:
        layer=layer.rotate(-pose["rotation"],resample=Image.Resampling.BICUBIC,center=center)
    if style == "underline":
        left, _, right, bottom = draw.multiline_textbbox(center, sample, font=font, anchor=anchor, align="center")
        draw.line((left,bottom+2,right,bottom+2),fill=recipe["color"],width=1)
    axis = visual.get("axis")
    if axis:
        factor = 1 / max(.01, ease(progress))
        sx, sy = (factor, 1) if axis == "width" else (1, factor)
        layer = layer.transform(SIZE, Image.Transform.AFFINE,
            (sx,0,center[0]*(1-sx),0,sy,center[1]*(1-sy)),resample=Image.Resampling.BILINEAR)
    mask = visual.get("mask")
    if mask:
        phase = 1 - progress if mask == "erase" else progress
        channel = layer.getchannel("A")
        rendered = []
        for k, original in enumerate(channel.getdata()):
            u, v = (k % SIZE[0]) / SIZE[0], (k // SIZE[0]) / SIZE[1]
            threshold = {
                "left":u, "erase":u, "right":1-u, "up":1-v, "down":v, "scan":v,
                "diagonal":(u+v)/2, "iris":math.hypot(2*u-1,2*v-1)/math.sqrt(2),
                "curtain":abs(2*u-1), "shutter":(8*v)%1,
            }[mask]
            if phase <= 0: coverage = 0
            elif phase >= 1: coverage = 1
            elif mask == "scan": coverage = max(0,min(1,(1.05*phase-threshold)/.05))
            else: coverage = int(phase>=threshold)
            rendered.append(round(coverage*original))
        channel.putdata(rendered)
        layer.putalpha(channel)
    if alpha < 1:
        layer.putalpha(layer.getchannel("A").point(lambda p: round(p*alpha)))
    if visual.get("blurIn"):
        strength = 1 - math.floor(progress * 6) / 6
        layer = layer.convert("RGBa").filter(ImageFilter.GaussianBlur(SIZE[1] * .008 * strength ** 2)).convert("RGBA")
    return Image.alpha_composite(plate.convert("RGBA"), layer).convert("RGB")


def animation_frame(base, recipe, progress):
    if recipe["enter"] and recipe["exit"]:
        amount = min(1, progress*4, (1-progress)*4)
    else:
        amount = progress if recipe["enter"] else 1-progress
    dark = Image.new("RGB", SIZE, "#070c11")
    if recipe["style"] == "fade":
        return Image.blend(dark, base, amount)
    size = tuple(round(d*(.6 + .4*amount)) for d in SIZE)
    dark.paste(base.resize(size, Image.Resampling.LANCZOS),
               tuple((d-s)//2 for d, s in zip(SIZE, size)))
    return dark


def build(destination, require_complete=False, legacy_v5=False):
    recipes, cut_specs, plans = load_sources()
    if require_complete:
        assert_complete(recipes, plans)
    if legacy_v5:
        # The shared v5 catalog is also consumed by already-installed clients
        # that cannot execute Creator Pack v1's compiled renderers.
        for kind, entries in plans.items():
            new_ids = {entry["id"] for entry in entries if entry["category"].startswith("Creator Pack · ")}
            plans[kind] = [entry for entry in entries if entry["id"] not in new_ids]
            for key in new_ids:
                recipes[kind].pop(key, None)
                if kind == "transition":
                    cut_specs.pop(key, None)
    advanced = {key: recipe for key, recipe in recipes["text"].items()
                if TITLE_MOTION.get(recipe.get("visual", {}).get("animation", {}).get("id", ""), {}).get("renderer") == "canvas"}
    advanced["e252"] = dict(sample="3D TEXT", duration=3.4, size=11, color="#f3cb91",
                            visual=dict(animation=dict(id="x116", options=dict(depth=43))))
    effect_specs = catalog_effects()
    programs = {key: dict(program=True, duration=3.4) for key, spec in effect_specs.items() if spec.get("program")}
    programs.update({key: dict(program=True, cut=True, duration=spec["duration"]) for key, spec in cut_specs.items() if spec.get("program")})
    raster = {key: dict(raster=True) for key, spec in effect_specs.items() if spec.get("frame") and key in recipes["effect"]}
    scenes = {key: dict(scene=spec["scene"], duration=spec["duration"])
              for key, spec in cut_specs.items() if spec.get("scene")}
    clip_motion = {key: dict(clipMotion=True, duration=record["duration"])
                   for key, record in recipes["animation"].items() if isinstance(record, dict)}
    pictures = render_canvas_previews({**advanced, **programs, **raster, **scenes},
                                      art("color") if raster or scenes else None, art("photo") if scenes else None)
    pictures.update(render_canvas_previews(clip_motion, art("motion")))
    destination.mkdir(parents=True, exist_ok=True)
    names = {
        "chapter-card": "Chapter Card · Simple", "iris-open": "Iris Open", "center-wipe": "Center Wipe",
        "glow": "Soft Glow", "blur": "Lens Blur", "detail": "Detail", "warmth": "Heat",
        "cold": "Cold Shift", "wash": "Color Wash", "dark": "Low Light", "half-tone": "Soft Monochrome",
    }
    a, b, motion, photo = (art(name) for name in ("color", "photo", "motion", "coast"))
    moving_effects = {"e252"} | {key for key, definition in effect_specs.items()
                      if definition.get("particles") or definition.get("pulse") or definition.get("program") or definition.get("audio") or definition.get("frame")
                      or any(glow.get("pulse") for glow in definition.get("glow", []))
                      or definition.get("silhouette", {}).get("drift") or definition.get("geometry", {}).get("dynamic")}
    atlases = {}
    for kind, definitions in recipes.items():
        index = {entry["id"]: entry for entry in plans[kind]}
        folder = destination / kind
        folder.mkdir(exist_ok=True)
        atlases[kind] = []
        items = list(definitions.items())
        if kind == "effect":
            static = [entry for entry in items if entry[0] not in moving_effects]
            moving = [entry for entry in items if entry[0] in moving_effects]
            items = static + moving
        else:
            static = [] if kind in ("animation", "transition", "text") else items
        for tile, (key, record) in enumerate(items):
            animated = tile >= len(static)
            page_offset = tile - (len(static) if animated else 0)
            end = len(items) if animated else len(static)
            page_tile = page_offset % TILES_PER_ATLAS
            remaining = min(TILES_PER_ATLAS, end - tile)
            frames = 4 if animated else 1
            if page_tile == 0:
                page_entries = []
                bundle = bytearray()
                cols = min(COLUMNS, remaining)
                rows = math.ceil(remaining / cols)
                atlas = Image.new("RGB", (cols * frames * SIZE[0], rows * SIZE[1]), "#10171b")
            name, category = names.get(key), "Cutlane"
            if kind == "animation":
                if key in clip_motion:
                    recipe = record
                    backing = Image.new("RGBA", SIZE, "#172027")
                    sample = [Image.alpha_composite(backing, frame).convert("RGB") for frame in pictures[key]]
                else:
                    name, category, style, enter, exit_ = record
                    recipe = dict(duration=.65, style=style, enter=enter, exit=exit_)
                    sample = [animation_frame(motion, recipe, progress) for progress in (0, .35, .75, 1)]
            elif kind == "transition":
                operation, duration = record
                spec = cut_specs.get(operation)
                if spec and spec["mode"] == "edit" and 0 < duration < RECIPE_DURATION_RANGE[0]:
                    # The catalog needs a supported nominal duration. The editor chooses the cut length in frames.
                    duration = RECIPE_DURATION_RANGE[0]
                recipe = dict(operation=operation, duration=duration)
                progress_steps = (0, .37, .53, 1) if spec and spec["mode"] == "grade" else (0, .3, .6, 1)
                if key in scenes:
                    sample = [image.convert("RGB") for image in pictures[key]]
                else:
                    sample = [
                        cut_preview(a, b, spec, progress, effect_specs) if spec else transition_frame(a, b, operation, progress)
                        for progress in progress_steps
                    ]
                if key in programs:
                    sample = [Image.alpha_composite(base.convert("RGBA"), overlay).convert("RGB")
                              for base, overlay in zip(sample, pictures[key])]
            elif kind == "text":
                recipe = record
                if key in pictures:
                    plate = Image.blend(photo, Image.new("RGB", SIZE, "#05141c"), .62).convert("RGBA")
                    sample = [Image.alpha_composite(plate, image).convert("RGB") for image in pictures[key]]
                else:
                    sample = [text_frame(photo, recipe, progress) for progress in (0, .42, .72, 1)]
            else:
                if kind == "filter":
                    name, category, filters = record
                    operation = key
                else:
                    operation, filters = record
                recipe = dict(operation=operation, duration=4)
                if key in programs:
                    sample = [Image.alpha_composite(a.convert("RGBA"), overlay).convert("RGB") for overlay in pictures[key]]
                elif key == "e252":
                    sample = [Image.alpha_composite(photo.convert("RGBA"), frame).convert("RGB") for frame in pictures[key]]
                elif key in raster:
                    slate = Image.new("RGBA", SIZE, "#17212a")
                    sample = [Image.alpha_composite(slate, frame).convert("RGB") for frame in pictures[key]]
                else:
                    matte = effect_specs.get(key, {}).get("matte") or effect_specs.get(key, {}).get("silhouette")
                    sample = [matte_sample(a, filters, frame * .4) for frame in range(frames)] if matte else filtered("color", filters, frames)
            if key not in index:
                if not name:
                    raise ValueError(f"Unknown preset {kind}/{key}")
                index[key] = dict(id=key, kind=kind, name=name, category=category)
                plans[kind].append(index[key])
            if not RECIPE_DURATION_RANGE[0] <= recipe["duration"] <= RECIPE_DURATION_RANGE[1]:
                raise ValueError(f"Preset {kind}/{key} has unsupported duration {recipe['duration']} s.")
            raw = json_bytes(recipe)
            if len(raw) > 8192:
                raise ValueError(f"Preset {key} exceeds the recipe size limit.")
            entry = index[key]
            entry.update(tile=page_tile, atlas=len(atlases[kind]),
                         package=f"recipe-{hashlib.sha256(raw).hexdigest()}.json",
                         offset=len(bundle), length=len(raw))
            bundle.extend(raw)
            page_entries.append(entry)
            # Fade In and Fade Out are clip animations in the source transition plan.
            if kind == "animation" and key in ANIMATED_TRANSITIONS:
                entry = next(entry for entry in plans["transition"] if entry["id"] == key)
                index[key]["description"] = entry["description"]
                plans["transition"].remove(entry)
            for frame, image in enumerate(sample):
                atlas.paste(image, (((page_tile % cols) * frames + frame) * SIZE[0], (page_tile // cols) * SIZE[1]))
            if page_tile == TILES_PER_ATLAS - 1 or tile == end - 1:
                packed = release_asset(folder, "recipes", "bin", bundle)
                for item in page_entries:
                    item["bundle"] = packed
                data = BytesIO()
                atlas.save(data, format="WEBP", quality=83, method=6)
                atlases[kind].append(dict(file=release_asset(folder, "atlas", "webp", data.getvalue()),
                                          columns=cols, rows=rows, frames=frames))
    entries = [item for group in plans.values() for item in group]
    (destination / "catalog.json").write_bytes(json_bytes(dict(version=4, entries=entries, atlases=atlases)))
    print(f"{sum('package' in e for e in entries)} downloadable presets, {len(entries)} catalog entries")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--require-complete", action="store_true", help="Reject packs missing any of the 1,200 requested presets.")
    parser.add_argument("--legacy-v5", action="store_true", help="Keep shared downloads compatible with installed v5 clients.")
    args = parser.parse_args()
    build(args.destination, args.require_complete, args.legacy_v5)
