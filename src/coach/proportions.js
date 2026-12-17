import {clamp} from '../../Elsewhere/src/math.js'

// Cross the named generation with an independent wheelbase and cabin
// package. The measurements feed the actual hard points. A driver, wheel,
// window seal or lamp is never stretched along with the bodywork.
export function coachLayout(type,r,street,legacy){
  const {form,key}=type
  const bus=form==='bus',sport=form==='sport',panel=form==='panel'
  const freight=form==='box'||form==='rig',small=['kei','keivan','keitruck','mini','micro','trike'].includes(key)
  const special=['machine','formula','cart','racer','brass','buggy'].includes(form)
  const cut=r.int(0,3),pick=(...v)=>v[cut]
  const stance=pick(-.032,.022,-.013,.049)+r(-.016,.014)
  const scale=bus?1.39:small||special?.62:freight?.74:1
  const height=bus&&key!=='jeepney'?1.71:panel?1.86:sport?.76:1
  return {
    cut,
    length:1+(pick(.074,-.074,-.021,.028)+r(-.039,.039))*scale,
    width:1+pick(-.015,-.027,.042,.016)+r(-.016,.015),
    base:(pick(-.081,.034,.114,-.047)+r(-.056,.059))*scale,
    wheel:1+pick(-.044,-.015,.066,.041)+r(-.039,.029),
    hip:(pick(.072,.047,-.151,-.014)+r(-.057,.061))*(special||freight||panel||small?.32:1),
    sill:pick(-.028,-.018,.042,.016)+r(-.019,.021),
    stance:legacy||bus||special?0:stance*(sport||street?.59:1),
    roof:(pick(-.082,.113,-.024,.058)+r(-.047,.052))*height*(street?.64:1),
    taper:pick(.231,-.124,.083,-.218)+r(-.101,.086),
    rake:pick(-.112,.093,-.059,.133)+r(-.065,.069),
    tail:pick(-.061,-.025,.082,.038)+r(-.028,.017),
    inset:pick(-.031,.038,-.066,.019)+r(-.018,.024),
    front:pick(.111,-.079,.019,-.09)+r(-.081,.071),
    deck:pick(-.148,-.06,.219,.159)+r(-.088,.091),
    window:r(.882,1.13),lip:r(.026,.079)
  }
}

