#!/bin/bash

echo "🔄 Restarting Birthday Messages App..."
docker compose restart

echo "✅ Services restarted!"
docker compose ps
