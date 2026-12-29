"""The sheets of the import workbook: areas, columns by command and input, examples and rules (types and limits come from
the model, model.py)."""


def c(src, ex=None, label=None, req=None, id=None):
    return dict(src=src, ex=ex, label=label, req=req, id=id or src.split(".")[1])


def pair(id, label, kinds, ex=(None, None), req=True, artlabel=None, namelabel=None):
    # kinds: (Beschriftung, Entität|None, 'Cmd.feld')
    return dict(
        pair=True,
        id=id,
        label=label,
        kinds=kinds,
        ex=ex,
        req=req,
        artlabel=artlabel or f"{label}: Art",
        namelabel=namelabel or f"{label}: Name",
    )


def opt(id, label, values, ex=None, req=False):
    return dict(opt=True, id=id, label=label, values=values, ex=ex, req=req)


def key(label, formula, ex):
    return dict(key=True, id="key", label=label, formula=formula, ex=ex)


PLAN = lambda ex="In Verwendung": opt("zustand", "Zustand", "Zustand", ex)
AREAS = [
    ("ORG", "Organisation", "1F3864", "Wer wir sind: Firma, Teams, Rollen"),
    ("GEB", "Standorte & Räume", "7F6000", "Wo wir arbeiten: Standorte, Gebäude, Räume, Zutritt"),
    ("GES", "Geschäft", "375623", "Was wir tun: Domänen, Bereiche, Prozesse und was sie benötigen"),
    ("LIE", "Lieferanten", "833C0B", "Wer uns beliefert: Lieferanten und Verträge"),
    ("IT", "IT", "2E75B6", "Systeme, Anwendungen, Server, Geräte, Schnittstellen, Konten"),
    ("ITK", "IT-Kataloge", "5B7FA6", "Auswahllisten für die IT: Typen, Betriebssysteme, Hersteller, Merkmale"),
    ("NET", "Netzwerk", "00706B", "Zonen, Segmente, Verbindungen, WAN, VPN, Firewall"),
    ("DS", "Datenschutz", "7030A0", "Datenkategorien und wo sie gespeichert und verarbeitet werden"),
    ("COM", "Compliance & Risiko", "C00000", "Regelwerke, Anforderungen, Geltungsbereich, Risiken"),
    ("STE", "Steuerung", "595959", "Leitlinien, Ziele, Managementbewertung, Kommunikation"),
]
S = []


def sheet(area, name, entity, create, desc, cols, rows=300, rules=(), keycol="name", uniq=True):
    S.append(
        dict(
            area=area,
            name=name,
            tab=f"{area} {name}",
            entity=entity,
            create=create,
            desc=desc,
            cols=cols,
            rows=rows,
            rules=list(rules),
            keycol=keycol,
            uniq=uniq,
        )
    )


