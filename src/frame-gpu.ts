import type { Cube } from "./frame-effects";
import type { MatteRefinement } from "./matte-refinement";

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type GpuFrameEffect =
  | { kind: "lut"; cube: Cube; amount: number }
  | ({ kind: "matte-refine" } & MatteRefinement)
  | { kind: "denoise"; amount: number }
  | { kind: "restore"; amount: number }
  | { kind: "luma"; threshold: number; softness: number; white: boolean }
  | { kind: "chroma"; color: [number, number, number]; threshold: number; softness: number };

const vertex = `#version 300 es
in vec2 corner;
out vec2 uv;
void main() {
  uv = corner;
  gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
}`;

const fragment = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform sampler2D frameTexture;
uniform sampler3D cubeTexture;
uniform int mode;
uniform vec3 cubeMin;
uniform vec3 cubeMax;
uniform int cubeSize;
uniform float gain;
uniform float limit;
uniform float softness;
uniform bool white;
uniform vec3 keyColor;
in vec2 uv;
out vec4 color;

vec3 lookup(vec3 value) {
  float last = float(cubeSize - 1);
  vec3 at = clamp((value - cubeMin) / (cubeMax - cubeMin), 0.0, 1.0) * last;
  ivec3 low = ivec3(floor(at));
  ivec3 high = min(low + 1, ivec3(cubeSize - 1));
  vec3 f = fract(at);
  vec3 x00 = mix(texelFetch(cubeTexture, low, 0).rgb,
    texelFetch(cubeTexture, ivec3(high.x, low.yz), 0).rgb, f.x);
  vec3 x10 = mix(texelFetch(cubeTexture, ivec3(low.x, high.y, low.z), 0).rgb,
    texelFetch(cubeTexture, ivec3(high.xy, low.z), 0).rgb, f.x);
  vec3 x01 = mix(texelFetch(cubeTexture, ivec3(low.xy, high.z), 0).rgb,
    texelFetch(cubeTexture, ivec3(high.x, low.y, high.z), 0).rgb, f.x);
  vec3 x11 = mix(texelFetch(cubeTexture, ivec3(low.x, high.yz), 0).rgb,
    texelFetch(cubeTexture, high, 0).rgb, f.x);
  return mix(mix(x00, x10, f.y), mix(x01, x11, f.y), f.z);
}

