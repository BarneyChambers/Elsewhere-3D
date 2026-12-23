import {clamp,dist} from './geo.js'

// Houses use the signed slope bytes left empty on vertical surfaces.
// A negative fourth byte marks a local window grid. Keep the original
// wall colour and material, including the foundation's darker lower edge.
export const windowStyles={
  panel:1,stone:2,timber:3,loggia:4,landing:5,balcony:6,
  hillside:7,courtyard:8,compound:9,perimeter:10
}

// Integer bays and eighths of a floor on low buildings, quarter floors
// on taller blocks. The negative foundation coordinate puts row zero
// on the actual parcel datum instead of the buried bottom of the mesh.
// On the two front corners, signed columns store the wall width as
// well as x. The high bit of the floor count reserves a driveway.
export function windowCode(style,seed,levels,x,y,front=0){
  const step=levels<16?8:levels<32?4:2
  const row=clamp(Math.round(y*(y<0?24:step)),-127,127)
  const col=front&&!x?-Math.abs(front):x
  const count=front?-levels-(front<0?64:0):levels
  return (col&255)|((row&255)<<8)|((count&255)<<16)|(-(style*8+(seed&7))<<24)
}
export function applyWindows(slope,windows){
  for(let i=0;i<windows.length;i+=2){
    const k=windows[i]*4,code=windows[i+1]
    slope[k]=code
    slope[k+1]=code>>8
    slope[k+2]=code>>16
    slope[k+3]=code>>24
  }
}

// Share the integer grid across corners. Duplicate the first pair only
// when the closing wall needs a different coordinate to fit its bays.
export function wallGrid(ring){
  const n=ring.length,row=[0]
  let x=0
  for(let i=0;i<n;i++){
    const len=dist(ring[i],ring[(i+1)%n])
    const cols=len<1.16?0:clamp(Math.floor(len/2.7),1,28)
    const forward=i<n*.5&&x+cols<128||x-cols< -127
    x+=forward?cols:-cols
    row.push(x)
  }
  // A reversed run of b bays reduces the difference by 2b. Try one
  // or two returns, leaving the signed entrance width on wall zero.
  // A balanced ring of nine sides spans at most 4 x 28 signed bays.
  if(x&&n<=9&&!(x&1)){
    for(let i=2;i<=n;i++){
      const first=row[i]-row[i-1]
      for(let j=i;j<=n;j++){
        const second=j===i?0:row[j]-row[j-1]
        if(2*(first+second)!==x)continue
        for(let k=i;k<j;k++)row[k]-=2*first
        for(let k=j;k<n;k++)row[k]-=x
        row.pop()
        return row
      }
    }
  }
  if(!x)row.pop()
  return row
}

// Decode only window vertices. Tree billboards and the terrain keep the
// same signed-byte attribute, interpreted as crown range or ground slope.
export const windowVertex=`
  if((k==2.||k==6.||k==7.)&&slope.w<0.){
    hillside=round(slope*127.);
    if(hillside.z<0.){
      treeUV.x=abs(hillside.x);
      treeUV.y=1.;
      treeUV.w=step(64.,-hillside.z);
      hillside.x=max(0.,hillside.x);
      hillside.z=-hillside.z-treeUV.w*64.;
    }
    hillside.y/=hillside.y<0.?24.:hillside.z<16.?8.:hillside.z<32.?4.:2.;
  }
`

