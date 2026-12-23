FROM python:3.12-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14
COPY requirements.txt /requirements.txt
RUN python -m pip install --no-cache-dir --only-binary=:all: --require-hashes -r /requirements.txt
RUN --mount=type=cache,id=om-trace-debs,target=/var/cache/apt,sharing=locked \
    rm -f /etc/apt/apt.conf.d/docker-clean && apt-get update && \
    apt-get install -y --no-install-recommends g++ gdb && rm -rf /var/lib/apt/lists/*
COPY runner.py trace.py native.py /
USER 65534:65534
ENTRYPOINT ["python", "-I", "-B", "/runner.py"]
