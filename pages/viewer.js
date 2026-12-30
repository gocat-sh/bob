// Zero-dependency WebGL2 PBR GLB 2.0 viewer for Bob workbench.
// Supports PBR metallic/roughness, emissive, transmission glass, embedded textures,
// GPU instancing, vertex skinning, glTF animations, wireframe overlay, and offscreen thumbs.

export function guardOrbitPointers(canvas) {
  const active = new Set();
  let device;
  canvas.addEventListener('pointerdown', event => {
    if (active.size && (device !== 'touch' || event.pointerType !== 'touch')) {
      event.stopImmediatePropagation();
      return;
    }
    device = event.pointerType;
    active.add(event.pointerId);
  });
  for (const type of ['pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, event => {
      if (!active.size && type === 'pointermove') return;
      if (!active.has(event.pointerId)) event.stopImmediatePropagation();
      else if (type !== 'pointermove') active.delete(event.pointerId);
    });
  }
  function cancel(pointerId) {
    if (active.has(pointerId)) {
      canvas.dispatchEvent(new PointerEvent('pointercancel', { pointerId, pointerType: device }));
    }
  }
  canvas.addEventListener('lostpointercapture', event => cancel(event.pointerId));
  window.addEventListener('blur', () => active.forEach(cancel));
  for (const method of ['setPointerCapture', 'releasePointerCapture']) {
    const original = canvas[method].bind(canvas);
    canvas[method] = pointerId => {
      try {
        original(pointerId);
      } catch (error) {
        if (error.name !== 'NotFoundError') throw error;
        if (method === 'setPointerCapture') queueMicrotask(() => cancel(pointerId));
      }
    };
  }
}

// Column-major math helpers matching glTF conventions
const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mulv = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = a => Math.hypot(a[0], a[1], a[2]);
const vnorm = a => mulv(a, 1 / (vlen(a) || 1));
const at3 = (a, i) => [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]];

function mul4(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 16; c += 4) {
    for (let r = 0; r < 4; r++) {
      o[c + r] = a[r] * b[c] + a[r + 4] * b[c + 1] + a[r + 8] * b[c + 2] + a[r + 12] * b[c + 3];
    }
  }
  return o;
}

function trs(t, q, s) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  return new Float32Array([
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ]);
}

function transformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

function lookAt(eye, target, up = [0, 1, 0]) {
  const f = vnorm(sub(target, eye));
  let r = cross(f, up);
  r = vlen(r) < 1e-5 ? [1, 0, 0] : vnorm(r);
  const u = cross(r, f);
  return new Float32Array([
    r[0], u[0], -f[0], 0,
    r[1], u[1], -f[1], 0,
    r[2], u[2], -f[2], 0,
    -dot(r, eye), -dot(u, eye), dot(f, eye), 1,
  ]);
}

function perspective(fovRad, aspect, near, far) {
  const f = 1 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  if (d < 0) {
    d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw;
  }
  if (1 - d < 1e-4) {
    const o = [a[0] + (bx - a[0]) * t, a[1] + (by - a[1]) * t, a[2] + (bz - a[2]) * t, a[3] + (bw - a[3]) * t];
    const l = Math.hypot(o[0], o[1], o[2], o[3]) || 1;
    return [o[0] / l, o[1] / l, o[2] / l, o[3] / l];
  }
  const th = Math.acos(Math.min(1, d));
  const sn = Math.sin(th);
  const wa = Math.sin((1 - t) * th) / sn;
  const wb = Math.sin(t * th) / sn;
  return [a[0] * wa + bx * wb, a[1] * wa + by * wb, a[2] * wa + bz * wb, a[3] * wa + bw * wb];
}

function decomposeMat(m) {
  const s = [
    Math.hypot(m[0], m[1], m[2]),
    Math.hypot(m[4], m[5], m[6]),
    Math.hypot(m[8], m[9], m[10]),
  ];
  const det = dot(cross([m[0], m[1], m[2]], [m[4], m[5], m[6]]), [m[8], m[9], m[10]]);
  if (det < 0) s[0] = -s[0];
  const a = (r, c) => m[c * 4 + r] / (s[c] || 1);
  const tr = a(0, 0) + a(1, 1) + a(2, 2);
  let q;
  if (tr > 0) {
    const w = Math.sqrt(1 + tr) * 2;
    q = [(a(2, 1) - a(1, 2)) / w, (a(0, 2) - a(2, 0)) / w, (a(1, 0) - a(0, 1)) / w, w * 0.25];
  } else if (a(0, 0) > a(1, 1) && a(0, 0) > a(2, 2)) {
    const x = Math.sqrt(1 + a(0, 0) - a(1, 1) - a(2, 2)) * 2;
    q = [x * 0.25, (a(0, 1) + a(1, 0)) / x, (a(0, 2) + a(2, 0)) / x, (a(2, 1) - a(1, 2)) / x];
  } else if (a(1, 1) > a(2, 2)) {
    const y = Math.sqrt(1 + a(1, 1) - a(0, 0) - a(2, 2)) * 2;
    q = [(a(0, 1) + a(1, 0)) / y, y * 0.25, (a(1, 2) + a(2, 1)) / y, (a(0, 2) - a(2, 0)) / y];
  } else {
    const z = Math.sqrt(1 + a(2, 2) - a(0, 0) - a(1, 1)) * 2;
    q = [(a(0, 2) + a(2, 0)) / z, (a(1, 2) + a(2, 1)) / z, z * 0.25, (a(1, 0) - a(0, 1)) / z];
  }
  return { t: [m[12], m[13], m[14]], r: q, s };
}

