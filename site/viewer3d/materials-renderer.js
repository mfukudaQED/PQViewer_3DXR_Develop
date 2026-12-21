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

function polyhedraVariant(source) {
  const original = "vec3 col=base*(uAmbient+uDiffuse*diff+uFill*fillDiff)*facing+vec3(uSpecular*spec)+vec3(uRim*rim);";
  if (!source.includes(original) || !source.includes("void main()")) {
    throw Error("Materials: unsupported polyhedra shader");
  }
  // Retain the viewer's world/camera/fill directions and lighting controls.
  const finish = `
base=mix(base,uPQVBase.rgb,uPQVBase.a);
float rough=uPQVFinish.x, metal=uPQVFinish.y;
float smoothness=1.0-rough;
vec3 reflection=reflect(-vv,n);
float broad=smoothstep(-0.18-rough,0.26+rough,reflection.y);
float strip=1.0-smoothstep(0.08,0.20+0.54*rough,abs(reflection.y-0.4));
vec3 body=base*(uAmbient+uDiffuse*diff+uFill*fillDiff)*facing;
vec3 metalBody=base*(uAmbient+uDiffuse*(0.24+0.53*broad+smoothness*0.45*strip)+uFill*fillDiff)*facing;
float glint=pow(max(dot(reflection,l),0.0),mix(4.0,128.0,smoothness*smoothness));
vec3 tint=mix(vec3(1.0),base,metal);
vec3 col=mix(body,metalBody,metal)+tint*uSpecular*(0.35+smoothness*2.0)*glint+
  mix(tint,vec3(1.0),0.55)*uRim*rim;
`;
  return source.replace("void main()", "uniform vec4 uPQVBase;uniform vec2 uPQVFinish;\nvoid main()")
    .replace(original, finish);
}

function variant(source, key) {
  if (key === "polyhedra") return polyhedraVariant(source);
  const atoms = key === "atoms";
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
    const handle = program(vertex, variant(fragment, key));
    for (const shader of gl.getAttachedShaders(handle) || []) gl.deleteShader(shader);
    const result = {handle, base:gl.getUniformLocation(handle,"uPQVBase"),
      finish:gl.getUniformLocation(handle,"uPQVFinish")};
    cache.set(key, result);
    return result;
  }
  function prepareStyles(input) {
    const data = Object.fromEntries(Object.keys(sources).map(key => [key, style(input[key])]));
    // Validate and link every pass without changing current uniforms.
    const passes = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, value && prepare(key)]));
    return {data, passes};
  }
  return {
    prepare: prepareStyles,
    apply(input) { return this.applyPrepared(prepareStyles(input)); },
    applyPrepared({data, passes}) {
      const previous = gl.getParameter(gl.CURRENT_PROGRAM);
      try {
        for (const [key, pass] of Object.entries(passes)) {
          if (!pass) continue;
          const value = data[key];
          gl.useProgram(pass.handle);
          gl.uniform4fv(pass.base, value.rgb);
          gl.uniform2f(pass.finish, value.roughness, value.metallic);
        }
      } finally { gl.useProgram(previous); }
      return Object.fromEntries(Object.entries(passes).map(([key, pass]) => [key, pass?.handle]));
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
