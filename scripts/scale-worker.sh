#!/bin/bash

if [ -z "$1" ]; then
  echo "❌ Error: Please specify the number of worker instances"
  echo "Usage: pnpm scale:worker <number>"
  echo "Example: pnpm scale:worker 3"
  exit 1
fi

SCALE=$1

if [ "$SCALE" -lt 1 ] || [ "$SCALE" -gt 10 ]; then
  echo "❌ Error: Worker count must be between 1 and 10"
  exit 1
fi

echo "📊 Scaling workers to $SCALE instance(s)..."
docker compose up -d --scale worker=$SCALE worker

if [ $? -eq 0 ]; then
  echo "✅ Successfully scaled to $SCALE worker instance(s)"
else
  echo "❌ Failed to scale workers"
  exit 1
fi

echo ""
echo "Current worker status:"
docker compose ps worker
