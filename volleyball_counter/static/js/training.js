import {Counter,player} from './counter.mjs'
import {BallTracker,markBall} from './ball.mjs'
import {camera,dark} from './camera.js'
import {sample,draw,loadPose} from './pose.js'

const $=id=>document.getElementById(id)
const video=document.querySelector('video'),canvas=$('overlay'),ctx=canvas.getContext('2d')
const bar=document.querySelector('progress')
let prefs,demo,done,model,stream,counter,runId=0,state='idle'
let elapsed,start,countdown,request,lastFrame,lastVideo,probeAt,dim,frameCount,fpsAt,stamp
const input=document.createElement('canvas')
const pixels=input.getContext('2d',{willReadFrequently:true})
let fileURL,tracker,trail,prevBody,bodyTime
function clearRally(){
  trail=[]
  prevBody=null
  bodyTime=-Infinity
  tracker.reset()
  counter.reset()
}
$('ballColor').onchange=()=>{
  tracker.color=$('ballColor').value
  try { localStorage.setItem('ball-color',tracker.color) } catch {}
  clearRally()
  $('hint').textContent='球色已更新，等待重新起球'
}

function stateTo(next,message='') {
  state=next
  $('toggle').disabled=['loading','delay'].includes(state)
  $('toggle').textContent={loading:'准备中',ready:'开始计数',delay:'倒计时',active:'暂停',paused:'继续训练',error:'重试'}[state]
  $('finish').textContent=stamp?'结束':'返回'
  $('cover').hidden=!['paused','delay','error'].includes(state)
  $('cover').textContent={paused:'已暂停',delay:prefs.delay,error:'无法预览'}[state]||''
  $('hint').textContent=message
  $('badge').textContent=demo?'模拟演示':({paused:'已暂停',active:'计数中'}[state]||(fileURL?'视频预览':'相机预览'))
  if(state!=='active') $('trackStatus').hidden=true
}
function time(now) {
  if(fileURL) return Math.max(0,video.currentTime*1000)
  return elapsed+(state==='active'?Math.max(0,now-start):0)
}
function refresh(ms) {
  $('timer').textContent=String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')
  $('amount').textContent=counter.count
  $('amount').classList.toggle('flash',counter.flash>ms)
  bar.value=counter.count
  $('progressText').textContent=(counter.count>=prefs.goal?'已达目标 · ':'')+'目标 '+prefs.goal+' 次'
}

function release() {
  ++runId
  cancelAnimationFrame(request)
  video.pause()
  stream?.getTracks().forEach(t=>{t.onended=null;t.onmute=null;t.stop()})
  stream=null
  if(video.srcObject) video.srcObject=null
}
export function closeTraining() {
  release()
  if(fileURL){
    video.onended=null
    video.onerror=video.onloadedmetadata=null
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(fileURL)
    fileURL=null
  }
  state='idle'
}

function pause(message='已暂停，继续时请重新做好准备') {
  if (state==='active') elapsed=time(performance.now())
  clearRally()
  release()
  stateTo('paused',message)
  refresh(elapsed)
}

