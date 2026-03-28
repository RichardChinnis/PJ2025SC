#!/bin/bash
# Add PJ2025SC proxy config to Apache
# Run with: sudo bash /var/www/html/PJ2025SC/setup-apache.sh

set -e

CONF="/etc/apache2/sites-enabled/apache-config.conf"

if grep -q 'Begin PJ2025SC' "$CONF"; then
  echo "PJ2025SC block already exists in $CONF — skipping."
  exit 0
fi

# Insert proxy block before closing </VirtualHost>
sed -i '/<\/VirtualHost>/i\
    #===== Begin PJ2025SC =====\
    ProxyPass /pj2025sc http://localhost:3004/pj2025sc\
    ProxyPassReverse /pj2025sc http://localhost:3004/pj2025sc\
    #===== End PJ2025SC =====' "$CONF"

echo "Inserted PJ2025SC proxy block."

apache2ctl configtest && systemctl reload apache2

echo "Apache reloaded successfully."
