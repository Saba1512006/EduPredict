import unittest
import json
import os
import tempfile
from pathlib import Path

TEST_DATABASE = str(Path(tempfile.gettempdir()) / "edupredict_analyst_api.db")
os.environ["DATABASE_PATH"] = TEST_DATABASE
os.environ["SECRET_KEY"] = "analyst-api-test-key-not-for-production"

from main import app
import database
from config import Config
from orm import dispose_engines

class TestAnalystAPI(unittest.TestCase):
    
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.LOCAL_AUDIT_LOG_PATH = str(
            Path(tempfile.gettempdir()) / "edupredict_analyst_api_audit.json"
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
        print("Authenticating test analyst...")
        res = cls.client.post('/api/auth/login', json={
            "email": Config.DEMO_ANALYST_EMAIL,
            "password": Config.DEMO_ANALYST_PASSWORD
        })
        data = json.loads(res.data.decode('utf-8'))
        if res.status_code != 200:
            raise AssertionError(f"Analyst login failed: {res.status_code} {data}")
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
        
    def test_analyst_dashboard(self):
        """Verify analyst command center dashboard telemetry responds."""
        res = self.client.get('/api/v1/analyst/dashboard', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertIn('kpis', data['data'])
        self.assertIn('system_health', data['data'])
        
    def test_analyst_anomalies_list(self):
        """Only verified anomalies are returned unless an admin explicitly audits legacy rows."""
        scan = self.client.post(
            '/api/v1/analyst/anomalies/scan', headers=self.headers
        )
        self.assertIn(scan.status_code, (200, 201), scan.get_json())
        scan_data = scan.get_json()['data']
        self.assertFalse(scan_data['causal_claim'])
        self.assertIn('method', scan_data)

        res = self.client.get('/api/v1/analyst/anomalies', headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertTrue(
            all(row['evidence_status'] == 'verified' for row in data['data'])
        )
        
    def test_what_if_prediction_sandbox(self):
        """Verify the fabricated legacy sandbox is explicitly retired."""
        payload = {
            "attendance": 85,
            "study_hours": 12,
            "gpa": 3.1,
            "lms_logins": 50
        }
        res = self.client.post('/api/v1/analyst/models/predict/sandbox', json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 410)
        data = json.loads(res.data.decode('utf-8'))
        self.assertFalse(data['success'])
        self.assertEqual(data['error']['code'], 'LEGACY_PREDICTION_ENDPOINT_RETIRED')

    def test_descriptive_stats_correlation(self):
        """Verify statistics toolkit correlation returns Pearson coefficient."""
        payload = {
            "variable_a": "attendance_percentage",
            "variable_b": "cumulative_gpa"
        }
        res = self.client.post('/api/v1/analyst/stats/correlation', json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertIn('correlation_coefficient', data['data'])
        self.assertIn('p_value', data['data'])

    def test_unimplemented_streaming_services_return_no_fake_metrics(self):
        cases = (
            ('/api/v1/analyst/pipeline/kafka-status', 'KAFKA_STREAMING_NOT_IMPLEMENTED'),
            ('/api/v1/analyst/pipeline/spark-jobs', 'SPARK_PROCESSING_NOT_IMPLEMENTED'),
        )
        for route, expected_code in cases:
            with self.subTest(route=route):
                response = self.client.get(route, headers=self.headers)
                self.assertEqual(response.status_code, 501)
                payload = response.get_json()
                self.assertFalse(payload['success'])
                self.assertEqual(payload['error']['code'], expected_code)
                details = payload['error']['details']
                self.assertNotIn('lag', details)
                self.assertNotIn('replication_factor', details)
                self.assertNotIn('executors', details)

    def test_course_demand_trend_uses_recorded_semester_observations(self):
        response = self.client.post(
            '/api/v1/analyst/stats/time-series',
            json={},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()['data']
        self.assertGreaterEqual(len(data['observations']), 2)
        self.assertIn('recorded semester enrollment counts', data['method'])
        self.assertIsNone(data['forecast'][0]['lower_bound'])
        self.assertNotIn('seasonal_indices', data)
        
    def test_ferpa_privacy_suppression(self):
        """Test privacy suppression middleware on small output sizes (< 5)."""
        # Execute query selecting SE dept (seeded with 2 students)
        payload = {
            "query_name": "Test SE Privacy Suppression",
            "filters": {
                "department": "Software Engineering"
            },
            "groupBy": "department",
            "metrics": ["COUNT"]
        }
        res = self.client.post('/api/v1/analyst/query/execute', json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        
        # Verify result contains the suppressed flag
        self.assertTrue(data['data']['results']['suppressed'])
        self.assertIn('suppressed for FERPA privacy protection', data['data']['results']['reason'])

    def test_export_auditing_logs(self):
        """Verify that data export request registers in audit trail logs."""
        payload = {
            "type": "CSV",
            "data_description": "Exported CS Student Risk Evaluation Profile",
            "row_count": 12,
            "format": "csv",
            "purpose": "AAB accreditation documentation submission",
            "acknowledged_policy": 1
        }
        res = self.client.post('/api/v1/analyst/export', json=payload, headers=self.headers)
        self.assertEqual(res.status_code, 200)
        data = json.loads(res.data.decode('utf-8'))
        self.assertTrue(data['success'])
        self.assertIn('download_url', data['data'])
        
        # Now verify it shows up in export history
        res_history = self.client.get('/api/v1/analyst/export/history', headers=self.headers)
        self.assertEqual(res_history.status_code, 200)
        history_data = json.loads(res_history.data.decode('utf-8'))
        self.assertTrue(history_data['success'])
        self.assertGreater(len(history_data['data']), 0)
        
        # Find the logged export
        found_export = False
        for record in history_data['data']:
            if record['purpose'] == "AAB accreditation documentation submission":
                found_export = True
                break
        self.assertTrue(found_export)

if __name__ == '__main__':
    print("🚀 Starting EduPredict Analyst API Endpoint Test Suite...")
    unittest.main()