// Shaders
const MAIN_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP;
layout(location=1) in vec3 aN;
layout(location=2) in vec2 aT;
layout(location=3) in uvec4 aJ;
layout(location=4) in vec4 aW;
layout(location=5) in vec4 i0;
layout(location=6) in vec4 i1;
layout(location=7) in vec4 i2;
uniform mat4 uVP;
uniform int uSkin;
uniform highp sampler2D uJoints;
out vec3 vPos;
out vec3 vNor;
out vec2 vUV;
mat4 readJoint(uint j) {
  int k = int(j) * 4;
  return mat4(
    texelFetch(uJoints, ivec2(k & 1023, k >> 10), 0),
    texelFetch(uJoints, ivec2((k + 1) & 1023, k >> 10), 0),
    texelFetch(uJoints, ivec2((k + 2) & 1023, k >> 10), 0),
    texelFetch(uJoints, ivec2((k + 3) & 1023, k >> 10), 0)
  );
}
void main() {
  mat4 m = transpose(mat4(i0, i1, i2, vec4(0.0, 0.0, 0.0, 1.0)));
  if (uSkin == 1) {
    m = readJoint(aJ.x) * aW.x + readJoint(aJ.y) * aW.y + readJoint(aJ.z) * aW.z + readJoint(aJ.w) * aW.w;
  }
  vec4 w = m * vec4(aP, 1.0);
  vPos = w.xyz;
  vUV = aT;
  vNor = cross(m[1].xyz, m[2].xyz) * aN.x + cross(m[2].xyz, m[0].xyz) * aN.y + cross(m[0].xyz, m[1].xyz) * aN.z;
  gl_Position = uVP * w;
}`;

const MAIN_FRAG = `#version 300 es
precision highp float;
in vec3 vPos;
in vec3 vNor;
in vec2 vUV;
out vec4 outColor;
uniform vec3 uEye;
uniform vec4 uBase;
uniform vec4 uMat; // metallic, roughness, clearcoat, transmission
uniform vec3 uEmi;
uniform float uCut;
uniform float uIor;
uniform int uDark;
uniform sampler2D uMap;
uniform sampler2D uORM;
uniform sampler2D uGlow;

float ggx(float nh, float a) {
  float a2 = a * a;
  float d = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * d * d, 1e-6);
}
float geomSmith(float nl, float nv, float a) {
  float a2 = a * a;
  return 0.5 / max(nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2), 1e-5);
}
vec3 studioEnv(vec3 r, float rough) {
  float h = clamp(r.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 skyTop = uDark == 1 ? vec3(0.55, 0.60, 0.68) : vec3(1.15, 1.14, 1.12);
  vec3 horizon = uDark == 1 ? vec3(0.32, 0.27, 0.24) : vec3(0.86, 0.80, 0.72);
  vec3 ground = uDark == 1 ? vec3(0.10, 0.08, 0.07) : vec3(0.36, 0.32, 0.28);
  vec3 env = mix(ground, horizon, smoothstep(0.0, 0.48, h));
  env = mix(env, skyTop, smoothstep(0.48, 1.0, h));
  float sharpness = mix(28.0, 2.5, rough * rough);
  float keyBox = pow(max(dot(r, normalize(vec3(-0.55, 0.72, 0.42))), 0.0), sharpness);
  float rimBox = pow(max(dot(r, normalize(vec3(0.62, 0.35, -0.70))), 0.0), sharpness * 0.65);
  float frontSoft = pow(max(dot(r, normalize(vec3(0.25, 0.22, 0.94))), 0.0), sharpness * 0.35);
  env += vec3(1.9, 1.72, 1.48) * keyBox * mix(1.0, 0.32, rough);
  env += vec3(0.95, 1.18, 1.42) * rimBox * mix(0.85, 0.24, rough);
  env += vec3(0.48, 0.44, 0.40) * frontSoft;
  return env;
}
vec3 aces(vec3 c) {
  c = max(c, 0.0) * 0.92;
  return clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
}
void main() {
  vec4 tex = texture(uMap, vUV);
  vec4 baseC = uBase * tex;
  if (uCut > 0.0 && baseC.a < uCut) discard;
  vec4 orm = texture(uORM, vUV);
  vec3 n = normalize(vNor);
  vec3 g = cross(dFdx(vPos), dFdy(vPos));
  if (dot(n, g) < 0.0) n = -n;
  vec3 v = normalize(uEye - vPos);
  float nv = clamp(dot(n, v), 1e-3, 1.0);
  float metal = clamp(uMat.x * orm.b, 0.0, 1.0);
  float rough = clamp(uMat.y * orm.g, 0.045, 1.0);
  float coat = clamp(uMat.z, 0.0, 1.0);
  float trans = clamp(uMat.w * (1.0 - metal), 0.0, 1.0);
  float f = (uIor - 1.0) / (uIor + 1.0);
  vec3 f0 = mix(vec3(f * f), baseC.rgb, metal);
  vec3 albedo = baseC.rgb * (1.0 - metal);
  float a = rough * rough;

  vec3 r = reflect(-v, n);
  vec3 fresnelEnv = f0 + (max(vec3(1.0 - rough), f0) - f0) * pow(1.0 - nv, 5.0);
  vec3 hemi = mix(
    uDark == 1 ? vec3(0.18, 0.15, 0.13) : vec3(0.24, 0.21, 0.18),
    uDark == 1 ? vec3(0.50, 0.48, 0.46) : vec3(0.56, 0.53, 0.50),
    n.y * 0.5 + 0.5
  );
  vec3 diff = hemi * (uDark == 1 ? 0.95 : 0.78);
  vec3 spec = studioEnv(r, rough) * fresnelEnv * (0.95 - rough * 0.35) * (uDark == 1 ? 1.0 : 0.85);

  vec3 dirs[3];
  vec3 cols[3];
  dirs[0] = normalize(vec3(-0.52, 0.74, 0.44));
  cols[0] = vec3(2.35, 2.15, 1.88);
  dirs[1] = normalize(vec3(0.65, 0.36, -0.66));
  cols[1] = vec3(1.18, 1.38, 1.62);
  dirs[2] = normalize(vec3(0.32, 0.18, 0.93));
  cols[2] = vec3(0.62, 0.58, 0.55);

  for (int i = 0; i < 3; i++) {
    vec3 l = dirs[i];
    float nl = max(dot(n, l), 0.0);
    if (nl <= 0.0) continue;
    vec3 lc = cols[i] * nl;
    diff += lc * 0.30;
    vec3 h = normalize(l + v);
    float nh = max(dot(n, h), 0.0);
    float lh = max(dot(l, h), 0.0);
    vec3 F = f0 + (1.0 - f0) * pow(1.0 - lh, 5.0);
    spec += lc * ggx(nh, a) * geomSmith(nl, nv, a) * F;
    if (coat > 0.0) {
      spec += lc * ggx(nh, 0.06) * geomSmith(nl, nv, 0.06) * coat * 0.35;
    }
  }

  vec3 emi = uEmi * texture(uGlow, vUV).rgb * (uDark == 1 ? 0.9 : 0.58);
  vec3 col = diff * albedo * (1.0 - fresnelEnv * 0.5) * (1.0 - trans * 0.72) + spec + emi;
  vec3 mapped = aces(col * (uDark == 1 ? 1.0 : 0.84));
  vec3 srgb = mix(mapped * 12.92, 1.055 * pow(mapped, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), mapped));

  float outA = uCut > 0.0 ? 1.0 : baseC.a;
  if (trans > 0.0) {
    float edge = pow(1.0 - nv, 2.2);
    outA = clamp(mix(uDark == 1 ? 0.22 : 0.18, 0.78, edge) + (1.0 - trans) * 0.45, 0.16, 0.88);
    srgb = mix(srgb, uDark == 1 ? vec3(1.0) : baseC.rgb * 0.92, edge * 0.12);
  }
  outColor = vec4(srgb, outA);
}`;

const WIRE_FRAG = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 outColor;
void main() { outColor = uColor; }`;

