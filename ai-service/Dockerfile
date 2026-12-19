# E-GİYİM RAG servisi
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HF_HOME=/app/hf-cache
WORKDIR /app

# PyTorch'un yalnızca CPU sürümü (GPU sürümünden ~2 GB daha küçük; embedding için yeterli)
RUN pip install torch --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt .
RUN pip install -r requirements.txt

# Hugging Face embedding modeli imaj oluşturulurken indirilir; çalışırken internet gerekmez
ARG EMBED_MODEL=intfloat/multilingual-e5-small
ENV EMBED_MODEL=${EMBED_MODEL} DATA_DIR=/app/data
RUN python -c "import os; from sentence_transformers import SentenceTransformer as S; S(os.environ['EMBED_MODEL']); S('clip-ViT-B-32')"
# Görsel aramada arka plan silme (isteğe bağlı) ve modelinin önceden indirilmesi
RUN (pip install "rembg[cpu]" && python -c "from rembg import new_session; new_session('u2net')") || echo "rembg kurulamadi"

COPY app ./app
COPY knowledge ./knowledge

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
