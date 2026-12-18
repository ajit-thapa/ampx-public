#!/bin/bash
# AmpX Mac Mini Setup — local backend + Cloudflare Tunnel
# Run once on your Mac Mini: bash mac-setup.sh

set -e
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'

echo -e "${GREEN}=== AmpX Mac Mini Setup ===${NC}"

# ── 1. Check Python ────────────────────────────────────────────
if ! command -v python3 &>/dev/null; then
  echo "Installing Python via Homebrew..."
  /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  brew install python3@13
fi
PYTHON_VERSION=$(python3 --version | awk '{print $2}')
MAJOR_MINOR=$(echo $PYTHON_VERSION | cut -d. -f1,2)
echo -e "${GREEN}✓ Python $PYTHON_VERSION${NC}"

# Auto-enable compatibility for Python 3.14+
if (( $(echo "$MAJOR_MINOR > 3.13" | bc -l) )); then
  export PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1
  echo -e "${YELLOW}⚠  Python 3.14+ detected — enabling PyO3 forward compatibility${NC}"
fi

# ── 2. Create Python virtual environment ──────────────────────
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
VENV_DIR="$SCRIPT_DIR/.venv"
if [ ! -d "$VENV_DIR" ]; then
  echo "Creating Python virtual environment..."
  python3 -m venv "$VENV_DIR"
fi
source "$VENV_DIR/bin/activate"
echo -e "${GREEN}✓ Virtual environment ready${NC}"

# ── 3. Install Python deps ────────────────────────────────────
cd "$SCRIPT_DIR/backend"
pip install -q --upgrade pip setuptools
PYO3_USE_ABI3_FORWARD_COMPATIBILITY=1 pip install -r requirements.txt --quiet
echo -e "${GREEN}✓ Python dependencies installed${NC}"

# ── 4. Create .env if missing ─────────────────────────────────
if [ ! -f .env ]; then
  cp ../.env.example .env
  echo -e "${YELLOW}⚠  Created backend/.env — edit it now with your values:${NC}"
  echo "   APPWRITE_ENDPOINT=https://appwrite.example.com/v1"
  echo "   APPWRITE_PROJECT_ID=your_project_id"
  echo "   APPWRITE_API_KEY=..."
  echo "   NEOVOLT_HOST=192.168.x.x"
  echo "   SUNGROW_HOST=192.168.x.x"
  echo "   RETAILER=aemo"
  echo "   AEMO_REGION=NSW1"
  echo ""
  echo "   Then run this script again."
  exit 0
fi
echo -e "${GREEN}✓ backend/.env found${NC}"

# ── 5. Install cloudflared ────────────────────────────────────
if ! command -v cloudflared &>/dev/null; then
  echo "Installing cloudflared..."
  brew install cloudflare/cloudflare/cloudflared
fi
echo -e "${GREEN}✓ cloudflared $(cloudflared --version)${NC}"

# ── 6. Install launchd service (auto-start on login) ─────────
PLIST_DIR="$HOME/Library/LaunchAgents"
PLIST="$PLIST_DIR/com.ampx-cloud.backend.plist"
mkdir -p "$PLIST_DIR"

VENV_PYTHON="$VENV_DIR/bin/python"
cat > "$PLIST" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.ampx-cloud.backend</string>
  <key>ProgramArguments</key>
  <array>
    <string>$VENV_PYTHON</string>
    <string>-m</string>
    <string>uvicorn</string>
    <string>main:app</string>
    <string>--host</string>
    <string>0.0.0.0</string>
    <string>--port</string>
    <string>8001</string>
  </array>
  <key>WorkingDirectory</key>
  <string>$SCRIPT_DIR/backend</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key>
    <string>$VENV_DIR/bin:/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin</string>
  </dict>
  <key>StandardOutPath</key>
  <string>$HOME/.ampx-cloud/backend.log</string>
  <key>StandardErrorPath</key>
  <string>$HOME/.ampx-cloud/backend.error.log</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
EOF

mkdir -p "$HOME/.ampx-cloud"
launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo -e "${GREEN}✓ AmpX backend service installed (auto-starts on login)${NC}"

# ── 7. Get Mac Mini local IP ──────────────────────────────────
LOCAL_IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "unknown")
echo ""
echo -e "${GREEN}=== Setup Complete ===${NC}"
echo ""
echo "Local backend: http://$LOCAL_IP:8001"
echo "Health check:  curl http://$LOCAL_IP:8001/api/health"
echo ""
echo -e "${YELLOW}Next: Set up Cloudflare Tunnel for HTTPS access:${NC}"
echo "  bash mac-tunnel.sh"
