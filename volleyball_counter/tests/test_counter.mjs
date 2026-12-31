import test from 'node:test'
import assert from 'node:assert/strict'
import {Counter,player} from '../static/js/counter.mjs'
import {BallTracker} from '../static/js/ball.mjs'

// 320×360，躯干长 80 像素。远侧肢体在侧机位下完全不可见。
function fixture(side=false){
  const p=[]
  for(const j of [0,1]){
    const put=(i,x,y)=>p[i+j]={x:x/320,y:y/360,visibility:side&&j===1?.05:.98}
    const d=side?1:(j===0?1:-1)
    put(11,160+34*d,118)
    put(13,160+28*d,184)
    put(15,160+3*d,184)
    put(23,160+34*d,198)
    put(27,160+35*d,324)
  }
  return [p]
}
function rig(side=false,fps=20){
  const c=new Counter(),body=player(fixture(side),320,360)
  let t=0
  const send=(x,y,b=body)=>{
    c.update(b,x===null?null:{x,y,r:14,color:1},t)
    t+=1000/fps
  }
  // 首拍落在 t=0.4s，其后每 0.8s 一拍，最后一拍后仍需见到反弹。
  const rally=(rounds,wall=side,dir=1)=>{
    const len=Math.round(.8*fps)
    for(let i=0;i<Math.ceil((rounds+1)*len);i++){
      const u=((i+len/2)%len)/len
      const f=4*u*(1-u)
      send(160+(wall?dir*112*Math.min(u,1-u)*2:0),170-(wall?32:105)*f)
    }
  }
  return {c,send,rally,body}
}

for(const fps of [10,15,20,30]) for(const side of [true,false]) {
  test((side?'侧面':'正面')+'，'+fps+' 帧每秒，连续 20 个往返',()=>{
    const {c,rally}=rig(side,fps)
    rally(20)
    assert.equal(c.count,20)
  })
}
test('左右侧反向墙路及侧面自垫',()=>{
  for(const wall of [true,false]){
    const {c,rally}=rig(true)
    rally(5,wall,-1)
    assert.equal(c.count,5)
  }
})
test('首拍起球不计数，球只回来没有再弹起也不计',()=>{
  const {c,rally,send}=rig()
  rally(0)
  assert.equal(c.count,0)
  for(let y=65;y<=170;y+=15) send(160,y)
  assert.equal(c.count,0)
})
test('落地后不续计，捡球和重新起球不计，新一轮再加一',()=>{
  const {c,rally,send}=rig()
  rally(2)
  for(let y=65;y<=320;y+=15) send(160,y)
  assert.equal(c.count,2)
  assert.equal(c.phase,'WAIT')
  for(let y=315;y>170;y-=15) send(160,y)
  for(let i=0;i<14;i++) send(160,170)
  assert.equal(c.count,2)
  rally(1)
  assert.equal(c.count,3)
})
test('持球、漏帧、暂停打断往返，动作次数保留',()=>{
  for(const reason of ['hold','lost','pause']){
    const {c,rally,send}=rig()
    rally(3)
    if(reason==='pause') c.reset()
    else for(let i=0;i<15;i++) send(reason==='hold'?160:null,170)
    rally(0)
    assert.equal(c.count,3)
  }
})
test('只有空挥不计，离开前臂的颠球或地面弹跳不计',()=>{
  const {c,send,body}=rig()
  for(let i=0;i<100;i++){
    body.arms[0][1].y=180+60*Math.sin(i*.4)
    send(null,0)
  }
  for(let i=0;i<100;i++)send(42,200+110*Math.cos(i*.41))
  assert.equal(c.count,0)
})
test('无人和多人场景不参与识别',()=>{
  assert.equal(player([],320,360),null)
  assert.equal(player([...fixture(),...fixture()],320,360),null)
})
test('真实像素输入，自动跟踪黄球、白球和蓝球',()=>{
  const {body}=rig()
  for(const rgb of [[255,199,9],[236,238,240],[30,73,211]]){
    const tracker=new BallTracker()
    const frame={width:320,height:360,data:new Uint8ClampedArray(320*360*4)}
    assert.equal(tracker.detect(frame,body,0),null)
    const data=frame.data.slice()
    for(let y=45;y<76;y++)for(let x=115;x<146;x++)
      if(Math.hypot(x-130,y-60)<15)data.set([...rgb,255],4*(y*320+x))
    const ball=tracker.detect({...frame,data},body,50)
    assert.equal(ball.x,130)
    assert.equal(ball.y,60)
  }
})

test('正面、侧面均可自垫或对墙，逐帧从像素跟踪到计数',()=>{
  for(const side of [false,true]) for(const wall of [false,true]){
    const {body,c}=rig(side)
    const tracker=new BallTracker()
    for(let i=0;i<80;i++){
      const u=((i+8)%16)/16
      const x0=160+(wall?112*Math.min(u,1-u)*2:0)
      const y0=Math.round(170-(wall?32:105)*4*u*(1-u))
      const data=new Uint8ClampedArray(320*360*4)
      for(let y=y0-14;y<=y0+14;y++)for(let x=x0-14;x<=x0+14;x++)
        if((x-x0)**2+(y-y0)**2<=196)data.set([250,211,24,255],4*(y*320+x))
      const ball=tracker.detect({width:320,height:360,data},body,i*50)
      c.update(body,ball,i*50)
    }
    assert.equal(c.count,4)
  }
})

test('抱住球上下摆动，球与前臂未分离时不累计',()=>{
  const {body,c,send}=rig()
  for(let i=0;i<100;i++){
    const y=148+48*Math.sin(i*.52)
    for(const arm of body.arms)for(const joint of arm)joint.y=y+14
    send(160,y)
  }
  assert.equal(c.count,0)
})
