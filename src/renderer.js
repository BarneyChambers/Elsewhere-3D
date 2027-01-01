import {looseFabric} from './item-models/folded.js'
import {detailDrops,looseGeometry,looseMaterial} from './drop-models.js'
import {visiblePickup} from './stock/displays.js'
import {venueDoor} from './venues/doors.js'
import {farmLeaf} from './venues/farm-front.js'
import {linkedPrograms} from './graphics-recovery.js'
import {survivorMaterial,surfaceWater} from './wardrobe/live.js'
import {isLamp} from './camp-light.js'
import {buildLantern,lanternSource} from './watch-lantern.js'
import {campDistance} from './camp-plan.js'
import {CampPreview} from './camp-preview.js'
import {campAppearance,drawCamp} from './camp/models.js'
import {cargoMark,discardPlaced,syncCargo} from './camp/cargo.js'
import {rackMark,rackBatch} from './camp/rack-model.js'
import {openStreet} from './underworld-cut.js'
import {portalIndices} from './mountain-pass.js'
import {humanLights} from './human/lighting.js'
import {availableHumans} from './human/library.js'
import {humanSample} from './human/arrival.js'
import * as THREE from 'three'
import {T,Batch,STRIDE} from './mesh.js'
import {syncShower,clearShower} from './shower-water.js'
import {StairShade} from './stair-shade.js'
import {RoomDaylight} from './daylight/view.js'
import {drawBerries} from './food/picking.js'
import {drawWildPatch,wildObjects} from './wild-sign-mesh.js'
import {drawPost,postObjects} from './relief/pennant.js'
import {boxObjects,drawBox} from './letterbox/mesh.js'
import {buildPlot} from './garden-props.js'
import {shelterObjects} from './shelter-care.js'
import {visibleWear} from './facade-age.js'
import {inWell,stairCamera} from './stairs.js'
import {sampleTransfer,transferTilt,transferYaw} from './boarding.js'
import {riverCamera} from './river-bridges.js'
import {mirrorCamera,mirrorDatum,reusableMirror,forwardMirror} from './water-mirror.js'
import {quayHeight} from './levels.js'
import {opticFov,eyeHeight} from './optics.js'
import {roomBatch,roomStock,upperRoom} from './interior.js'
import {householdState} from './household/packing.js'
import {bakeState} from './bakery/stock.js'
import {movePockets} from './pocket-panels.js'
import {syncViewerModel} from './door-view/hardware.js'
import {viewerCamera,restoreCamera} from './door-view/camera.js'
import {geometry} from './actors.js'
import {onObservationDeck} from './levels.js'
import {soilVertices,sandWave} from './sediment.js'
import {sectorGeometry,installSectorCulling} from './sector-culling.js'
import {nearRange} from './sector-stream.js'
import {islandCar} from './isle-carriages.js'
import {monorailCar,monorailSchedule,trainPosition,carriagePose} from './monorail.js'
import {waterbusHull,waterbusSchedule,waterbusPose} from './waterbus.js'
import {FieldProps} from './field-props.js'
import {EyeView} from './eye-view.js'
import {selectedQuality,flashesAllowed,gameCanvasOptions} from './display-options.js'
import {aimBreath,recoil} from './field-motion.js'
import {gunSight} from './weapon-design.js'
import {Impact,contactKick} from './impact.js'
import {companionPose} from './partner.js'
import {teammate} from './expedition.js'
import {Survivor,outfits,loadRig} from './survivor.js'
import {PeerPlayers} from './peer-view.js'
import {CompanionHumans} from './human/companions.js'
import {WildlifeView} from './wildlife-view.js'
import {StreetActors} from './street-actors.js'
import {Crowd,library} from './crowd.js'
import {loadTextures,noiseTexture,makeLabels} from './textures.js'
import {TicketSheet} from './ticket-captions.js'
import {GRID,SIZE,HALF,TAU,tile,inShape,at,add,sub,unit,dist,dist2,clamp,facing,heading,right,turn,random,hash,lerp,mix,decay,dir,normal,segDist2} from './geo.js'
import {Meadow,patchBounds} from './meadow.js'
import {coverSize} from './ground-cover.js'
import {Cockpit,atWheel,driverEye} from './cockpit.js'
import {seatDrop} from './seating.js'
import {vehicleLampUniforms,writeVehicleLamps,placeBeamCamera} from './vehicle-lights.js'
import {airborneLight} from './lamp-field.js'
import {towFraming} from './caravan.js'
import {Fleet} from './vehicles.js'
import {BoatView,helmCamera} from './boats/view.js'
import {gunCamera} from './mount-camera.js'
import {roomReach,lensClearance,settleSight} from './room-orbit.js'
import {AircraftView,aircraftCamera} from './aircraft-view.js'
import {roofCamera} from './vehicle-surface.js'
import {hasSidecar,isBike} from './cycles/catalogue.js'
import {coachPlan} from './coach/plan.js'
import {tower} from './sites.js'
import {Scenery} from './scenery.js'
import {raidDoors,signBatch,syncWarningSign} from './raider-sign.js'
import {doorLeaf,porchCamera,shopCamera} from './door-leaf.js'
import {entranceLeaf} from './aat-entrance.js'
import {districtLeaf,gateLeaf} from './neighbourhood-doors.js'
import {doorSwing,openAmount} from './interaction.js'
import {shutter,shutterWidth} from './garages.js'
import {islandViews,releaseIslands,syncIslands} from './forecourt/view.js'
import {shutterHeight} from './garage-space.js'
import {photoOrbit} from './orbit.js'
import {Traces} from './traces.js'
import {LampPool,fixtureLights} from './local-lights.js'
import {Awnings,runoff} from './awning.js'
import {writeCabin} from './weather-cover-view.js'
import {litRain,shopPower} from './shop-light.js'
import {burning,circuitMask,poweredFloor,switchedOff,unitAt} from './room-power.js'
import {stairLight} from './stair-landing.js'
import {RoadEffects} from './road-effects.js'
import {bendLamps} from './lamp-impact.js'
import {bendTrees} from './tree-impact.js'
import {RoadDebris,syncBreaks} from './road-debris.js'
import {Splinters,syncGlass} from './glazing.js'
import {Plumes,blastKick} from './plumes.js'
import {Gear} from './gear.js'
import * as GLSL from './shaders.js'
import {Spray} from './spray.js'
import {Wake,wakeUniforms} from './wake.js'
import {currentTag,joinWater,vertexColumns,waterTag,wetVertex} from './water-columns.js'
import {bankRates} from './water-current.js'
import {Underwater} from './underwater.js'
import {waveCount,writeWavePhases} from './waves.js'
import {weatherUniforms,applyWeather,LampHalos,shelterMask} from './weather.js'

const V3=THREE.Vector3,V2=THREE.Vector2,V4=THREE.Vector4,M4=THREE.Matrix4
const U=value=>({value})
const meshBytes=mesh=>mesh?mesh.geometry.attributes.position.data.array.byteLength+mesh.geometry.index.array.byteLength:0

const sunRight=new V3(),sunUp=new V3(),worldCenter=new V3(),deltaCenter=new V3()
// Transport the last shadow grid with the sun. Project a small difference
// in metres, never a large world coordinate onto a rotating light basis.
export function placeSun(light,anchor,origin,sun,resolution){
  light.position.copy(anchor).addScaledVector(sun,145)
  light.lookAt(anchor)
  const center=worldCenter.set(anchor.x+origin[0],anchor.y,anchor.z+origin[1])
  const last=light.userData.sunCenter??=center.clone()
  deltaCenter.subVectors(center,last)
  sunRight.set(1,0,0).applyQuaternion(light.quaternion)
  sunUp.set(0,1,0).applyQuaternion(light.quaternion)
  const step=(light.right-light.left)/resolution
  const x=deltaCenter.dot(sunRight),y=deltaCenter.dot(sunUp)
  const dx=step*Math.round(x/step)-x,dy=step*Math.round(y/step)-y
  light.position.addScaledVector(sunRight,dx).addScaledVector(sunUp,dy)
  last.copy(center).addScaledVector(sunRight,dx).addScaledVector(sunUp,dy)
  light.updateMatrixWorld()
}

// A local inspection view in Explore. Keep combat aim, the photo lens
// and vehicle cameras independent of the walking camera preference.
export function walkView(g){
  return !!(g.walkView&&g.mode==='explore'&&!g.benchmark&&!g.photo&&!g.glasses&&!g.flight&&
    !g.dead&&!g.talking&&!g.driving&&!g.passenger&&!g.board&&!g.pilot&&!g.helm&&!g.focus&&
    !g.equip.gun&&!g.equip.blade)
}

// Occluders can cover the crosshair OR the player on either shoulder.
// Project the strip between the two into the companion's depth plane.
// Keep people beside or ahead of the player, or on another floor, solid.
export function companionFade(eye,axis,player,body){
  const dx=body.x-eye.x,dz=body.z-eye.z
  if(dx*dx+dz*dz>22)return 0
  const length=Math.hypot(axis.x,axis.z)
  if(length<.01)return 0
  const x=axis.x/length,z=axis.z/length
  const px=player.x-eye.x,pz=player.z-eye.z
  const reach=px*x+pz*z,depth=dx*x+dz*z
  const lane=(pz*x-px*z)*clamp(depth/Math.max(.01,reach))
  const side=dz*x-dx*z
  const gap=Math.max(0,side-Math.max(lane,0),Math.min(lane,0)-side)
  const h=eye.y-body.y+axis.y*Math.max(0,depth)/length
  const shoulder=clamp(Math.min((reach-depth-.17)/.68,(.81-gap)/.43,(2.36-depth)/.92))
  const lens=clamp((.78-Math.hypot(dx,dz))/.32)
  const fade=clamp(Math.min(Math.max(shoulder,lens),(2.29-h)/.42,(h+.33)/.48))
  return fade*fade*(3-2*fade)
}

function clearSight(view,g,actor,riding){
  const uniform=actor?.outfitMaterial?.uniforms.sightFade
  if(!uniform)return
  const eligible=actor.root.visible&&!riding&&!g.talking&&!g.dead&&!g.photo&&!g.helm&&!g.driving&&
    !g.passenger&&!g.pilot&&!g.flight&&!g.trainTrip&&!g.gunner&&!g.glasses&&!g.board&&view.lensPower>=0
  uniform.value=eligible?companionFade(view.cam.position,view.uniforms.lampAxis.value,
    view.player.root.position,actor.root.position):0
}

// Smooth the framing preference before casting against the room. The
// collision limit itself must close immediately when the doorway is tight.
export function followRoom(state,room,stair,dt,motion,placing=false){
  const length=stair?1.681:room?1.96:3.38,side=stair?.141:room?.31:.46
  const snap=!motion||state.length===undefined
  state.length=snap?length:decay(state.length,length,10.5,dt)
  state.side=snap?side:decay(state.side,side,11,dt)
  state.placing=snap?+placing:decay(state.placing??0,+placing,12,dt)
  if(state.placing<.001)state.placing=0
}

// A shortened orbit sees only part of the upper body. Keep the crown
// inside the vertical field and leave the centre free on either shoulder.
// Feed it the unobscured part of the current frame's orbit. Using the
// previous eye height to test clearance can oscillate across a shelf.
function headroom(distance,pitch,fov,crouch){
  const half=Math.tan(fov*Math.PI/360)*.83
  const clearance=(Math.max(.8,distance)-.11)*half/Math.max(.36,Math.cos(pitch)+half*Math.sin(pitch))
  return clamp((crouch?.47:.64)-clearance,0,crouch?.221:.34)
}
// From a tall cab the boom may see over a nearby roof, then meet it
// as the driver steps down. And once on foot, the vehicle we've just
// left must be solid again. Look a fraction of a second along the real
// exit path so the boom is already short enough at either crossing.
function exitClearance(g,b,v,trailer,bound,shot){
  const {reach,previous,dt,smoothY,footY,footLength,offset,footSide,pitch}=shot
  const remaining=b.duration+b.travel-b.elapsed
  if(remaining<=0)return bound
  const pose={...b}
  const ahead=trailer&&sub(trailer.focus,v.p)
  for(let i=1;i<=12;i++){
    const lead=Math.min(remaining,i/60+i*(i-1)*.0025),allowance=lead*12.5
    if(allowance>=reach*bound)break
    sampleTransfer(pose,v,b.elapsed+lead)
    const done=lead===remaining
    const c=done?g.p:ahead?add(pose.target,ahead,pose.cam):pose.target
    const k=b.cam>0?pose.cam/b.cam:0
    const height=mix(footY,smoothY,k),length=mix(footLength,reach,k)
    const yaw=transferYaw(pose,g.camYaw),angle=mix(g.pitch,pitch,k)
    const aim=add(c,right(yaw),mix(footSide,offset,k))
    const end=add(aim,facing(yaw),-length*Math.cos(angle))
    const high=length*Math.sin(angle)
    const trim=shot.shop?shopCamera(g.space,c,height,end,high):1
    const limit=Math.min(trim,g.space.cast(c,height,end,height+high,.21,
      done?undefined:v.id,false,false,done?undefined:trailer?.t.id))
    // Only the forecast can ease in. A new wall in the current sight
    // line must always shorten the orbit immediately.
    const distance=limit*length
    const retreat=Math.max(12.5,(previous-distance)/lead)
    bound=Math.min(bound,Math.max(distance+allowance,previous-retreat*dt)/reach)
    if(done)break
  }
  return bound
}

const rgb=a=>new V3((a>>16)/255,((a>>8)&255)/255,(a&255)/255)