D = "description"
# ---------------- ORG
sheet(
    "ORG",
    "Organisation",
    "Organisation",
    "DescribeOrganisation",
    "Genau eine Zeile: die eigene Firma.",
    [
        c("DescribeOrganisation.name", "Muster Logistik"),
        c("DescribeOrganisation.legalName", "Muster Logistik GmbH"),
        c("DescribeOrganisation.registerEntry", "Amtsgericht Hamburg HRB 000000"),
        c("DescribeOrganisation.website", "https://muster-logistik.example", label="Website"),
        c("DescribeOrganisation.description", "Transport und Lagerlogistik für Handel und Pharma."),
    ],
    rows=1,
)
sheet(
    "ORG",
    "Teams",
    "Team",
    "FormTeam",
    "Alle Teams und Abteilungen. Sie sind in fast allen anderen Blättern als „Verantwortet von“ wählbar, daher zuerst ausfüllen.",
    [
        c("FormTeam.name", "IT"),
        c("FormSubTeam.partOf", None),
        c("ReportTeamTo.reportsTo", None),
        c("FormTeam.lead", "Leitung IT"),
        c("FormTeam.mail", "it@muster-logistik.example"),
        c("FormTeam.phone", "+49 40 5555-100"),
        c("FormTeam.chat", "Teams-Kanal „IT“"),
        c("FormTeam.onCall", "Mo–Fr 07:00–18:00, danach Rufbereitschaft"),
        c("FormTeam.onCallSchedule", None, label="Bereitschaftsplan (Link)"),
        c("FormTeam.description", "Betrieb und Weiterentwicklung der IT."),
    ],
    rules=[("{partOf}={name}", "Ein Team ist nicht Teil von sich selbst")],
)
sheet(
    "ORG",
    "Rollen",
    "ManagementRole",
    "EstablishRole",
    "Managementrollen (leiten, geben frei) und operative Rollen (z. B. Disponent). Keine Personennamen.",
    [
        c("EstablishRole.name", "Leitung IT"),
        opt("rollenart", "Rollenart", "RoleKind", "Management", True),
        c("ChangeRoleOwner.owner", "IT", label="Verantwortet von"),
        c("EstablishRole.responsibilities", "Verantwortet Betrieb, Budget und Sicherheit der IT."),
        c("EstablishRole.authorities", "Gibt IT-Leitlinien und Beschaffungen frei."),
        c("EstablishRole.requirements", "Tägliche Datensicherung aller Server"),
        c("ReviewRoleAccess.reviewedOn", "2026-11-02", label="Zugriffe überprüft am"),
        c("ReviewRoleAccess.reviewDays", 365, label="Zugriffe überprüfen alle (Tage)"),
    ],
    rules=[
        (
            'AND({rollenart}=[RoleKind.Operational],{owner}="")',
            "Eine operative Rolle braucht ein verantwortliches Team",
        ),
        ('({reviewedOn}="")<>({reviewDays}="")', "Überprüfung: Datum und Tage gehören zusammen"),
    ],
)
sheet(
    "ORG",
    "Getrennte Rollen",
    "RoleConflict",
    "DeclareRoleConflict",
    "Rollen, die nicht dieselbe Person innehaben darf (Funktionstrennung).",
    [
        c("DeclareRoleConflict.role", "Leitung IT"),
        c("DeclareRoleConflict.other", "Datenschutzbeauftragte"),
        c("DeclareRoleConflict.reason", "Wer den Betrieb verantwortet, kann ihn nicht unabhängig überwachen."),
    ],
    rules=[("{role}={other}", "Zwei verschiedene Rollen wählen")],
    keycol=None,
)
# ---------------- GEB
sheet(
    "GEB",
    "Standortkategorien",
    "SiteCategory",
    "DefineSiteCategory",
    "Auswahlliste: wofür Standorte genutzt werden.",
    [c("DefineSiteCategory.name", "Büro"), c("DefineSiteCategory.description", "Arbeitsplätze und Besprechungsräume.")],
    rows=100,
)
sheet(
    "GEB",
    "Raumtypen",
    "SpaceType",
    "DefineSpaceType",
    "Auswahlliste: Arten von Räumen. „Mobil“ steht z. B. für Trailer oder Fahrzeuge.",
    [
        c("DefineSpaceType.name", "Serverraum"),
        c("DefineSpaceType.mobility", "Ortsfest"),
        c("SetSpaceTypeRack.rack", "Nein", label="Ist ein Rack"),
        c("DefineSpaceType.description", "Klimatisierter Raum mit Zutrittskontrolle."),
    ],
    rows=100,
)
sheet(
    "GEB",
    "Standorte",
    "Site",
    "OpenSite",
    "Alle Standorte, am besten mit kurzem Kürzel als Name.",
    [
        c("OpenSite.name", "HH"),
        c("OpenSite.owner", "IT"),
        c("OpenSite.categories", "Büro"),
        c("OpenSite.address", "Beispielkai 1, 20457 Hamburg"),
        c("OpenSite.description", "Zentrale mit Serverraum."),
    ],
)
sheet(
    "GEB",
    "Räume",
    "Space",
    "AddSpace",
    "Gebäude, Hallen, Räume, Racks und mobile Räume. Andere Blätter verweisen auf den Schlüssel „Standort/Name“ (Spalte B, wird berechnet).",
    [
        key("Schlüssel", '{site}&"/"&{name}', "HH/Serverraum"),
        c("AddSpace.site", "HH"),
        c("AddSpace.name", "Serverraum"),
        c("AddSpace.type", "Serverraum", label="Raumtyp"),
        c("AddSubSpace.parent", None, label="Teil von (Schlüssel)"),
        c("AddSpace.owner", "IT"),
        c("AddSpace.units", None),
        c("AssignSpaceCharacteristics.characteristics", None),
        c("AddSpace.description", "Racks 1–4, USV, Klimaanlage."),
    ],
    rows=500,
    keycol="key",
    rules=[
        (
            'AND({parent}<>"",LEFT({parent},LEN({site})+1)<>{site}&"/")',
            "Der übergeordnete Raum liegt an einem anderen Standort",
        ),
        ("{parent}={key}", "Ein Raum ist nicht Teil von sich selbst"),
    ],
)
sheet(
    "GEB",
    "Raumzutritte",
    "SpaceAccess",
    "GrantSpaceAccess",
    "Welche Rolle welchen Raum betreten darf.",
    [
        c("GrantSpaceAccess.role", "Leitung IT"),
        c("GrantSpaceAccess.space", "HH/Serverraum"),
        c("GrantSpaceAccess.admission", "Allein betreten"),
    ],
    keycol=None,
)
# ---------------- GES
sheet(
    "GES",
    "Domänen",
    "BusinessDomain",
    "DefineBusinessDomain",
    "Die Geschäftsfelder. Höchstens eine Ebene darunter: eine Subdomäne nennt ihre Domäne in „Teil von“.",
    [
        c("DefineBusinessDomain.name", "Transport"),
        c("DefineSubdomain.parent", None),
        c("DefineBusinessDomain.description", "Nah- und Fernverkehr."),
    ],
    rows=100,
)
sheet(
    "GES",
    "Geschäftsbereiche",
    "BusinessArea",
    "EstablishBusinessArea",
    "Organisatorische Bereiche, z. B. Transport, Lager, Personal, IT.",
    [
        c("EstablishBusinessArea.name", "Transport"),
        c("EstablishBusinessArea.owner", "IT"),
        c("EstablishBusinessArea.domains", "Transport"),
        c("EstablishBusinessArea.description", "Disposition und Durchführung aller Transporte."),
    ],
)
sheet(
    "GES",
    "Prozesse",
    "BusinessProcess",
    "DefineProcess",
    "Alle Geschäftsprozesse. Zweck und Rechtsgrundlage nur, wenn der Prozess personenbezogene Daten verarbeitet.",
    [
        c("DefineProcess.name", "Disposition"),
        c("DefineProcess.kind", "Wertschöpfend"),
        c("DefineProcess.area", "Transport"),
        c("DefineProcess.owner", "IT"),
        c("DefineProcess.domains", "Transport", req=True),
        c("DefineProcess.sites", "HH"),
        c("DefineProcess.regimes", "ISO/IEC 27001:2022"),
        c("SetProcessDeliveries.deliversTo", None, label="Liefert an (Prozesse)"),
        c("DefineProcess.inputs", "Transportaufträge der Kunden"),
        c("DefineProcess.outputs", "Tourenplan für die Fahrer"),
        c("DefineProcess.boundary", "Auftragseingang … Tour freigegeben"),
        c("DescribeProcessing.purpose", "Planung und Abrechnung von Transporten"),
        c("DescribeProcessing.basis", "Vertrag (b)"),
        c("DefineProcess.description", "Aufträge werden zu Touren zusammengestellt."),
    ],
    rows=500,
)
sheet(
    "GES",
    "Prozessflüsse",
    "ProcessFlow",
    "RecordProcessFlow",
    "Was ein Prozess erhält oder liefert, von wem oder an wen.",
    [
        c("RecordProcessFlow.process", "Disposition"),
        c("RecordProcessFlow.direction", "Erhält"),
        c("RecordProcessFlow.subject", "Transportaufträge"),
        pair(
            "gegen",
            "Gegenstelle",
            [
                ("Interessierte Partei", "InterestedParty", "RecordProcessFlow.party"),
                ("Lieferant", "Vendor", "RecordProcessFlow.vendor"),
                ("Prozess", "BusinessProcess", "RecordProcessFlow.counterpart"),
            ],
            ("Interessierte Partei", "Handelskunden"),
        ),
        c("RecordProcessFlow.categories", "Auftragsdaten"),
        c("RecordProcessFlow.applications", "ERP-Anwendung", label="Über (Anwendungen)"),
        c("RecordProcessFlow.description", "Per EDI oder E-Mail."),
    ],
    keycol=None,
    uniq=False,
)
sheet(
    "GES",
    "Raumbedarfe",
    "Need",
    "RecordNeed",
    "Welchen bestimmten Raum ein Prozess benötigt.",
    [
        c("RecordNeed.process", "Disposition"),
        c("RecordNeed.space", "HH/Serverraum"),
        c("RecordNeed.importance", "Notwendig"),
        c("RecordNeed.protection", "Eingeschränkt"),
        c("RecordNeed.note", "Hier läuft das ERP."),
    ],
    keycol=None,
)
sheet(
    "GES",
    "Raumartbedarfe",
    "SpaceTypeNeed",
    "RecordSpaceTypeNeed",
    "Welche Art von Raum ein Prozess benötigt, egal welcher.",
    [
        c("RecordSpaceTypeNeed.process", "Disposition"),
        c("RecordSpaceTypeNeed.spaceType", "Serverraum", label="Raumtyp"),
        c("RecordSpaceTypeNeed.importance", "Notwendig"),
        c("RecordSpaceTypeNeed.protection", "Eingeschränkt"),
        c("RecordSpaceTypeNeed.note", "Für alle zentralen Server."),
    ],
    keycol=None,
)
sheet(
    "GES",
    "Anlagenbedarfe",
    "SystemNeed",
    "RecordSystemNeed",
    "Welche technische Anlage ein Prozess benötigt. Vertraulichkeit, Integrität, Verfügbarkeit: alle drei bei ISO-27001-relevanten Anlagen, sonst leer.",
    [
        c("RecordSystemNeed.process", "Disposition"),
        c("RecordSystemNeed.technicalSystem", "ERP-System", label="Technische Anlage"),
        c("RecordSystemNeed.importance", "Notwendig"),
        c("RecordSystemNeed.confidentiality", "Normal"),
        c("RecordSystemNeed.integrity", "Hoch"),
        c("RecordSystemNeed.availability", "Sehr hoch"),
        c("RecordSystemNeed.note", "Aufträge und Touren."),
    ],
    rows=500,
    keycol=None,
    rules=[
        (
            "AND(COUNTA({confidentiality:}{integrity:}{availability:})>0,COUNTA({confidentiality:}{integrity:}{availability:})<3)",
            "Vertraulichkeit, Integrität und Verfügbarkeit: alle drei oder keine",
        )
    ],
)
# ---------------- LIE
sheet(
    "LIE",
    "Lieferantenarten",
    "VendorKind",
    "DefineVendorKind",
    "Auswahlliste: Arten von Lieferanten.",
    [
        c("DefineVendorKind.name", "Softwareanbieter"),
        c("DefineVendorKind.description", "Liefert oder betreibt Software."),
    ],
    rows=100,
)
sheet(
    "LIE",
    "Lieferanten",
    "Vendor",
    "AddVendor",
    "Firmen, mit denen Verträge bestehen (nicht: Hersteller, siehe „ITK Hersteller“).",
    [
        c("AddVendor.name", "Beispielsoft GmbH"),
        c("AddVendor.kind", "Softwareanbieter"),
        c("AddVendor.owner", "IT"),
        c("AddVendor.areas", "Transport"),
        c("AddVendor.personalData", "Ja"),
        c("AddVendor.description", "Wartet das ERP-System."),
    ],
)
sheet(
    "LIE",
    "Verträge",
    "Contract",
    "ConcludeContract",
    "Verträge mit Laufzeit, Kündigungsfrist, AVV und dem, was sie abdecken.",
    [
        c("ConcludeContract.vendor", "Beispielsoft GmbH", label="Lieferant"),
        c("ConcludeContract.subject", "ERP-Wartung"),
        c("ConcludeContract.owner", "IT"),
        c("ConcludeContract.starts", "2025-01-01"),
        c("ConcludeContract.ends", "2027-12-31"),
        c("ConcludeContract.noticeDays", 90),
        c("ConcludeContract.autoRenews", "Ja"),
        c("ConcludeContract.dpa", "Ja", label="AVV liegt vor"),
        c("ConcludeContract.systems", "ERP-System"),
        c("ConcludeContract.applications", "ERP-Anwendung"),
        c("ConcludeContract.dataStores", None),
        c("ConcludeContract.devices", None, label="Endgeräte"),
        c("ConcludeContract.hosts", None),
        c("ConcludeContract.spaces", None),
        c("ConcludeContract.requirements", None),
        c("ConcludeContract.description", "Updates, Hotline, Fernwartung."),
    ],
    keycol=None,
    uniq=False,
    rules=[
        ('AND({ends}<>"",{ends}<={starts})', "Ein Vertrag endet nach seinem Beginn"),
        ('AND({noticeDays}<>"",{ends}="")', "Eine Kündigungsfrist braucht das Vertragsende"),
    ],
)
# ---------------- IT
sheet(
    "IT",
    "Technische Anlagen",
    "TechnicalSystem",
    "AddTechnicalSystem",
    "Das Ganze, zu dem Anwendungen, Datenspeicher und Geräte gehören: IT-Systeme, aber auch z. B. Kälteanlagen. „Teil von“ macht eine Teilanlage daraus.",
    [
        c("AddTechnicalSystem.name", "ERP-System"),
        c("AddTechnicalSystem.type", "IT-System", label="Anlagentyp"),
        c("AddSubsystem.parent", None),
        PLAN(),
        c("AddTechnicalSystem.owner", "IT"),
        c("AddTechnicalSystem.vendor", "Beispielsoft GmbH"),
        c("LocateTechnicalSystem.location", None),
        c("AddTechnicalSystem.units", None),
        c(
            "SetTechnicalSystemIsoRelevance.isoRelevant",
            None,
            label="ISO-27001-relevant (nur wenn anders als beim Typ)",
        ),
        c("AssignTechnicalSystemCharacteristics.characteristics", None),
        c("AddTechnicalSystem.description", "Aufträge, Touren, Abrechnung."),
    ],
    rows=500,
    rules=[
        ('AND({parent}<>"",{zustand}=[Zustand.Planned])', "Eine Teilanlage kann nicht als geplant angelegt werden"),
        ("{parent}={name}", "Eine Anlage ist nicht Teil von sich selbst"),
    ],
)
sheet(
    "IT",
    "Anwendungen",
    "Application",
    "AddApplication",
    "Software, eigene und gekaufte.",
    [
        c("AddApplication.name", "ERP-Anwendung"),
        c("AddApplication.system", "ERP-System", label="Teil von (Anlage)"),
        PLAN(),
        c("AddApplication.owner", "IT"),
        c("SetApplicationMaker.maker", "Beispielsoft"),
        c("AddApplication.release", "12.4"),
        c("AssignApplicationHosts.hosts", "hh-srv-01", label="Läuft auf (Hosts)"),
        c("AssignApplicationFrameworks.frameworks", None, label="Basiert auf (Frameworks)"),
        c("AssignApplicationCharacteristics.characteristics", "On-Premises"),
        c("AddApplication.description", "Zentrale Unternehmenssoftware."),
    ],
    rows=500,
)
sheet(
    "IT",
    "Datenspeicher",
    "DataStore",
    "AddDataStore",
    "Datenbanken, Dateifreigaben und Objektspeicher.",
    [
        c("AddDataStore.name", "ERP-Datenbank"),
        c("AddDataStore.system", "ERP-System", label="Teil von (Anlage)"),
        PLAN(),
        c("AddDataStore.kind", "Datenbank"),
        c("SetDataStoreType.type", "SQL-Datenbank"),
        c("AddDataStore.owner", "IT"),
        c("AddDataStore.technology", "PostgreSQL 17"),
        c("SetDataStoreEngine.engine", "PostgreSQL 17"),
        c("AssignDataStoreHosts.hosts", "hh-srv-01", label="Läuft auf (Hosts)"),
        c("AssignDataStoreCharacteristics.characteristics", None),
        c("AddDataStore.description", "Produktivdatenbank des ERP."),
    ],
    rows=500,
)
sheet(
    "IT",
    "Hosts",
    "Host",
    "AddHost",
    "Physische Server, virtuelle Maschinen, Cloud-Instanzen, Container-Plattformen und Cluster. Name ohne Leerzeichen. Eine VM nennt „Läuft auf“, ein physischer Server „Wo“.",
    [
        c("AddHost.name", "hh-srv-01"),
        c("AddHost.kind", "Physischer Server"),
        c("SetHostType.type", "Rackserver"),
        PLAN(),
        c("AddHost.operatingSystem", "Windows Server 2022"),
        c("AddHost.runsOn", None, label="Läuft auf (Host)"),
        c("AddHost.space", "HH/Serverraum", label="Wo (Raum)"),
        c("AddHost.provider", None, label="Cloud-Anbieter"),
        c("AddHost.region", None, label="Cloud-Region"),
        c("AddHost.owner", "IT"),
        c("SetHostAddress.address", "10.10.20.11"),
        c("AssignHostSegments.segments", "HH-SERVER", label="Netzsegmente"),
        c("JoinCluster.cluster", None, label="Mitglied im Cluster"),
        c("NameClusterManager.manager", None, label="Cluster verwaltet von (Anwendung)"),
        c("AssignHostDependencies.dependsOn", "hh-fw-01", label="Hängt ab von (Infrastruktur)"),
        c("AssignHostCharacteristics.characteristics", "On-Premises"),
        c("AddHost.description", "Produktivserver für das ERP."),
    ],
    rows=500,
    rules=[
        ('AND({kind}=[HostKind.Virtual],{runsOn}="")', "Eine virtuelle Maschine braucht „Läuft auf“"),
        (
            'AND(OR({kind}=[HostKind.Physical],{kind}=[HostKind.Cloud],{kind}=[HostKind.Cluster]),{runsOn}<>"")',
            "„Läuft auf“ nur bei VM oder Container-Plattform",
        ),
        ('AND({kind}<>[HostKind.Physical],{space}<>"")', "Nur ein physischer Server steht in einem Raum"),
        ('AND({kind}<>[HostKind.Physical],{cluster}<>"")', "Nur ein physischer Server ist Mitglied im Cluster"),
        ('AND({kind}<>[HostKind.Cluster],{manager}<>"")', "Nur ein Cluster wird hier verwaltet"),
    ],
)
sheet(
    "IT",
    "Infrastruktur",
    "Equipment",
    "AddEquipment",
    "USV, PDU, Switches, Firewalls, Router, Load Balancer, SAN. Name ohne Leerzeichen.",
    [
        c("AddEquipment.name", "hh-fw-01"),
        c("AddEquipment.kind", "Firewall"),
        c("SetEquipmentType.type", "Next-Gen-Firewall"),
        PLAN(),
        c("AddEquipment.owner", "IT"),
        c("SetEquipmentMaker.maker", "Beispielsoft"),
        c("AddEquipment.model", "NGFW 200"),
        c("AddEquipment.space", "HH/Serverraum", label="Wo (Raum)"),
        c("AssignEquipmentSegments.segments", "HH-SERVER", label="Netzsegmente"),
        c("AssignEquipmentDependencies.dependsOn", None, label="Hängt ab von (Infrastruktur)"),
        c("PairEquipment.partner", None),
        c("AssignEquipmentCharacteristics.characteristics", None),
        c("AddEquipment.description", "Übergang zum Internet."),
    ],
    rows=500,
)
sheet(
    "IT",
    "Endgeräte",
    "Device",
    "AddDevice",
    "Sensoren, Drucker, Waagen, Scanner, Steuerungen, Terminals.",
    [
        c("AddDevice.name", "Etikettendrucker Lager 1"),
        c("AddDevice.system", "ERP-System", label="Teil von (Anlage)"),
        PLAN(),
        c("AddDevice.kind", "Drucker"),
        c("SetDeviceMaker.maker", "Beispielsoft"),
        c("AddDevice.model", "ZT-400"),
        c("AddDevice.space", "HH/Serverraum", label="Wo (Raum)"),
        c("AddDevice.owner", "IT"),
        c("AssignDeviceSegments.segments", "HH-SERVER", label="Netzsegmente"),
        c("AddDevice.description", "Druckt Versandetiketten."),
    ],
    rows=500,
)
ends = lambda d: [
    ("Endgerät", "Device", f"AddInterface.{d}Device"),
    ("Anwendung", "Application", f"AddInterface.{d}Application"),
    ("Datenspeicher", "DataStore", f"AddInterface.{d}DataStore"),
    ("Externes System", None, f"AddInterface.{d}External"),
]
sheet(
    "IT",
    "Schnittstellen",
    "Interface",
    "AddInterface",
    "Datenaustausch zwischen zwei Komponenten, automatisch oder von Hand (Datei, E-Mail, Papier). Höchstens ein Ende ist ein externes System.",
    [
        c("AddInterface.name", "ERP an Datenbank"),
        c("AddInterface.kind", "Automatisch", label="Übertragung"),
        pair("von", "Von", ends("from"), ("Anwendung", "ERP-Anwendung")),
        pair("zu", "Zu", ends("to"), ("Datenspeicher", "ERP-Datenbank")),
        c("AddInterface.owner", "IT"),
        c("AddInterface.protocol", "PostgreSQL (TLS)"),
        c("AddInterface.ports", "5432/tcp"),
        c("AddInterface.purpose", "Liest und schreibt Aufträge."),
        c("AddInterface.data", "Auftragsdaten", label="Daten (Kategorien)", req=True),
        c("AddInterface.performedBy", None),
        c("AddInterface.performedByRole", None),
        c("AddInterface.frequency", None),
    ],
    rows=500,
    rules=[
        (
            'AND(OR({kind}="",{kind}=[TransferKind.Automatic]),{protocol}="")',
            "Eine automatische Schnittstelle nennt ihr Protokoll",
        ),
        (
            'AND({kind}<>"",{kind}<>[TransferKind.Automatic],{performedBy}="",{performedByRole}="")',
            "Manuell: Team oder Rolle angeben, die sie ausführt",
        ),
        ('AND({kind}<>"",{kind}<>[TransferKind.Automatic],{frequency}="")', "Manuell: „Wie oft“ angeben"),
        (
            'AND({von.art}="Externes System",{zu.art}="Externes System")',
            "Mindestens ein Ende ist eine Komponente in Atlas",
        ),
        ("AND({von.art}={zu.art},{von.name}={zu.name})", "Von und Zu sind dieselbe Komponente"),
    ],
)
sheet(
    "IT",
    "Dienstkonten",
    "Account",
    "AddAccount",
    "Technische Konten. Niemals Passwörter oder Schlüssel eintragen!",
    [
        c("AddAccount.name", "svc-erp$"),
        c("AddAccount.kind", "Gruppenverwaltetes Dienstkonto (gMSA)"),
        c("SetAccountType.type", "gMSA"),
        c("AddAccount.directory", "Active Directory"),
        c("AddAccount.system", None, label="System (bei „Ein eigenes System“)"),
        c("AddAccount.owner", "IT"),
        c("AddAccount.usedByApplications", "ERP-Anwendung"),
        c("AddAccount.usedByHosts", "hh-srv-01"),
        c("AddAccount.roles", None),
        c("AddAccount.rotatesItself", "Ja"),
        c("AddAccount.rotationDays", None),
        c("RecordAccountRotation.rotatedOn", None, label="Zuletzt gewechselt am"),
        c("AssignAccountCharacteristics.characteristics", None),
        c("AddAccount.description", "Dienste des ERP-Servers."),
    ],
    rows=500,
    rules=[
        ('AND({directory}=[AccountDirectory.InSystem],{system}="")', "Bitte das System nennen, in dem das Konto liegt"),
        (
            'AND({rotatesItself}="Nein",{rotationDays}="")',
            "Nicht automatisch gewechselt: „Wechseln alle (Tage)“ angeben",
        ),
        ("{rotatedOn}>TODAY()", "„Zuletzt gewechselt am“ liegt in der Zukunft"),
    ],
)
sheet(
    "IT",
    "Anwendungszugriffe",
    "ApplicationAccess",
    "GrantApplicationAccess",
    "Welche Rolle welche Anwendung nutzt oder administriert.",
    [
        c("GrantApplicationAccess.role", "Leitung IT"),
        c("GrantApplicationAccess.application", "ERP-Anwendung"),
        c("GrantApplicationAccess.level", "Administrieren"),
    ],
    rows=500,
    keycol=None,
)
# ---------------- ITK
sheet(
    "ITK",
    "Anlagentypen",
    "SystemType",
    "DefineSystemType",
    "Arten technischer Anlagen, z. B. IT-System, Kälteanlage.",
    [
        c("DefineSystemType.name", "IT-System"),
        c("DefineSystemType.isoRelevant", "Ja"),
        c("DefineSystemType.description", "Software mit allem, worauf sie läuft."),
    ],
    rows=100,
)
for n, e, ex, b in (
    ("Host-Typen", "HostType", "Rackserver", "Physischer Server"),
    ("Infrastrukturtypen", "EquipmentType", "Next-Gen-Firewall", "Firewall"),
    ("Datenspeichertypen", "DataStoreType", "SQL-Datenbank", "Datenbank"),
    ("Dienstkontotypen", "AccountType", "gMSA", "Gruppenverwaltetes Dienstkonto (gMSA)"),
):
    sheet(
        "ITK",
        n,
        e,
        "Define" + e,
        "Eigene, feinere Typen. „Verhält sich wie“ muss zur Art des Eintrags passen, der den Typ verwendet.",
        [c(f"Define{e}.name", ex), c(f"Define{e}.behaviour", b), c(f"Define{e}.description")],
        rows=100,
    )
