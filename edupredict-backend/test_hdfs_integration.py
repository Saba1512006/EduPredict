import os
import unittest
import uuid

from config import Config
from storage.factory import get_storage, reset_storage_factory


@unittest.skipUnless(
    os.getenv("RUN_HDFS_INTEGRATION_TESTS", "false").strip().lower() == "true",
    "Set RUN_HDFS_INTEGRATION_TESTS=true only for an authorized real WebHDFS cluster.",
)
class TestRealHdfsIntegration(unittest.TestCase):
    def test_real_write_list_read_checksum_move_and_delete_cycle(self):
        self.assertTrue(Config.HDFS_ENABLED, "HDFS_ENABLED must be true")
        self.assertFalse(
            Config.HDFS_LOCAL_DEMO_ENABLED,
            "Disable Local Demo Storage so this test cannot be mistaken for HDFS.",
        )
        reset_storage_factory()
        storage = get_storage(force_refresh=True)
        self.assertEqual(storage.selected_backend, "hdfs")
        health = storage.health_check(force=True)
        self.assertEqual(health["status"], "connected", health)

        test_id = f"phase6-{uuid.uuid4().hex}"
        test_directory = storage.paths.join("validated", "integration-tests", test_id)
        source = storage.paths.join(test_directory, "source.txt")
        moved = storage.paths.join(test_directory, "moved.txt")
        content = b"EduPredict genuine WebHDFS integration proof\n"
        try:
            storage.make_directory(test_directory)
            upload = storage.upload_bytes(content, source)
            self.assertEqual(storage.read_bytes(source), content)
            self.assertIn("source.txt", [entry["name"] for entry in storage.list_directory(test_directory)])
            self.assertEqual(
                storage.verify_checksum(source, upload["checksum"])["integrity_status"],
                "verified",
            )
            storage.move_path(source, moved)
            self.assertEqual(storage.read_bytes(moved), content)
        finally:
            if storage.exists(test_directory):
                storage.delete_path(test_directory, recursive=True)
        self.assertFalse(storage.exists(test_directory))


if __name__ == "__main__":
    unittest.main()
