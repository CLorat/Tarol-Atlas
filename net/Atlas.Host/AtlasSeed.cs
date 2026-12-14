using System.Text.Json;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Primitives;
using Tarol.Results;
using Tarol.StronglyTypedId;

namespace Atlas.Hosting;

/// <summary>
/// Loads an organisation file (seed/organisation.json) through the generated commands, as an editor would: the organisation's
/// description, teams (led by a management role, set once the roles exist), the site categories and space types, sites with their owner team and categories, the regimes with their clauses, the business domains and their subdomains, business areas, their processes, the spaces, the system types, the technical systems and what the processes need of them, the devices, applications, data stores and interfaces of the systems (D-27), the operating systems and hosts they run on (D-28), and
/// the interested parties and their requirements, the scope, the roles, the teams' leads and the policies, the objectives, management reviews and communication (taken over from legacy/v1's
/// LandscapeSeed: by name, through the pipeline). Every step is an event of the actor <c>System("Seed")</c>. Stops at the first
/// refusal and says which item it was.
/// </summary>
public static class AtlasSeed
{
    /// <summary>Runs the file's commands if the store is still empty (<see cref="AtlasStorage.IsEmpty"/>), never into data in use.</summary>
    /// <param name="services">The host's services.</param>
    /// <param name="path">The organisation file.</param>
    /// <param name="tenant">The tenant to fill.</param>
    /// <param name="cancellationToken">Cancels the run.</param>
    /// <returns><see langword="true"/> when the seed was loaded, <see langword="false"/> when the store held data.</returns>
    public static async Task<bool> RunIfEmpty(IServiceProvider services, string path, Guid tenant, CancellationToken cancellationToken)
    {
        if (!await AtlasStorage.IsEmpty(services, cancellationToken))
            return false;
        await Run(services, path, tenant, cancellationToken);
        return true;
    }

    /// <summary>Runs the file's commands in the tenant.</summary>
    /// <param name="services">The host's services.</param>
    /// <param name="path">The organisation file.</param>
    /// <param name="tenant">The tenant to fill.</param>
    /// <param name="cancellationToken">Cancels the run.</param>
    /// <returns>A task.</returns>
    public static async Task Run(IServiceProvider services, string path, Guid tenant, CancellationToken cancellationToken)
    {
        using var scope = services.CreateScope();
        var pipeline = scope.ServiceProvider.GetRequiredService<ChangePipeline>();
        var context = OperationContext.Start(Actor.System("Seed"), (Id<ITenant>)tenant, TimeProvider.System);
        using var file = JsonDocument.Parse(await File.ReadAllBytesAsync(path, cancellationToken));
        var root = file.RootElement;

        async Task<Guid> Create<T>(ICreation<T> creation, string what) where T : AggregateRoot<T>, IAggregateRoot<T>
            => Check(await pipeline.Run(creation, context, cancellationToken: cancellationToken), what).StreamId;
        async Task Change<T>(IChange<T> change, string what) where T : AggregateRoot<T>, IAggregateRoot<T>
            => Check(await pipeline.Run(change, context, cancellationToken: cancellationToken), what);

        var organisation = root.GetProperty("organisation");
        await Change(new DescribeOrganisation(V(OrganisationName.Create(organisation.GetProperty("name").GetString()!)),
            Text(organisation, "legal-name", v => V(LegalName.Create(v))), Text(organisation, "register-entry", v => V(RegisterEntry.Create(v))),
            Text(organisation, "description", v => V(Description.Create(v))), Text(organisation, "website", v => V(Url.Create(v)))), "organisation");

        var teams = new Dictionary<string, Id<Team>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("teams").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            teams[name] = (Id<Team>)await Create(new FormTeam(V(TeamName.Create(name)), Text(x, "description", v => V(Description.Create(v))),
                Option.None, Text(x, "mail", v => V(MailAddress.Create(v))), Text(x, "chat", v => V(ChatChannel.Create(v))),
                Text(x, "phone", v => V(PhoneNumber.Create(v))), Text(x, "on-call", v => V(OnCallNote.Create(v))),
                Text(x, "on-call-schedule", v => V(Url.Create(v)))), name);
        }
        Id<Team> TeamOf(string name, string where)
            => teams.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown team {name}");

