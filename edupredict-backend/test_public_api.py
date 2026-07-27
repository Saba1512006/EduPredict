import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


TEST_DATABASE = 'test_public_api.db'
os.environ['DATABASE_PATH'] = TEST_DATABASE

from main import app  # noqa: E402
from config import Config  # noqa: E402
import database  # noqa: E402
from orm import dispose_engines  # noqa: E402


class TestPublicPlatformOverview(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        Config.DATABASE_URL = None
        Config.DATABASE_PATH = TEST_DATABASE
        Config.LOCAL_AUDIT_LOG_PATH = str(
            Path(tempfile.gettempdir()) / 'edupredict_public_api_audit.json'
        )
        dispose_engines()
        for path in (Path(TEST_DATABASE), Path(Config.LOCAL_AUDIT_LOG_PATH)):
            try:
                path.unlink()
            except FileNotFoundError:
                pass
        database.init_db(seed_demo=True)
        cls.client = app.test_client()

    @classmethod
    def tearDownClass(cls):
        dispose_engines()
        for path in (Path(TEST_DATABASE), Path(Config.LOCAL_AUDIT_LOG_PATH)):
            try:
                path.unlink()
            except FileNotFoundError:
                pass

    def test_overview_exposes_source_labelled_platform_facts(self):
        response = self.client.get('/api/public/platform-overview')

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertEqual(payload['status'], 'success')
        self.assertGreaterEqual(
            payload['data']['statistics']['students_analyzed']['value'], 1
        )
        self.assertIn('algorithm', payload['data']['model'])
        self.assertIn('feature_importance', payload['data']['model'])
        self.assertEqual(payload['data']['integration']['status'], 'degraded')
        storage = payload['data']['integration']['storage']
        hdfs = payload['data']['integration']['hdfs']
        self.assertIn(storage['selected_backend'], {'hdfs', 'local_demo', 'disabled'})
        self.assertIn(storage['label'], {'Connected', 'Unavailable', 'Disabled', 'Local Demo Storage', 'Degraded'})
        self.assertIn(hdfs['label'], {'Connected', 'Unavailable', 'Disabled', 'Degraded'})

    def test_unverified_metrics_are_not_presented_as_real(self):
        response = self.client.get('/api/public/platform-overview')
        model = response.get_json()['data']['model']

        self.assertIsNone(model['training_date'])
        self.assertIsNone(model['metrics']['accuracy'])
        self.assertIsNone(model['metrics']['precision'])
        self.assertIsNone(model['metrics']['recall'])
        self.assertIsNone(model['metrics']['f1_score'])

    def test_optional_hdfs_failure_does_not_fail_database_or_model_facts(self):
        original_enabled = Config.HDFS_ENABLED
        original_local = Config.HDFS_LOCAL_DEMO_ENABLED
        Config.HDFS_ENABLED = True
        Config.HDFS_LOCAL_DEMO_ENABLED = False
        try:
            unavailable = {
                'status': 'unavailable',
                'selected_backend': 'hdfs',
                'display_name': 'HDFS',
                'base_logical_path': '/edupredict',
                'initialized': False,
                'project_directories_ready': False,
                'error': 'The configured WebHDFS endpoint is unavailable.',
            }
            storage = unittest.mock.MagicMock()
            storage.health_check.return_value = unavailable
            with patch('routes.get_storage', return_value=storage):
                response = self.client.get('/api/public/platform-overview')
        finally:
            Config.HDFS_ENABLED = original_enabled
            Config.HDFS_LOCAL_DEMO_ENABLED = original_local

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertGreaterEqual(
            payload['data']['statistics']['students_analyzed']['value'], 1
        )
        self.assertEqual(
            payload['data']['integration']['hdfs']['status'], 'unavailable'
        )
        self.assertEqual(payload['data']['integration']['storage']['status'], 'unavailable')

    def test_missing_model_is_reported_without_failing_snapshot(self):
        # This isolated database contains no verified Phase 8 artifact. The
        # public snapshot must remain available without consulting ml_engine.
        response = self.client.get('/api/public/platform-overview')

        self.assertEqual(response.status_code, 200)
        payload = response.get_json()
        self.assertIsNone(payload['data']['model']['algorithm'])
        self.assertEqual(payload['data']['model']['feature_importance'], [])

    def test_frontend_origins_receive_cors_headers_for_get_and_preflight(self):
        for origin in ('http://localhost:3000', 'http://127.0.0.1:3000'):
            with self.subTest(origin=origin):
                get_response = self.client.get(
                    '/api/public/platform-overview', headers={'Origin': origin}
                )
                self.assertEqual(get_response.status_code, 200)
                self.assertEqual(
                    get_response.headers.get('Access-Control-Allow-Origin'), origin
                )

                preflight = self.client.options(
                    '/api/public/platform-overview',
                    headers={
                        'Origin': origin,
                        'Access-Control-Request-Method': 'GET',
                    },
                )
                self.assertEqual(preflight.status_code, 200)
                self.assertEqual(
                    preflight.headers.get('Access-Control-Allow-Origin'), origin
                )

    def test_login_post_is_allowed_from_vite_origin(self):
        response = self.client.post(
            '/api/auth/login',
            headers={'Origin': 'http://localhost:3000'},
            json={
                'email': Config.DEMO_ADMIN_EMAIL,
                'password': Config.DEMO_ADMIN_PASSWORD,
            },
        )

        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertEqual(
            response.headers.get('Access-Control-Allow-Origin'),
            'http://localhost:3000',
        )
        self.assertIn('token', response.get_json())


if __name__ == '__main__':
    unittest.main()