sheet(
    "ITK",
    "Betriebssysteme",
    "OperatingSystem",
    "DefineOperatingSystem",
    "Betriebssysteme mit Supportende; Atlas erinnert rechtzeitig.",
    [
        c("DefineOperatingSystem.name", "Windows Server 2022"),
        c("DefineOperatingSystem.family", "Windows"),
        c("DefineOperatingSystem.endOfSupport", "2031-10-14"),
    ],
    rows=100,
)
sheet(
    "ITK",
    "Frameworks",
    "Framework",
    "DefineFramework",
    "Laufzeitumgebungen, Frameworks und Datenbank-Engines mit Supportende.",
    [
        c("DefineFramework.name", "PostgreSQL 17"),
        c("DefineFramework.family", "Datenbank-Engine"),
        c("DefineFramework.endOfSupport", "2029-11-08"),
    ],
    rows=100,
)
sheet(
    "ITK",
    "Hersteller",
    "Maker",
    "DefineMaker",
    "Wer Geräte und Software herstellt; jede Firma genau einmal in einer Schreibweise.",
    [c("DefineMaker.name", "Beispielsoft"), c("DefineMaker.description")],
    rows=200,
)
sheet(
    "ITK",
    "Merkmale",
    "Characteristic",
    "DefineCharacteristic",
    "Schlagworte für Assets, z. B. On-Premises, SaaS, aus dem Internet erreichbar. Risiken können daran hängen.",
    [
        c("DefineCharacteristic.name", "On-Premises"),
        c("DefineCharacteristic.description", "Läuft im eigenen Rechenzentrum."),
    ],
    rows=100,
)
# ---------------- NET
sheet(
    "NET",
    "Netzzonen",
    "NetworkZone",
    "DefineNetworkZone",
    "Zonen nach Vertrauen, z. B. Internet, DMZ, Server, Clients.",
    [
        c("DefineNetworkZone.name", "Server"),
        c("DefineNetworkZone.trust", "Hoch"),
        c("DefineNetworkZone.description", "Interne Server."),
    ],
    rows=100,
)
sheet(
    "NET",
    "Segmente",
    "Segment",
    "AddSegment",
    "VLANs und Subnetze.",
    [
        c("AddSegment.name", "HH-SERVER"),
        c("AddSegment.zone", "Server"),
        c("AddSegment.site", "HH"),
        c("AddSegment.vlan", 20),
        c("AddSegment.subnet", "10.10.20.0/24"),
        c("AddSegment.gateway", "10.10.20.1"),
        c("RouteSegment.routedBy", "hh-fw-01"),
        c("AddSegment.owner", "IT"),
        c("AddSegment.description", "Servernetz Hamburg."),
    ],
)
sheet(
    "NET",
    "Verbindungen",
    "NetworkLink",
    "ConnectLink",
    "Verkabelung: von einem Switch, Router, einer Firewall oder einem Load Balancer zu genau einem anderen Ende.",
    [
        c("ConnectLink.name", "V-HH-001"),
        c("ConnectLink.fromEquipment", "hh-fw-01", label="Von (Infrastruktur)"),
        c("ConnectLink.fromPort", "port1"),
        pair(
            "zu",
            "Zu",
            [
                ("Infrastruktur", "Equipment", "ConnectLink.toEquipment"),
                ("Host", "Host", "ConnectLink.toHost"),
                ("Endgerät", "Device", "ConnectLink.toDevice"),
            ],
            ("Host", "hh-srv-01"),
        ),
        c("ConnectLink.toPort", "eth0"),
        c("ConnectLink.speed", "10 Gbit/s"),
        c("ConnectLink.mode", "Access (ein VLAN)"),
        c("ConnectLink.segments", "HH-SERVER"),
        c("ConnectLink.purpose", "Edge (zu dem, was es versorgt)"),
        c("PairLink.partner", None),
        c("ConnectLink.description"),
    ],
    rows=500,
    rules=[('AND({mode}=[PortMode.Access],ISNUMBER(FIND(";",{segments})))', "Ein Access-Port überträgt nur ein VLAN")],
)
sheet(
    "NET",
    "WAN-Verbindungen",
    "WanLink",
    "AddWanLink",
    "Internet- und Weitverkehrsanschlüsse der Standorte.",
    [
        c("AddWanLink.name", "HH Glasfaser"),
        c("AddWanLink.site", "HH"),
        c("AddWanLink.provider", "Beispielsoft GmbH", label="Anbieter (Lieferant)"),
        c("AddWanLink.kind", "Glasfaser-Internet"),
        c("AddWanLink.bandwidth", 1000),
        c("TerminateWanLink.router", "hh-fw-01"),
        c("PairWanLink.partner", None),
        c("AddWanLink.owner", "IT"),
        c("AddWanLink.description", "Symmetrisch, feste IP-Adresse."),
    ],
    rows=200,
)
sheet(
    "NET",
    "VPNs",
    "Vpn",
    "AddVpn",
    "Standortkopplungen und Fernzugriff. Gateway ist eine Firewall oder ein Router.",
    [
        c("AddVpn.name", "Fernzugriff"),
        c("AddVpn.kind", "Fernzugriff (Point to Site)"),
        c("AddVpn.gateway", "hh-fw-01"),
        c("AddVpn.peerGateway", None),
        c("AddVpn.peerVendor", None),
        c("AddVpn.segments", "HH-SERVER"),
        c("AddVpn.encryption", "IKEv2, AES-256-GCM"),
        c("AddVpn.roles", "Leitung IT"),
        c("AddVpn.mfa", "Ja"),
        c("AddVpn.client", "FortiClient"),
        c("AddVpn.owner", "IT"),
        c("ReviewVpn.reviewedOn", "2026-11-02"),
        c("ReviewVpn.reviewDays", 365),
        c("AddVpn.description", "Für Homeoffice und Rufbereitschaft."),
    ],
    rows=200,
    rules=[
        ('({reviewedOn}="")<>({reviewDays}="")', "Überprüfung: Datum und Tage gehören zusammen"),
        ("{reviewedOn}>TODAY()", "„Überprüft am“ liegt in der Zukunft"),
    ],
)
sheet(
    "NET",
    "Firewall-Regeln",
    "FirewallRule",
    "RecordFirewallRule",
    "Regeln je Firewall. Bei „Eine Zone“ oder „Ein Segment“ die passende Spalte daneben füllen.",
    [
        c("RecordFirewallRule.name", "Fernzugriff auf ERP"),
        c("RecordFirewallRule.firewall", "hh-fw-01"),
        c("RecordFirewallRule.action", "Erlauben"),
        c("RecordFirewallRule.sourceScope", "Außerhalb (extern)"),
        c("RecordFirewallRule.sourceZone"),
        c("RecordFirewallRule.sourceSegment"),
        c("RecordFirewallRule.destinationScope", "Ein Segment"),
        c("RecordFirewallRule.destinationZone"),
        c("RecordFirewallRule.destinationSegment", "HH-SERVER"),
        c("RecordFirewallRule.ports", "443/tcp"),
        c("RecordFirewallRule.serves", None, label="Dient (Schnittstellen)"),
        c("ReviewFirewallRule.reviewedOn", "2026-10-01"),
        c("ReviewFirewallRule.reviewDays", 365),
        c("RecordFirewallRule.purpose", "Zugriff aus dem Homeoffice."),
    ],
    rows=500,
    keycol=None,
    rules=[
        ('AND({sourceScope}=[RuleScope.InZone],{sourceZone}="")', "„Von Zone“ fehlt"),
        ('AND({sourceScope}=[RuleScope.InSegment],{sourceSegment}="")', "„Von Segment“ fehlt"),
        ('AND({destinationScope}=[RuleScope.InZone],{destinationZone}="")', "„Nach Zone“ fehlt"),
        ('AND({destinationScope}=[RuleScope.InSegment],{destinationSegment}="")', "„Nach Segment“ fehlt"),
        (
            'OR(AND({sourceZone}<>"",{sourceScope}<>[RuleScope.InZone]),AND({sourceSegment}<>"",{sourceScope}<>[RuleScope.InSegment]))',
            "„Von“ passt nicht zu Von Zone / Von Segment",
        ),
        (
            'OR(AND({destinationZone}<>"",{destinationScope}<>[RuleScope.InZone]),AND({destinationSegment}<>"",{destinationScope}<>[RuleScope.InSegment]))',
            "„Nach“ passt nicht zu Nach Zone / Nach Segment",
        ),
        ('({reviewedOn}="")<>({reviewDays}="")', "Überprüfung: Datum und Tage gehören zusammen"),
        ("{reviewedOn}>TODAY()", "„Überprüft am“ liegt in der Zukunft"),
    ],
)
# ---------------- DS
sheet(
    "DS",
    "Datenkategorien",
    "DataCategory",
    "DefineDataCategory",
    "Welche Arten von Daten es gibt, auch nicht personenbezogene.",
    [
        c("DefineDataCategory.name", "Auftragsdaten"),
        c("DefineDataCategory.personal", "Ja"),
        c("DefineDataCategory.special", "Nein"),
        c("DefineDataCategory.subjects", "Kunden; Fahrer"),
        c("DefineDataCategory.description", "Aufträge, Adressen, Ansprechpartner."),
    ],
    rows=200,
    rules=[
        ('AND({special}="Ja",{personal}<>"Ja")', "Eine besondere Kategorie (Art. 9) ist personenbezogen"),
        ('AND({personal}="Ja",{subjects}="")', "Personenbezogen: bitte die Betroffenen angeben"),
    ],
)
for n, cmd, f, e, ex, d in (
    (
        "Gespeicherte Daten",
        "RecordDataStorage",
        "dataStore",
        "DataStorage",
        "ERP-Datenbank",
        "Welcher Datenspeicher welche Kategorie enthält, warum und wie lange.",
    ),
    (
        "Verarbeitete Daten",
        "RecordDataProcessing",
        "application",
        "DataProcessing",
        "ERP-Anwendung",
        "Welche Anwendung welche Kategorie verarbeitet, warum und wie lange.",
    ),
):
    sheet(
        "DS",
        n,
        e,
        cmd,
        d,
        [
            c(f"{cmd}.{f}", ex),
            c(f"{cmd}.category", "Auftragsdaten"),
            c(f"{cmd}.purpose", "Auftragsabwicklung"),
            c(f"{cmd}.basis", "Vertrag (b)"),
            c(f"{cmd}.keptFor", "10 Jahre"),
        ],
        rows=500,
        keycol=None,
    )
