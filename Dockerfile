FROM nginx:alpine
COPY server/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY frontend/public/ /srv/site/
