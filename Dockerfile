# Tarol Atlas: one image with the server, the web app and git.
#
#   docker build --secret id=npm_token,env=NODE_AUTH_TOKEN -t tarol-atlas .
#   docker run -p 8080:8080 -v /srv/landscape:/landscape:ro -e Atlas__Source__Path=/landscape tarol-atlas
#
# NODE_AUTH_TOKEN reads @clorat packages from GitHub Packages (scope read:packages); it is a build secret, never a layer.

# --- web app -----------------------------------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS ui
WORKDIR /src/ui
RUN corepack enable
COPY ui/package.json ui/pnpm-lock.yaml ui/pnpm-workspace.yaml ui/.npmrc ./
RUN --mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN pnpm install --frozen-lockfile
COPY ui/ ./
RUN pnpm build

# --- server ------------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS server
WORKDIR /src
COPY global.json nuget.config Directory.Build.props Directory.Packages.props Tarol.Atlas.slnx .editorconfig ./
COPY eng/ eng/
RUN eng/tarol-feed.sh
COPY src/ src/
COPY examples/ examples/
COPY --from=ui /src/src/Tarol.Atlas.Server/wwwroot src/Tarol.Atlas.Server/wwwroot
RUN dotnet publish src/Tarol.Atlas.Server -c Release -o /app --nologo \
 && dotnet publish src/Tarol.Atlas.Cli -c Release -o /app --nologo

# --- runtime -----------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
# links the GHCR package to the repository (its permissions and page)
LABEL org.opencontainers.image.source=https://github.com/CLorat/Tarol-Atlas \
      org.opencontainers.image.description="Tarol Atlas server"
RUN apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates openssh-client \
 && rm -rf /var/lib/apt/lists/* \
 && mkdir /data && chown app:app /data
COPY --from=server /app /app
USER app
WORKDIR /data
ENV ASPNETCORE_HTTP_PORTS=8080 \
    Atlas__DataDirectory=/data \
    DOTNET_NOLOGO=1
EXPOSE 8080
VOLUME /data
# bash's /dev/tcp: no curl or wget needed in the image
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD ["/bin/bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${ASPNETCORE_HTTP_PORTS%%[;,]*} && printf 'GET /health/live HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q ' 200 ' <&3"]
ENTRYPOINT ["/app/atlas-server"]
