"""Release channel selection and refusal laws."""
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "tools"))
import release_channels as channels


def checksum(data):
    return hashlib.sha256(data).hexdigest()


class ReleaseChannelsTest(unittest.TestCase):
    def test_promotion_recomputes_semver_pointers_from_all_accepted_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            records, output = root / "records", root / "site"
            output.mkdir()
            (output / "_headers").write_text("/install.sh\n  Cache-Control: no-cache\n")

            def accept(tag, digest):
                channels.write_record(records / f"{tag}.json", dict(
                    tag=tag, commit="a" * 40, sums_sha256=digest * 64, validation_run=10,
                    hosts={channels.TARGETS[0]: dict(archive_sha256="b" * 64, validation_job=12)},
                ))

            for tag, digest in [("v1.1.0-rc.10+b", "f"), ("v1.1.0-rc.2", "e"), ("v1.1.0-rc.10+a", "d")]:
                accept(tag, digest)
            channels.populate(output, records, "v1.1.0-rc.10+b")
            first = json.loads((output / channels.CATALOG).read_bytes())
            self.assertIsNone(first["stable"])
            self.assertEqual(first["latest"], {"tag": "v1.1.0-rc.10+b", "sums_sha256": "f" * 64})
            accept("v1.0.0", "c")
            accept("v0.9.0", "b")
            channels.populate(output, records, "v1.1.0-rc.10+b")
            body = (output / channels.CATALOG).read_bytes()
            after = json.loads(body)
            self.assertEqual(after["latest"], first["latest"])
            self.assertEqual(after["stable"], {"tag": "v1.0.0", "sums_sha256": "c" * 64})
            self.assertIn(f'ETag: "{checksum(body)}"', (output / "_headers").read_text())
            with self.assertRaisesRegex(ValueError, "refusing to replace"):
                accept("v1.0.0", "0")
            self.assertEqual(channels.catalog(records), body)

    def test_invalid_publication_preserves_the_previous_catalog(self):
        tag = "v2.0.0"
        with tempfile.TemporaryDirectory() as tmp:
            records = Path(tmp)
            good = dict(tag="v1.0.0", commit="a" * 40, sums_sha256="b" * 64, validation_run=10,
                        hosts={channels.TARGETS[0]: dict(archive_sha256="c" * 64, validation_job=12)})
            channels.write_record(records / "v1.0.0.json", good)
            before = channels.catalog(records)
            script = b"#!/bin/sh\n"
            payloads = {"install.sh": script}
            targets = ("x86_64-unknown-linux-gnu", "aarch64-apple-darwin", "aarch64-unknown-linux-gnu")
            for host in targets:
                for name in (f"hirsel-{tag}-{host}.tar.gz", f"hirsel-fixtures-{tag}-{host}.tar.gz",
                             f"hirsel-install-{host}"):
                    payloads[name] = name.encode()
            sums = "".join(f"{checksum(data)}  {name}\n" for name, data in payloads.items()).encode()
            assets = [dict(name=name, digest=f"sha256:{checksum(data)}", state="uploaded")
                      for name, data in dict(payloads, SHA256SUMS=sums).items()]
            for digest in ("a" * 64, "b" * 64):
                for suffix in ("profdata", "fdata"):
                    assets.append(dict(name=f"{digest}.{suffix}", digest=f"sha256:{digest}", state="uploaded"))
            release = dict(tag_name=tag, draft=False, published_at="2026-01-01",
                           prerelease=False, assets=assets)
            jobs = dict(zip(targets, (23, 24, 25)))
            evidence = dict(v=1, tag=tag, managed=True, sums_sha256=checksum(sums),
                            hosts={host: checksum(payloads[f"hirsel-{tag}-{host}.tar.gz"])
                                   for host in targets})
            with patch.object(channels, "api", side_effect=lambda path: release if "releases/" in path else {"sha": "a" * 40}), \
                    patch.object(channels, "release_jobs", return_value=(jobs, evidence)) as validate, \
                    patch.object(channels, "release_asset", side_effect=lambda _, name: sums if name == "SHA256SUMS" else script):
                accepted = channels.record(tag, 20, False)
                self.assertEqual(accepted["sums_sha256"], checksum(sums))
                self.assertEqual(accepted["hosts"]["aarch64-unknown-linux-gnu"],
                                 {"archive_sha256": evidence["hosts"]["aarch64-unknown-linux-gnu"],
                                  "validation_job": 25})
                for case in ("draft", "failed host", "unsupported inventory", "missing profile",
                             "bad sums", "unpublished", "wrong designation", "changed since validation"):
                    released = assets
                    if case == "unsupported inventory":
                        released = assets[:-5] + assets[-4:]
                    if case == "missing profile":
                        released = assets[:-1]
                    release.update(draft=case == "draft", assets=released,
                                   published_at=None if case == "unpublished" else "2026-01-01",
                                   prerelease=case == "wrong designation")
                    qualified = dict(evidence, sums_sha256="0" * 64) if case == "changed since validation" else evidence
                    passed = {host: jobs[host] for host in targets[:2]} if case == "failed host" else jobs
                    validate.return_value = passed, qualified
                    good_sums = sums
                    if case == "bad sums":
                        sums += b"altered\n"
                    with self.subTest(case=case), self.assertRaises(ValueError):
                        channels.write_record(records / f"{tag}.json", channels.record(tag, 20, False))
                    sums = good_sums
                    self.assertEqual(channels.catalog(records), before)


if __name__ == "__main__":
    unittest.main()
