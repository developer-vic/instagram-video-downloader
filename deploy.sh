#!/bin/bash

# Instagram Video Downloader API Deployment Script

set -e

echo "🚀 Deploying Instagram Video Downloader API..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Build and start with docker-compose
echo "📦 Building Docker image..."
docker-compose up --build -d

# Wait for the service to be healthy
echo "⏳ Waiting for service to be ready..."
sleep 10

# Test the health endpoint
echo "🔍 Testing API health..."
if curl -s http://localhost:4000/health | grep -q "ok"; then
    echo "✅ API is running successfully!"
    echo "🌐 API available at: http://localhost:4000"
    echo "📋 Health check: http://localhost:4000/health"
    echo ""
    echo "📖 Example usage:"
    echo "curl -X POST http://localhost:4000/resolve \\"
    echo "  -H 'Content-Type: application/json' \\"
    echo "  -d '{\"url\":\"https://www.instagram.com/reel/DQYtKh3DMQY/\"}'"
    echo ""
    echo "🛑 To stop: docker-compose down"
else
    echo "❌ API health check failed!"
    echo "📋 Check logs: docker-compose logs"
    exit 1
fi
