import * as THREE from 'three';
// Post chain: HDR scene (MSAA) -> optional depth of field -> bloom -> grade -> sRGB canvas.
export const POST_DEFAULTS={exposure:1,bloom:.55,bloomThreshold:1,focus:0,aperture:0,maxBlur:14,vignette:.32,grain:.022,saturation:1,contrast:1.04,tint:[1,1,1],lift:[0,0,0],bw:0,fade:1,aberration:0,flicker:0,scratch:0};
const VS=`varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}`;
export class Post{
  constructor(renderer,w,h,samples){this.r=renderer;this.w=w;this.h=h;const HF=THREE.HalfFloatType,o={type:HF,depthBuffer:false};
    const depth=new THREE.DepthTexture(w,h,THREE.UnsignedIntType);
    this.main=new THREE.WebGLRenderTarget(w,h,{type:HF,samples,depthTexture:depth});
    const q=(d)=>new THREE.WebGLRenderTarget(Math.max(1,w/d|0),Math.max(1,h/d|0),o);
    this.dof=q(1);this.ldr=q(1);this.b=[4,8,16,32].map(d=>[q(d),q(d)]);
    this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.s=new THREE.Scene();this.s.add(this.quad);
    const M=(fs,u)=>new THREE.ShaderMaterial({vertexShader:VS,fragmentShader:fs,uniforms:u,depthTest:false,depthWrite:false,toneMapped:false});const U=v=>({value:v});
    this.mDof=M(`uniform sampler2D tC,tD;uniform vec2 px;uniform float near,far,focus,ap,mx;varying vec2 vU;
      float z(vec2 u){float d=texture2D(tD,u).r;return near*far/(far-d*(far-near));}
      float coc(float d){return clamp(ap*(d-focus)/d,-1.,1.)*mx;}
      void main(){float d0=z(vU),c0=abs(coc(d0));vec3 a=min(texture2D(tC,vU).rgb,vec3(12.));float w=1.;
        float R=max(c0,mx*.35*step(.5,ap)*0.+c0);
        if(R<.6){float cN=0.;for(int i=0;i<4;i++){float an=float(i)*1.5708+.4;cN=max(cN,-coc(z(vU+vec2(cos(an),sin(an))*px*mx*.6)));}R=max(R,cN);}
        if(R>.6){for(int i=0;i<22;i++){float r=sqrt((float(i)+.5)/22.),th=float(i)*2.39996;vec2 u=vU+vec2(cos(th),sin(th))*r*R*px;float d=z(u),c=coc(d);float k=(c<0.||d<=d0+.05*d0)?smoothstep(r*R-1.5,r*R+.5,abs(c)):min(c0,abs(c))/max(R,.001);k=max(k,(d>d0)?smoothstep(0.,1.,c0/max(R,.001))*.6:0.);a+=min(texture2D(tC,u).rgb,vec3(12.))*k;w+=k;}}
        gl_FragColor=vec4(a/w,1.);}`,{tC:U(null),tD:U(depth),px:U(new THREE.Vector2(1/w,1/h)),near:U(.1),far:U(100),focus:U(3),ap:U(0),mx:U(14)});
    this.mPre=M(`uniform sampler2D tC;uniform vec2 px;uniform float th;varying vec2 vU;void main(){vec3 s=vec3(0.);for(int y=0;y<2;y++)for(int x=0;x<2;x++){vec3 c=min(texture2D(tC,vU+(vec2(x,y)*2.-1.)*px).rgb,vec3(30.));float l=max(c.r,max(c.g,c.b));s+=c*max(l-th,0.)/max(l,.0001)/(1.+l*.15);}gl_FragColor=vec4(s*.25,1.);}`,{tC:U(null),px:U(new THREE.Vector2(1/w,1/h)),th:U(1)});
    this.mBlur=M(`uniform sampler2D tC;uniform vec2 d;varying vec2 vU;void main(){vec3 c=texture2D(tC,vU).rgb*.227;c+=(texture2D(tC,vU+d*1.3846).rgb+texture2D(tC,vU-d*1.3846).rgb)*.3162;c+=(texture2D(tC,vU+d*3.2308).rgb+texture2D(tC,vU-d*3.2308).rgb)*.0703;gl_FragColor=vec4(c,1.);}`,{tC:U(null),d:U(new THREE.Vector2())});
    this.mOut=M(`uniform sampler2D tC,b0,b1,b2,b3;uniform float ex,bl,vg,gr,sat,con,bw,fade,ab,fr,flk,scr;uniform vec3 tint,lift;varying vec2 vU;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 aces(vec3 v){v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
      void main(){vec2 u=vU;vec2 q=u-.5;vec3 c;if(ab>0.){c=vec3(texture2D(tC,u+q*ab).r,texture2D(tC,u).g,texture2D(tC,u-q*ab).b);}else c=texture2D(tC,u).rgb;
        vec3 b=texture2D(b0,u).rgb*.9+texture2D(b1,u).rgb*.8+texture2D(b2,u).rgb*.7+texture2D(b3,u).rgb*.6;c+=b*bl;
        c*=ex*tint*(1.+flk*(h(vec2(fr,7.))-.5));float r=dot(q*vec2(1.,.82),q*vec2(1.,.82))*2.6;c*=mix(1.,clamp(1.-r,0.,1.),vg*1.4);
        c=aces(c/.6*.72);c=pow(c,vec3(1./2.2));c=(c-.5)*con+.5+lift*(1.-c);float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,sat);
        if(bw>0.){vec3 m=vec3(l)*vec3(1.03,1.,.94);c=mix(c,m,bw);}
        if(scr>0.){float sx=h(vec2(floor(fr/3.),3.));float ln=smoothstep(.0012,0.,abs(u.x-sx))*step(.55,h(vec2(floor(fr/3.),9.)));c+=ln*.12*scr;vec2 dp=vec2(h(vec2(fr,1.)),h(vec2(fr,2.)));float dd=length((u-dp)*vec2(1.78,1.));c-=smoothstep(.006,.003,dd)*.35*scr*step(.6,h(vec2(fr,5.)));}
        gl_FragColor=vec4(clamp(c,0.,1.),dot(clamp(c,0.,1.),vec3(.299,.587,.114)));}`,
      {tC:U(null),b0:U(null),b1:U(null),b2:U(null),b3:U(null),ex:U(1),bl:U(.5),vg:U(.3),gr:U(.02),sat:U(1),con:U(1),bw:U(0),fade:U(1),ab:U(0),fr:U(0),flk:U(0),scr:U(0),tint:U(new THREE.Vector3(1,1,1)),lift:U(new THREE.Vector3())});
  }
  // FXAA-style edge smoothing on the tone-mapped picture (HDR edges stay jagged after an MSAA resolve), then grain and fade.
  makeFinal(){const U=v=>({value:v});return new THREE.ShaderMaterial({vertexShader:VS,depthTest:false,depthWrite:false,toneMapped:false,uniforms:{tC:U(null),px:U(new THREE.Vector2(1/this.w,1/this.h)),gr:U(0),fade:U(1),fr:U(0)},fragmentShader:`uniform sampler2D tC;uniform vec2 px;uniform float gr,fade,fr;varying vec2 vU;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      void main(){vec4 m=texture2D(tC,vU);vec3 c=m.rgb;float a=texture2D(tC,vU+vec2(-.5,-.5)*px).a,b=texture2D(tC,vU+vec2(.5,-.5)*px).a,d=texture2D(tC,vU+vec2(-.5,.5)*px).a,e=texture2D(tC,vU+vec2(.5,.5)*px).a;
        float lo=min(m.a,min(min(a,b),min(d,e))),hi=max(m.a,max(max(a,b),max(d,e)));
        if(hi-lo>max(.045,hi*.11)){vec2 r=vec2(-((a+b)-(d+e)),(a+d)-(b+e));float q=max((a+b+d+e)*.03,.0078);r=clamp(r/(min(abs(r.x),abs(r.y))+q),-7.,7.)*px;
          vec3 A=.5*(texture2D(tC,vU-r*.16667).rgb+texture2D(tC,vU+r*.16667).rgb);vec4 p1=texture2D(tC,vU-r*.5),p2=texture2D(tC,vU+r*.5);vec3 B=A*.5+.25*(p1.rgb+p2.rgb);float lb=dot(B,vec3(.299,.587,.114));c=(lb<lo||lb>hi)?A:B;}
        float g=h(gl_FragCoord.xy+fr*vec2(17.13,9.77))-.5;c+=g*gr*(1.-.5*m.a);gl_FragColor=vec4(clamp(c,0.,1.)*fade,1.);}`})}
  pass(m,t){this.quad.material=m;this.r.setRenderTarget(t);this.r.render(this.s,this.cam)}
  render(scene,camera,p,frame){p={...POST_DEFAULTS,...p};const r=this.r;r.setRenderTarget(this.main);r.clear();r.render(scene,camera);let src=this.main.texture;
    if(p.aperture>0){const u=this.mDof.uniforms;u.tC.value=src;u.near.value=camera.near;u.far.value=camera.far;u.focus.value=p.focus;u.ap.value=p.aperture;u.mx.value=p.maxBlur*this.h/1080;this.pass(this.mDof,this.dof);src=this.dof.texture}
    if(p.bloom>0){this.mPre.uniforms.tC.value=src;this.mPre.uniforms.th.value=p.bloomThreshold/p.exposure;this.pass(this.mPre,this.b[0][0]);
      this.b.forEach(([a,b],i)=>{const u=this.mBlur.uniforms;if(i>0){u.tC.value=this.b[i-1][0].texture;u.d.value.set(0,0);this.pass(this.mBlur,a)}u.tC.value=a.texture;u.d.value.set(1/a.width,0);this.pass(this.mBlur,b);u.tC.value=b.texture;u.d.value.set(0,1/a.height);this.pass(this.mBlur,a)})}
    const u=this.mOut.uniforms;u.tC.value=src;this.b.forEach((b,i)=>u['b'+i].value=b[0].texture);u.ex.value=p.exposure;u.bl.value=p.bloom*.35;u.vg.value=p.vignette;u.gr.value=p.grain;u.sat.value=p.saturation;u.con.value=p.contrast;u.bw.value=p.bw;u.fade.value=p.fade;u.ab.value=p.aberration;u.fr.value=frame%4096;u.flk.value=p.flicker;u.scr.value=p.scratch;u.tint.value.set(...p.tint);u.lift.value.set(...p.lift);
    this.pass(this.mOut,this.ldr);const v=(this.mFin||=this.makeFinal()).uniforms;v.tC.value=this.ldr.texture;v.gr.value=p.grain;v.fade.value=p.fade;v.fr.value=frame%4096;this.pass(this.mFin,null)}
}
