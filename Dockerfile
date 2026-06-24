FROM node:18-alpine

WORKDIR /app

# Copy package files and install dependencies
COPY package.json package-lock.json* ./
RUN npm ci --only=production

# Copy source code
COPY . .

# Expose the port (Render sets PORT env var automatically)
EXPOSE 3000

CMD ["node", "src/index.js"]
