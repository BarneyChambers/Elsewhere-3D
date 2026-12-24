// A pale field of diamond quarries, a coloured border and one small
// four-lobed medallion. The cames live on the breakable quad itself.
// The room-facing side remains open to the daylight and sight probe.
export const lancetGlass=`
  if(!gl_FrontFacing)discard;
  vec2 uv=st-.5;
  vec2 fw=max(fwidth(st),vec2(.0005));
  float feather=min(.069,.53*max(fw.x,fw.y));
  float nearDetail=1.-smoothstep(.015,.071,feather);
  float facing=sat(-dot(n,ray));
  float skim=pow(1.-facing,3.);
  vec3 r=reflect(ray,n);
  float edge=min(.5-abs(uv.x),(.5-abs(uv.y))*1.46);
  vec2 bias=vec2(uv.x*4.55,uv.y*5.78);
  vec2 lat=vec2(bias.x+bias.y,bias.x-bias.y)+.5;
  float sparkle=hash2(floor(lat));
  vec2 diag=abs(fract(lat)-.5);
  float came=1.-smoothstep(.47-5.*feather,.47+5.*feather,max(diag.x,diag.y));
  vec2 med=abs(vec2(uv.x,uv.y*1.46));
  float foil=length(vec2(max(med.x,med.y)-.116,min(med.x,med.y)));
  float core=length(med);
  float lobes=1.-smoothstep(.103-feather,.103+feather,foil);
  float gold=1.-smoothstep(.015-feather,.015+feather,min(abs(foil-.102),abs(edge-.106)));
  float border=1.-smoothstep(.091-feather,.091+feather,edge);
  float lead=max((1.-came)*nearDetail,1.-smoothstep(.022-feather,.022+feather,edge));
  float bar=1.-smoothstep(.008-feather,.008+feather,abs(abs(uv.y)-.231));
  lead=max(lead,bar*nearDetail);
  float accent=1.-smoothstep(.048-feather,.048+feather,core);
  vec3 honey=vec3(.82,.564,.219);
  vec3 ruby=vc*(1.024+.203*sparkle);
  vec3 grey=vec3(.197,.286,.32)*(.72+.39*sparkle);
  float enamel=max(border,lobes);
  vec3 hue=mix(grey,ruby,.134+.866*enamel);
  hue=mix(hue,honey,max(gold*.831,accent));
  albedo=mix(hue,vec3(.067,.079,.084),lead);
  float clear=1.-lead;
  float contact=smoothstep(.024,.14,edge);
  reflections=mix(vec3(.135,.162,.157),skyBase(r),smoothstep(.037,.53,r.y))*(.43+.25*contact);
  reflectivity=(.154+.447*skim)*clear;
  emissive=clear*(.062+.16*enamel)*(.49+.51*day);
  opacity=mix(.169+.331*skim+.239*enamel+.127*(1.-contact),1.,max(lead,smoothstep(11.,19.5,d)));
  spec=.32*clear;
  shine=.147;
`
