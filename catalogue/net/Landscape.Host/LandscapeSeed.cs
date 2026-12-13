using System.Text.Json;
using Tarol.Changes;
using Tarol.Kernel;
using Tarol.Options;
using Tarol.Primitives;
using Tarol.Queries;
using Tarol.Results;
using Tarol.StronglyTypedId;

namespace Landscape.Hosting;

/// <summary>
/// Loads a landscape file (seed/example-landscape.json) through the generated commands, as an editor would: people and teams, vendors with their
/// contracts, frameworks and their majors, sites and the connections between them, identity providers, segments, client networks, patch windows, hosts with their operating systems, sites, segments and patch windows, compliance regimes, systems with their environment, data and its retention, vendors, recovery objectives, typed links, sign-ins and subsystems, components with their subsystems, interfaces, typed links, hosts and frameworks, certificates and where they
/// are installed, accounts in their identity providers and their credentials, the systems' lifecycle steps, devices with their subsystems and interfaces (D-62, D-63, D-68), then the links, each at an interface of its target (a component's or a device's). Every step is an event
/// of the actor <c>System("Seed")</c>. Stops at the first refusal and says which item it was.
/// </summary>
public static class LandscapeSeed
{
    /// <summary>Runs the file's commands in the tenant.</summary>
    /// <param name="services">The host's services.</param>
    /// <param name="path">The landscape file.</param>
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

