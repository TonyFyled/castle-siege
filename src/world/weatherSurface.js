// GLSL appended after every surface layer: what the weather leaves on stone, wood, steel, grass and people. Reads/writes `Surface s`.
export const WEATHER_SURFACE = /* glsl */`
  if(uSnow>.002){
    float cs_n=texture2D(uNoiseTex,s.P.xz*.045).r*.55+texture2D(uNoiseTex,s.P.xz*.31+.37).b*.45;
    float cs_k=smoothstep(.62,.95,sat(s.Ng.y)*.72+cs_n*.42)*smoothstep(0.,.45,uSnow-cs_n*.35);
    s.albedo=mix(s.albedo,vec3(.70,.755,.83)*(.86+.2*cs_n),cs_k*.92); s.roughness=mix(s.roughness,.72,cs_k); s.metalness*=1.-cs_k; s.normal=normalize(mix(s.normal,s.Ng,cs_k*.6)); s.emissive*=1.-cs_k*.6;
  }`;