async function prepare(resume=false) {
  release()
  const id=runId
  stateTo('loading',demo?'正在准备演示':fileURL?'正在读取本机视频…':'请允许使用摄像头')
  video.hidden=demo
  canvas.width=640
  canvas.height=480
  canvas.parentElement.classList.remove('mirror')
  try {
    if (fileURL) {
      if(video.src!==fileURL || video.error){
        video.preload='auto'
        video.autoplay=false
        video.muted=true
        video.playsInline=true
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>fail(),15000)
          function fail(){clearTimeout(timer);reject(Error('无法读取这段视频，请换用本机可播放的 MP4 文件。'))}
          video.onloadedmetadata=()=>{clearTimeout(timer);resolve()}
          video.onerror=fail
          video.src=fileURL
          video.load()
        })
        video.onerror=()=>{if(fileURL) pause('视频播放中断，请检查文件。')}
        video.onended=()=>{if(state==='active')finish()}
      }
    } else if (!demo) {
      const source=await camera(prefs.facing)
      if (id!==runId) return source.getTracks().forEach(t=>t.stop())
      stream=source
      const track=stream.getVideoTracks()[0]
      track.onended=()=>pause('摄像头已中断，请检查占用后继续')
      track.onmute=()=>{setTimeout(()=>{
        if(id===runId && track.muted) pause('摄像头已暂停，请重新连接')
      },1600)}
      video.muted=true
      video.playsInline=true
      video.srcObject=source
      await video.play()
      if(id!==runId) return
      const side=track.getSettings?.().facingMode||prefs.facing
      canvas.parentElement.classList.toggle('mirror',side==='user')
    }
    if(!demo) {
      if(id!==runId) return
      $('hint').textContent='正在加载本地姿态模型…'
      let deadline
      try {
        model=await Promise.race([
          loadPose(text=>{if(id===runId) $('hint').textContent=fileURL?text.replace('摄像头已打开','视频已打开'):text}),
          new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('模型加载超时')),90000)})
        ])
      } finally { clearTimeout(deadline) }
      if (id!==runId) return
    }
    lastFrame=probeAt=frameCount=0
    lastVideo=-1
    dim=false
    fpsAt=performance.now()
    stateTo('ready',demo?'模拟球路与姿态，点击开始计数':fileURL?'视频已就绪，点击开始计数':'请站到画面中央')
    if (resume) begin()
    request=requestAnimationFrame(loop)
  } catch(e) {
    if (id!==runId) return
    const info=stream?((e.message.startsWith('模型')?e.message:'识别程序加载失败')+'。请检查网络，再点重试。若仍失败，请用 Safari 或 Chrome 重新打开。'):e.message
    release()
    stateTo('error',info)
  }
}

function begin() {
  if(fileURL){
    const id=runId
    video.playbackRate=.8
    video.play().catch(()=>{if(id===runId)pause('请点继续播放视频')})
  }
  countdown=performance.now()+(fileURL?0:prefs.delay*1000)
  stateTo('delay','请就位，倒计时结束后开始计数')
}

function analyse(ms,now) {
  let poses,ball,body
  if(demo) {
    poses=[sample(ms)]
    body=player(poses,canvas.width,canvas.height)
    // 固定机位的模拟自垫。第一次反弹只建立起点。
    const u=((ms+450)%1000)/1000
    const wrist=poses[0][15]
    ball={x:canvas.width*.5,y:(wrist.y-.042-.305*4*u*(1-u))*canvas.height,r:21,color:1}
  } else {
    lastVideo=video.currentTime
    const shrink=Math.min(1,480/Math.max(video.videoWidth,video.videoHeight))
    const w=Math.round(video.videoWidth*shrink),h=Math.round(video.videoHeight*shrink)
    if(!w || !h) return
    if(input.width!==w||input.height!==h||canvas.width!==w||canvas.height!==h){
      input.width=canvas.width=w
      input.height=canvas.height=h
      clearRally()
    }
    pixels.drawImage(video,0,0,w,h)
    if(now-probeAt>600) {dim=dark(input);probeAt=now}
    poses=model.detectForVideo(input,performance.now()).landmarks
    body=player(poses,w,h)
    // 短暂丢失手腕可沿用上一帧的姿态，但绝不补造球的位置。
    if(body?.arms.length){prevBody=body;bodyTime=now}
    else if(poses.length<2 && now-bodyTime<125) body=prevBody
    ball=tracker.detect(pixels.getImageData(0,0,w,h),body,now)
  }
  ctx.clearRect(0,0,canvas.width,canvas.height)
  if(demo) draw(ctx,poses[0],true)
  if(prefs.bones) poses.forEach(p=>draw(ctx,p))
  if(ball) {
    if(demo) {
      ctx.fillStyle='#ffbd1d'
      ctx.beginPath()
      ctx.arc(ball.x,ball.y,ball.r,0,2*Math.PI)
      ctx.fill()
      ctx.strokeStyle='#2455a7'
      ctx.lineWidth=6
      ctx.beginPath()
      ctx.arc(ball.x-13,ball.y-11,20,-.3,1.4)
      ctx.stroke()
    }
    trail.push({...ball,at:now})
  }
  trail=trail.filter(p=>now-p.at<245)
  markBall(ctx,trail,ball)
  $('trackStatus').hidden=false
  $('trackStatus').dataset.ok=ball?'1':'0'
  $('trackStatus').textContent=ball?'● 已跟球':'寻找球'
  if(state==='delay') return
  if(poses.length>1) counter.reject('请保持画面中只有一人')
  else if(dim) counter.reject('光线不足，请移到明亮处')
  else if(state==='active') counter.update(body,ball,ms)
  else counter.hint=demo?'模拟轨迹，点击开始计数':fileURL?'视频已就绪，点击开始计数':
    !body?.arms.length?'请让上身和一侧前臂入镜':'点击开始计数，检查球圈是否跟随排球'
  $('hint').textContent=counter.hint
}

