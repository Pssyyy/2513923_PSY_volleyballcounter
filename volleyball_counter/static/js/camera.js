export async function camera(facingMode) {
  if (!window.isSecureContext) throw Error('手机摄像头需要 HTTPS，请使用安全地址打开。')
  if (!navigator.mediaDevices?.getUserMedia) throw Error('浏览器不支持摄像头，请用 Safari 或 Chrome 打开。')
  try {
    return await navigator.mediaDevices.getUserMedia({
      video:{facingMode:{ideal:facingMode},width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}},audio:false
    })
  } catch(e) {
    const hints={
      NotAllowedError:'未获摄像头权限。iPhone 请点右下角指南针，用 Safari 打开，再到网站设置中允许摄像头。',
      NotFoundError:'未找到摄像头，请连接设备或使用演示模式。',
      NotReadableError:'摄像头可能正被占用，请关闭其他相机应用后重试。'
    }
    throw Error(hints[e.name]||'摄像头无法打开，请检查权限后重试。')
  }
}

const tiny=document.createElement('canvas')
tiny.width=16
tiny.height=12
const probe=tiny.getContext('2d',{willReadFrequently:true})
export function dark(video) {
  probe.drawImage(video,0,0,16,12)
  const data=probe.getImageData(0,0,16,12).data
  let sum=0
  for (let k=0;k<data.length;k+=4) sum+=data[k]+data[k+1]+data[k+2]
  return sum/(16*12*3)<33
}
