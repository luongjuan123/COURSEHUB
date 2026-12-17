import copy
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

from gcp import Config, ReleaseError, Runner, bootstrap, database_operation, deploy, rollback, traffic_snapshot


SETTINGS = {
  'GCP_DEPLOY_ENABLED': 'true', 'GCP_PROJECT_ID': 'coursehub-tests',
  'RELEASE_SHA': 'a' * 40, 'GCP_CLOUD_RUN_SERVICE': 'coursehub-cloud',
  'GCP_RUNTIME_SERVICE_ACCOUNT': 'coursehub-runtime@coursehub-tests.iam.gserviceaccount.com',
  'GCP_DB_OPERATIONS_SERVICE_ACCOUNT': 'coursehub-db-ops@coursehub-tests.iam.gserviceaccount.com',
  'GCP_CLOUD_SQL_CONNECTION_NAME': 'coursehub-tests:asia-southeast1:coursehub-pg16',
  'GCP_DATABASE_URL_SECRET': 'app-database-url', 'GCP_DB_OPERATIONS_URL_SECRET': 'operations-database-url',
  'GCP_JWT_SECRET': 'jwt-secret', 'GCP_SEED_PASSWORD_SECRET': 'demo-password',
  'GCP_STORAGE_BUCKET': 'coursehub-submissions-fixture', 'GCP_BACKUP_BUCKET': 'coursehub-backups-fixture',
}
IMAGE = 'asia-southeast1-docker.pkg.dev/coursehub-tests/coursehub/coursehub-cloud@sha256:' + 'b' * 64
DB_IMAGE = IMAGE.replace('coursehub-cloud@', 'coursehub-cloud-db-ops@')


class FakeRunner:
  def __init__(self, config, health=None):
    self.config = config
    self.live = {'coursehub-cloud-old-a': 80, 'coursehub-cloud-old-b': 20}
    self.calls = []
    self.health_results = list(health or [True, True])
    self.candidate = None
    self.tag = None
    self.revisions = []
    self.existing = []
    self.fail_job = False
    self.job_completed = True

  def gcloud(self, *args, **kwargs):
    self.calls.append(args)
    if args[:3] == ('run', 'services', 'list'):
      return json.dumps(self.existing)
    if args[:3] == ('run', 'revisions', 'list'):
      return json.dumps(self.revisions)
    if args[:3] == ('run', 'jobs', 'execute') and self.fail_job:
      raise ReleaseError('Job execution failed')
    if args[:3] == ('run', 'jobs', 'execute'):
      return json.dumps({'metadata': {'name': 'fixture-execution'}, 'status': {
        'failedCount': None,
        'conditions': [{'type': 'Completed', 'status': 'True' if self.job_completed else 'False'}]}})
    if args[:2] == ('run', 'deploy'):
      self.candidate = 'coursehub-cloud-new'
      self.tag = next((arg.split('=', 1)[1] for arg in args if arg.startswith('--tag=')), None)
    if args[:3] == ('run', 'services', 'update-traffic'):
      allocation = next((arg.split('=', 1)[1] for arg in args if arg.startswith('--to-revisions=')), None)
      if allocation:
        self.live = {item.split('=')[0]: int(item.split('=')[1]) for item in allocation.split(',')}
    return ''

  def service(self):
    traffic = [{'revisionName': key, 'percent': value} for key, value in self.live.items()]
    if self.tag:
      traffic.append({'revisionName': self.candidate, 'percent': 0, 'tag': self.tag, 'url': 'https://candidate-fixture.a.run.app'})
    return {'status': {'url': 'https://service-fixture.a.run.app', 'traffic': traffic,
      'latestCreatedRevisionName': self.candidate}}

  def health(self, url):
    self.calls.append(('health', url))
    if not self.health_results.pop(0):
      raise ReleaseError('Health failed')


