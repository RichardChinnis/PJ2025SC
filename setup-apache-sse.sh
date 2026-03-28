#!/bin/bash
# Add SSE proxy configuration for PJ2025SC
# Run with: sudo bash /var/www/html/PJ2025SC/setup-apache-sse.sh

set -e

CONF="/etc/apache2/sites-enabled/apache-config.conf"

if grep -q 'pj2025sc/events' "$CONF"; then
  echo "SSE Location block already exists in $CONF — skipping."
  exit 0
fi

# Insert Location block before closing </VirtualHost>
sed -i '/<\/VirtualHost>/i\
    #===== PJ2025SC SSE =====\
    <Location /pj2025sc/events>\
        SetEnv proxy-sendchunked 1\
        SetEnv proxy-sendcl 0\
        SetEnv no-gzip 1\
        Header set Cache-Control "no-cache"\
        Header set X-Accel-Buffering "no"\
    </Location>\
    #===== End PJ2025SC SSE =====' "$CONF"

echo "Inserted SSE Location block."

apache2ctl configtest && systemctl reload apache2

echo "Apache reloaded successfully."
