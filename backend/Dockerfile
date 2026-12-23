FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install Tesseract OCR (English + Hindi/Kannada packs for Phase 8 Screenshot OCR)
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-eng \
    tesseract-ocr-hin \
    tesseract-ocr-kan \
    && rm -rf /var/lib/apt/lists/*

# Create non-root user for runtime security
RUN addgroup --system sentinel && adduser --system --ingroup sentinel sentinel

COPY pyproject.toml ./
RUN pip install --upgrade pip && pip install . "pytesseract>=0.3.13,<1.0.0" "Pillow>=11.0.0,<12.0.0"

COPY app ./app

USER sentinel

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '8000'); urllib.request.urlopen(f'http://127.0.0.1:{port}/api/v1/health')" || exit 1

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --timeout-keep-alive 30"]