# ---------------- COM
sheet(
    "COM",
    "Interessierte Parteien",
    "InterestedParty",
    "AddInterestedParty",
    "Wer Erwartungen an uns hat: Kunden, Behörden, Beschäftigte …",
    [
        c("AddInterestedParty.name", "Handelskunden"),
        c("AddInterestedParty.kind", "Kunde", label="Art"),
        c("AddInterestedParty.owner", "IT", label="Verantwortet von"),
        c("AddInterestedParty.description", "Große Handelsketten mit Lieferzeitfenstern."),
    ],
    rows=200,
)
sheet(
    "COM",
    "Regelwerke",
    "Regime",
    "AdoptRegime",
    "Normen, Gesetze, Leitlinien, Branchenstandards. Die drei Schwellen nur, wenn Risiken nach RPZ bewertet werden.",
    [
        c("AdoptRegime.name", "ISO/IEC 27001:2022"),
        c("AdoptRegime.kind", "Norm", label="Art"),
        c("AdoptRegime.owner", "IT", label="Verantwortet von"),
        c("AdoptRegime.reference", "ISO/IEC 27001:2022"),
        c("SetRegimeThresholds.actionRpn", 100),
        c("SetRegimeThresholds.actionSeverity", 8),
        c("SetRegimeThresholds.acceptableRpn", 50),
        c("AdoptRegime.description", "Informationssicherheit."),
    ],
    rows=100,
    rules=[
        (
            "AND(COUNTA({actionRpn:}{actionSeverity:}{acceptableRpn:})>0,COUNTA({actionRpn:}{actionSeverity:}{acceptableRpn:})<3)",
            "Schwellen: alle drei oder keine",
        ),
        (
            'AND({acceptableRpn}<>"",{acceptableRpn}>={actionRpn})',
            "Die akzeptable Rest-RPZ liegt unter der Handlungs-RPZ",
        ),
    ],
)
sheet(
    "COM",
    "Kapitel",
    "Clause",
    "RecordClause",
    "Kapitel und Maßnahmen der Regelwerke, z. B. Annex A. Andere Blätter verweisen auf den Schlüssel „Regelwerk/Kennung“ (Spalte B, wird berechnet).",
    [
        key("Schlüssel", '{regime}&"/"&{code}', "ISO/IEC 27001:2022/A.8.13"),
        c("RecordClause.regime", "ISO/IEC 27001:2022", label="Regelwerk"),
        c("RecordClause.code", "A.8.13"),
        c("RecordClause.title", "Datensicherung"),
        c("RecordClause.group", "A.8"),
        c("SetClauseApplicability.applicability", "Anwendbar"),
        c("SetClauseApplicability.justification"),
        c("RecordClause.description"),
    ],
    rows=500,
    keycol="key",
    rules=[
        (
            'AND({applicability}=[ClauseApplicability.NotApplicable],{justification}="")',
            "Bitte angeben, warum nicht anwendbar",
        ),
        ('AND({justification}<>"",{applicability}="")', "Begründung ohne „Anwendbarkeit“"),
    ],
)
sheet(
    "COM",
    "Anforderungen",
    "Requirement",
    "RecordRequirement",
    "Was gefordert ist, von wem und wofür es gilt. Bei Herkunft „Risikobehandlung“ bleibt die Partei leer.",
    [
        c("RecordRequirement.title", "Tägliche Datensicherung aller Server"),
        c("RecordRequirement.source", "Norm oder Leitlinie", label="Herkunft"),
        c("RecordRequirement.party", "Handelskunden", label="Gefordert von (Partei)", req=False),
        c("RecordRequirement.owner", "IT", label="Verantwortet von"),
        c("RecordRequirement.addressed", "Ja", req=False),
        c("RecordRequirement.regime", "ISO/IEC 27001:2022"),
        c("CoverClauses.clauses", "ISO/IEC 27001:2022/A.8.13"),
        c("RecordRequirement.reference", "Annex A 8.13"),
        c("RecordRequirement.areas", None, label="Geschäftsbereiche"),
        c("RecordRequirement.sites", "HH", label="Standorte"),
        c("RecordRequirement.spaces", None, label="Räume"),
        c("RecordRequirement.spaceTypes"),
        c("RecordRequirement.systems", "ERP-System"),
        c("RecordRequirement.systemTypes"),
        c("LinkRequirementAssets.applications"),
        c("LinkRequirementAssets.hosts", "hh-srv-01"),
        c("LinkRequirementAssets.dataStores"),
        c("LinkRequirementAssets.equipment", None, label="Infrastruktur"),
        c("LinkRequirementAssets.accounts"),
        c("RecordRequirement.description", "Sicherung nachts, Rücksicherung vierteljährlich testen."),
    ],
    rows=500,
    keycol="title",
    uniq=False,
    rules=[
        ('AND({source}<>[RequirementSource.Treatment],{party}="")', "„Gefordert von“ fehlt"),
        ('AND({source}<>[RequirementSource.Treatment],{addressed}="")', "„Im Managementsystem behandelt“ fehlt"),
        ('AND({source}=[RequirementSource.Treatment],{party}<>"")', "Risikobehandlung: keine Partei angeben"),
    ],
)
ASSETS = [
    ("Raum", "Space", "space"),
    ("Technische Anlage", "TechnicalSystem", "technicalSystem"),
    ("Anwendung", "Application", "application"),
    ("Host", "Host", "host"),
    ("Infrastruktur", "Equipment", "equipment"),
    ("Datenspeicher", "DataStore", "dataStore"),
    ("Dienstkonto", "Account", "account"),
]
sheet(
    "COM",
    "Erfüllung",
    "Fulfilment",
    "RecordFulfilment",
    "Ob eine Anforderung auf einem bestimmten Asset erfüllt ist, mit Nachweis.",
    [
        c("RecordFulfilment.requirement", "Tägliche Datensicherung aller Server"),
        pair("asset", "Asset", [(a, b, "RecordFulfilment." + f) for a, b, f in ASSETS], ("Host", "hh-srv-01")),
        c("RecordFulfilment.status", "Teilweise erfüllt"),
        c("RecordFulfilment.reviewedOn", "2026-12-01"),
        c("RecordFulfilment.reviewDays", 365),
        c("RecordFulfilment.evidence", None, label="Nachweis (Link)"),
        c("RecordFulfilment.note", "Rücksicherungstest steht noch aus."),
    ],
    rows=500,
    keycol=None,
    uniq=False,
    rules=[
        (
            'AND(OR({status}=[FulfilmentStatus.Partly],{status}=[FulfilmentStatus.NotFulfilled]),{note}="")',
            "Bitte in der Notiz angeben, was fehlt",
        ),
        ("{reviewedOn}>TODAY()", "„Überprüft am“ liegt in der Zukunft"),
    ],
)
sheet(
    "COM",
    "Geltungsbereiche",
    "Scope",
    "SetScope",
    "Geltungsbereich des Managementsystems: was dazugehört.",
    [
        c("SetScope.name", "ISMS Muster Logistik"),
        c("SetScope.owner", "IT", label="Verantwortet von"),
        c("SetScopeBoundary.areas", "Transport"),
        c("SetScopeBoundary.sites", "HH"),
        c("SetScope.statement", "Transport- und Lagerlogistik am Standort Hamburg."),
    ],
    rows=20,
)
sheet(
    "COM",
    "Scope-Ausschlüsse",
    "ScopeExclusion",
    None,
    "Was bewusst nicht im Geltungsbereich liegt, mit Begründung.",
    [
        c("ExcludeArea.scope", "ISMS Muster Logistik", label="Geltungsbereich"),
        pair(
            "was",
            "Ausgeschlossen",
            [("Geschäftsbereich", "BusinessArea", "ExcludeArea.area"), ("Standort", "Site", "ExcludeSite.site")],
            ("Geschäftsbereich", "Werkstatt"),
        ),
        c("ExcludeArea.reason", "Verarbeitet keine Kundendaten."),
    ],
    rows=50,
    keycol=None,
    uniq=False,
)
sheet(
    "COM",
    "Scope-Schnittstellen",
    "ScopeInterface",
    "AddScopeInterface",
    "Schnittstellen und Abhängigkeiten des Geltungsbereichs nach außen.",
    [
        c("AddScopeInterface.scope", "ISMS Muster Logistik", label="Geltungsbereich"),
        c("AddScopeInterface.kind", "Abhängigkeit", label="Art"),
        c("AddScopeInterface.counterpart", "Beispielsoft GmbH", label="Mit (Gegenüber)"),
        c("AddScopeInterface.description", "Fernwartung des ERP."),
    ],
    rows=50,
    keycol=None,
    uniq=False,
)
RT = (
    [
        ("Raumtyp", "SpaceType", "spaceType"),
        ("Anlagentyp", "SystemType", "systemType"),
        ("Host-Typ", "HostType", "hostType"),
        ("Infrastrukturtyp", "EquipmentType", "equipmentType"),
        ("Datenspeichertyp", "DataStoreType", "dataStoreType"),
        ("Dienstkontotyp", "AccountType", "accountType"),
        ("Merkmal", "Characteristic", "characteristic"),
    ]
    + ASSETS
    + [("VPN", "Vpn", "vpn")]
)
sheet(
    "COM",
    "Risiken",
    "Risk",
    "IdentifyRisk",
    "Risiken nach FMEA: Bedeutung × Auftreten × Entdeckung (je 1–10, 10 = am schlechtesten) = RPZ. Ein Risiko liegt auf genau einem Typ, Merkmal oder Asset.",
    [
        c("IdentifyRisk.title", "Festplatten eines Servers fallen aus"),
        pair("auf", "Liegt auf", [(a, b, "IdentifyRisk." + f) for a, b, f in RT], ("Merkmal", "On-Premises")),
        c("IdentifyRisk.regimes", "ISO/IEC 27001:2022", req=True),
        c("IdentifyRisk.owner", "IT", label="Verantwortet von"),
        c("IdentifyRisk.cause", "Verschleiß, Überspannung"),
        c("IdentifyRisk.effect", "ERP steht, Touren nur auf Papier."),
        c("IdentifyRisk.severity", 8),
        c("IdentifyRisk.occurrence", 4),
        c("IdentifyRisk.detection", 3),
        dict(
            calc=True,
            id="rpz",
            label="RPZ (berechnet)",
            formula='IF(COUNT({severity},{occurrence},{detection})=3,{severity}*{occurrence}*{detection},"")',
            ex=96,
        ),
        c("TreatRisk.treatment", "Mindern"),
        c("TreatRisk.treatmentNote", "RAID, Ersatzplatten, tägliche Sicherung.", label="Wie behandelt"),
        c("ReduceRisk.reducedBy", "Tägliche Datensicherung aller Server", label="Gemindert durch (Anforderungen)"),
        c("ReduceRisk.residualSeverity", 5),
        c("ReduceRisk.residualOccurrence", 3),
        c("ReduceRisk.residualDetection", 2),
        dict(
            calc=True,
            id="restrpz",
            label="Rest-RPZ (berechnet)",
            formula='IF(COUNT({residualSeverity},{residualOccurrence},{residualDetection})=3,{residualSeverity}*{residualOccurrence}*{residualDetection},"")',
            ex=30,
        ),
        c("AcceptRisk.acceptedBy"),
        c("AcceptRisk.acceptedOn"),
        c("AcceptRisk.justification", None, label="Begründung der Akzeptanz"),
    ],
    rows=500,
    keycol="title",
    uniq=False,
    rules=[
        (
            "AND(COUNTA({reducedBy:}{residualSeverity:}{residualOccurrence:}{residualDetection:})>0,COUNTA({reducedBy:}{residualSeverity:}{residualOccurrence:}{residualDetection:})<4)",
            "Minderung: Anforderung und alle drei Rest-Werte angeben",
        ),
        (
            'AND({residualSeverity}<>"",OR({residualSeverity}>{severity},{residualOccurrence}>{occurrence},{residualDetection}>{detection}))',
            "Ein Rest-Wert ist schlechter als der Ausgangswert",
        ),
        (
            "AND(OR({treatment}=[RiskTreatment.Accept],COUNTA({acceptedBy:}{acceptedOn:}{justification:})>0),COUNTA({acceptedBy:}{acceptedOn:}{justification:})<3)",
            "Akzeptieren: von wem, wann und warum angeben",
        ),
        (
            "AND(COUNTA({acceptedBy:}{acceptedOn:}{justification:})>0,{treatment}<>[RiskTreatment.Accept])",
            "Akzeptanz nur mit Behandlung „Akzeptieren“",
        ),
        (
            'AND({treatmentNote}<>"",OR({treatment}="",{treatment}=[RiskTreatment.Accept]))',
            "„Wie behandelt“ nur bei Mindern, Übertragen oder Vermeiden",
        ),
        ("{acceptedOn}>TODAY()", "„Akzeptiert am“ liegt in der Zukunft"),
    ],
)
# ---------------- STE
sheet(
    "STE",
    "Leitlinien",
    "Policy",
    "DraftPolicy",
    "Leitlinien und Richtlinien. Mit Version und Datum gilt sie als freigegeben, sonst als Entwurf.",
    [
        c("DraftPolicy.title", "Informationssicherheitsleitlinie"),
        c("DraftPolicy.owner", "IT", label="Verantwortet von"),
        c("DraftPolicy.approver", "Leitung IT", label="Freigegeben durch (Managementrolle)"),
        c("DraftPolicy.reviewDays", 365),
        c("ApprovePolicy.approvedVersion", "1.0", label="Freigegebene Version"),
        c("ApprovePolicy.approvedOn", "2026-03-01"),
        c("DraftPolicy.requirements", "Tägliche Datensicherung aller Server"),
        c("DraftPolicy.areas", "Transport"),
        c("DraftPolicy.sites", "HH"),
        c("DraftPolicy.document", None, label="Dokument (Link)"),
        c("DraftPolicy.description", "Ziele und Grundsätze der Informationssicherheit."),
    ],
    rows=200,
    keycol="title",
    rules=[
        ('({approvedVersion}="")<>({approvedOn}="")', "Freigabe: Version und Datum gehören zusammen"),
        ("{approvedOn}>TODAY()", "„Freigegeben am“ liegt in der Zukunft"),
    ],
)
sheet(
    "STE",
    "Ziele",
    "Objective",
    "SetObjective",
    "Messbare Ziele mit Frist. „Stand“ leer lassen, solange das Ziel offen ist.",
    [
        c("SetObjective.title", "Verfügbarkeit ERP 99,5 %"),
        c("SetObjective.owner", "IT", label="Verantwortet von"),
        c("SetObjective.dueOn", "2027-06-30"),
        c("SetObjective.measure", "Monatlicher Bericht des Monitorings"),
        c("SetObjective.target", "≥ 99,5 % je Monat"),
        c("SetObjective.plan", "Zweiter Server bis März, Umschalttest im April."),
        c("SetObjective.regimes", "ISO/IEC 27001:2022"),
        c("SetObjective.processes", "Disposition"),
        opt("stand", "Stand", "ObjectiveState"),
        c("AchieveObjective.outcome"),
        c("SetObjective.description"),
    ],
    rows=200,
    keycol="title",
    uniq=False,
    rules=[
        (
            'AND({outcome}<>"",OR({stand}="",{stand}=[ObjectiveState.Open]))',
            "„Ergebnis“ nur mit Stand „Erreicht“ oder „Verfehlt“",
        )
    ],
)
sheet(
    "STE",
    "Managementbewertungen",
    "ManagementReview",
    "PlanManagementReview",
    "Geplante und durchgeführte Managementbewertungen.",
    [
        c("PlanManagementReview.title", "Managementbewertung 2026"),
        c("PlanManagementReview.chair", "Leitung IT", label="Vorsitz (Managementrolle)"),
        c("PlanManagementReview.plannedOn", "2026-11-20"),
        c("PlanManagementReview.regimes", "ISO/IEC 27001:2022"),
        c("HoldManagementReview.heldOn", "2026-11-20"),
        c("HoldManagementReview.attendees", "Leitung IT"),
        c("HoldManagementReview.inputs", "Audits, Vorfälle, Ziele, Risiken"),
        c("HoldManagementReview.decisions", "Zweiter Server freigegeben"),
        c("HoldManagementReview.actions", "Beschaffung bis März"),
    ],
    rows=100,
    keycol="title",
    rules=[
        (
            'AND({heldOn}="",COUNTA({attendees:}{inputs:}{decisions:}{actions:})>0)',
            "Durchführung: „Durchgeführt am“ fehlt",
        ),
        ("{heldOn}>TODAY()", "„Durchgeführt am“ liegt in der Zukunft"),
    ],
)
sheet(
    "STE",
    "Kommunikation",
    "Communication",
    "AddCommunication",
    "Wer wen worüber wann und wie informiert.",
    [
        c("AddCommunication.subject", "Neue Phishing-Warnungen"),
        c("AddCommunication.owner", "IT", label="Durch (Team)"),
        c("AddCommunication.audience", "Alle Beschäftigten"),
        c("AddCommunication.timing", "Bei Bedarf, innerhalb eines Tages"),
        c("AddCommunication.channel", "E-Mail und Intranet"),
        c("AddCommunication.regimes", "ISO/IEC 27001:2022"),
        c("AddCommunication.processes"),
    ],
    rows=200,
    keycol="subject",
    uniq=False,
)
