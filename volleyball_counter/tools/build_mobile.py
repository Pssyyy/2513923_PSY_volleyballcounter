"""打包独立的手机网页。只复制前端、运行库、模型与许可证。"""
from pathlib import Path
import base64
import re
import shutil

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "volley-web/dist"
STATIC = ROOT / "static"


def source(name):
    return (STATIC / "js" / name).read_text(encoding="utf-8")


def part(name, exports=""):
    body = source(name)
    body = re.sub(r"^import .*?$", "", body, flags=re.M).replace("export ", "")
    if not exports:
        return body
    # UI 和计数代码在一次 HTML 请求内到达，避免分批下载脚本时按钮失效。
    return "const {" + exports + "}=(()=>{\n" + body + "\nreturn {" + exports + "}\n})();\n"


def local_history():
    browser = part("history.js")
    helpers = browser[browser.index("function read("):]
    return helpers + """
async function api(path='',method='GET',data) {
  const key='volley-sessions-v1'
  const rows=read(key,[])
  const save=items=>{
    if(!write(key,items)){
      const err=Error('浏览器无法保存记录。请允许网站使用本机存储，或释放空间后重试。')
      err.status=400
      throw err
    }
  }
  if(method==='POST'){
    const existing=rows.find(row=>row.id===data.client_id)
    if(existing) return existing
    const row={...data,id:data.client_id,frequency:Number((data.count*60/data.duration).toFixed(2))}
    save([row,...rows])
    return row
  }
  if(!path) return rows
  const id=path.slice(1)
  const item=rows.find(row=>row.id===id)
  if(!item) throw Error('记录不存在')
  if(method==='DELETE') save(rows.filter(row=>row.id!==id))
  return item
}
"""


def build():
    DIST.mkdir(exist_ok=True, parents=True)
    files = DIST / "static/vendor"
    (files / "wasm").mkdir(exist_ok=True, parents=True)
    for filename in ["pose_landmarker_lite.task", "vision_bundle.mjs", "LICENSE.txt",
                     "wasm/vision_wasm_internal.js", "wasm/vision_wasm_nosimd_internal.js",
                     "wasm/vision_wasm_internal.wasm", "wasm/vision_wasm_nosimd_internal.wasm"]:
        shutil.copyfile(STATIC / "vendor" / filename, files / filename.replace(".mjs", ".js"))

    html = (ROOT / "templates/index.html").read_text(encoding="utf-8")
    css = (STATIC / "css/style.css").read_text(encoding="utf-8")
    court = base64.b64encode((STATIC / "court.svg").read_bytes()).decode()
    css = css.replace("../court.svg", "data:image/svg+xml;base64," + court)
    css += """
    #startup{margin:0 0 16px;padding:12px;border-radius:12px;background:#fff1e6;line-height:1.6}
    #startup a{font-weight:bold;text-decoration:underline}
    #startup[hidden]{display:none}
    .privacy{font-size:14px}
    .copy p,.guide p{font-size:16px}
    @media(max-width:570px){.copy p{font-size:14px}.guide p{font-size:15px}}
    select{appearance:none;padding-right:30px;background:linear-gradient(45deg,transparent 50%,#344359 50%) right 15px center/6px 6px no-repeat,linear-gradient(135deg,#344359 50%,transparent 50%) right 9px center/6px 6px no-repeat}
    """
    html = html.replace('<link rel="stylesheet" href="/static/css/style.css">', '<style>'+css+'</style>')
    html = html.replace("视频仅在本机处理，保存时只提交训练数据", "画面仅在本机处理，记录保存在当前浏览器")
    html = html.replace("全部记录 ›", "全部记录").replace("查看训练记录 ›","查看训练记录")
    html = html.replace('<main class="wrap">','''<main class="wrap">
<div id="startup" role="alert">若按钮无响应，请用 Safari 或 Chrome 打开并允许 JavaScript。<a href="./?reload=1">重新载入</a></div>''')
    html = html.replace('id="prepare"', 'id="prepare" disabled').replace('id="demo"', 'id="demo" disabled')
    app = part("app.js")
    app = app.replace("ok?'服务已连接':'离线 · 可在本机计数'", "ok?'本机识别':'当前离线'")
    app = app.replace("已保存到训练记录","已保存到本机记录")
    app = app.replace("读取失败，请恢复连接后重新进入记录页。","读取失败，请允许网站访问本机存储。")
    app = app.replace("无法读取记录，请检查连接后重试","无法读取记录，请刷新后重试")
    app = app.replace("删除失败，请检查连接后重试","删除失败，请刷新后重试")
    js = "\n".join([
        "(()=>{'use strict';", part("icons.js"), local_history(),
        part("counter.mjs", "Counter,player"),
        part("ball.mjs", "BallTracker,markBall"),
        part("camera.js", "camera,dark"),
        part("pose.js", "loadPose,sample,draw").replace("vision_bundle.mjs","vision_bundle.js"),
        part("training.js", "openTraining,closeTraining"), app,
        "$('prepare').disabled=false; $('demo').disabled=false; $('startup').hidden=true;",
        "})();"
    ])
    html = html.replace('<script type="module" src="/static/js/app.js"></script>', '<script>\n'+js+'\n</script>')
    (DIST / "index.html").write_text(html, encoding="utf-8")


if __name__ == "__main__":
    build()
