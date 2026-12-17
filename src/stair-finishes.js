import {T} from './mesh.js'

// The projected grain, cut tile and unfolded runner all use the chart on
// the built stair. Keep their scale and edge wear identical in both viewers.
export const stairFinishes=`
 if(m==${T.oakTread}||m==${T.banister}){
   vec2 p=m==${T.oakTread}?st:st.yx;
   float drift=tex(13,p*vec2(.49,1.)).r-.5;
   float arch=sin(p.x*5.+sin(p.x*2.+p.y*4.)+p.y*7.)*.019;
   vec2 uv=vec2(p.x*.29,p.y*.92+arch+.123*drift);
   float fibre=tex(13,uv*vec2(.42,10.2)).r;
   float grain=tex(13,uv*vec2(.85,2.9)).r;
   float w=fwidth(uv.y)*310.;
   float detail=(1.-smoothstep(.68,3.46,w))*.048*sin(310.*uv.y+9.8*grain);
   albedo*=.438+.57*grain+.426*fibre+detail;
   if(m==${T.oakTread})albedo*=1.-.285*smoothstep(.77,.96,st.y);
   spec=.252;shine=.127;
 }
 // The corners, bosses and bed joints are much smaller than a wall.
 // Sample the same bedding plane through the block, across UV seams
 // and changes in slope. The period divides the game origin wrap.
 if(m==${T.dressedStone}){
   vec3 P=vec3(worldXZ.x,vp.y,worldXZ.y);
   vec2 q=P.xz+vec2(.375,.75)*P.y;
   vec2 bed=vec2(P.x*.5+P.z*.625,P.y+P.z*.0625-P.x*.125);
   float cloud=tex(13,q*.5).r-.46;
   float grit=tex(2,bed*vec2(2.,3.)).r;
   float vein=tex(13,bed*vec2(.25,2.)+.35*cloud).r;
   float pore=tex(2,q*vec2(4.,5.)+.27*P.y).r;
   float shell=smoothstep(.54,.78,grit)*smoothstep(.37,.68,pore);
   albedo*=.772+cloud*.28+grit*.16+pore*.21+vein*.19+.24*shell;
   albedo*=mix(vec3(.91,.928,.94),vec3(1.047,1.034,1.018),smoothstep(.26,.61,vein));
   spec=.118+grit*.14;shine=.043;
 }
 if(m==${T.paintedRiser}){
   float shade=(1.-.39*smoothstep(.74,1.,st.y))*(.84+.16*smoothstep(.0,.099,st.y));
   albedo*=shade*(.952+.08*tex(13,st).r);
   spec=.132;shine=.07;
 }
 // Unroll the textile over the leading edge and up the next riser.
 // x spans the full runner, y is distance along the unfolded fabric.
 if(m==${T.stairCarpet}){
   float edge=min(st.x,1.-st.x);
   vec2 knot=abs(fract(st*vec2(5.,4.))-.5);
   float aa=clamp(length(fwidth(st))*3.,.016,.196);
   float corner=abs(dot(knot,vec2(1.))-.328);
   float yarn=1.-smoothstep(.029,.039+aa,corner);
   float braid=1.-smoothstep(.031,.049+aa,abs(fract(edge*35.)-.5));
   float band=step(edge,.099);
   vec3 wool=mix(albedo,albedo*.44,band);
   vec3 silk=mix(vec3(.94,.7,.36),vec3(.83,.83,.65),step(.069,edge));
   float seam=step(.084,edge)*step(edge,.091)+step(.014,edge)*step(edge,.026);
   albedo=mix(wool,silk,max(seam,mix(yarn*.76,braid,band)))*(.59+.62*tex(9,st*2.7).r);
 }
 if(m==${T.riserTile}){
   vec2 q=abs(fract(st)-.5);
   float rim=max(q.x,q.y),diag=(q.x+q.y)*.7071;
   float star=min(rim,diag),aa=clamp(length(fwidth(st))*.54,.002,.068);
   float edge=1.-smoothstep(.012,.021+aa,abs(star-.284));
   vec3 clay=vec3(.936,.869,.669);
   vec3 pigment=mix(clay,albedo,1.-smoothstep(.22,.226+aa,star));
   pigment=mix(pigment,vec3(.89,.488,.103),max(edge,1.-smoothstep(.06,.078+aa,star)));
   pigment=mix(pigment,albedo,smoothstep(.41,.43+aa,diag));
   albedo=mix(pigment,vec3(.29,.25,.19),smoothstep(.47-aa,.495,rim))*(.79+.32*tex(13,st*.33).r);
   spec=.39;shine=.16;
 }
 if(m==${T.treadPlate}){
   vec2 grid=st*23.;
   vec2 q=fract(grid)-.5;
   float signX=mod(floor(grid.x)+floor(grid.y),2.)*2.-1.;
   float ridge=length(vec2((q.x+signX*q.y)*3.8,q.x-signX*q.y));
   float detail=1.-smoothstep(.23,.74,length(fwidth(grid)));
   albedo*=.79+.38*tex(2,st).r+.45*detail*(1.-smoothstep(.26,.56,ridge));
   spec=.31;shine=.15;
 }
`
