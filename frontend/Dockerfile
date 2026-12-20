# Presentation tier: static web app served by an unprivileged (non-root) Nginx.
FROM nginxinc/nginx-unprivileged:stable-alpine

# Backend location for the /api reverse proxy (override per environment).
ENV BACKEND_HOST=backend \
    BACKEND_PORT=5000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1

COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY public/ /usr/share/nginx/html/

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
