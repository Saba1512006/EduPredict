import unittest
import json
import os
import tempfile
from pathlib import Path

TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_teacher_api.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["SECRET_KEY"] = "teacher-api-test-key-not-for-production"

from main import app
import database
from config import Config
from orm import dispose_engines

class TestTeacherAPI(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.LOCAL_AUDIT_LOG_PATH = str(
            Path(tempfile.gettempdir()) / "edupredict_teacher_api_audit.json"
        )
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass
        try:
            Path(Config.LOCAL_AUDIT_LOG_PATH).unlink()
        except FileNotFoundError:
            pass
        database.init_db(seed_demo=True)
        cls.client = app.test_client()
        
        # Authenticate and retrieve bearer token
        print("Authenticating test teacher...")
        res = cls.client.post('/api/auth/login', json={
            "email": Config.DEMO_TEACHER_EMAIL,
            "password": Config.DEMO_TEACHER_PASSWORD
        })
        data = json.loads(res.data.decode('utf-8'))
        if res.status_code != 200:
            raise AssertionError(f"Teacher login failed: {res.status_code} {data}")
        cls.token = data.get('token')
        cls.headers = {
            "Authorization": f"Bearer {cls.token}",
            "Content-Type": "application/json"
        }

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        for suffix in ("", "-wal", "-shm"):
            try:
                Path(f"{TEST_DATABASE}{suffix}").unlink()
            except FileNotFoundError:
                pass
        try:
            Path(Config.LOCAL_AUDIT_LOG_PATH).unlink()
        except FileNotFoundError:
            pass
        
    def test_dashboard_summary(self):
        """Verify dashboard-summary endpoint response."""
        res = self.client.get('/api/v1/teacher/dashboard-summary', headers=self.headers)
        self.assertEqual(res.status_code, 200, res.get_json())
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertIn('kpis', data['data'])
        self.assertIn('schedule', data['data'])

    def test_get_classes(self):
        """Verify teacher classes endpoint response."""
        res = self.client.get('/api/v1/teacher/classes', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertGreater(len(data['data']), 0)
        self.assertEqual(data['data'][0]['course_code'], 'CS-302')

    def test_get_course_roster(self):
        """Verify roster endpoint responds with student list for assigned course."""
        res = self.client.get('/api/v1/teacher/classes/CS-302/roster', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertGreater(len(data['data']), 0)
        self.assertEqual(data['data'][0]['student_id'], 'ST1004')

    def test_roster_forbidden_scope(self):
        """Verify access forbidden for unassigned course roster."""
        res = self.client.get('/api/v1/teacher/classes/MGMT-101/roster', headers=self.headers)
        self.assertEqual(res.status_code, 403)

    def test_get_attendance_sessions(self):
        """Verify attendance sessions endpoint responds."""
        res = self.client.get('/api/v1/teacher/attendance/CS-302/sessions', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_pending_attendance(self):
        """Verify pending attendance list endpoint responds."""
        res = self.client.get('/api/v1/teacher/attendance/pending', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_gradebook(self):
        """Verify gradebook components and marks grid endpoint responds."""
        res = self.client.get('/api/v1/teacher/gradebook/CS-302', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertIn('components', data['data'])
        self.assertIn('gradebook', data['data'])

    def test_get_assignments(self):
        """Verify assignments list endpoint responds."""
        res = self.client.get('/api/v1/teacher/assignments/CS-302', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_ml_insights_at_risk(self):
        """Verify AI student risk prediction lists endpoint responds."""
        res = self.client.get('/api/v1/teacher/insights/CS-302/at-risk', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_ml_insights_anomalies(self):
        """Verify diagnostic anomalies lists endpoint responds."""
        res = self.client.get('/api/v1/teacher/insights/CS-302/anomalies', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_leave_requests_pending(self):
        """Verify leave request queues endpoint responds."""
        res = self.client.get('/api/v1/teacher/leave-requests/pending', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

    def test_get_reports_performance(self):
        """Verify average class GPAs performance report endpoint responds."""
        res = self.client.get('/api/v1/teacher/reports/CS-302/performance', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])

if __name__ == "__main__":
    unittest.main()
