import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("package_release", Path(__file__).with_name("package-release.py"))
pack = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pack)


class ReleasePackaging(unittest.TestCase):
    def test_package_and_reject_corruption(self):
        source = "a" * 40
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / pack.FOLDER
            (folder / "resources/app").mkdir(parents=True)
            (folder / "resources/app/package.json").write_text(json.dumps({"version": pack.VERSION}), encoding="utf-8")
            (folder / "BUILD-INFO.txt").write_text(f"Windows {pack.VERSION} x64; source {source}", encoding="utf-8")
            (folder / "SMOKE-TEST.txt").write_text("\n".join(pack.REQUIRED_SMOKE), encoding="utf-8")
            (folder / "Last Light Survival.exe").write_bytes(b"test executable fixture")
            manifest = [f"{pack.file_digest(p)}  {p.relative_to(folder).as_posix()}" for p in sorted(folder.rglob("*")) if p.is_file()]
            (folder / "SHA256SUMS.txt").write_text("\n".join(manifest), encoding="utf-8")
            dest = pack.package(folder, root / "release", source)
            self.assertTrue(dest.is_file())
            self.assertEqual((dest.parent / (dest.name + ".sha256")).read_text().split()[0], pack.file_digest(dest))
            with zipfile.ZipFile(dest) as zf:
                self.assertEqual(zf.read(pack.FOLDER + "/Last Light Survival.exe"), b"test executable fixture")
            with self.assertRaises(FileExistsError):
                pack.package(folder, root / "release", source)
            with self.assertRaises(ValueError):
                pack.package(folder, root / "wrong-source", "b" * 40)
            (folder / "Last Light Survival.exe").write_bytes(b"modified")
            with self.assertRaises(ValueError):
                pack.package(folder, root / "corrupt", source)
            (folder / "Last Light Survival.exe").write_bytes(b"test executable fixture")
            (folder / "extra.txt").write_text("untracked", encoding="utf-8")
            with self.assertRaises(ValueError):
                pack.package(folder, root / "extra", source)
            (folder / "extra.txt").unlink()
            (folder / "test.gguf").write_bytes(b"no test models in a release")
            with self.assertRaises(ValueError):
                pack.package(folder, root / "fixture", source)


if __name__ == "__main__":
    unittest.main()
