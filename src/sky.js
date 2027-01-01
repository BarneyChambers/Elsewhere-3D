// Ground, meadow blades and distant ridges share one extinction curve.
// Otherwise a tuft can stay black in fog long after its soil turns pale.
export const airPath=`
uniform vec2 lowMist;
float airVisibility(float range,float d){
 return exp(-range*(.00072+rain*.00056+mistLevel*.00061)-min(d,8000.)*.000094);
}
vec3 airColor(vec3 r){
 float strength=.194*directSun+.115*twilight;
 vec3 scatter=vec3(0.);
 if(strength!=0.)scatter=tintSun*pow(clamp(dot(r,sun),0.,1.),8.)*strength;
 return horizon*.946+scatter+vec3(.29,.375,.47)*flash;
}
// Mist below a storm deck receives cool skylight. Farther away the
// same veil picks up the horizon colour. Visibility still controls the
// fraction of lost contrast, including around silhouettes and roots.
vec3 mistColour(vec3 r,float distance3D){
 vec3 air=airColor(r);
 float shade=twilight*rain*(1.-smoothstep(410.,3150.,distance3D));
 float face=max(dot(r,sun),0.);
 vec3 low=mix(vec3(.212,.217,.315),horizon*.67,.19+.23*face*face);
 return mix(air,low+vec3(.29,.375,.47)*flash,min(.94,1.35*shade));
}
float worldVisibility(float horizontal,float distance3D,float rise){
 if(flight>.5)return airVisibility(horizontal,distance3D);
 float density=fog;
 // Visibility is shared by all presets, including automatic fallback.
 if(lowMist.y>.0){
   // Integrate a shallow ground layer at two points along the sightline.
   // No division by ray slope at the horizon. The far chart integrates
   // the identical first 258 metres before applying its outer loss.
   vec2 altitude=(cameraPosition.y-lowMist.x)+rise*vec2(.25,.75);
   vec2 above=clamp(altitude*(1./19.),0.,1.);
   density-=lowMist.y*.5*(above.x+above.y);
 }
 float haze=distance3D*density;
 return .77*exp(-haze*1.14)+.23*exp(-haze*.31);
}
`

