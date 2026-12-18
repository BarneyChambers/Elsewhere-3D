// The book uses the same full-resolution 2D canvas resampling on and off the
// main thread. Return each finished layer as soon as it is ready.
self.onmessage=async({data:{size,sheets,filter}})=>{
  try{
    const c=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true})
    c.imageSmoothingQuality=filter
    c.setTransform(1,0,0,-1,0,size)
    for(const [name,blob] of sheets){
      const bitmap=await createImageBitmap(blob)
      try{
        c.clearRect(0,0,size,size)
        c.drawImage(bitmap,0,0,size,size)
      }finally{bitmap.close()}
      const {data}=c.getImageData(0,0,size,size)
      self.postMessage({name,data},[data.buffer])
    }
    self.postMessage({done:true})
  }catch(e){self.postMessage({error:e.message||'Failed to draw texture'})}
}
