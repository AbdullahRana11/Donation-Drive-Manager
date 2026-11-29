FROM php:8.5-apache

ENV AMANAT_DB=/var/data/amanat.sqlite
WORKDIR /opt/amanat

COPY bootstrap.php ./
COPY database/ ./database/
COPY pages/ ./pages/
COPY public/ ./public/
COPY start-hosted.sh /usr/local/bin/start-hosted

RUN php -r 'exit(extension_loaded("pdo_sqlite") ? 0 : 1);' \
    && sed -i 's|DocumentRoot /var/www/html|DocumentRoot /opt/amanat/public|' /etc/apache2/sites-available/000-default.conf \
    && printf '%s\n' '<Directory /opt/amanat/public>' '  Require all granted' '  Options -Indexes' '  DirectoryIndex index.php' '  FallbackResource /index.php' '</Directory>' > /etc/apache2/conf-enabled/amanat.conf \
    && chmod +x /usr/local/bin/start-hosted

CMD ["start-hosted"]