void main() {
  vec4 pixel = texture(frameTexture, uv);
  if (mode == 0) {
    pixel.rgb = mix(pixel.rgb, lookup(pixel.rgb), gain);
  } else if (mode == 1) {
    float light = dot(pixel.rgb, vec3(.2126, .7152, .0722));
    float score = white ? 1.0 - light : light;
    pixel.a *= smoothstep(limit, limit + softness, score);
  } else if (mode == 3 || mode == 5) {
    vec2 stepSize = 1.0 / vec2(textureSize(frameTexture, 0));
    vec3 weights = vec3(.2126, .7152, .0722);
    float light = dot(pixel.rgb, weights);
    float tolerance = (.045 + .14 * gain) * mix(1.0, .5, light);
    vec3 sum = pixel.rgb * 2.0;
    float samples = 2.0;
    for (int axis = 0; axis < 4; ++axis) {
      vec2 offset = axis < 2 ? vec2(stepSize.x * (axis == 0 ? -1.0 : 1.0), 0.0)
        : vec2(0.0, stepSize.y * (axis == 2 ? -1.0 : 1.0));
      vec4 neighbor = texture(frameTexture, uv + offset);
      float difference = abs(dot(neighbor.rgb, weights) - light);
      float weight = max(0.0, 1.0 - difference / tolerance) * neighbor.a;
      sum += weight * neighbor.rgb;
      samples += weight;
    }
    vec3 average = sum / samples;
    if (mode == 5) {
      vec3 details = clamp(pixel.rgb - average, vec3(-.04), vec3(.04));
      pixel.rgb = clamp(pixel.rgb + details * (1.8 * gain), 0.0, 1.0);
    } else {
      pixel.rgb = mix(pixel.rgb, average, gain);
    }
  } else if (mode == 4) {
    vec2 dimensions = vec2(textureSize(frameTexture, 0));
    vec2 stepSize = max(1.0, round(max(.35, min(dimensions.x, dimensions.y) / 420.0) *
      (1.0 + 3.0 * abs(limit) + 2.0 * gain))) / dimensions;
    vec3 lightWeights = vec3(.2126, .7152, .0722);
    float center = dot(pixel.rgb, lightWeights);
    float lo = pixel.a;
    float hi = pixel.a;
    vec3 nearest = pixel.rgb;
    float weighted = 4.0 * pixel.a;
    float weights = 4.0;
    float sum = 0.0;
    for (int y = -1; y <= 1; ++y) for (int x = -1; x <= 1; ++x) {
      vec4 samplePixel = texture(frameTexture, uv + vec2(float(x), float(y)) * stepSize);
      lo = min(lo, samplePixel.a);
      if (samplePixel.a > hi) {
        hi = samplePixel.a;
        nearest = samplePixel.rgb;
      }
      float weight = max(.1, 1.0 - abs(dot(samplePixel.rgb, lightWeights) - center) * 2.125);
      weighted += weight * samplePixel.a;
      weights += weight;
      sum += samplePixel.a;
    }
    if (lo != hi) {
      float alpha = clamp(mix(pixel.a, limit < 0.0 ? lo : hi, abs(limit)) +
        (weighted / weights - pixel.a) * softness + (sum / 9.0 - pixel.a) * gain, 0.0, 1.0);
      if (alpha > pixel.a) pixel.rgb = mix(pixel.rgb, nearest, (alpha - pixel.a) / alpha);
      pixel.a = alpha;
    }
  } else {
    float distanceToKey = distance(pixel.rgb, keyColor);
    float edge = softness > 0.0 ? clamp((distanceToKey - limit) / softness, 0.0, 1.0)
      : (distanceToKey > limit ? 1.0 : 0.0);
    pixel.a *= edge;
  }
  color = pixel;
}`;

export function createGpuFrameEffects() {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", {
    alpha: true, premultipliedAlpha: false, antialias: false, depth: false, stencil: false,
  });
  if (!gl) return;
  const program = gl.createProgram(), vertices = gl.createBuffer(), input = gl.createTexture(), lookup = gl.createTexture();
  if (!program || !vertices || !input || !lookup) return;
  const failure = () => { gl.getExtension("WEBGL_lose_context")?.loseContext(); return undefined; };
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return failure();
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return failure();
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return failure();
  gl.useProgram(program);
  gl.disable(gl.DITHER);
  const location = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    mode: location("mode"), cubeSize: location("cubeSize"), min: location("cubeMin"), max: location("cubeMax"),
    gain: location("gain"), limit: location("limit"), softness: location("softness"),
    white: location("white"), keyColor: location("keyColor"),
  };
  gl.uniform1i(location("frameTexture"), 0);
  gl.uniform1i(location("cubeTexture"), 1);
  const position = gl.getAttribLocation(program, "corner");
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  function configure(target: number, texture: WebGLTexture) {
    gl!.bindTexture(target, texture);
    gl!.texParameteri(target, gl!.TEXTURE_MIN_FILTER, gl!.NEAREST);
    gl!.texParameteri(target, gl!.TEXTURE_MAG_FILTER, gl!.NEAREST);
    gl!.texParameteri(target, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
    gl!.texParameteri(target, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
  }
  gl.activeTexture(gl.TEXTURE0);
  configure(gl.TEXTURE_2D, input);
  gl.activeTexture(gl.TEXTURE1);
  configure(gl.TEXTURE_3D, lookup);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA32F, 1, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array([0, 0, 0, 1]));
  const maximum = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const cubeMaximum = gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) as number;
  let appliedCube: Cube | undefined;

  return {
    paint(context: Context, effect: GpuFrameEffect) {
      const { width, height } = context.canvas;
      if (gl.isContextLost() || !width || !height || width > maximum || height > maximum) return false;
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, context.canvas);

      if (effect.kind === "lut") {
        const { cube, amount } = effect;
        if (!Number.isFinite(amount) || cube.size < 2 || cube.size > cubeMaximum || cube.data.length !== cube.size ** 3 * 3) return false;
        if (cube !== appliedCube) {
          const rgba = new Float32Array(cube.size ** 3 * 4);
          for (let i = 0, j = 0; i < cube.data.length; i += 3, j += 4) {
            rgba[j] = cube.data[i]; rgba[j + 1] = cube.data[i + 1]; rgba[j + 2] = cube.data[i + 2]; rgba[j + 3] = 1;
          }
          gl.activeTexture(gl.TEXTURE1);
          gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA32F, cube.size, cube.size, cube.size, 0, gl.RGBA, gl.FLOAT, rgba);
          if (gl.getError() !== gl.NO_ERROR) return false;
          appliedCube = cube;
        }
        gl.uniform1i(uniforms.mode, 0);
        gl.uniform1i(uniforms.cubeSize, cube.size);
        gl.uniform3fv(uniforms.min, cube.min);
        gl.uniform3fv(uniforms.max, cube.max);
        gl.uniform1f(uniforms.gain, amount);
      } else if (effect.kind === "denoise" || effect.kind === "restore") {
        gl.uniform1i(uniforms.mode, effect.kind === "denoise" ? 3 : 5);
        gl.uniform1f(uniforms.gain, effect.amount);
      } else if (effect.kind === "matte-refine") {
        gl.uniform1i(uniforms.mode, 4);
        gl.uniform1f(uniforms.gain, effect.feather);
        gl.uniform1f(uniforms.limit, effect.expansion);
        gl.uniform1f(uniforms.softness, effect.smoothness);
      } else {
        gl.uniform1i(uniforms.mode, effect.kind === "luma" ? 1 : 2);
        gl.uniform1f(uniforms.limit, effect.threshold);
        gl.uniform1f(uniforms.softness, effect.softness);
        if (effect.kind === "luma") gl.uniform1i(uniforms.white, Number(effect.white));
        else gl.uniform3fv(uniforms.keyColor, effect.color);
      }
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.getError() !== gl.NO_ERROR) return false;
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = 1;
      context.globalCompositeOperation = "copy";
      context.filter = "none";
      context.drawImage(canvas, 0, 0);
      context.restore();
      return true;
    },
    dispose: failure,
  };
}

let shared: ReturnType<typeof createGpuFrameEffects> | null;
export function paintGpuFrameEffect(context: Context, effect: GpuFrameEffect) {
  try {
    if (shared === undefined) shared = createGpuFrameEffects() ?? null;
    return shared?.paint(context, effect) ?? false;
  } catch {
    shared = null;
    return false;
  }
}