const FLOOR_VERT = `#version 300 es
precision highp float;
uniform mat4 uVP;
uniform vec4 uFloor; // cx, cy, cz, radius
out vec3 vP;
void main() {
  vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vP = uFloor.xyz + vec3(q.x, 0.0, q.y) * uFloor.w;
  gl_Position = uVP * vec4(vP, 1.0);
}`;

const FLOOR_FRAG = `#version 300 es
precision highp float;
in vec3 vP;
out vec4 outColor;
uniform vec4 uFloor;
uniform float uCell;
uniform float uShowGrid;
uniform vec3 uInk;
uniform vec2 uShadowScale;
float gridLine(vec2 p, float w) {
  vec2 d = fwidth(p);
  vec2 g = abs(fract(p - 0.5) - 0.5) / max(d, vec2(1e-5));
  return (1.0 - min(min(g.x, g.y) / w, 1.0)) * (1.0 - smoothstep(0.28, 0.85, max(d.x, d.y)));
}
void main() {
  vec2 rel = vP.xz - uFloor.xz;
  float dist = length(rel) / max(uFloor.w, 1e-4);
  float fade = 1.0 - smoothstep(0.24, 1.0, dist);
  float g = 0.0;
  if (uShowGrid > 0.5) {
    float g1 = gridLine(rel / uCell, 1.0) * 0.14;
    float g2 = gridLine(rel / (uCell * 5.0), 1.35) * 0.28;
    g = max(g1, g2) * fade;
  }
  vec2 sr = rel / max(uShadowScale, vec2(0.05));
  float sd = length(sr);
  float sh = (1.0 - smoothstep(0.15, 1.0, sd)) * 0.34;
  float a = sh + g * (1.0 - sh);
  vec3 col = uInk * (g * (1.0 - sh)) / max(a, 1e-4);
  outColor = vec4(col, a);
}`;

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw Error(gl.getShaderInfoLog(s) || 'Shader compile failed');
    }
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw Error(gl.getProgramInfoLog(p) || 'Shader link failed');
  }
  p.u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    p.u[info.name.replace('[0]', '')] = gl.getUniformLocation(p, info.name);
  }
  return p;
}

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function readGLB(buf) {
  const bytes = buf instanceof ArrayBuffer ? buf : buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const d = new DataView(bytes);
  if (bytes.byteLength < 28 || d.getUint32(0, true) !== 0x46546c67) throw Error('Not a GLB 2.0 file');
  const jsonLen = d.getUint32(12, true);
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLen)));
  const binStart = 28 + jsonLen;
  const cache = [];

  g.read = idx => {
    if (cache[idx]) return cache[idx];
    const a = g.accessors[idx];
    const T = COMP[a.componentType];
    const k = NUM[a.type];
    const v = a.bufferView != null ? g.bufferViews[a.bufferView] || {} : {};
    const sz = T.BYTES_PER_ELEMENT;
    const off = binStart + (v.byteOffset || 0) + (a.byteOffset || 0);
    let out;
    if (a.bufferView == null) {
      out = new T(a.count * k);
    } else if (v.byteStride && v.byteStride !== sz * k) {
      out = new T(a.count * k);
      const src = new Uint8Array(bytes);
      const dst = new Uint8Array(out.buffer);
      const width = sz * k;
      for (let j = 0, p = off; j < dst.length; j += width, p += v.byteStride) {
        for (let c = 0; c < width; c++) dst[j + c] = src[p + c];
      }
    } else {
      out = off % sz ? new T(bytes.slice(off, off + a.count * k * sz)) : new T(bytes, off, a.count * k);
    }
    if (a.normalized && T !== Float32Array) {
      const m = 2 ** (8 * sz - (T === Int8Array || T === Int16Array ? 1 : 0)) - 1;
      const fl = new Float32Array(out.length);
      for (let j = 0; j < out.length; j++) fl[j] = Math.max(out[j] / m, -1);
      out = fl;
    }
    cache[idx] = out;
    return out;
  };

  g.imageBlob = idx => {
    const img = g.images?.[idx];
    if (!img || img.bufferView == null) return null;
    const v = g.bufferViews[img.bufferView];
    return new Blob([new Uint8Array(bytes, binStart + (v.byteOffset || 0), v.byteLength)], {
      type: img.mimeType || 'image/png',
    });
  };
  return g;
}

