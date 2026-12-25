FROM node:24-alpine AS build
WORKDIR /srv/frontend

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
# Vite writes this address into the JavaScript, so it is needed now and not when the container starts.
ARG VITE_API_URL
RUN test -n "$VITE_API_URL" || (echo "VITE_API_URL is required" && exit 1)
RUN npx vite build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /srv/frontend/dist /srv
# The Content-Security-Policy header allows requests to this address only.
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
