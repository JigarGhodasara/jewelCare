import { useEffect, useRef } from 'react';

/* A round brilliant-cut diamond, drawn live. Each facet is a flat plane, set at the angles a real cutter uses,
   and light is followed as it enters, bounces inside and leaves. Uses WebGL, with no library or image file. */
const RAD = Math.PI / 180, GIRDLE = .018, TABLE = .56, CROWN = 34.5;
const TOP = GIRDLE + (1 - TABLE) * Math.tan(CROWN * RAD);
function facets() {
  const out: number[] = [0, 1, 0, TOP];
  const ring = (n: number, from: number, slope: number, up: 1 | -1, r: number, y: number) => {
    const s = Math.sin(slope * RAD), c = Math.cos(slope * RAD);
    for (let i = 0; i < n; i++) { const a = (from + 360 / n * i) * RAD; out.push(s * Math.cos(a), up * c, s * Math.sin(a), s * r + c * y); }
  };
  ring(8, 0, CROWN, 1, 1, GIRDLE); ring(8, 22.5, 22, 1, TABLE * Math.cos(22.5 * RAD), TOP); ring(16, 11.25, 39.5, 1, 1, GIRDLE);
  ring(8, 0, 40.75, -1, 1, GIRDLE); ring(16, 11.25, 42, -1, 1, GIRDLE);
  return new Float32Array(out);
}
const VERTEX = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `precision highp float;
uniform vec2 size; uniform mat3 turn; uniform vec4 facet[57]; uniform vec2 light;
vec3 room(vec3 d) {
  float a = atan(d.z, d.x), up = d.y * .8 + d.z * .45;
  vec3 c = mix(vec3(.014, .010, .005), vec3(.11, .085, .055), smoothstep(-.5, .9, up));
  float panels = smoothstep(.42, .5, sin(a * 5. + light.x * 2.5 + d.y * 2.5)) * smoothstep(.12, .3, up) * (1. - smoothstep(.86, .93, up));
  c += vec3(1., .985, .96) * panels * 1.5;
  c += vec3(1., .74, .36) * smoothstep(.8, .86, dot(d, normalize(vec3(-.75 + light.x * .4, .3, .55)))) * 1.1;
  c += vec3(1., .8, .5) * smoothstep(.78, .9, dot(d, normalize(vec3(.8, -.25, .45)))) * .8;
  c += vec3(1.) * smoothstep(.965, .975, dot(d, normalize(vec3(.3 + light.x * .7, .75 + light.y * .5, .6)))) * 7.;
  return c;
}
float leave(vec3 o, vec3 d, out vec3 n) {
  float t = 1e5; n = vec3(0., 1., 0.);
  for (int i = 0; i < 57; i++) { float v = dot(facet[i].xyz, d); if (v > 1e-5) { float h = (facet[i].w - dot(facet[i].xyz, o)) / v; if (h < t) { t = h; n = facet[i].xyz; } } }
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), h = b * b - a * (dot(o.xz, o.xz) - 1.);
  if (a > 1e-5 && h > 0.) { float r = (-b + sqrt(h)) / a; if (r > 1e-4 && r < t) { t = r; n = normalize(vec3(o.x + d.x * r, 0., o.z + d.z * r)); } }
  return max(t, 0.);
}
void main() {
  vec2 uv = (gl_FragCoord.xy * 2. - size) / min(size.x, size.y);
  vec3 o = turn * vec3(0., 0., 5.4), d = turn * normalize(vec3(uv, -4.6)), n = vec3(0.);
  float near = -1e5, far = 1e5;
  for (int i = 0; i < 57; i++) {
    float v = dot(facet[i].xyz, d), h = (facet[i].w - dot(facet[i].xyz, o)) / v;
    if (v < 0.) { if (h > near) { near = h; n = facet[i].xyz; } } else far = min(far, h);
  }
  float a = dot(d.xz, d.xz), b = dot(o.xz, d.xz), h = b * b - a * (dot(o.xz, o.xz) - 1.);
  if (h < 0.) { gl_FragColor = vec4(0.); return; }
  float r = (-b - sqrt(h)) / a; if (r > near) { near = r; n = normalize(vec3(o.x + d.x * r, 0., o.z + d.z * r)); }
  far = min(far, (-b + sqrt(h)) / a);
  if (near > far) { gl_FragColor = vec4(0.); return; }
  o += d * near;
  float f = .17 + .83 * pow(1. - max(-dot(d, n), 0.), 5.);
  vec3 c = f * 1.3 * room(reflect(d, n) * turn), left = vec3(1. - f);
  d = refract(d, n, 1. / 2.42);
  for (int i = 0; i < 7; i++) {
    o += d * leave(o, d, n);
    vec3 g = refract(d, -n, 2.42); float k = 1.;
    if (dot(g, g) > 0.) {
      k = .17 + .83 * pow(1. - max(dot(g, n), 0.), 5.);
      vec3 red = refract(d, -n, 2.36), blue = refract(d, -n, 2.5);
      if (dot(blue, blue) == 0.) blue = g;
      c += left * (1. - k) * vec3(room(red * turn).r, room(g * turn).g, room(blue * turn).b);
    }
    left *= k * vec3(.94, .92, .88); d = reflect(d, n);
  }
  c = pow(1. - exp(-c * 1.15), vec3(.5));
  gl_FragColor = vec4(c, 1.);
}`;

