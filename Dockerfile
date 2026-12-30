FROM docker.io/library/debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates clang curl git libc6-dev lld xz-utils
RUN curl -fsSL https://github.com/jdx/mise/releases/download/v2026.12.16/mise-v2026.12.16-linux-x64 -o /usr/local/bin/mise \
 && echo '18b1203efc742337a38bac69d0ad0e083ac1209c1f0f5ba63d69cce79d5cc3c5  /usr/local/bin/mise' | sha256sum -c - \
 && chmod 755 /usr/local/bin/mise
WORKDIR /src
COPY DESIGN.md .
COPY blood blood
ENV BLOOD_CPU=generic
RUN ./blood/flipx build && cd blood \
 && mkdir -p /runtime/app/dist /runtime/app/_generated /runtime/tmp \
 && chmod 1777 /runtime/tmp \
 && cp --parents /lib/x86_64-linux-gnu/libc.so.6 /lib64/ld-linux-x86-64.so.2 /etc/ssl/certs/ca-certificates.crt /runtime \
 && cp -r web /runtime/app/ \
 && cp _generated/blood-dom.min.js /runtime/app/_generated/ \
 && cp dist/flip-x dist/browser.wasm /runtime/app/dist/ \
 && chmod -R a+rX /runtime/app

FROM scratch
COPY --from=build /runtime/ /
COPY LICENSE /app/LICENSE
COPY blood/_generated/blood-web.LICENSE /app/_generated/blood-web.LICENSE
WORKDIR /app
ENV HOST=0.0.0.0 PORT=8080 FLIPX_DATA=/tmp/rooms
USER 65532:65532
ENTRYPOINT ["/app/dist/flip-x"]
