#!/bin/bash
# Deploy atoms-demo on the server: build images and start containers.
set -e
cd "$(dirname "$0")/.."
echo "==> Building and starting containers..."
sudo docker compose up -d --build
echo "==> Done. App available at: http://<server>:37890/atoms-demo/"
sudo docker compose ps
