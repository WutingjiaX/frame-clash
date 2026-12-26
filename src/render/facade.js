// Instance-local bays follow the authored mullions of Office, Spire and Habitat.
// The existing surface shader supplies vPanel (the undeformed vertex).
// Keep the camera in the same coordinates, including non-uniform tower scales.
const varying = 'varying vec4 roomEye; varying float wallFacing;\n';
const eye = `
  mat4 building = modelMatrix;
  #ifdef USE_INSTANCING
    building *= instanceMatrix;
  #endif
  mat3 axes = mat3(building);
  vec3 lengths = vec3(dot(axes[0],axes[0]),dot(axes[1],axes[1]),dot(axes[2],axes[2]));
  vec3 localEye = (cameraPosition-building[3].xyz)*axes/max(lengths,vec3(.0001));
  roomEye = vec4(localEye-position,fract(dot(building[3].xz,vec2(.07913,.01569))));
  wallFacing = 1.-abs(normal.y);
`;

// Trace a ray from the glazing to the first of the five interior walls.
// This only modulates room light. It never moves coverage or writes depth.
const interior = `
float roomLight(vec2 origin, vec3 ray, float tenant) {
  vec3 dir = ray/vec3(1.77,1.79,2.72);
  vec2 travel = (.5-sign(dir.xy)*origin)/max(abs(dir.xy),vec2(.0001));
  float back = 1./max(dir.z,.0001);
  float t = min(back,min(travel.x,travel.y));
  vec3 wall = vec3(origin,0.) + t*dir;
  float side = step(travel.x,min(travel.y,back));
  float ceiling = smoothstep(.325,.475,wall.y);
  float lamp = ceiling*(1.-smoothstep(.13,.33,abs(wall.x)))*(1.-smoothstep(.11,.41,abs(wall.z-.56)));
  float deskShade = smoothstep(-.32,-.21,wall.y+.18*(tenant-.5));
  return (.52+.29*wall.z-.24*side+.38*ceiling)*(.31+.69*deskShade)+1.5*lamp;
}
`;