// The shader works in bays and storeys. Widen the filter as the openings
// shrink below a pixel, then let the fine bars and panel seams disappear.
export const windowDistance=`
     vec2 bay=hillside.xy;
     float code=round(-hillside.w);
     int style=int(floor(code*.125));
     bool panel=style==${windowStyles.panel};
     bool wood=style==${windowStyles.timber};
     bool classical=style==${windowStyles.perimeter};
     bool stone=style==${windowStyles.stone}||classical;
     bool stair=style==${windowStyles.landing};
     bool openRail=style==${windowStyles.balcony};
     bool gallery=style==${windowStyles.loggia}||openRail;
     bool hill=style==${windowStyles.hillside};
     bool court=style==${windowStyles.courtyard};
     bool compound=style==${windowStyles.compound};
     vec2 span=min(vec2(.29),max(vec2(.008),fwidth(bay)*.48));
     vec2 at=fract(bay);
     vec2 edge=abs(at-vec2(.5,gallery?.597:compound?.535:hill||court?.52:.526));
     if(hill)edge.y+=smoothstep(.49,.79,at.y)*min(.17,1.82*edge.x*edge.x);
     vec2 extent=gallery?vec2(.464,.318):stair?vec2(.347,.277):wood?vec2(.249,.241):
       stone?vec2(.236,.273):hill||court?vec2(.25,.27):compound?vec2(.31,.265):vec2(.271,.263);
     float fine=1.-smoothstep(410.,998.,range);
     float salt=mod(code,8.);
     float seed=hash2(floor(bay)+vec2(salt*13.,hillside.z));
     vec2 pane=1.-smoothstep(extent-span,extent+span,edge);
     float visible=smoothstep(-.035,.173,bay.y);
     // Only the street wall has two marked ends. Leave the centre
     // clear for its door. At mapped drives keep both possible shutter
     // positions unlit without attempting a second indoor stairs plan.
     float occupied=1.;
     if(treeUV.y>.999&&bay.y<1.){
       float mid=abs(bay.x-treeUV.x*.5);
       float portal=1.-smoothstep(.21,.29+span.x,mid);
       float drive=treeUV.w*step(treeUV.x*.5-1.53,mid);
       occupied=1.-drive;
       visible*=(1.-portal)*(1.-drive*.83);
       base*=1.-(.5*portal+.21*drive)*smoothstep(-.12,.05,bay.y)*(1.-smoothstep(.65,.75,bay.y));
     }
     float window=pane.x*pane.y*visible;
     vec2 trim=1.-smoothstep(extent+.052-span,extent+.052+span,edge);
     float surround=(trim.x*trim.y-pane.x*pane.y)*visible;
     float sill=1.-smoothstep(.016,.105+span.y,abs(at.y-.223));
     float joint=max(smoothstep(.458,.5,edge.x),smoothstep(.444,.5,abs(at.y-.5)));
     float belt=1.-smoothstep(.045,.123+span.y,hillside.z-bay.y);
     float reveal=hill||wood?.84:stone||compound?.629:gallery||court?.746:.283;
     float detail=(.122+.878*fine)*visible;
     vec3 frame=wood||hill?vec3(.942,.901,.781):stone?vec3(.878,.802,.656):
       court?vec3(.337,.217,.143):vec3(.843,.825,.766);
     if(hill||court){
       float band=1.-smoothstep(.055,.12+span.y,min(at.y,1.-at.y));
       base=mix(base,frame,detail*(.33*band+.31*sill));
     }
     if(compound)base*=1.-detail*(.23*sill+.17*belt);
     if(panel)base*=1.-joint*detail*.389;
     // Extend the street mesh's granite plinth, pale pilasters and double
     // cornice into the signed bay grid. Fade the mouldings before they
     // are narrower than a pixel. The window and door masks stay intact.
     if(classical){
       frame=vec3(.958,.915,.821);
       float granite=1.-smoothstep(.136,.221+span.y,bay.y);
       base=mix(base,vec3(.338,.317,.298),granite*.69);
       float ledge=min(abs(bay.y-1.),abs(hillside.z-1.-bay.y));
       float rim=1.-smoothstep(.009,.044+span.y,ledge);
       float pier=0.;
       if(treeUV.y>.999&&treeUV.x>=4.){
         float post=abs(min(bay.x,treeUV.x-bay.x)-1.);
         pier=(1.-smoothstep(.026,.07+span.x,post))*smoothstep(.94,1.12,bay.y);
       }
       float frieze=1.-smoothstep(.017,.083+span.y,abs(at.y-.843));
       float head=frieze*(1.-smoothstep(.226,.327+span.x,edge.x));
       base=mix(base,frame,detail*min(.89,max(head*.83,max(pier*.91,max(.76*rim,.91*belt)))));
       base*=1.-.22*detail*rim*step(at.y,.5);
     }else if(stone||wood)base=mix(base,frame,detail*(.53*belt+.32*sill));
     if(gallery||stair){
       float dark=openRail?.682:.466;
       base=mix(base,vec3(.178,.231,.241),dark*window);
       base=mix(base,frame,(.274+.32*seed)*sill*detail);
     }
     float muntin=(1.-smoothstep(.008,.045+span.x,edge.x))*fine;
     if(gallery&&!openRail)muntin=max(muntin,(1.-smoothstep(.017,.051+span.x,abs(edge.x-.288)))*fine);
     float frameMix=min(.93,surround*reveal*(.46+.54*fine)+muntin*window*.323);
     base=mix(base,frame,frameMix);
     vec3 sky=vec3(.186,.269,.319)*(.68+.52*seed);
     base=mix(base,sky,window*(.74-.33*muntin));
     base*=.68+.32*smoothstep(-.08,.326,bay.y);
     float lit=step(stair?.48:gallery?.769:wood?.79:.826,seed)*(1.-smoothstep(.1,.721,day));
     vec3 glow=mix(vec3(1.,.578,.244),vec3(.676,.814,.897),step(.942,seed));
     mirror+=glow*lit*window*occupied*(.52+.42*seed)*(1.-.44*muntin);
     // A lit room also catches its projecting pale stone reveal.
     if(classical)mirror+=glow*(lit*occupied*detail*surround*.169);
`
