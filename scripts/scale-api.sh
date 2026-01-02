#!/bin/bash

if [ -z "$1" ]; then
  echo "❌ Error: Please specify number of API instances"
  echo "Usage: pnpm scale:api <number>"
  echo "Example: pnpm scale:api 1"
  exit 1
fi

SCALE=$1

if [ "$SCALE" -ne 1 ]; then
  echo "❌ Error: API service supports only 1 instance"
  echo "   For HA with multiple API instances, set up a load balancer (nginx/haproxy)"
  echo "   Then remove port mapping from api service in docker-compose.yml"
  exit 1
fi

echo "📊 Starting API service..."
docker compose up -d api

if [ $? -eq 0 ]; then
  echo "✅ Successfully started API service"
  echo "   🌐 API accessible at: http://localhost:3000"
else
  echo "❌ Failed to start API"
  exit 1
fi

echo ""
echo "Current API status:"
docker compose ps api
