import { hardMaterial } from '../geometry.js';

// Photovoltaic strips on the transfer spine. The braces, contacts and cells
// stay in the same draw. Sample in panel space so the pattern rotates with it.
const detail = `
  vec2 coord = solarUV.xy;
  vec2 span = max(fwidth(coord),vec2(.0001));
  if(solarUV.z>.5){
    vec2 c = vec2(mod(coord.x+27.,54.)-27.,mod(abs(coord.y)-43.,12.)-6.);
    vec2 pitch = vec2(1.55,1.3375);
    vec2 cell = c/pitch;
    vec2 area = span/pitch;
    vec2 unit = fract(cell);
    float density = max(area.x,area.y);
    float contrast = 1.-smoothstep(.26,.74,density);
    vec2 edge = min(unit,1.-unit);
    vec2 gap = 1.-smoothstep(vec2(.019)-area*.5,vec2(.019)+area*.5,edge);
    float bevel = 1.-smoothstep(.072-density*.44,.072+density*.44,edge.x+edge.y);
    float mask = max(bevel,max(gap.x,gap.y))*contrast;
    float family=fract(dot(floor(cell),vec2(.267,.671))+.17*floor(coord.x/54.));
    float grazing = 1.-abs(normalize(solarView).y);
    float reflectance = grazing*grazing;
    float iridescence = smoothstep(.04,.84,reflectance+.112*(family-.5)*contrast);
    vec3 wafer=mix(vec3(.021,.065,.155),vec3(.094,.151,.319),iridescence);
    wafer*=1.+(family-.5)*.47*contrast;
    float fine = abs(fract(unit.x*6.)-.5);
    float grid = (1.-smoothstep(.029-area.x*3.,.029+area.x*3.,fine))*(1.-smoothstep(.034,.105,area.x));
    float bus = abs(fract(unit.y*2.)-.5);
    float collector = (1.-smoothstep(.022-area.y,.022+area.y,bus))*(1.-smoothstep(.13,.39,area.y));
    wafer+=vec3(.129,.225,.312)*grid+vec3(.37,.26,.119)*collector;
    diffuseColor.rgb=mix(wafer,vec3(.008,.018,.035),mask);
    totalEmissiveRadiance+=wafer*(.16+.29*reflectance)*(1.-mask);
    totalEmissiveRadiance+=vec3(.21,.147,.067)*mask*gap.y;
  }
`;

export function solarMaterial(tile) {
  const mat = hardMaterial({ env: 0.72 });
  const prepare = mat.onBeforeCompile;
  mat.name = 'Transfer spine / solar cells';
  mat.customProgramCacheKey = () => 'solar-array-v1';
  mat.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    shader.uniforms.cellColor = { value: tile.c };
    const pass = 'varying vec3 solarUV; varying vec3 solarView;\n';
    shader.vertexShader =
      pass +
      'uniform vec3 cellColor;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 deltaCell=color-cellColor;
      solarUV=vec3(position.xz,1.-step(.00001,dot(deltaCell,deltaCell)));
      solarView=(cameraPosition-(modelMatrix*vec4(position,1.)).xyz)*mat3(modelMatrix);
    `
      );
    shader.fragmentShader =
      pass + shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + detail);
  };
  return mat;
}
