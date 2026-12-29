FROM node:22-bookworm-slim AS client
WORKDIR /client
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build
FROM python:3.13-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY alembic.ini .
COPY migrations migrations
COPY datasets datasets
COPY --from=client /client/dist frontend/dist
RUN useradd --create-home analyst && mkdir runtime && chown analyst runtime
USER analyst
EXPOSE 8000
CMD ["uvicorn","backend.main:app","--host","0.0.0.0","--port","8000"]
