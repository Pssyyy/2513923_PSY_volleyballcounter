export async function api(path='',method='GET',data) {
  const response=await fetch('/api/sessions'+path,{
    method,headers:{'Content-Type':'application/json'},
    body:data?JSON.stringify(data):undefined,cache:'no-store'
  })
  if (!response.ok) {
    const error=Error((await response.json().catch(()=>null))?.error||'暂时无法连接服务')
    error.status=response.status
    throw error
  }
  return response.json()
}

export function read(key,fallback) {
  try {return JSON.parse(localStorage.getItem(key))??fallback}
  catch {return fallback}
}

export function write(key,value) {
  try {
    localStorage.setItem(key,JSON.stringify(value))
    return true
  } catch {return false}
}

export const pad=n=>String(n).padStart(2,'0')
export function clock(s) {
  return pad(Math.floor(s/60))+':'+pad(s%60)
}
export function day(iso) {
  const d=new Date(iso)
  return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
}
export function dateTime(iso) {
  const d=new Date(iso)
  return day(iso)+' '+pad(d.getHours())+':'+pad(d.getMinutes())
}

export function exportCsv(records) {
  const rows=records.map(r=>[dateTime(r.created_at),r.demo?'模拟演示':'正式训练',r.count,r.duration,
    r.frequency,r.goal,r.note])
  rows.unshift(['训练时间','模式','次数','时长（秒）','每分钟次数','目标','备注'])
  const cell=value=>{
    const text=String(value)
    const safe=/^\s*[=+@-]/.test(text)?"'"+text:text
    return '"'+safe.replaceAll('"','""')+'"'
  }
  const csv=rows.map(row=>row.map(cell).join(',')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}))
  a.download='垫球记录-'+day(Date.now())+'.csv'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
