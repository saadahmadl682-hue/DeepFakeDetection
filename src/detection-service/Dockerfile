FROM python:3.12-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 \
    libgl1 \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# Download actual Git LFS model files
RUN mkdir -p models/v1.0 && \
    curl -fL --retry 3 \
    "https://media.githubusercontent.com/media/saadahmadl682-hue/DeepFakeDetection/backup-before-edge-deployment/src/detection-service/models/v1.0/model.keras" \
    -o models/v1.0/model.keras && \
    curl -fL --retry 3 \
    "https://media.githubusercontent.com/media/saadahmadl682-hue/DeepFakeDetection/backup-before-edge-deployment/src/detection-service/models/v1.0/model.weights.h5" \
    -o models/v1.0/model.weights.h5 && \
    test "$(stat -c%s models/v1.0/model.keras)" -gt 100000000 && \
    test "$(stat -c%s models/v1.0/model.weights.h5)" -gt 100000000

ENV TF_CPP_MIN_LOG_LEVEL=2
ENV TF_ENABLE_ONEDNN_OPTS=0
ENV MOCK_MODE=false
ENV TMP_DIR=/tmp

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]