// Only the TERRAIN shader reads the planar mirror. Raised decks, glass
// and waterfalls use their own sky reflection. Keep the material bits in
// step with the splat branches in shaders.js, including regional pavers.
const hardReceivers=[3,4,11,13,15,20,21,22,23,24,25,26,29,30].reduce((mask,m)=>mask|(1<<m),0)
const faintReceivers=(1<<27)|(1<<28)|(1<<31)
const receiverClip=new M4(),receiverFrustum=new THREE.Frustum(),receiverBox=new THREE.Box3()
function mirrorInView(tiles,cam,wet){
  // Gravel, fines and sand cap reflection at .012 * wet. The shader
  // samples only above .006. Leave a little margin for float rounding.
  const wanted=(1<<5)|(wet>0?hardReceivers:0)|(wet>.49?faintReceivers:0)
  let prepared=false
  for(const {d,group,floor} of tiles.values()){
    if(!group.visible||!floor.visible)continue
    // Bank surveys overwrite the repaired mask and can flood later.
    // Treat them and legacy packets as potential receivers at all times.
    if(!d.bands&&!d.riverDepth&&d.terrainMaterials!=null&&!(d.terrainMaterials&wanted))continue
    if(!prepared){
      receiverClip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
      receiverFrustum.setFromProjectionMatrix(receiverClip,cam.coordinateSystem,cam.reversedDepth)
      prepared=true
    }
    const box=floor.geometry.boundingBox
    if(!box||receiverFrustum.intersectsBox(receiverBox.copy(box).translate(group.position)))return true
  }
  return false
}
function target(w,h,depth=false){
  const t=new THREE.WebGLRenderTarget(w,h,{depthBuffer:true,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter})
  if(depth)t.depthTexture=new THREE.DepthTexture(w,h,THREE.UnsignedIntType)
  return t
}
// A shadow pass never writes colour. Keep the smallest renderable
// attachment here and use the hardware depth comparison for soft edges.
export function shadowTarget(size){
  const t=target(size,size,true)
  t.texture.format=THREE.RedFormat
  t.depthTexture.compareFunction=THREE.LessEqualCompare
  t.depthTexture.magFilter=t.depthTexture.minFilter=THREE.LinearFilter
  return t
}
// All sectors share the same grid and UVs. Only sample heights, material
// weights and slopes change while streaming. Each mesh owns its vertex data.
let grid
function template(){
  const data=new Float32Array(coverSize*STRIDE),indices=new Uint16Array(GRID*GRID*6)
  let cursor=0
  for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++){
    const x=i/GRID,z=j/GRID,k=i+j*(GRID+1),off=k*STRIDE
    data[off]=(x-.5)*SIZE;data[off+2]=(z-.5)*SIZE;data[off+4]=SIZE/GRID
    data[off+6]=x;data[off+7]=z;data[off+8]=T.grass;data[off+9]=0xffffff
    if(i===GRID||j===GRID)continue
    indices[cursor++]=k;indices[cursor++]=k+GRID+1;indices[cursor++]=k+1
    indices[cursor++]=k+1;indices[cursor++]=k+GRID+1;indices[cursor++]=k+GRID+2
  }
  return {data,indices}
}
// A river uses the existing terrain draw. The opaque water replaces fully
// submerged triangles in place. Only a triangle cut by the waterline needs
// both surfaces, which the depth buffer clips against one another. Keep the
// original bed in the simulation for swimming and optical depth.
function riverGrid(depth,roads,origin,src){
  const lookup=new Uint16Array(coverSize)
  let count=coverSize,added=0
  if(depth)for(let t=0;t<src.length;t+=3){
    const wet=depth[src[t]]>0
    if(wet===(depth[src[t+1]]>0)&&wet===(depth[src[t+2]]>0))continue
    added+=3
    for(let j=t;j<t+3;j++)if(!lookup[src[j]])lookup[src[j]]=count++
  }
  let cursor=count
  if(roads)for(const face of roads){
    count+=face.length
    added+=3*(face.length-2)
  }
  if(!added)return
  const indices=new Uint16Array(src.length+added),data=new Float32Array(count*STRIDE)
  indices.set(src)
  let k=src.length
  if(depth)for(let t=0;t<src.length;t+=3){
    const a=src[t],b=src[t+1],c=src[t+2]
    if(!lookup[a]&&!lookup[b]&&!lookup[c])continue
    if(depth[a]>0&&depth[b]>0&&depth[c]>0){
      indices[t]=lookup[a]||a;indices[t+1]=lookup[b]||b;indices[t+2]=lookup[c]||c
    }else if(depth[a]>0||depth[b]>0||depth[c]>0){
      indices[k++]=lookup[a];indices[k++]=lookup[b];indices[k++]=lookup[c]
    }
  }
  data.set(grid.data)
  // A paved river deck uses this sector's original road texture. Stitch
  // its clipped convex polygons directly onto the terrain index buffer.
  if(roads)for(const face of roads){
    const base=cursor
    const a=face[0],b=face[1],c=face.at(-1)
    const x1=b[0]-a[0],z1=b[1]-a[1],y1=b[2]-a[2]
    const x2=c[0]-a[0],z2=c[1]-a[1],y2=c[2]-a[2]
    const area=x1*z2-z1*x2
    const nx=area>1e-7?(z1*y2-y1*z2)/area:0,nz=area>1e-7?(y1*x2-x1*y2)/area:0
    for(const [x,z,y] of face){
      const off=cursor++*STRIDE
      data[off]=x-origin[0];data[off+1]=y;data[off+2]=z-origin[1]
      data[off+3]=nx;data[off+4]=1;data[off+5]=nz
      data[off+6]=data[off]/SIZE+.5;data[off+7]=data[off+2]/SIZE+.5
      data[off+8]=T.asphalt
    }
    for(let i=base+2;i<cursor;i++){
      indices[k++]=base;indices[k++]=i;indices[k++]=i-1
    }
  }
  return {data,indices,lookup}
}
// The river shader reads the downstream unit vector in green and blue.
const riverBearing=Uint16Array.from({length:256},(_,i)=>{
  const angle=i*Math.PI/128
  return Math.round(127.5+127.5*Math.cos(angle))*256+Math.round(127.5+127.5*Math.sin(angle))
})
export function ground(d){
  const {heights:a,cover:c,seafloor,riverDepth:depth,riverFlow,riverRoad,crossings,origin,openings,cutouts}=d
  const columns=vertexColumns(d)
  grid??=template()
  const indices=portalIndices(grid.indices,openings)
  const river=(depth||riverRoad)&&riverGrid(depth,riverRoad,origin,indices)
  const data=river?.data||grid.data.slice(),alpine=c?.length>coverSize,r=GRID+1
  let lo=Infinity,hi=-Infinity
  for(let j=0,k=0;j<=GRID;j++)for(let i=0;i<=GRID;i++,k++){
    const off=k*STRIDE
    data[off+1]=a[k]
    lo=Math.min(lo,a[k]);hi=Math.max(hi,a[k])
    data[off+3]=(a[i?k-1:k]-a[i<GRID?k+1:k])/(i&&i<GRID?2:1)
    data[off+5]=(a[j?k-r:k]-a[j<GRID?k+r:k])/(j&&j<GRID?2:1)
    if(c)data[off+9]=(c[k]<<16)|(alpine?(c[k+coverSize]<<8)|c[k+2*coverSize]:0)
    // Encode the mean waterline. Log depth retains centimetre
    // precision near the bank and covers the abyss without another draw.
    if(seafloor?.[k]<0)data[off+8]=T.grass+Math.min(.99,Math.log2(1-seafloor[k])/16)
    if(columns){
      const column=wetVertex(columns,k)
      if(column){
        data[off+8]=waterTag(column)
        if(d.waterCurrent)data[off+9]=currentTag(d,i,j,column,data[off+9])
      }
    }
    // In the terrain-only vertex shader a fractional material tag carries
    // signed height above the river. Flag the underside of a bridge so the
    // road stripe does not appear again on the slope below.
    const fringe=river?.lookup[k]
    if(depth?.[k]&&(depth[k]<0||fringe)){
      let under=0
      if(crossings){
        const h=quayHeight(crossings,[origin[0]+data[off],origin[1]+data[off+2]])
        if(h!==undefined&&h>a[k]+.14)under=1
      }
      data[off+8]=T.gravel+under+clamp((7-depth[k])/14,0,.99)
    }
    if(fringe||depth?.[k]>0){
      const wet=(fringe||k)*STRIDE
      data[wet]=data[off];data[wet+2]=data[off+2]
      data[wet+1]=a[k]+depth[k]
      lo=Math.min(lo,data[wet+1]);hi=Math.max(hi,data[wet+1])
      data[wet+3]=0;data[wet+4]=1;data[wet+5]=0
      data[wet+6]=data[off+6];data[wet+7]=data[off+7]
      data[wet+8]=T.water
      data[wet+9]=(Math.round(255*clamp((depth[k]+1.5)/8.25))<<16)|
        (riverFlow?riverBearing[riverFlow[k]]:0)
    }
  }
  if(riverRoad)for(const face of riverRoad)for(const p of face){
    lo=Math.min(lo,p[2]);hi=Math.max(hi,p[2])
  }
  const cy=(lo+hi)*.5
  let radius2=0
  for(let k=0;k<data.length;k+=STRIDE){
    const x=data[k],y=data[k+1]-cy,z=data[k+2]
    radius2=Math.max(radius2,x*x+y*y+z*z)
  }
  // Include the largest possible crest when the sector grazes a frustum.
  const reach=seafloor||columns?1.76:depth?.36:0
  const sphere=[0,cy,0,Math.sqrt(radius2)+reach,HALF,(hi-lo)*.5+reach,HALF]
  const batch=openStreet({data,indices:river?.indices||indices,sphere},origin,cutouts)
  const geo=sectorGeometry(batch)
  if(d.soil)geo.setAttribute('alluvium',new THREE.BufferAttribute(soilVertices(d.soil,batch.data),4,true))
  return geo
}
function disposeRoom({mesh}){
  mesh.removeFromParent()
  mesh.geometry.dispose()
  for(const pane of mesh.children)pane.geometry.dispose()
}
const equipmentMesh=(batch,mat)=>visibleMesh(geometry(batch),mat)
function visibleMesh(geo,material,casts=true){
  const mesh=new THREE.Mesh(geo,material)
  if(casts)mesh.layers.enable(1)
  mesh.layers.enable(2)
  return mesh
}
// Footprints and closed hinge positions are static. Keep candidates within
// the longest range on any preset, expanded by one short walk on each axis.
// Use the real bounds rather than the sector centre for overhanging lots.
const doorRadius=59,rollerRadius=102,roomRadius=26,photoExtra=10
function nearbyRooms(t,x,z){
  const a=t.neighbours??={x:Infinity,z:Infinity,doors:[],rooms:[]}
  const margin=8
  if(Math.abs(a.x-x)<=margin&&Math.abs(a.z-z)<=margin)return a
  a.x=x;a.z=z
  a.doors.length=a.rooms.length=0
  for(const leaf of t.doors||[]){
    const {p,roller}=leaf.f,reach=(roller?rollerRadius:doorRadius)+margin
    if(Math.abs(p[0]-x)<=reach&&Math.abs(p[1]-z)<=reach)a.doors.push(leaf)
    else leaf.mesh?.removeFromParent()
  }
  const reach=roomRadius+photoExtra+margin
  for(const room of t.d.rooms){
    if(!room.fittings)continue
    const b=room.box
    if(b[0]<=x+reach&&b[2]>=x-reach&&b[1]<=z+reach&&b[3]>=z-reach)a.rooms.push(room)
  }
  return a
}
function makeDoorMesh(view,t,leaf){
  const {f}=leaf
  const local=districtLeaf(f,t.d.rooms)
  const model=local?(view.entranceGeo['gate-'+local]??=geometry(gateLeaf(local))):
    f.metro?(view.bulkheads[f.w]??=makeBulkhead(f.w)):
    f.roller?(view.shutters[f.finish]??=geometry(shutter(f.finish))):
    f.venueLeaf?(view.entranceGeo['venue-'+f.venueLeaf+f.w]??=geometry(venueDoor(f.venueLeaf,f.w))):
    f.farmLeaf?(view.entranceGeo['farm-'+f.farmLeaf]??=geometry(farmLeaf(f.farmLeaf))):
    f.entrance?(view.entranceGeo[f.entrance]??=geometry(entranceLeaf(f.entrance))):
    f.shopfront?(view.entranceGeo[f.shopfront]??=geometry(doorLeaf(true,undefined,f.shopfront))):
    view.doorGeo[f.store?2:[0,1,3,4][hash(f.id)%4]]
  const mesh=leaf.mesh=visibleMesh(model,view.mat)
  mesh.matrixAutoUpdate=false
  mesh.position.set(f.a[0]-t.d.origin[0],f.y,f.a[1]-t.d.origin[1])
  mesh.rotation.y=leaf.yaw=-Math.atan2(f.u[1],f.u[0])
  leaf.inward=f.u[0]*f.out[1]-f.u[1]*f.out[0]
  if(f.roller)mesh.scale.set(f.w/shutterWidth,1,leaf.inward)
  mesh.updateMatrix()
  return mesh
}
// A door no longer blocks movement when it is open. Its swinging leaf
// can still fall between the shoulder camera and the survivor, though.
export function doorInView(door,p,camera){
  const a=door.f.a,yaw=door.mesh.rotation.y
  const b=add(a,[Math.cos(yaw),-Math.sin(yaw)],door.f.w)
  const side=(x,y,q)=>(y[0]-x[0])*(q[1]-x[1])-(y[1]-x[1])*(q[0]-x[0])
  if(side(a,b,p)*side(a,b,camera)<0&&side(p,camera,a)*side(p,camera,b)<0)return true
  return Math.min(segDist2(a,p,camera),segDist2(b,p,camera),segDist2(camera,a,b),segDist2(p,a,b))<.31**2
}
// Hinge and handle stay coincident with the collision segment at either
// surveyed width. Both faces remain legible on the way out.
function makeBulkhead(w){
  const m=new Batch(),iron=0x283131,steel=0x70807b,paint=0xe4aa32
  m.box([w/2,0],.008,w-.018,2.344,.117,iron,T.metal,[1,0],true)
  for(const side of [-1,1]){
    const plate=(x,y,z,b,h,d,c,t=T.metal)=>m.box([x,z*side],y,b,h,d,c,t,[1,0],true)
    plate(w/2,.09,.061,w-.14,2.18,.023,steel,T.metal)
    for(const x of [.13,w-.13]){
      plate(x,.1,.083,.055,2.15,.025,iron)
      for(let i=0;i<7;i++)m.beam([x,.17+i*.328,side*.08],[x,.17+i*.328,side*.105],.023,steel,T.metal,6,.023,true)
    }
    for(const h of [.41,1.38,2.01]){
      plate(w/2,h,.084,w-.29,.093,.028,iron)
      plate(w/2,h+.024,.101,w-.36,.043,.014,paint,T.enamel)
    }
    plate(w/2,1.53,.083,.68,.43,.037,iron)
    plate(w/2,1.59,.11,.54,.31,.018,0x172127,T.louver)
    plate(w-.199,.94,.082,.138,.337,.041,iron)
    plate(w-.287,1.112,.118,.24,.056,.074,paint)
    for(const y of [.34,1.21,1.99])plate(.04,y,.074,.18,.13,.071,iron)
  }
  return geometry(m.bake())
}

