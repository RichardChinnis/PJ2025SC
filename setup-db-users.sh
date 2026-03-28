#!/bin/bash
# PJ2025SC database users setup
# Run from the project root: sudo bash setup-db-users.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENV_FILE="$SCRIPT_DIR/.env"

OWNER_PASS=$(openssl rand -base64 18)
READER_PASS=$(openssl rand -base64 18)

echo "Creating pj2025sc_owner..."
sudo -u postgres psql -c "CREATE ROLE pj2025sc_owner WITH LOGIN PASSWORD '${OWNER_PASS}';"
sudo -u postgres psql -c "ALTER DATABASE pj2025sc OWNER TO pj2025sc_owner;"
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE pj2025sc TO pj2025sc_owner;"

echo "Creating pj2025sc_reader..."
sudo -u postgres psql -c "CREATE ROLE pj2025sc_reader WITH LOGIN PASSWORD '${READER_PASS}';"
sudo -u postgres psql -c "GRANT CONNECT ON DATABASE pj2025sc TO pj2025sc_reader;"
sudo -u postgres psql -d pj2025sc -c "GRANT USAGE ON SCHEMA public TO pj2025sc_reader;"
sudo -u postgres psql -d pj2025sc -c "ALTER DEFAULT PRIVILEGES FOR ROLE pj2025sc_owner IN SCHEMA public GRANT SELECT ON TABLES TO pj2025sc_reader;"

echo "Writing ${ENV_FILE}..."
cat > "${ENV_FILE}" <<EOF
DATABASE_URL=postgresql://pj2025sc_reader:${READER_PASS}@localhost:5432/pj2025sc
DATABASE_URL_OWNER=postgresql://pj2025sc_owner:${OWNER_PASS}@localhost:5432/pj2025sc
PORT=3004
EOF

chmod 600 "${ENV_FILE}"

echo "Done! Credentials written to ${ENV_FILE}"
