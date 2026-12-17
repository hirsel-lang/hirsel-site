"""The toolchain pin has one source, and the deploys cannot drift from it.

releases/hirsel-toolchain names the Hirsel release and archive digest the site and the Tour build
with. The Tour's own build (play/Dockerfile) and its curriculum mirror it, because the Tour
workflow deploys on play/ changes only: a pin bump that left play/ alone would ship the site on the
new toolchain and leave the Tour on the old one, and the Tour's post-deploy receipt check would only
catch that after the site was live.
"""

import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def pin() -> dict[str, str]:
    text = (ROOT / "releases" / "hirsel-toolchain").read_text()
    return dict(re.findall(r"^(HIRSEL_RELEASE(?:_SHA256)?)=(\S+)$", text, re.M))


class PinTest(unittest.TestCase):
    def test_tour_build_and_curriculum_mirror_the_pin(self):
        p = pin()
        dockerfile = (ROOT / "play" / "Dockerfile").read_text()
        args = dict(re.findall(r"^ARG (HIRSEL_\w+)=(\S+)$", dockerfile, re.M))
        self.assertEqual("v" + args.get("HIRSEL_VERSION", ""), p["HIRSEL_RELEASE"])
        self.assertEqual(args.get("HIRSEL_ARCHIVE_SHA256"), p["HIRSEL_RELEASE_SHA256"])
        curriculum = json.loads((ROOT / "play" / "curriculum.json").read_text())
        self.assertEqual(curriculum["toolchain"], p["HIRSEL_RELEASE"])

    def test_no_other_tracked_file_restates_the_digest(self):
        digest = pin()["HIRSEL_RELEASE_SHA256"]
        files = subprocess.run(["git", "grep", "--untracked", "-l", "-F", digest], cwd=ROOT,
                               capture_output=True, text=True).stdout.split()
        self.assertEqual(sorted(files), ["play/Dockerfile", "releases/hirsel-toolchain"])

    def test_tour_deploy_uses_only_its_own_token(self):
        tour = (ROOT / ".github" / "workflows" / "tour.yml").read_text()
        site = (ROOT / ".github" / "workflows" / "deploy.yml").read_text()
        self.assertIn("secrets.FLY_PLAY_API_TOKEN", tour)
        self.assertNotIn("secrets.FLY_API_TOKEN", tour)
        self.assertNotIn("FLY_PLAY_API_TOKEN", site)
        self.assertNotIn("hirsel-play", site)


if __name__ == "__main__":
    unittest.main()
