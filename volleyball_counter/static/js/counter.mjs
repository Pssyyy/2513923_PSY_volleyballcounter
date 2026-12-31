// 屏幕坐标向下为正。长度按肩髋距离 L 归一化，时间单位为毫秒。
export const defaults = {
  minPeriod:270, maxPeriod:3000, lost:320, held:350, window:230,
  minTurn:.23, separation:.58, minFlight:.43
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

function segment(p,a,b) {
  const dx=b.x-a.x,dy=b.y-a.y
  // 允许腕端延伸至掌根，兼容手腕关键点被球遮挡时的偏移。
  const u=Math.min(1.33,Math.max(.12,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy+1e-6)))
  return Math.hypot(p.x-a.x-u*dx,p.y-a.y-u*dy)
}

export function player(poses,w,h) {
  if(poses.length!==1) return null
  const p=poses[0].map(v=>v && ({x:v.x*w,y:v.y*h,vis:v.visibility??1}))
  const seen=(i,cut=.33)=>p[i] && p[i].vis>=cut && p[i].x>=0 && p[i].x<=w && p[i].y>=0 && p[i].y<=h
  const sides=[0,1].filter(j=>seen(11+j) && seen(23+j,.25))
  if(!sides.length) return null
  const mid=i=>({x:sides.reduce((s,j)=>s+p[i+j].x,0)/sides.length,
                 y:sides.reduce((s,j)=>s+p[i+j].y,0)/sides.length})
  const shoulder=mid(11),hip=mid(23)
  const scale=distance(shoulder,hip)
  if(scale<h*.052 || scale>h*.72) return null
  const arms=[]
  for(const j of [0,1]){
    if(seen(13+j,.27) && seen(15+j,.24)){
      const a=p[13+j],b=p[15+j]
      if(distance(a,b)<1.23*scale) arms.push([a,b])
    }
  }
  const feet=[27,28,29,30,31,32].filter(i=>seen(i,.35)).map(i=>p[i].y)
  const floor=feet.length?Math.max(...feet):Math.min(h,hip.y+scale*1.62)
  const inTorso=(x,y)=>y>shoulder.y-.35*scale && y<hip.y+.17*scale &&
    Math.abs(x-(hip.x+shoulder.x)/2)<.31*scale
  return {scale,shoulder,hip,arms,floor,inTorso}
}

export function armGap(ball,body) {
  return Math.min(...body.arms.map(pair=>segment(ball,...pair)))/body.scale
}

