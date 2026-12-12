#!/bin/sh
set -e

PORT_TO_USE="${PORT:-7860}"
export OLLAMA_HOST="0.0.0.0:${PORT_TO_USE}"
export OLLAMA_ORIGINS="*"
export HOME="${HOME:-/tmp}"
export OLLAMA_MODELS="${OLLAMA_MODELS:-/tmp/ollama_models}"

mkdir -p "$OLLAMA_MODELS"

echo "[Cloud Ollama] Starting ollama serve on ${OLLAMA_HOST} (OLLAMA_ORIGINS=*)..."
ollama serve &
SERVER_PID=$!

# Background bootstrap so port 7860 passes cloud health checks immediately
(
  echo "[Cloud Ollama] Waiting for Ollama API to be ready..."
  i=0
  while [ "$i" -lt 60 ]; do
    if ollama list >/dev/null 2>&1; then
      break
    fi
    i=$((i + 1))
    sleep 1
  done

  echo "[Cloud Ollama] Pulling base models (qwen:0.5b, qwen:1.8b)..."
  ollama pull qwen:0.5b || true
  ollama pull qwen:1.8b || true

  if [ "${INCLUDE_7B:-false}" = "true" ]; then
    echo "[Cloud Ollama] INCLUDE_7B=true -> pulling qwen:7b..."
    ollama pull qwen:7b || true
  fi

  for model in mog1-chat mog1-smart mog1-exact mog1-free mog1-qwen-0.5b mog1-qwen-1.8b; do
    if [ -f "/app/ollama/${model}/Modelfile" ]; then
      echo "[Cloud Ollama] Creating ${model}..."
      ollama create "${model}" -f "/app/ollama/${model}/Modelfile" || true
    fi
  done

  if [ -f "/app/ollama/mog1-vslm/Modelfile" ]; then
    echo "[Cloud Ollama] Creating mog1-vslm from GGUF..."
    (cd /app/ollama/mog1-vslm && ollama create mog1-vslm -f Modelfile) || true
  fi

  if [ "${INCLUDE_7B:-false}" = "true" ] && [ -f "/app/ollama/mog1-qwen-7b/Modelfile" ]; then
    echo "[Cloud Ollama] Creating mog1-qwen-7b..."
    ollama create mog1-qwen-7b -f /app/ollama/mog1-qwen-7b/Modelfile || true
  fi

  echo "[Cloud Ollama] All Mog1 models ready!"
  ollama list || true
) &

wait "$SERVER_PID"
