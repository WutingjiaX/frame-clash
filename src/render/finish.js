// Broad emitters in world space, keyed to this scene. At
// glancing angles the dielectric overcoat gains reflection and transmits
// less of the base. Metallic substrates instead reflect their own colour.
export const finishLight = `
 vec3 coatEye=normalize(vViewPosition);
 vec3 coatR=inverseTransformDirection(reflect(-coatEye,normal),viewMatrix);
 float ndv=saturate(dot(normal,coatEye));
 float grazing=pow(1.-ndv,4.);
 float specSpread=roughnessFactor*roughnessFactor;
 // Fade the narrow lobes as a panel becomes smaller than a pixel.
 #ifdef USE_SHADOWMAP
 vec3 gradientX=dFdx(coatR),gradientY=dFdy(coatR);
 float variance=dot(gradientX,gradientX)+dot(gradientY,gradientY);
 float blur=min(1.,sqrt(.06*variance)+specSpread);
 #else
 float blur=min(1.,specSpread+.086);
 #endif
 float skyBand=smoothstep(.46-blur,.7,coatR.y);
 float strip=abs(coatR.y-.32+.155*coatR.x);
 float horizontal=(1.-smoothstep(.008,.063+.48*blur,strip))*smoothstep(-.65,.22,coatR.z);
 float rail=abs(dot(coatR,vec3(.64,0.,-.768)));
 float rim=(1.-smoothstep(.022,.083+.24*blur,rail))*smoothstep(-.49,.23,coatR.y);
 float horizon=1.-smoothstep(.012,.085+.6*blur,abs(coatR.y+.035));
 float sunFlank=smoothstep(.54-.35*blur,.995,dot(coatR,keyAxis));
 vec3 studioLights=skyBank.rgb*(.185*skyBand+.84*horizontal*skyBank.a+.26*sunFlank)
      +deckBank.rgb*(horizon*.42+.15*smoothstep(.02,.79,-coatR.y))
      +mix(skyBank.rgb,deckBank.rgb,step(0.,coatR.x))*rim*deckBank.a;
 vec3 fresnel=mix(vec3(.051+.49*grazing),mix(diffuseColor.rgb,vec3(1.),grazing),metalnessFactor);
 float coverage=(1.-smoothstep(.1,.48,surfaceGlow))*(1.-.76*blur);
 outgoingLight*=1.-.095*coverage*grazing*(1.-metalnessFactor);
 outgoingLight+=studioLights*fresnel*coverage*coatVisibility;
`;
export const finishFilter = `
 // Derivative-based specular antialiasing. Suppress flickering pinpoints on
 // moving bevels without softening the highlights of flat panels.
 vec3 nuDx=dFdx(normal),nuDy=dFdy(normal);
 float nuVariance=min(.104,.139*(dot(nuDx,nuDx)+dot(nuDy,nuDy)));
 roughnessFactor=sqrt(roughnessFactor*roughnessFactor+nuVariance);
`;
