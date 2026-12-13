// Sheet rectangles are source pixels. Anchors use the untrimmed character canvas.
// Local pivots are fractions of the trimmed rectangle.
export const slots = Object.freeze([
  'tail','body','earL','earR','eyeL','eyeR','pawL','pawR'
])
const pair = (p, max=Infinity) => Array.isArray(p) && p.length===2 &&
  p.every(v=>Number.isFinite(v)&&v>=0&&v<=max)

// A skin must replace the entire flattened image, never draw over baked-in limbs.
export function bindParts({version,size,sheets,parts,placeholder}={}, images={}) {
  if(placeholder || version!==1 || !pair(size) || Math.min(...size)<=0 || !parts || !sheets)
    return null
  const layers=[]
  for(const name of slots) {
    const part=parts[name]
    if(!part || !pair(part.pivot,1) || !pair(part.anchor,1) ||
      !Array.isArray(part.rect) || part.rect.length!==4 || !part.rect.every(Number.isInteger))
      return null
    const {sheet,rect,pivot,anchor}=part
    const image=images[sheet], dims=sheets[sheet]
    const [x,y,w,h]=rect
    if(!image || !pair(dims) || (image.naturalWidth??image.width)!==dims[0] ||
      (image.naturalHeight??image.height)!==dims[1] ||
      x<0 || y<0 || w<=0 || h<=0 || x+w>dims[0] || y+h>dims[1]) return null
    layers.push({name,image,rect:[...rect],px:pivot[0]*w,py:pivot[1]*h,
      ax:anchor[0]*size[0],ay:anchor[1]*size[1]})
  }
  return {layers,width:size[0],height:size[1]}
}

export function drawParts(ctx,skin,box,pose,fallback) {
  if(!skin) {fallback(ctx,box,pose);return false}
  const {width,height}=skin, {x,y,w,h}=box, b=pose.body
  ctx.save()
  try {
    ctx.translate(x+w*(.5+b.x),y+h*(1+b.y))
    ctx.scale(b.sx*w/width,b.sy*h/height)
    ctx.translate(-width/2,-height)
    for(const {name,image,rect,px,py,ax,ay} of skin.layers) {
      const [sx,sy,sw,sh]=rect
      const eye=name.startsWith('eye'), ear=name.startsWith('ear')
      const left=name.endsWith('L')
      const paw=name.startsWith('paw') && (left ? -1 : 1)===pose.paw.side
      const reach=paw?pose.paw.reach:0
      ctx.save()
      try {
        ctx.translate(ax+((eye||ear)?b.sway*width*.022:0),ay-reach*height*.11)
        if(name==='tail')ctx.rotate(pose.tail)
        if(ear)ctx.rotate(left?pose.ears.left:pose.ears.right)
        if(paw)ctx.rotate((left?-1:1)*reach*.38)
        if(eye) {
          ctx.scale(1,Math.max(.06,1-pose.eyes.closed))
          if(pose.eyes.contrast>1 && 'filter' in ctx)ctx.filter='contrast('+pose.eyes.contrast+')'
        }
        ctx.drawImage(image,sx,sy,sw,sh,-px,-py,sw,sh)
        if(eye && pose.eyes.shine>0) {
          ctx.fillStyle='#fff9e7'
          ctx.beginPath()
          ctx.arc(.37*sw-px,.34*sh-py,Math.min(sw,sh)*pose.eyes.shine/2,0,Math.PI*2)
          ctx.fill()
        }
      } finally {ctx.restore()}
    }
  } finally {ctx.restore()}
  return true
}
