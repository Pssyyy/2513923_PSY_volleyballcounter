import io
import queue
import unittest
from types import SimpleNamespace

from phone import public_address, read_tunnel


class PhoneLauncher(unittest.TestCase):
    def test_mobile_urls(self):
        for name in ("test.app.lhr.life", "test.lhr.life"):
            url = "https://" + name
            line = f"{name} tunneled with tls termination, \033[32m{url}\033[0m\n"
            self.assertEqual(public_address(line, "localhost.run"), url)
        url = "https://example-test.trycloudflare.com"
        self.assertEqual(public_address(f"| {url} |", "Cloudflare"), url)

    def test_ignore_help_and_api_links(self):
        for url in ["https://admin.localhost.run/", "https://localhost.run/docs/",
                    "https://test.app.lhr.life.unrelated.com", "https://api.trycloudflare.com"]:
            for service in ("localhost.run", "Cloudflare"):
                self.assertIsNone(public_address(url, service))

    def test_cloudflare_limit(self):
        proc = SimpleNamespace(stdout=io.StringIO("quick tunnel provisioning failed with status 429\n"))
        events = queue.Queue()
        read_tunnel(proc, events, "Cloudflare")
        _, url, error = events.get_nowait()
        self.assertIsNone(url)
        self.assertIn("429", error)
