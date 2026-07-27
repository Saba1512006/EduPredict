import os
import unittest
import uuid


@unittest.skipUnless(
    os.environ.get("RUN_HADOOP_STREAMING_INTEGRATION_TESTS", "").lower()
    in {"1", "true", "yes"},
    "Set RUN_HADOOP_STREAMING_INTEGRATION_TESTS=true to use real Hadoop Streaming.",
)
class TestRealHadoopStreamingIntegration(unittest.TestCase):
    def test_real_hadoop_streaming_write_read_and_cleanup(self):
        from config import Config
        from mapreduce.service import (
            MapReduceSettings,
            _preview_output,
            _read_output_parts,
            build_hadoop_command,
            hadoop_readiness,
        )
        from storage.factory import get_storage
        import subprocess

        storage = get_storage(force_refresh=True)
        settings = MapReduceSettings.from_config(Config)
        readiness = hadoop_readiness(settings, storage)
        self.assertTrue(readiness["ready"], readiness["reason"])

        unique = uuid.uuid4().hex
        test_root = storage.paths.join(
            "processed", "mapreduce", "integration-tests", unique
        )
        input_path = storage.paths.join(test_root, "input", "validated.csv")
        output_path = storage.paths.join(test_root, "output")
        payload = (
            "student_id,attendance_percentage,assignment_completion_rate,"
            "lms_login_frequency,average_session_duration,engagement_score,"
            "failed_subjects,current_score\n"
            "HDFS-MR-001,90,80,10,30,70,1,85\n"
        ).encode()
        try:
            storage.upload_bytes(payload, input_path)
            command = build_hadoop_command(
                settings=settings,
                job_id=f"mr-integration-{unique[:12]}",
                input_path=input_path,
                output_path=output_path,
            )
            result = subprocess.run(
                command,
                shell=False,
                capture_output=True,
                text=True,
                timeout=settings.timeout_seconds,
                check=False,
            )
            self.assertEqual(result.returncode, 0, result.stderr)
            raw, parts = _read_output_parts(storage, output_path)
            preview, count, input_count = _preview_output(raw, 20)
            self.assertEqual(count, 1)
            self.assertEqual(input_count, 1)
            self.assertEqual(preview[0]["student_id"], "HDFS-MR-001")
            self.assertTrue(parts)
        finally:
            if storage.exists(test_root):
                storage.delete_path(test_root, recursive=True)


if __name__ == "__main__":
    unittest.main()
