import {add,dot,sub,dist} from './geo.js'
import {paneKey,breakWindow} from './windows.js'
import {interactionView} from './targeting.js'

// Use the reticle for selection and the actor's hands for actual reach.
// A shoulder camera behind a corner cannot interact through another wall.
export function windowTarget(g,range=2.4,breaking=false,view=interactionView(g)){
  const {space,p}=g,eye=g.y+(g.crouch?.96:1.32)
  const [x,dy,z]=view.axis
  if(!breaking&&!g.glassVersion)return
  let best
  const seen=new Set()
  space.each(p,range,s=>{
    const w=s.glazing
    if(!w||seen.has(w))return
    seen.add(w)
    const front=dot(w.out,[x,z])
    if(Math.abs(front)<.03)return
    const depth=dot(w.out,sub(w.a,view.p))/front
    if(depth<0||best&&depth>=best.score)return
    const q=add(view.p,[x,z],depth),y=view.y+depth*dy
    const d=dist(q,p)
    if(d>range||Math.abs(eye-y)>1.16||Math.hypot(d,eye-y)>range+.14||dot(sub(q,p),[x,z])<-.08)return
    const along=dot(sub(q,w.a),w.u),level=Math.floor((y-w.y)/w.rise)
    const cut=w.levels[level]?.find(c=>!c.door&&Math.abs(along-c.x)<c.w*.5-.028&&
      y>=w.y+w.rise*level+c.b&&y<w.y+w.rise*level+c.b+c.h)
    if(!cut||cut.boards?.length)return
    const id=paneKey(w,cut,level),patch=space.patches.get(id)
    if(breaking?g.brokenPanes[id]||patch:!g.brokenPanes[id])return
    const side=dot(sub(p,w.a),w.out)>0?1:-1
    const end=add(q,w.out,side*.127)
    if(space.cast(p,eye,end,y,.016)<.996||space.cast(view.p,view.y,end,y,.013)<.996)return
    const base=w.y+level*w.rise+cut.b
    const item={id,q,p:add(w.a,w.u,cut.x),y:base,h:cut.h,w:cut.w,u:w.u,out:w.out,patch,hitY:y}
    const label=patch?'Recover window boards':g.bag.pane?'Replace broken glass · 1 pane':g.bag.wood?'Board window  ·  1 timber':
      g.bag.board?'Patch window  ·  Use door boards':'Board window  ·  Need 1 timber'
    best={item,action:'window',tier:0,score:depth,d,label}
  })
  return best
}

export function strikeWindow(g,reach){
  const f=windowTarget(g,reach,true)
  if(!f)return false
  const {id,q,hitY,u,out}=f.item
  return breakWindow(g,{id,p:q,y:hitY,floor:g.y,u,out})
}

export function patchWindow(g,window){
  const {id,p,y,u,w,h}=window,patch=g.space.patches.get(id)
  if(!g.brokenPanes[id]||patch!==window.patch)return
  if(patch){
    if(!g.give(patch.material)){g.message('Make room in your backpack');return}
    g.space.patches.delete(id)
    g.structures=g.structures.filter(s=>s!==patch)
    g.message('Window unboarded');g.sound('stow',p,1,g.y)
    g.horde.hear(p,6,.44)
  }else if(g.bag.pane){
    if(g.enemies.some(z=>z.ingress?.id===id)){g.message('Wait until the window is clear');return}
    if(!g.give('pane',-1))return
    delete g.brokenPanes[id]
    g.glassVersion++
    g.glassChanges?.set(id.slice(0,id.lastIndexOf('@')),g.glassVersion)
    g.stats.built++;g.train('craft',4)
    g.message('New glass fitted');g.sound('build',p,.83,g.y)
    g.horde.hear(p,8,.44)
  }else{
    const material=g.bag.wood?'wood':g.bag.board?'board':null
    if(!material){g.message('Find timber or door boards to patch this window');return}
    if(g.enemies.some(z=>z.ingress?.id===id)){
      g.message('Wait until the window is clear');return
    }
    if(!g.give(material,-1))return
    const obj={id:'camp/'+ ++g.serial,type:'patch',name:'Window boards',material,pane:id,
      p,u,y,span:w,rise:h,created:g.clock}
    g.structures.push(obj)
    g.space.patches.set(id,obj)
    g.stats.built++;g.train('craft',3)
    g.message('Window secured');g.sound('build',p,1,g.y)
    g.horde.hear(p,9,.44)
  }
  g.navVersion++
  g.gesture={name:'Interact',length:.83}
}
