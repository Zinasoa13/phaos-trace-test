#!/bin/bash
# Sur Render, le disque est vidé à chaque redémarrage. Avant l'entrypoint de l'image :
#  1. on recopie le code de Dolibarr ;
#  2. on écrit conf.php à partir des variables d'environnement (dont la clé de chiffrement
#     de l'installation d'origine) ;
#  3. on pose install.lock et install.version pour que l'entrypoint de l'image ne relance
#     jamais l'installation, qui écraserait la base existante.
set -eu

: "${DOLI_DB_HOST:?}" "${DOLI_DB_NAME:?}" "${DOLI_DB_USER:?}" "${DOLI_DB_PASSWORD:?}" "${DOLI_COOKIE_CRYPTKEY:?}"

mkdir -p /var/www/html /var/www/documents
if [ ! -f /var/www/html/index.php ]; then
	rsync --archive --chmod a-w --chown apache:root /usr/src/dolibarr/htdocs/ /var/www/html/
fi

mkdir -p /var/www/html/conf
chmod 750 /var/www/html/conf
cat > /var/www/html/conf/conf.php <<EOF
<?php
\$dolibarr_main_url_root='${DOLI_URL_ROOT:-http://localhost}';
\$dolibarr_main_document_root='/var/www/html';
\$dolibarr_main_url_root_alt='/custom';
\$dolibarr_main_document_root_alt='/var/www/html/custom';
\$dolibarr_main_data_root='/var/www/documents';
\$dolibarr_main_db_host='${DOLI_DB_HOST}';
\$dolibarr_main_db_port='${DOLI_DB_PORT:-3306}';
\$dolibarr_main_db_name='${DOLI_DB_NAME}';
\$dolibarr_main_db_prefix='llx_';
\$dolibarr_main_db_user='${DOLI_DB_USER}';
\$dolibarr_main_db_pass='${DOLI_DB_PASSWORD}';
\$dolibarr_main_db_type='mysqli';
\$dolibarr_main_db_character_set='utf8';
\$dolibarr_main_db_collation='utf8_unicode_ci';
\$dolibarr_main_authentication='dolibarr';
\$dolibarr_main_prod='1';
\$dolibarr_main_force_https='0';
\$dolibarr_main_restrict_os_commands='mysqldump, mysql, pg_dump, pgrestore';
\$dolibarr_nocsrfcheck='0';
\$dolibarr_main_cookie_cryptkey='${DOLI_COOKIE_CRYPTKEY}';
\$dolibarr_mailing_limit_sendbyweb='0';
EOF

echo "${DOLI_VERSION}" > /var/www/documents/install.version
echo 'Lock posé au démarrage (render-entrypoint)' > /var/www/documents/install.lock

exec /usr/local/bin/docker-entrypoint "$@"
