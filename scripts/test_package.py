import base64
import http.server
import json
from pathlib import Path
import sys
import tarfile
import tempfile
import threading
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
import package

TEST_REVISION = "0123456789abcdef0123456789abcdef01234567"
TEST_BASE_URL = "https://releases.example.invalid/plugins/codex"
TEST_SEED = bytes(range(32))
TEST_SEED_B64 = base64.b64encode(TEST_SEED).decode("ascii")
TEST_KEY_ID = "codex-release-2026"


def build_mock_client_root(root_dir):
    client_dir = Path(root_dir)
    file_contents = {
        "client/dist/web.js": b'register({id:"codex",factory(){return {web:true};}});\n',
        "client/dist/native.js": b'register({id:"codex",factory(){return {native:true};}});\n',
    }
    for rel_path, raw_bytes in file_contents.items():
        target = client_dir / rel_path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw_bytes)

    def describe(rel_path):
        raw_bytes = file_contents[rel_path]
        return [
            {
                "path": rel_path,
                "sha256": package.sha(raw_bytes),
                "size": len(raw_bytes),
                "mediaType": "text/javascript; charset=utf-8",
            }
        ]

    metadata = {
        "schema": package.CLIENT_BUILD_SCHEMA,
        "modules": [
            {
                "id": "codex",
                "platform": "web",
                "entry": "client/dist/web.js",
                "inject": ["react", "react/jsx-runtime", "@liyanlabs/plugin-ui"],
                "files": describe("client/dist/web.js"),
            },
            {
                "id": "codex",
                "platform": "native",
                "entry": "client/dist/native.js",
                "inject": ["react", "react/jsx-runtime", "react-native", "@liyanlabs/plugin-ui"],
                "files": describe("client/dist/native.js"),
            },
        ],
    }
    (client_dir / "client-build.json").write_bytes(package.encode(metadata))
    return client_dir


def build_mock_binary(bin_dir, platform, arch):
    directory = Path(bin_dir)
    directory.mkdir(parents=True, exist_ok=True)
    suffix = ".exe" if platform == "windows" else ""
    provider_path = directory / f"liyanlabs-plugin-codex-{platform}-{arch}{suffix}"
    provider_path.write_bytes(f"provider-binary:{platform}:{arch}".encode("utf-8"))
    return provider_path


class Ed25519Tests(unittest.TestCase):
    def test_rfc8032_vectors(self):
        vectors = [
            (
                "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60",
                "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
                "",
                "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155"
                "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
            ),
            (
                "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb",
                "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
                "72",
                "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da"
                "085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00",
            ),
            (
                "c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7",
                "fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025",
                "af82",
                "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac"
                "18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a",
            ),
        ]
        for seed_hex, pub_hex, msg_hex, sig_hex in vectors:
            seed = bytes.fromhex(seed_hex)
            expected_pub = bytes.fromhex(pub_hex)
            message = bytes.fromhex(msg_hex)
            expected_sig = bytes.fromhex(sig_hex)
            actual_pub = package.ed25519_public_key(seed)
            self.assertEqual(actual_pub, expected_pub)
            actual_sig = package.ed25519_sign(seed, message)
            self.assertEqual(actual_sig, expected_sig)
            self.assertTrue(package.ed25519_verify(actual_pub, message, actual_sig))
            tampered = bytes([actual_sig[0] ^ 1]) + actual_sig[1:]
            self.assertFalse(package.ed25519_verify(actual_pub, message, tampered))
            self.assertFalse(package.ed25519_verify(actual_pub, message + b"x", actual_sig))


