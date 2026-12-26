import {add,dist,TAU} from '../geo.js'
import {phrase} from '../message-format.js'
import {currentPost} from './book.js'
import {dispatch} from './dispatches.js'

// A radius is a distance requirement, never a proposed walking route.
// A real pennant is selectable. The ink on the circle must not add a
// fictitious address or replace the survivor's waypoint and directions.
export function chartPosts(g,c,point,scale,label){
  const b=g.postRun
  if(!b)return ''
  const from=currentPost(b),range=from?dispatch(b.count).metres:0
  const gold='#ffe390',road='#ffb47d',home='#85e3da',dark='#162a30'
  let hint=''
  c.save()
  if(from){
    const [x,y]=point(from.p),r=scale*range
    c.lineCap='round'
    c.beginPath()
    c.arc(x,y,r,0,TAU)
    c.strokeStyle=dark;c.lineWidth=4;c.stroke()
    c.setLineDash([8,6])
    c.strokeStyle=gold;c.lineWidth=2;c.stroke()
    c.setLineDash([])
    for(const u of [[0,1],[1,0],[0,-1],[-1,0]]){
      const [tx,ty]=point(add(from.p,u,range))
      c.beginPath();c.moveTo(tx-u[0]*4,ty-u[1]*4);c.lineTo(tx+u[0]*7,ty+u[1]*7)
      c.strokeStyle=gold;c.lineWidth=2;c.stroke()
    }
    const left=Math.ceil(range-dist(from.p,g.p))
    hint=left>0?phrase('post.circle','Dispatch · {n} m to the ring · Deliver outside it',{n:left}):
      phrase('post.outsideRing','Dispatch · Outside the ring · Place a pennant on clear ground')
  }
  for(const [i,site] of b.posts.entries()){
    const [x,y]=point(site.p),colour=site===from?gold:i?road:home
    c.beginPath()
    c.moveTo(x,y+5);c.lineTo(x,y-10);c.lineTo(x+12,y-10)
    c.lineTo(x+8,y-6);c.lineTo(x+12,y-3);c.lineTo(x,y-3);c.closePath()
    c.fillStyle=colour;c.strokeStyle=dark;c.lineWidth=2.5;c.stroke();c.fill()
    c.strokeStyle=colour;c.lineWidth=1.4;c.beginPath();c.moveTo(x,y+5);c.lineTo(x,y-10);c.stroke()
    const name=site===from?phrase('post.mapFrom','Dispatch · {n} m',{n:range}):
      (i?'Relief post':'Home post')+' · '+site.name
    label(site.p,name,colour,site===from?4:2)
  }
  c.restore()
  return hint
}
