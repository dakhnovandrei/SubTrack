FROM node:24-slim AS ui
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY src src
COPY vite.config.mts tsconfig.json index.html ./
COPY public public
RUN npm run build
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY api api
COPY migrations migrations
COPY alembic.ini pytest.ini .
COPY tests tests
COPY --from=ui /app/dist dist
USER 10001
CMD ["sh","-c","python -m alembic upgrade head && exec uvicorn api.main:app --host 0.0.0.0 --no-access-log"]
