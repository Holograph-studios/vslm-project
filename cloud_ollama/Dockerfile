FROM ollama/ollama:latest

# Hugging Face Spaces & cloud container friendly defaults
ENV OLLAMA_HOST=0.0.0.0:7860 \
    OLLAMA_ORIGINS=* \
    HOME=/tmp \
    OLLAMA_MODELS=/tmp/ollama_models \
    INCLUDE_7B=false

WORKDIR /app

COPY ollama /app/ollama
COPY cloud_ollama/entrypoint.sh /app/entrypoint.sh

RUN chmod +x /app/entrypoint.sh && \
    mkdir -p /tmp/ollama_models && \
    chmod -R 777 /tmp /app

EXPOSE 7860

ENTRYPOINT ["/bin/sh", "/app/entrypoint.sh"]
