FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir Flask==3.1.3 PyMySQL[rsa]==1.1.2 gunicorn==23.0.0 google-cloud-storage==3.4.1 Pillow==12.2.0 qrcode==8.2 pypdf==7.4.1
RUN apt-get update && apt-get install -y --no-install-recommends fonts-wqy-zenhei && rm -rf /var/lib/apt/lists/*
COPY site_visit.py service_paper.py report_updates.py remote_sign.py remote_sign_test.py site_config.py billing.py finance.py reports.py reports_test.py archive.py xtapi.py notifications.py notifications_test.py mailer.py accounts_test.py expenses.py expenses_test.py payroll.py payroll_test.py customer_duplicates.py customer_duplicates_test.py audit.py audit_test.py dev.py migrate.py ./
COPY template/email ./template/email
COPY migrations migrations
COPY handbook.* ./
USER 10001
CMD ["gunicorn","--threads","3","--worker-tmp-dir","/dev/shm","--worker-connections","24","--backlog","32","-b","0.0.0.0:8000","xtapi:app"]