const windows = `
  bool flank = abs(vPanel.x)*10.5 > abs(vPanel.z)*9.;
  vec3 block = flank ? vPanel.zyx : vPanel;
  vec3 eyeRoom = flank ? roomEye.zyx : roomEye.xyz;
  vec2 cell = vec2((block.x+6.3)/2.1, (block.y-19.2)/3.473);
  vec2 pixelCell = max(fwidth(cell),vec2(.001));
  float span = max(pixelCell.x,pixelCell.y);
  float buildingSeed = roomEye.w;
  float sideId = step(0.,block.z)*13. + (flank?31.:0.);
  vec2 tenantGrid = floor(cell) + vec2(floor(buildingSeed*219.),sideId);
  float tenant = texture2D(facadeNoise, (tenantGrid+.5)/256.).r;
  float suite = texture2D(facadeNoise,(floor(tenantGrid*vec2(.33,1.))+.5)/256.).r;
  float floorTone = texture2D(facadeNoise,(vec2(floor(buildingSeed*221.),tenantGrid.y)+.5)/256.).r;
  float glass = 0.;
  if(wallFacing>.75 && abs(block.x)<6.31 && block.y>19.2 && block.y<58.4){
     vec2 xy = fract(cell)-.5;
     vec2 panes = 1.-smoothstep(vec2(.416,.235)-pixelCell*.53,vec2(.416,.235)+pixelCell*.53,abs(xy));
     float coverage = 1.-smoothstep(.29,.82,span);
     glass=mix(.39,panes.x*panes.y,coverage);
     float glancing=1.-abs(eyeRoom.z)/max(.0001,length(eyeRoom));
     float reflected=clamp(.53+.37*glancing-.34*normalize(eyeRoom).y,.0,1.);
     vec3 panelTint=mix(vec3(.011,.032,.061),vec3(.092,.235,.34),reflected);
     diffuseColor.rgb*=.54+.24*buildingSeed+.13*floorTone;
     diffuseColor.rgb=mix(diffuseColor.rgb,panelTint*(.42+.57*suite+.084*tenant),glass);
     float occupied = step(facadeNight?.46:.858, .7*tenant+.3*suite);
     float lighting=.88;
     if(!facadeLean && occupied>.0 && span<.48){
       float inside=roomLight(xy*vec2(1.19,2.019),vec3(-eyeRoom.xy,abs(eyeRoom.z)),suite);
       lighting=mix(.88,inside,1.-smoothstep(.15,.48,span));
     }
     vec3 tungsten=vec3(1.,.54,.207), led=vec3(.34,.71,1.);
     float warmth=smoothstep(.31,.76,.46*floorTone+.33*suite+.21*buildingSeed);
     vec3 office=mix(led,tungsten,warmth);
     totalEmissiveRadiance+=office*lighting*glass*occupied*(.59+.73*suite)*(facadeNight?1.98:.89);
     totalEmissiveRadiance+=panelTint*glass*(facadeNight?.093:.43)*reflected;
  }
  // Rooftop service lighting and vertical spandrels stay attached even
  // to a building whose footprint is rotated relative to the street grid.
  if(block.y<68.){
    float gutter=abs(abs(block.x)-6.5);
    float sideRail=1.-smoothstep(.054,.19+pixelCell.x*.71,gutter);
    float vertical=smoothstep(15.,19.,block.y)*(1.-smoothstep(56.,59.,block.y));
    float zone=1.-smoothstep(.35,.47,abs(fract(block.y*.096+.17)-.5));
    vec3 feature=mix(vec3(.077,.392,1.05),vec3(1.45,.418,.069),step(.774,buildingSeed));
    float marking=sideRail*vertical*zone*wallFacing*(1.-smoothstep(.16,.35,span));
    totalEmissiveRadiance+=feature*marking*(.44+.33*buildingSeed);
    if(block.y<12. && wallFacing>.76 && block.y>1.){
      // Lower mechanical floors, recessed docks and safety lamps.
      vec2 q=vec2(block.x*.227,block.y*.28);
      vec2 bay=abs(fract(q)-.5);
      float slot=1.-smoothstep(.37,.45,bay.x);
      float recess=(1.-smoothstep(.228,.31,bay.y))*slot;
      vec3 light=mix(vec3(.142,.52,1.),vec3(1.45,.585,.15),step(.53,buildingSeed));
      diffuseColor.rgb*=1.-recess*.71;
      float bar=1.-smoothstep(.067,.136+pixelCell.y*.46,abs(fract(q.y)-.67));
      totalEmissiveRadiance+=light*slot*bar*(.15+.82*step(.56,suite))*(facadeNight?1.49:.48);
    }
    float rail=1.-smoothstep(.054,.16+pixelCell.y,abs(block.y-60.));
    rail*=wallFacing*step(abs(block.x),6.29)*step(.25,buildingSeed);
    totalEmissiveRadiance+=rail*mix(vec3(.12,.75,1.65),vec3(1.72,.51,.096),step(.77,buildingSeed));
    diffuseColor.rgb*=.62+.43*smoothstep(.2,47.,block.y);
  }
`;

export function towerFacade(material, noise, stage, lean) {
  const prepare = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'tower-glazing-v1';
  material.onBeforeCompile = (shader, renderer) => {
    prepare(shader, renderer);
    Object.assign(shader.uniforms, {
      facadeLean: lean,
      facadeNight: { value: stage === 2 },
      facadeNoise: { value: noise }
    });
    shader.vertexShader =
      varying + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + eye);
    const params = 'uniform bool facadeLean,facadeNight; uniform sampler2D facadeNoise;\n';
    shader.fragmentShader =
      varying +
      params +
      interior +
      shader.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + windows)
        .replace(
          '#include <normal_fragment_begin>',
          'roughnessFactor=mix(roughnessFactor,.23,glass);\n#include <normal_fragment_begin>'
        );
  };
  return material;
}
