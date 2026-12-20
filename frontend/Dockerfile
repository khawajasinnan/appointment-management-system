# Presentation tier: static web app served by Nginx as a non-root user.
# Built on plain Alpine so OS packages (nginx, openssl, brotli ...) are upgraded
# to their patched versions on every build (keeps the Trivy gate green).
FROM alpine:3.24

RUN apk upgrade --no-cache \
 && apk add --no-cache nginx gettext \
 && addgroup -S -g 10101 web \
 && adduser -S -D -H -u 10101 -G web web \
 && rm -f /etc/nginx/http.d/default.conf \
 && mkdir -p /etc/nginx/templates /etc/nginx/conf.d /usr/share/nginx/html \
 && chown -R web:web /etc/nginx/conf.d

ENV BACKEND_HOST=backend \
    BACKEND_PORT=5000

COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chmod=755 docker-entrypoint.sh /docker-entrypoint.sh
COPY public/ /usr/share/nginx/html/

USER 10101
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["/docker-entrypoint.sh"]
