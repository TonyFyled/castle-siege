// GLSL appended after every surface layer: what the weather leaves on stone, wood, steel, grass and people. Reads/writes `Surface s`.
// Rain: everything darkens and shines, water runs down upright faces, drops burst on flat ones. Snow: lies on what faces up, clings to the windward side,
// follows the relief of the surface below it and glitters close by. With uRain and uSnow at 0 not one pixel changes.
export const RINGS = /* glsl */`{ vec2 cs_c=s.P.xz*3.1; vec2 cs_g=vec2(0.); float cs_h=0.; for(int cs_i=0;cs_i<2;cs_i++){ vec2 cs_id=floor(cs_c),cs_f=fract(cs_c)-.5; float cs_r=hash21(cs_id+float(cs_i)*17.); float cs_t=fract(uTime*(1.15+.5*cs_r)+cs_r*9.); vec2 cs_o=cs_f-(hash22(cs_id+floor(uTime*(1.15+.5*cs_r)+cs_r*9.)*3.1)-.5)*.5; float cs_d=length(cs_o),cs_w=cs_t*.46; float cs_e=smoothstep(.075,.0,abs(cs_d-cs_w))*(1.-cs_t); cs_g+=cs_o/max(cs_d,.02)*sin((cs_d-cs_w)*46.)*cs_e; cs_h+=smoothstep(.05,.0,cs_d)*smoothstep(.22,0.,cs_t); cs_c=mat2(.8,.6,-.6,.8)*cs_c*1.43+5.7; } cs_ring=cs_g; cs_drop=cs_h; }`;
export const WEATHER_SURFACE = /* glsl */`
  if(uRain>.002){
    float cs_up=sat(s.Ng.y),cs_side=1.-abs(s.Ng.y),cs_near=smoothstep(64.,26.,s.dist); float cs_wn=texture2D(uNoiseTex,s.P.xz*.09+s.P.y*vec2(.07,.05)).r;
    float cs_dim=uRain*(1.-.80*uNight); s.albedo*=1.-cs_dim*(.16+.14*cs_up)*(.7+.6*cs_wn);
    // by night wet ground does not darken, it catches the sky: a cool sheen that grows toward the grazing view
    s.emissive+=vec3(.0040,.0068,.0125)*uRain*uNight*cs_up*(.35+1.3*cs_wn)*(1.+2.*pow(1.-sat(dot(s.Ng,normalize(cameraPosition-s.P))),3.)); s.roughness=mix(s.roughness,min(s.roughness,.30+.25*cs_wn),uRain*(.42+.45*cs_up*cs_up));
    if(cs_near>0.){
      if(cs_up>.72){ vec2 cs_ring; float cs_drop; ${RINGS} float cs_k=uRain*cs_near*smoothstep(.72,.95,cs_up); s.normal=normalize(s.normal+vec3(cs_ring.x,0.,cs_ring.y)*.42*cs_k); s.roughness=mix(s.roughness,.16,sat(length(cs_ring)*.8)*cs_k); s.albedo+=vec3(.10,.11,.12)*cs_drop*cs_k; }
      else if(cs_side>.45){ float cs_a=abs(s.Ng.x)>abs(s.Ng.z)?s.P.z:s.P.x; vec2 cs_q=vec2(cs_a*7.,s.P.y*.8); float cs_l=floor(cs_q.x),cs_r=hash11(cs_l+3.1); float cs_b=(fract(cs_q.x)-.5)+.22*sin(s.P.y*3.1+cs_r*40.); float cs_run=smoothstep(.17,.02,abs(cs_b))*step(.62,cs_r); float cs_f=fract(cs_q.y*(.5+cs_r)+uTime*(.45+.9*cs_r)+cs_r*13.); float cs_k=cs_run*smoothstep(0.,.5,cs_f)*uRain*cs_near*cs_side; s.roughness=mix(s.roughness,.13,cs_k*.8); s.albedo*=1.-.22*cs_k; s.normal=normalize(s.normal+(abs(s.Ng.x)>abs(s.Ng.z)?vec3(0.,0.,1.):vec3(1.,0.,0.))*sign(cs_b)*cs_k*.28); }
    }
  }
  if(uSnow>.002){
    vec4 cs_a=texture2D(uNoiseTex,s.P.xz*.021+s.P.y*.013),cs_b=texture2D(uNoiseTex,s.P.xz*.23+s.P.y*vec2(.19,.11)+.37); float cs_n=cs_a.r*.5+cs_b.b*.5; float cs_wind=sat(dot(s.Ng,normalize(vec3(-uWind.x,.25,-uWind.y))));
    float cs_up=mix(s.Ng.y,s.normal.y,.55*smoothstep(90.,20.,s.dist)); float cs_f=smoothstep(.22,.74,cs_up+(cs_n-.5)*.75-(1.-uSnow)*.95)+smoothstep(.55,1.,cs_wind*(.55+.75*cs_b.r))*.62*smoothstep(.45,1.,uSnow); float cs_k=sat(cs_f)*smoothstep(0.,.22,uSnow);
    vec3 cs_c=mix(vec3(.46,.53,.65),vec3(.68,.72,.78),cs_n)*(.92+.10*cs_b.r); s.albedo=mix(s.albedo*mix(vec3(1.),vec3(.86,.93,1.04),uSnow),cs_c,cs_k*.95); s.roughness=mix(s.roughness,.62,cs_k); s.metalness*=1.-cs_k; s.ao=mix(s.ao,1.,cs_k*.5); s.emissive*=1.-cs_k*.6;
    vec3 cs_d=normalize(s.Ng+vec3(cs_b.r-.5,0.,cs_b.b-.5)*.30); s.normal=normalize(mix(s.normal,cs_d,cs_k*.85));
    if(s.dist<26.){ vec3 cs_p=floor(s.P*55.); float cs_g=hash31(cs_p); s.roughness=mix(s.roughness,.12,step(.985,cs_g)*cs_k*smoothstep(26.,8.,s.dist)); s.normal=normalize(s.normal+(hash33(cs_p+1.7)-.5)*step(.985,cs_g)*cs_k); }
  }`;
