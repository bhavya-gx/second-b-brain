FROM python:3.12-alpine
WORKDIR /app
COPY server.py .
ENV DATA_DIR=/data PORT=8787
VOLUME /data
EXPOSE 8787
USER nobody
CMD ["python3", "server.py"]