export class Counter {
  constructor(options={}) {
    this.cfg={...defaults,...options}
    this.count=0
    this.reset()
  }
  reset(message='等待球和前臂入镜') {
    this.points=[]
    this.phase='WAIT'
    this.departedAt=null
    this.lastHit=null
    this.lastBall=null
    this.nearSince=null
    this.hint=message
    this.flash=0
  }
  reject(message) {this.reset(message)}
  update(body,ball,ms) {
    const c=this.cfg
    if(this.lastBall && ms<=this.lastBall.ms) return
    if(this.lastBall && ms-this.lastBall.ms>c.lost) this.reset()
    if(!body || !ball) {
      this.hint=!body?'请让上身和一侧前臂入镜':'正在找球，请让球路完整入镜'
      return
    }
    const L=body.scale
    if(this.lastHit && ms-this.lastHit.ms>c.maxPeriod) this.reset()
    if(ball.y+ball.r>=body.floor-.055*L || ball.y>body.hip.y+1.14*L) {
      this.reset('球已落低，重新起球后继续')
      return
    }
    const gap=armGap(ball,body)
    const point={...ball,ms,gap,L,body}
    if(this.lastBall){
      const jump=distance(point,this.lastBall)/L
      if(jump>.7+.021*(ms-this.lastBall.ms)) this.reset()
      else if(this.lastBall.color!==ball.color && jump>.6) this.reset()
    }
    this.lastBall=point
    this.points.push(point)
    while(this.points[0].ms<ms-c.window*2) this.points.shift()
    if(gap<.43) {
      if(this.nearSince===null) this.nearSince=ms
      if(ms-this.nearSince>c.held) {
        this.reset('持球中，等待重新起球')
        return
      }
    } else this.nearSince=null

    // 上一次触臂之后，球必须真正离开前臂，不能靠手臂在球下移动刷次数。
    this.checkFlight(point)

    // 在短窗口内寻找折返点，分别检查折返前后的实测球位。
    // 自垫以竖直反向为主，对墙则允许水平转向，墙边折返不在前臂附近。
    const hit=this.findHit(point)
    if(hit) {
      const valid=this.phase==='FLIGHT' && this.departedAt<hit.ms && hit.ms-this.lastHit.ms>=c.minPeriod
      if(valid) {
        this.count++
        this.flash=ms+240
      }
      this.lastHit=hit
      this.phase='HIT'
      this.departedAt=null
      this.nearSince=null
      this.points=this.points.filter(p=>p.ms>=hit.ms)
      this.checkFlight(point)
    }
    this.hint=ms<this.flash?'完成一轮 +1':
      !body.arms.length?'球已找到，请露出一侧前臂':
      this.phase==='FLIGHT'?'球在空中，等待回到前臂':
      this.phase==='HIT'?'已触臂，等待球离开':'已找到球，等待首次触臂'
  }
  checkFlight(point) {
    if(this.phase!=='HIT' || !Number.isFinite(point.gap) ||
       point.gap<this.cfg.separation || point.color!==this.lastHit.color) return
    if(distance(this.lastHit,point)>=point.L*this.cfg.minFlight){
      this.departedAt=point.ms
      this.phase='FLIGHT'
    }
  }
  findHit(end) {
    const {window,minTurn,minPeriod}=this.cfg
    if(this.points.length<3) return null
    for(let i=this.points.length-2;i>0;i--){
      const v=this.points[i],L=v.L
      if(end.ms-v.ms>window) break
      if(this.lastHit && v.ms-this.lastHit.ms<minPeriod) continue
      const dx=(end.x-v.x)/L,dy=(end.y-v.y)/L
      const out=Math.hypot(dx,dy)
      if(out<minTurn || dy>.13) continue
      // 姿态网络对快速动作有滞后，允许相邻帧中可见的前臂验证同一落点。
      let gap=v.gap
      for(let j=i+1;j<this.points.length && this.points[j].ms-v.ms<=115;j++)
        gap=Math.min(gap,armGap(v,this.points[j].body))
      const speed=out/Math.max(.02,(end.ms-v.ms)/1000)
      const margin=Math.min(.72,.29+v.r/L*1.35+Math.min(.15,speed*.022))
      if(gap>margin || v.y>v.body.floor-.36*L) continue
      for(let j=i-1;j>=0;j--){
        const a=this.points[j]
        if(v.ms-a.ms>window) break
        const ax=(a.x-v.x)/L,ay=(a.y-v.y)/L
        const incoming=Math.hypot(ax,ay)
        if(incoming<minTurn || ay>.13) continue
        const vertical=ay<-.20 && dy<-.20
        const horizontal=ax*dx>.083 && Math.abs(dx)>.22 && Math.abs(ax)>.22
        const turns=(ax*dx+ay*dy)>.12*incoming*out
        if(!(vertical || horizontal) || !turns) continue
        if(v.color!==a.color || v.color!==end.color) continue
        if(Math.max(a.gap,end.gap)<.46) continue
        // 必须是局部极值，避免在接近过程或远离过程中提前认定接触。
        const mid=this.points.slice(j+1)
        if(horizontal && mid.some(m=>(m.x-v.x)*Math.sign(dx)<-.095*L)) continue
        if(!horizontal && mid.some(m=>m.y>v.y+.09*L)) continue
        return v
      }
    }
    return null
  }
}
