"""电脑和手机共用的启动窗口。用户点击手机按钮后才开启临时隧道。"""
import os
import queue
import re
import shutil
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

import qrcode
from waitress import create_server
from app import create_app


def find_cloudflared():
    installed = shutil.which("cloudflared")
    if installed:
        return installed
    # 从下载目录调用便携版前，先核验 Windows 数字签名。
    if os.name == "nt":
        for folder in (Path.home() / "Downloads", Path(__file__).resolve().parent):
            for filename in ("cloudflared-windows-amd64.exe", "cloudflared.exe"):
                path = folder / filename
                if not path.is_file():
                    continue
                check = subprocess.run(
                    [str(Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"),
                     "-NoProfile", "-NonInteractive", "-Command",
                     "$env:PSModulePath = Join-Path $PSHOME 'Modules'; "
                     "$s=Get-AuthenticodeSignature -LiteralPath $env:VOLLEY_CLOUDFLARED; "
                     "if ($s.Status -eq 'Valid' -and $s.SignerCertificate.GetNameInfo("
                     "[System.Security.Cryptography.X509Certificates.X509NameType]::SimpleName, $false) "
                     "-eq 'Cloudflare, Inc.') {exit 0} else {exit 1}"],
                    env={**os.environ, "VOLLEY_CLOUDFLARED": str(path)},
                    creationflags=subprocess.CREATE_NO_WINDOW, timeout=15, capture_output=True)
                if check.returncode == 0:
                    return str(path)
    return None


def draw_code(canvas, url):
    qr = qrcode.QRCode(border=4)
    qr.add_data(url)
    grid = qr.get_matrix()
    scale = max(1, 240 // len(grid))
    size = scale * len(grid)
    canvas.configure(width=size, height=size)
    canvas.delete("all")
    for y, row in enumerate(grid):
        for x, black in enumerate(row):
            if black:
                canvas.create_rectangle(x*scale, y*scale, (x+1)*scale, (y+1)*scale,
                                        fill="black", width=0)


def backup_command(port):
    """只转发当前应用的回环端口，不使用用户的 SSH 密钥或主机配置。"""
    if os.name == "nt":
        ssh = Path(os.environ["SystemRoot"]) / "System32/OpenSSH/ssh.exe"
        if not ssh.is_file():
            return None
    else:
        ssh = shutil.which("ssh")
        if not ssh:
            return None
    options = [
        "BatchMode=yes", "IdentitiesOnly=yes", "PubkeyAuthentication=no",
        "ForwardAgent=no", "IdentityAgent=none", "PasswordAuthentication=no",
        "KbdInteractiveAuthentication=no", "StrictHostKeyChecking=accept-new",
        "UserKnownHostsFile=database/phone_known_hosts", "ExitOnForwardFailure=yes",
        "ServerAliveInterval=30", "ServerAliveCountMax=3", "ConnectTimeout=12",
    ]
    args = [str(ssh), "-F", "none", "-T"]
    for option in options:
        args.extend(["-o", option])
    return args + ["-R", f"80:127.0.0.1:{int(port)}", "nokey@localhost.run"]


def public_address(line, provider):
    # 工具也会输出帮助页、管理页和 API 的 URL。只接受实际的 HTTPS 入口。
    clean = re.sub(r"\x1b\[[0-9;]*[a-zA-Z]", "", line)
    if provider == "Cloudflare":
        domain = r"(?!api\.)[a-z0-9-]+\.trycloudflare\.com"
    else:
        domain = r"[a-z0-9-]+\.(?:app\.)?lhr\.life"
    match = re.search(r"https://" + domain + r"(?=[\s/|]|$)", clean, re.I)
    return match.group() if match else None


def read_tunnel(proc, events, provider):
    error = f"{provider} 连接已结束。可选择另一条线路。"
    for line in proc.stdout:
        lower = line.lower()
        if "429" in lower and ("status" in lower or "too many" in lower):
            error = f"{provider} 暂时限流（429），请使用另一条线路。"
        elif "host key verification failed" in lower or "identification has changed" in lower:
            error = "无法核实备用服务器身份，已停止连接。请用 Cloudflare。"
        elif "timed out" in lower or "connection refused" in lower:
            error = f"当前网络无法连接 {provider}。可选择另一条线路。"
        elif "could not resolve hostname" in lower or "no such host" in lower:
            error = f"找不到 {provider} 的网络地址，请检查网络或换一条线路。"
        address = public_address(line, provider)
        if address:
            events.put((proc, address, None))
    events.put((proc, None, error))


def main():
    import tkinter as tk

    window = tk.Tk()
    window.title("Volley · 手机扫码（双线路）")
    window.configure(bg="white", padx=26, pady=20)
    window.resizable(False, False)
    server = create_server(create_app(), host="127.0.0.1", port=0)
    threading.Thread(target=server.run, daemon=True).start()
    local = "http://127.0.0.1:" + str(server.effective_port)
    events = queue.Queue()
    tunnel = None
    font = "Microsoft YaHei UI"
    ink = "#172840"

    def label(text, size=11, color=ink, style="normal"):
        return tk.Label(window, text=text, fg=color, bg="white", font=(font, size, style),
                        wraplength=470, justify="center")

    label("排球垫球计数器", 20, ink, "bold").pack(pady=(0, 8))
    status = label("点橙色按钮生成二维码，再用手机相机扫码。")
    status.pack(pady=5)
    code = tk.Canvas(window, bg="white", highlightthickness=0)
    address = label("", 9, "#37557c")
    privacy = label("点击扫码按钮会通过所选服务生成临时公开网址。\n请勿转发。训练期间保留此窗口，关闭即可停止。", 10, "#55657a")
    privacy.pack(pady=(5, 14))

    def stop(message="手机访问已关闭，电脑仍可使用。"):
        nonlocal tunnel
        proc, tunnel = tunnel, None
        if proc is not None and proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                proc.kill()
        code.pack_forget()
        address.pack_forget()
        status.configure(text=message)
        phone.configure(text="手机扫码（localhost.run）", command=lambda: start("localhost.run"), state="normal")
        cloud.configure(state="normal")
        if not cloud.winfo_manager():
            cloud.pack(before=desktop, fill="x", pady=(8, 0))

    def start(provider):
        nonlocal tunnel
        phone.configure(state="disabled")
        cloud.configure(state="disabled")
        status.configure(text=f"正在连接 {provider}，请稍候…")
        window.update_idletasks()
        try:
            if provider == "Cloudflare":
                exe = find_cloudflared()
                if not exe:
                    stop("未找到官方 Cloudflare 程序。可点击橙色按钮使用另一条线路。")
                    return
                args = [exe, "tunnel", "--url", local]
            else:
                args = backup_command(server.effective_port)
                if not args:
                    stop("未找到系统 OpenSSH 客户端，请改用 Cloudflare。")
                    return
            tunnel = subprocess.Popen(args, cwd=Path(__file__).resolve().parent,
                                      stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                      stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace",
                                      creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except (OSError, subprocess.SubprocessError):
            stop("无法启动手机连接，请检查下载的程序或重试。")
            return
        cloud.pack_forget()
        phone.configure(text="取消连接", command=stop, state="normal")
        threading.Thread(target=read_tunnel, args=(tunnel, events, provider), daemon=True).start()
        window.after(45000, lambda p=tunnel: timeout(p))

    def timeout(proc):
        if tunnel is proc and not code.winfo_manager():
            stop("连接超时，请选择另一条线路，也可先用电脑打开。")

    def tick():
        while not events.empty():
            proc, url, error = events.get_nowait()
            if proc is not tunnel:
                continue
            if not url:
                stop(error)
                continue
            draw_code(code, url)
            code.pack(before=privacy)
            address.configure(text=url)
            address.pack(before=privacy)
            phone.configure(text="关闭手机访问")
            status.configure(text="用手机相机扫码，在浏览器中打开。\n点「开始训练」，允许使用摄像头，等待模型加载。")
        window.after(200, tick)

    phone = tk.Button(window, text="手机扫码（localhost.run）", command=lambda: start("localhost.run"), bg="#df4817", fg="white",
                      font=(font, 13, "bold"), relief="flat", pady=9, cursor="hand2")
    phone.pack(fill="x")
    cloud = tk.Button(window, text="手机扫码（Cloudflare）", command=lambda: start("Cloudflare"),
                      font=(font, 11), fg=ink, bg="#fff1e4", relief="flat", pady=6,
                      cursor="hand2")
    cloud.pack(fill="x", pady=(8, 0))
    desktop = tk.Button(window, text="在电脑上打开", command=lambda: webbrowser.open(local),
              font=(font, 12), fg=ink, bg="#edf1f7", relief="flat", pady=8,
              cursor="hand2")
    desktop.pack(fill="x", pady=(8, 0))
    label(local, 9, "#64748b").pack(pady=(8, 0))
    window.protocol("WM_DELETE_WINDOW", window.quit)
    window.update_idletasks()
    window.geometry(f"+{max(0,(window.winfo_screenwidth()-window.winfo_width())//2)}+65")
    window.attributes("-topmost", True)
    window.after(1700, lambda: window.attributes("-topmost", False))
    tick()
    try:
        window.mainloop()
    finally:
        stop()
        server.close()
        window.destroy()
    return 0


if __name__ == "__main__":
    sys.exit(main())
