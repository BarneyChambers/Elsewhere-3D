// Each tile shares one canvas for addresses, wayfinding and business signs.
// Plan 48px rows in the worker. The renderer allocates only the occupied rows.
export const signWidth=1536,signHeight=48,maxRows=Math.floor(2048/signHeight)

export class LabelAtlas{
  constructor(entries){
    this.entries=entries
    this.lookup=new Map()
    this.used=[]
    this.late=[]
    this.omitted=this.criticalOmitted=0
  }
  // Keep the final four rows available until the route signs arrive.
  // Remaining capacity goes back to ordinary signs before baking the tile.
  submit(text,c,aspect,style,critical,paint){
    if(!critical&&this.used.length>=maxRows-4){
      this.late.push([text,c,aspect,style,paint])
      return true
    }
    const cell=this.place(text,c,aspect,style,critical)
    if(cell){paint(cell);return true}
  }
  finish(){
    for(const [text,c,aspect,style,paint] of this.late){
      const cell=this.place(text,c,aspect,style)
      if(cell)paint(cell)
    }
    this.late.length=0
  }
  place(text,c,aspect,style,critical=false){
    const key=JSON.stringify([text,c,Math.round(aspect*100),style])
    const found=this.lookup.get(key)
    if(found)return found
    // Pack in multiples of 48 pixels. A small enamel house number uses
    // the space of two units and a long storefront can still use eight.
    const span=signHeight*Math.min(8,Math.max(2,Math.ceil(aspect*1.22)))
    let row=this.used.findIndex(x=>x+span<=signWidth)
    if(row===-1){
      if(this.used.length===maxRows){
        this.omitted++
        if(critical)this.criticalOmitted++
        return
      }
      row=this.used.length
      this.used.push(0)
    }
    const x=this.used[row],y=row*signHeight
    this.used[row]+=span
    const label={text:String(text),c,aspect,style,x,y,span}
    this.entries.push(label)
    this.lookup.set(key,label)
    return label
  }
}