// Apply the secondary shape after model-specific fixtures have selected
// their stations, before a manual roof height or rake is fitted.
export function bodyLines(p){
  const {key,form,layout:d,sport,glassW,hip,kit,order}=p
  const cut=d.cut,has=(...keys)=>keys.includes(key)
  if(p.bus){
    if(key!=='tourbus'){
      const upper=has('double','sightseeing')
      p.top+=clamp(d.roof*.391,-.116,.148)
      p.roof=Math.max(p.roof,p.top+(upper?1.378:.349))
    }
    p.rear=has('school','jeepney')?p.rear:p.R+.078
    return
  }
  if(p.brass||p.single||p.legacy||p.form==='trike'||p.key==='monster')return
  const car=!p.utility&&!p.rugged||has('ute','kei','keivan','minibus','mpv')
  p.crown+=d.rake*(p.cabover?.52:1)
  p.roofW=clamp(p.roofW+p.w*d.inset*(car?1:.47),p.w*(key==='prototype'?.39:.589),glassW+.037)
  if(!p.cabover&&car){
    p.front=clamp(p.front+d.front,Math.max(p.doorA+.053,hip[0]+.419),p.F-.123)
    p.nose+=d.tail*(sport?-.72:-.54)
    p.tail+=d.tail
    p.fender+=cut===2?.038:cut===3?.017:0
    p.crease+=d.lip*.196
    if(!p.wagon){
      const deck=has('lowrider','executive','police','tuner','gt','muscle')?1.332:.77
      p.rear+=d.deck*deck
      p.cabEnd+=d.taper+d.deck*.577
    }else p.cabEnd+=d.taper*.76
    if(cut===0&&p.soft&&!p.vinyl){
      p.bow=(p.bow||.035)+.049
      p.rise=(p.rise||0)+.017
    }
  }
  if(!p.utility&&!p.single&&!p.brass&&form!=='buggy'){
    // Keep the glass deep enough for the seated eye line, even when
    // combining the shortest generation and the lowest roof pressing.
    const shift=Math.max(p.sill+(sport?.265:.306)-p.top,d.roof*.463)
    p.top+=shift;p.roof+=shift
  }
  if(key==='speedster'){
    // The four open cockpits range from a tiny flyscreen and flush
    // rear deck to an upright rally hoop or a raised ram-air duct.
    p.top=p.sill+clamp((p.top-p.sill)*[.848,.973,1.071,1.016][cut],.228,.511)
    p.crown=p.front-[.667,.592,.347,.44][cut]*d.window
    p.rear=Math.min(p.doorB-.261,p.rear+[-.073,.178,-.222,.083][cut])
    p.roof=p.cargoTop=p.top+.071
    kit.wings=cut===3||cut===2&&p.design.index===3
    kit.spoiler=cut===3?0:3
  }
  if(has('roadster','lowrider','hypercar','supercar','tuner')){
    if(key==='roadster'&&cut===3){
      p.open=false;p.vinyl=true;p.fourDoor=false
      p.cabEnd=p.doorB-.144;p.rear=p.cabEnd-.22
    }
    const spider=cut===0&&has('lowrider','hypercar')||cut===1&&key==='supercar'
    if(spider&&!order.spec?.hinge&&!(order.spec?.carrier>1)&&order.spec?.sunroof!==1){
      p.open=true;p.vinyl=false;p.fourDoor=false
      p.rear=Math.max(p.rear,p.doorB-.684)
      p.top=Math.max(p.sill+(key==='lowrider'?.358:.281),p.top-.018)
      p.crown=Math.max(p.crown,p.front-(key==='lowrider'?.48:.822))
    }
    if(key==='lowrider'){
      p.top=Math.min(p.top,p.sill+.478)
      p.roof=p.top+.072;p.cargoTop=p.roof
    }
    if(key==='lowrider'&&cut===2){
      p.rear=p.R+.319
      p.cabEnd=p.doorB-.153
      p.vinyl=false;p.bow=.042;p.rise=.023
    }
    if(has('hypercar','supercar','tuner')){
      if(cut===3){kit.wings=true;kit.spoiler=0}
      if(key==='supercar'&&cut===0){
        p.top=Math.max(p.sill+.254,p.top-.049)
        p.roof=p.cargoTop=p.top+.067
        p.nose-=.046;p.peak-=.033
        p.crown=p.hip[0]+.152;p.front+=.139
      }
      if(cut===2){kit.wings=true;kit.spoiler=2}
      if(cut===1&&key!=='tuner')kit.wings=false
    }
  }
  if(has('keivan','keitruck','post','minibus','panel','plumber','camper','cash')){
    if(cut===1&&!p.open&&!p.raised){
      p.raised=true
      const lift=key==='keitruck'?.081:.147
      p.roof+=lift;p.cargoTop+=lift
      p.top-=Math.min(.117,p.top-p.sill-.384)
    }
    if(cut===2&&p.panel){
      p.rear+=.029;p.cabEnd=p.rear+.221
      p.crown-=.145;p.roofW-=.047
    }
    if(cut===3&&key==='keivan'&&!order.spec?.carrier)kit.rack=true
  }
}

// The lower storey spans the chassis. A panorama car has swept upper
// screens. An observation car gives up two or three windows to a terrace.
export function upperDeck(p){
  const {R,front,roof,top,formCut:i,layout,design}=p
  const start=R+.082,b=front-.142
  const terrace=(b-start)*layout.window*(i===1?.246+.044*design.index:
    p.coachwork===2?.155:p.coachwork===1&&i===3?.257:0)
  const a=start+terrace
  const back=a+[.034,.065,.716,.153][i]*layout.window
  const wind=b-[.036,.218,1.073,.271][i]*layout.window
  const base=top+.396
  const crown=roof-[.189,.112,.137,.212][i]
  return {a,b,back,wind,terrace,base,crown}
}
