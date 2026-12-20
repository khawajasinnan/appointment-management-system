#!/bin/sh
# Renders /etc/nginx/templates/*.template into /etc/nginx/conf.d/ and starts Nginx.
set -eu

export BACKEND_HOST="${BACKEND_HOST:-backend}"
export BACKEND_PORT="${BACKEND_PORT:-5000}"
# DNS servers of this container (Docker, Kubernetes or VPC) for the /api proxy.
if [ -z "${NGINX_LOCAL_RESOLVERS:-}" ]; then
  NGINX_LOCAL_RESOLVERS="$(awk '$1 == "nameserver" { if ($2 ~ ":") printf "[%s] ", $2; else printf "%s ", $2 }' /etc/resolv.conf)"
  export NGINX_LOCAL_RESOLVERS="${NGINX_LOCAL_RESOLVERS:-127.0.0.11}"
fi

for template in /etc/nginx/templates/*.template; do
  [ -f "$template" ] || continue
  target="/etc/nginx/conf.d/$(basename "$template" .template)"
  # Only our variables are replaced; Nginx's own $variables are left untouched.
  envsubst '${BACKEND_HOST} ${BACKEND_PORT} ${NGINX_LOCAL_RESOLVERS}' < "$template" > "$target"
done

exec nginx -e /dev/stderr -g 'daemon off;'
