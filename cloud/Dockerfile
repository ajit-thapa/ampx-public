FROM python:3.11-slim

# Install Node.js 20
RUN apt-get update && apt-get install -y curl && \
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash - && \
    apt-get install -y nodejs && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python deps
COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

# Install frontend deps
COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps --no-audit --no-fund

# Copy everything and build frontend
COPY . .

# Declare build-time vars so Vite can bake them into the JS bundle
ARG VITE_APPWRITE_ENDPOINT
ARG VITE_APPWRITE_PROJECT_ID
ARG VITE_APPWRITE_DATABASE_ID=ampx
ARG VITE_PRO_PRICE_MONTHLY
ARG VITE_PRO_PRICE_YEARLY
ARG VITE_TERMS_URL
ARG VITE_PRIVACY_URL
ENV VITE_APPWRITE_ENDPOINT=$VITE_APPWRITE_ENDPOINT
ENV VITE_APPWRITE_PROJECT_ID=$VITE_APPWRITE_PROJECT_ID
ENV VITE_APPWRITE_DATABASE_ID=$VITE_APPWRITE_DATABASE_ID
ENV VITE_PRO_PRICE_MONTHLY=$VITE_PRO_PRICE_MONTHLY
ENV VITE_PRO_PRICE_YEARLY=$VITE_PRO_PRICE_YEARLY
ENV VITE_TERMS_URL=$VITE_TERMS_URL
ENV VITE_PRIVACY_URL=$VITE_PRIVACY_URL

RUN NODE_OPTIONS=--max-old-space-size=2048 npm run build

EXPOSE 8001
CMD uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-8001}
