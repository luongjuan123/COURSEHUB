"""Reject tracked secret/config artifacts without reading their contents."""

import re
import subprocess
import sys
from pathlib import PurePosixPath


ALLOWED_TEMPLATES = {".env.example", "terraform/terraform.tfvars.example"}


def is_forbidden(filename):
  if filename in ALLOWED_TEMPLATES:
    return False

  path = PurePosixPath(filename.lower())
  name = path.name
  return (
    name == ".env"
    or name.startswith(".env.")
    or name.endswith((".pem", ".key", ".p12", ".pfx", ".tfvars", ".tfvars.json"))
    or bool(re.search(r"\.tfstate(?:\.|$)", name))
    or bool(re.search(r"(?:service[-_]?account|credentials).*\.json$", name))
    or name.startswith(("aws-credentials", "gcp-key"))
    or (name.startswith("gha-creds-") and name.endswith(".json"))
    or "secrets" in path.parts
    or ".terraform" in path.parts
  )


def main():
  result = subprocess.run(
    ["git", "ls-files", "-z"], check=True, stdout=subprocess.PIPE
  )
  filenames = result.stdout.decode("utf-8", errors="surrogateescape").split("\0")
  forbidden = [filename for filename in filenames if filename and is_forbidden(filename)]
  if forbidden:
    print("ERROR: Forbidden secret/config artifacts are tracked:", file=sys.stderr)
    for filename in forbidden:
      # Escape control characters; never print file contents.
      print(f"  {ascii(filename)}", file=sys.stderr)
    return 1
  print("Tracked-file check passed (approved templates are allowed).")
  return 0


if __name__ == "__main__":
  sys.exit(main())
