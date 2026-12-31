// 在等比缩小的原始帧上找球，输入和输出均使用图像像素。
// 跟踪用的画布不包含骨骼、计数器或我们绘制的球圈。
export class BallTracker {
  constructor(color='auto') {
    this.color=color
    this.reset()
  }
  reset() {
    this.previous=null
    this.last=null
    this.vx=this.vy=0
  }
  detect(frame,body,ms) {
    const {width:w,height:h,data}=frame, n=w*h
    if (!this.classes || this.w!==w || this.h!==h) {
      this.reset()
      this.w=w; this.h=h
      this.classes=new Uint8Array(n)
      this.queue=new Int32Array(n)
    }
    const mask=this.classes, queue=this.queue
    const prev=this.previous
    this.previous=data
    if(!body) { this.last=null; return null }
    const L=body.scale
    const mode=this.color
    // 黄色球面、白色球面和彩色拼块分别成团，避免把人和球粘在一起。
    for(let i=0,j=0;i<n;i++,j+=4) {
      const r=data[j],g=data[j+1],b=data[j+2]
      let c=0
      if (r>110 && g>80 && g>r*.59 && g<r*1.04 && b<g*.61 && r-b>68) c=1
      else if (r>155 && g>155 && b>150 && Math.max(r,g,b)-Math.min(r,g,b)<48) c=2
      else if ((r>113 && g<r*.60 && b<r*.72) || (b>112 && b>r*1.63 && b>g*1.26)) c=3
      mask[i]=(mode==='auto' || (mode==='yellow' && c===1) ||
               (mode==='white' && c===2) || (mode==='color' && c===3))?c:0
    }
    const age=this.last?ms-this.last.ms:Infinity
    const recent=age<260?this.last:null
    const minPixels=Math.max(9,L*L*.009)
    let top=null, best=0
    for(let i=0;i<n;i++){
      const c=mask[i]
      if(!c) continue
      let left=w,right=0,up=h,down=0,changed=0,end=1,bright=0
      queue[0]=i
      mask[i]=0
      for(let k=0;k<end;k++){
        const idx=queue[k], y=(idx/w)|0, x=idx-y*w, j=idx*4
        if(c===1 && data[j+1]-data[j+2]>90) bright++
        if(x<left) left=x
        if(x>right) right=x
        if(y<up) up=y
        if(y>down) down=y
        if(prev && (Math.abs(data[j]-prev[j])+Math.abs(data[j+1]-prev[j+1])+
          Math.abs(data[j+2]-prev[j+2])>66)) changed++
        // 八邻域连通分量
        for(let ny=Math.max(y-1,0);ny<=Math.min(y+1,h-1);ny++){
          const stop=ny*w+Math.min(w-1,x+1)
          for(let p=ny*w+Math.max(x-1,0);p<=stop;p++){
            if(mask[p]===c){mask[p]=0;queue[end++]=p}
          }
        }
      }
      if(end<minPixels) continue
      const width=right-left+1,height=down-up+1
      const major=Math.max(width,height),minor=Math.min(width,height)
      const shape=minor/major,fill=end/(width*height)
      if(major>L*.97 || minor<L*.10 || shape<.37 || fill<.23) continue
      const x=(left+right)/2,y=(up+down)/2
      const r=(width+height)*.25
      const size=r/L
      if(size<.075 || size>.42) continue
      const speed=changed/end
      const delta=recent?Math.hypot(x-recent.x,y-recent.y)/L:0
      if(recent && delta>.72+age*.021 && (c!==1 || (recent.color===1 && recent.moving))) continue
      if(recent && recent.color!==c && (recent.color===1 || (c!==1 && delta>.56))) continue
      // 非黄色模式要排除白墙、衣服、鞋和大面积背景。
      if(c!==1) {
        if((!recent || delta>.35) && speed<.22) continue
        if(shape<.51 || fill<.34 || size<.10) continue
        if(body.inTorso(x,y) && (!recent || delta>.55)) continue
      }
      if(c===1 && (speed<.06 && prev && !recent || bright<3 && mode==='auto' && !recent)) continue
      if(recent && delta<.13 && !recent.moving && speed<.05 && ms-recent.since>165) continue
      let score=shape+Math.min(fill,.82)+speed*1.25-Math.abs(size-.205)*5
      if(c===1) score+=1.8+bright/end*2
      if(recent) {
        const prediction=Math.hypot(x-recent.x-this.vx*age,y-recent.y-this.vy*age)/L
        score+=.85*Math.max(0,1-prediction)+(recent.color===c ? .65 : 0)
        score-=Math.min(delta,.9)*.45
      }
      if(score>best) {
        best=score
        top={x,y,r,color:c,ms,moving:recent && delta>.13,since:recent && delta<.13?recent.since:ms}
      }
    }
    if(!top) return null
    this.vx=recent && age>0?(top.x-recent.x)/age:0
    this.vy=recent && age>0?(top.y-recent.y)/age:0
    this.last=top
    return top
  }
}

export function markBall(ctx,points,ball) {
  if(!ball) return
  const thickness=Math.max(2,ctx.canvas.height/220)
  ctx.save()
  ctx.lineCap='round'
  ctx.strokeStyle='#ffe85b'
  ctx.lineWidth=thickness
  for(let i=1;i<points.length;i++){
    const a=points[i-1], b=points[i]
    ctx.globalAlpha=.7*i/points.length
    ctx.beginPath()
    ctx.moveTo(a.x,a.y)
    ctx.lineTo(b.x,b.y)
    ctx.stroke()
  }
  ctx.globalAlpha=1
  ctx.beginPath()
  ctx.arc(ball.x,ball.y,ball.r+thickness*1.7,0,Math.PI*2)
  ctx.strokeStyle='#13263f'
  ctx.lineWidth=thickness*1.9
  ctx.stroke()
  ctx.strokeStyle='#fff35d'
  ctx.lineWidth=thickness
  ctx.stroke()
  ctx.restore()
}
