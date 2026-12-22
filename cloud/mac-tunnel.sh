#!/bin/bash
# Hearth Cloudflare Tunnel Setup — exposes local backend as HTTPS
# Run after mac-setup.sh: bash mac-tunnel.sh

set -e
GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${GREEN}=== Cloudflare Tunnel Setup ===${NC}"

# ── 1. Login to Cloudflare ────────────────────────────────────
echo -e "${YELLOW}Step 1: Login to Cloudflare (browser will open)${NC}"
cloudflared tunnel login

# ── 2. Create tunnel ──────────────────────────────────────────
TUNNEL_NAME="hearth-cloud-backend"
echo -e "${YELLOW}Step 2: Creating tunnel '$TUNNEL_NAME'${NC}"
cloudflared tunnel create "$TUNNEL_NAME"

# ── 3. Write tunnel config ────────────────────────────────────
TUNNEL_ID=$(cloudflared tunnel list | grep "$TUNNEL_NAME" | awk '{print $1}')
CONFIG_DIR="$HOME/.cloudflared"
mkdir -p "$CONFIG_DIR"

cat > "$CONFIG_DIR/config.yml" << EOF
tunnel: $TUNNEL_ID
credentials-file: $CONFIG_DIR/$TUNNEL_ID.json

ingress:
  - service: http://localhost:8001
EOF

echo -e "${GREEN}✓ Tunnel config written to ~/.cloudflared/config.yml${NC}"

# ── 4. Install tunnel as launchd service ─────────────────────
PLIST="$HOME/Library/LaunchAgents/com.hearth-cloud.tunnel.plist"

cat > "$PLIST" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.hearth-cloud.tunnel</string>
  <key>ProgramArguments</key>
  <array>
    <string>$(which cloudflared)</string>
    <string>tunnel</string>
    <string>run</string>
    <string>$TUNNEL_NAME</string>
  </array>
  <key>StandardOutPath</key>
  <string>$HOME/.hearth-cloud/tunnel.log</string>
  <key>StandardErrorPath</key>
  <string>$HOME/.hearth-cloud/tunnel.error.log</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
</dict>
</plist>
EOF

launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo -e "${GREEN}✓ Tunnel service installed (auto-starts on login)${NC}"

# ── 5. Get tunnel URL ─────────────────────────────────────────
sleep 3
TUNNEL_URL=$(cloudflared tunnel info "$TUNNEL_NAME" 2>/dev/null | grep -o 'https://[^ ]*\.cfargotunnel\.com' | head -1 || echo "")

echo ""
echo -e "${GREEN}=== Tunnel Running ===${NC}"
echo ""
if [ -n "$TUNNEL_URL" ]; then
  echo -e "Tunnel URL: ${CYAN}$TUNNEL_URL${NC}"
  echo ""
  echo "Test it:  curl $TUNNEL_URL/api/health"
  echo ""
  echo -e "${YELLOW}Set this in Hearth → Settings → Backend URL:${NC}"
  echo -e "${CYAN}$TUNNEL_URL${NC}"
else
  echo "Run this to get your tunnel URL:"
  echo "  cloudflared tunnel info $TUNNEL_NAME"
  echo ""
  echo "Then set it in Hearth → Settings → Backend URL"
fi