        // the catalogues an organisation configures (D-20): what its sites are used as, the types of space they are divided into
        var categories = new Dictionary<string, Id<SiteCategory>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "site-categories"))
        {
            var name = x.GetProperty("name").GetString()!;
            categories[name] = (Id<SiteCategory>)await Create(new DefineSiteCategory(V(SiteCategoryName.Create(name)),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }
        var spaceTypes = new Dictionary<string, Id<SpaceType>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "space-types"))
        {
            var name = x.GetProperty("name").GetString()!;
            spaceTypes[name] = (Id<SpaceType>)await Create(new DefineSpaceType(V(SpaceTypeName.Create(name)),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        var sites = new Dictionary<string, Id<Site>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("sites").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            sites[name] = (Id<Site>)await Create(new OpenSite(TeamOf(x.GetProperty("owner").GetString()!, name), V(SiteName.Create(name)),
                Strings(x, "categories", v => categories.TryGetValue(v, out var c) ? c : throw new InvalidOperationException($"{name}: unknown site category {v}")),
                Text(x, "address", v => V(Address.Create(v))),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }
        Id<Site> SiteOf(string name, string where)
            => sites.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown site {name}");

        // the regimes the management system follows, with their clauses as data (D-17); processes and requirements name them
        var regimes = new Dictionary<string, Id<Regime>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "regimes"))
        {
            var name = x.GetProperty("name").GetString()!;
            var id = (Id<Regime>)await Create(new AdoptRegime(TeamOf(x.GetProperty("owner").GetString()!, name), V(RegimeName.Create(name)),
                Enum.Parse<RegimeKind>(x.GetProperty("kind").GetString()!), Text(x, "reference", v => V(RequirementReference.Create(v))),
                Text(x, "description", v => V(Description.Create(v)))), name);
            regimes[name] = id;
            foreach (var c in Items(x, "clauses"))
            {
                var code = c.GetProperty("code").GetString()!;
                await Create(new RecordClause(id, V(ClauseCode.Create(code)), V(ClauseTitle.Create(c.GetProperty("title").GetString()!)),
                    Text(c, "group", v => V(ClauseGroup.Create(v))), Text(c, "description", v => V(Description.Create(v)))), $"{name} {code}");
            }
        }
        Id<Regime> RegimeOf(string name, string where)
            => regimes.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown regime {name}");

        // the business domains, the pillars (D-19); then the areas the domains are cut into (D-9), their processes with their
        // kind and the domains they support
        var domains = new Dictionary<string, Id<BusinessDomain>>(StringComparer.Ordinal);
        Id<BusinessDomain> DomainOf(string name, string where)
            => domains.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown business domain {name}");
        foreach (var x in root.GetProperty("business-domains").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            var description = Text(x, "description", v => V(Description.Create(v)));
            // a subdomain names its domain, listed before it (D-25)
            domains[name] = Text(x, "parent", v => v) is { IsSome: true } parent
                ? (Id<BusinessDomain>)await Create(new DefineSubdomain(DomainOf(parent.GetValueOrThrow(), name),
                    V(BusinessDomainName.Create(name)), description), name)
                : (Id<BusinessDomain>)await Create(new DefineBusinessDomain(V(BusinessDomainName.Create(name)), description), name);
        }

        var areas = new Dictionary<string, Id<BusinessArea>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("business-areas").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            areas[name] = (Id<BusinessArea>)await Create(new EstablishBusinessArea(TeamOf(x.GetProperty("owner").GetString()!, name),
                V(BusinessAreaName.Create(name)), Strings(x, "domains", v => DomainOf(v, name)),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }
        Id<BusinessArea> AreaOf(string name, string where)
            => areas.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown business area {name}");

        var processes = new Dictionary<string, Id<BusinessProcess>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("processes").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            processes[name] = (Id<BusinessProcess>)await Create(new DefineProcess(AreaOf(x.GetProperty("area").GetString()!, name), TeamOf(x.GetProperty("owner").GetString()!, name),
                V(ProcessName.Create(name)), Enum.Parse<ProcessKind>(x.GetProperty("kind").GetString()!),
                Strings(x, "domains", v => DomainOf(v, name)), Text(x, "description", v => V(Description.Create(v))), Text(x, "inputs", v => V(ProcessInputs.Create(v))),
                Text(x, "outputs", v => V(ProcessOutputs.Create(v))), Text(x, "boundary", v => V(ProcessBoundary.Create(v))),
                Strings(x, "sites", v => SiteOf(v, name)), Strings(x, "regimes", v => RegimeOf(v, name))), name);
        }

        Id<BusinessProcess> ProcessOf(string name, string where)
            => processes.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown process {name}");

        // the spaces the sites are divided into, a parent before what is inside it, then what each process needs (D-20);
        // a space is named by its site and name, "HAM-2/Cold store 1"
        var spaces = new Dictionary<string, Id<Space>>(StringComparer.Ordinal);
        Id<Space> SpaceOf(string site, string name, string where)
            => spaces.TryGetValue($"{site}/{name}", out var id) ? id : throw new InvalidOperationException($"{where}: unknown space {site}/{name}");
        foreach (var x in Items(root, "spaces"))
        {
            var site = x.GetProperty("site").GetString()!;
            var name = x.GetProperty("name").GetString()!;
            var where = $"{site}/{name}";
            var typeName = x.GetProperty("type").GetString()!;
            var type = spaceTypes.TryGetValue(typeName, out var t) ? t : throw new InvalidOperationException($"{where}: unknown space type {typeName}");
            var owner = TeamOf(x.GetProperty("owner").GetString()!, where);
            var description = Text(x, "description", v => V(Description.Create(v)));
            spaces[where] = Text(x, "parent", v => v) is { IsSome: true } parent
                ? (Id<Space>)await Create(new AddSubSpace(SpaceOf(site, parent.GetValueOrThrow(), where), owner, type, V(SpaceName.Create(name)), description), where)
                : (Id<Space>)await Create(new AddSpace(SiteOf(site, where), owner, type, V(SpaceName.Create(name)), description), where);
        }
        foreach (var x in Items(root, "needs"))
        {
            var process = x.GetProperty("process").GetString()!;
            var where = $"{process} needs {x.GetProperty("site").GetString()}/{x.GetProperty("space").GetString()}";
            await Create(new RecordNeed(ProcessOf(process, where), SpaceOf(x.GetProperty("site").GetString()!, x.GetProperty("space").GetString()!, where),
                Enum.Parse<NeedImportance>(x.GetProperty("importance").GetString()!), Level(x), Text(x, "note", v => V(Description.Create(v)))), where);
        }
        // a need of a kind of space raises every such space at the process's sites (D-23)
        foreach (var x in Items(root, "space-type-needs"))
        {
            var process = x.GetProperty("process").GetString()!;
            var typeName = x.GetProperty("space-type").GetString()!;
            var where = $"{process} needs a {typeName}";
            await Create(new RecordSpaceTypeNeed(ProcessOf(process, where),
                spaceTypes.TryGetValue(typeName, out var t) ? t : throw new InvalidOperationException($"{where}: unknown space type {typeName}"),
                Enum.Parse<NeedImportance>(x.GetProperty("importance").GetString()!), Level(x), Text(x, "note", v => V(Description.Create(v)))), where);
        }

        // the system types, the technical systems and what each process needs of them (D-21)
        var systemTypes = new Dictionary<string, Id<SystemType>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "system-types"))
        {
            var name = x.GetProperty("name").GetString()!;
            systemTypes[name] = (Id<SystemType>)await Create(new DefineSystemType(V(SystemTypeName.Create(name)), Text(x, "description", v => V(Description.Create(v)))), name);
        }
        var systems = new Dictionary<string, Id<TechnicalSystem>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "technical-systems"))
        {
            var name = x.GetProperty("name").GetString()!;
            var typeName = x.GetProperty("type").GetString()!;
            var type = systemTypes.TryGetValue(typeName, out var t) ? t : throw new InvalidOperationException($"{name}: unknown system type {typeName}");
            var owner = TeamOf(x.GetProperty("owner").GetString()!, name);
            var vendor = Text(x, "vendor", v => V(Vendor.Create(v)));
            var description = Text(x, "description", v => V(Description.Create(v)));
            // a part names its whole, listed before it (D-26)
            systems[name] = Text(x, "parent", v => v) is { IsSome: true } whole
                ? (Id<TechnicalSystem>)await Create(new AddSubsystem(systems.TryGetValue(whole.GetValueOrThrow(), out var w) ? w
                    : throw new InvalidOperationException($"{name}: unknown technical system {whole.GetValueOrThrow()}"),
                    owner, V(SystemName.Create(name)), type, vendor, description), name)
                : (Id<TechnicalSystem>)await Create(new AddTechnicalSystem(owner, type, V(SystemName.Create(name)), vendor, description), name);
        }
        foreach (var x in Items(root, "system-needs"))
        {
            var process = x.GetProperty("process").GetString()!;
            var system = x.GetProperty("system").GetString()!;
            var where = $"{process} needs {system}";
            await Create(new RecordSystemNeed(ProcessOf(process, where),
                systems.TryGetValue(system, out var a) ? a : throw new InvalidOperationException($"{where}: unknown technical system {system}"),
                Enum.Parse<NeedImportance>(x.GetProperty("importance").GetString()!),
                Need(x, "confidentiality"), Need(x, "integrity"), Need(x, "availability"), Text(x, "note", v => V(Description.Create(v)))), where);
        }

        // what the technical systems are made of (D-27): the data categories, the devices, applications and data stores of a
        // system or one of its parts, then the interfaces between them, each end named by its kind: {"application": "TMS core"}, {"device": …}, {"store": …}
        Id<TechnicalSystem> SystemOf(string name, string where)
            => systems.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown technical system {name}");
        var dataCategories = new Dictionary<string, Id<DataCategory>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "data-categories"))
        {
            var name = x.GetProperty("name").GetString()!;
            dataCategories[name] = (Id<DataCategory>)await Create(new DefineDataCategory(V(DataCategoryName.Create(name)),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }
        var devices = new Dictionary<string, Id<Device>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "devices"))
        {
            var name = x.GetProperty("name").GetString()!;
            var space = Text(x, "space", v => v) is { IsSome: true } at
                ? Option.Some(SpaceOf(at.GetValueOrThrow().Split('/')[0], at.GetValueOrThrow().Split('/')[1], name))
                : Option.None;
            devices[name] = (Id<Device>)await Create(new AddDevice(SystemOf(x.GetProperty("system").GetString()!, name),
                TeamOf(x.GetProperty("owner").GetString()!, name), V(ComponentName.Create(name)),
                Enum.Parse<DeviceKind>(x.GetProperty("kind").GetString()!), Text(x, "vendor", v => V(Vendor.Create(v))),
                Text(x, "model", v => V(DeviceModel.Create(v))), space, Text(x, "description", v => V(Description.Create(v)))), name);
        }
        // the operating systems and the hosts that applications and data stores run on (D-28); a host names the host it runs
        // on before it, and stands in a space written as "SITE/Name"
        var operatingSystems = new Dictionary<string, Id<OperatingSystem>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "operating-systems"))
        {
            var name = x.GetProperty("name").GetString()!;
            operatingSystems[name] = (Id<OperatingSystem>)await Create(new DefineOperatingSystem(V(OperatingSystemName.Create(name)),
                Enum.Parse<OsFamily>(x.GetProperty("family").GetString()!), Day(x, "end-of-support")), name);
        }
        var hosts = new Dictionary<string, Id<Host>>(StringComparer.Ordinal);
        Id<Host> HostOf(string name, string where)
            => hosts.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown host {name}");
        foreach (var x in Items(root, "hosts"))
        {
            var name = x.GetProperty("name").GetString()!;
            var space = Text(x, "space", v => v) is { IsSome: true } at
                ? Option.Some(SpaceOf(at.GetValueOrThrow().Split('/')[0], at.GetValueOrThrow().Split('/')[1], name))
                : Option.None;
            var os = Text(x, "os", v => operatingSystems.TryGetValue(v, out var id) ? id : throw new InvalidOperationException($"{name}: unknown operating system {v}"));
            hosts[name] = (Id<Host>)await Create(new AddHost(Text(x, "runs-on", v => HostOf(v, name)), os,
                TeamOf(x.GetProperty("owner").GetString()!, name), V(HostName.Create(name)), Enum.Parse<HostKind>(x.GetProperty("kind").GetString()!),
                space, Text(x, "provider", v => V(CloudProvider.Create(v))), Text(x, "region", v => V(CloudRegion.Create(v))),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }
        var applications = new Dictionary<string, Id<Application>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "applications"))
        {
            var name = x.GetProperty("name").GetString()!;
            applications[name] = (Id<Application>)await Create(new AddApplication(SystemOf(x.GetProperty("system").GetString()!, name),
                TeamOf(x.GetProperty("owner").GetString()!, name), V(ComponentName.Create(name)), Text(x, "vendor", v => V(Vendor.Create(v))),
                Text(x, "release", v => V(ApplicationVersion.Create(v))), Text(x, "description", v => V(Description.Create(v)))), name);
            if (x.TryGetProperty("hosts", out _))
                await Change(new AssignApplicationHosts(applications[name], Strings(x, "hosts", v => HostOf(v, name))), name);
        }
        var dataStores = new Dictionary<string, Id<DataStore>>(StringComparer.Ordinal);
        foreach (var x in Items(root, "data-stores"))
        {
            var name = x.GetProperty("name").GetString()!;
            dataStores[name] = (Id<DataStore>)await Create(new AddDataStore(SystemOf(x.GetProperty("system").GetString()!, name),
                TeamOf(x.GetProperty("owner").GetString()!, name), V(ComponentName.Create(name)),
                Enum.Parse<StoreKind>(x.GetProperty("kind").GetString()!), Text(x, "technology", v => V(StoreTechnology.Create(v))),
                Text(x, "description", v => V(Description.Create(v)))), name);
            if (x.TryGetProperty("hosts", out _))
                await Change(new AssignDataStoreHosts(dataStores[name], Strings(x, "hosts", v => HostOf(v, name))), name);
        }
        Option<Id<T>> End<T>(JsonElement end, string kind, Dictionary<string, Id<T>> known, string where)
            => end.TryGetProperty(kind, out var n)
                ? Option.Some(known.TryGetValue(n.GetString()!, out var id) ? id : throw new InvalidOperationException($"{where}: unknown {kind} {n.GetString()}"))
                : Option.None;
        foreach (var x in Items(root, "interfaces"))
        {
            var name = x.GetProperty("name").GetString()!;
            var from = x.GetProperty("from");
            var to = x.GetProperty("to");
            await Create(new AddInterface(TeamOf(x.GetProperty("owner").GetString()!, name), V(InterfaceName.Create(name)),
                End(from, "device", devices, name), End(from, "application", applications, name), End(from, "store", dataStores, name),
                End(to, "device", devices, name), End(to, "application", applications, name), End(to, "store", dataStores, name),
                V(Protocol.Create(x.GetProperty("protocol").GetString()!)), Text(x, "ports", v => V(Ports.Create(v))),
                V(InterfacePurpose.Create(x.GetProperty("purpose").GetString()!)),
                Strings(x, "data", v => dataCategories.TryGetValue(v, out var id) ? id : throw new InvalidOperationException($"{name}: unknown data category {v}"))), name);
        }

        // the context (D-11): interested parties, then their requirements and where they apply
        var parties = new Dictionary<string, Id<InterestedParty>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("interested-parties").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            parties[name] = (Id<InterestedParty>)await Create(new AddInterestedParty(TeamOf(x.GetProperty("owner").GetString()!, name),
                V(PartyName.Create(name)), Enum.Parse<PartyKind>(x.GetProperty("kind").GetString()!),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        // requirements, the standards (ISO/IEC 27001, ISO 9001, GDP) among them like the laws (D-14)
        var requirements = new Dictionary<string, Id<Requirement>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("requirements").EnumerateArray())
        {
            var title = x.GetProperty("title").GetString()!;
            var party = x.GetProperty("party").GetString()!;
            requirements[title] = (Id<Requirement>)await Create(new RecordRequirement(
                parties.TryGetValue(party, out var p) ? p : throw new InvalidOperationException($"{title}: unknown interested party {party}"),
                TeamOf(x.GetProperty("owner").GetString()!, title), V(RequirementTitle.Create(title)),
                Text(x, "description", v => V(Description.Create(v))), Enum.Parse<RequirementSource>(x.GetProperty("source").GetString()!),
                Text(x, "reference", v => V(RequirementReference.Create(v))), x.GetProperty("addressed").GetBoolean(),
                Text(x, "regime", v => RegimeOf(v, title)), Strings(x, "areas", v => AreaOf(v, title)), Strings(x, "sites", v => SiteOf(v, title)),
                // what it applies to beyond areas and sites (D-22): a space as "site/name", space types, technical systems, system types
                Strings(x, "spaces", v => v.Split('/', 2) is [var site, var space] ? SpaceOf(site, space, title) : throw new InvalidOperationException($"{title}: a space is site/name, not {v}")),
                Strings(x, "space-types", v => spaceTypes.TryGetValue(v, out var st) ? st : throw new InvalidOperationException($"{title}: unknown space type {v}")),
                Strings(x, "systems", v => systems.TryGetValue(v, out var sy) ? sy : throw new InvalidOperationException($"{title}: unknown technical system {v}")),
                Strings(x, "system-types", v => systemTypes.TryGetValue(v, out var yt) ? yt : throw new InvalidOperationException($"{title}: unknown system type {v}"))), title);
        }
        Id<Requirement> RequirementOf(string title, string where)
            => requirements.TryGetValue(title, out var id) ? id : throw new InvalidOperationException($"{where}: unknown requirement {title}");

        // the scopes (D-12, D-14: integrated, not one per standard): what each covers, what it leaves out and why, what crosses its boundary
        foreach (var x in root.GetProperty("scopes").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            var id = (Id<Scope>)await Create(new SetScope(TeamOf(x.GetProperty("owner").GetString()!, name), V(ScopeName.Create(name)),
                Text(x, "statement", v => V(Description.Create(v)))), name);
            await Change(new SetScopeBoundary(id, Strings(x, "areas", v => AreaOf(v, name)), Strings(x, "sites", v => SiteOf(v, name))), name);
            foreach (var e in Items(x, "excluded-areas"))
                await Change(new ExcludeArea(id, AreaOf(e.GetProperty("area").GetString()!, name),
                    V(ExclusionReason.Create(e.GetProperty("reason").GetString()!))), name);
            foreach (var e in Items(x, "excluded-sites"))
                await Change(new ExcludeSite(id, SiteOf(e.GetProperty("site").GetString()!, name),
                    V(ExclusionReason.Create(e.GetProperty("reason").GetString()!))), name);
            foreach (var e in Items(x, "interfaces"))
                await Change(new AddScopeInterface(id, Enum.Parse<InterfaceKind>(e.GetProperty("kind").GetString()!),
                    V(Counterpart.Create(e.GetProperty("counterpart").GetString()!)), Text(e, "description", v => V(Description.Create(v)))), name);
        }

        // leadership (D-13): the roles first, since they lead teams, approve policies and chair reviews (D-24); then each team's
        // lead; then the policies, approved when the file gives a version and a day
        var roles = new Dictionary<string, Id<ManagementRole>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("roles").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            roles[name] = (Id<ManagementRole>)await Create(new EstablishRole(V(RoleName.Create(name)),
                V(RoleText.Create(x.GetProperty("responsibilities").GetString()!)), Text(x, "authorities", v => V(RoleText.Create(v))),
                Strings(x, "requirements", v => RequirementOf(v, name))), name);
        }
        Id<ManagementRole> RoleOf(string name, string where)
            => roles.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown role {name}");

        foreach (var x in root.GetProperty("teams").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            if (Text(x, "lead", v => RoleOf(v, name)) is { IsSome: true } lead)
                await Change(new ChangeTeam(TeamOf(name, name), Text(x, "description", v => V(Description.Create(v))), lead,
                    Text(x, "mail", v => V(MailAddress.Create(v))), Text(x, "chat", v => V(ChatChannel.Create(v))),
                    Text(x, "phone", v => V(PhoneNumber.Create(v))), Text(x, "on-call", v => V(OnCallNote.Create(v))),
                    Text(x, "on-call-schedule", v => V(Url.Create(v)))), name);
        }

        foreach (var x in root.GetProperty("policies").EnumerateArray())
        {
            var title = x.GetProperty("title").GetString()!;
            var id = (Id<Policy>)await Create(new DraftPolicy(TeamOf(x.GetProperty("owner").GetString()!, title),
                RoleOf(x.GetProperty("approver").GetString()!, title), V(PolicyTitle.Create(title)),
                Text(x, "description", v => V(Description.Create(v))), Text(x, "document", v => V(Url.Create(v))),
                V(ReviewDays.Create(x.GetProperty("review-days").GetInt32())),
                Strings(x, "requirements", v => RequirementOf(v, title)), Strings(x, "areas", v => AreaOf(v, title)),
                Strings(x, "sites", v => SiteOf(v, title))), title);
            if (Day(x, "approved-on") is { } approvedOn)
                await Change(new ApprovePolicy(id, V(PolicyVersion.Create(x.GetProperty("version").GetString()!)), approvedOn), title);
        }

        // steering (D-18, the DQS whitepaper's K2): objectives, management reviews (held when the file gives the day), communication
        foreach (var x in Items(root, "objectives"))
        {
            var title = x.GetProperty("title").GetString()!;
            await Create(new SetObjective(TeamOf(x.GetProperty("owner").GetString()!, title), V(ObjectiveTitle.Create(title)),
                Text(x, "description", v => V(Description.Create(v))), Text(x, "measure", v => V(ObjectiveMeasure.Create(v))),
                Text(x, "target", v => V(ObjectiveTarget.Create(v))), Text(x, "plan", v => V(RoleText.Create(v))),
                Day(x, "due-on") ?? throw new InvalidOperationException($"{title}: due-on missing"),
                Strings(x, "regimes", v => RegimeOf(v, title)), Strings(x, "processes", v => ProcessOf(v, title))), title);
        }

        foreach (var x in Items(root, "management-reviews"))
        {
            var title = x.GetProperty("title").GetString()!;
            var id = (Id<ManagementReview>)await Create(new PlanManagementReview(RoleOf(x.GetProperty("chair").GetString()!, title),
                V(ReviewTitle.Create(title)), Day(x, "planned-on") ?? throw new InvalidOperationException($"{title}: planned-on missing"),
                Strings(x, "regimes", v => RegimeOf(v, title))), title);
            if (Day(x, "held-on") is { } heldOn)
                await Change(new HoldManagementReview(id, heldOn, Strings(x, "attendees", v => RoleOf(v, title)),
                    Text(x, "inputs", v => V(Description.Create(v))), Text(x, "decisions", v => V(Description.Create(v))),
                    Text(x, "actions", v => V(Description.Create(v)))), title);
        }

        foreach (var x in Items(root, "communication"))
        {
            var subject = x.GetProperty("subject").GetString()!;
            await Create(new AddCommunication(TeamOf(x.GetProperty("owner").GetString()!, subject), V(CommunicationSubject.Create(subject)),
                V(CommunicationAudience.Create(x.GetProperty("audience").GetString()!)), V(CommunicationTiming.Create(x.GetProperty("timing").GetString()!)),
                V(CommunicationChannel.Create(x.GetProperty("channel").GetString()!)), Strings(x, "regimes", v => RegimeOf(v, subject)),
                Strings(x, "processes", v => ProcessOf(v, subject))), subject);
        }
    }

    // the objects of an array property; missing: none
    private static IEnumerable<JsonElement> Items(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) ? v.EnumerateArray() : [];

    // a day as the file writes it: 2027-01-15
    private static DateOnly? Day(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
            ? DateOnly.Parse(v.GetString()!, System.Globalization.CultureInfo.InvariantCulture)
            : null;

    // what a process requires of a technical system it needs (D-23): Normal, High or VeryHigh, for each of C, I and A
    private static ProtectionNeed Need(JsonElement e, string name)
        => Enum.Parse<ProtectionNeed>(e.GetProperty(name).GetString()!);

    // the protection level a process requires of a space or kind of space it needs (D-23)
    private static ProtectionLevel Level(JsonElement e)
        => Enum.Parse<ProtectionLevel>(e.GetProperty("protection").GetString()!);

    // a list of strings, each made into a value; missing: empty
    private static T[] Strings<T>(JsonElement e, string name, Func<string, T> make)
        => e.TryGetProperty(name, out var v) ? [.. v.EnumerateArray().Select(x => make(x.GetString()!))] : [];

    private static Option<T> Text<T>(JsonElement e, string name, Func<string, T> make) where T : notnull
        => e.TryGetProperty(name, out var v) && v.GetString() is { Length: > 0 } s ? make(s) : Option.None;

    // a value from the file, through its rules (a value the rules refuse stops the seed with the refusal)
    private static T V<T>(Result<T> value) where T : notnull
        => value.TryGetValue(out T? v) ? v : throw new InvalidOperationException($"seed: {value}");

    private static ChangeOutcome Check(Result<ChangeOutcome> result, string what)
        => result.TryGetValue(out ChangeOutcome outcome) ? outcome : throw new InvalidOperationException($"seed: {what}: {result}");
}