// All projected positions are relative to the renderer origin. The motion
// offsets restore the world phase in double precision before the draw.
export const atmosphere=`
uniform sampler2D weatherField;
uniform vec4 cloudUV,lightning;
uniform vec3 cloudBase,cloudEdge,moon;
uniform vec2 deck,sidereal;
uniform float skyCover,mistLevel,storm,moonlight,twilight,directSun,flash;
${airPath}
vec3 skyBase(vec3 r){
 vec3 air=airColor(r);
 vec3 space=air;
 // Below the horizon the zenith and both radiant terms vanish.
 // Reflected moonlight can still reach a downward ray.
 if(r.y>0.){
   space=mix(air,zenith,pow(sat(r.y),.628));
   float radiant=smoothstep(.0,.17,r.y);
   if(twilight!=0.){
     float gold=(1.-smoothstep(.068,.51,r.y))*twilight;
     space+=vec3(.13,.021,-.041)*gold*(.41+.59*sat(dot(r.xz,sun.xz)))*radiant*(1.-storm);
   }
   if(directSun!=0.){
     float x=sat(dot(r,sun));
     space+=tintSun*(pow(x,7.)*.11+pow(x,81.)*.188)*directSun*radiant;
   }
 }
 if(moonlight!=0.)space+=vec3(.136,.272,.39)*moonlight*pow(sat(dot(r,moon)),18.);
 return space;
}
// The upper wind shears a distant veil across low cumulus banks. Both
// layers have parallax from real world-space eye position, even in flight.
vec3 cirrus(vec3 col,vec3 r,vec3 source){
 float height=deck.y-source.y;
 if(height<=0.)return col;
 vec2 q=cloudUV.zw+(source.xz+r.xz*height/(r.y+.082))/16384.;
 vec4 curl=texture(weatherField,q);
 vec4 streak=texture(weatherField,q+vec2(curl.r*.078,curl.g*.027));
 float density=streak.b*.702+streak.a*.153+curl.g*.145;
 float opacity=smoothstep(.454,.849,density)*(.523+.33*skyCover);
 float hot=pow(sat(dot(r,sun)),4.6);
 vec3 bright=mix(cloudEdge,vec3(1.,.357,.142),twilight*.78*(1.-storm));
 vec3 fringe=mix(cloudBase,bright,sat(.718+hot*.47-density*.42));
 float fade=smoothstep(.009,.128,r.y)*smoothstep(0.,680.,height);
 return mix(col,fringe,opacity*fade);
}
vec4 cloudSignal(vec2 p){
 vec2 low=p/8192.+cloudUV.xy;
 vec2 high=p/16384.+cloudUV.zw;
 vec4 mass=texture(weatherField,low);
 vec4 detail=texture(weatherField,high*3.+(mass.ga-.5)*.085);
 vec4 fringe=texture(weatherField,low*4.+(detail.ag-.5)*.048);
 float density=mass.r*.682+detail.g*.233+fringe.a*.085+.033;
 return vec4(density,detail.g,fringe.a,mass.b);
}
float cloudCut(){
 return mix(.708,.242,skyCover);
}
float cloudShadow(vec3 p){
 if(quality==0||directSun<.012||skyCover<.134)return 1.;
 float altitude=deck.x-p.y;
 if(altitude<=0.)return 1.;
 vec2 q=p.xz+sun.xz*(altitude/max(.071,sun.y+.071));
 vec4 a=textureLod(weatherField,q/8192.+cloudUV.xy,1.25);
 vec4 b=textureLod(weatherField,3.*(q/16384.+cloudUV.zw)+(a.ga-.5)*.085,1.45);
 float value=a.r*.682+b.g*.233+.076-cloudCut();
 return 1.-smoothstep(-.137,.113,value)*.67;
}
// When crossing through a deck in survey flight, use the same world
// intersections for the cloud tops over the ground as for the ceiling.
vec3 aerialClouds(vec3 col,vec3 point){
 float above=cameraPosition.y-deck.x;
 if(flight<.5||above< -195.)return col;
 float span=cameraPosition.y-point.y;
 float cloudFog=1.-smoothstep(.0,195.,abs(above));
 if(cloudFog>.0){
   float body=cloudSignal(cameraPosition.xz).r-cloudCut();
   float fog=smoothstep(-.047,.072,body)*cloudFog;
   col=mix(col,mix(cloudBase,cloudEdge,.41),fog*(1.-exp(-length(point-cameraPosition)*.004)));
 }
 if(above<=0.||span<above)return col;
 vec2 uv=mix(cameraPosition.xz,point.xz,above/span);
 float range=length(uv-cameraPosition.xz)/(1.+above*.00032);
 float haze=1.-smoothstep(2330.,6970.,range);
 if(haze<.001)return col;
 vec4 values=cloudSignal(uv);
 float d=values.r-cloudCut();
 float cover=smoothstep(-.056,.119,d)*smoothstep(0.,184.,above)*smoothstep(0.,106.,span-above);
 float contour=texture(weatherField,(uv+sun.xz*289.)/8192.+cloudUV.xy).r;
 vec3 tops=mix(cloudBase,cloudEdge,sat(values.g*.41+d+.402+(values.r-contour)*1.45));
 return mix(col,tops,cover*haze*mix(.867,.466,smoothstep(2400.,27600.,above)));
}
`
export const dome=`
varying vec3 vRay;

// Rotate the original direction about the celestial pole. Hashing in
// three dimensions avoids longitude seams and pinching above the player.
vec3 constellations(vec3 r){
 vec3 pole=vec3(0.,sin(sidereal.y),-cos(sidereal.y));
 float c=cos(sidereal.x),s=sin(sidereal.x);
 vec3 v=r*c+cross(pole,r)*s+pole*dot(pole,r)*(1.-c);
 vec3 p=v*96.,cell=floor(p);
 float seed=hash2(cell.xy+cell.z*79.83);
 vec3 q=fract(p)-.5;
 float mag=smoothstep(.923,.9998,seed);
 float core=1.-smoothstep(.021,.131,length(q));
 float glow=1.-smoothstep(.043,.312,length(q));
 float power=(.852+.138*sin(time*2.4+seed*721.))*mag*(core+.213*glow);
 vec3 star=mix(vec3(.573,.811,1.),vec3(1.,.914,.678),fract(seed*772.));
 float band=1.-smoothstep(.0,.352,abs(dot(v,vec3(.461,.24,.854))+.2));
 float dust=fbm(v.xz*12.+v.y*4.);
 return vec3(.081,.124,.186)*dust*band+star*power;
}
vec3 firmament(vec3 r){
 vec3 col=skyBase(r);
 float horizonFade=smoothstep(-.023,.054,r.y);
 if(day<.86&&r.y>.029){
   float starVisibility=(1.-smoothstep(.0,.79,day))*smoothstep(.026,.36,r.y);
   if(starVisibility!=0.)col+=constellations(r)*starVisibility;
 }
 float radius=mix(.039,.057,twilight);
 float angular=length(r-sun);
 float disk=1.-smoothstep(radius-.0018,radius+.0018,angular);
 if(directSun!=0.){
   float x=sat(dot(r,sun));
   float glare=pow(x,103.)*.181+pow(x,398.)*.247;
   col+=tintSun*glare*directSun;
 }
 float below=1.-smoothstep(-110.,310.,cameraPosition.y-deck.x);
 col=mix(col,vec3(1.,.969,.701),disk*horizonFade*(1.-smoothstep(.687,.912,skyCover)*.974*below));
 float y=dot(r,moon);
 if(y>.98&&day<.998){
   vec3 tangent=(r-moon*y)/.039;
   float ll=dot(tangent,tangent);
   vec3 normal=tangent-moon*sqrt(max(0.,1.-ll));
   float light=smoothstep(-.132,.223,dot(normal,sun));
   vec3 rock=texture(weatherField,tangent.xz*.125+tangent.y*.131).rgb;
   vec3 surface=mix(vec3(.054,.089,.148),vec3(.951,.91,.763)*(.813+.32*rock.g),light);
   float edge=1.-smoothstep(.936,1.056,ll);
   col+=vec3(.146,.237,.303)*moonlight*pow(y,216.);
   col=mix(col,surface,edge*horizonFade*(1.-day));
 }
 return col;
}

vec3 cumulus(vec3 col,vec3 r){
 float height=deck.x-cameraPosition.y;
 if(height< -185.)return col;
 float distanceToLayer=max(0.,height)/(r.y+.071);
 vec2 p=cameraPosition.xz+r.xz*distanceToLayer;
 vec4 v=cloudSignal(p);
 float d=v.r-cloudCut();
 float front=smoothstep(.632,.966,skyCover);
 float scud=.5;
 if(front>.0){
   // Dark, torn low clouds run across and under the main cloud bank in a
   // storm. They advect with a different wind shear and perspective.
   vec2 q=(cameraPosition.xz+r.xz*distanceToLayer*.611)/8192.+cloudUV.xy;
   vec4 low=texture(weatherField,q*2.+v.bg*.058);
   scud=.56*low.r+.284*low.g+.156*low.a;
   d+=front*(scud-.39)*.521;
 }
 float skyHeight=smoothstep(.005,.112-.036*front*twilight,r.y);
 float overhead=smoothstep(.0,349.,height);
 float pin=1.-smoothstep(.0,195.,abs(height));
 float opacity=mix(smoothstep(-.09,.118,d),1.,front*.96)*skyHeight*overhead;
 opacity=max(opacity,pin*smoothstep(-.077,.081,d));
 if(opacity<.001)return col;
 float thick=smoothstep(.011,.281,d);
 float burn=1.-smoothstep(.0,.147,d);
 float toward=sat(dot(r,sun));
 vec2 stepSun=(sun.xz-r.xz*sun.y);
 vec4 exposed=texture(weatherField,(p+stepSun*219.)/8192.+cloudUV.xy);
 float contour=clamp((v.r-exposed.r-.049)*1.54,-.391,.485);
 float deckLight=sat(.722+contour*.82+.16*(v.g-.53)-.481*thick);
 float edgeLight=burn*sat(.08+contour*.63+.85*toward*toward);
 // Silver lining follows the light source. Keep a soft bank elsewhere.
 vec3 gold=mix(cloudEdge,vec3(1.,.813,.36),twilight*.66);
 vec3 coral=mix(cloudBase,vec3(.87,.405,.254),twilight*.72*(1.-storm));
 vec3 pigment=mix(cloudBase,coral,smoothstep(.0,.423,deckLight));
 pigment=mix(pigment,cloudEdge,smoothstep(.322,1.,deckLight));
 pigment=mix(pigment,gold,edgeLight*(1.-storm*.62));
 if(directSun!=0.)pigment+=tintSun*pow(toward,9.)*burn*directSun*.331;
 pigment+=vec3(.11,.191,.296)*moonlight*(deckLight+.091);
 vec3 bank=mix(cloudBase,cloudEdge,sat(.72-scud*.69+contour*.42-thick*.19));
 pigment=mix(pigment,bank,front*.738);
 pigment*=1.-front*smoothstep(.327,.647,scud)*.32;
 // Sunlit gaps pick out the ragged lower edge of the cloud shelf.
 // Use the same moving field for both contours and the dark upper folds.
 float glow=front*twilight*(1.-storm);
 if(glow>.001){
   float light=smoothstep(.04,.23,r.y);
   float folds=contour*.85+(v.g-.5)*.48+(v.b-.5)*.36+(v.a-.5)*.22;
   if(quality>0){
     vec2 uv=p/8192.+cloudUV.xy;
     vec4 lace=texture(weatherField,uv*11.+(v.gb-.5)*.17);
     folds+=dot(lace.ga-vec2(.5),vec2(.19,.14));
     // The underside has depth. Project the lowest cuffs onto a curved
     // sheet, avoiding the long horizontal smears of a flat cloud plane.
     vec2 puff=(cameraPosition.xz+r.xz*height/(r.y+.285))/8192.+cloudUV.xy;
     vec4 banklet=texture(weatherField,puff*6.+(lace.gr-.5)*.065);
     folds+=dot(banklet.rg-vec2(.5),vec2(.39,.24));
   }
   float cut=d-folds*.46+light*.17;
   float lining=1.-smoothstep(.021,.227,cut);
   float opening=1.-smoothstep(-.012,.088,cut);
   float direction=.39+.61*toward*toward;
   vec3 shadow=mix(cloudBase*vec3(.77,.93,1.16),cloudEdge,sat(.273+folds*.71-.27*scud-.14*light));
   vec3 copper=mix(cloudEdge,vec3(1.,.616,.39),toward*.83);
   vec3 torn=mix(shadow,copper,lining*direction*(1.-.54*light));
   pigment=mix(pigment,torn,sat(glow*1.63));
   opacity*=1.-opening*glow*.53;
 }
 float stroke=(v.a-.5)*.081+(v.b-.5)*.093;
 pigment*=1.+stroke;
 vec3 obscured=mix(col,pigment,opacity*(.829+.168*front));
 float haze=smoothstep(.031,.196,r.y);
 return mix(mix(airColor(r),obscured,.61),obscured,max(pin,haze));
}

// A narrow branching flash, followed by an illuminated bank. Its shape
// is keyed to the event and stationary for the entire discharge.
vec3 chargedCloud(vec3 col,vec3 r){
 if(flash<=.001)return col;
 vec2 aim=lightning.xy;
 float angle=dot(r.xz,vec2(aim.y,-aim.x));
 float face=smoothstep(.193,.921,dot(aim,r.xz));
 float glow=face*exp(-abs(angle)*5.-abs(r.y-.28)*3.);
 col+=vec3(.473,.56,.642)*flash*(.27+glow*1.29);
 if(face<.71||abs(angle)>.253||r.y>.449||lightning.z>.267)return col;
 float h=r.y;
 float kink=(noise2(vec2(lightning.w,h*21.))-.5)*.063+
            (noise2(vec2(lightning.w+11.,h*68.))-.5)*.031+
            (noise2(vec2(lightning.w+7.,h*131.))-.5)*.017;
 float path=angle+kink+.118*h;
 float branch=path-(.25-h)*.31+kink*.37;
 float core=1.-smoothstep(.00057,.003,abs(path));
 float fork=(1.-smoothstep(.0,.0019,abs(branch)))*smoothstep(.102,.24,h)*(1.-smoothstep(.24,.256,h));
 float extent=smoothstep(.012,.081,h)*(1.-smoothstep(.279,.433,h));
 return col+vec3(.726,.891,1.)*(core+fork+exp(-abs(path)*97.)*.43)*extent*flash;
}
void main(){
 // Uniform across the whole draw. Preserve cloud texture derivatives
 // during the gradual transition down an entrance stair.
 if(burial==1.){
   gl_FragColor=vec4(.038,.055,.066,1.);
   return;
 }
 vec3 r=normalize(vRay);
 vec3 air=airColor(r),color=air;
 if(r.y>.0){
   color=firmament(r);
   if(quality>0)color=cirrus(color,r,cameraPosition);
   color=cumulus(color,r);
   color=chargedCloud(color,r);
   color=mix(color,air,mistLevel*.743*(1.-smoothstep(.037,.69,r.y)));
   color=mix(air,color,smoothstep(.0,.044,r.y));
 }else if(flight>.5&&cameraPosition.y>deck.x-195.){
   // Continue the same cloud floor past the end of the distant survey mesh.
   float farRay=(max(cameraPosition.y-deck.x,0.)+1600.)/max(.0001,-r.y);
   color=aerialClouds(color,cameraPosition+r*farRay);
 }
 gl_FragColor=vec4(mix(color,vec3(.038,.055,.066),burial),1.);
}
`