export function Gem() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!, gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' });
    if (!gl) return; // the drawn facet plan behind it is still there
    const part = (type: number, code: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, code); gl.compileShader(s); return s; };
    const program = gl.createProgram(); gl.attachShader(program, part(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, part(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.error('Diamond:', gl.getProgramInfoLog(program)); return; }
    gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const corner = gl.getAttribLocation(program, 'p'); gl.enableVertexAttribArray(corner); gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name), size = at('size'), turn = at('turn'), light = at('light');
    gl.uniform4fv(at('facet'), facets());

    const still = matchMedia('(prefers-reduced-motion: reduce)'), aim = { x: 0, y: 0 }, now = { x: 0, y: 0 };
    let quality = Math.min(devicePixelRatio, 1.75), frame = 0, last = 0, slow = 0, time = 0, seen = true;
    const fit = () => { const w = Math.max(1, Math.round(canvas.clientWidth * quality)); if (canvas.width !== w) { canvas.width = canvas.height = w; } gl.viewport(0, 0, w, w); gl.uniform2f(size, w, w); };
    const draw = () => {
      const s = .35 + time * .1 + now.x * .35, a = (56 - now.y * 12) * RAD, z = -.2 + now.x * .1, [cs, ss, ca, sa, cz, sz] = [Math.cos(s), Math.sin(s), Math.cos(a), Math.sin(a), Math.cos(z), Math.sin(z)];
      // World to diamond: undo the lean, then the tilt towards us, then the spin.
      const lean = [[cz, sz, 0], [-sz, cz, 0], [0, 0, 1]], tilt = [[1, 0, 0], [0, ca, sa], [0, -sa, ca]], spin = [[cs, 0, -ss], [0, 1, 0], [ss, 0, cs]];
      const times = (p: number[][], q: number[][]) => p.map(row => [0, 1, 2].map(j => row[0]! * q[0]![j]! + row[1]! * q[1]![j]! + row[2]! * q[2]![j]!));
      const m = times(spin, times(tilt, lean));
      gl.uniformMatrix3fv(turn, false, [0, 1, 2].flatMap(j => m.map(row => row[j]!))); gl.uniform2f(light, now.x, now.y); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const step = (t: number) => {
      frame = requestAnimationFrame(step);
      const gap = t - last; if (gap < 30) return; last = t;
      if (gap < 500) { // on a slow computer draw fewer pixels, and in the end hold still
        slow = gap > 60 ? slow + 1 : Math.max(0, slow - 1);
        if (slow > 12) { slow = 0; quality *= .7; if (quality < .5) { cancelAnimationFrame(frame); return; } fit(); }
        time += gap / 1000;
      }
      now.x += (aim.x - now.x) * .07; now.y += (aim.y - now.y) * .07; draw();
    };
    const run = () => { cancelAnimationFrame(frame); fit(); draw(); if (seen && !still.matches) frame = requestAnimationFrame(step); };
    const move = (e: PointerEvent) => { aim.x = e.clientX / innerWidth * 2 - 1; aim.y = 1 - e.clientY / innerHeight * 2; };
    const resize = new ResizeObserver(run), view = new IntersectionObserver(([e]) => { seen = !!e?.isIntersecting; run(); });
    resize.observe(canvas); view.observe(canvas); addEventListener('pointermove', move, { passive: true }); still.addEventListener('change', run);
    canvas.classList.add('ready');
    return () => { cancelAnimationFrame(frame); resize.disconnect(); view.disconnect(); removeEventListener('pointermove', move); still.removeEventListener('change', run); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  }, []);
  return <canvas className="gem" ref={ref} aria-hidden="true" />;
}

/* The same diamond seen from above, as a cutter draws it. Used as line work. */
const spot = (r: number, degrees: number) => `${(Math.sin(degrees * RAD) * r).toFixed(1)} ${(-Math.cos(degrees * RAD) * r).toFixed(1)}`;
const eight = [...Array(8).keys()].map(i => i * 45);
const PLAN = eight.map(d => `M${spot(56, d)}L${spot(56, d + 45)}M${spot(56, d)}L${spot(76, d + 22.5)}L${spot(56, d + 45)}M${spot(76, d + 22.5)}L${spot(100, d)}M${spot(76, d + 22.5)}L${spot(100, d + 45)}M${spot(76, d + 22.5)}L${spot(100, d + 22.5)}`).join('');
export const FacetPlan = () => <svg className="plan-lines" viewBox="-101 -101 202 202" aria-hidden="true"><circle r="100" /><path d={PLAN} /></svg>;