function parseMaterial(m = {}) {
  const p = m.pbrMetallicRoughness || {};
  const e = m.extensions || {};
  const ext = (n, k, d) => (e[`KHR_materials_${n}`] || {})[k] ?? d;
  const base = p.baseColorFactor || [1, 1, 1, 1];
  const trans = ext('transmission', 'transmissionFactor', 0);
  const emiStrength = ext('emissive_strength', 'emissiveStrength', 1);
  const emiF = m.emissiveFactor || [0, 0, 0];
  const texIdx = t => (t && !t.texCoord ? t.index : undefined);
  return {
    name: m.name || '',
    glass: trans > 0.01,
    blend: m.alphaMode === 'BLEND' || trans > 0.01,
    cut: m.alphaMode === 'MASK' ? (m.alphaCutoff ?? 0.5) : 0,
    base: m.alphaMode === 'BLEND' || m.alphaMode === 'MASK' ? base : [base[0], base[1], base[2], 1],
    mat: [p.metallicFactor ?? 1, p.roughnessFactor ?? 1, ext('clearcoat', 'clearcoatFactor', 0), trans],
    emi: mulv(emiF, emiStrength),
    ior: ext('ior', 'ior', 1.5),
    maps: [texIdx(p.baseColorTexture), texIdx(p.metallicRoughnessTexture), texIdx(m.emissiveTexture)],
  };
}

function buildEdgeIndices(idx) {
  const edges = new Uint32Array(idx.length * 2);
  let k = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i], b = idx[i + 1], c = idx[i + 2];
    edges[k++] = a; edges[k++] = b;
    edges[k++] = b; edges[k++] = c;
    edges[k++] = c; edges[k++] = a;
  }
  return edges;
}

function createSceneGraph(buf) {
  const g = readGLB(buf);
  const primCache = new Map();
  const nodes = [];
  const parts = [];
  const clips = [];
  const batches = [];
  const batchByKey = new Map();

  function getPrim(mi, pi) {
    const key = `${mi}_${pi}`;
    if (primCache.has(key)) return primCache.get(key);
    const p = g.meshes[mi].primitives[pi];
    if ((p.mode ?? 4) !== 4 || p.attributes?.POSITION == null) return null;
    const pos = g.read(p.attributes.POSITION);
    let idx = p.indices == null
      ? Uint32Array.from({ length: pos.length / 3 }, (_, i) => i)
      : g.read(p.indices);
    if (idx instanceof Uint8Array) idx = Uint16Array.from(idx);
    let nor = p.attributes.NORMAL == null ? null : g.read(p.attributes.NORMAL);
    if (!nor) {
      nor = new Float32Array(pos.length);
      for (let i = 0; i < idx.length; i += 3) {
        const i0 = idx[i], i1 = idx[i + 1], i2 = idx[i + 2];
        const a = at3(pos, i0), b = at3(pos, i1), c = at3(pos, i2);
        const n = cross(sub(b, a), sub(c, a));
        for (const vi of [i0, i1, i2]) {
          nor[vi * 3] += n[0];
          nor[vi * 3 + 1] += n[1];
          nor[vi * 3 + 2] += n[2];
        }
      }
    }
    const uv = p.attributes.TEXCOORD_0 == null ? null : g.read(p.attributes.TEXCOORD_0);
    const joints = p.attributes.JOINTS_0 == null ? null : g.read(p.attributes.JOINTS_0);
    const weights = p.attributes.WEIGHTS_0 == null ? null : Float32Array.from(g.read(p.attributes.WEIGHTS_0));
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (pos[i + k] < lo[k]) lo[k] = pos[i + k];
        if (pos[i + k] > hi[k]) hi[k] = pos[i + k];
      }
    }
    const mat = parseMaterial(p.material != null ? g.materials?.[p.material] : undefined);
    const prim = { key, pos, nor, idx, uv, joints, weights, lo, hi, mat };
    primCache.set(key, prim);
    return prim;
  }

  for (const [i, n] of (g.nodes || []).entries()) {
    const m = n.matrix ? Float32Array.from(n.matrix) : null;
    const dec = m ? decomposeMat(m) : null;
    nodes.push({
      i,
      name: n.name || `node_${i}`,
      kids: n.children || [],
      up: -1,
      t: n.translation ? [...n.translation] : (dec ? dec.t : [0, 0, 0]),
      r: n.rotation ? [...n.rotation] : (dec ? dec.r : [0, 0, 0, 1]),
      s: n.scale ? [...n.scale] : (dec ? dec.s : [1, 1, 1]),
      world: new Float32Array(ID),
      mesh: n.mesh,
      skin: n.skin,
      copies: null,
      prims: [],
    });
  }
  for (const n of nodes) for (const k of n.kids) if (nodes[k]) nodes[k].up = n.i;

  const rootIds = g.scenes?.[g.scene ?? 0]?.nodes ?? nodes.filter(n => n.up < 0).map(n => n.i);
  const order = [];
  const walk = n => {
    order.push(n);
    for (const k of n.kids) if (nodes[k]) walk(nodes[k]);
  };
  for (const id of rootIds) if (nodes[id]) walk(nodes[id]);

  for (const n of order) {
    if (n.mesh == null || !g.meshes?.[n.mesh]) continue;
    const ext = g.nodes[n.i]?.extensions?.EXT_mesh_gpu_instancing?.attributes;
    if (ext) {
      const T = ext.TRANSLATION != null ? g.read(ext.TRANSLATION) : null;
      const R = ext.ROTATION != null ? g.read(ext.ROTATION) : null;
      const S = ext.SCALE != null ? g.read(ext.SCALE) : null;
      const count = (T || S) ? (T || S).length / 3 : (R ? R.length / 4 : 0);
      n.copies = [];
      for (let k = 0; k < count; k++) {
        n.copies.push(
          trs(
            T ? at3(T, k) : [0, 0, 0],
            R ? [R[k * 4], R[k * 4 + 1], R[k * 4 + 2], R[k * 4 + 3]] : [0, 0, 0, 1],
            S ? at3(S, k) : [1, 1, 1],
          ),
        );
      }
    }
    n.prims = g.meshes[n.mesh].primitives.map((_, pi) => getPrim(n.mesh, pi)).filter(Boolean);
    if (!n.prims.length) continue;
    parts.push(n);
    n.prims.forEach(prim => {
      if (n.skin != null && prim.joints && g.skins?.[n.skin]) {
        const sk = g.skins[n.skin];
        const inv = sk.inverseBindMatrices != null ? g.read(sk.inverseBindMatrices) : null;
        batches.push({ prim, items: [n], skin: sk, inv });
        return;
      }
      let b = batchByKey.get(prim.key);
      if (!b) {
        b = { prim, items: [] };
        batchByKey.set(prim.key, b);
        batches.push(b);
      }
      b.items.push(n);
    });
  }

  for (const a of g.animations || []) {
    const ch = (a.channels || [])
      .filter(c => c.target?.node != null && nodes[c.target.node] && c.target.path !== 'weights')
      .map(c => {
        const s = a.samplers[c.sampler];
        return {
          n: nodes[c.target.node],
          path: c.target.path,
          t: g.read(s.input),
          v: g.read(s.output),
          interp: s.interpolation || 'LINEAR',
        };
      });
    let end = 0;
    for (const c of ch) end = Math.max(end, c.t[c.t.length - 1] || 0);
    if (ch.length) clips.push({ name: a.name || `Clip ${clips.length + 1}`, end: end || 1, ch });
  }

  const rest = nodes.map(n => [[...n.t], [...n.r], [...n.s]]);
  const scene = { g, nodes, order, parts, batches, clips, rest, lo: [0, 0, 0], hi: [0, 0, 0], size: [1, 1, 1], center: [0, 0, 0], rad: 1, textures: new Map() };
  updatePose(scene);
  if (clips.length) applyClip(scene, 0, 0);
  computeBounds(scene);
  return scene;
}

