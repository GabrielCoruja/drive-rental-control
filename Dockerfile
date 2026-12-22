FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
USER node
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=5s --start-period=30s --retries=10 \
  CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["node", "servidor/index.mjs"]
