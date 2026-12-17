FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir Flask==3.1.3 PyMySQL[rsa]==1.1.2 gunicorn==23.0.0
COPY xtapi.py dev.py migrate.py ./
COPY migrations migrations
USER 10001
CMD ["gunicorn","--threads","2","-b","0.0.0.0:8000","xtapi:app"]