function updatePose(scene) {
  for (const n of scene.order) {
    const local = trs(n.t, n.r, n.s);
    n.world = n.up < 0 ? local : mul4(scene.nodes[n.up].world, local);
  }
}

function applyClip(scene, clipIdx, time) {
  const clip = scene.clips[clipIdx];
  if (!clip) return;
  scene.nodes.forEach((n, i) => {
    const r = scene.rest[i];
    n.t = [r[0][0], r[0][1], r[0][2]];
    n.r = [r[1][0], r[1][1], r[1][2], r[1][3]];
    n.s = [r[2][0], r[2][1], r[2][2]];
  });
  const t = clip.end > 0 ? time % clip.end : 0;
  for (const c of clip.ch) {
    const ts = c.t;
    const vs = c.v;
    const stride = c.path === 'rotation' ? 4 : 3;
    let lo = 0, hi = ts.length - 1;
    if (t <= ts[0]) hi = 0;
    else if (t >= ts[hi]) lo = hi;
    else {
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (ts[mid] <= t) lo = mid;
        else hi = mid;
      }
    }
    const alpha = lo === hi || c.interp === 'STEP' ? 0 : (t - ts[lo]) / Math.max(ts[hi] - ts[lo], 1e-6);
    const k0 = (c.interp === 'CUBICSPLINE' ? (lo * 3 + 1) : lo) * stride;
    const k1 = (c.interp === 'CUBICSPLINE' ? (hi * 3 + 1) : hi) * stride;
    if (c.path === 'rotation') {
      const q0 = [vs[k0], vs[k0 + 1], vs[k0 + 2], vs[k0 + 3]];
      const q1 = [vs[k1], vs[k1 + 1], vs[k1 + 2], vs[k1 + 3]];
      c.n.r = slerp(q0, q1, alpha);
    } else {
      const out = [
        vs[k0] + (vs[k1] - vs[k0]) * alpha,
        vs[k0 + 1] + (vs[k1 + 1] - vs[k0 + 1]) * alpha,
        vs[k0 + 2] + (vs[k1 + 2] - vs[k0 + 2]) * alpha,
      ];
      if (c.path === 'translation') c.n.t = out;
      else if (c.path === 'scale') c.n.s = out;
    }
  }
  updatePose(scene);
}

function computeBounds(scene) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const n of scene.parts) {
    const mats = n.copies ? n.copies.map(c => mul4(n.world, c)) : [n.world];
    for (const p of n.prims) {
      for (const m of mats) {
        for (let dx = 0; dx < 2; dx++) {
          for (let dy = 0; dy < 2; dy++) {
            for (let dz = 0; dz < 2; dz++) {
              const pt = transformPoint(m, [dx ? p.hi[0] : p.lo[0], dy ? p.hi[1] : p.lo[1], dz ? p.hi[2] : p.lo[2]]);
              for (let k = 0; k < 3; k++) {
                if (pt[k] < lo[k]) lo[k] = pt[k];
                if (pt[k] > hi[k]) hi[k] = pt[k];
              }
            }
          }
        }
      }
    }
  }
  if (!Number.isFinite(lo[0])) {
    scene.lo = [-0.5, 0, -0.5];
    scene.hi = [0.5, 1, 0.5];
  } else {
    scene.lo = lo;
    scene.hi = hi;
  }
  scene.size = [scene.hi[0] - scene.lo[0], scene.hi[1] - scene.lo[1], scene.hi[2] - scene.lo[2]];
  scene.center = [(scene.lo[0] + scene.hi[0]) * 0.5, (scene.lo[1] + scene.hi[1]) * 0.5, (scene.lo[2] + scene.hi[2]) * 0.5];
  scene.rad = Math.max(Math.hypot(scene.size[0], scene.size[1], scene.size[2]) * 0.5, 0.15);
}

