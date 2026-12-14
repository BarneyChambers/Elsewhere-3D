// The sweep only belongs to an unattended run. A look during warm-up
// also takes control, and releasing the button never resumes the sweep.
export function takeCamera(run,dx,dy){
  if(run&&(dx||dy))run.manualLook=true
}

export function benchmarkCamera(g,run,elapsed){
  if(run.manualLook||elapsed<0)return
  g.camYaw=g.skyYaw+.39+Math.sin(elapsed*.78)*.33
  g.pitch=.235+Math.sin(elapsed*.35)*.064
}
