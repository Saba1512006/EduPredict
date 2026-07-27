import sys
import io
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')
import os
import json
import unittest
from unittest.mock import patch, MagicMock

# Import backend modules to verify structure
import config
import database
import ml_engine
from orm import dispose_engines

class TestEduPredictBackend(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        # Use a separate test database path to avoid polluting real db
        dispose_engines()
        config.Config.DATABASE_URL = None
        config.Config.DATABASE_PATH = "test_edupredict.db"
        for suffix in ("", "-wal", "-shm"):
            try:
                os.remove(f"test_edupredict.db{suffix}")
            except FileNotFoundError:
                pass
        print("🔧 Setting up Test Database...")
        # Seed only this disposable test database. Runtime auto-seeding remains disabled.
        database.init_db(seed_demo=True)

    @classmethod
    def tearDownClass(cls):
        # Clean up test database
        dispose_engines()
        if os.path.exists("test_edupredict.db"):
            try:
                os.remove("test_edupredict.db")
                print("🗑️ Cleaned up Test Database.")
            except Exception as e:
                print(f"⚠️ Clean-up warning: {e}")

    def test_database_seeding(self):
        """Verify default users are seeded and roles are correct."""
        admin = database.get_user_by_email("admin@edupredict.com")
        self.assertIsNotNone(admin)
        self.assertEqual(admin['role'], 'super_admin')
        
        teacher = database.get_user_by_email("teacher@edupredict.com")
        self.assertIsNotNone(teacher)
        self.assertEqual(teacher['role'], 'faculty_teacher')
        
        student = database.get_user_by_email("student@edupredict.com")
        self.assertIsNotNone(student)
        self.assertEqual(student['role'], 'student')

    def test_verify_user_credentials(self):
        """Test authentication verification with hashed passwords."""
        # Correct credentials
        user = database.verify_user(
            config.Config.DEMO_ADMIN_EMAIL,
            config.Config.DEMO_ADMIN_PASSWORD,
        )
        self.assertIsNotNone(user)
        self.assertEqual(user['name'], "Super Admin")
        
        # Incorrect credentials
        bad_user = database.verify_user(
            config.Config.DEMO_ADMIN_EMAIL, "WrongPassword"
        )
        self.assertIsNone(bad_user)

    def test_user_creation(self):
        """Test adding new teachers and students through DB helper."""
        success, msg = database.create_user(
            email="test_teacher@edupredict.com",
            password="Password@123",
            name="Test Teacher",
            role="faculty_teacher",
            department="Computer Science"
        )
        self.assertTrue(success)
        
        # Duplicate user check
        success2, msg2 = database.create_user(
            email="test_teacher@edupredict.com",
            password="Password@123",
            name="Test Teacher 2",
            role="faculty_teacher",
            department="Computer Science"
        )
        self.assertFalse(success2)
        self.assertIn("exists", msg2)

    def test_ml_single_prediction(self):
        """Test individual student risk prediction features."""
        # Passing realistic numbers
        res = ml_engine.predict_single(
            attendance=95.0,
            study_hours=25.0,
            prev_gpa=3.8,
            lms_logins=80
        )
        self.assertIn("dropout_risk", res)
        self.assertIn("predicted_gpa", res)
        self.assertNotEqual(res['predicted_gpa'], 0.0)

    def test_ml_batch_prediction(self):
        """Test loading and scoring a CSV string mock."""
        csv_data = (
            "student_id,attendance,study_hours,prev_gpa,lms_logins,dropped_out\n"
            "ST5001,92.5,20.0,3.4,65,0\n"
            "ST5002,58.2,8.5,1.8,22,1\n"
            "ST5003,78.0,15.5,2.9,45,0\n"
        )
        results, summary = ml_engine.process_batch_predictions(csv_data)
        
        self.assertEqual(len(results), 3)
        self.assertEqual(summary['total_students'], 3)
        self.assertIn("dropout_rate_percentage", summary)
        
        # Check deterministic department assignment
        for r in results:
            self.assertIn("department", r)
            self.assertIn(r['department'], ml_engine.DEPARTMENTS)

    @patch('routes.get_storage')
    def test_unavailable_storage_keeps_honest_local_resilience_log(self, mock_storage):
        """Unavailable external storage keeps a local log without claiming HDFS."""
        unavailable = MagicMock()
        unavailable.health_check.return_value = {'status': 'unavailable'}
        mock_storage.return_value = unavailable

        from routes import log_to_storage
        test_payload = {"student_id": "ST9999", "action_type": "Counseling"}
        local_log_file = "test_action_logs.json"
        
        # Clean existing local test log file
        if os.path.exists(local_log_file):
            os.remove(local_log_file)
            
        success = log_to_storage(
            logical_path="logs/test_action_logs.jsonl",
            data_dict=test_payload,
            local_fallback_path=local_log_file
        )

        self.assertFalse(success)
        self.assertTrue(os.path.exists(local_log_file))
        
        # Verify written content
        with open(local_log_file, "r") as f:
            content = json.loads(f.read().strip())
        self.assertEqual(content['student_id'], "ST9999")
        unavailable.write_text.assert_not_called()
        
        # Cleanup local file
        os.remove(local_log_file)

if __name__ == '__main__':
    print("🚀 Starting EduPredict Diagnostics Test Suite...")
    unittest.main()
