#!/bin/bash

BUILD_FLAG=""
if [ "$1" = "build" ]; then
  BUILD_FLAG="--build"
  echo "🔨 Building and starting all services..."
else
  echo "🚀 Starting all services..."
fi

docker compose up -d $BUILD_FLAG

echo "✅ Services started!"
echo ""
echo "🌐 API accessible at: http://localhost:3000"
echo ""
echo "Running services:"
docker compose ps
