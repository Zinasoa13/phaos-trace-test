# Dolibarr pour Render (disque éphémère, base MySQL distante chez Aiven).
# Même version que l'installation locale, pour réutiliser la base telle quelle.
FROM upshift/dolibarr:24.0.3

COPY render-entrypoint.sh /usr/local/bin/render-entrypoint
RUN chmod 755 /usr/local/bin/render-entrypoint

ENTRYPOINT ["render-entrypoint"]
CMD ["apache2-foreground"]
