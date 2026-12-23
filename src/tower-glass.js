// Both building passes see the same strip of reflected sky. Sample the
// moving weather field at the reflection ray's intersection with the cloud
// deck. A very shallow ray samples a band of distant roof silhouettes.
export const towerSky=`
vec3 mirrorDistrict(vec3 p,vec3 r,vec3 glass,float panel,float fidelity){
 float facing=clamp(r.y+.012*(panel-.5),-.67,1.);
 vec2 azimuth=r.xz/max(.001,length(r.xz));
 vec2 at=azimuth*17.;
 float skyline=.235*hash2(floor(at))+.079*hash2(floor(at*2.7))-.028;
 float row=floor(r.y*63.);
 float light=hash2(floor(azimuth*94.)+vec2(row,0.));
 vec3 city=vec3(.119,.164,.208)*(.58+day*.51+.34*noise2(at*1.9));
 vec3 blue=skyBase(r);
 city*=.45+.54*light;
 if(facing>.014&&fidelity>.003&&quality>0){
   blue=mix(blue,cirrus(blue,r,p),fidelity);
   vec2 hit=p.xz+r.xz*(max(0.,deck.x-p.y)/(r.y+.071));
   vec4 signal=cloudSignal(hit);
   float w=smoothstep(cloudCut()-.09,cloudCut()+.12,signal.x)*smoothstep(0.,204.,deck.x-p.y)*fidelity;
   vec3 stratus=mix(cloudBase,cloudEdge,signal.y*.62+signal.z*.24);
   blue=mix(blue,stratus,w*smoothstep(.014,.13,facing));
 }
 float sky=smoothstep(skyline-.024,skyline+.034,facing);
 float flashBand=pow(max(0.,dot(r,sun)),148.)*directSun;
 vec3 reflection=mix(city,blue,sky)+flashBand*tintSun*.294;
 return reflection*(.437+glass*.871)*(.735+panel*.368);
}
`

// The horizon mesh carries facade-local columns and storeys. This avoids
// precision loss from the metre coordinate at the edge of the world.
// IDs 75–77 carry walls, 78 carries roof structure and 79 light strips.
export const towerVertex=`
    coverage=vec2(0.,4.);
    treeUV.z=74.-k;
    if(k<78.){
      vec3 q=round(tone.rgb*255.);
      treeUV.xy=q.rg;
      treeUV.w=q.b;
      groundColor=k==75.?vec3(.219,.517,.602):k==76.?vec3(.321,.413,.537):vec3(.222,.479,.492);
      groundColor*=.852+mod(q.b,13.)*.026;
    }
`

export const towerDistance=`
   if(treeUV.z < -4.5){
     mirror=base*(1.09+.82*(1.-day));
     base=vec3(0.);
   }else if(treeUV.z < -3.5){
     brightness*=.84;
     if(abs(n.y)<.46)base*=.779;
   }else{
     vec2 pos=treeUV.xy;
     vec2 face=floor(pos);
     vec2 edge=abs(fract(pos)-.5);
     vec2 w=min(vec2(.27),max(vec2(.007),fwidth(pos)*.535));
     float seed=hash2(face+vec2(treeUV.w,0.));
     float daylit=hash2(floor(vec2(pos.x*2.,pos.y))+vec2(0.,treeUV.w));
     float room=hash2(floor(vec2(pos.x*.4286,pos.y))+vec2(treeUV.w,0.));
     float belt=smoothstep(.364-w.y,.364+w.y,edge.y);
     float post=smoothstep(.456-w.x,.456+w.x,edge.x);
     float cap=fract(pos.y);
     bool china=treeUV.z> -1.5;
     bool gulf=treeUV.z< -2.5;
     float cadence=china?8.:gulf?6.:3.;
     float floorIndex=floor(pos.y+.5);
     float beam=step(mod(floorIndex,cadence),.1);
     float normalLight=mix(.42,.72,seed);
     float thin=1.-smoothstep(380.,1010.,range);
     vec3 ref=reflect(ray,n);
     float frame=max(.82*belt,post*.77);
     float shade=1.-frame*mix(.45,1.,thin);
     vec3 window=mirrorDistrict(worldPos,ref,base,daylit,thin*.416);
     vec3 strip=china?vec3(.142,.629,.872):gulf?vec3(.951,.586,.271):vec3(.611,.732,.885);
     vec3 tint=mix(vec3(1.,.635,.322),vec3(.724,.894,1.),step(.61,seed));
     float lamp=step(.768,room*.72+.28*daylit)*(1.-smoothstep(.08,.7,day));
     float line=max(.0,1.-abs(pos.y-floorIndex)/(.048+w.y));
     float lum=beam*line*step(2.5,pos.y)*(.08/(.08+w.y));
     float sill=smoothstep(.68,.95,cap);
     if(gulf){
       float grille=abs(abs(fract(pos.x+pos.y*.25)-.5)-.45);
       frame=max(frame,(1.-smoothstep(.022,.032+w.x,grille))*.44*thin);
     }
     mirror=window*shade*(.41+normalLight*.38);
     mirror+=tint*lamp*(.451+sill*.214)*shade;
     mirror+=strip*lum*(.404+.577*(1.-day));
     base=mix(base*(.35+.23*daylit),gulf?vec3(.71,.568,.382):vec3(.16,.19,.245),frame*.68);
     brightness*=.69;
   }
`