function makeDoor(store,wood){
  return geometry(doorLeaf(store,wood))
}
function placedModel(view,obj,look){
  return look!=='ash'&&view.gear.object(obj.type)||visibleMesh(objectGeometry(obj,look),view.mat)
}
function objectGeometry(obj,look){
  const m=new Batch(),p=[0,0],u=[1,0]
  if(obj.type==='tower')tower(m,p,0,29,u,true)
  drawCamp(m,obj,look)
  if(obj.type==='plot')buildPlot(m,obj)
  if(obj.type==='fruit')drawBerries(m,obj)
  if(obj.type==='wildPatch')drawWildPatch(m,obj)
  if(obj.type==='reliefPost')drawPost(m,obj)
  if(obj.type==='trailBox')drawBox(m,obj)
  if(isLamp(obj.type))buildLantern(m,obj.type)
  if(obj.type==='cinders'){
    // Low, irregular layers of soot and flaked timber follow the top of
    // each affected fitting. The live plume uses the shared fire material.
    m.pole(p,.004,.011,.31,0x392c24,T.gravel,9,.258)
    for(let i=0;i<9;i++){
      const angle=i*2.4,r=.093+.035*i,u=[Math.cos(angle),Math.sin(angle)]
      const q=[u[0]*r,u[1]*r*.74]
      m.pole(q,.006,.018,.132,0x4a3932,T.gravel,6,.093)
      m.box(q,.024,.067+.01*i,.019,.042,i%3?0x28201b:0x8b847e,T.wood,u,true)
    }
  }
  if(obj.type==='patch'){
    const w=obj.span+.145,h=obj.rise,n=Math.ceil(h/.27)
    // Slabs sit within the reveal so their silhouettes and fixings are
    // visible from the street as well as inside.
    for(let j=0;j<n;j++){
      const y=j*h/n
      m.box(p,y,w,h/n-.008,.12,[0x815435,0x936741,0x795436,0xa3754a][j%4],T.wood,u,true)
      for(const side of [-1,1])for(const edge of [-1,1])
        m.box([edge*(w*.5-.134),side*.062],y+.094,.032,.032,.012,0x393a35,T.metal,u,true)
    }
    for(const side of [-1,1])for(const end of [-1,1])
      m.box([end*(w*.5-.218),side*.083],.046,.105,h-.092,.052,0x5a3925,T.wood,u,true)
  }
  return geometry(m.bake())
}
export class View {
  constructor(canvas,settings){
    this.settings=settings;this.canvas=canvas
    this.gl=new THREE.WebGLRenderer({canvas,...gameCanvasOptions})
    this.gl.setPixelRatio(1)
    this.gl.info.autoReset=false
    this.scene=new THREE.Scene()
    this.humanLights=humanLights(this.scene)
    // The world root is always the identity. Update its children once after
    // posing, then reuse those transforms for shadows, mirrors and colour.
    this.scene.matrixAutoUpdate=this.scene.matrixWorldAutoUpdate=false
    this.cam=new THREE.PerspectiveCamera(59,1,.065,8200)
    this.refCam=this.cam.clone();this.refCam.layers.set(2)
    this.lightCam=new THREE.OrthographicCamera(-40,40,40,-40,1,321)
    this.lightCam.layers.set(1)
    this.depth=shadowTarget(2048)
    this.roomLight=new THREE.PerspectiveCamera(151,1,.145,22)
    this.roomLight.rotation.x=-Math.PI/2
    this.roomLight.layers.set(1)
    this.beamCam=new THREE.PerspectiveCamera(57,2.14,.17,89)
    this.beamCam.layers.set(1)
    this.roomDepth=shadowTarget(768)
    // A disabled or never-used light still needs a valid shadow sampler.
    // Avoid allocating full-size render targets on the low preset.
    this.emptyShadow=new THREE.DepthTexture(1,1,THREE.UnsignedShortType)
    this.emptyShadow.compareFunction=THREE.LessEqualCompare
    this.emptyShadow.needsUpdate=true
    this.openLeaves=[]
    this.frame=target(4,4,true)
    this.bodyPass=target(4,4,true)
    this.reflect=target(4,4)
    this.fleet=new Fleet()
    this.underwater=new Underwater()
    this.wake=new Wake()
    this.bowSpray=new Spray()
    this.stairShade=new StairShade()
    this.daylight=new RoomDaylight()
    this.awnings=new Awnings()
    this.uniforms={
      shopPower:U(0),
      ...this.stairShade.uniforms,
      ...this.daylight.uniforms,
      ...weatherUniforms(),
      ...this.awnings.uniforms,
      ...wakeUniforms(),
      immersion:U(new V4(0,0,0,0)),
      trains:U(Array.from({length:waveCount},()=>new V4())),
      bankRate:U(new V2()),
      book:U(null),poses:U(null),cloud:U(noiseTexture()),flight:U(0),loadedSectors:U(0),time:U(0),dialTime:U(0),day:U(1),rain:U(0),snow:U(0),powder:U(0),screenHeight:U(0),wet:U(.8),fog:U(.008),
      waterStage:U(new V2()),sun:U(new V3()),tintSun:U(rgb(0xffd6a0)),horizon:U(rgb(0xc2c7c3)),zenith:U(rgb(0x64849a)),shift:U(new V2()),terrainPhase:U(new V2()),windRipples:U(new V2()),
      roomMatrix:U(new M4()),roomLamp:U(new V4()),roomExtent:U(new V4()),roomSpan:U(new V4()),roomDepth:U(this.emptyShadow),
      lightMatrix:U(new M4()),shadowDepth:U(this.emptyShadow),shadowStep:U(new V2(1/2048,1/2048)),
      ...vehicleLampUniforms(),blastLight:U(new V4()),
      lampOrigin:U(new V3()),lampAxis:U(new V3()),lightOn:U(0),burial:U(0),quality:U(1),inPack:U(0),signs:U(null),drawLimit:U(230),
      inWater:U(0),actorDepth:U(null),actorColor:U(null),reveal:U(new V3()),
      mirror:U(this.reflect.texture),mirrorPV:U(new M4()),mirrorOn:U(0),
      wakes:U(Array.from({length:9},()=>new V4())),
      vehicleGrid:U(this.fleet.shadows.texture),vehicleOrigin:U(this.fleet.shadows.anchor),
      soles:U(Array.from({length:12},()=>new V4(0,0,0,0))),pools:U(Array.from({length:6},()=>new V4(0,0,0,0))),
      lampBounds:U(Array.from({length:6},()=>new V4())),
      paintLight:U(Array.from({length:6},()=>new V4(1.4,.79,.32,0)))
    }
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(410,32,18),new THREE.ShaderMaterial({
      vertexShader:GLSL.skyVertex,fragmentShader:GLSL.skyFragment,uniforms:this.uniforms,side:THREE.BackSide,depthWrite:false
    }))
    this.backdrop=U(0)
    this.uniforms.detailFade=U(0)
    this.skylineMaterial=new THREE.ShaderMaterial({
      uniforms:{...this.uniforms,backdrop:this.backdrop,chart:U(null),soilMap:U(null),sheetSpan:U(1),surveyPhase:U(new V2())},vertexShader:GLSL.horizonVertex,
      fragmentShader:GLSL.horizonFragment,side:THREE.DoubleSide
    })
    this.sky.renderOrder=100;this.sky.layers.enable(2);this.sky.frustumCulled=false;this.scene.add(this.sky)
    this.ticketSheet=new TicketSheet(makeLabels)
    this.mat=this.material({signs:this.ticketSheet.signs})
    this.mat.defines.STAIR_SHADE=1
    this.trimMat=this.material()
    this.trimMat.defines.DEBRIS=1
    this.windowMat=this.material()
    this.windowMat.defines.WINDOW_PASS=1
    this.windowMat.transparent=true
    this.windowMat.side=THREE.DoubleSide
    this.windowMat.forceSinglePass=true
    // The same compiled window shader handles safety glass. Its depth
    // must not hide a second panel, a window or the other flight.
    this.stairMat=this.material()
    this.stairMat.defines.WINDOW_PASS=1
    this.stairMat.transparent=true
    this.stairMat.depthWrite=false
    this.stairMat.side=THREE.DoubleSide
    this.stairMat.forceSinglePass=true
    this.splinters=new Splinters(this.scene)
    this.plumes=new Plumes(this)
    this.depthMat=new THREE.ShaderMaterial({vertexShader:GLSL.vertex,fragmentShader:GLSL.shadowFragment,uniforms:this.uniforms,side:THREE.DoubleSide,colorWrite:false})
    // The shared depth pass normally uses the crowd palette. Wildlife
    // carries a smaller species-specific palette and the same vertex rig.
    const depth=this.depthMat
    depth.defines.VEHICLE_DEPTH=1
    depth.uniforms={...depth.uniforms,poses:U(null),wardrobe:U(null),coachData:U(null)}
    depth.onBeforeRender=(gl,scene,camera,geometry,object)=>{
      if(object.isBatchedMesh){
        depth.uniforms.coachData.value=object.material.uniforms.coachData.value
        depth.uniformsNeedUpdate=true
      }
      const poses=object.material.uniforms?.poses?.value||this.uniforms.poses.value
      if(depth.uniforms.poses.value!==poses){
        depth.uniforms.poses.value=poses
        depth.uniformsNeedUpdate=true
      }
    }
    this.effect=new THREE.Scene()
    this.ortho=new THREE.Camera()
    this.screen={flight:this.uniforms.flight,detailFade:this.uniforms.detailFade,immersion:this.uniforms.immersion,waterRay:U(new M4()),lensXZ:U(new V2()),sunDir:this.uniforms.sun,
      solarPower:this.uniforms.directSun,waterSeconds:this.uniforms.time,lightNoise:this.uniforms.cloud,
      quality:this.uniforms.quality,frame:U(this.frame.texture),zBuffer:U(this.frame.depthTexture),
      pixel:U(new V2()),portraitLens:U(new V2()),sunScreen:U(new V2()),sunFacing:U(1),boost:U(1),damage:U(0),lowLife:U(0),wetLens:U(0),focus:U(0),lensPower:U(0)}
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({
      uniforms:this.screen,vertexShader:GLSL.screenVertex,fragmentShader:GLSL.screenFragment,depthTest:false,depthWrite:false
    }))
    quad.frustumCulled=false;this.effect.add(quad)
    this.crowd=new Crowd()
    this.wildlife=new WildlifeView()
    this.peerView=new PeerPlayers()
    this.companions=new CompanionHumans(this.peerView.humans)
    this.aircraft=new AircraftView()
    this.boatView=new BoatView()
    this.gear=new Gear()
    this.scenery=new Scenery()
    this.props=new FieldProps(this)
    this.cockpit=new Cockpit()
    this.eyeView=new EyeView()
    this.eyeBlend=0
    this.impact=new Impact(this)
    this.doorGeo=[makeDoor(false,0x386162),makeDoor(false,0x62523f),makeDoor(true,0x384c55),
      makeDoor(false,0x73473d),makeDoor(false,0x4a5541)]
    this.shutters=[]
    this.bulkheads={}
    this.entranceGeo=Object.create(null)
    this.interiors=new Map()
    this.lamps=new LampPool()
    this.sources=[]
    this.flightFloors=new WeakMap()
    this.tiles=new Map();this.people=new Map();this.objects=new Map()
    this.sectorCuts=installSectorCulling(this.scene,this.tiles,this.scenery,this.roomLight,this.uniforms.roomExtent.value)
    this.trains=new Map()
    this.carriages=new Map()
    this.origin=[0,0];this.count=0;this.camDistance=3.18;this.scale=1;this.adaptiveStep=0;this.lastHeight=undefined
    this.sectorBytes=0;this.maskBytes=0
    this.framing={}
    this.start=performance.now();this.particles=this.makeWeather();this.traces=new Traces(this)
    this.roadEffects=new RoadEffects(this)
    this.debris=new RoadDebris(this)
    this.halos=new LampHalos(this.uniforms)
    this.scene.add(this.halos)
    if(availableHumans())this.humanSample=humanSample(this.uniforms)
    this.prepareSurfaces()
    this.resize()
  }
  async init(name,companion,traffic=true){
    if(!Object.hasOwn(outfits,name))name='hiker'
    // Observe every rejection immediately. On failure, finish independent
    // installations before prepareView can start a replacement session.
    const jobs=[
      // The array survives quality changes and subsequent sessions.
      // Size it at first load, never during adaptive or live resizing.
      ()=>this.uniforms.book.value||loadTextures(this.settings.quality===0?512:768),
      ()=>traffic&&!this.citizens?Promise.all(library.map(loadRig)):null,
      ()=>this.crowd.init(this),()=>this.fleet.init(this),()=>this.gear.init(this),
      ()=>this.scenery.init(this),()=>this.initActors(name,companion)
    ]
    const settled=await Promise.allSettled(jobs.map(async run=>run()))
    const [surface,streets]=settled
    if(surface.value)this.uniforms.book.value=surface.value
    const failure=settled.find(job=>job.status==='rejected')
    if(failure)throw failure.reason
    if(streets.value)this.citizens=new StreetActors(this,streets.value)
  }
  get simplifiedImages(){
    return !!this.uniforms.book.value?.userData.missing?.length
  }
  async initActors(name,companion){
    if(this.player?.name!==name){
      const player=await Survivor.create(this,name)
      this.player?.dispose()
      this.player=player
      this.scene.add(player.root)
    }
    if(this.friend?.name!==companion){
      this.friend?.dispose();this.friend=null
      if(companion&&Object.hasOwn(outfits,companion)){
        this.friend=await Survivor.create(this,companion)
        this.friend.mesh.layers.disable(3)
        this.scene.add(this.friend.root)
      }
    }
  }
  prepareSurfaces(){
    // Submit the most expensive link jobs before decoding the models. Keep the
    // templates alive so a new species or the first wet road won't have to
    // compile a new program in the middle of a frame.
    const {gl,cam,depthMat}=this
    if(!gl.extensions.has('KHR_parallel_shader_compile')){
      gl.compile(new THREE.Mesh(this.doorGeo[0],this.cockpit.prepare(this)),cam,this.scene)
      return
    }
    const previous=gl.getRenderTarget(),geo=this.doorGeo[0]
    const group=new THREE.Group(),wild=this.material({coat:U(null)}),terrain=this.material({},true)
    wild.defines.WILDLIFE=1
    const instanced=(material,colour)=>{
      const mesh=new THREE.InstancedMesh(geo,material,1)
      if(colour)mesh.setColorAt(0,new THREE.Color())
      return mesh
    }
    for(const material of [this.mat,terrain,this.windowMat,this.skylineMaterial,this.cockpit.prepare(this),this.props.material])group.add(new THREE.Mesh(geo,material))
    this.wildSample=instanced(wild,true)
    group.add(this.wildSample)
    const shadows=new THREE.Group()
    shadows.add(new THREE.Mesh(geo,depthMat),instanced(depthMat,false),instanced(depthMat,true),new THREE.SkinnedMesh(geo,depthMat))
    try{
      gl.setRenderTarget(this.frame)
      // Program keys include light counts even for custom materials.
      // Only shadow cameras draw without the world's sky and sun.
      gl.compile(group,cam,this.scene)
      gl.compile(shadows,cam)
      if(this.humanSample)gl.compile(this.humanSample,cam)
      gl.setRenderTarget(null)
      gl.compile(this.effect,this.ortho)
    }finally{
      gl.setRenderTarget(previous)
    }
  }
  async restorePrograms(current,mode,progress){
    this.ticketSheet?.restore()
    this.programsReady=false
    await this.preparePrograms(current,mode,true,progress)
  }
  async preparePrograms(current=()=>true,mode,restore=false,progress){
    const {gl,scene,cam}=this
    if(this.programsReady&&this.preparedMode===mode)return
    // Some drivers defer attribute and uniform discovery until the first
    // draw even after parallel linking. Exercise the dashboard once before
    // the initial frame. Its actual car-specific trim is fitted on boarding.
    const sample=new THREE.Mesh(this.doorGeo[0],this.cockpit.prepare(this))
    humanLights(sample)
    // Compiling alone still defers the first log checks and uniform lookups
    // on some drivers. Prime the horizon and wildlife before boarding can
    // turn the camera, without drawing placeholder pixels.
    const empty=new THREE.BufferGeometry()
    const horizon=new THREE.Mesh(empty,this.skylineMaterial)
    horizon.frustumCulled=false
    sample.add(horizon)
    const finish=new THREE.Mesh(empty,this.props.material)
    finish.frustumCulled=false
    sample.add(finish)
    // On a synchronous driver the first full-size infected can otherwise
    // stall the chase for seconds. The first rig supplies both distinct
    // programs. An empty, colour-instanced draw runs the same link path.
    const instances=this.crowd.bands.slice(0,2).map(({material})=>{
      const mesh=new THREE.InstancedMesh(empty,material,1)
      mesh.setColorAt(0,new THREE.Color())
      mesh.frustumCulled=false
      sample.add(mesh)
      return mesh
    })
    // A rural start can be minutes away from the first vehicle. A plain
    // mesh cannot warm the multi-draw path. Link and exercise the actual
    // motor materials without populating or revealing the live pools.
    const band=this.fleet?.bands?.[0]
    const shadows=band&&new THREE.Group()
    if(band){
      const batch=(root,material)=>{
        const proxy=new THREE.BatchedMesh(1,1,0,material)
        proxy.frustumCulled=false
        root.add(proxy)
        instances.push(proxy)
      }
      batch(sample,band.solid.mesh.material)
      batch(sample,band.glass.mesh.material)
      // The light camera renders with no sky or sun lights. Its program
      // keys differ from the lit frame even with the same shader source.
      batch(shadows,this.depthMat)
      const shadow=new THREE.InstancedMesh(empty,this.depthMat,1)
      shadow.setColorAt(0,new THREE.Color())
      shadow.frustumCulled=false
      shadows.add(shadow)
      instances.push(shadow)
    }
    // Outfit workers finish after the first draw. Compile one rig per
    // distance with its actual material now. An instance colour would
    // select the wrong program for these individually fitted outfits.
    for(const group of [mode!=='explore'&&this.crowd,mode!=='horde'&&this.citizens]){
      if(!group?.fittings)continue
      for(let lod=0;lod<3;lod++){
        const material=group.fittings.material(0,lod,group.bands[lod])
        const mesh=new THREE.InstancedMesh(empty,material,1)
        mesh.frustumCulled=false
        sample.add(mesh)
        instances.push(mesh)
      }
    }
    if(this.player){
      const {skeleton,bindMatrix}=this.player.mesh
      const skin=new THREE.SkinnedMesh(empty,survivorMaterial(this.player))
      skin.bind(skeleton,bindMatrix)
      // Sorting a skinned mesh otherwise walks its position attribute.
      skin.boundingSphere=new THREE.Sphere()
      skin.frustumCulled=false
      sample.add(skin)
    }
    sample.frustumCulled=false
    try{
      if(gl.extensions.has('KHR_parallel_shader_compile')){
        const previous=gl.getRenderTarget()
        try{
          gl.setRenderTarget(this.frame)
          gl.compile(scene,cam)
          gl.compile(sample,cam)
          if(shadows)gl.compile(shadows,cam)
          if(restore){
            if(this.humanSample)gl.compile(this.humanSample,cam)
            gl.setRenderTarget(null)
            gl.compile(this.effect,this.ortho)
          }
        }finally{
          gl.setRenderTarget(previous)
        }
        await linkedPrograms(gl,current,undefined,progress)
      }
      if(!current())return
      if(this.wildSample){
        this.wildSample.geometry=empty
        this.wildSample.frustumCulled=false
        sample.add(this.wildSample)
        instances.push(this.wildSample)
        this.wildSample=null
      }
      const previous=gl.getRenderTarget()
      try{
        gl.setRenderTarget(this.frame)
        if(shadows)gl.render(shadows,cam)
        gl.render(sample,cam)
        if(this.humanSample)gl.render(this.humanSample,cam)
      }finally{
        gl.setRenderTarget(previous)
      }
    }finally{
      empty.dispose()
      for(const mesh of instances)mesh.dispose()
    }
    this.preparedMode=mode
    this.programsReady=true
  }
  material(extra={},terrain=false){
    return new THREE.ShaderMaterial({uniforms:{...this.uniforms,...extra},defines:terrain?{TERRAIN:1}:{},
      vertexShader:GLSL.vertex,fragmentShader:GLSL.fragment,side:THREE.DoubleSide})
  }
  resize(){
    const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight
    const q=this.settings.quality
    const scale=Math.min(globalThis.devicePixelRatio||1,1.45,Math.sqrt([1152000,2073600,3686400][q]/(w*h)))*this.scale
    const width=Math.max(2,Math.round(w*scale)),height=Math.max(2,Math.round(h*scale))
    this.gl.setSize(width,height,false)
    this.frame.setSize(width,height)
    this.bodyPass.setSize(Math.ceil(width*.55),Math.ceil(height*.55))
    // A reflection can bind these samplers before the survivor pass runs.
    // Three would then allocate the resized target's depth at its old size.
    this.uniforms.actorDepth.value=this.uniforms.actorColor.value=null
    this.uniforms.reveal.value.set(1/width,1/height,0)
    this.reflect.setSize(Math.max(2,Math.floor(width*.39)),Math.max(2,Math.floor(height*.39)))
    this.cam.aspect=w/h;this.cam.updateProjectionMatrix()
    this.screen.pixel.value.set(1/width,1/height)
    this.lastQ=q
    this.uniforms.screenHeight.value=height
    this.applyQuality(this.sceneQuality())
    this.canvas.dataset.resolution=width+' × '+height
  }
  // The requested preset owns the pixel budget and visibility range.
  // Effects can adapt without hiding cover or moving the fog closer.
  sceneQuality(g){
    const s=this.settings
    return s.adaptive&&s.adaptiveEffects&&!g?.photo&&!g?.benchmark?
      Math.max(0,s.quality-(this.adaptiveStep||0)):s.quality
  }
  applyQuality(q){
    this.quality=q
    this.uniforms.quality.value=q
    this.uniforms.drawLimit.value=[146,216,258][selectedQuality(this)]
    this.uniforms.mirrorOn.value=0
  }
  makeWeather(){
    const r=random(53716)
    const g=new THREE.BufferGeometry(),pos=[],meta=[]
    for(let i=0;i<3456;i++){
      const x=r(-16,16),z=r(-16,16),y=r(0,16),v=r()
      for(let j=0;j<2;j++){
        pos.push(x,y,z);meta.push(v,j,i<216?1:i<1728?2:0)
      }
    }
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
    g.setAttribute('drop',new THREE.Float32BufferAttribute(meta,3))
    const m=new THREE.ShaderMaterial({uniforms:this.uniforms,transparent:true,depthWrite:false,
      vertexShader:`
      uniform float time,rain,snow,day,flash,storm,flight;
      uniform vec2 shift,windVelocity,windOffset;
      ${shelterMask}
      attribute vec3 drop;
      varying vec4 color;
      ${litRain}
      ${airborneLight}
      ${runoff}
      void main(){
        float h=drop.x,a=drop.y;
        vec3 p=position;
        bool leaf=drop.z==1.;
        bool localRain=drop.z==2.;
        int stream=gl_VertexID/2-216;
        if(localRain&&stream<edgeCount*edgeLines){runoff(stream,a);return;}
        p.y-=time*(leaf?.74+h*.62:13.+h*4.);
        p.xz+=windOffset*(leaf?.25:.5);
        if(leaf){p.z+=cos(h*73.+time*2.)*.72;p.x+=sin(time*1.4+h*23.)*.83;}
        p.xz-=shift;
        // Spend the same line budget in two volumes. Most streaks seen
        // from the kerb belong in front of the opposite facade.
        vec3 cell=localRain?vec3(16.,8.,16.):vec3(32.,16.,32.);
        p=mod(p-cameraPosition,cell)-cell*vec3(.5,.3125,.5)+cameraPosition;
        float outside=exposed(p);
        if(canopyCount>0&&!leaf&&sheltered(p))outside=0.;
        // The same drops occupy the full weather volume. Shorter nearby
        // streaks and a longer depth fade read as rain through a windscreen.
        float len=leaf?.047:localRain?.078+.081*h:.16+.14*h;
        p.y+=a*len;
        p.xz-=a*windVelocity*(leaf?.008:len*.036);
        p.x-=a*(leaf?sin(time*7.+h)*.067:.0);
        float range=distance(p,cameraPosition);
        float depth=range*(localRain?2.:1.);
        float near=outside*(1.-smoothstep(leaf?9.:12.4,16.,depth))*smoothstep(.46,1.44,range);
        float lit=.515+.485*day+.43*flash;
        color=leaf?vec4(vec3(1.,.69,.31)*lit,near*.75*(1.-rain)*step(flight,.1)):
          vec4(vec3(.796,.882,.953)*lit,(.635+.094*storm)*(.71+.39*h)*(1.-.64*a)*near*max(.0,rain-snow));
        if(!leaf&&day<.92&&color.a>.0)color.rgb+=litRain(p)+vehicleScatter(p);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,fragmentShader:`varying vec4 color;void main(){gl_FragColor=color;}`})
    const particles=new THREE.LineSegments(g,m);particles.frustumCulled=false
    this.scene.add(particles);return particles
  }
  addTile(d,warm=false){
    const start=performance.now()
    const group=new THREE.Group(),signs=d.labels.length?makeLabels(d.labels):null
    const labelled=performance.now()
    const mat=signs?this.material({signs:U(signs)}):this.mat
    if(signs)mat.defines.STAIR_SHADE=1
    const base=visibleMesh(sectorGeometry(d.base,true),mat)
    const near=d.near?visibleMesh(sectorGeometry(d.near,true),mat):null
    const size=Math.sqrt(d.mask.length/4)
    const texture=new THREE.DataTexture(d.mask,size,size,THREE.RGBAFormat)
    texture.minFilter=THREE.LinearFilter;texture.magFilter=THREE.LinearFilter
    texture.generateMipmaps=false;texture.flipY=false;texture.needsUpdate=true
    // Upload the nine nearby ground masks as they arrive on the loading
    // screen. A quick turn can reveal several of them at once.
    if(warm)this.gl.initTexture(texture)
    const floor=new THREE.Mesh(ground(d),this.material({splat:U(texture),pavement:U(d.paving||0)},true))
    // Terrain never draws into its own reflected texture.
    floor.renderOrder=-2
    const doors=d.doors.map(f=>({f,mesh:null,open:0}))
    const glass=d.glass.indices.length?visibleMesh(sectorGeometry(d.glass),this.windowMat,false):null
    if(glass)group.add(glass)
    group.add(floor,base)
    if(near)group.add(near)
    // Sector geometry stays in local coordinates. Only a change of origin
    // moves the group, and only a moving door needs a new local transform.
    group.matrixAutoUpdate=false
    for(const mesh of group.children){
      mesh.matrixAutoUpdate=false
      mesh.updateMatrix()
    }
    this.scene.add(group)
    d.base=null;d.near=null;d.glass=null
    this.tiles.set(d.key,{group,d,signs,mat,base,near,floor,doors,texture,glass,islands:islandViews(d)})
    joinWater(this.tiles,d,this.underwater)
    this.sectorBytes+=meshBytes(base)+meshBytes(near)+meshBytes(glass)
    this.maskBytes+=d.mask.byteLength
    return {labelMs:labelled-start,meshMs:performance.now()-labelled}
  }
  addDetail(d,batch,time){
    const t=this.tiles.get(d.key)
    if(t?.d!==d||t.near)return
    const [vertices,indices]=d.detailLayout
    if(batch.data.length!==vertices*STRIDE||batch.indices.length!==indices)
      throw Error('Sector detail differs from the original layout at '+d.key)
    const near=t.near=visibleMesh(sectorGeometry(batch,true),t.mat)
    this.sectorBytes+=meshBytes(near)
    near.matrixAutoUpdate=false
    near.updateMatrix()
    t.group.add(near)
    // A vehicle may have reached an unusually late sector in the meantime.
    if(d.breakage){t.missing=0;syncBreaks(t)}
    if(d.struck)bendLamps(t,time,true)
    if(d.felled)bendTrees(t,time,true)
  }
  dropDetail(d){
    const t=this.tiles.get(d.key)
    if(t?.d!==d||!t.near)return false
    const geo=t.near.geometry
    this.sectorBytes-=meshBytes(t.near)
    d.detailLayout=[geo.attributes.position.count,geo.index.count]
    t.near.removeFromParent()
    geo.dispose()
    t.near=null
    return true
  }
  removeTile(key){
    const t=this.tiles.get(key)
    if(!t)return
    this.underwater?.drop(t.d)
    if(t.islands)this.sectorBytes-=releaseIslands(t)
    t.grass?.dispose()
    this.sectorBytes-=meshBytes(t.base)+meshBytes(t.near)+meshBytes(t.glass)
    this.maskBytes-=t.texture.image.data.byteLength
    t.group.removeFromParent()
    for(const mesh of [t.floor,t.base,t.near])mesh?.geometry.dispose()
    if(t.mat!==this.mat)t.mat.dispose()
    t.glass?.geometry.dispose();t.floor.material.dispose();t.signs?.dispose();t.texture.dispose()
    this.tiles.delete(key)
  }
  clearPanorama(){
    if(!this.skyline)return
    const u=this.skylineMaterial.uniforms
    u.chart.value?.image?.close()
    u.chart.value?.dispose()
    u.chart.value=null
    u.soilMap.value?.dispose();u.soilMap.value=null
    this.skyline.removeFromParent()
    this.skyline.geometry.dispose()
    this.skyline=null
    this.panoramaOrigin=null
  }
  setPanorama(d){
    this.clearPanorama()
    this.skylineMaterial.uniforms.surveyPhase.value.set(d.origin[0]%65536,d.origin[1]%65536)
    if(d.soil){
      const side=Math.sqrt(d.soil.length/4)
      const t=new THREE.DataTexture(d.soil,side,side)
      t.needsUpdate=true;t.magFilter=t.minFilter=THREE.LinearFilter
      this.skylineMaterial.uniforms.soilMap.value=t
    }
    if(d.sheet){
      const t=new THREE.Texture(d.sheet)
      t.flipY=false;t.needsUpdate=true;t.anisotropy=4
      const u=this.skylineMaterial.uniforms
      u.chart.value=t;u.sheetSpan.value=d.span
    }
    const geo=new THREE.BufferGeometry()
    geo.setIndex(new THREE.BufferAttribute(d.indices,1))
    geo.setAttribute('position',new THREE.BufferAttribute(d.position,3))
    geo.setAttribute('tone',new THREE.BufferAttribute(d.colour,4,true))
    geo.setAttribute('slope',new THREE.BufferAttribute(d.slope,4,true))
    const mesh=this.skyline=new THREE.Mesh(geo,this.skylineMaterial)
    mesh.frustumCulled=false;mesh.renderOrder=89;mesh.layers.enable(2)
    this.sectorCuts?.setPanorama(mesh,d.blocks)
    this.panoramaOrigin=d.origin
    this.scene.add(mesh)
  }
  reset(){
    this.campPreview?.dispose();this.campPreview=null
    this.underwater?.clear()
    this.wake?.clear()
    this.bowSpray?.clear()
    this.clearPanorama();this.backdrop.value=0
    this.sources.length=this.openLeaves.length=0
    this.traces.clear();this.roadEffects.clear(null)
    this.lamps=new LampPool()
    this.aircraft.clear()
    this.boatView.clear()
    this.player?.reset()
    this.friend?.reset()
    this.companions?.reset()
    this.peerView.reset()
    this.citizens?.reset?.()
    this.crowd?.fittings?.reset()
    this.teamRig?.dispose()
    this.teamRig=this.teamRequest=null
    for(const entry of this.interiors.values())disposeRoom(entry)
    this.interiors.clear()
    this.ticketSheet?.reset()
    this.stairShade.reset()
    this.daylight?.reset()
    clearShower(this)
    this.flightFloors=new WeakMap()
    for(const k of [...this.tiles.keys()])this.removeTile(k)
    for(const a of this.people.values())a.dispose()
    for(const a of this.objects.values())discardPlaced(a)
    this.people.clear();this.objects.clear()
    for(const train of this.trains.values())for(const car of train.cars)car.removeFromParent()
    this.trains.clear()
    // The title screen may never render a replacement frame. Release
    // references to the last visible sectors in all camera passes now.
    this.gl.renderLists.dispose()
    this.origin=[0,0];this.framing={};this.lastHeight=undefined;this.camDistance=3.1;this.pressure=0;this.scale=1;this.adaptiveStep=0;this.resize()
  }
  pos(p,y,v=new V3()){return v.set(p[0]-this.origin[0],y,p[1]-this.origin[1])}
  project(p,y){
    const v=this.pos(p,y,this.screenPoint??=new V3()).applyMatrix4(this.cam.matrixWorldInverse)
    const depth=-v.z
    if(depth<.1)return null
    v.applyMatrix4(this.cam.projectionMatrix)
    return {x:(v.x+1)*.5,y:(1-v.y)*.5,d:depth}
  }
  // The player cache (Space.level) also registers collision geometry. A
  // free camera must leave collision, loot and the player's room untouched.
  flightLevel(base,index){
    if(index===0)return base
    const s=base.stairs
    if(index<0||index>=s.levels)return null
    let rooms=this.flightFloors.get(s)
    if(!rooms)this.flightFloors.set(s,rooms=[])
    return rooms[index]??=upperRoom(base,index)
  }
  roomDetails(g,lights){
    const near=this.interiors
    const show=(room,distance2=0)=>{
      if(!room?.fittings)return
      let t=near.get(room)
      // Hysteresis avoids rebuilding a whole room every time the camera
      // bobs across the street threshold. Occupied floors stay detailed.
      const venueHall=!!room.venue&&(room.hall==='community'||room.hall==='nave'||room.hall==='hall')
      const coarse=(!!room.zones||venueHall)&&!g.photo&&distance2>(t?.coarse===false?100:49)
      const display=room.display,shown=display&&visiblePickup(display.item,g.cache[display.id])
      const empty=!!display&&!shown
      const glazing=g.glassChanges.get(room.stairs?.id||room.id)
      const wear=visibleWear(g,room)
      const stock=roomStock(room,g.cache,t?.stock)
      const household=coarse?undefined:householdState(g,room,t?.household,this.quality===0)
      const bakery=room.workplace?.bakehouse&&bakeState(g,room,t?.bakery,coarse||this.quality===0)
      const dark=switchedOff(g,room),off=!!room.zones&&!poweredFloor(g,room.id)
      const circuits=circuitMask(g,room)
      if(!t||t.coarse!==coarse||t.shown!==shown||t.glazing!==glazing||t.wear!==wear||t.stock!==stock||t.household!==household||t.bakery!==bakery||t.dark!==dark||t.off!==off||t.circuits!==circuits){
        if(t)disposeRoom(t)
        const motion=room.pockets?[]:null
        const d=room.stairs?.design
        const glazed=d&&(d.frame==='folded'||d.side==='screen')
        const panes=glazed?new Batch(room.center):null
        const stairRange=room.stairs&&!coarse?{}:null
        // Geometry-only views have no canvas atlas. Keep the painted fallback.
        const lettering=this.ticketSheet?.lettering(room,
          room.marketRegion?null:this.tiles.get(room.owner)?.d,coarse)
        const mesh=visibleMesh(geometry(roomBatch(room,empty,g.glassVersion?g.brokenPanes:undefined,wear,stock,
          {dark,outage:off,coarse,circuitMask:circuits,motion,panes,stairRange,shown,household,bakery,viewers:true,...lettering})),this.mat,true)
        if(panes?.n){
          const sheets=visibleMesh(geometry(panes.bake()),this.stairMat,false)
          sheets.renderOrder=1
          mesh.add(sheets)
        }
        this.scene.add(mesh)
        near.set(room,t={mesh,shown,glazing,wear,stock,household,bakery,dark,off,coarse,circuits,motion,stairRange})
      }
      if(t.motion&&t.frame!==this.count)movePockets(t.motion,t.mesh.geometry.attributes.position.data,g)
      t.seen=g.time;t.frame=this.count
    }
    const flight=g.flight
    let active=flight?null:g.room
    const indoor=(room,p,kind='room',height=2.32)=>lights.push({
      p,y:room.y+height,kind,bounds:room.box,floor:room.y,cold:room.finish?.cold,
      supply:room.zones?room.id:null,circuit:room.id
    })
    const strips=room=>{
      if(switchedOff(g,room))return
      for(let i=0;i<room.lamps.length;i++){
        const p=room.lamps[i]
        if(i%3&&dist2(p,g.p)<126)indoor(room,p,'strip',2.64)
      }
      if(room.stockKeys?.length)for(const f of room.fittings){
        if(f.type==='displayCase'&&dist2(f.p,g.p)<60)indoor(room,add(f.p,normal(f.u),f.d*.5-.074),'display',1.183)
      }
    }
    const landings=base=>{
      const s=active.stairs,index=active.level||0
      if(base?.id!==s.id)return
      // Only the adjoining landings connect visually through a stairwell.
      for(const i of [index-1,index+1])show(flight?this.flightLevel(base,i):g.space.level(base,i))
      // Private flats have independent switches. A light outside the
      // front door must not leak into a room or displace its own lamps.
      if(unitAt(active,g.p))return
      if(index&&!switchedOff(g,active))indoor(active,active.primary?.p||active.center)
      for(const i of [index,index-1]){
        if(i<0||i>=s.levels-1)continue
        const floor=i===index?active:flight?this.flightLevel(base,i):g.space.level(base,i)
        if(floor&&!switchedOff(g,floor))lights.push({...stairLight(s,i),bounds:active.box,floor:s.y+i*s.rise,
          supply:floor.zones?floor.id:null,circuit:floor.id})
      }
    }
    show(active)
    if(active?.stairs)landings(g.space.room(g.p))
    // Find rooms by their footprint, including rooms whose doors are on
    // the opposite side of the building. Prewarm beyond the glass fade.
    const radius=(this.quality===0?18:roomRadius)+(g.photo?photoExtra:g.driving?6:0)
    const [x,z]=g.p
    for(const t of this.tiles.values()){
      if(!t.group.visible)continue
      for(const room of nearbyRooms(t,x,z).rooms){
        if(flight&&(flight.y>=room.top+radius||flight.y<room.y-radius))continue
        const b=room.box,dx=Math.max(b[0]-x,x-b[2],0),dz=Math.max(b[1]-z,z-b[3],0)
        if(dx*dx+dz*dz>radius*radius)continue
        if(flight){
          const y=flight.y,s=room.stairs
          if(!active&&!dx&&!dz&&inShape(g.p,room)){
            if(!(y>=room.y&&y<room.top)||!s&&y>=room.y+2.92)continue
            // The eye stays on its floor all the way up to the next slab.
            // Allow for rounding when subtracting the world elevation.
            const index=s?Math.min(s.levels-1,Math.floor((y-room.y)/s.rise+1e-9)):0
            active=this.flightLevel(room,index)
            show(active)
            if(s)landings(room)
            strips(active)
            continue
          }
          if(y>room.y+2.92+radius)continue
        }
        show(room,room===active?0:dx*dx+dz*dz)
        if(room!==active&&dx*dx+dz*dz<235&&!switchedOff(g,room))indoor(room,room.primary?.p||room.center)
        if(room===active||dx*dx+dz*dz<120)strips(room)
      }
    }
    // Pool the floor's installed fixtures in the existing six shader slots.
    // The shadow map follows the main source, never one per point light.
    fixtureLights(lights,g,active)
    if(active&&burning(g,active.id)){
      const f=active.fittings?.find(f=>f.type==='hearth')
      if(f)lights.push({kind:'fire',p:f.p,y:active.y+(f.plate??f.h)+.12,bounds:active.box,floor:active.y})
    }
    for(const [room,t] of near){
      if(g.time-t.seen>2.7||!g.space.get(room.center)){
        const floors=this.flightFloors.get(room.stairs)
        if(floors?.[room.level]===room)delete floors[room.level]
        near.delete(room);disposeRoom(t)
        continue
      }
      t.mesh.visible=t.frame===this.count
      if(t.mesh.visible){
        this.pos(room.center,0,t.mesh.position)
        if(room!==active)this.daylight?.offer(g,active,room)
      }
    }
    // Through the open door, replace the distant proxy with the same
    // installed fittings the visitor sees after crossing the sill.
    const entry=!active&&this.daylight?.entrance(g)
    if(entry){
      const amount=this.daylight.approachLight
      for(const light of lights)if(light.kind==='room'&&light.bounds===entry.box&&light.floor===entry.y)
        light.entryWeight=1-amount
      fixtureLights(lights,g,entry,amount)
    }
    return active
  }
  shuttles(g){
    // A whole route can appear in several sectors in the same frame.
    for(const {d} of this.tiles.values())for(const f of d.lines||[]){
      let train=this.trains.get(f.id)
      if(!train){
        const boat=f.tags.route==='ferry'
        const service=f.transit.service
        if(service&&!this.carriages.has(service))this.carriages.set(service,geometry(islandCar(service)))
        const body=service?this.carriages.get(service):boat?(this.boatGeo??=geometry(waterbusHull())):(this.trainGeo??=geometry(monorailCar()))
        const cars=(boat||service?[0]:[-1,1]).map(()=>{
          const car=visibleMesh(body,this.mat)
          this.scene.add(car);return car
        })
        train={cars,boat,schedule:boat?waterbusSchedule(f):monorailSchedule(f)}
        this.trains.set(f.id,train)
      }
      if(train.seen)continue
      train.seen=true
      const {at}=trainPosition(train.schedule,g.trainTrip?.route.id===f.id?g.trainTrip.phase:g.time)
      for(const [i,car] of train.cars.entries()){
        const {p,y,u,pitch}=train.boat?waterbusPose(f,at):carriagePose(f,at+(f.transit.service?0:i?5:-5))
        this.pos(p,y,car.position)
        car.rotation.set(0,-Math.atan2(u[1],u[0]),pitch,'YXZ')
        car.visible=Math.hypot(p[0]-g.p[0],p[1]-g.p[1])<this.uniforms.drawLimit.value+20
      }
    }
    for(const [id,train] of this.trains){
      if(train.seen){train.seen=false;continue}
      for(const car of train.cars)car.removeFromParent()
      this.trains.delete(id)
    }
  }
  syncTiles(g,lights){
    const {origin,quality:q,uniforms:u}=this,p=g.p
    const doorReach=selectedQuality(this)===0?34:doorRadius
    // Rooms and underground platforms occlude much of the terrain.
    // Let their opaque depth reject covered fragments. Strict comparison
    // preserves the old winner on ties with a floor slab or a decal.
    const enclosed=g.room||u.burial?.value>0
    this.openLeaves.length=0
    const held=raidDoors(g,this.heldHouses??=new Set())
    if(held.size)this.makeWarningSign??=()=>visibleMesh(this.signGeometry??=geometry(signBatch()),this.mat,false)
    this.detailLate=0
    for(const t of this.tiles.values()){
      const d=t.d,x=d.origin[0]-origin[0],z=d.origin[1]-origin[1]
      const distX=Math.max(0,Math.abs(p[0]-d.origin[0])-HALF),distZ=Math.max(0,Math.abs(p[1]-d.origin[1])-HALF)
      const d2=distX*distX+distZ*distZ
      if(t.group.position.x!==x||t.group.position.z!==z){
        t.group.position.set(x,0,z)
        t.group.updateMatrix()
      }
      t.group.visible=d2<(u.drawLimit.value+19)**2
      if(t.group.visible&&u.detailFade.value>0){
        const i=x/SIZE+2,j=z/SIZE+2
        if(i>=0&&i<=4&&j>=0&&j<=4)u.loadedSectors.value|=1<<(i+5*j)
      }
      if(t.near)t.near.visible=d2<nearRange[q]**2
      else if(d.detailLayout?.[0]&&d2<nearRange[q]**2)this.detailLate++
      if(!t.group.visible)continue
      t.floor.renderOrder=enclosed?1:-2
      t.floor.material.depthFunc=enclosed?THREE.LessDepth:THREE.LessEqualDepth
      syncGlass(t,g)
      syncBreaks(t)
      if(t.islands)this.sectorBytes+=syncIslands(t,g,p,q===0,equipmentMesh)
      if(d.struck)bendLamps(t,g.time)
      if(d.felled)bendTrees(t,g.time)
      if(d2<35**2)lights.push(...d.lights)
      const px=p[0]-d.origin[0],pz=p[1]-d.origin[1]
      const patch=patchBounds(px,pz,q,u.powder.value)
      if(patch&&!t.grass)t.grass=new Meadow(this,t)
      t.grass?.update(patch,px,g.y,pz,g.photo?.hide)
      for(const door of nearbyRooms(t,p[0],p[1]).doors){
        const {f}=door,distance=dist2(p,f.p)
        if(distance>=(f.roller?rollerRadius:doorReach)**2){
          door.mesh?.removeFromParent()
          continue
        }
        const mesh=door.mesh||makeDoorMesh(this,t,door)
        if(f.kind==='home')syncViewerModel(this,t.d,door,distance,g.photo,geometry)
        if(held.size||door.sign)syncWarningSign(door,held,g.seedInt,this.makeWarningSign)
        if(!mesh.parent){
          t.group.add(mesh)
          mesh.matrixWorldNeedsUpdate=true
        }
        mesh.visible=true
        if(f.porch&&distance<26**2&&u.day.value<.98&&t.near?.visible&&(!g.room||g.room.id===f.id)){
          // Porticos record the actual glass. Older threshold lights
          // record a point in front of the bracket to light the wall.
          door.porch??=f.porch.out?f.porch:{...f.porch,p:add(f.porch.p,f.out,-.312),out:f.out}
          lights.push(door.porch)
        }
        if(f.shopLamp&&u.shopPower.value>0&&distance<32**2&&t.near?.visible&&(!g.room||g.room.id===f.id))
          lights.push(f.shopLamp)
        if(f.awning&&this.awnings.limit&&t.near?.visible)this.awnings.offer(f,p)
        const open=openAmount(g,f)
        if(door.open!==open){
          door.open=open
          if(f.roller){
            mesh.scale.y=Math.max(.008,1-open)
            mesh.position.y=f.y+shutterHeight*open
          }else mesh.rotation.y=door.yaw+door.inward*doorSwing*open
          mesh.updateMatrix()
        }
        if(!f.roller&&open>.31&&distance<32)this.openLeaves.push(door)
      }
    }
  }
  syncSkyline(flying,dt){
    const {uniforms:u,origin,skyline,quality:q}=this
    const chart=this.skylineMaterial.uniforms.chart.value
    u.flight.value=flying?(chart?2:1):0
    if(skyline){
      skyline.visible=q>0||!!flying
      skyline.position.set(this.panoramaOrigin[0]-origin[0],0,this.panoramaOrigin[1]-origin[1])
      this.backdrop.value=flying?1:Math.min(1,this.backdrop.value+dt*1.23)
    }
    // Use this frame's fade before marking the loaded sectors. A preloaded
    // flight chart would otherwise draw coarse hills over the first street.
    u.detailFade.value=chart&&(q>0||flying)?this.backdrop.value:0
  }
  drawTeammate(g,body){
    const a=teammate(g)
    if(!a){
      this.teamRig?.dispose()
      this.teamRig=this.teamRequest=null
      return
    }
    const nearby=a.mode!=='travel'&&!g.photo&&dist2(a.p,g.p)<76**2&&g.space.get(a.p)
    if(this.teamRig)this.teamRig.root.visible=false
    if(!nearby)return
    if(this.teamRig?.name!==a.outfit){
      if(this.teamRequest?.name===a.outfit)return
      const request=this.teamRequest={name:a.outfit}
      Survivor.create(this,a.outfit).then(actor=>{
        // A different run may have opened during local rig decoding.
        if(this.teamRequest!==request){actor.dispose();return}
        this.teamRig?.dispose()
        actor.mesh.layers.disable(3);actor.root.visible=false
        this.teamRig=actor
        this.scene.add(actor.root)
      }).catch(()=>{if(this.teamRequest===request)g.message('Teammate visible by marker only')})
      return
    }
    const pose=companionPose(g,a)
    pose.crouch=a.mode==='crouch'
    pose.talking=false;pose.prompt=null
    pose.footfall=()=>{}
    body(this.teamRig,pose,a.y)
  }
  sync(g,dt){
    const p=g.p,q=this.quality,origin=this.origin=[tile(p[0])*SIZE,tile(p[1])*SIZE],u=this.uniforms
    applyWeather(u,g,origin,this.settings)
    bankRates(g.clock,u.bankRate.value)
    writeWavePhases(g,origin,u.trains.value)
    this.wake.update(g,origin,u,q)
    const deck=!g.flight&&g.space.metro?.(g.p,g.y)
    const cover=deck?clamp((g.space.height(g.p)-g.y-.3)/3.8):0
    u.burial.value=cover
    if(cover){
      u.directSun.value*=1-cover
      u.rain.value*=1-cover
      u.snow.value*=1-cover
      u.powder.value*=1-cover
    }
    this.humanLights?.(u,g.room)
    this.shuttles(g)
    const showers=Math.max(0,u.rain.value-u.snow.value)
    u.shopPower.value=shopPower(g,u.day.value,cover)
    const lines=Math.ceil(showers*[953,2185,3240][q])
    this.awnings.begin(lines,q,u.rain.value>.01||u.wet.value>.42||u.powder.value>.023,this.settings.motion!==false)
    this.particles.geometry.setDrawRange(0,2*(216+lines))
    this.syncSkyline(g.flight||g.pilot?.airborne||onObservationDeck(g),dt)
    u.loadedSectors.value=0
    u.shift.value.set(origin[0]%1024,origin[1]%1024)
    u.terrainPhase.value.set(origin[0]%8192,origin[1]%8192)
    if(this.duneSeed!==g.seedInt){
      this.duneSeed=g.seedInt
      u.windRipples.value.set(...sandWave(g.seedInt))
    }
    const lights=this.sources
    lights.length=0
    this.syncTiles(g,lights)
    this.awnings.write(origin)
    syncShower(this,g)
    let n=0
    for(const v of u.soles.value)v.w=0
    const crew=this.friend||this.teamRig?this.companions:null
    const body=(actor,state,h,show=true)=>{
      const root=actor.root
      root.visible=show
      if(!g.photo){
        this.pos(state.p,h,root.position)
        if(crew&&actor!==this.player)crew.pose(this,g,actor,state,dt)
        else actor.pose(state,g.time,dt)
      }
      surfaceWater(actor,g,state,showers)
      if(n<10&&show&&!state.helm)u.soles.value[n++].set(root.position.x,h,root.position.z,1)
    }
    const rides=this.peerView.sync(this,g,dt,u.soles.value,!!crew)
    n+=this.peerView.shadows
    this.fleet.sync(this,g,rides)
    this.aircraft.sync(this,g,dt)
    this.boatView.sync(this,g)
    const transfer=g.rideBoard,vehicle=g.passenger||transfer?.id
    const passenger=vehicle&&(rides.find(v=>v.source===vehicle)||g.vehicles[vehicle])
    writeCabin(u,passenger||g.driving&&g.vehicles[g.driving],origin)
    if(g.helm){
      body(this.player,g,g.y,!g.photo?.hide)
    }else if(passenger&&(!isBike(passenger)||hasSidecar(passenger))){
      const state=Object.assign(Object.create(g),{driving:transfer?.exit?null:passenger.id,passenger:true,
        board:transfer?{...transfer,id:passenger.id}:null,vehicles:{[passenger.id]:passenger},
        p:passenger.p,y:passenger.y,yaw:passenger.yaw})
      body(this.player,state,passenger.y,!g.photo?.hide)
    }else if(g.flight||g.glasses||g.pilot||g.trainTrip||g.passenger)this.player.root.visible=false
    else body(this.player,g,g.y,!g.talking&&!g.photo?.hide&&!g.driving&&!g.board&&this.camDistance>.76)
    if(this.friend){
      const a=g.partner
      const near=a&&!g.pilot?.crew&&!(g.flight&&g.flight.crew)&&g.space.get(a.p)&&dist2(a.p,p)<68**2
      if(!near)this.friend.root.visible=false
      else{
        const state=companionPose(g,a)
        if(g.helm?.crew){state.helm=g.helm;state.helmSeat=1}
        body(this.friend,state,a.y,!(g.photo?.hide&&g.photo.subject==='free'))
      }
    }
    this.drawTeammate(g,body)
    crew?.finish(this,g)
    for(let i=0;i<2;i++){
      const shadow=this.player.feet.legs[i].shadow
      if(shadow&&!g.helm&&this.player.root.visible)u.soles.value[10+i].set(shadow.x,shadow.y,shadow.z,shadow.opacity)
    }
    const keep=new Set()
    if(this.citizens)n=this.citizens.sync(this,g,n,this.peerView.distant)
    this.wildlife.sync(this,g,n)
    this.splinters.sync(g,origin,u.day.value)
    this.debris.sync(g,origin)
    keep.clear()
    const placed=g.renderObjects()
    wildObjects(g,placed)
    if(g.postRun)postObjects(g,placed)
    if(g.trailBoxes)boxObjects(g,placed)
    detailDrops(placed,p)
    if(g.shelter)placed.push(...shelterObjects(g))
    for(const o of placed){
      if(dist2(o.p,p)>230**2&&o.type!=='tower')continue
      keep.add(o.id)
      let a=this.objects.get(o.id)
      const crop=o.pear?'pear':o.crop
      const fabric=o.loose&&looseFabric(g,o)
      const look=campAppearance(g,o)
      if(!a||a.userData.campLook!==look||a.userData.loose!==o.loose||a.userData.dye!==fabric?.color||a.userData.print!==fabric?.pattern||
          a.userData.ripe!==o.ripe||a.userData.crop!==crop||a.userData.watered!==o.watered){
        if(a)discardPlaced(a)
        const drop=o.loose&&looseGeometry(o.loose,this.player.mesh.skeleton,fabric)
        a=drop?visibleMesh(drop,looseMaterial(o.loose,this)):placedModel(this,o,look)
        a.userData.campLook=look
        a.userData.ripe=o.ripe;a.userData.loose=o.loose
        a.userData.dye=fabric?.color;a.userData.print=fabric?.pattern
        if(o.type==='cinders')a.add(this.gear.plume.clone())
        a.userData.crop=crop;a.userData.watered=o.watered
        this.objects.set(o.id,a);this.scene.add(a)
      }
      this.pos(o.p,o.y,a.position)
      a.rotation.y=-Math.atan2(o.u[1],o.u[0])
      if(isLamp(o.type)&&dist2(o.p,p)<58**2)lights.push(lanternSource(g,o))
      if(o.type==='fire'&&look!=='ash')a.children[0].visible=dist2(o.p,p)<62**2
      if(o.type==='fire'&&(o.rack||a.cargo))syncCargo(a,rackMark(g,o),this.makeLid??=data=>visibleMesh(geometry(data),this.mat),rackBatch)
      if(o.type==='stash')syncCargo(a,cargoMark(g,o),this.makeLid??=data=>visibleMesh(geometry(data),this.mat))
      if(o.type==='cinders'){
        a.children[0].visible=o.lit
        if(o.glow)lights.push({p:o.p,y:o.y+.45,kind:'fire'})
      }
      if((o.type==='fire'&&o.until>g.clock)||o.type==='tower')lights.push({...o,y:o.y+(o.type==='fire'?.58:1.26),kind:o.type==='fire'?'fire':'beacon'})
    }
    for(const [id,a] of this.objects)if(!keep.has(id)){
      discardPlaced(a);this.objects.delete(id)
    }
    const room=this.roomDetails(g,lights)
    this.scenery.sync(this,g)
    this.lamps.write(u,lights,g,origin,room||this.daylight?.entrance(g))
    this.halos.sync(this.tiles,p,origin,this.lamps)
    return room
  }
  camera(g,dt){
    const sight=this.player?.outfitMaterial?.uniforms?.sightFade
    if(sight)sight.value=0
    const priorOrbit=this.orbit
    this.orbit=null
    this.lensPower=0
    writeVehicleLamps(this,g)
    if(g.helm&&!g.photo)return helmCamera(this,g)
    if(g.gunner?.sight&&gunCamera(this,g))return
    if(g.pilot)return aircraftCamera(this,g)
    if(g.flight||g.glasses||g.trainTrip){
      const cab=g.trainTrip?.camera
      const cam=this.cam,height=cab?cab.y:g.flight?g.flight.y:eyeHeight(g)
      this.eyeBlend=0
      this.lastHeight=undefined;this.pressure=this.screen.focus.value=0
      this.screen.portraitLens.value.set(4,0)
      this.camDistance=3.38
      this.pos(cab?.p||g.p,height,cam.position)
      cam.rotation.set(-g.pitch,-g.camYaw,0,'YXZ')
      cam.fov=cab?58:g.photo?g.photo.fov:g.glasses?opticFov(this.settings.fov,g.glasses):g.flight.fov??this.settings.fov+10
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
      this.uniforms.lampOrigin.value.copy(cam.position)
      const axis=cam.getWorldDirection(this.uniforms.lampAxis.value)
      g.aim={p:g.p,y:height,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
      this.uniforms.lightOn.value=g.torch?1:0
      this.particles.visible=this.uniforms.rain.value-this.uniforms.snow.value>.033
      return
    }
    const vehicleId=g.driving||g.passenger
    const moving=g.speed>.1,driving=!!vehicleId,room=g.room
    const entering=g.firstPerson&&g.focus&&g.equip.gun&&!g.photo&&!g.dead&&!driving&&!g.board&&!g.talking
    const walking=walkView(g)
    const first=this.eyeBlend=g.photo||g.dead||g.talking||!g.equip.gun||g.board||driving?0:
      clamp((this.eyeBlend||0)+(entering?1:-1)*(this.settings.motion===false?1:dt/.166))
    const front=walking?1:first*first*(3-2*first)
    const response=!g.photo&&this.settings.motion!==false&&recoil(g)
    // Aim drift is shared with the server's shot ray and the hold-breath control.
    const breath=!g.photo&&!driving&&!g.talking&&aimBreath(g,this.breath??={})
    const closeGuard=!g.equip.gun&&(g.horde.nearest<4.7||g.melee.readyUntil>g.time)
    const focus=this.screen.focus.value=g.photo?0:decay(this.screen.focus.value,g.focus?(closeGuard?.476:1):0,13,dt)
    const close=driving||room||g.focus?0:clamp(((g.horde.pressure||0)-3)/14)
    this.pressure=decay(this.pressure,close,close>this.pressure?3.3:1.87,dt)
    const lift=this.settings.motion===false?0:this.pressure*(1-focus)
    const fall=g.dead&&this.settings.motion!==false?clamp((g.time-g.deathTime)/1.55):0
    let pitch=clamp(g.pitch+lift*clamp(.69-g.pitch,0,.46)+fall*(.82-g.pitch)+(response?.pitch||0)+(breath?.pitch||0),-1.2,1.27)
    const stair=room?.stairs&&inWell(room.stairs,g.p,.56)
    let transfer=g.photo?null:g.board||g.rideBoard
    // Leave the tyre line in view through the rebound. Moving on or
    // looking away releases this framing without turning the player's head.
    const released=g.releasedBike
    const dropping=released&&!driving&&!g.photo&&!front&&!g.dead&&this.settings.motion!==false&&
      (!transfer||transfer.exit&&transfer.id===released.id)&&g.time-released.time<3.21&&g.vehicles[released.id]
    let follow=0
    if(dropping){
      const t=g.time-released.time
      const hold=clamp(1.27-dist(g.p,released.origin)*1.4)*clamp(1.287-Math.abs(turn(g.camYaw,released.yaw))*1.4)
      // After letting go, ease out of the last pickup view. Control is
      // already back on foot, so moving or looking away shortens the arc.
      const b=released.from
      const back=b&&!transfer?clamp(1-t/.765)*hold:0
      const f=back*back*(3-2*back)
      if(f)transfer={...b,target:lerp(g.p,b.target,f),frame:b.frame*f,cam:b.cam*f,
        camYaw:g.camYaw+turn(g.camYaw,b.camYaw)*f}
      follow=clamp((3.21-t)/.844)*clamp(t/.669)*(1-(transfer?.cam||0))*(1-focus)*hold*(1-f)
      pitch=mix(pitch,.326,follow)
    }
    const carMix=transfer?transfer.cam:driving?1:0
    const ride=!g.photo&&driving&&!transfer?g.vehicles[vehicleId]:null
    const framed=ride||transfer&&g.vehicles[transfer.id]
    const trailer=framed&&carMix>0&&!transfer?.pickup?towFraming(g,framed):null
    const towing=trailer?.amount||0
    const pace=ride&&this.settings.motion!==false?clamp(g.speed/39):0
    const movingCamera=ride&&this.settings.motion
    const strike=g.jolt&&g.jolt.time>(g.carImpact?.time??-1)?g.jolt:g.carImpact
    const impact=ride&&strike?.id===ride.id?strike:null
    const age=impact?g.time-impact.time:10
    const kick=movingCamera&&age<.54?impact.intensity*Math.exp(-8.43*age)*Math.sin(age*44):0
    let h=g.camYaw+(response?.yaw||0)+(breath?.yaw||0)
    if(transfer?.pickup){
      // Stay outside the frame until both feet have cleared the ground.
      const v=g.vehicles[transfer.id]
      const pan=this.settings.motion===false?0:transfer.side*(transfer.hand?-.733:.895)
      // Follow one continuous arc, including when the bike faces away.
      h=transfer.camYaw+turn(transfer.camYaw,v.yaw+pan)*((pan?transfer.frame:0)+carMix)-pan*carMix
      // Walking a bike can last beyond a single mount. Keep the rider's
      // boots and both wheels in view and let them look around a bend.
      if(transfer.hand)h+=turn(transfer.camYaw,g.camYaw)
      pitch=mix(mix(pitch,.29,pan?transfer.frame:0),.189,carMix)
    }else if(transfer){
      h=transferYaw(transfer,h)
      if(transfer.bike&&Number.isFinite(transfer.tilt))
        pitch=clamp(pitch+transferTilt(transfer,g.pitch)*((transfer.exit?0:1)-carMix),-1.2,1.27)
    }
    if(framed&&!transfer?.pickup){
      const rear=ride&&g.rearView
      if(rear)h=ride.yaw+Math.PI
      const incline=Math.cos(h-framed.yaw)*(framed.pitch||0)
      let angle=clamp((rear?.192:pitch)-incline*.69+.019*pace-.062*kick,-.33,.97)
      if(towing)angle=mix(angle,clamp(.219+angle,.238,.97),towing)
      pitch=transfer?mix(pitch,angle,carMix):angle
    }
    const s=facing(h)
    const framing=this.framing??={}
    // Look past the backpack while lining up small props. Keep the
    // orbit collision cast and the simulation's placement ray independent.
    const building=!!g.placement&&g.placement.type!=='board'
    followRoom(framing,room,stair,dt,this.settings.motion&&!g.photo&&!driving,building)
    const placing=g.photo||front||driving||g.focus||g.board||g.dead||g.placement?.type==='board'?0:framing.placing
    const onShoulder=!front&&!g.photo&&!driving&&(!transfer||transfer.exit)&&!g.talking&&!g.dead&&!g.seat&&
      !g.swimming&&!g.vault&&!g.placement&&!g.support&&!dropping
    const span=onShoulder?clamp((3.38-framing.length)/1.42)*clamp(this.cam.aspect/1.46,.58,1):0
    const shift=span*Math.max(0,.277*Math.min(framing.length,2.18)-framing.side)
    const side=framing.side+(room?0:focus*.135)+placing*(room?.66:1.02)+shift*(1-focus)
    // Look past the aiming shields. Shorten this offset along with the
    // ordinary camera boom when a wall or a hangar bay is behind the car.
    // Carry the vehicle's framing through the approach. Dropping a long
    // coach's extra boom on the first exit frame cuts metres off the view.
    const gunBoom=framed?.mount&&!g.rearView&&!framed.tumble&&!g.cockpit?carMix:0
    const offset=g.photo?0:g.shoulder*side*(1-carMix)+gunBoom*.93
    pitch+=placing*clamp(.232-.28*pitch,0,.32)
    const framingLift=this.settings.motion===false?0:transfer?.frame||0
    const seated=g.seat?.weight||0
    const sit=seated&&!g.photo?seatDrop(g.seat.seat,g.y)*seated:0
    const service=walking&&this.settings.motion!==false?this.player.service:null
    const kneel=service?.drop||0
    const onFoot=mix(g.crouch?.91:1.23+.19*focus,(g.crouch?1.072:1.569)-Math.min(kneel,g.crouch?.266:.763),front)
    const carPlan=framed&&coachPlan(framed)
    const roof=framed?carPlan.payload.top:0
    const riding=carPlan?.cycle
    const liftCar=carMix*(riding?carPlan.seat-.984+(framed.ride||0)*.74:framed?.tumble ? .194 :
      framed?Math.max(-.13,framed.ride||0)*.73+Math.max(roof-1.69,roof>=1.7?.319:.071):0)
    const lower=framingLift?framingLift*(.411+.169*transfer.bend*(1-transfer.rise)):0
    const floor=transfer&&!transfer.pickup&&framed?mix(transfer.y,framed.y,carMix):g.y
    const y=floor+mix(onFoot,1.56+.068*towing,carMix)+gunBoom*.27-lower-.363*follow-.69*fall-sit+liftCar+.13*pace
    const smoothY=this.lastHeight=g.photo?g.photo.base+g.photo.lift:this.lastHeight===undefined?y:decay(this.lastHeight,y,22,dt)
    // Keep the troop canopy and rear wheels above the instruments. Cast
    // the extended boom as usual so walls can still push the camera in.
    const fleet=framed?.military?Math.max(0,roof-1.72)*1.82:0
    const extra=framed?Math.max(0,carPlan.L-4.55)*.72+fleet:0
    const footLength=framing.length+(room?0:.72*lift)
    const normalLength=mix(footLength,riding?4.19+pace*.837+(carPlan.L-2)*.24:6.22+extra+5.468*towing+pace*1.47,carMix)
    const liftDistance=framingLift?(transfer.hand?3.993:3.55)+.33*Math.max(0,carPlan.L-2.036):3.55
    const length=g.photo?g.photo.distance:mix(normalLength,liftDistance,framingLift)
    const arm=length*(1-.53*focus)
    let reach=arm
    let high=Math.sin(pitch)*reach
    let center=transfer?.target||trailer?.focus||g.p
    if(transfer?.target&&trailer)center=add(center,sub(trailer.focus,framed.p),carMix)
    if(follow)center=lerp(center,dropping.p,follow*.587)
    const target=g.photo?.center||(!seated?center:g.seat.seat.stand?
      lerp(g.p,add(g.seat.seat.p,g.seat.seat.front,.105),seated):
      add(g.p,g.seat.seat.front,-seated*(g.seat.depth-.23)))
    const aim=add(target,right(h),offset*(1-.71*seated)*(1-framingLift))
    let desired=add(aim,s,-reach*Math.cos(pitch))
    if(g.photo){
      const solution=photoOrbit(g,target,smoothY,h,pitch,reach)
      h=solution.h;pitch=solution.pitch;reach=solution.reach
      desired=solution.desired;high=solution.high
    }else{
      // The focus can cross the bike's own changing collision footprint.
      const ignore=vehicleId||transfer?.id||(follow?dropping.id:undefined)
      const trim=driving||room||front?1:shopCamera(g.space,center,smoothY,desired,high)
      let bound=Math.min(trim,g.space.cast(center,smoothY,desired,smoothY+high,.21,ignore,false,false,trailer?.t.id))
      if(transfer?.exit&&framed&&!transfer.pickup&&!dropping&&transfer.elapsed>0&&reach*bound>.21)
        bound=exitClearance(g,transfer,framed,trailer,bound,{reach,previous:this.camDistance,dt,shop:trim<1,
          smoothY,footY:transfer.y+onFoot,footLength,offset,footSide:g.shoulder*side,pitch})
      if(!driving)for(const {f} of this.openLeaves)bound=porchCamera(f,center,smoothY,desired,high,bound)
      if(g.support||g.vault?.support)bound=roofCamera(g,center,smoothY,desired,high,bound)
      if(g.swimming)bound=riverCamera(g.space,center,smoothY,desired,high,bound)
      const ratio=stairCamera(room?.stairs,center,smoothY,desired,high,g.y,bound)
      reach*=Math.max(.016,ratio)
      const low=g.space.ground(lerp(center,desired,ratio),g.y)+.23
      if(high<0&&smoothY+high*ratio<low)reach=Math.min(reach,(smoothY-low)/Math.max(.001,-Math.sin(pitch)))
      if(high>0){
        if(room)reach=Math.min(reach,((stair?g.y:room.y)+2.71-smoothY)/Math.sin(pitch))
        const floor=g.space.publicFloor(center,g.y)
        if(floor&&floor.kind!=='viaduct'&&floor.kind!=='roof'&&floor.kind!=='observation'){
          const ceiling=ride?.military&&floor.kind==='metro'?floor.clearance-.43:3.06
          reach=Math.min(reach,(floor.y+ceiling-smoothY)/Math.sin(pitch))
        }
      }
      reach=Math.max(.036,reach)
    }
    if(room&&onShoulder&&!transfer&&!g.focus&&!g.interaction){
      this.orbit=priorOrbit||{}
      reach=roomReach(g.space,this.orbit,room,{center,smoothY,desired,high,arm,h,pitch,offset},reach,this.camDistance,dt)
    }
    this.camDistance=g.photo?reach:Math.min(reach,decay(this.camDistance,reach,9,dt))
    const k=this.camDistance/length/(1-.53*focus)*(1-front)
    let loc=walking?target:lerp(g.photo?.center||center,desired,k)
    // Let the eye follow the small shift onto the rear knee. Leave yaw,
    // pitch and FOV to the player and check headroom on every live frame.
    if(service?.back||this.serviceBack){
      const d=this.serviceBack=service?decay(this.serviceBack||0,service.back||0,22,dt):0
      if(service?.back)this.serviceYaw=service.mark.yaw
      if(d>.001){
        const eye=add(target,facing(this.serviceYaw),-d)
        let limit=g.space.cast(target,smoothY,eye,smoothY,.089)
        for(const {f} of this.openLeaves)limit=porchCamera(f,target,smoothY,eye,smoothY,limit)
        loc=lerp(target,eye,limit)
      }else if(!service?.back)this.serviceBack=0
    }
    const bob=!g.photo&&!g.holdingBreath&&this.settings.motion&&moving&&!driving?.021*Math.sin(this.player.phase*2)*this.player.move:0
    const cam=this.cam
    let eye=smoothY+high*k+bob*(1-.714*front)
    if(onShoulder&&room&&this.camDistance<2.31){
      const lift=headroom(this.camDistance,pitch,this.settings.fov,g.crouch)*(1-focus)*(1-carMix)
      const raised=Math.min(eye+lift,(stair?g.y:room.y)+2.71)
      if(raised>eye+.001){
        let pass=g.space.cast(center,smoothY,loc,raised,.21)
        for(const {f} of this.openLeaves)pass=porchCamera(f,center,smoothY,loc,raised-smoothY,pass)
        pass=stairCamera(room.stairs,center,smoothY,loc,raised-smoothY,g.y,pass)
        // The upper part of the door frame can be slightly proud of
        // the jamb. Stop on its near side without feeding that small
        // correction back into the boom on the next frame.
        if(pass>=.97){
          if(pass<1)loc=lerp(center,loc,pass)
          eye=mix(smoothY,raised,pass)
        }
      }
    }
    let distance=this.camDistance
    if(this.orbit&&g.space.each){
      // Ease away from a grazing rail at the ordinary boom speed,
      // keeping the final lens correction independent of headroom.
      const last=this.orbit.distance
      const end=this.orbit.active&&last<distance&&dt>=0&&dt<=.1?
        Math.min(1,decay(last,reach,9,dt)/distance):1
      const pass=lensClearance(g.space,center,smoothY,loc,eye,cam,this.settings.fov,end)
      if(pass<1){
        distance*=pass
        loc=lerp(center,loc,pass)
        eye=mix(smoothY,eye,pass)
      }
    }
    if(sight&&this.orbit)sight.value=settleSight(this.orbit,this.player,g,distance,dt)
    let hiddenDoors
    for(const door of this.openLeaves)if(doorInView(door,g.p,loc)){
      door.mesh.visible=false
      hiddenDoors??=new Set()
      hiddenDoors.add(door.f)
    }
    this.pos(loc,eye,cam.position)
    const roll=movingCamera?clamp((ride.corner||0)*.00181,-.028,.028)+.045*kick*Math.sign(impact?.z||1):0
    // Converge on the actual preview, including when a wall shortens
    // the shoulder offset. Never change the survivor's stored heading.
    const converge=placing?placing*Math.atan2(offset*k,campDistance+this.camDistance*Math.cos(pitch)):
      gunBoom?Math.atan2(offset*k,31+this.camDistance*Math.cos(pitch)):0
    cam.rotation.set(-pitch,-h+converge,(response?.roll||0)+roll,'YXZ')
    if(this.settings.motion){contactKick(g,cam);blastKick(g,cam)}
    const angle=this.settings.fov
    const zoom=g.equip.gun?Math.min(angle-19,Math.min(15,angle*.264)+front*6):15
    // Use the actual scene camera for the glass. A second world render
    // would duplicate the draw cost and could disagree with the hit ray.
    const power=entering&&!g.reload&&this.eyeView?.obstructed<.36?gunSight(g).magnification:1
    if(power>1&&first>=.87)this.lensPower=power
    const normal=angle+(driving?3+pace*9:this.settings.motion!==false&&g.speed>4?3:0)-zoom*focus
    const targetFov=power>1&&first>.45?opticFov(angle,power):normal
    cam.fov=g.photo?g.photo.fov:decay(cam.fov,targetFov,power>1?24:9,dt)
    const lensParams=this.screen.portraitLens.value
    // My portrait orbits directly below the eyes. Project the remaining
    // vertical offset along the lens after orbit and collision adjustments.
    const inset=g.photo?.subject==='portrait'?(g.photo.eyeY-smoothY)*Math.sin(pitch):.135
    lensParams.set(Math.max(.41,this.camDistance-inset),g.photo?g.photo.blur*.01:0)
    if(g.talking){
      // Frame the actual survivor on the street. Move the lens inside the
      // first obstruction so a wall cannot cut through a conversation.
      const a=g.partner
      const y=a.y+(a.outfit==='hiker'?1.41:1.33)-(a.health<=0?.49:0)
      const front=facing(a.yaw+.185)
      const lens=add(a.p,front,1.831)
      const limit=g.space.cast(a.p,y,lens,y+.214,.146)
      const nearby=lerp(a.p,lens,Math.max(.29,limit))
      this.pos(nearby,y+.214*limit,cam.position)
      lensParams.set(Math.max(.351,dist(nearby,a.p)-.157),.741)
      const narrow=cam.aspect<1.04
      cam.fov=clamp(41/Math.max(.45,limit),39,81)
      const pan=narrow?0:Math.atan(Math.min(.45,cam.aspect*.27)*Math.tan(cam.fov*.008727))
      cam.rotation.set(narrow?-.392:-.116,-heading(sub(a.p,nearby))-pan,0,'YXZ')
    }
    if(atWheel(g)){
      driverEye(cam,g,this,kick)
      loc[0]=cam.position.x+this.origin[0];loc[1]=cam.position.z+this.origin[1]
    }
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.player.root.visible=!g.talking&&!g.photo?.hide&&
      (distance*(1-front)>(g.equip.gun&&g.focus?.632:.8)||!!this.orbit?.leaving)
    this.uniforms.lampOrigin.value.copy(cam.position)
    const axis=cam.getWorldDirection(this.uniforms.lampAxis.value)
    g.aim={p:loc,y:cam.position.y,hiddenDoors,axis:axis.toArray(),fov:cam.fov,aspect:cam.aspect}
    this.uniforms.lightOn.value=g.torch&&!g.driving&&!g.photo?.hide?1:0
    this.particles.visible=(this.uniforms.burial?.value??0)<.36&&(!room||this.uniforms.rain.value-this.uniforms.snow.value>.033)
  }
  atmosphere(g){
    const u=this.uniforms
    const visibility=clamp(this.uniforms.lampAxis.value.dot(u.sun.value))*u.directSun.value
    if(visibility>.001){
      const sun=u.sun.value.clone().multiplyScalar(130).add(this.cam.position).project(this.cam)
      this.screen.sunScreen.value.set(sun.x*.5+.5,sun.y*.5+.5)
    }
    this.screen.sunFacing.value=visibility
    this.screen.lensPower.value=this.lensPower<0||this.eyeView.scoped?this.lensPower:0
    this.screen.boost.value=this.settings.brightness
    this.screen.damage.value=flashesAllowed(this.settings)?g.damage||0:0
    this.screen.lowLife.value=clamp(1-g.health/39)
  }
  drawLocalDepth(camera){
    const {gl,scene}=this
    gl.setRenderTarget(this.roomDepth)
    scene.overrideMaterial=this.depthMat
    try{gl.render(scene,camera)}
    finally{scene.overrideMaterial=null}
  }
  drawMirror(g,dt){
    const {gl,cam,uniforms:u,origin}=this
    this.mirrorCalls=this.mirrorTriangles=0
    const enabled=this.quality===2&&!g.room&&!g.flight&&!u.burial?.value&&!u.immersion?.value.x
    if(!enabled||(!g.photo&&!mirrorInView(this.tiles,cam,u.wet.value))){
      u.mirrorOn.value=0
      this.mirrorPass=enabled?'culled':'off'
      return
    }
    // Refresh immediately on re-entry, resize or a coordinate rebase.
    // Photograph every frame, then discard the still camera's view.
    const c=this.refCam,stats=gl.info.render
    const level=g.helm?.waterY??mirrorDatum(g.space,g.p,u.wet.value),sailing=!!g.helm
    const age=this.lastMirror==null?0:this.count-this.lastMirror,elapsed=(this.mirrorSeconds||0)+dt
    const flash=u.flash?.value||0
    // One extra reuse only on stable land views. Refresh on lightning
    // boundaries and fast changes. Allow one reuse on the slow tail.
    const extend=age===2&&!flash&&!sailing&&elapsed<=.035&&!g.driving&&!g.pilot
    // Two 120 Hz frames or one 60 Hz frame of smooth road motion. Keep
    // the projection tied to its original capture, even across a bump.
    const road=g.driving&&!g.cockpit&&!g.rearView&&!g.gunner&&!g.board&&!sailing&&!g.pilot&&!flash&&u.wet.value>0
    if(!g.photo&&u.mirrorOn.value&&!!flash===!!this.mirrorFlash&&
      Math.abs(flash-this.mirrorFlash)<.1&&
      this.mirrorX===origin[0]&&this.mirrorZ===origin[1]&&
      this.mirrorSailing===sailing&&((age===1||extend)&&reusableMirror(c,cam,level,extend)||
      road&&this.mirrorRoad===g.driving&&age>=1&&age<=2&&elapsed<=.021&&forwardMirror(c,cam,level))){
      this.mirrorSeconds=elapsed
      this.mirrorPass='reused'
      return
    }
    this.mirrorFlash=flash;this.mirrorSeconds=0
    this.mirrorSailing=sailing;this.mirrorRoad=road?g.driving:null
    mirrorCamera(c,cam,level,sailing)
    u.mirrorPV.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    const calls=stats.calls,triangles=stats.triangles
    gl.setRenderTarget(this.reflect)
    this.crowd.drawSecondary(this,c,g.photo)
    this.mirrorPass='drawn'
    this.mirrorCalls=stats.calls-calls
    this.mirrorTriangles=stats.triangles-triangles
    this.lastMirror=g.photo?null:this.count
    this.mirrorX=origin[0];this.mirrorZ=origin[1]
    u.mirrorOn.value=1
  }
  draw(g,dt){
    if(this.lastQ!==this.settings.quality)this.resize()
    const q=this.sceneQuality(g)
    if(q!==this.quality)this.applyQuality(q)
    this.count++;this.gl.info.reset()
    const room=this.sync(g,dt)
    this.stairShade.sync(room,this.interiors,this.origin,q)
    this.camera(g,dt)
    const glass=viewerCamera(this,g,doorInView)
    if(!glass)return this.drawScene(g,dt,q,room)
    try{this.drawScene(g,dt,q,room)}
    finally{restoreCamera(this,glass)}
  }
  drawScene(g,dt,q,room){
    const {gl,cam,uniforms:u}=this
    if(this.friend)clearSight(this,g,this.friend,g.partner?.ride||g.partner?.board)
    if(this.teamRig)clearSight(this,g,this.teamRig)
    this.underwater?.update(this,g)
    this.bowSpray?.update(this,g)
    this.crowd.sync(this,g)
    this.eyeView.sync(this,g,dt)
    if(this.lensPower<0)this.player.root.visible=false
    this.cockpit.sync(this,g)
    this.gear.sync(this,g)
    this.props.update(this,g)
    this.plumes.update(this,g)
    this.impact.update(this,g)
    this.atmosphere(g)
    this.traces.draw(this,g)
    this.roadEffects.draw(this,g)
    this.scene.updateMatrixWorld()
    if(g.photo&&g.torch&&g.photo.game.aim)u.lampAxis.value.fromArray(g.photo.game.aim.axis)
    this.sunTriangles=this.roomTriangles=0
    if(q>0&&u.directSun.value>.012){
      const anchor=this.pos(g.p,g.flight&&g.space.get(g.p)?g.space.height(g.p):g.y)
      const l=this.lightCam
      placeSun(l,anchor,this.origin,u.sun.value,this.depth.width)
      u.lightMatrix.value.multiplyMatrices(l.projectionMatrix,l.matrixWorldInverse)
      gl.setRenderTarget(this.depth)
      this.scene.overrideMaterial=this.depthMat
      const before=gl.info.render.triangles
      try{this.crowd.drawSecondary(this,l,g.photo)}
      finally{this.scene.overrideMaterial=null}
      this.sunTriangles=gl.info.render.triangles-before
      u.shadowDepth.value=this.depth.depthTexture
    }
    u.roomLamp.value.w=0
    // Preview only the diffuse return and partition mask from outside.
    // The depth target stays available for headlights until we enter.
    const lit=room||(!u.beams.value.w&&!u.burial?.value&&this.daylight?.entrance(g))
    const unit=unitAt(lit,g.p)
    let primary
    if(lit?.center&&lit.fittings&&(unit?poweredFloor(g,lit.id)&&!g.unlit?.[unit.unit]:!switchedOff(g,lit))){
      const l=this.roomLight,b=lit.box
      // A subdivided flat's living-room rose is often off-centre.
      // Place the origin just below the emitting face of the fitting.
      const ceiling=lit.stairs?.ceiling||2.92
      const h=unit?ceiling-.219:lit.primary?lit.primary.h-.103:2.33
      primary=unit?.living||unit?.p||lit.primary?.p||lit.center
      this.pos(primary,lit.y+h,l.position)
      l.userData.roomFloor=lit.y
      u.roomSpan.value.set(lit.y,ceiling,room?1:this.daylight.approachLight,room&&q>0?1:0)
      u.roomLamp.value.set(l.position.x,l.position.y,l.position.z,lit.finish?.cold?2:1)
      u.roomExtent.value.set(b[0]-this.origin[0],b[1]-this.origin[1],b[2]-this.origin[0],b[3]-this.origin[1])
      if(room&&q>0){
        l.updateMatrixWorld()
        u.roomMatrix.value.multiplyMatrices(l.projectionMatrix,l.matrixWorldInverse)
        const before=gl.info.render.triangles
        this.drawLocalDepth(l)
        this.roomTriangles=gl.info.render.triangles-before
        u.roomDepth.value=this.roomDepth.depthTexture
      }
    }
    this.daylight?.sync(room,g,this.origin,u.burial?.value>0,this.lamps.slots,primary)
    // No cabin and interior light cast at the same time. Reuse the
    // local shadow map for headlamps without adding a depth target.
    if(q>0&&u.beams.value.w>0&&!u.roomLamp.value.w){
      const l=this.beamCam
      placeBeamCamera(l,u)
      u.roomMatrix.value.multiplyMatrices(l.projectionMatrix,l.matrixWorldInverse)
      this.drawLocalDepth(l)
      u.roomDepth.value=this.roomDepth.depthTexture
    }
    u.reveal.value.z=u.inWater.value=0
    this.drawMirror(g,dt)
    this.eyeView.hideBody(this)
    this.cockpit.sit(this,g)
    // Reuse the same reduced-resolution silhouette and depth for crowd
    // visibility and refraction at the waterline. Opaque terrain never
    // reveals the hero. Photo mode retains only the water refraction.
    const mask=g.photo?0:this.pressure
    const water=g.immersion>.008&&q>0
    if((water||mask>.015)&&this.player.root.visible&&!g.dead){
      const layers=cam.layers.mask
      cam.layers.set(3)
      gl.setRenderTarget(this.bodyPass);gl.render(this.scene,cam)
      cam.layers.mask=layers
      u.actorDepth.value=this.bodyPass.depthTexture
      u.actorColor.value=this.bodyPass.texture
      u.reveal.value.z=mask
      u.inWater.value=water?1:0
    }
    this.crowd.colourPass()
    gl.setRenderTarget(this.frame)
    if(g.placement?.plan?.p&&!g.photo){
      const preview=this.campPreview??=new CampPreview(this.scene,(plan,look,mark)=>{
        const sample=placedModel(this,plan,look)
        if(mark)syncCargo(sample,mark,data=>new THREE.Mesh(geometry(data),this.mat))
        return sample
      })
      const plan=g.placement.plan
      const look=plan.kit==='coldFire'?'ash':plan.from&&campAppearance(g,plan.from)
      preview.show(this,plan,look,cargoMark(g,plan.from))
      try{gl.render(this.scene,cam)}finally{preview.hide()}
    }else gl.render(this.scene,cam)
    this.eyeView.draw(gl)
    gl.setRenderTarget(null);gl.render(this.effect,this.ortho)
  }
}
