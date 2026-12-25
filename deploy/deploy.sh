#!/bin/sh
# Installs or updates the application on the server. Usage, from any folder:
#   ./deploy/deploy.sh tickets.example.com    first time
#   ./deploy/deploy.sh                        later updates
set -eu
cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  domain="${1:?Usage: deploy.sh <domain name of the server>}"
  # The password is created here and never leaves the server.
  umask 077
  sed -e "s|^DB_PASSWORD=.*|DB_PASSWORD=$(openssl rand -hex 24)|" \
      -e "s|^FRONTEND_ORIGIN=.*|FRONTEND_ORIGIN=https://$domain|" \
      -e "s|^VITE_API_URL=.*|VITE_API_URL=https://$domain|" .env.example > .env
  printf '\nSITE_ADDRESS=%s\n' "$domain" >> .env
fi

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build --wait
