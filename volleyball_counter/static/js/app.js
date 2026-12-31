import './icons.js'
import {openTraining,closeTraining} from './training.js'
import {api,read,write,clock,day,dateTime,exportCsv} from './history.js'

const $=id=>document.getElementById(id)
let prefs=read('settings',{goal:20,bones:true,facing:'environment',delay:3})
let records=[],filtered=[],page,current,saved,syncing=false,toastTimer
let pending=read('pending',[])
function toast(text) {
  $('toast').textContent=text
  $('toast').hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>$('toast').hidden=true,2800)
}
function online(ok) {
  $('connection').textContent=ok?'服务已连接':'离线 · 可在本机计数'
}
function stats(target,values) {
  target.replaceChildren()
  for(const [label,value] of values){
    const box=document.createElement('div'),n=document.createElement('strong'),desc=document.createElement('small')
    n.textContent=value
    desc.textContent=label
    box.append(n,desc)
    target.append(box)
  }
}
function renderHome() {
  $('target').textContent=prefs.goal+' 次'
  const today=records.filter(r=>!r.demo && day(r.created_at)===day(Date.now()))
  const sum=k=>today.reduce((n,r)=>n+r[k],0)
  stats($('today'),[['垫球次数',sum('count')],['训练时长',clock(sum('duration'))],['训练组数',today.length]])
}
function renderList() {
  const list=$('list')
  list.replaceChildren()
  const type=$('type').value,date=$('date').value
  filtered=records.filter(r=>(type==='all'||(type==='demo')===Boolean(r.demo)) && (!date||day(r.created_at)===date))
  $('export').disabled=!filtered.length
  if(!filtered.length) list.textContent=records.length?'没有符合条件的记录':'暂无记录，完成一组训练后点击「保存记录」。'
  for(const r of filtered){
    const button=document.createElement('button')
    button.className='row entry'
    const span=document.createElement('span'),desc=document.createElement('small'),n=document.createElement('b')
    span.textContent=dateTime(r.created_at)+(r.demo?' · 演示':'')
    desc.textContent=clock(r.duration)+'　'+r.frequency.toFixed(1)+' 次/分'
    span.append(desc)
    n.textContent=r.count+' 次'
    button.append(span,n,'›')
    button.onclick=async()=>{
      try {
        const detail=await api('/'+r.id)
        if(page==='history') result(detail,true)
      } catch {toast('无法读取记录，请检查连接后重试')}
    }
    list.append(button)
  }
}
let revision=0
async function reload(){
  const id=++revision
  try {
    const data=await api()
    if(id!==revision) return
    records=data
    online(true)
    renderHome()
    renderList()
  } catch {
    online(false)
    if(page==='history') $('list').textContent='读取失败，请恢复连接后重新进入记录页。'
    if(page==='home') $('today').textContent='暂时无法读取今日统计'
  }
}
function show(name) {
  page=name
  for (const el of document.querySelectorAll('main section')) el.hidden=el.id!==name
  document.body.classList.toggle('running',name==='training')
  for (const a of document.querySelectorAll('nav a')) a.classList.toggle('active',a.hash==='#'+name)
  window.scrollTo(0,0)
  if (name==='settings') {
    for(const id of ['facing','goal','delay']) $(id).value=prefs[id]
    $('bones').checked=prefs.bones
  }
  if(['history','home'].includes(name)) reload()
}
function route(){
  if(page==='training') closeTraining()
  const name=location.hash.slice(1)
  show(['settings','history'].includes(name)?name:'home')
}
function go(name) {
  if(location.hash==='#'+name) route()
  else location.hash=name
}
for(const a of document.querySelectorAll('header a,.return')) a.onclick=e=>{
  e.preventDefault()
  if(page==='training'&&!confirm('离开将放弃这组训练，确定离开吗？')) return
  if(page==='result'&&!saved&&!confirm('训练尚未保存，确定离开吗？')) return
  go(a.hash.slice(1))
}
window.onhashchange=route
$('form').onsubmit=e=>{
  e.preventDefault()
  prefs={goal:Number($('goal').value),delay:Number($('delay').value),bones:$('bones').checked,facing:$('facing').value}
  toast(write('settings',prefs)?'训练设置已保存':'设置仅本次生效')
  renderHome()
  go('home')
}

