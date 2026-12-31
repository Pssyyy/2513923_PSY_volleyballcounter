let model
let pendingModel
async function preparePose(report) {
    const base='/static/vendor/'
    report('摄像头已打开，正在加载识别程序…')
    const {PoseLandmarker,FilesetResolver}=await import('/static/vendor/vision_bundle.mjs')
    const files=await FilesetResolver.forVisionTasks(base+'wasm')
    report('正在下载姿态模型，首次打开需要一点时间…')
    const response=await fetch(base+'pose_landmarker_lite.task')
    if(!response.ok) throw new Error('模型下载失败')
    const bytes=new Uint8Array(await response.arrayBuffer())
    if(bytes.length!==5777746) throw new Error('模型文件未完整加载')
    report('模型已下载，正在启动识别引擎…')
    return PoseLandmarker.createFromOptions(files,{
      baseOptions:{modelAssetBuffer:bytes,delegate:'CPU'},
      runningMode:'VIDEO',numPoses:2,
      minPoseDetectionConfidence:.5,minTrackingConfidence:.5
    })
}

export async function loadPose(report=()=>{}) {
  if (model) return model
  if (!pendingModel) pendingModel=preparePose(report).finally(()=>{pendingModel=null})
  model=await pendingModel
  return model
}

const links=[[11,12],[11,13],[13,15],[12,14],[14,16],[11,23],[12,24],[23,24],[23,25],[24,26],[25,27],[26,28]]
export function draw(ctx,p,body=false) {
  const {width:w,height:h}=ctx.canvas
  const pos=i=>[p[i].x*w,p[i].y*h]
  const seen=i=>p[i] && (p[i].visibility??1)>.45
  ctx.lineCap='round'
  ctx.lineJoin='round'
  if (body) {
    ctx.fillStyle='#ffbc87'
    ctx.beginPath()
    ctx.arc(...pos(0),h*.062,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='#2c65e8'
    ctx.beginPath()
    for (const i of [11,12,24,23]) ctx.lineTo(...pos(i))
    ctx.fill()
  }
  for (const [a,b] of links) {
    if (!seen(a)||!seen(b)) continue
    ctx.lineWidth=h*(body?.048:.007)
    ctx.strokeStyle=body?(a>=23?'#526894':'#ffbc87'):(a<15 && b>=13 && b<=16?'#ff922f':'#6ef7db')
    ctx.beginPath()
    ctx.moveTo(...pos(a))
    ctx.lineTo(...pos(b))
    ctx.stroke()
  }
  if (!body) for(const i of new Set(links.flat())) {
    if (!seen(i)) continue
    ctx.beginPath()
    ctx.arc(...pos(i),h*.011,0,Math.PI*2)
    ctx.fillStyle='#fff'
    ctx.fill()
    ctx.lineWidth=1.5
    ctx.strokeStyle='#234277'
    ctx.stroke()
  }
}

// 演示只模拟输入点，计数、暂停、保存和查询都走正式流程。
export function sample(ms) {
  const p=[]
  const t=(ms-550)*Math.PI*2/1000
  const bend=(1+Math.cos(t))/2
  const y=.236+.021*bend
  p[0]={x:.5,y:y-.104}
  for (const j of [0,1]) {
    const point=(i,d,h)=>p[i+j]={x:.5+(j?d:-d),y:h,visibility:1}
    point(11,.088,y)
    point(13,.059,y+.116+.021*bend)
    point(15,.018,y+.205+.054*bend)
    point(23,.064,y+.27)
    point(25,.113+.027*bend,.708+.028*bend)
    point(27,.152,.935)
  }
  return p
}
