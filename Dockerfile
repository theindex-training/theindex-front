# ---- build stage
FROM node:24-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- runtime stage (serve static)
FROM nginx:alpine

# Angular builds into dist/<app-name>/ . We copy the whole dist output.
COPY --from=build /app/dist/theindex-front/browser/ /usr/share/nginx/html

# SPA routing
RUN cat > /etc/nginx/conf.d/default.conf <<'EOF'
server {
  listen 80;
  server_name _;

  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  # The installable app: the page, the service worker and the manifest are checked on every
  # visit, so an installed app picks up a deploy (the hashed scripts and styles stay cacheable).
  location = /index.html {
    add_header Cache-Control "no-cache";
  }

  location = /sw.js {
    add_header Cache-Control "no-cache";
    try_files $uri =404;
  }

  location = /manifest.webmanifest {
    types { application/manifest+json webmanifest; }
    add_header Cache-Control "no-cache";
    try_files $uri =404;
  }
}
EOF