        // people and teams first (D-42): every owned item names its team (D-43); a person's account follows its identity provider
        var people = new Dictionary<string, Id<Person>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("people").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            people[name] = (Id<Person>)await Create(new AddPerson(Option.None, V(PersonName.Create(name)), Text(x, "mail", v => V(MailAddress.Create(v))),
                Text(x, "phone", v => V(PhoneNumber.Create(v))), Option.None), name);
        }
        var teams = new Dictionary<string, Id<Team>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("teams").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            teams[name] = (Id<Team>)await Create(new FormTeam(V(TeamName.Create(name)), Text(x, "description", v => V(Description.Create(v))),
                Text(x, "mail", v => V(MailAddress.Create(v))), Text(x, "chat", v => V(ChatChannel.Create(v))), Text(x, "phone", v => V(PhoneNumber.Create(v))),
                Text(x, "on-call", v => V(OnCallNote.Create(v))), Text(x, "on-call-schedule", v => V(Url.Create(v))),
                Strings(x, "members", v => people.TryGetValue(v, out var id) ? id : throw new InvalidOperationException($"{name}: unknown person {v}"))), name);
        }
        Id<Team> TeamOf(string name, string where)
            => teams.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown team {name}");

        var vendors = new Dictionary<string, Id<Vendor>>(StringComparer.Ordinal);
        foreach (var v in root.GetProperty("vendors").EnumerateArray())
        {
            var name = v.GetProperty("name").GetString()!;
            var id = (Id<Vendor>)await Create(new RegisterVendor(Text(v, "team", t => TeamOf(t, name)), V(VendorName.Create(name)), Strings(v, "roles", r => Enum.Parse<VendorRole>(r)),  Text(v, "contact", x => V(Contact.Create(x))),
                Text(v, "support", x => V(SupportTerms.Create(x))), Text(v, "website", x => V(Url.Create(x)))), name);
            vendors[name] = id;
            if (v.TryGetProperty("contract", out var contract))
            {
                await Change(new SetVendorContract(id, Text(contract, "id", x => V(ContractId.Create(x))), Day(contract, "ends"),
                    Text(contract, "notice", x => V(NoticePeriod.Create(x))), Text(contract, "sla", x => V(ServiceLevel.Create(x)))), name);
            }
            if (v.TryGetProperty("dpa", out var dpa) && dpa.GetBoolean()) await Change(new SetDataProcessingAgreement(id, true), name);
            if (v.TryGetProperty("certifications", out _))
                await Change(new SetVendorCertifications(id, Strings(v, "certifications", x => V(Certification.Create(x)))), name);
        }
        Id<Vendor> VendorOf(string name, string where)
            => vendors.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown vendor {name}");

        var frameworks = new Dictionary<string, Id<Framework>>(StringComparer.Ordinal);
        foreach (var f in root.GetProperty("frameworks").EnumerateArray())
        {
            var name = f.GetProperty("name").GetString()!;
            var id = (Id<Framework>)await Create(new RegisterFramework(V(FrameworkName.Create(name)), Enum.Parse<FrameworkCategory>(f.GetProperty("category").GetString()!),
                Option.None), name);
            frameworks[name] = id;
            foreach (var major in f.GetProperty("majors").EnumerateObject())
            {
                DateOnly? end = major.Value.ValueKind == JsonValueKind.String ? DateOnly.Parse(major.Value.GetString()!, System.Globalization.CultureInfo.InvariantCulture) : null;
                await Change(new AddMajor(id, V(MajorVersion.Create(major.Name)), end), $"{name} {major.Name}");
            }
        }

        // "Ubuntu 24.04": the framework's name, a space, the major
        (Id<Framework> Framework, MajorVersion Major) FrameworkMajor(string text, string where)
        {
            var cut = text.LastIndexOf(' ');
            return frameworks.TryGetValue(text[..cut], out var framework)
                ? (framework, V(MajorVersion.Create(text[(cut + 1)..])))
                : throw new InvalidOperationException($"{where}: unknown framework {text[..cut]}");
        }

        var sites = new Dictionary<string, Id<Site>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("sites").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            sites[name] = (Id<Site>)await Create(new OpenSite(Text(x, "team", t => TeamOf(t, name)), Text(x, "provider", v => VendorOf(v, name)), V(SiteName.Create(name)),
                Enum.Parse<SiteKind>(x.GetProperty("kind").GetString()!), Text(x, "location", v => V(SiteLocation.Create(v))),  Text(x, "description", v => V(Description.Create(v)))), name);
        }
        Id<Site> SiteOf(string name, string where)
            => sites.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown site {name}");
        var connections = new Dictionary<string, Id<SiteConnection>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("site-connections").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            var contract = x.TryGetProperty("contract", out var c) ? c : default;
            connections[name] = (Id<SiteConnection>)await Create(new AddSiteConnection(SiteOf(x.GetProperty("site").GetString()!, name), Text(x, "provider", v => VendorOf(v, name)),
                V(SiteConnectionName.Create(name)), Enum.Parse<SiteConnectionKind>(x.GetProperty("kind").GetString()!),
                SiteOf(x.GetProperty("peer").GetString()!, name),
                x.TryGetProperty("bandwidth", out var bandwidth) ? V(Bandwidth.Create(bandwidth.GetInt32())) : Option.None,
                x.GetProperty("redundant").GetBoolean(),
                contract.ValueKind == JsonValueKind.Object ? Text(contract, "id", v => V(ContractId.Create(v))) : Option.None,
                contract.ValueKind == JsonValueKind.Object ? Day(contract, "ends") : null,
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        // identity providers (D-29): registered first, then whom each takes its users from and trusts, by name
        var identityProviders = new Dictionary<string, Id<IdentityProvider>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("identity-providers").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            identityProviders[name] = (Id<IdentityProvider>)await Create(new RegisterIdentityProvider(Text(x, "team", t => TeamOf(t, name)), Text(x, "site", v => SiteOf(v, name)),
                V(IdentityProviderName.Create(name)), Enum.Parse<IdentityProviderKind>(x.GetProperty("kind").GetString()!),
                Text(x, "product", v => V(IdentityProduct.Create(v))), Text(x, "domain", v => V(IdentityDomain.Create(v))),
                x.TryGetProperty("cloud", out var cloud) && cloud.GetBoolean(), x.GetProperty("mfa").GetBoolean(), [], [],  Text(x, "description", v => V(Description.Create(v)))), name);
        }
        Id<IdentityProvider> IdentityProviderOf(string name, string where)
            => identityProviders.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown identity provider {name}");
        foreach (var x in root.GetProperty("identity-providers").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            if (!x.TryGetProperty("synced-from", out _) && !x.TryGetProperty("trusts", out _)) continue;
            await Change(new SetIdentityProviderFederation(identityProviders[name], Strings(x, "synced-from", v => IdentityProviderOf(v, name)),
                Strings(x, "trusts", v => IdentityProviderOf(v, name))), name);
        }

        // a person's account at an identity provider, once the providers are there
        foreach (var x in root.GetProperty("people").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            if (!x.TryGetProperty("identity-provider", out _)) continue;
            await Change(new ChangePerson(people[name], Text(x, "identity-provider", v => IdentityProviderOf(v, name)), V(PersonName.Create(name)),
                Text(x, "mail", v => V(MailAddress.Create(v))), Text(x, "phone", v => V(PhoneNumber.Create(v))),
                Text(x, "login", v => V(LoginName.Create(v)))), name);
        }

        var segments = new Dictionary<string, Id<Segment>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("segments").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            segments[name] = (Id<Segment>)await Create(new AddSegment(Text(x, "team", t => TeamOf(t, name)), Text(x, "site", v => SiteOf(v, name)), V(SegmentName.Create(name)),
                Enum.Parse<TrustLevel>(x.GetProperty("trust").GetString()!),
                x.TryGetProperty("vlan", out var vlan) ? V(VlanId.Create(vlan.GetInt32())) : Option.None,
                Strings(x, "cidrs", v => V(Cidr.Create(v))), 
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        // patch windows (D-32) before the hosts patched in them
        var windows = new Dictionary<string, Id<MaintenanceWindow>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("maintenance-windows").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            windows[name] = (Id<MaintenanceWindow>)await Create(new AddMaintenanceWindow(Text(x, "team", t => TeamOf(t, name)), V(WindowName.Create(name)),
                Enum.Parse<WindowFrequency>(x.GetProperty("frequency").GetString()!), Enum.Parse<Weekday>(x.GetProperty("weekday").GetString()!),
                Enumerated<MonthWeek>(x, "week"), x.TryGetProperty("offset-days", out var offset) ? V(DayOffset.Create(offset.GetInt32())) : Option.None,
                V(ClockTime.Create(x.GetProperty("start").GetString()!)), V(WindowHours.Create(x.GetProperty("hours").GetInt32())),
                V(TimeZoneName.Create(x.GetProperty("time-zone").GetString()!)), 
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        // network devices (D-38) in their HA groups (D-39), then the firewalls the site connections end on
        var haGroups = new Dictionary<string, Id<HaGroup>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("ha-groups").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            haGroups[name] = (Id<HaGroup>)await Create(new FormHaGroup(Text(x, "team", t => TeamOf(t, name)), V(HaGroupName.Create(name)), Enum.Parse<HaMode>(x.GetProperty("mode").GetString()!),  Text(x, "description", v => V(Description.Create(v)))), name);
        }
        var devices = new Dictionary<string, Id<NetworkDevice>>(StringComparer.Ordinal);
        Id<NetworkDevice> DeviceOf(string name, string where)
            => devices.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown network device {name}");
        Id<Segment> SegmentNamed(string name, string where)
            => segments.TryGetValue(name, out var id) ? id : throw new InvalidOperationException($"{where}: unknown segment {name}");
        foreach (var x in root.GetProperty("network-devices").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            var os = Text(x, "os", v => FrameworkMajor(v, name));
            var id = (Id<NetworkDevice>)await Create(new RegisterNetworkDevice(Vendor: Text(x, "vendor", v => VendorOf(v, name)), OperatingSystem: os.Map(o => o.Framework),
                Name: V(DeviceName.Create(name)), Kind: Enum.Parse<DeviceKind>(x.GetProperty("kind").GetString()!), Product: Text(x, "product", v => V(ProductName.Create(v))),
                OsVersion: os.Map(o => o.Major), Team: Text(x, "team", t => TeamOf(t, name)), Description: Text(x, "description", v => V(Description.Create(v)))), name);
            devices[name] = id;
            if (x.TryGetProperty("site", out var site)) await Change(new AssignDeviceSite(id, SiteOf(site.GetString()!, name)), name);
            if (x.TryGetProperty("management-segment", out var mgmt)) await Change(new AssignDeviceManagementSegment(id, SegmentNamed(mgmt.GetString()!, name)), name);
            if (x.TryGetProperty("patch-window", out var window))
            {
                if (!windows.TryGetValue(window.GetString()!, out var w)) throw new InvalidOperationException($"{name}: unknown patch window {window.GetString()}");
                await Change(new AssignDevicePatchWindow(id, w), name);
            }
            if (x.TryGetProperty("support-by", out _)) await Change(new SetDeviceSupport(id, Text(x, "support-by", v => VendorOf(v, name))), name);
            if (x.TryGetProperty("ha-group", out var group))
            {
                if (!haGroups.TryGetValue(group.GetString()!, out var g)) throw new InvalidOperationException($"{name}: unknown HA group {group.GetString()}");
                await Change(new JoinHaGroup(id, g, Enum.Parse<HaRole>(x.GetProperty("ha-role").GetString()!)), name);
            }
            if (x.TryGetProperty("separates", out _)) await Change(new SetFirewallSegments(id, Strings(x, "separates", v => SegmentNamed(v, name))), name);
        }
        foreach (var x in root.GetProperty("device-connections").EnumerateArray())
        {
            var device = x.GetProperty("device").GetString()!;
            var peer = x.GetProperty("peer").GetString()!;
            var what = $"{device} – {peer}";
            await Create(new ConnectDevices(DeviceOf(device, what), DeviceOf(peer, what), Enum.Parse<DeviceLinkKind>(x.GetProperty("kind").GetString()!),
                x.TryGetProperty("speed", out var speed) ? V(Bandwidth.Create(speed.GetInt32())) : Option.None, x.GetProperty("redundant").GetBoolean(),
                Text(x, "ports", v => V(PortNote.Create(v))), Text(x, "description", v => V(Description.Create(v)))), what);
        }
        foreach (var x in root.GetProperty("site-connections").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            if (x.TryGetProperty("site-device", out _) || x.TryGetProperty("peer-device", out _))
                await Change(new SetSiteConnectionDevices(connections[name], Text(x, "site-device", v => DeviceOf(v, name)), Text(x, "peer-device", v => DeviceOf(v, name))), name);
        }

        var hosts = new Dictionary<string, Id<Host>>(StringComparer.Ordinal);
        var decommissionedHosts = new List<(Id<Host> Host, string Name)>();
        foreach (var h in root.GetProperty("hosts").EnumerateArray())
        {
            var name = h.GetProperty("name").GetString()!;
            var os = Text(h, "os", x => FrameworkMajor(x, name));
            var id = (Id<Host>)await Create(new RegisterHost(OperatingSystem: os.Map(o => o.Framework), Name: V(HostName.Create(name)),
                Kind: Enum.Parse<HostKind>(h.GetProperty("kind").GetString()!), OsVersion: os.Map(o => o.Major),
                Team: Text(h, "team", t => TeamOf(t, name)), Description: Text(h, "description", x => V(Description.Create(x)))), name);
            hosts[name] = id;
            if (Day(h, "decommission-on") is { } hostEnds) await Change(new PlanHostDecommission(id, hostEnds), name);
            if (h.TryGetProperty("site", out var site)) await Change(new AssignHostSite(id, SiteOf(site.GetString()!, name)), name);
            if (h.TryGetProperty("switch", out var connected)) await Change(new ConnectHostToSwitch(id, DeviceOf(connected.GetString()!, name)), name);
            if (h.TryGetProperty("segment", out var segment))
            {
                if (!segments.TryGetValue(segment.GetString()!, out var inSegment)) throw new InvalidOperationException($"{name}: unknown segment {segment.GetString()}");
                await Change(new AssignHostSegment(id, inSegment), name);
            }
            if (h.TryGetProperty("patch-window", out var window))
            {
                if (!windows.TryGetValue(window.GetString()!, out var inWindow)) throw new InvalidOperationException($"{name}: unknown patch window {window.GetString()}");
                await Change(new AssignHostPatchWindow(id, inWindow), name);
            }
            if (h.TryGetProperty("state", out var state) && state.GetString() == "Decommissioned") decommissionedHosts.Add((id, name));
        }

        // compliance regimes (D-36) before the systems that fall under them
        var regimes = new Dictionary<string, Id<ComplianceRegime>>(StringComparer.Ordinal);
        foreach (var x in root.GetProperty("regimes").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            regimes[name] = (Id<ComplianceRegime>)await Create(new RegisterRegime(Text(x, "team", t => TeamOf(t, name)), V(RegimeName.Create(name)),
                Text(x, "description", v => V(Description.Create(v)))), name);
        }

        var components = new Dictionary<string, Id<Component>>(StringComparer.Ordinal);
        // "System/component:interface"
        var interfaces = new Dictionary<string, Id<Interface>>(StringComparer.Ordinal);
        var needs = new List<(Id<Component> Source, JsonElement Need, string Where)>();
        var lifecycles = new List<(Id<SoftwareSystem> System, string? State, string Name, JsonElement Item)>();
        var systems = new Dictionary<string, Id<SoftwareSystem>>(StringComparer.Ordinal);
        // each system's subsystems by name (D-66)
        var partsOf = new Dictionary<string, Dictionary<string, Id<Subsystem>>>(StringComparer.Ordinal);
        foreach (var s in root.GetProperty("systems").EnumerateArray())
        {
            var name = s.GetProperty("name").GetString()!;
            var system = (Id<SoftwareSystem>)await Create(new PlanSystem(Text(s, "team", t => TeamOf(t, name)), V(SystemName.Create(name)), 
                Text(s, "description", v => V(Description.Create(v))), Need(s, "c"), Need(s, "i"), Need(s, "a"), EnvironmentOf(s, name)), name);
            lifecycles.Add((system, s.GetProperty("state").GetString(), name, s));
            // its planned dates (D-54), before its lifecycle steps: a retired system is frozen
            if (s.TryGetProperty("plan", out var plan))
                await Change(new PlanSystemDates(system, Day(plan, "go-live"), Day(plan, "sunset"), Day(plan, "retire")), name);
            systems[name] = system;
            if (s.TryGetProperty("vendor", out _) || s.TryGetProperty("support-by", out _))
            {
                await Change(new SetSystemVendors(SoftwareSystem: system, Vendor: Text(s, "vendor", v => VendorOf(v, name)), SupportBy: Strings(s, "support-by", v => VendorOf(v, name))), name);
            }
            if (s.TryGetProperty("data", out var data))
            {
                await Change(new DescribeSystemData(system, Enumerated<DataClassification>(data, "classification"),
                    Strings(data, "categories", v => Enum.Parse<DataCategory>(v, ignoreCase: true)),
                    Strings(data, "regimes", v => regimes.TryGetValue(v, out var regime) ? regime : throw new InvalidOperationException($"{name}: unknown regime {v}"))), name);
                // how long each category is kept (D-37): months, or until the purpose ends with a note
                if (data.TryGetProperty("retention", out var kept))
                {
                    foreach (var r in kept.EnumerateArray())
                    {
                        Option<RetentionMonths> months = r.TryGetProperty("months", out var m) ? V(RetentionMonths.Create(m.GetInt32())) : Option.None;
                        await Change(new SetDataRetention(system, Enum.Parse<DataCategory>(r.GetProperty("category").GetString()!, ignoreCase: true),
                            months.IsSome ? RetentionKind.Fixed : RetentionKind.UntilPurposeEnds, months,
                            Text(r, "basis", v => V(RetentionBasis.Create(v))), Text(r, "note", v => V(RetentionNote.Create(v))),
                            Enum.Parse<Deletion>(r.GetProperty("deletion").GetString()!, ignoreCase: true)), $"{name}: retention");
                    }
                }
            }
            // its DR site, standby and redundancy (D-48)
            if (s.TryGetProperty("continuity", out var continuity))
            {
                await Change(new SetSystemContinuity(system, Text(continuity, "dr-site", v => SiteOf(v, name)),
                    Enumerated<Standby>(continuity, "standby"), Enumerated<Redundancy>(continuity, "redundancy")), name);
            }
            // how it is operated (D-49)
            if (s.TryGetProperty("operations", out var ops))
            {
                Option<Id<Team>> OpsTeam(string key) => Text(ops, key, v => TeamOf(v, name));
                bool? Flag(string key) => ops.TryGetProperty(key, out var f) ? f.GetBoolean() : null;
                await Change(new SetSystemOperations(system, Text(ops, "monitoring", v => V(ToolName.Create(v))),
                    Text(ops, "monitoring-url", v => V(Url.Create(v))), Flag("logging"), Flag("siem"), OpsTeam("alerts"),
                    Enumerated<SupportHours>(ops, "support"), OpsTeam("os-by"), OpsTeam("middleware-by"), OpsTeam("application-by")), name);
            }
            if (s.TryGetProperty("recovery", out var recovery))
            {
                await Change(new SetSystemRecoveryObjectives(system, Objective(recovery, "rto"), Objective(recovery, "rpo"),
                    Text(recovery, "reason", v => V(RecoveryReason.Create(v)))), name);
            }
            if (s.TryGetProperty("documentation", out var docs))
            {
                foreach (var d in docs.EnumerateArray())
                    await Change(new LinkSystemDocumentation(system, LinkTargetOf(d), d.GetProperty("title").GetString()!, V(Url.Create(d.GetProperty("url").GetString()!))), name);
            }
            // how its users sign in (D-31), while it is planned: a retired system gets no new sign-ins
            if (s.TryGetProperty("sign-ins", out var signIns))
            {
                foreach (var x in signIns.EnumerateArray())
                {
                    await Create(new AddSignIn(system, IdentityProviderOf(x.GetProperty("provider").GetString()!, name),
                        Enum.Parse<UserGroup>(x.GetProperty("users").GetString()!), Enum.Parse<SignInProtocol>(x.GetProperty("protocol").GetString()!),
                        x.GetProperty("sso").GetBoolean(), x.GetProperty("mfa").GetBoolean(), Enumerated<Provisioning>(x, "provisioning"),
                        Text(x, "description", v => V(Description.Create(v)))), $"{name}: sign-in");
                }
            }
            // its bounded parts (D-66); a component without one is part of the system's core (D-67)
            var subsystems = new Dictionary<string, Id<Subsystem>>(StringComparer.Ordinal);
            partsOf[name] = subsystems;
            if (s.TryGetProperty("subsystems", out var parts))
            {
                foreach (var x in parts.EnumerateArray())
                {
                    var sname = x.GetProperty("name").GetString()!;
                    subsystems[sname] = (Id<Subsystem>)await Create(new AddSubsystem(system, Text(x, "team", t => TeamOf(t, $"{name}/{sname}")),
                        V(SubsystemName.Create(sname)), Text(x, "description", v => V(Description.Create(v)))), $"{name}/{sname}");
                }
            }
            foreach (var c in s.GetProperty("components").EnumerateArray())
            {
                var cname = c.GetProperty("name").GetString()!;
                var where = $"{name}/{cname}";
                var component = (Id<Component>)await Create(new AddComponent(system, V(ComponentName.Create(cname)),
                    Enum.Parse<ComponentKind>(c.GetProperty("kind").GetString()!), Text(c, "description", v => V(Description.Create(v)))), where);
                components[where] = component;
                if (c.TryGetProperty("documentation", out var links))
                {
                    foreach (var d in links.EnumerateArray())
                        await Change(new LinkComponentDocumentation(component, LinkTargetOf(d), d.GetProperty("title").GetString()!, V(Url.Create(d.GetProperty("url").GetString()!))), where);
                }
                if (Day(c, "decommission-on") is { } componentEnds) await Change(new PlanComponentDecommission(component, componentEnds), where);
                if (c.TryGetProperty("subsystem", out var part))
                {
                    if (!subsystems.TryGetValue(part.GetString()!, out var subsystem)) throw new InvalidOperationException($"{where}: unknown subsystem {part.GetString()}");
                    await Change(new AssignComponentSubsystem(component, subsystem), where);
                }
                if (c.TryGetProperty("interfaces", out var offered))
                {
                    foreach (var i in offered.EnumerateArray())
                    {
                        var iname = i.GetProperty("name").GetString()!;
                        interfaces[$"{where}:{iname}"] = (Id<Interface>)await Create(new AddInterface(component, V(InterfaceName.Create(iname)),
                            V(Protocol.Create(i.GetProperty("protocol").GetString()!)),
                            i.TryGetProperty("port", out var port) ? V(Port.Create(port.GetInt32())) : Option.None,
                            Enumerated<Transport>(i, "transport"), Text(i, "description", v => V(Description.Create(v))),
                            Enumerated<Exposure>(i, "exposure")), $"{where}:{iname}");
                    }
                }
                if (c.TryGetProperty("host", out var on))
                {
                    if (!hosts.TryGetValue(on.GetString()!, out var host)) throw new InvalidOperationException($"{where}: unknown host {on.GetString()}");
                    await Change(new AssignComponentHost(component, host), where);
                }
                if (c.TryGetProperty("vendor", out var maker))
                    await Change(new SetComponentVendor(Component: component, Vendor: VendorOf(maker.GetString()!, where)), where);
                if (c.TryGetProperty("frameworks", out var uses))
                {
                    foreach (var u in uses.EnumerateArray())
                    {
                        var (framework, major) = FrameworkMajor(u.GetString()!, where);
                        await Change(new UseFramework(component, framework, major), where);
                    }
                }
                if (c.TryGetProperty("cia", out var assessment))
                {
                    // a local assessment: the needs it names win over the inherited ones
                    await Change(new AssessComponent(component, OptionalNeed(assessment, "c"), OptionalNeed(assessment, "i"), OptionalNeed(assessment, "a"),
                        Text(c, "cia-reason", v => V(AssessmentReason.Create(v)))), where);
                }
                if (c.TryGetProperty("needs", out var list))
                {
                    foreach (var n in list.EnumerateArray()) needs.Add((component, n, where));
                }
            }
        }

        var certificates = new Dictionary<string, Id<Certificate>>(StringComparer.Ordinal);
        foreach (var c in root.GetProperty("certificates").EnumerateArray())
        {
            var subject = c.GetProperty("subject").GetString()!;
            var id = (Id<Certificate>)await Create(new RegisterCertificate(Text(c, "team", t => TeamOf(t, subject)), V(CertificateSubject.Create(subject)), Enum.Parse<CertificateKind>(c.GetProperty("kind").GetString()!),
                Text(c, "issuer", x => V(IssuerName.Create(x))), Text(c, "serial", x => V(SerialNumber.Create(x))), Day(c, "expires")!.Value,
                Enum.Parse<Renewal>(c.GetProperty("renewal").GetString()!)), subject);
            certificates[subject] = id;
            if (c.TryGetProperty("installed-on", out _))
            {
                await Change(new SetCertificateInstallations(id, Strings(c, "installed-on",
                    x => components.TryGetValue(x, out var on) ? on : throw new InvalidOperationException($"{subject}: unknown component {x}"))), subject);
            }
        }

        var accounts = new Dictionary<string, Id<Account>>(StringComparer.Ordinal);
        foreach (var a in root.GetProperty("accounts").EnumerateArray())
        {
            var name = a.GetProperty("name").GetString()!;
            var id = (Id<Account>)await Create(new CreateAccount(Name: V(AccountName.Create(name)), Kind: Enum.Parse<AccountKind>(a.GetProperty("kind").GetString()!),
                System: Text(a, "system", x => systems.TryGetValue(x, out var sys) ? sys : throw new InvalidOperationException($"{name}: unknown system {x}")),
                IdentityProvider: Text(a, "identity-provider", x => IdentityProviderOf(x, name)), Team: Text(a, "team", t => TeamOf(t, name)),
                Description: Text(a, "description", x => V(Description.Create(x)))), name);
            accounts[name] = id;
            if (Enumerated<Credential>(a, "credential") is { } credential)
            {
                await Change(new SetAccountCredential(Account: id, Credential: credential,
                    Certificate: Text(a, "certificate", x => certificates.TryGetValue(x, out var cert) ? cert : throw new InvalidOperationException($"{name}: unknown certificate {x}")),
                    RotationDays: a.TryGetProperty("rotation-days", out var days) ? V(RotationDays.Create(days.GetInt32())) : Option.None), name);
            }
            if (Day(a, "rotated-on") is { } rotated) await Change(new RotateAccountCredential(id, rotated), name);
            if (a.TryGetProperty("state", out var state) && state.GetString() == "Disabled") await Change(new DisableAccount(id), name);
        }

        // a former vendor last: its contract and DPA were recorded while it was active
        foreach (var v in root.GetProperty("vendors").EnumerateArray())
        {
            if (v.TryGetProperty("state", out var state) && state.GetString() == "Former")
                await Change(new EndVendor(vendors[v.GetProperty("name").GetString()!]), v.GetProperty("name").GetString()!);
        }

        // the lifecycle last: a retired system gets no new components (D-12), so its components are added while it is planned
        foreach (var (system, state, name, item) in lifecycles)
        {
            // a live system is retired through sunset (D-20); each step on the day the file gives (D-55)
            if (state is "Live" or "Retiring" or "Retired")
                await Change(new PutSystemLive(system, Day(item, "live-since") ?? throw new InvalidOperationException($"{name}: no live-since")), name);
            if (state is "Retiring" or "Retired")
                await Change(new StartRetiringSystem(system, Day(item, "sunset-since") ?? throw new InvalidOperationException($"{name}: no sunset-since")), name);
            if (state is "Retired")
            {
                // a system is retired once none of its components is active (D-21)
                foreach (var (where, component) in components)
                    if (where.StartsWith(name + "/", StringComparison.Ordinal)) await Change(new DecommissionComponent(component), where);
                await CatchUpLists();
                await Change(new RetireSystem(system), name);
            }
        }

        // review campaigns (D-56) after the lifecycle: a campaign covers the live systems of its scope; the seed puts them under
        // review itself (the outbox worker runs the same reaction later, and skips a system already in the campaign) and
        // records the answers the file gives
        if (root.TryGetProperty("review-campaigns", out var campaigns))
        {
            foreach (var x in campaigns.EnumerateArray())
            {
                var name = x.GetProperty("name").GetString()!;
                var environment = x.TryGetProperty("scope-environment", out var env) ? env.GetString() : null;
                var inScope = lifecycles
                    .Where(l => l.State == "Live")
                    .Where(l => environment is not { } e || string.Equals(l.Item.GetProperty("environment").GetString()?.Replace("-", "", StringComparison.Ordinal), e, StringComparison.OrdinalIgnoreCase))
                    .ToList();
                var campaign = (Id<ReviewCampaign>)await Create(new StartReviewCampaign(Name: V(CampaignName.Create(name)),
                    Team: TeamOf(x.GetProperty("team").GetString()!, name), Due: Day(x, "due")!.Value,
                    ScopeEnvironment: Enumerated<EnvironmentKind>(x, "scope-environment"), ScopeTeam: Option.None,
                    Systems: [.. inScope.Select(l => l.System)]), name);
                foreach (var l in inScope) await Change(new PutSystemUnderReview(l.System, campaign), $"{name}: {l.Name}");
                foreach (var confirmed in Strings(x, "confirmed", v => v))
                    await Change(new ConfirmSystemReview(systems[confirmed]), $"{name}: {confirmed}");
                if (x.TryGetProperty("not-mine", out var declined))
                    foreach (var d in declined.EnumerateObject())
                        await Change(new DeclineSystemReview(systems[d.Name], V(ReviewReason.Create(d.Value.GetString()!))), $"{name}: {d.Name}");
            }
        }

        // client networks (D-26) last: they name the segments and systems they reach
        foreach (var x in root.GetProperty("client-networks").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            Id<Segment> SegmentOf(string n) => segments.TryGetValue(n, out var id) ? id : throw new InvalidOperationException($"{name}: unknown segment {n}");
            Id<SoftwareSystem> SystemOf(string n) => systems.TryGetValue(n, out var id) ? id : throw new InvalidOperationException($"{name}: unknown system {n}");
            var clientNetwork = (Id<ClientNetwork>)await Create(new AddClientNetwork(IdentityProvider: Text(x, "identity-provider", v => IdentityProviderOf(v, name)),
                Site: SiteOf(x.GetProperty("site").GetString()!, name), Segment: SegmentOf(x.GetProperty("segment").GetString()!),
                Provider: Text(x, "provider", v => VendorOf(v, name)), Name: V(ClientNetworkName.Create(name)), Trust: Enum.Parse<TrustLevel>(x.GetProperty("trust").GetString()!),
                Pool: Strings(x, "pool", v => V(Cidr.Create(v))), Mfa: x.GetProperty("mfa").GetBoolean(), ReachesSegments: Strings(x, "reaches-segments", SegmentOf),
                ReachesSystems: Strings(x, "reaches-systems", SystemOf), Clients: x.TryGetProperty("clients", out var count) ? V(ClientCount.Create(count.GetInt32())) : Option.None,
                Team: Text(x, "team", t => TeamOf(t, name)), Description: Text(x, "description", v => V(Description.Create(v)))), name);
            if (x.TryGetProperty("gateway-device", out _))
                await Change(new SetClientNetworkGatewayDevice(clientNetwork, Text(x, "gateway-device", v => DeviceOf(v, name))), name);
        }

        // wireless networks (D-41) behave like client networks: after the segments and systems they reach
        foreach (var x in root.GetProperty("wireless-networks").EnumerateArray())
        {
            var name = x.GetProperty("ssid").GetString()!;
            Id<Segment> SegmentOf(string n) => segments.TryGetValue(n, out var id) ? id : throw new InvalidOperationException($"{name}: unknown segment {n}");
            Id<SoftwareSystem> SystemOf(string n) => systems.TryGetValue(n, out var id) ? id : throw new InvalidOperationException($"{name}: unknown system {n}");
            var wireless = (Id<WirelessNetwork>)await Create(new AddWirelessNetwork(Segment: SegmentOf(x.GetProperty("segment").GetString()!),
                IdentityProvider: Text(x, "identity-provider", v => IdentityProviderOf(v, name)), Ssid: V(Ssid.Create(name)),
                Purpose: Enum.Parse<WirelessPurpose>(x.GetProperty("purpose").GetString()!), Security: Enum.Parse<WirelessSecurity>(x.GetProperty("security").GetString()!),
                Trust: Enum.Parse<TrustLevel>(x.GetProperty("trust").GetString()!), Sites: Strings(x, "sites", v => SiteOf(v, name)),
                ReachesSegments: Strings(x, "reaches-segments", SegmentOf), ReachesSystems: Strings(x, "reaches-systems", SystemOf),
                Team: Text(x, "team", t => TeamOf(t, name)), Description: Text(x, "description", v => V(Description.Create(v)))), name);
            if (x.TryGetProperty("controller", out _) || x.TryGetProperty("cloud-controller", out _))
                await Change(new SetWirelessController(wireless, Text(x, "controller", v => DeviceOf(v, name)), Text(x, "cloud-controller", v => VendorOf(v, name))), name);
        }

        // a host is decommissioned once no active component runs on it (D-23): after its components' systems are retired
        if (decommissionedHosts.Count > 0) await CatchUpLists();
        foreach (var (host, name) in decommissionedHosts) await Change(new DecommissionHost(host), name);

        // RetireSystem and DecommissionHost count the active components in the Components list; the seed runs before the hosted
        // projections start, so it brings them up to date itself (a list that has never run answers Projection.Building)
        // (a list that copies another's columns is current only once that one is, so it takes more than one pass)
        async Task CatchUpLists()
        {
            var projections = services.GetRequiredService<ProjectionHosts>();
            for (var pass = 0; pass < projections.All.Count; pass++)
                foreach (var projection in projections.All) await projection.CatchUp(cancellationToken);
        }

        // devices (D-62) after the systems they belong to, with their interfaces (D-63) beside the components'; a device's
        // interface is named "<device>:<interface>"
        var deviceNeeds = new List<(Id<Device> Source, JsonElement Need, string Where)>();
        // a device's subsystem is one of its system's (D-68), by name
        foreach (var x in root.GetProperty("devices").EnumerateArray())
        {
            var name = x.GetProperty("name").GetString()!;
            var firmware = Text(x, "firmware", v => FrameworkMajor(v, name));
            var device = (Id<Device>)await Create(new RegisterDevice(Vendor: Text(x, "vendor", v => VendorOf(v, name)), Firmware: firmware.Map(f => f.Framework),
                Name: V(DeviceItemName.Create(name)), Kind: Enum.Parse<DeviceType>(x.GetProperty("kind").GetString()!), Model: Text(x, "model", v => V(DeviceModel.Create(v))),
                FirmwareVersion: firmware.Map(f => f.Major), Quantity: V(DeviceQuantity.Create(x.GetProperty("quantity").GetInt32())),
                Team: Text(x, "team", t => TeamOf(t, name)), Description: Text(x, "description", v => V(Description.Create(v)))), name);
            if (x.TryGetProperty("system", out var system))
                await Change(new AssignDeviceSystem(device, systems.TryGetValue(system.GetString()!, out var s) ? s : throw new InvalidOperationException($"{name}: unknown system {system.GetString()}")), name);
            if (x.TryGetProperty("subsystem", out var part))
            {
                var of = x.GetProperty("system").GetString()!;
                if (!partsOf.TryGetValue(of, out var parts) || !parts.TryGetValue(part.GetString()!, out var subsystem))
                    throw new InvalidOperationException($"{name}: unknown subsystem {of}/{part.GetString()}");
                await Change(new AssignDeviceSubsystem(device, subsystem), name);
            }
            if (x.TryGetProperty("site", out var site))
                await Change(new PlaceDevice(device, SiteOf(site.GetString()!, name), Text(x, "location", v => V(DeviceLocation.Create(v)))), name);
            if (x.TryGetProperty("segment", out var segment)) await Change(new AssignDeviceSegment(device, SegmentNamed(segment.GetString()!, name)), name);
            if (x.TryGetProperty("patch-window", out var window))
            {
                if (!windows.TryGetValue(window.GetString()!, out var w)) throw new InvalidOperationException($"{name}: unknown patch window {window.GetString()}");
                await Change(new AssignDeviceWindow(device, w), name);
            }
            if (x.TryGetProperty("interfaces", out var offered))
            {
                foreach (var i in offered.EnumerateArray())
                {
                    var iname = i.GetProperty("name").GetString()!;
                    interfaces[$"{name}:{iname}"] = (Id<Interface>)await Create(new AddDeviceInterface(device, V(InterfaceName.Create(iname)),
                        V(Protocol.Create(i.GetProperty("protocol").GetString()!)),
                        i.TryGetProperty("port", out var port) ? V(Port.Create(port.GetInt32())) : Option.None,
                        Enumerated<Transport>(i, "transport"), Text(i, "description", v => V(Description.Create(v))),
                        Enumerated<Exposure>(i, "exposure")), $"{name}:{iname}");
                }
            }
            if (x.TryGetProperty("needs", out var list))
                foreach (var n in list.EnumerateArray()) deviceNeeds.Add((device, n, name));
        }

        foreach (var (source, n, where) in needs) await AddNeed(source, Option.None, n, where);
        foreach (var (source, n, where) in deviceNeeds) await AddNeed(Option.None, source, n, where);

        async Task AddNeed(Option<Id<Component>> sourceComponent, Option<Id<Device>> sourceDevice, JsonElement n, string where)
        {
            // the interface names the target: the seed's "target" says whose interface it is
            var target = n.GetProperty("target").GetString()!;
            var at = $"{target}:{n.GetProperty("interface").GetString()}";
            if (!interfaces.TryGetValue(at, out var point)) throw new InvalidOperationException($"{where}: unknown interface {at}");
            await Change(new AddLink(SourceComponent: sourceComponent, SourceDevice: sourceDevice, Interface: point, Kind: Enum.Parse<LinkKind>(n.GetProperty("kind").GetString()!),
                Purpose: Text(n, "purpose", v => V(Purpose.Create(v))), Authentication: Enumerated<Authentication>(n, "authentication"),
                Account: Text(n, "account", v => accounts.TryGetValue(v, out var account) ? account : throw new InvalidOperationException($"{where}: unknown account {v}"))),
                $"{where} -> {at}");
        }

        // backups (D-48): of a system or a component, kept at a site or by a vendor
        if (root.TryGetProperty("backups", out var backups))
        {
            foreach (var b in backups.EnumerateArray())
            {
                var of = b.GetProperty("of").GetString()!;
                var at = of.IndexOf(':', StringComparison.Ordinal);
                var (kind, key) = (of[..at], of[(at + 1)..]);
                Option<Id<SoftwareSystem>> backedSystem = kind == "system"
                    ? (systems.TryGetValue(key, out var x) ? x : throw new InvalidOperationException($"backup: unknown system {key}"))
                    : Option.None;
                Option<Id<Component>> backedComponent = kind == "component"
                    ? (components.TryGetValue(key, out var y) ? y : throw new InvalidOperationException($"backup: unknown component {key}"))
                    : Option.None;
                var id = (Id<Backup>)await Create(new AddBackup(backedSystem, backedComponent, Text(b, "site", v => SiteOf(v, of)),
                    Text(b, "vendor", v => VendorOf(v, of)), V(BackupScope.Create(b.GetProperty("scope").GetString()!)),
                    Enum.Parse<BackupFrequency>(b.GetProperty("frequency").GetString()!),
                    b.TryGetProperty("retention-days", out var days) ? V(RetentionDays.Create(days.GetInt32())) : Option.None,
                    Text(b, "description", v => V(Description.Create(v)))), $"backup of {of}");
                if (Day(b, "last-restore-test") is { } tested) await Change(new RecordRestoreTest(id, tested), $"backup of {of}");
            }
        }

        // notes (D-47) last: they name any item, as "system:Webshop", "component:ERP/erp-db", "host:arch-fra1-01"
        if (root.TryGetProperty("notes", out var notes))
        {
            foreach (var n in notes.EnumerateArray())
            {
                var about = n.GetProperty("about").GetString()!;
                var cut = about.IndexOf(':', StringComparison.Ordinal);
                var (kind, key) = (about[..cut], about[(cut + 1)..]);
                Guid id = kind switch
                {
                    "system" when systems.TryGetValue(key, out var x) => x.Value,
                    "component" when components.TryGetValue(key, out var x) => x.Value,
                    "host" when hosts.TryGetValue(key, out var x) => x.Value,
                    _ => throw new InvalidOperationException($"note: unknown item {about}"),
                };
                await Create(new PinNote(id, V(NoteText.Create(n.GetProperty("text").GetString()!))), $"note on {about}");
            }
        }
    }

    // the environment as the file writes it (D-34): production, qa-test, development; required
    private static EnvironmentKind EnvironmentOf(JsonElement system, string name)
        => (system.TryGetProperty("environment", out var v) ? v.GetString() : null) switch
        {
            "production" => EnvironmentKind.Production,
            "qa-test" => EnvironmentKind.QaTest,
            "development" => EnvironmentKind.Development,
            var other => throw new InvalidOperationException($"{name}: environment '{other}' is not production, qa-test or development"),
        };

    // protection needs as the Atlas language writes them: normal, high, very-high
    private static ProtectionNeed Need(JsonElement system, string dimension)
        => Level(system.GetProperty("cia").GetProperty(dimension).GetString());

    private static ProtectionNeed? OptionalNeed(JsonElement cia, string dimension)
        => cia.TryGetProperty(dimension, out var v) ? Level(v.GetString()) : null;

    private static ProtectionNeed Level(string? text)
        => text switch
        {
            "normal" => ProtectionNeed.Normal,
            "high" => ProtectionNeed.High,
            "very-high" => ProtectionNeed.VeryHigh,
            var other => throw new InvalidOperationException($"seed: protection need '{other}' is not normal, high or very-high"),
        };

    // a recovery objective as the file writes it (D-30): 15min, 1h, 4h, 8h, 1d, 3d, 1w; missing: none agreed
    private static RecoveryObjective? Objective(JsonElement recovery, string name)
        => !recovery.TryGetProperty(name, out var v) ? null : v.GetString() switch
        {
            "15min" => RecoveryObjective.Minutes15,
            "1h" => RecoveryObjective.Hour1,
            "4h" => RecoveryObjective.Hours4,
            "8h" => RecoveryObjective.Hours8,
            "1d" => RecoveryObjective.Day1,
            "3d" => RecoveryObjective.Days3,
            "1w" => RecoveryObjective.Week1,
            var other => throw new InvalidOperationException($"seed: recovery objective '{other}' is not 15min, 1h, 4h, 8h, 1d, 3d or 1w"),
        };

    // a link's target (D-47): Runbook, Monitoring, Logs, Tickets, Repository, Documentation, Other; missing: Documentation
    private static LinkTarget LinkTargetOf(JsonElement link)
        => Enumerated<LinkTarget>(link, "kind") ?? LinkTarget.Documentation;

    // an enum by its name, case ignored ("tcp", "ServiceAccount")
    private static T? Enumerated<T>(JsonElement e, string name) where T : struct, Enum
        => e.TryGetProperty(name, out var v) ? Enum.Parse<T>(v.GetString()!, ignoreCase: true) : null;

    // a list of strings, each made into a value ("roles": ["Support", "Hosting"]); missing: empty
    private static T[] Strings<T>(JsonElement e, string name, Func<string, T> make)
        => e.TryGetProperty(name, out var v) ? [.. v.EnumerateArray().Select(x => make(x.GetString()!))] : [];

    // a day as the file writes it: 2026-12-05
    private static DateOnly? Day(JsonElement e, string name)
        => e.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String
            ? DateOnly.Parse(v.GetString()!, System.Globalization.CultureInfo.InvariantCulture)
            : null;

    private static Option<T> Text<T>(JsonElement e, string name, Func<string, T> make) where T : notnull
        => e.TryGetProperty(name, out var v) && v.GetString() is { Length: > 0 } s ? make(s) : Option.None;

    // a value from the file, through its rules (a value the rules refuse stops the seed with the refusal)
    private static T V<T>(Result<T> value) where T : notnull
        => value.TryGetValue(out T? v) ? v : throw new InvalidOperationException($"seed: {value}");

    private static ChangeOutcome Check(Result<ChangeOutcome> result, string what)
        => result.TryGetValue(out ChangeOutcome outcome) ? outcome : throw new InvalidOperationException($"seed: {what}: {result}");
}
