// Both building passes see the same strip of reflected sky. Sample the
// moving weather field at the reflection ray's intersection with the cloud
// deck. A very shallow ray samples a band of distant roof silhouettes.
export const towerSky=`
// A tenant across two or three bays has the same light source and blinds.
// The storey pattern is shared by every pane in both meshes.
vec3 officeSuite(vec2 bay,float wall){
 float storey=hash2(vec2(wall,bay.y));
 vec2 desk=vec2(floor((bay.x+storey*3.)*.4)+wall,bay.y+3.);
 float room=hash2(desk);
 float shift=step(.693,room*.705+storey*.295)*step(.5,bay.y);
 float lit=shift*(1.-smoothstep(.035,.665,day));
 float cool=step(.52,hash2(desk+vec2(13.,8.))*.69+.31*storey);
 float blind=smoothstep(.35,.86,hash2(desk+vec2(11.,0.)));
 return vec3(lit,cool,blind);
}

vec3 mirrorDistrict(vec3 p,vec3 r,vec3 n,vec3 glass,float panel,float fidelity,vec4 address){
 float facing=clamp(r.y+.012*(panel-.5),-.67,1.);
 vec2 azimuth=r.xz/max(.001,length(r.xz));
 vec2 at=azimuth*17.;
 float skyline=.189*hash2(floor(at))+.046*hash2(floor(at*2.7))-.023;
 skyline-=min(.157,address.y*.0068);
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
 // Project the view onto the measured block across the street. Its roof
 // drops below the reflected horizon as the viewer looks at higher floors.
 // A smooth loss of detail keeps the second set of windows from sparkling.
 float across=dot(n,r);
 if(address.w>=8.&&across>.08){
   float street=2.5+5.*mod(address.w,8.);
   float height=6.36*floor(address.w*.125);
   float hand=address.z>=128.?-1.:1.;
   float lateral=dot(r.xz,vec2(n.z,-n.x))*hand;
   vec2 hit=address.xy*vec2(3.65,3.18)+vec2(lateral,r.y)*(street/across);
   float cut=1.-smoothstep(height-.22,height+.25,hit.y);
   cut*=smoothstep(.08,.48,across)*smoothstep(-8.,1.,hit.y);
   vec2 uv=hit/vec2(3.21,3.18);
   float room=hash2(floor(uv));
   vec2 lite=1.-smoothstep(vec2(.224,.214),vec2(.337,.293),abs(fract(uv)-.5));
   float pane=lite.x*lite.y;
   vec3 wall=mix(vec3(.338,.317,.292),city,pane*.89);
   wall*=.22+.635*day;
   wall+=vec3(.72,.463,.197)*pane*step(.817,room)*(1.-day);
   wall=mix(vec3(.231,.246,.269)*(.28+.53*day),wall,fidelity);
   reflection=mix(reflection,wall,cut*.87);
 }
 return reflection*(.371+glass*1.029)*(.827+panel*.301);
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
      groundColor=slope.rgb;
      hillside.w=round(slope.w*127.);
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
     float wall=round(treeUV.w);
     float seed=hash2(face+vec2(wall,0.));
     float daylit=hash2(floor(pos*vec2(2.,1.))+vec2(0.,wall));
     vec3 suite=officeSuite(face,wall);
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
     vec4 address=vec4(pos,wall,round(hillside.w));
     vec3 window=mirrorDistrict(worldPos,ref,n,base,daylit,thin*.55,address);
     vec3 strip=china?vec3(.142,.629,.872):gulf?vec3(.951,.586,.271):vec3(.611,.732,.885);
     vec3 tint=mix(vec3(.984,.621,.299),vec3(.707,.872,1.),suite.y);
     float line=max(.0,1.-abs(pos.y-floorIndex)/(.048+w.y));
     float lum=beam*line*step(2.5,pos.y)*(.08/(.08+w.y));
     float sill=smoothstep(.68,.95,cap);
     if(gulf){
       float grille=abs(abs(fract(pos.x+pos.y*.25)-.5)-.45);
       frame=max(frame,(1.-smoothstep(.022,.032+w.x,grille))*.44*thin);
     }
     float shade=1.-frame*mix(.45,1.,thin);
     float blind=suite.z*smoothstep(.938-suite.z*.51,.98-suite.z*.51,cap);
     mirror=window*shade*(.484+normalLight*.335-.142*blind);
     mirror+=tint*suite.x*(.42+sill*.246-blind*.12)*shade;
     mirror+=strip*lum*(.404+.577*(1.-day));
     base=mix(base*(.35+.23*daylit),gulf?vec3(.71,.568,.382):vec3(.16,.19,.245),frame*.68);
     brightness*=.69;
   }
`