class PackagingTests(unittest.TestCase):
    def test_package_all_four_targets_and_determinism(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            client_root = build_mock_client_root(tmp_root / "client")
            output_first = tmp_root / "out-first"
            output_second = tmp_root / "out-second"
            committed_tools = (package.PLUGIN_ROOT / "tools.json").read_bytes()
            committed_icon = (package.PLUGIN_ROOT / "assets/icon.png").read_bytes()
            author_hashes = {}

            for platform, arch in sorted(package.TARGETS):
                provider_bin = build_mock_binary(tmp_root / "bins", platform, arch)
                plan_first = package.package_target(
                    provider_binary=provider_bin,
                    platform=platform,
                    arch=arch,
                    revision=TEST_REVISION,
                    output_dir=output_first,
                    client_root=client_root,
                    base_url=TEST_BASE_URL,
                )
                plan_second = package.package_target(
                    provider_binary=provider_bin,
                    platform=platform,
                    arch=arch,
                    revision=TEST_REVISION,
                    output_dir=output_second,
                    client_root=client_root,
                    base_url=TEST_BASE_URL,
                )
                self.assertEqual(plan_first.read_bytes(), plan_second.read_bytes())
                plan_data = json.loads(plan_first.read_bytes())
                self.assertEqual(
                    (output_first / plan_data["package"]).read_bytes(),
                    (output_second / plan_data["package"]).read_bytes(),
                )
                self.assertEqual(
                    (output_first / plan_data["manifest"]).read_bytes(),
                    (output_second / plan_data["manifest"]).read_bytes(),
                )

                envelope = plan_data["presentation"]["envelope"]
                author_hashes[(platform, arch)] = envelope["authorSha256"]
                expected_provider = (
                    "bin/liyanlabs-plugin-codex.exe" if platform == "windows" else "bin/liyanlabs-plugin-codex"
                )
                self.assertEqual(envelope["entrypoints"][0]["path"], expected_provider)
                self.assertEqual(envelope["entrypoints"][0]["capability"], "local_provider")
                self.assertEqual(envelope["entrypoints"][0]["protocolVersion"], "plugin-provider/1")
                self.assertNotIn("cli", envelope)

                resources = plan_data["presentation"]["resources"]
                self.assertEqual(
                    [item["path"] for item in resources],
                    ["assets/icon.png", "plugin.json", "tools.json"],
                )
                resource_map = {
                    item["path"]: base64.b64decode(item["contentBase64"], validate=True) for item in resources
                }
                self.assertEqual(resource_map["tools.json"], committed_tools)
                self.assertEqual(resource_map["assets/icon.png"], committed_icon)

                packaged_author = json.loads(resource_map["plugin.json"])
                ext = packaged_author["extensions"]["com.liyanlabs"]
                self.assertNotIn("nativeRuntime", ext)
                provider_decl = ext["localProviders"][0]
                self.assertEqual(provider_decl["entrypoint"]["path"], expected_provider)
                self.assertEqual(provider_decl["connectionModes"], ["none"])
                self.assertNotIn("configuration", provider_decl)
                self.assertEqual(
                    provider_decl["lifecycle"],
                    {"mode": "persistent", "idleTimeoutSeconds": 900},
                )
                self.assertTrue(
                    all(module.get("hasSettingsPage") is True for module in ext["clientModules"])
                )

                with tarfile.open(output_first / plan_data["package"], "r:gz") as archive:
                    modes = {member.name: member.mode for member in archive.getmembers()}
                    self.assertEqual(modes[expected_provider], 0o700)
                    self.assertEqual(modes["plugin.json"], 0o600)
                    self.assertEqual(modes["tools.json"], 0o600)
                    self.assertNotIn("configuration.json", modes)
                    self.assertEqual(modes["package-manifest.json"], 0o600)

            self.assertEqual(author_hashes[("darwin", "arm64")], author_hashes[("darwin", "x64")])
            self.assertEqual(author_hashes[("darwin", "arm64")], author_hashes[("linux", "x64")])
            self.assertNotEqual(author_hashes[("darwin", "arm64")], author_hashes[("windows", "x64")])

    def test_verify_rejects_tampered_artifacts_and_presentation(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            client_root = build_mock_client_root(tmp_root / "client")
            output_dir = tmp_root / "out"
            provider_bin = build_mock_binary(tmp_root / "bins", "linux", "x64")
            plan_path = package.package_target(
                provider_binary=provider_bin,
                platform="linux",
                arch="x64",
                revision=TEST_REVISION,
                output_dir=output_dir,
                client_root=client_root,
                base_url=TEST_BASE_URL,
            )
            original_plan = json.loads(plan_path.read_bytes())

            tampered_plan = json.loads(plan_path.read_bytes())
            tampered_plan["presentation"]["resources"] = [
                item for item in tampered_plan["presentation"]["resources"] if item["path"] != "tools.json"
            ]
            plan_path.write_bytes(package.encode(tampered_plan))
            with self.assertRaises(ValueError):
                package.verify_plan(plan_path, base_url=TEST_BASE_URL)

            plan_path.write_bytes(package.encode(original_plan))
            archive_path = output_dir / original_plan["package"]
            original_archive = archive_path.read_bytes()
            archive_path.write_bytes(original_archive[:-1] + bytes([original_archive[-1] ^ 1]))
            with self.assertRaises(ValueError):
                package.verify_plan(plan_path, base_url=TEST_BASE_URL)
            archive_path.write_bytes(original_archive)
            package.verify_plan(plan_path, base_url=TEST_BASE_URL)

    def test_package_rejects_invalid_inputs(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            client_root = build_mock_client_root(tmp_root / "client")
            provider_bin = build_mock_binary(tmp_root / "bins", "linux", "x64")
            with self.assertRaises(ValueError):
                package.package_target(
                    provider_binary=provider_bin,
                    platform="linux",
                    arch="arm64",
                    revision=TEST_REVISION,
                    output_dir=tmp_root / "out1",
                    client_root=client_root,
                    base_url=TEST_BASE_URL,
                )
            with self.assertRaises(ValueError):
                package.package_target(
                    provider_binary=provider_bin,
                    platform="linux",
                    arch="x64",
                    revision="not-a-sha",
                    output_dir=tmp_root / "out2",
                    client_root=client_root,
                    base_url=TEST_BASE_URL,
                )
            with self.assertRaises(ValueError):
                package.package_target(
                    provider_binary=provider_bin,
                    platform="linux",
                    arch="x64",
                    revision=TEST_REVISION,
                    output_dir=tmp_root / "out3",
                    client_root=client_root,
                    base_url=TEST_BASE_URL,
                    version_override="9.9.9",
                )
            with self.assertRaises(ValueError):
                package.package_target(
                    provider_binary=provider_bin,
                    platform="linux",
                    arch="x64",
                    revision=TEST_REVISION,
                    output_dir=tmp_root / "out4",
                    client_root=client_root,
                    base_url="",
                )


class AssembleAndPublishTests(unittest.TestCase):
    def package_all_targets(self, tmp_root):
        client_root = build_mock_client_root(tmp_root / "client")
        output_dir = tmp_root / "plans"
        for platform, arch in sorted(package.TARGETS):
            provider_bin = build_mock_binary(tmp_root / "bins", platform, arch)
            package.package_target(
                provider_binary=provider_bin,
                platform=platform,
                arch=arch,
                revision=TEST_REVISION,
                output_dir=output_dir,
                client_root=client_root,
                base_url=TEST_BASE_URL,
            )
        return output_dir

    def test_assemble_signs_and_verifies_admission(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            plans_dir = self.package_all_targets(tmp_root)
            admission_path = tmp_root / "admission.json"
            admission = package.assemble_admission(
                plans_dir=plans_dir,
                output_path=admission_path,
                base_url=TEST_BASE_URL,
                key_id=TEST_KEY_ID,
                signing_seed_b64=TEST_SEED_B64,
                issued_at="2026-12-23T00:00:00Z",
                expires_at="2027-12-23T00:00:00Z",
            )
            self.assertTrue(admission_path.is_file())
            document = admission["document"]
            self.assertEqual(document["schema"], package.ADMISSION_SCHEMA)
            self.assertEqual(
                [f"{item['platform']}/{item['arch']}" for item in document["artifacts"]],
                ["darwin/arm64", "darwin/x64", "linux/x64", "windows/x64"],
            )
            self.assertEqual(document["presentation"]["envelope"]["platform"], "darwin")
            self.assertEqual(document["presentation"]["envelope"]["arch"], "arm64")

            identity = admission["signature"]["identity"]
            expected_digest = package.sha(package.encode(document))
            self.assertEqual(identity["PluginKey"], "com.liyanlabs.codex")
            self.assertEqual(identity["PublisherID"], "LiyanLabs")
            self.assertEqual(identity["DigestSHA256"], expected_digest)
            self.assertEqual(identity["PluginSchemaVersion"], "1.0.0")
            self.assertEqual(identity["ExtensionSchemaVersion"], "2.0.0")
            self.assertEqual(identity["IssuedAt"], "2026-12-23T00:00:00Z")
            self.assertEqual(identity["ExpiresAt"], "2027-12-23T00:00:00Z")
            self.assertEqual(identity["KeyID"], TEST_KEY_ID)

            sig_bytes = base64.b64decode(admission["signature"]["signature"], validate=True)
            self.assertEqual(len(sig_bytes), 64)
            public_key = package.ed25519_public_key(TEST_SEED)
            payload = package.encode_release_identity(identity)
            self.assertTrue(package.ed25519_verify(public_key, payload, sig_bytes))

    def test_assemble_rejects_incomplete_targets_or_bad_seed(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            plans_dir = self.package_all_targets(tmp_root)
            with self.assertRaises(ValueError):
                package.assemble_admission(
                    plans_dir=plans_dir,
                    base_url=TEST_BASE_URL,
                    key_id=TEST_KEY_ID,
                    signing_seed_b64=base64.b64encode(b"too-short").decode("ascii"),
                )
            linux_plan_path = plans_dir / "linux-x64.plan.json"
            original_linux_plan = linux_plan_path.read_bytes()
            tampered_plan = json.loads(original_linux_plan)
            tampered_plan["presentation"]["packageDigest"] = "0" * 64
            linux_plan_path.write_bytes(package.encode(tampered_plan))
            with self.assertRaises(ValueError):
                package.assemble_admission(
                    plans_dir=plans_dir,
                    base_url=TEST_BASE_URL,
                    key_id=TEST_KEY_ID,
                    signing_seed_b64=TEST_SEED_B64,
                )
            linux_plan_path.write_bytes(original_linux_plan)
            (plans_dir / "windows-x64.plan.json").unlink()
            with self.assertRaises(ValueError):
                package.assemble_admission(
                    plans_dir=plans_dir,
                    base_url=TEST_BASE_URL,
                    key_id=TEST_KEY_ID,
                    signing_seed_b64=TEST_SEED_B64,
                )

    def test_publish_http_roundtrip_and_failures(self):
        with tempfile.TemporaryDirectory() as tmp_name:
            tmp_root = Path(tmp_name)
            plans_dir = self.package_all_targets(tmp_root)
            admission = package.assemble_admission(
                plans_dir=plans_dir,
                base_url=TEST_BASE_URL,
                key_id=TEST_KEY_ID,
                signing_seed_b64=TEST_SEED_B64,
            )
            expected_digest = admission["signature"]["identity"]["DigestSHA256"]
            recorded = {}
            response_plan = {
                "status": 200,
                "headers": {},
                "body": {
                    "plugin_key": admission["document"]["pluginKey"],
                    "version": admission["document"]["version"],
                    "digest_sha256": expected_digest,
                    "catalog_available": True,
                    "security_state": "available",
                },
            }

            class AdmissionHandler(http.server.BaseHTTPRequestHandler):
                def do_POST(self):
                    length = int(self.headers.get("Content-Length", "0"))
                    recorded["path"] = self.path
                    recorded["secret"] = self.headers.get("X-Admin-Secret")
                    recorded["content_type"] = self.headers.get("Content-Type")
                    recorded["body"] = json.loads(self.rfile.read(length))
                    self.send_response(response_plan["status"])
                    for header_name, header_value in response_plan["headers"].items():
                        self.send_header(header_name, header_value)
                    encoded_body = json.dumps(response_plan["body"]).encode("utf-8")
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(encoded_body)))
                    self.end_headers()
                    self.wfile.write(encoded_body)

                def log_message(self, format_str, *args):
                    del format_str, args

            server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), AdmissionHandler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                origin = f"http://127.0.0.1:{server.server_port}"
                result = package.publish_admission(admission, origin, "test-admin-secret")
                self.assertEqual(recorded["path"], "/liyanlabs/api/v1/plugins/catalog/admissions")
                self.assertEqual(recorded["secret"], "test-admin-secret")
                self.assertEqual(recorded["body"], admission)
                self.assertTrue(result["catalog_available"])

                response_plan["status"] = 302
                response_plan["headers"] = {"Location": f"{origin}/redirected"}
                with self.assertRaises(ValueError):
                    package.publish_admission(admission, origin, "test-admin-secret")

                response_plan["status"] = 403
                response_plan["headers"] = {}
                response_plan["body"] = {"error": "untrusted"}
                with self.assertRaises(RuntimeError):
                    package.publish_admission(admission, origin, "test-admin-secret")
            finally:
                server.shutdown()
                server.server_close()


if __name__ == "__main__":
    unittest.main()
