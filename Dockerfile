# E-GİYİM web uygulaması: React sitesi derlenir, Express backend hem API'yi hem siteyi sunar
# (yapay zeka servisi ayrı imaj: ai-service/Dockerfile)

# 1) Site derleme
FROM node:22-alpine AS site
WORKDIR /site
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Backend
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app/Backend
COPY Backend/package.json Backend/package-lock.json ./
# msnodesqlv8 sadece Windows'taki SQL Server Express içindir; Docker'da mssql (tedious) kullanılır
RUN npm ci --omit=dev --omit=optional && npm cache clean --force
COPY Backend/ ./
COPY database/ /app/database/
COPY --from=site /site/dist /app/frontend/dist
COPY frontend/public/favicon.svg /app/frontend/public/favicon.svg
RUN mkdir -p uploads && chown -R node:node /app
USER node
ENV PORT=3000 SITE_KLASORU=/app/frontend/dist RESIM_KLASORU=/app/clean_dataset
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/catalog?limit=1').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
