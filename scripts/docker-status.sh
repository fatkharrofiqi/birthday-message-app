#!/bin/bash

echo "📊 Birthday Messages App - Service Status"
echo "=========================================="
echo ""
docker compose ps
echo ""
echo "🔢 Running instances:"
echo "Schedulers: $(docker compose ps -q scheduler | wc -l)"
echo "Workers: $(docker compose ps -q worker | wc -l)"
echo "API: $(docker compose ps -q api | wc -l)"
