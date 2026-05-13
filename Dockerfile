FROM node:20-alpine

WORKDIR /app

# Install production deps only — keeps the image under 200MB
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

# App code
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY faq.yml business.yml ./

ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000

CMD ["node", "src/server.js"]
