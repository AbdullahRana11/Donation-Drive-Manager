#!/bin/sh
set -eu

storage=$(dirname "$AMANAT_DB")
install -d -o www-data -g www-data -m 0700 "$storage" "$storage/sessions"
if [ ! -f "$AMANAT_DB" ]; then
    su -s /bin/sh www-data -c 'php /opt/amanat/database/seed.php'
fi
printf 'session.save_path="%s/sessions"\n' "$storage" > "$PHP_INI_DIR/conf.d/amanat.ini"
if [ "${AMANAT_HTTPS:-0}" = "1" ]; then
    printf 'session.cookie_secure=1\n' >> "$PHP_INI_DIR/conf.d/amanat.ini"
fi
exec apache2-foreground
