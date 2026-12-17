import contextlib
import io
import subprocess
import unittest
from unittest.mock import patch

from check_tracked_files import is_forbidden, main


class TrackedFileCheckTests(unittest.TestCase):
  def test_approved_templates_and_source_files_are_allowed(self):
    for filename in (
      ".env.example",
      "terraform/terraform.tfvars.example",
      "backend/src/config/db.js",
      "backend/db/seed.sql",
      ".github/workflows/ci-cd.yml",
      "docs/security.md",
    ):
      with self.subTest(filename=filename):
        self.assertFalse(is_forbidden(filename))

  def test_sensitive_artifacts_are_rejected_at_any_depth(self):
    for filename in (
      ".env", ".env.local", "backend/.env", "frontend/.env.production",
      "backend/.env.example", ".env.example.backup",
      "keys/deploy.pem", "keys/deploy.KEY", "keys/client.p12", "keys/client.pfx",
      "terraform/terraform.tfvars", "terraform/dev.auto.tfvars",
      "terraform/dev.tfvars.json", "terraform/terraform.tfstate",
      "terraform/terraform.tfstate.backup", "terraform/.terraform/provider",
      "config/service-account-demo.json", "config/service_account.json",
      "config/credentials.json", "config/aws-credentials", "config/gcp-key.json",
      "gha-creds-example.json", "config/gha-creds-example.json",
      "secrets/token.txt", "config/secrets/token.txt",
      "folder with spaces/private.key", "folder\nname/.env",
    ):
      with self.subTest(filename=filename):
        self.assertTrue(is_forbidden(filename))

  @patch("check_tracked_files.subprocess.run")
  def test_check_only_reads_git_filenames_and_passes_templates(self, run):
    run.return_value.stdout = b".env.example\0terraform/terraform.tfvars.example\0"
    with contextlib.redirect_stdout(io.StringIO()):
      self.assertEqual(main(), 0)
    run.assert_called_once_with(
      ["git", "ls-files", "-z"], check=True, stdout=subprocess.PIPE
    )

  @patch("check_tracked_files.subprocess.run")
  def test_forbidden_filename_fails_and_escapes_control_characters(self, run):
    run.return_value.stdout = b".env.example\0folder\n::warning::fake/.env\0"
    output = io.StringIO()
    with contextlib.redirect_stderr(output):
      self.assertEqual(main(), 1)
    self.assertIn(r"folder\n::warning::fake/.env", output.getvalue())


if __name__ == "__main__":
  unittest.main()