function createGLContext(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true });
  if (!gl) throw Error('WebGL 2 unavailable');
  const main = compile(gl, MAIN_VERT, MAIN_FRAG);
  const wire = compile(gl, MAIN_VERT, WIRE_FRAG);
  const floor = compile(gl, FLOOR_VERT, FLOOR_FRAG);
  const whiteTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, whiteTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  const jointTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, jointTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(ID));
  return { gl, main, wire, floor, whiteTex, jointTex };
}

function uploadScene(ctx, scene, onTextureReady) {
  const { gl } = ctx;
  const loadTex = (imgIdx, srgb) => {
    if (imgIdx == null) return null;
    const key = `${imgIdx}_${srgb ? 1 : 0}`;
    if (scene.textures.has(key)) return scene.textures.get(key);
    const blob = scene.g.imageBlob(imgIdx);
    if (!blob) return null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    scene.textures.set(key, tex);
    const texInfo = scene.g.textures?.[imgIdx];
    const sampler = texInfo?.sampler != null ? scene.g.samplers?.[texInfo.sampler] : null;
    const wrap = w => (w === 33071 ? gl.CLAMP_TO_EDGE : w === 33648 ? gl.MIRRORED_REPEAT : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap(sampler?.wrapS));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap(sampler?.wrapT));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampler?.magFilter === 9728 ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    createImageBitmap(blob).then(bmp => {
      if (scene.disposed) {
        bmp.close();
        return;
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
      gl.generateMipmap(gl.TEXTURE_2D);
      bmp.close();
      onTextureReady?.();
    }).catch(() => {});
    return tex;
  };

  for (const b of scene.batches) {
    const p = b.prim;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const bufs = [];
    const bindArr = (loc, data, size, type = gl.FLOAT, isInt = false) => {
      const buf = gl.createBuffer();
      bufs.push(buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      if (isInt) gl.vertexAttribIPointer(loc, size, type, 0, 0);
      else gl.vertexAttribPointer(loc, size, type, false, 0, 0);
    };
    bindArr(0, p.pos, 3);
    bindArr(1, p.nor, 3);
    bindArr(2, p.uv || new Float32Array((p.pos.length / 3) * 2), 2);
    if (b.skin && p.joints && p.weights) {
      const jType = p.joints instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.UNSIGNED_SHORT;
      bindArr(3, p.joints, 4, jType, true);
      bindArr(4, p.weights, 4, gl.FLOAT, false);
    } else {
      gl.disableVertexAttribArray(3);
      gl.vertexAttribI4ui(3, 0, 0, 0, 0);
      gl.disableVertexAttribArray(4);
      gl.vertexAttrib4f(4, 1, 0, 0, 0);
    }
    const instBuf = gl.createBuffer();
    bufs.push(instBuf);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    for (let r = 0; r < 3; r++) {
      gl.enableVertexAttribArray(5 + r);
      gl.vertexAttribPointer(5 + r, 4, gl.FLOAT, false, 48, r * 16);
      gl.vertexAttribDivisor(5 + r, 1);
    }
    const idxBuf = gl.createBuffer();
    bufs.push(idxBuf);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    const idxArr = p.idx instanceof Uint32Array ? p.idx : Uint32Array.from(p.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idxArr, gl.STATIC_DRAW);

    const wireIdxBuf = gl.createBuffer();
    bufs.push(wireIdxBuf);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wireIdxBuf);
    const edgeArr = buildEdgeIndices(idxArr);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, edgeArr, gl.STATIC_DRAW);

    b.vao = vao;
    b.bufs = bufs;
    b.idxBuf = idxBuf;
    b.wireIdxBuf = wireIdxBuf;
    b.instBuf = instBuf;
    b.idxCount = idxArr.length;
    b.edgeCount = edgeArr.length;
    b.mapTex = loadTex(p.mat.maps[0], true);
    b.ormTex = loadTex(p.mat.maps[1], false);
    b.glowTex = loadTex(p.mat.maps[2], true);
  }
  gl.bindVertexArray(null);
}

function disposeScene(ctx, scene) {
  if (!scene) return;
  scene.disposed = true;
  const { gl } = ctx;
  for (const b of scene.batches) {
    if (b.vao) gl.deleteVertexArray(b.vao);
    for (const buf of b.bufs || []) gl.deleteBuffer(buf);
  }
  for (const tex of scene.textures.values()) gl.deleteTexture(tex);
  scene.textures.clear();
}

