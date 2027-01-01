import {add,at,basis,dir,rect,roll,scale,TAU} from '../geo.js'
import {T} from '../surfaces.js'
import {fence,parked,placard,plinth,supply} from './site.js'

const ochre=0xbf8249,wood=0x684839,soot=0x392f2b

// Hang a fly above the highest corner, with an opening tall enough to
// walk into from either end. Each bedroll follows the land beneath it.
export function canopy(g,x,z,c){
  const {q,tile,u,m,n}=g,p=q(x,z)
  if(!tile.owns(p))return
  const a=basis(p,u),legs=rect(p,u,4.66,4.48)
  const edge=Math.max(...legs.map(foot=>tile.h(foot)))+2.15
  for(const r of legs){
    const low=tile.h(r)-.13
    m.pole(r,low,edge-low,.062,wood,T.wood,5)
    tile.solid(r,r,low,edge-low,null,.072)
  }
  m.beam(at(a(0,2.29),edge+.94),at(a(0,-2.29),edge+.94),.051,wood,T.wood,4)
  for(const s of [-1,1]){
    const side=s*2.61
    m.quad(at(a(side,-2.57),edge-.06),at(a(side,2.57),edge-.06),
      at(a(0,2.57),edge+.99),at(a(0,-2.57),edge+.99),s<0?c:scale(c,.87),T.cloth,2,1)
    for(const t of [-1,1])n.beam(at(a(s*2.33,t*2.24),edge-.1),at(a(0,t*2.24),edge+.94),.053,wood,T.wood,4)
    const b=a(s*1.31,.19),blanket=s>0?0x9f7351:0x67746a
    m.drape(tile,b,u,.048,1.03,2.1,blanket,T.plaid)
    n.beam(at(a(s*1.31-.45,1.16),tile.h(b)+.135),at(a(s*1.31+.45,1.16),tile.h(b)+.135),.124,blanket,T.cloth,7,.124,true)
  }
}

function embers(g,x,z){
  const {q,tile,u,m,n,s}=g,p=q(x,z)
  if(!tile.owns(p))return
  const y=tile.h(p)
  m.drape(tile,p,u,.031,1.18,1.18,soot,T.grime)
  for(let i=0;i<9;i++){
    const r=add(p,dir(i*TAU/9),.61)
    m.pole(r,tile.h(r)-.04,.175,.205,scale(0x84796b,roll(s,i)*.5+.72),T.stone,5,.12)
  }
  for(let i=0;i<3;i++){
    const d=dir(i*TAU/3)
    n.beam(at(add(p,d,.41),y+.07),at(add(p,d,-.12),y+.29),.07,soot,T.wood,4)
  }
}

function strays(g,x,z){
  const {q,tile,u,n,s}=g
  for(let i=0;i<5;i++){
    const p=q(x+roll(s,21+i)*1.92,z+roll(s,32+i)*1.58)
    if(!tile.owns(p))continue
    if(i%2)n.pole(p,tile.h(p),.15,.069,i>1?0x994d38:0x8c966f,T.enamel,6)
    else n.drape(tile,p,u,.026,.23,.29,0xcbbca1,T.paper)
  }
}

export function camp(g){
  const s=g.side,tarp=roll(g.s,7)<.5?0x58715f:0xa66b34
  canopy(g,-4*s,3,tarp)
  embers(g,0,-1)
  const bench=plinth(g,2.14,-1,.41,2.46,.41,wood,T.wood)
  if(bench)g.n.box(bench.p,bench.y,.57,.079,2.53,ochre,T.boards,g.u)
  supply(g,'food',-4*s,-.73,'food','Camp provisions',0x839880)
  strays(g,-1.27,-3.54)
  if(roll(g.s,8)<.4)canopy(g,5*s,4,0x636e7c)
  else if(g.road)parked(g,'van',7*s,0,g.v,false,3)
  else fence(g,g.q(-6,7.7),g.q(6,7.7),false,2)
}

