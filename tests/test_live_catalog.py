"""Laws for the live catalog reader through its HTTPS request boundary."""

import base64
import io
import json
import sys
import unittest
from email.message import Message
from pathlib import Path
from unittest.mock import patch
from urllib.request import HTTPSHandler, build_opener
from urllib.response import addinfourl

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import install_matrix as im

FIXTURES = Path(__file__).resolve().parent / "release-catalog"
TAG = "v0.4.2-pre"
RECORD = f"tags/{TAG}.json"


class CatalogOrigin(HTTPSHandler):
    def __init__(self):
        super().__init__()
        self.documents = {
            path: (200, (FIXTURES / path).read_bytes(), '"original"')
            for path in ("keys.json", "channels.json", RECORD)
        }
        self.calls = []
        self.location = None

    def https_open(self, request):
        path = request.full_url.removeprefix(im.CATALOG + "/")
        validator = request.get_header("If-none-match")
        self.calls.append((path, validator))
        status, body, etag = self.documents.get(path, (404, b"", None))
        fields = Message()
        if etag:
            fields["ETag"] = etag
        if status == 200 and validator is not None and validator == etag:
            status, body = 304, b""
        if status == 302:
            fields["Location"] = self.location
        response = addinfourl(io.BytesIO(body), fields, request.full_url, status)
        response.msg = ""
        return response


class LiveCatalogLaws(unittest.TestCase):
    def setUp(self):
        self.origin = CatalogOrigin()
        fixture = json.loads((FIXTURES / "channels.json").read_bytes())["pre"]
        self.pointer = json.loads(base64.b64decode(fixture["payload"]))
        self.now = self.pointer["valid_from"]
        self.opener = patch("install_matrix.build_opener", side_effect=lambda *handlers: build_opener(*handlers, self.origin))
        self.opener.start()
        self.addCleanup(self.opener.stop)
        self.reader = im.LiveCatalog(now=lambda: self.now)

    def test_signed_hosts_and_conditional_refresh(self):
        first = self.reader.read("pre")
        self.assertEqual(first.tag, TAG)
        self.assertEqual({row["host"] for row in first.record["hosts"]},
                         {"x86_64-unknown-linux-gnu", "aarch64-apple-darwin"})
        self.assertIsNone(first.host("aarch64-unknown-linux-gnu"))
        self.origin.calls.clear()
        second = self.reader.read("pre")
        self.assertEqual(second.record, first.record)
        self.assertIn(("channels.json", '"original"'), self.origin.calls)
        self.assertIn((RECORD, '"original"'), self.origin.calls)

    def test_expiry_on_304_and_invalid_signature_on_200(self):
        self.assertIsNotNone(self.reader.read("pre").record)
        self.now = self.pointer["expires"]
        expired = self.reader.read("pre")
        self.assertIsNone(expired.record)
        self.assertIn("expired", expired.reason)
        self.now = self.pointer["valid_from"]
        channels = json.loads((FIXTURES / "channels.json").read_bytes())
        channels["pre"]["signature"] = base64.b64encode(bytes(64)).decode()
        self.origin.documents["channels.json"] = (200, json.dumps(channels).encode(), '"forged"')
        invalid = self.reader.read("pre")
        self.assertIsNone(invalid.record)
        self.assertIn("signature", invalid.reason)

    def test_off_origin_redirect_is_refused_before_sending_a_request(self):
        self.assertIsNotNone(self.reader.read("pre").record)
        self.origin.calls.clear()
        self.origin.documents["channels.json"] = (302, b"", None)
        self.origin.location = "https://dl.hirsel.ai/releases/v2/channels.json"
        result = self.reader.read("pre")
        self.assertIsNone(result.record)
        self.assertNotIn(self.origin.location, [path for path, _ in self.origin.calls])

    def test_withdrawal_overrides_a_304_pointer_and_discards_the_record(self):
        self.assertIsNotNone(self.reader.read("pre").record)
        del self.origin.documents[RECORD]
        self.origin.calls.clear()
        withdrawn = self.reader.read("pre")
        self.assertIsNone(withdrawn.record)
        self.assertIn("withdrawn", withdrawn.reason)
        self.assertIn(("channels.json", '"original"'), self.origin.calls)
        self.origin.documents[RECORD] = (304, b"", '"original"')
        self.assertIsNone(self.reader.read("pre").record)
        self.assertEqual(self.origin.calls[-1], (RECORD, None))


if __name__ == "__main__":
    unittest.main()