function loop(now) {
  if (state==='delay') {
    $('cover').textContent=Math.ceil((countdown-now)/1000)
    if(now>=countdown) {
      start=now
      if (!stamp) stamp=new Date().toISOString()
      clearRally()
      stateTo('active','正在识别动作')
    }
  }
  const ms=time(now)
  refresh(ms)
  if(ms>=86400000) return finish()
  if (now-lastFrame>=32 && (demo || (video.readyState>=2 && video.currentTime!==lastVideo))) {
    lastFrame=now
    try {
      analyse(ms,now)
      frameCount++
      if(now-fpsAt>=1000) {
        $('fps').textContent=demo?'模拟输入':Math.round(frameCount*1000/(now-fpsAt))+' 帧/秒'
        frameCount=0
        fpsAt=now
      }
    } catch {
      pause(fileURL?'视频解码或识别中断，请点继续训练':'画面处理异常，请重新连接摄像头')
      return
    }
  }
  request=requestAnimationFrame(loop)
}
function finish(){
  const duration=Math.min(86400,Math.max(1,Math.round(time(performance.now())/1000)))
  const device=demo?'模拟输入':fileURL?'本机视频':prefs.facing==='user'?'前置':'后置'
  closeTraining()
  done(stamp?{created_at:stamp,duration,count:counter.count,goal:prefs.goal,demo,
    client_id:uuid(),device}:null)
}

function uuid() {
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  return [...bytes].map((v,i)=>([4,6,8,10].includes(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')
}
$('toggle').onclick=()=>{
  if (state==='error'||state==='paused') prepare(Boolean(stamp))
  else if(state==='ready') begin()
  else if(state==='active') pause()
}
$('finish').onclick=finish
function background(){
  if(!['idle','paused','error'].includes(state)) pause('切换到后台，训练已暂停')
}
document.addEventListener('visibilitychange',()=>{if(document.hidden) background()})
window.addEventListener('pagehide',background)

export function openTraining(options,simulated,callback,file=null) {
  prefs=options
  demo=simulated
  fileURL=file?URL.createObjectURL(file):null
  $('ballColor').closest('label').hidden=demo
  try {$('ballColor').value=localStorage.getItem('ball-color')||'auto'} catch {}
  tracker=new BallTracker($('ballColor').value)
  done=callback
  counter=new Counter()
  clearRally()
  elapsed=0
  stamp=null
  bar.max=prefs.goal
  $('fps').textContent=''
  $('mode').textContent=demo?'球路演示':fileURL?'视频计数':'垫球训练'
  refresh(0)
  prepare()
}
