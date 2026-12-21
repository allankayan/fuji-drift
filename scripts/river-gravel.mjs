// node scripts/river-gravel.mjs (ImageMagick 7)
// Treat the darkest local troughs as the gaps between cobbles. Distance
// from a gap gives a convex crown even for a pebble of dark volcanic rock.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const file = 'assets/world/river-gravel'
const n = 1254
const pixels = execFileSync('magick', [file+'.webp','-colorspace','gray','-depth','8','gray:-'], { maxBuffer:n*n })
const light = Float32Array.from(pixels, p => p / 255)
const clamp = x => Math.min(1, Math.max(0, x))
const edge = i => Math.max(0, Math.min(n-1, i))
const at = (x,y) => edge(y)*n + edge(x)
function blur(field, radius) {
  const temp = new Float32Array(n*n)
  const out = new Float32Array(n*n)
  for (let j=0; j<n; j++) {
    let sum = 0
    for (let k=-radius; k<=radius; k++) sum += field[at(k,j)]
    for (let i=0; i<n; i++) {
      temp[j*n+i] = sum/(2*radius+1)
      sum += field[at(i+radius+1,j)] - field[at(i-radius,j)]
    }
  }
  for (let i=0; i<n; i++) {
    let sum = 0
    for (let k=-radius; k<=radius; k++) sum += temp[at(i,k)]
    for (let j=0; j<n; j++) {
      out[j*n+i] = sum/(2*radius+1)
      sum += temp[at(i,j+radius+1)] - temp[at(i,j-radius)]
    }
  }
  return out
}
const grain = blur(light,1), local = blur(light,9)
const dist = light.map((v,i) => .32*v+.68*grain[i] < Math.min(.255,local[i]-.092) ? 0 : 80)
// Chamfer distance, traversed once in each direction.
for (const d of [1,-1]) {
  for (let k=0; k<dist.length; k++) {
    const i = d===1 ? k : dist.length-1-k
    const x = i%n, y = Math.floor(i/n)
    dist[i] = Math.min(dist[i],1+dist[at(x-d,y)],1+dist[at(x,y-d)],
      1.414+dist[at(x-d,y-d)],1.414+dist[at(x+d,y-d)])
  }
}
const crown = blur(blur(dist.map(x=>1-Math.exp(-x/13)),2),1)
const height = crown.map((v,i) => 12*v+1.6*(grain[i]-local[i])+.68*(light[i]-grain[i]))
const result = Buffer.alloc(n*n*4)
for (let i=0; i<light.length; i++) {
  const x = i%n, y = Math.floor(i/n)
  const dx = (height[at(x-1,y)]-height[at(x+1,y)])*.5
  const dy = (height[at(x,y+1)]-height[at(x,y-1)])*.5
  const scale = .5/Math.hypot(1,dx,dy)
  const rough = .8-.27*crown[i]+.36*Math.abs(light[i]-grain[i])
  const ao = .51+.49*clamp(3.2*crown[i]+.9*(grain[i]-local[i]))
  const channels = [.5+scale*dx,.5+scale*dy,rough,ao]
  for (let k=0; k<4; k++) result[4*i+k] = Math.min(255,4*Math.round(64*clamp(channels[k])))
}
writeFileSync(file+'-surface.webp',execFileSync('magick',[
  '-size',n+'x'+n,'-depth','8','rgba:-','-define','webp:lossless=true','webp:-'
],{input:result,maxBuffer:result.length}))
