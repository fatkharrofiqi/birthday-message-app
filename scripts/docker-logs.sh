#!/bin/bash

SERVICE=${1:-""}

if [ -z "$SERVICE" ]; then
  echo "📋 Showing logs for all services (press Ctrl+C to exit)..."
  docker compose logs -f
else
  echo "📋 Showing logs for $SERVICE (press Ctrl+C to exit)..."
  docker compose logs -f "$SERVICE"
fi
