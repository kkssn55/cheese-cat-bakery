// Full-bleed background, contained 16:9 gameplay, no horizontal crop.
export function viewport(width,height,{left=0,right=0,top=0,bottom=0}={}) {
  const w=width-left-right,h=height-top-bottom
  if(![width,height,left,right,top,bottom].every(n=>Number.isFinite(n)&&n>=0)||w<=0||h<=0)
    throw RangeError('Invalid safe area')
  const scale=Math.min(w/1280,h/720)
  const x=left+(w-1280*scale)/2,y=top+(h-720*scale)/2
  return {x,y,scale,background:{x:0,y:0,width,height},
    project:(u,v)=>({x:x+scale*u,y:y+scale*v}),
    local(px,py) {
      const u=(px-x)/scale,v=(py-y)/scale
      return u>=-1e-8&&u<=1280+1e-8&&v>=-1e-8&&v<=720+1e-8?
        {x:Math.max(0,Math.min(1280,u)),y:Math.max(0,Math.min(720,v))}:null
    }}
}