function drawScene(ctx, scene, vp, eye, { dark = false, showGrid = true, wire = false, width = 1, height = 1 } = {}) {
  const { gl, main, wire: wireProg, floor, whiteTex, jointTex } = ctx;
  gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (!scene) return;

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.disable(gl.CULL_FACE);

  // Draw ground grid & soft radial contact shadow
  gl.useProgram(floor);
  gl.depthMask(false);
  const floorR = Math.max(scene.rad * 5.2, 2.2);
  const cell = 10 ** Math.floor(Math.log10(Math.max(scene.rad * 0.55, 0.05)));
  gl.uniformMatrix4fv(floor.u.uVP, false, vp);
  gl.uniform4f(floor.u.uFloor, scene.center[0], scene.lo[1] - 0.002, scene.center[2], floorR);
  gl.uniform1f(floor.u.uCell, cell);
  gl.uniform1f(floor.u.uShowGrid, showGrid && !wire ? 1 : 0);
  if (dark) gl.uniform3f(floor.u.uInk, 0.96, 0.80, 0.68);
  else gl.uniform3f(floor.u.uInk, 0.34, 0.23, 0.16);
  gl.uniform2f(floor.u.uShadowScale, Math.max(scene.size[0] * 0.88, 0.25), Math.max(scene.size[2] * 0.88, 0.25));
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.depthMask(true);

  const renderBatch = (b, useWire) => {
    const instances = [];
    for (const n of b.items) {
      const mats = n.copies ? n.copies.map(c => mul4(n.world, c)) : [n.world];
      for (const m of mats) {
        instances.push(
          m[0], m[4], m[8], m[12],
          m[1], m[5], m[9], m[13],
          m[2], m[6], m[10], m[14],
        );
      }
    }
    const instCount = instances.length / 12;
    if (!instCount) return;
    gl.bindVertexArray(b.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instances), gl.DYNAMIC_DRAW);

    const prog = useWire ? wireProg : main;
    gl.useProgram(prog);
    gl.uniformMatrix4fv(prog.u.uVP, false, vp);

    if (b.skin) {
      const jCount = b.skin.joints.length;
      const texW = Math.min(1024, Math.max(4, jCount * 4));
      const data = new Float32Array(texW * 4);
      for (let j = 0; j < jCount; j++) {
        const jn = scene.nodes[b.skin.joints[j]];
        const ibm = b.inv ? b.inv.subarray(j * 16, j * 16 + 16) : ID;
        const jm = mul4(jn.world, ibm);
        data.set(jm, j * 16);
      }
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, jointTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, texW, 1, 0, gl.RGBA, gl.FLOAT, data);
      gl.uniform1i(prog.u.uJoints, 3);
      gl.uniform1i(prog.u.uSkin, 1);
    } else {
      gl.uniform1i(prog.u.uSkin, 0);
    }

    if (useWire) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.wireIdxBuf);
      if (dark) gl.uniform4f(prog.u.uColor, 0.96, 0.66, 0.44, 0.72);
      else gl.uniform4f(prog.u.uColor, 0.56, 0.24, 0.08, 0.68);
      gl.drawElementsInstanced(gl.LINES, b.edgeCount, gl.UNSIGNED_INT, 0, instCount);
    } else {
      const mat = b.prim.mat;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, b.mapTex || whiteTex);
      gl.uniform1i(prog.u.uMap, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, b.ormTex || whiteTex);
      gl.uniform1i(prog.u.uORM, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, b.glowTex || whiteTex);
      gl.uniform1i(prog.u.uGlow, 2);
      gl.uniform3f(prog.u.uEye, eye[0], eye[1], eye[2]);
      gl.uniform4fv(prog.u.uBase, mat.base);
      gl.uniform4fv(prog.u.uMat, mat.mat);
      gl.uniform3fv(prog.u.uEmi, mat.emi);
      gl.uniform1f(prog.u.uCut, mat.cut);
      gl.uniform1f(prog.u.uIor, mat.ior);
      gl.uniform1i(prog.u.uDark, dark ? 1 : 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idxBuf);
      gl.drawElementsInstanced(gl.TRIANGLES, b.idxCount, gl.UNSIGNED_INT, 0, instCount);
    }
  };

  if (wire) {
    // Faint filled pass first so lines read cleanly without chaotic backside clutter
    gl.depthMask(true);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 1);
    gl.useProgram(wireProg);
    for (const b of scene.batches) {
      gl.bindVertexArray(b.vao);
      const instances = [];
      for (const n of b.items) {
        const mats = n.copies ? n.copies.map(c => mul4(n.world, c)) : [n.world];
        for (const m of mats) {
          instances.push(
            m[0], m[4], m[8], m[12],
            m[1], m[5], m[9], m[13],
            m[2], m[6], m[10], m[14],
          );
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, b.instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instances), gl.DYNAMIC_DRAW);
      gl.uniformMatrix4fv(wireProg.u.uVP, false, vp);
      gl.uniform1i(wireProg.u.uSkin, 0);
      if (dark) gl.uniform4f(wireProg.u.uColor, 0.19, 0.15, 0.12, 0.72);
      else gl.uniform4f(wireProg.u.uColor, 0.96, 0.93, 0.89, 0.78);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b.idxBuf);
      gl.drawElementsInstanced(gl.TRIANGLES, b.idxCount, gl.UNSIGNED_INT, 0, instances.length / 12);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
    for (const b of scene.batches) renderBatch(b, true);
  } else {
    const opaque = scene.batches.filter(b => !b.prim.mat.blend);
    const trans = scene.batches.filter(b => b.prim.mat.blend);
    gl.depthMask(true);
    for (const b of opaque) renderBatch(b, false);
    if (trans.length) {
      gl.depthMask(false);
      for (const b of trans) renderBatch(b, false);
      gl.depthMask(true);
    }
  }
  gl.bindVertexArray(null);
}

