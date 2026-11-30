"""Release channel selection and refusal laws."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import release_channels as channels


def release(directory, tag, published, *, hosts=channels.TARGETS):
    path = directory / f"{tag}.json"
    path.write_bytes(f"envelope for {tag}".encode())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    body = dict(tag=tag, commit=digest[:40], published_at=published, sums_sha256="c" * 64,
                hosts=[dict(host=host, name=f"hirsel-{tag}-{host}.tar.gz", sha256="d" * 64, size=20,
                            assets=[]) for host in hosts])
    body["sums_sha256"] = hashlib.sha256(checksums(body)).hexdigest()
    return channels.Release(path, body, digest)


def checksums(record):
    return "".join(f"{row['sha256']}  {row['name']}\n" for row in record["hosts"]).encode()


class ReleaseChannelsTest(unittest.TestCase):
    def test_promotion_recomputes_semver_pointers_from_all_accepted_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            tags = ["v1.1.0-rc.2", "v1.1.0-rc.10+a", "v1.1.0-rc.10+b", "v1.0.0", "v0.9.0"]
            records = {tag: release(root, tag, i + 1) for i, tag in enumerate(tags)}
            chosen = channels.select(records, commits=True)
            self.assertEqual({selector: chosen[selector].record["tag"] for selector in
                              ("stable", "latest", "pre", "1.0", "0.9")},
                             dict(stable=tags[3], latest=tags[2], pre=tags[2], **{"1.0": tags[3], "0.9": tags[4]}))
            commit = records[tags[2]].record["commit"]
            self.assertEqual(channels.pointer_path(f"commit:{commit}"),
                             f"releases/v2/commits/{commit[:2]}/{commit}.json")
            self.assertIsNone(json.loads(channels.catalog({tags[2]: records[tags[2]]}))["stable"])
            self.assertEqual(json.loads(channels.catalog(records))["latest"],
                             dict(tag=tags[2], sums_sha256=records[tags[2]].record["sums_sha256"]))

    def test_invalid_publication_preserves_the_previous_catalog(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            old = release(root, "v1.0.0", 20)
            good = release(root, "v1.1.0", 30)
            late = release(root, "v2.0.0", 19)
            partial = release(root, "v1.2.0", 40, hosts=channels.TARGETS[:1])
            records = {row.record["tag"]: row for row in (old, good, late, partial)}
            state = root / channels.STATE
            previous = b'{"sequence":17}\n'
            state.write_bytes(previous)
            checkpoint = dict(sequence=17, issued=100, accepted=[old.record["tag"]], pointers={})
            refuse = HTTPError("https://github.com/", 404, "upload missing", {}, None)
            verifier = Mock()
            verifier.sign.side_effect = ValueError("signing refused")
            cases = [
                ("failed build", "v3.0.0", None, "no verified staged record"),
                ("incomplete host record", "v1.2.0", None, "qualified host"),
                ("out of order", "v2.0.0", None, "out of order"),
                ("partial upload", "v1.1.0", refuse, "upload missing"),
                ("signing failed", "v1.1.0", None, "signing refused"),
            ]
            for case, tag, upload_error, reason in cases:
                def asset_head(url, limit, *, method):
                    if upload_error and channels.TARGETS[1] in url:
                        raise upload_error
                    return b"", {"Content-Length": "20"}

                with (self.subTest(case=case),
                      patch.object(channels, "load", return_value=(records, checkpoint)),
                      patch.object(channels, "release_asset", return_value=checksums(good.record)),
                      patch.object(channels, "fetch", side_effect=asset_head),
                      patch.object(channels, "verify_live_file"),
                      self.assertRaisesRegex((ValueError, HTTPError), reason)):
                    try:
                        channels.promote(root, verifier, tag, "key-path", False)
                    finally:
                        self.assertEqual(state.read_bytes(), previous)
            verifier.sign.assert_called_once()

    def test_deploy_refuses_an_older_or_reused_live_sequence(self):
        candidate = {channels.CHANNELS: (b"candidate", channels.CACHE_CONTROL)}
        for sequence, body, tag, refusal in [
            (16, b"former", channels.etag(b"former"), "lower"),
            (17, b"different", channels.etag(b"candidate"), "replace"),
            (17, b"candidate", channels.etag(b"different"), "replace"),
            (17, b"candidate", channels.etag(b"candidate"), None),
            (17, b"candidate", "W/" + channels.etag(b"candidate"), None),
            (18, b"candidate", channels.etag(b"candidate"), None),
        ]:
            headers = {channels.SEQUENCE_HEADER: "17", "ETag": tag}
            with (self.subTest(sequence=sequence, body=body, tag=tag),
                  patch.object(channels, "render", return_value=(candidate, sequence)),
                  patch.object(channels, "fetch", return_value=(body, headers))):
                if refusal:
                    with self.assertRaisesRegex(ValueError, refusal):
                        channels.verify_forward(Path("."), None)
                else:
                    channels.verify_forward(Path("."), None)



if __name__ == "__main__":
    unittest.main()
