// Loaded by the official Materials plugin on the first non-default style.
// Keep vertex transforms, ray intersections, alpha, depth cues and selection
// rings in the viewer's existing impostor shaders.
const lighting = `
uniform vec4 uPQVBase;
uniform vec2 uPQVFinish;
vec3 pqvFinish(vec3 pigment, vec3 n, vec3 light, vec3 eye) {
  vec3 base = mix(pigment, uPQVBase.rgb, uPQVBase.a);
  float rough = uPQVFinish.x;
  float metal = uPQVFinish.y;
  float diffuse = max(dot(n,light),0.0);
  float nv = clamp(dot(n,eye),0.0,1.0);
  vec3 reflected = reflect(-eye,n);
  float smoothness = 1.0 - rough;
  // A broad studio reflection keeps metals legible without an environment map.
  float sky = smoothstep(-0.15-rough,0.25+rough,reflected.y);
  float strip = 1.0-smoothstep(0.08,0.18+0.60*rough,abs(reflected.y-0.48));
  float sheen = 0.21 + 0.44*sky + 0.50*smoothness*strip;
  float lobe = pow(max(dot(reflected,light),0.0),mix(4.0,180.0,smoothness*smoothness));
  float edge = pow(1.0-nv,4.0);
  vec3 color = mix(base*(0.36+0.58*diffuse),base*sheen,metal);
  vec3 tint = mix(vec3(1.0),base,metal);
  color += tint*lobe*(0.04+0.74*smoothness)*(0.70+0.30*metal);
  return color + mix(tint,vec3(1.0),0.55)*edge*(0.04+0.20*smoothness);
}
`;

function variant(source, atoms) {
  const original = atoms
    ? "vec3 col=vColor.rgb*(0.36+0.58*diff)+vec3(rim);"
    : "vec3 col=vColor.rgb*(0.34+0.58*diff)+vec3(spec);";
  if (!source.includes(original) || !source.includes("void main()")) {
    throw Error("Materials: unsupported structure shader");
  }
  const args = atoms
    ? "normalize(uLightDir),uProj[3][3]>0.5?vec3(0.0,0.0,1.0):normalize(-p)"
    : "light,-rd";
  return source.replace("void main()", lighting + "void main()")
    .replace(original, "vec3 col=pqvFinish(vColor.rgb,n," + args + ");");
}

function style(value) {
  if (value == null) return null;
  const {color, roughness, metallic} = value;
  if (![roughness, metallic].every(x => Number.isFinite(x) && x >= 0 && x <= 1)
      || (color != null && (typeof color !== "string" || !/^#[\da-f]{6}$/i.test(color)))) {
    throw Error("Materials: invalid finish or base color");
  }
  const rgb = color == null ? [0,0,0,0] : [1,3,5].map(i => parseInt(color.slice(i,i+2),16)/255).concat(1);
  return {rgb, roughness, metallic};
}

export function createMaterialsRenderer(gl, program, sources) {
  const cache = new Map();
  function prepare(key) {
    if (cache.has(key)) return cache.get(key);
    const [vertex, fragment] = sources[key];
    const handle = program(vertex, variant(fragment, key === "atoms"));
    for (const shader of gl.getAttachedShaders(handle) || []) gl.deleteShader(shader);
    const result = {handle, base:gl.getUniformLocation(handle,"uPQVBase"),
      finish:gl.getUniformLocation(handle,"uPQVFinish")};
    cache.set(key, result);
    return result;
  }
  return {
    apply(input) {
      const atoms = style(input.atoms), bonds = style(input.bonds);
      // Validate and link both first, so a failed second link does not change the first.
      const a = atoms && prepare("atoms"), b = bonds && prepare("bonds");
      const previous = gl.getParameter(gl.CURRENT_PROGRAM);
      try {
        for (const [pass, data] of [[a, atoms],[b, bonds]]) {
          if (!pass) continue;
          gl.useProgram(pass.handle);
          gl.uniform4fv(pass.base, data.rgb);
          gl.uniform2f(pass.finish, data.roughness, data.metallic);
        }
      } finally { gl.useProgram(previous); }
      return {atoms:a?.handle, bonds:b?.handle};
    },
    dispose() {
      const current = gl.getParameter(gl.CURRENT_PROGRAM);
      for (const {handle} of cache.values()) {
        if (current === handle) gl.useProgram(null);
        gl.deleteProgram(handle);
      }
      cache.clear();
    }
  };
}