export function createViewer(container) {
  const canvas = document.createElement('canvas');
  guardOrbitPointers(canvas);
  const ctx = createGLContext(canvas);
  container.append(canvas);

  let scene = null;
  let wire = false;
  let showGrid = true;
  let playing = true;
  let clipTime = 0;
  let lastFrame = performance.now();
  let rafId = 0;
  let loadSerial = 0;

  let yaw = 0.62;
  let pitch = 0.44;
  let dist = 2.6;
  let target = [0, 0.3, 0];
  let defaultYaw = 0.62;
  let defaultPitch = 0.44;
  let defaultDist = 2.6;
  let defaultTarget = [0, 0.3, 0];

  const isDark = () => document.documentElement.dataset.appearance === 'dark';

  function fitCamera(s, aspect) {
    const fov = (34 * Math.PI) / 180;
    const h = Math.max(s.size[1], 0.05);
    const w = Math.max(Math.hypot(s.size[0], s.size[2]), 0.05);
    const dV = (h * 0.56) / Math.tan(fov * 0.5);
    const hFov = 2 * Math.atan(Math.tan(fov * 0.5) * Math.max(aspect, 0.6));
    const dH = (w * 0.54) / Math.tan(hFov * 0.5);
    defaultTarget = [s.center[0], s.center[1], s.center[2]];
    defaultYaw = 0.62;
    defaultPitch = 0.44;
    defaultDist = Math.max(dV, dH, s.rad * 2.35) * 1.48;
    reset();
  }

  function render() {
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return;
    const aspect = w / h;
    const eye = [
      target[0] + Math.sin(yaw) * Math.cos(pitch) * dist,
      target[1] + Math.sin(pitch) * dist,
      target[2] + Math.cos(yaw) * Math.cos(pitch) * dist,
    ];
    const near = Math.max(dist * 0.01, 0.005);
    const far = Math.max(dist * 25, 30);
    const vp = mul4(perspective((34 * Math.PI) / 180, aspect, near, far), lookAt(eye, target));
    drawScene(ctx, scene, vp, eye, { dark: isDark(), showGrid, wire, width: w, height: h });
  }

  function stopLoop() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function stepLoop(now) {
    rafId = 0;
    if (!scene || !playing || !scene.clips.length) return;
    const dt = Math.min((now - lastFrame) * 0.001, 0.05);
    lastFrame = now;
    clipTime += dt;
    applyClip(scene, 0, clipTime);
    render();
    rafId = requestAnimationFrame(stepLoop);
  }

  function syncLoop() {
    stopLoop();
    if (scene && playing && scene.clips.length) {
      lastFrame = performance.now();
      rafId = requestAnimationFrame(stepLoop);
    }
  }

  function reset() {
    yaw = defaultYaw;
    pitch = defaultPitch;
    dist = defaultDist;
    target = [...defaultTarget];
    render();
  }

  const ro = new ResizeObserver(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(container.clientWidth * dpr));
    const h = Math.max(1, Math.round(container.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      render();
    }
  });
  ro.observe(container);

  // Orbit & zoom controls
  const ptrs = new Map();
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
  });
  canvas.addEventListener('pointermove', e => {
    const prev = ptrs.get(e.pointerId);
    if (!prev || !scene) return;
    const dx = e.clientX - prev[0];
    const dy = e.clientY - prev[1];
    if (ptrs.size === 1) {
      yaw -= dx * 0.009;
      pitch = Math.max(-1.25, Math.min(1.42, pitch + dy * 0.009));
    } else if (ptrs.size === 2) {
      const other = [...ptrs].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const d0 = Math.hypot(prev[0] - other[0], prev[1] - other[1]);
        const d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
        if (d0 > 2 && d1 > 2) dist = Math.max(scene.rad * 0.9, Math.min(scene.rad * 12, dist * (d0 / d1)));
      }
    }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    render();
  });
  const endPtr = e => ptrs.delete(e.pointerId);
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    if (!scene) return;
    const delta = Math.max(-80, Math.min(80, e.deltaY)) * (e.ctrlKey ? 0.008 : 0.0022);
    dist = Math.max(scene.rad * 0.9, Math.min(scene.rad * 12, dist * Math.exp(delta)));
    render();
  }, { passive: false });
  canvas.addEventListener('dblclick', () => reset());

  // Offscreen thumbnail generator (disposes automatically when idle)
  let thumb = null;
  let thumbTimer = 0;
  function getThumb() {
    clearTimeout(thumbTimer);
    if (!thumb) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 240;
        const tctx = createGLContext(c);
        thumb = { canvas: c, ctx: tctx };
      } catch {
        return null;
      }
    }
    thumbTimer = setTimeout(() => {
      if (thumb) {
        thumb.ctx.gl.getExtension('WEBGL_lose_context')?.loseContext();
        thumb = null;
      }
    }, 8000);
    return thumb;
  }

  async function renderThumb(bytes) {
    const t = getThumb();
    if (!t) return null;
    const s = createSceneGraph(bytes);
    uploadScene(t.ctx, s);
    try {
      const fov = (34 * Math.PI) / 180;
      const d = Math.max(
        (Math.max(s.size[1], 0.05) * 0.56) / Math.tan(fov * 0.5),
        (Math.max(Math.hypot(s.size[0], s.size[2]), 0.05) * 0.54) / Math.tan(fov * 0.5),
        s.rad * 2.1,
      ) * 1.18;
      const eye = [
        s.center[0] + Math.sin(0.62) * Math.cos(0.44) * d,
        s.center[1] + Math.sin(0.44) * d,
        s.center[2] + Math.cos(0.62) * Math.cos(0.44) * d,
      ];
      const vp = mul4(perspective(fov, 1, Math.max(d * 0.01, 0.005), Math.max(d * 20, 20)), lookAt(eye, s.center));
      drawScene(t.ctx, s, vp, eye, { dark: false, showGrid: false, wire: false, width: 240, height: 240 });
      return t.canvas.toDataURL('image/png');
    } finally {
      disposeScene(t.ctx, s);
    }
  }

  return {
    reset,
    snapshot() {
      render();
      return canvas.toDataURL('image/png');
    },
    setWire(v) {
      wire = !!v;
      render();
    },
    setPlaying(v) {
      playing = !!v;
      syncLoop();
      return playing;
    },
    toggleGrid() {
      showGrid = !showGrid;
      render();
      return showGrid;
    },
    clear() {
      ++loadSerial;
      stopLoop();
      disposeScene(ctx, scene);
      scene = null;
      render();
    },
    renderThumb,
    async show(bytes) {
      const req = ++loadSerial;
      const next = createSceneGraph(bytes);
      if (req !== loadSerial) return { clips: [] };
      stopLoop();
      disposeScene(ctx, scene);
      scene = next;
      clipTime = 0;
      playing = true;
      uploadScene(ctx, scene, () => {
        if (req === loadSerial) render();
      });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.round(container.clientWidth * dpr));
      const ch = Math.max(1, Math.round(container.clientHeight * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      fitCamera(scene, cw / ch);
      syncLoop();
      return { clips: scene.clips.map(c => c.name) };
    },
  };
}
