FROM debian:bookworm-slim

ENV HOME=/home/browser \
    DISPLAY=:99

RUN DEBIAN_FRONTEND=noninteractive apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates \
    chromium \
    curl \
    fonts-liberation \
    fonts-noto-color-emoji \
    novnc \
    openbox \
    socat \
    websockify \
    x11vnc \
    xvfb \
  && rm -rf /var/lib/apt/lists/*

RUN groupadd --gid 1001 browser \
  && useradd --uid 1001 --gid 1001 --create-home --shell /bin/bash browser \
  && mkdir -p /data/chrome-profile /tmp/.X11-unix \
  && chmod 1777 /tmp/.X11-unix \
  && ln -sf /usr/share/novnc/vnc.html /usr/share/novnc/index.html \
  && chown -R browser:browser /data/chrome-profile /home/browser

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh \
  && chmod +x /usr/local/bin/entrypoint.sh

USER browser
WORKDIR /home/browser

EXPOSE 6080 9222

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