function train(demo,file=null) {
  show('training')
  openTraining(prefs,demo,data=>data?result(data,false):go('home'),file)
}
$('prepare').onclick=()=>train(false)
$('demo').onclick=()=>train(true)
$('importVideo').onclick=()=>$('clip').click()
$('clip').onchange=()=>{
  const file=$('clip').files[0]
  $('clip').value=''
  if(file) train(false,file)
}
function result(data,detail){
  current=data
  saved=detail
  show('result')
  $('resultTitle').textContent=detail?'记录详情':'本组训练完成'
  $('tag').textContent=data.demo?'模拟演示':data.device==='本机视频'?'视频计数':'正式训练'
  const rate=data.frequency??data.count*60/data.duration
  stats($('summary'),[['垫球次数',data.count],['训练时长',clock(data.duration)],['次 / 分钟',rate.toFixed(1)]])
  $('review').textContent=(data.demo?'演示数据不计入今日训练。':'')+
    (data.count>=data.goal?'已达到 '+data.goal+' 次目标！':data.count?'距离目标还差 '+(data.goal-data.count)+' 次。':'未检测到完整往返。请检查球圈是否跟随球移动，或更换球面主色。')
  $('note').value=data.note||''
  $('note').readOnly=detail
  $('recordInfo').textContent=dateTime(data.created_at)+'　'+data.device
  $('again').textContent=data.device==='本机视频'?'另选视频':'再练一组'
  $('save').hidden=detail
  $('save').disabled=false
  $('save').textContent='保存记录'
  $('remove').hidden=!detail
}
$('again').onclick=()=>{
  if(!saved&&!confirm('本组还未保存，确定开始下一组吗？')) return
  if(current.device==='本机视频') $('clip').click()
  else train(Boolean(current.demo))
}
$('remove').onclick=async()=>{
  if(!confirm('确定删除这条训练记录吗？删除后无法恢复。')) return
  try {
    await api('/'+current.id,'DELETE')
    toast('记录已删除')
    go('history')
  } catch {toast('删除失败，请检查连接后重试')}
}
function pendingUI(){
  $('pending').hidden=!pending.length
  $('pending').querySelector('span').textContent=pending.length+' 组训练待同步'
}
async function sync() {
  if(syncing||!pending.length) return
  syncing=true
  try {
    for(const data of [...pending]) {
      await api('','POST',data)
      pending=pending.filter(r=>r.client_id!==data.client_id)
      write('pending',pending)
    }
    toast('训练记录已同步')
    await reload()
  } catch {toast('暂未同步，数据仍保存在本机')}
  finally {syncing=false;pendingUI()}
}
$('save').onclick=async()=>{
  const data=current
  data.note=$('note').value.trim()
  $('save').disabled=true
  $('note').readOnly=true
  try {
    await api('','POST',data)
    online(true)
    toast('已保存到训练记录')
  } catch(e) {
    const next=[...pending,data]
    if(e.status===400||e.status===413||!write('pending',next)){
      toast(e.status?e.message:'保存失败，恢复网络后请重试')
      $('save').disabled=false
      $('note').readOnly=false
      return
    }
    pending=next
    pendingUI()
    online(false)
    toast('已暂存本机，网络恢复后同步')
  }
  if(data===current) {
    saved=true
    $('save').textContent='已保存'
  }
}
$('sync').onclick=sync
$('type').onchange=$('date').onchange=renderList
$('clear').onclick=()=>{$('type').value='all';$('date').value='';renderList()}
$('export').onclick=()=>exportCsv(filtered)
window.ononline=()=>{online(true);sync();reload()}
window.onoffline=()=>online(false)
setInterval(()=>{if(navigator.onLine && pending.length) sync()},30000)
pendingUI()
renderHome()
route()
sync()
