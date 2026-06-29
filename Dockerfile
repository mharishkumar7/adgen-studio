# Use official Playwright image - has Chromium + all system deps pre-installed
FROM mcr.microsoft.com/playwright:v1.61.1-jammy

WORKDIR /app

# Copy package files first for better layer caching
COPY package*.json ./

# Install Node.js dependencies
RUN npm ci

# Copy all source code
COPY . .

# Build Next.js production bundle
RUN npm run build

# Expose port (Render sets PORT env var automatically)
ENV PORT=3000
EXPOSE 3000

# Start the app directly to speed up startup
CMD ["npx", "next", "start"]
