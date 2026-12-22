FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG VITE_SERVER_URL=wss://animal-ball-battle-server.onrender.com
ENV VITE_SERVER_URL=${VITE_SERVER_URL}

COPY . .
RUN npm run build

FROM nginx:alpine AS runtime

ENV PORT=10000
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:$PORT/health || exit 1
