#!/usr/bin/env bash
# =============================================================================
#  gitlab-runner-setup.sh
#  Install and register a GitLab Runner on your EC2 instance.
#
#  Run AFTER ec2-setup.sh:
#    chmod +x scripts/gitlab-runner-setup.sh && ./scripts/gitlab-runner-setup.sh
#
#  You will need:
#    - Your GitLab project URL (e.g. https://gitlab.com/yourname/plovdev-backend)
#    - Your project's Runner Registration Token
#      → GitLab project → Settings → CI/CD → Runners → "New project runner"
# =============================================================================
set -e

echo "=================================================="
echo "  GitLab Runner — EC2 Installation"
echo "=================================================="

# ── 1. Install GitLab Runner ──────────────────────────────────────────────────
echo "[1/3] Installing GitLab Runner..."
curl -L "https://packages.gitlab.com/install/repositories/runner/gitlab-runner/script.deb.sh" | sudo bash
sudo apt-get install -y gitlab-runner

# ── 2. Register the runner ────────────────────────────────────────────────────
echo "[2/3] Registering runner with your GitLab project..."
echo ""
echo "  You'll need:"
echo "    GitLab URL  → e.g. https://gitlab.com"
echo "    Token       → Settings → CI/CD → Runners → New project runner"
echo ""

sudo gitlab-runner register \
  --non-interactive \
  --url "https://git.clp.kr" \
  --name "plovdev-ec2-runner" \
  --executor "shell" \
  --tag-list "production,ec2,shell"
  # ↑ The token prompt will appear here interactively if --token is not provided.
  # To avoid the prompt, add: --token "YOUR_REGISTRATION_TOKEN"

# ── 3. Start and enable the runner ────────────────────────────────────────────
echo "[3/3] Starting GitLab Runner service..."
sudo systemctl enable gitlab-runner
sudo systemctl start gitlab-runner

# Configure passwordless sudo for gitlab-runner to act as ubuntu user
echo "gitlab-runner ALL=(ubuntu) NOPASSWD: ALL" | sudo tee /etc/sudoers.d/gitlab-runner-ubuntu
sudo chmod 0440 /etc/sudoers.d/gitlab-runner-ubuntu

echo ""
echo "=================================================="
echo "    GitLab Runner registered!"
echo ""
echo "  Check status:  sudo systemctl status gitlab-runner"
echo "  View logs:     sudo journalctl -u gitlab-runner -f"
echo "  Runner list:   sudo gitlab-runner list"
echo "=================================================="
