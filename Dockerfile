# ==========================================
# ETAPA 1: Compilación del Frontend (Protesis Client)
# ==========================================
FROM node:22-alpine AS build-frontend
WORKDIR /app
COPY client/package*.json ./client/
RUN cd client && npm install
COPY client/ ./client/
RUN cd client && npm run build

# ==========================================
# ETAPA 2: Servidor de producción para el Frontend (Nginx)
# ==========================================
FROM nginx:alpine AS frontend
COPY --from=build-frontend /app/client/dist /usr/share/nginx/html
# Configuración para soportar recargas y prefijo /protesis/ con o sin rewrite del proxy
RUN printf 'server {\n  listen 80;\n  client_max_body_size 20M;\n  location = /protesis { return 301 /protesis/; }\n  location ^~ /protesis/ {\n    alias /usr/share/nginx/html/;\n    index index.html;\n    try_files $uri $uri/ /index.html;\n  }\n  location / {\n    root /usr/share/nginx/html;\n    index index.html;\n    try_files $uri $uri/ /index.html;\n  }\n}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

# ==========================================
# ETAPA 3: Entorno de ejecución para el Backend
# ==========================================
FROM node:22-alpine AS backend
WORKDIR /app/server
ENV NODE_ENV=production
COPY server/package*.json ./
RUN npm ci --omit=dev || npm install --omit=dev
COPY server/ ./
EXPOSE 5000
CMD ["node", "index.js"]
