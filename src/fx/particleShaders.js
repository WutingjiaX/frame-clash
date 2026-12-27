// Full camera-space sprites. Each camera recomputes the projected velocity
// so a reflected view does not inherit the main camera's streak direction.
export const particleVertex = /* glsl */ `
attribute vec4 birth, motion, colourLife, shape;
uniform float clock, gravity, pixel;
varying vec2 point;
varying vec4 pigment;
varying float age, kind;
void main() {
  float t = max(0., clock - birth.w);
  age = clamp(t / colourLife.a, 0., 1.);
  kind = shape.z;
  float g = motion.w * gravity;
  vec3 v = motion.xyz;
  vec3 p = birth.xyz;
  float size = shape.x;
  float theta = shape.y + .72 * age;
  vec2 extent;
  #ifdef SMOKE
    // Exact constant drag solution, independent of presentation frame rate.
    float travel = (1. - exp(-1.98 * t)) / 1.98;
    p += v * travel;
    p.y -= g * (t - travel) / 1.98;
    if (g > 0.) p.y = max(.02, p.y);
    extent = size * (1. + age * vec2(1.72, 1.42));
  #else
    p += v * t;
    p.y -= .5 * g * t * t;
    v.y -= g * t;
    if (g > 0. && t >= shape.w) {
      float rebound = t - shape.w;
      float speed = .32 * (g * shape.w - motion.y);
      p.y = .02 + max(0., (speed - .5 * g * rebound) * rebound);
      v.y = p.y <= .02 ? 0. : speed - g * rebound;
    }
    extent = vec2(size * (kind < 1.5 ? .79 + .65 * age : 1. + age * 2.71));
  #endif
  vec3 eye = (viewMatrix * vec4(p, 1.)).xyz;
  if (eye.z > -.17) {
    gl_Position = vec4(2., 2., 2., 1.);
    return;
  }
  vec2 x = vec2(cos(theta), sin(theta));
  float alpha = (1. - age) * smoothstep(.17, max(.6, size * .42), -eye.z);
  #ifndef SMOKE
    if (kind < .5) {
      vec3 d = mat3(viewMatrix) * v;
      vec2 motionXY = d.xy - eye.xy * (d.z / eye.z);
      float speed = length(motionXY);
      if (speed > .0001) x = motionXY / speed;
      float width = size * (1. - age);
      float pixels = max(width, -eye.z * pixel * 1.48);
      alpha *= min(1., 1.75 * width / max(.0001, pixels));
      extent = vec2(max(pixels, min(2.8, speed * .049) * (1. - age)), pixels * 1.8);
    }
  #endif
  point = position.xy;
  vec2 offset = .5 * extent * point;
  eye.xy += x * offset.x + vec2(-x.y, x.x) * offset.y;
  pigment = vec4(colourLife.rgb, alpha);
  gl_Position = projectionMatrix * vec4(eye, 1.);
}
`;

export const particleFragment = /* glsl */ `
uniform sampler2D noiseMap;
varying vec2 point;
varying vec4 pigment;
varying float age, kind;
void main() {
  vec3 rgb = pigment.rgb;
  float opacity = pigment.a;
  #ifdef SMOKE
    vec4 dust = texture2D(noiseMap, .5 * point + .5);
    rgb *= dust.rgb;
    opacity *= dust.a * .46;
  #else
    float r2 = dot(point, point);
    if (kind < .5) {
      float spine = 1. - abs(point.y);
      float fade = smoothstep(0., .75, 1. - abs(point.x));
      rgb = mix(rgb, vec3(1.), .66 * pow(max(0., spine), 5.) * (1. - age));
      opacity *= fade * spine * spine * 1.85;
    } else if (kind < 1.5) {
      float core = exp2(-82. * r2);
      rgb = mix(rgb, vec3(1.), .28 * core);
      opacity *= (core + .35 * exp2(-8.5 * r2)) * (1. - smoothstep(.55, 1., r2)) * 1.18;
    } else {
      vec4 plume = texture2D(noiseMap, .5 * point + .5);
      // Break the expanding edge into rolling hot pockets. Share the
      // smoke field, but move it against itself to avoid stamped circles.
      vec2 flow = .5 + .34 * point.yx + vec2(.09, -.12) * (age - .5);
      float billow = texture2D(noiseMap, flow).r;
      float fuel = smoothstep(.29, 1.1, .92 * plume.r + .46 * billow - .65 * r2);
      float fire = exp2(-12. * r2) * (.39 + .86 * fuel);
      float heat = clamp(fire * (1. - age * 2.45), 0., 1.);
      rgb = mix(rgb, vec3(1.), heat);
      opacity *= 1.11 * fire + .31 * plume.a * fuel * (1. - age);
    }
  #endif
  // The direct (low) path accumulates after the sRGB transform, where
  // overlapping hot sprites otherwise saturate into one flat white disk.
  #ifdef TONE_MAPPING
    if (kind > .5) opacity *= .44;
  #endif
  gl_FragColor = vec4(rgb, opacity);
  #include <colorspace_fragment>
}
`;
