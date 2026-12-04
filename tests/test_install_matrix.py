"""The install selector's verifier refuses every statement a reader must not install from.

The fixtures in release-catalog/ are the production catalog's signed envelopes, captured on
2026-12-04: keys.json, the channels.json pre pointer, the rolling canary pointer and the two
records they name. Each law mutates one genuine statement the way an attacker, a stale cache or a
mis-signed release would, and the verifier must raise Unverified, so the cell stays unavailable.
"""

import base64
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import install_matrix as im  # noqa: E402

CATALOG = Path(__file__).resolve().parent / "release-catalog"


def raw(path: str) -> bytes:
    return (CATALOG / path).read_bytes()


def envelope(data: bytes) -> dict:
    return json.loads(data)


def encode(env: dict) -> bytes:
    return json.dumps(env).encode()


def payload(env: dict) -> dict:
    return json.loads(base64.b64decode(env["payload"]))


class VerifierLaws(unittest.TestCase):
    def setUp(self):
        self.keys = im.verify_keys(raw("keys.json"))
        self.pre = envelope(raw("channels.json"))["pre"]
        self.pre_body = payload(self.pre)
        self.canary = envelope(raw("rolling/canary.json"))
        self.canary_body = payload(self.canary)
        self.inside = self.pre_body["valid_from"] + 1

    def pointer(self, env: dict, selector: str, now: int) -> dict:
        return im.verify_pointer(encode(env), self.keys, selector, now)

    def test_genuine_statements_verify(self):
        # The control: without it every refusal below could be a verifier that refuses everything.
        body = self.pointer(self.pre, "pre", self.inside)
        record = im.verify_record(raw(f"tags/{body['tag']}.json"), self.keys, body["tag"], body["record_sha256"])
        self.assertEqual(record["tag"], body["tag"])
        now = self.canary_body["valid_from"] + 1
        body = self.pointer(self.canary, "canary", now)
        record = im.verify_record(raw(f"tags/{body['tag']}.json"), self.keys, body["tag"], body["record_sha256"])
        self.assertEqual({h["host"] for h in record["hosts"]},
                         {"x86_64-unknown-linux-gnu", "aarch64-unknown-linux-gnu"})

    def test_pointer_outside_its_window_is_refused(self):
        with self.assertRaisesRegex(im.Unverified, "expired"):
            self.pointer(self.canary, "canary", self.canary_body["expires"])
        with self.assertRaisesRegex(im.Unverified, "not yet valid"):
            self.pointer(self.pre, "pre", self.pre_body["valid_from"] - 1)

    def test_flipped_signature_bit_is_refused(self):
        sig = bytearray(base64.b64decode(self.pre["signature"]))
        sig[17] ^= 0x10
        with self.assertRaisesRegex(im.Unverified, "signature"):
            self.pointer({**self.pre, "signature": base64.b64encode(bytes(sig)).decode()}, "pre", self.inside)

    def test_resigned_payload_with_old_signature_is_refused(self):
        moved = {**self.pre_body, "expires": self.pre_body["expires"] + 86400 * 365}
        forged = {**self.pre, "payload": base64.b64encode(json.dumps(moved).encode()).decode()}
        with self.assertRaisesRegex(im.Unverified, "signature"):
            self.pointer(forged, "pre", self.inside)

    def test_pointer_for_another_selector_is_refused(self):
        # A genuine pre pointer served as the stable or canary pointer must not select its tag.
        for selector in ("stable", "canary"):
            with self.assertRaises(im.Unverified):
                self.pointer(self.pre, selector, self.inside)

    def test_record_under_another_digest_is_refused(self):
        tag = self.pre_body["tag"]
        with self.assertRaisesRegex(im.Unverified, "digest"):
            im.verify_record(raw(f"tags/{tag}.json"), self.keys, tag, "0" * 64)

    def test_record_for_another_tag_is_refused(self):
        tag = self.canary_body["tag"]
        with self.assertRaises(im.Unverified):
            im.verify_record(raw(f"tags/{tag}.json"), self.keys, self.pre_body["tag"],
                             self.canary_body["record_sha256"])

    def test_statement_signed_by_an_unauthorized_key_is_refused(self):
        with self.assertRaisesRegex(im.Unverified, "not authorized"):
            im.verify_pointer(encode(self.pre), {}, "pre", self.inside)
        env = envelope(raw("keys.json"))
        with self.assertRaisesRegex(im.Unverified, "root"):
            im.verify_keys(encode({**env, "key_id": self.pre["key_id"]}))

    def test_duplicate_fields_are_refused(self):
        dup = raw("rolling/canary.json").rstrip().rstrip(b"}") + b',"key_id":"' + b"0" * 64 + b'"}'
        with self.assertRaisesRegex(im.Unverified, "duplicate"):
            im.verify_pointer(dup, self.keys, "canary", self.canary_body["valid_from"] + 1)


if __name__ == "__main__":
    unittest.main()
