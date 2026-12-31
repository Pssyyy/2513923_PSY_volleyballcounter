import tempfile
import unittest
from pathlib import Path
from uuid import uuid4
from app import create_app


class Sessions(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.app = create_app(Path(tmp.name) / "test.db")
        self.client = self.app.test_client()
        self.url = "/api/sessions"
        self.data = {"count": 20, "duration": 45, "frequency": 999, "note": "第一组"}

    def post(self, **kwargs):
        return self.client.post(self.url, json={**self.data, **kwargs})

    def test_pages(self):
        self.assertEqual(self.client.get("/").status_code, 200)
        self.assertEqual(self.client.get("/health").json["status"], "ok")
        for path, mime in [("vision_bundle.mjs", "text/javascript"),
                           ("wasm/vision_wasm_internal.wasm", "application/wasm")]:
            with self.client.get("/static/vendor/" + path) as response:
                self.assertEqual(response.mimetype, mime)

    def test_create_read_delete(self):
        res = self.post()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json["frequency"], 26.67)
        self.assertEqual(res.json["note"], "第一组")
        url = self.url + "/" + str(res.json["id"])
        self.assertEqual(self.client.get(url).json, res.json)
        self.assertTrue(self.client.delete(url).json["deleted"])
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.delete(url).status_code, 404)
        self.assertEqual(self.client.get(self.url).json, [])

    def test_invalid(self):
        for case in [{"duration": 0}, {"duration": 1.2}, {"count": -1}, {"count": True},
                     {"note": "a"*201}, {"created_at": "2020-02-11"}, {"video": "no"},
                     {"device": 20}, {"goal": -1}, {"client_id": []}, {"demo": "yes"}]:
            with self.subTest(case=case):
                self.assertEqual(self.post(**case).status_code, 400)
        self.assertEqual(self.client.post(self.url, data="junk").status_code, 400)
        self.assertEqual(self.post(note="b"*9000).status_code, 413)

    def test_isolation(self):
        entry = self.post().json
        other = self.app.test_client()
        self.assertEqual(other.get(self.url).json, [])
        self.assertEqual(other.delete(self.url+"/"+str(entry["id"])).status_code, 404)
        self.assertEqual(len(self.client.get(self.url).json), 1)

    def test_offline_retry(self):
        key = str(uuid4())
        first = self.post(client_id=key)
        retry = self.post(client_id=key)
        self.assertEqual(retry.status_code, 200)
        self.assertEqual(first.json, retry.json)
        self.assertEqual(len(self.client.get(self.url).json), 1)

    def test_date_order(self):
        self.post(created_at="2026-01-02T12:00:00+08:00", count=11)
        self.post(created_at="2026-01-02T05:00:00Z", count=22)
        self.post(created_at="2026-01-01T12:00:00Z", count=33)
        self.assertEqual([r["count"] for r in self.client.get(self.url).json], [22, 11, 33])
