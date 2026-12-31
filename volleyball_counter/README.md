# Volley · 移动端排球垫球计数系统

## 手机和电脑免安装入口

[打开 Volley 球轨迹版](https://volley-practice-court.adroitgoat7.chatgpt.site/?v=2) 或用手机相机扫描“排球计数器扫码.png”。iPhone 用 Safari，电脑或安卓可用 Chrome。首页标题上方会显示“球轨迹识别”。可直接打开，无需登录、开电脑或安装 Cloudflare。

1. **摆放手机**。固定手机，保持明亮，画面里只留一人。露出肩、髋、至少一侧肘腕和脚。自垫要留出球飞到最高点的空间。对墙练习优先从侧面拍，把人、墙和整条球路都拍进去。
2. **选入口**。“开始训练”使用相机，首次需要允许摄像头并等待模型加载。“视频计数”从相册中选择一段本机可播放的训练原片，建议使用 MP4。文件留在设备上。避免对着显示器拍摄或导入带界面、裁边和其他标记的录屏。
3. **点开始计数**。黄蓝排球建议将“球面主色”设为“黄色 / 黄蓝”。等待倒计时结束，确认黄色圆圈持续跟着球走。若圈到了衣服或背景，调整机位、光照或改选主色。拍摄时让球与衣服、墙面颜色有明显区别。
4. **按完整往返计次**。第一拍触臂弹起建立起点。球离开前臂，在空中飞行，回到前臂并再次弹起才加 1。接下来每完成一轮再加 1。连续 3 次有效触臂反弹应显示 2 次。墙面反弹本身不计。
5. **中断后继续**。球落低接近地面、长时间贴臂、球路丢失过久、切换球色或暂停时，未完成的一轮作废，以前的次数保留。拾球后从第一次有效触臂弹起重新建立起点。没有检测到球时，单独挥臂不会触发计数。
6. **结束与保存**。点击“结束 → 保存记录”。视频按原片时间计时，播放结束自动结算。公开版记录只保存在当前浏览器，更换设备不会同步。清除网站数据前先导出 CSV。“体验演示”使用模拟人体和球路，演示记录不计入今日训练。

### 一直是 0 时怎么查

- “寻找球”说明还没有持续找到球。检查光线、球面主色和取景范围。球过小、模糊、出画或与背景同色都会影响跟踪。
- 已跟球但没有加数时，检查黄色圆圈是否跟对了球，前臂是否可见，球回到前臂后有没有再弹起。对墙时若镜头正对来球方向，二维位移很小，换到侧面更容易识别。
- “已触臂”后需要看到球离开。持续抱球、单次抛球、球碰地弹起或刚捡起来都不应计数。可先录一小段原片，用“视频计数”复核。
- 球的位置由颜色、形状、帧差和短时轨迹共同估计。单目图像只提供距离与方向线索，遮挡、相似色移动物、低帧率或球和前臂在画面中重叠可能造成漏计或误计。

## 课程版与公开版

两版使用同一套姿态和球路判断代码。课程版运行 Python Flask、Waitress 和 SQLite，在浏览器内识别，只向后端提交训练结果。公开版是独立的 HTTPS 网页，记录仅保存在浏览器中。运行 `python tools/build_mobile.py` 可把公开版重新生成到 `volley-web/dist`，部署时以该目录为站点根目录。

## 在这台电脑上使用

1. 解压完整项目到有写入权限的文件夹。需要 Windows x64、64 位 Python 3.11 和较新的 Chrome 或 Edge。
2. 双击 **start.bat**，保留命令行窗口。脚本创建专用虚拟环境并打开 [首页](http://127.0.0.1:5000)。首次启动可能稍慢。浏览器没打开时手动访问该地址。
3. 选择 **体验演示 → 开始计数**，可在没有摄像头的情况下体验倒计时、球路判定、暂停和保存。模拟轨迹由程序生成，演示记录不参与今日统计。
4. 选择 **开始训练** 使用实际摄像头。需要允许相机权限，预览出现后再点 **开始计数**。点击 **结束 → 保存记录** 才会保存。按 Ctrl+C 停止服务。

安装包目录 wheels 适用于 CPython 3.11 Windows x64。模型和 WASM 都在 static/vendor，运行时无需访问外部 CDN。不同 Python 版本可尝试联网安装依赖。不要直接双击 HTML 文件。

### 手动启动

在项目根目录打开 PowerShell。Windows 下无需激活虚拟环境，也无需安装 Python 版 MediaPipe、OpenCV 或 Node 运行服务器。

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --no-index --find-links wheels -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

非 Windows 环境可用 Python 3.11 创建虚拟环境，联网执行 `python -m pip install -r requirements.txt`，再运行 `python app.py`。

## 可选操作：用手机测试自建的 Flask 服务

日常练习可直接用本页顶部的公开网址。下方步骤仅用于在手机上测试自己的 Python 后端。相机需要安全上下文。手机上的 127.0.0.1 指手机自身，电脑局域网的普通 HTTP 地址也无法满足相机要求。可将服务置于有受信任证书的 HTTPS 反向代理后，或使用以下临时演示方式。

1. 双击 **打开排球计数器.bat** 或 **phone.bat**，等待“手机扫码（双线路）”窗口出现。只想在电脑上试用，点击“在电脑上打开”即可。窗口会自动选择一个本机空闲端口。
2. 手机和电脑都连接互联网，确认愿意开启临时公开访问后，点击橙色 **手机扫码（localhost.run）**。该线路使用 Windows 自带的 OpenSSH 客户端及 [localhost.run 的免密钥模式](https://localhost.run/docs/faq/)，只转发当前应用端口，不使用个人 SSH 密钥。若此线路不可用，可改点 **手机扫码（Cloudflare）**。Cloudflare 路线需要先从 [官方下载页](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/) 下载 Windows 64 位版，保留在“下载”文件夹即可。若出现 429，说明该服务暂时限流，请换另一条线路，无需重装。
3. 用 iPhone 相机扫描窗口内的二维码，在 Safari 打开网页，点击“开始训练”，允许相机权限后点击“开始计数”。免费线路速度会波动，首次加载模型可能需要等待。
4. 训练期间保持电脑窗口开启。用完点击“关闭手机访问”或关闭启动窗口。临时域名会改变，请在关闭前导出记录。开启后应用可从互联网访问，流量经过第三方转发，请勿分享地址或填写敏感信息。浏览器标识仅用于隔离演示数据，不提供正式账号认证。
5. 如有固定 HTTPS 域名，可让反向代理转发到同机 127.0.0.1:5000，包括 /static 和 /api 路径。保持同源，允许摄像头权限及足够的模型下载时间。不要启用 Flask 调试模式。

## 本地服务排障

- 相机权限被拒绝时，在浏览器的网站设置中重新允许相机，关闭占用镜头的应用。切到后台时训练暂停，回到网页点击“继续训练”。系统回收网页时未保存的训练可能丢失。
- 在预览与模型加载完成后，断网时本轮仍可计数。结束并点击保存后若提交失败，结果暂存至当前站点 localStorage。恢复网络时自动补传，也可点击“重新同步”。**同步前不要清除站点数据、更换域名或关闭临时隧道。**
- 记录只在原浏览器和原站点下可查。按日期和模式筛选后，CSV 只包含筛选结果。删除需确认。数据库 database/volleyball.db 首次运行自动生成，备份请先停止服务。
- 若 5000 端口被占用，可在 PowerShell 设 `$env:PORT="5050"` 后手动运行 app.py，访问 http://127.0.0.1:5050 。健康检查为 /health。

## 源码与接口

|位置|职责|
|---|---|
|app.py、database/schema.sql|Flask 应用工厂、输入校验、浏览器隔离、参数化 SQL、去重与存储|
|templates/index.html、static/css|响应式单页界面，包括首页、训练、结果、历史、设置|
|static/js/camera.js、pose.js|相机、亮度采样、Pose Landmarker 初始化、绘制与模拟关键点|
|static/js/ball.mjs|球面颜色分组、连通区域筛选、运动跟踪、绘制球圈与尾迹|
|static/js/counter.mjs|人体尺度、前臂距离、往返状态机和落地中断|
|static/js/training.js|摄像头和本机视频采样、暂停、恢复、计时与资源释放|
|static/js/app.js、history.js|页面切换、记录筛选、离线队列、同步与 CSV|
|docs/|中文报告、按课程模板填写的提交草稿和演示视频|

|方法及路径|行为|
|---|---|
|GET / 或 /health|首页或数据库健康状态|
|POST /api/sessions|JSON，最少传入 {"duration":45,"count":20}。duration 为整数秒，frequency 由服务器计算。可传 UUID 格式 client_id 重试去重|
|GET /api/sessions|返回当前浏览器的记录数组，按开始时间倒序|
|GET 或 DELETE /api/sessions/1|查询或删除指定记录。无权访问和不存在均返回 404|

同一客户端请求需保留 trainer Cookie。时间由网页提交带时区的 ISO 8601 字符串，数据库统一存 UTC，界面按浏览器本地日期显示。请求体上限 8 KiB，接口不接收录像或姿态序列。

## 测试与提交

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
node tests/test_counter.mjs
```

第二条仅开发测试需要 Node.js，已在 Node 24 验证。9 项 Python 测试和 17 项 JavaScript 测试覆盖独立数据库、启动器、合成姿态、球路及像素跟踪。实验报告列有测试结果及待测表，真实环境需要另做以下验证。

- iPhone Safari 持续运行 3 分钟，记录机型、iOS 版本、帧率、黑屏和锁屏恢复情况。
- 正面和侧面分别做自垫与对墙，改变距离与光照后，人工核对 10、20、30 次，每种条件重复至少 3 组。分别标出漏计和多计。误差率 = |系统计数 − 人工计数| ÷ 人工计数 × 100%。
- 在 static/js/counter.mjs 的 defaults 集中调参。优先检查球圈、前臂可见度、离臂距离和折返窗口，另用新一组动作验证。注意人体完全离画、第二人进入、静止抖动与暂停恢复情形。

提交前请按真实情况修改组名、成员分工、GitHub 地址与真机结果，按课程要求补充真人演示。请勿将 .venv、数据库、个人资料或临时访问地址提交到公共仓库。

## 技术资料与第三方资源

- [MediaPipe 项目主页](https://chuoling.github.io/mediapipe/) 和 [Pose Landmarker Web 指南](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker/web_js)
- [浏览器 getUserMedia 权限与安全上下文](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [@mediapipe/tasks-vision 0.10.22-rc.20250304](https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.22-rc.20250304.tgz)，Apache 2.0，运行文件与许可证见 static/vendor。
- [Google Pose Landmarker Lite 模型 float16 v1](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) 与 [验证用测试照片](https://storage.googleapis.com/mediapipe-assets/pose.jpg)，照片未打包。
- Flask 3.1.3、Waitress 3.0.2、qrcode 8.2 及依赖按各自许可证分发，wheel 内含相应元数据。
