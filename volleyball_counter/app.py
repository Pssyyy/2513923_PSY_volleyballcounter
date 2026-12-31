"""移动端排球垫球计数系统。视频和关键点留在浏览器。"""
import mimetypes
import os
import sqlite3
import threading
import webbrowser
import sys
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4, UUID

from flask import Flask, g, jsonify, render_template, request
from waitress import serve

BASE = Path(__file__).resolve().parent
FIELDS = "id, created_at, duration, count, frequency, device, note, goal, demo"
mimetypes.add_type("application/wasm", ".wasm")
mimetypes.add_type("text/javascript", ".mjs")
mimetypes.add_type("text/javascript", ".js")


def validate(data):
    """只接收约定统计字段，频率由服务器重算。"""
    if not isinstance(data, dict) or data.keys() - {
        "duration", "count", "goal", "note", "device", "frequency",
        "demo", "client_id", "created_at"
    }:
        raise ValueError("请提交训练统计 JSON")
    for key, low, high in [("duration", 1, 86400), ("count", 0, 999999), ("goal", 0, 999)]:
        value = data.get(key, 0 if key == "goal" else None)
        if type(value) is not int or not low <= value <= high:
            raise ValueError(f"{key} 须为 {low} 到 {high} 的整数")
    for key, limit in [("note", 200), ("device", 80)]:
        value = data.get(key, "")
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError(f"{key} 最多 {limit} 个字符")
        data[key] = value.strip()
    if type(data.get("demo", False)) is not bool:
        raise ValueError("演示标记无效")
    try:
        key = str(UUID(str(data.get("client_id", uuid4()))))
        date = datetime.fromisoformat(data["created_at"]) if "created_at" in data else datetime.now(timezone.utc)
        if date.tzinfo is None:
            raise ValueError()
        stamp = date.astimezone(timezone.utc).isoformat(timespec="milliseconds")
    except (TypeError, ValueError, OverflowError):
        raise ValueError("训练编号或日期无效，请使用带时区的日期") from None
    return (key, stamp, data["duration"], data["count"],
            round(data["count"] * 60 / data["duration"], 2),
            data["device"], data["note"], data.get("goal", 0), data.get("demo", False))


def create_app(database=None):
    app = Flask(__name__)
    app.config.update(MAX_CONTENT_LENGTH=8192, DATABASE=database or BASE / "database/volleyball.db")
    app.json.ensure_ascii = False

    def db():
        if "db" not in g:
            g.db = sqlite3.connect(app.config["DATABASE"])
            g.db.row_factory = sqlite3.Row
        return g.db

    @app.teardown_appcontext
    def close_db(error):
        if "db" in g:
            g.db.close()

    with app.app_context():
        db().executescript((BASE / "database/schema.sql").read_text(encoding="utf-8"))

    @app.before_request
    def identify():
        if request.endpoint != "static":
            try:
                g.owner = str(UUID(request.cookies.get("trainer", "")))
            except ValueError:
                g.owner = str(uuid4())

    @app.after_request
    def headers(response):
        if "owner" in g:
            response.headers["Cache-Control"] = "no-store"
            if g.owner != request.cookies.get("trainer"):
                response.set_cookie("trainer", g.owner, max_age=31536000, httponly=True,
                                    samesite="Lax", secure=request.is_secure or
                                    request.headers.get("X-Forwarded-Proto") == "https")
        elif request.path.startswith("/static/vendor/"):
            response.cache_control.max_age = 86400
        response.headers["Permissions-Policy"] = "camera=(self), microphone=()"
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        return response

    @app.get("/")
    def home():
        return render_template("index.html")

    @app.get("/health")
    def health():
        db().execute("SELECT 1 FROM sessions LIMIT 1")
        return jsonify(status="ok")

    @app.route("/api/sessions", methods=["GET", "POST"])
    def sessions():
        if request.method == "GET":
            rows = db().execute(f"SELECT {FIELDS} FROM sessions WHERE owner=? "
                                "ORDER BY created_at DESC, id DESC", (g.owner,))
            return jsonify([dict(row) for row in rows])
        try:
            values = validate(request.get_json(silent=True))
        except ValueError as exc:
            return jsonify(error=str(exc)), 400
        # 同一组训练断网重传时返回原记录，避免重复计入今日成绩。
        with db() as con:
            cursor = con.execute(
                "INSERT INTO sessions(owner,client_id,created_at,duration,count,frequency,"
                "device,note,goal,demo) VALUES(?,?,?,?,?,?,?,?,?,?) "
                "ON CONFLICT(owner,client_id) DO NOTHING", (g.owner, *values))
            row = con.execute(f"SELECT {FIELDS} FROM sessions WHERE owner=? AND client_id=?",
                              (g.owner, values[0])).fetchone()
        return jsonify(dict(row)), 201 if cursor.rowcount else 200

    @app.route("/api/sessions/<int:session_id>", methods=["GET", "DELETE"])
    def session_detail(session_id):
        params = (g.owner, session_id)
        row = db().execute(f"SELECT {FIELDS} FROM sessions WHERE owner=? AND id=?", params).fetchone()
        if row is None:
            return jsonify(error="未找到该记录"), 404
        if request.method == "DELETE":
            with db() as con:
                con.execute("DELETE FROM sessions WHERE owner=? AND id=?", params)
            return jsonify(deleted=True)
        return jsonify(dict(row))

    @app.errorhandler(413)
    def too_large(error):
        return jsonify(error="数据过大"), 413

    @app.errorhandler(sqlite3.Error)
    def unavailable(error):
        app.logger.exception("Database error")
        return jsonify(error="数据库暂时不可用，请稍后重试"), 503

    return app


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    print(f"请打开 http://127.0.0.1:{port}   按 Ctrl+C 结束服务", flush=True)
    if "--open" in sys.argv:
        threading.Timer(1, webbrowser.open, [f"http://127.0.0.1:{port}"]).start()
    serve(create_app(), host="127.0.0.1", port=port)
