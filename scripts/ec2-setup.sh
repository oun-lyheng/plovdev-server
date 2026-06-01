#!/usr/bin/env bash
# =============================================================================
#  ec2-setup.sh
#  One-time bootstrap script for a fresh Ubuntu 22.04 / 24.04 EC2 instance.
#
#  Run as the default user (ubuntu):
#    chmod +x ec2-setup.sh && ./ec2-setup.sh
# =============================================================================
set -e

APP_DIR="$HOME/plovdev-backend"
REPO_URL="https://git.clp.kr/anbschool/5th/404/plovdev-backend.git"
# Or use SSH:  git@gitlab.com:<YOUR_GITLAB_USERNAME>/plovdev-backend.git

echo "=================================================="
echo "  PlovDev Backend — EC2 Bootstrap"
echo "=================================================="

# ── 1. System update ──────────────────────────────────────────────────────────
echo "[1/8] Updating system packages..."
sudo apt-get update -y
sudo apt-get upgrade -y

# ── 2. Install Node.js 20 LTS via NodeSource ──────────────────────────────────
echo "[2/8] Installing Node.js 20 LTS..."
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

echo "  Node version: $(node -v)"
echo "  NPM version:  $(npm -v)"

# ── 3. Install PM2 globally ───────────────────────────────────────────────────
echo "[3/8] Installing PM2..."
sudo npm install -g pm2

# ── 4. Install Nginx ─────────────────────────────────────────────────────────
echo "[4/8] Installing Nginx..."
sudo apt-get install -y nginx

# ── 5. Install Git ───────────────────────────────────────────────────────────
echo "[5/8] Installing Git..."
sudo apt-get install -y git

# ── 6. Clone the repository ───────────────────────────────────────────────────
echo "[6/8] Cloning repository..."
if [ -d "$APP_DIR" ]; then
  echo "  Directory $APP_DIR already exists, skipping clone."
else
  git clone "$REPO_URL" "$APP_DIR"
fi

cd "$APP_DIR"

# Create logs directory for PM2
mkdir -p logs

# ── 7. Create the .env file ───────────────────────────────────────────────────
echo "[7/8] Setting up environment variables..."
echo ""
echo "    You need to create the .env file manually:"
echo "      nano $APP_DIR/.env"
echo ""
echo "  Copy the contents of .env.example and fill in the real values."
echo "  Press ENTER when you've done this, or Ctrl+C to do it now..."
read -r

# Install production dependencies only
echo "  Installing production dependencies..."
npm ci --omit=dev

# Run database migrations
echo "  Running database migrations..."
npm run migrate

# ── 8. Nginx configuration ────────────────────────────────────────────────────
echo "[8/8] Configuring Nginx..."
sudo cp "$APP_DIR/nginx/plovdev.conf" /etc/nginx/sites-available/plovdev
sudo ln -sf /etc/nginx/sites-available/plovdev /etc/nginx/sites-enabled/plovdev

# Remove default nginx site
sudo rm -f /etc/nginx/sites-enabled/default

sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

# ── 9. Start the app with PM2 ─────────────────────────────────────────────────
echo "[9/9] Starting app with PM2..."
pm2 start ecosystem.config.js --env production

# Make PM2 auto-start on server reboot
pm2 startup | tail -1 | bash || true
pm2 save

echo ""
echo "=================================================="
echo "    Setup complete!"
echo ""
echo "  App status:"
pm2 status
echo ""
echo "  Test the health endpoint:"
echo "    curl http://localhost/health"
echo ""
echo "  Watch logs:"
echo "    pm2 logs plovdev-backend"
echo "=================================================="