class GcpTests(unittest.TestCase):
  def setUp(self):
    self.environment = patch.dict(os.environ, SETTINGS, clear=True)
    self.environment.start()
    self.addCleanup(self.environment.stop)

  def test_disabled_configuration_stops_before_cloud_calls(self):
    os.environ['GCP_DEPLOY_ENABLED'] = 'false'
    with self.assertRaisesRegex(ReleaseError, 'GCP_DEPLOY_ENABLED'):
      Config('deploy')

  def test_wrong_project_image_and_mutable_tags_are_refused(self):
    runner = FakeRunner(Config('deploy'))
    for value in (IMAGE.replace('coursehub-tests/', 'another-project/'), IMAGE.split('@')[0] + ':latest'):
      with self.subTest(value=value), self.assertRaises(ReleaseError):
        deploy(runner, value)
    self.assertEqual(runner.calls, [])

  def test_healthy_candidate_is_promoted_after_validation(self):
    runner = FakeRunner(Config('deploy'))
    result = deploy(runner, IMAGE)
    self.assertEqual(runner.live, {'coursehub-cloud-new': 100})
    self.assertEqual(result['image'], IMAGE)
    health_index = next(i for i, call in enumerate(runner.calls) if call[0] == 'health')
    promote_index = next(i for i, call in enumerate(runner.calls) if any(arg.startswith('--to-revisions=') for arg in call))
    self.assertLess(health_index, promote_index)
    self.assertIn('--no-traffic', runner.calls[0])

  def test_bad_candidate_never_receives_live_traffic(self):
    runner = FakeRunner(Config('deploy'), [False])
    before = copy.deepcopy(runner.live)
    with self.assertRaisesRegex(ReleaseError, 'Health failed'):
      deploy(runner, IMAGE)
    self.assertEqual(runner.live, before)
    self.assertFalse(any(any(arg.startswith('--to-revisions=') for arg in call) for call in runner.calls))

  def test_post_promotion_failure_restores_the_exact_previous_split(self):
    runner = FakeRunner(Config('deploy'), [True, False])
    before = copy.deepcopy(runner.live)
    with self.assertRaisesRegex(ReleaseError, 'previous traffic was restored'):
      deploy(runner, IMAGE)
    self.assertEqual(runner.live, before)

  def test_external_traffic_change_is_not_overwritten(self):
    runner = FakeRunner(Config('deploy'))
    def changed_during_health(url):
      runner.live = {'coursehub-cloud-another-release': 100}
    runner.health = changed_during_health
    with self.assertRaisesRegex(ReleaseError, 'Live traffic changed'):
      deploy(runner, IMAGE)
    self.assertEqual(runner.live, {'coursehub-cloud-another-release': 100})

  def test_unready_rollback_revision_is_refused(self):
    runner = FakeRunner(Config('rollback'))
    runner.revisions = [{'metadata': {'name': 'coursehub-cloud-old-a'},
      'status': {'conditions': [{'type': 'Ready', 'status': 'False'}]}}]
    with self.assertRaisesRegex(ReleaseError, 'not ready'):
      rollback(runner, 'coursehub-cloud-old-a')

  def test_failed_manual_rollback_restores_original_traffic(self):
    runner = FakeRunner(Config('rollback'), [False])
    runner.revisions = [{'metadata': {'name': 'coursehub-cloud-old-a'},
      'status': {'conditions': [{'type': 'Ready', 'status': 'True'}]}}]
    before = copy.deepcopy(runner.live)
    with self.assertRaisesRegex(ReleaseError, 'original traffic was restored'):
      rollback(runner, 'coursehub-cloud-old-a')
    self.assertEqual(runner.live, before)

  def test_ambiguous_traffic_is_rejected(self):
    with self.assertRaises(ReleaseError):
      traffic_snapshot({'status': {'traffic': [{'latestRevision': True, 'percent': 100}]}})

  def test_bootstrap_does_not_overwrite_an_existing_service(self):
    runner = FakeRunner(Config('bootstrap'))
    runner.existing = [{'metadata': {'name': 'coursehub-cloud'}}]
    with self.assertRaisesRegex(ReleaseError, 'already exists'):
      bootstrap(runner, IMAGE, DB_IMAGE)
    self.assertEqual(len(runner.calls), 1)

  def test_database_failure_prevents_initial_service_creation(self):
    runner = FakeRunner(Config('bootstrap'))
    runner.fail_job = True
    with self.assertRaisesRegex(ReleaseError, 'Job execution failed'):
      bootstrap(runner, IMAGE, DB_IMAGE)
    self.assertFalse(any(call[:2] == ('run', 'deploy') for call in runner.calls))

  def test_failed_execution_is_not_success_even_if_gcloud_returns_json(self):
    runner = FakeRunner(Config('initialize-db'))
    runner.job_completed = False
    with self.assertRaisesRegex(ReleaseError, 'did not complete successfully'):
      database_operation(runner, DB_IMAGE, 'initialize-db')

  def test_bootstrap_initializes_database_before_creating_service(self):
    runner = FakeRunner(Config('bootstrap'))
    bootstrap(runner, IMAGE, DB_IMAGE)
    execute_index = next(i for i, call in enumerate(runner.calls) if call[:3] == ('run', 'jobs', 'execute'))
    deploy_index = next(i for i, call in enumerate(runner.calls) if call[:2] == ('run', 'deploy'))
    self.assertLess(execute_index, deploy_index)

  def test_invalid_restore_input_fails_preflight_without_gcloud(self):
    environment = {**os.environ,
      'GCP_DEPLOY_SERVICE_ACCOUNT': 'coursehub-deployer@coursehub-tests.iam.gserviceaccount.com',
      'GCP_WORKLOAD_IDENTITY_PROVIDER': 'projects/123/locations/global/workloadIdentityPools/github/providers/main',
      'RESTORE_DATABASE': 'coursehub', 'BACKUP_OBJECT': 'backups/fixture.dump'}
    result = subprocess.run([sys.executable, str(Path(__file__).with_name('gcp.py')), 'check', '--action', 'restore'],
      env=environment, capture_output=True, text=True, check=False)
    self.assertEqual(result.returncode, 1)
    self.assertIn('RESTORE_DATABASE', result.stderr)

  def test_restore_does_not_accept_a_live_database_name(self):
    runner = FakeRunner(Config('restore'))
    with self.assertRaisesRegex(ReleaseError, '_restore_test'):
      database_operation(runner, DB_IMAGE, 'restore', 'backups/example.dump', 'coursehub')
    self.assertEqual(runner.calls, [])

  def test_backup_cannot_use_the_student_submissions_bucket(self):
    os.environ['GCP_BACKUP_BUCKET'] = os.environ['GCP_STORAGE_BUCKET']
    with self.assertRaisesRegex(ReleaseError, 'separate private backup bucket'):
      Config('backup')

  def test_health_requires_application_and_database_readiness(self):
    runner = Runner(Config('deploy'))
    with patch('gcp.urllib.request.urlopen') as request, patch('gcp.time.sleep'):
      response = request.return_value.__enter__.return_value
      response.status = 200
      response.read.return_value = b'{"status":"ok","database":"disconnected"}'
      with self.assertRaisesRegex(ReleaseError, 'readiness'):
        runner.health('https://service-fixture.a.run.app')
    with self.assertRaisesRegex(ReleaseError, 'HTTPS'):
      runner.health('http://example.com')


if __name__ == '__main__':
  unittest.main()
