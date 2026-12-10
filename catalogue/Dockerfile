# The Tarol Atlas catalogue: Landscape.Host with the built app in wwwroot and the example landscape as seed. In memory: every
# start (every deploy) begins with the seed again, and nothing is kept.
#
#   docker build --secret id=packages_token,env=NODE_AUTH_TOKEN -t tarol-atlas-catalogue catalogue
#   docker run -p 8080:8080 -e ASPNETCORE_ENVIRONMENT=Staging -e Catalogue__TestUser__User=test tarol-atlas-catalogue
#
# packages_token reads the @clorat npm packages and the Tarol NuGet packages from GitHub Packages (scope read:packages); it is
# a build secret, never a layer. Production (the default environment) signs nobody in and refuses every call; Staging signs
# every request in as Catalogue:TestUser and belongs only behind a proxy that asks for a password (docs/adr/004).

# --- web app -----------------------------------------------------------------------------------------------------------
FROM node:22-bookworm-slim AS ui
WORKDIR /src/ui
RUN corepack enable
COPY ui/package.json ui/pnpm-lock.yaml ui/pnpm-workspace.yaml ui/.npmrc ./
RUN --mount=type=secret,id=packages_token,env=NODE_AUTH_TOKEN pnpm install --frozen-lockfile
COPY ui/ ./
RUN pnpm build

# --- host --------------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS host
WORKDIR /src/net
COPY net/global.json net/nuget.config net/Directory.Build.props net/Directory.Packages.props ./
COPY net/Landscape/Landscape.csproj Landscape/
COPY net/Landscape.Host/Landscape.Host.csproj Landscape.Host/
# NuGet reads a source's credentials from NuGetPackageSourceCredentials_<source>; the token exists only during this RUN
RUN --mount=type=secret,id=packages_token,env=PACKAGES_TOKEN \
    NuGetPackageSourceCredentials_github="Username=docker;Password=$PACKAGES_TOKEN" dotnet restore Landscape.Host
COPY net/Landscape/ Landscape/
COPY net/Landscape.Host/ Landscape.Host/
RUN dotnet publish Landscape.Host -c Release -o /app --no-restore --nologo

# --- runtime -----------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
# links the GHCR package to the repository (its permissions and page)
LABEL org.opencontainers.image.source=https://github.com/CLorat/Tarol-Atlas \
      org.opencontainers.image.description="Tarol Atlas catalogue"
COPY --from=host /app /app
COPY --from=ui /src/ui/dist /app/wwwroot
COPY seed/example-landscape.json /app/seed/example-landscape.json
USER app
WORKDIR /app
ENV ASPNETCORE_HTTP_PORTS=8080 \
    Catalogue__Seed=/app/seed/example-landscape.json \
    DOTNET_NOLOGO=1
EXPOSE 8080
# /api/me answers once the seed is in and somebody is signed in (Staging, Development); in Production it is 401, unhealthy.
# bash's /dev/tcp: no curl or wget needed in the image
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s \
  CMD ["/bin/bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${ASPNETCORE_HTTP_PORTS%%[;,]*} && printf 'GET /api/me HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q ' 200 ' <&3"]
ENTRYPOINT ["/app/Landscape.Host"]