// Two opposing returns, an open threshold and a run of broken window
// sills. The breast of the fireplace points towards the sole dry corner.
export function ruin(g){
  const {side:s,q,tile,u,m,n}=g
  const burnt=roll(g.s,15)<.46
  const c=burnt?0x806654:0xbda47f,t=burnt?T.brick:T.ashlar
  const frame=burnt?soot:wood
  // Preserve the clear opening and sill heights. Break the top courses
  // over each load-bearing run, even when only half the house is loaded.
  const wall=(x,z,w,d,h)=>{
    const pad=plinth(g,s*x,z,w,d,h,c,t)
    if(!pad)return
    const along=w>d,count=Math.max(2,Math.ceil(Math.max(w,d)/.51))
    const span=Math.max(w,d)/count,axis=along?u:g.v
    const salt=200+Math.round(x*10+z*23)
    m.box(pad.p,pad.y-h-.12,w+.081,.32,d+.081,scale(c,.66),T.stone,u)
    for(let i=0;i<count;i++){
      const k=salt+3*i,r=roll(g.s,k),offset=(i+.5-count*.5)*span
      const a=along?q(s*x+offset,z):q(s*x,z+offset)
      if(r<.18)continue
      const tint=scale(c,.64+.44*roll(g.s,k+1))
      m.box(a,pad.y-.021,span-.012,.136,.518,tint,T.brick,axis)
      if(r>.53)n.box(a,pad.y+.109,span-.05,.103,.48,scale(tint,.89),t,axis)
    }
  }
  wall(-4.69,1,.53,8.7,2.63)
  wall(-2.2,5.1,4.51,.53,3.06)
  wall(1.51,5.1,2.93,.53,.76)
  wall(3.77,5.1,1.6,.53,1.95)
  wall(4.31,3.03,.53,3.68,2.31)
  wall(4.31,-.06,.53,2.49,.53)
  wall(4.31,-2.32,.53,2.02,1.17)
  wall(2.94,-3.11,2.21,.53,1.63)
  wall(-3.42,-3.11,2.03,.53,.98)
  wall(-1.92,-3.11,.96,.53,.39)
  // One gable still carries the ridge and the ends of two rafters.
  // Hang the collapsed roof above head height, with the door still usable.
  const gable=q(-.19*s,5.1)
  if(tile.owns(gable)){
    const left=q(-4.52*s,5.1),right=q(4.3*s,5.1)
    const y=Math.max(tile.h(left),tile.h(right),tile.h(gable))+2.56
    const a=at(left,y+.45),b=at(right,y-.15),peak=at(gable,y+2.33)
    for(const foot of [a,b]){
      m.beam(foot,peak,.158,frame,T.wood,4)
      m.beam(foot,at(gable,y+.29),.149,frame,T.wood,4)
    }
    m.beam(peak,at(gable,y+.23),.121,frame,T.wood,4)
    m.beam(at(right,tile.h(right)+1.56),b,.132,frame,T.wood,4)
    m.beam(at(left,tile.h(left)+2.27),a,.132,frame,T.wood,4)
    m.beam(peak,at(q(-.19*s,1.06),y+2.12),.14,frame,T.wood,4,.093,true)
    m.beam(at(q(-.19*s,3.88),y+2.26),at(q(2.53*s,3.43),y+.82),.115,frame,T.wood,4,.064,true)
    m.beam(at(q(-.19*s,2.07),y+2.17),at(q(-2.36*s,2.58),y+1.29),.111,frame,T.wood,4,.062,true)
    tile.solid(left,right,y-.3,.89)
  }
  const door=q(.19*s,-3.11)
  if(tile.owns(door)){
    const a=q(-1.57*s,-3.11),b=q(1.96*s,-3.11)
    const top=Math.max(tile.h(a),tile.h(b),tile.h(door))+2.46
    for(const p of [a,b]){
      const y=tile.h(p)
      m.box(p,y,.195,top-y,.36,frame,T.wood,u)
      tile.obstacle(p,u,.195,.36,y,top-y)
    }
    m.box(door,top,3.97,.235,.36,frame,T.wood,u,true)
    tile.solid(a,b,top,.24,null,.16)
    const sill=q(2.92*s,-3.11),h=Math.max(...rect(sill,u,2.21,.53).map(p=>tile.h(p)))+1.63
    m.box(sill,h,2.21,.14,.64,scale(c,.81),T.stone,u)
    for(let i=0;i<4;i++){
      const p=q((2.1+i*.52)*s,-3.42),height=1.04+roll(g.s,i+69)*.43
      m.box(p,h-height,.46,height+.22,.071,scale(frame,1.17+.26*i),T.boards,u)
    }
    n.beam(at(q(1.89*s,-3.48),h-.98),at(q(3.94*s,-3.48),h+.13),.073,frame,T.wood,4)
  }
  const fire=plinth(g,-3.74*s,2.36,1.45,1.63,4.74,burnt?0x53413b:0x924e38,T.brick)
  if(fire){
    const {p,y}=fire
    m.box(p,y,1.63,.23,1.77,c,T.ashlar,u)
    m.box(q(-2.99*s,2.36),y-4.78,.09,1.23,1.09,soot,T.grime,u)
    for(const i of [-1,1])n.pole(q(-3.74*s,2.36+i*.381),y+.23,.51,.22,0x9e5a44,T.clay,6)
    m.beam(at(q(-4.65*s,1.71),y-1.93),at(q(.37*s,4.88),y-2.26),.135,frame,T.wood,4)
  }
  for(let i=0;i<17;i++){
    const x=s*(1.9+roll(g.s,81+i)*4.45),z=-3.89+roll(g.s,101+i)*4.78,p=q(x,z)
    if(!tile.owns(p))continue
    n.box(p,tile.h(p)-.065,.21+roll(g.s,99+i)*.31,.16+roll(g.s,60+i)*.159,.23,
      scale(c,.62+roll(g.s,10+i)*.43),t,dir(i*2.26))
  }
  if(burnt)embers(g,1.41*s,2.02)
  else fence(g,q(-8,8),q(5.5,8),false,2)
  supply(g,'keepsakes',-1.61*s,3.76,burnt?'scrap':'bag',burnt?'Charred trunk':'Evacuation trunk')
  strays(g,-.96,1.54)
}

export function layby(g){
  const {q,u,tile,side:s,m,n}=g
  parked(g,'stranded',6.6*s,1.65,g.v,false,1)
  const roof=plinth(g,-5.64*s,6.23,6.26,.22,2.54,0x6f7a79,T.seam)
  if(roof){
    const {p,y}=roof
    m.box(add(p,g.v,-1.34),y,6.67,.23,3.46,0x6b4936,T.rust,u,true)
    for(const dx of [-2.94,2.94]){
      const foot=q(-5.64*s+dx,3.76),low=tile.h(foot)-.17
      m.pole(foot,low,y-low,.098,0x5a5041,T.metal)
      tile.solid(foot,foot,low,y-low,null,.098)
    }
  }
  const bench=plinth(g,-6.18*s,5.33,3.26,.56,.41,wood,T.boards)
  if(bench)n.box(bench.p,bench.y,3.52,.074,.71,ochre,T.wood,u)
  supply(g,'supplies',-3.48*s,5.23,'bag','Lost luggage')
  strays(g,-5*s,1.04)
  fence(g,q(-10,9),q(11,9),false,s<0?4:1)
  placard(g,-7.25*s,-7.91,g.name,0x355573)
}
