FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/config.sh /docker-entrypoint.d/40-garagem.sh
RUN chmod +x /docker-entrypoint.d/40-garagem.sh
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
