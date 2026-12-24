# Tarol Atlas: Atlas.Host with the built app in wwwroot and the fictional company's organisation file as seed (D-15).
#
#   docker build --secret id=packages_token,env=NODE_AUTH_TOKEN -t tarol-atlas .
#   docker compose -f deploy/atlas/compose.yml up        # with PostgreSQL; see deploy/atlas/README.md
#
# packages_token reads the @clorat npm packages and the Tarol NuGet packages from GitHub Packages (scope read:packages); it is
# a build secret, never a layer. The data is kept in PostgreSQL (ConnectionStrings__Atlas). Without the connection string the
# image refuses to start (D-129), unless Atlas__InMemory=true says it may run in memory (every start begins with the seed
# again). The seed goes into an empty store only. Production (the default environment) signs
# nobody in and refuses every call; Staging signs every request in as Atlas:TestUser and belongs only behind a proxy that asks
# for a password.

# --- web app -----------------------------------------------------------------------------------------------------------
FROM ghcr.io/clorat/mirror/node:22-bookworm-slim AS ui
WORKDIR /src/ui
RUN corepack enable
COPY ui/package.json ui/pnpm-lock.yaml ui/pnpm-workspace.yaml ui/.npmrc ./
RUN --mount=type=secret,id=packages_token,env=NODE_AUTH_TOKEN pnpm install --frozen-lockfile
COPY ui/ ./
RUN pnpm build

# --- host --------------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS host
WORKDIR /src
COPY global.json nuget.config Directory.Build.props Directory.Packages.props ./
COPY net/Atlas/Atlas.csproj net/Atlas/
COPY net/Atlas.Host/Atlas.Host.csproj net/Atlas.Host/
# NuGet reads a source's credentials from NuGetPackageSourceCredentials_<source>; the token exists only during this RUN
RUN --mount=type=secret,id=packages_token,env=PACKAGES_TOKEN \
    NuGetPackageSourceCredentials_github="Username=docker;Password=$PACKAGES_TOKEN" dotnet restore net/Atlas.Host
COPY net/Atlas/ net/Atlas/
COPY net/Atlas.Host/ net/Atlas.Host/
RUN dotnet publish net/Atlas.Host -c Release -o /app --no-restore --nologo

# --- runtime -----------------------------------------------------------------------------------------------------------
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
# links the GHCR package to the repository (its permissions and page)
LABEL org.opencontainers.image.source=https://github.com/CLorat/Tarol-Atlas \
      org.opencontainers.image.description="Tarol Atlas"
COPY --from=host /app /app
COPY --from=ui /src/ui/dist /app/wwwroot
COPY seed/organisation.json /app/seed/organisation.json
USER app
WORKDIR /app
ENV ASPNETCORE_HTTP_PORTS=8080 \
    Atlas__Seed=/app/seed/organisation.json \
    DOTNET_NOLOGO=1
EXPOSE 8080
# D-119: Tarol's readiness (MapTarolHealth), anonymous whatever the sign-in: 200 once the host listens (after the seed is in)
# and the store is ready; /api/me was asked before and is 401 with Entra ID or in Production, so the image never got healthy.
# bash's /dev/tcp: no curl or wget needed in the image
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s \
  CMD ["/bin/bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${ASPNETCORE_HTTP_PORTS%%[;,]*} && printf 'GET /health/ready HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q ' 200 ' <&3"]
ENTRYPOINT ["/app/Atlas.Host"]
