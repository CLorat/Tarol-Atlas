/**
 * What the import workbook's sheets are (D-146): one topic per sheet, in the order Atlas takes them in, so what a row names
 * is there before it. A sheet is recognised by its hidden third row, which names each column's command and input
 * (`AddHost.name`), not by its title. The commands, their inputs and their rules come from the generated client.
 */
export interface Topic {
    /** The aggregate a row becomes. */
    readonly entity: string;
    /** The command that creates it: the sheet holding a column of it is this topic's. */
    readonly create: string;
    /** The list to look in for what Atlas already has. */
    readonly list?: string;
    /** For the one item Atlas has only one of: its view, whose name is empty until it is described. */
    readonly view?: string;
    /** The input other rows name it by, when they do. */
    readonly name?: 'name' | 'title';
    /** The part of its name before the slash: two sites may each have a `Server room`. */
    readonly under?: 'site' | 'regime';
    /** The inputs that together make a row the same as one Atlas has; its name when there are none. */
    readonly same?: readonly string[];
    /** The command that creates it below another one, and the input naming that one. */
    readonly below?: readonly [command: string, parent: string];
    /** Belongs to the thing this input names, and is taken in only together with it. */
    readonly partOf?: string;
}

export const topics: readonly Topic[] = [
    { entity: 'Organisation', create: 'DescribeOrganisation', view: 'organisationDetails' },
    { entity: 'Team', create: 'FormTeam', list: 'teams', name: 'name', below: ['FormSubTeam', 'partOf'] },
    { entity: 'SiteCategory', create: 'DefineSiteCategory', list: 'siteCategories', name: 'name' },
    { entity: 'SpaceType', create: 'DefineSpaceType', list: 'spaceTypes', name: 'name' },
    { entity: 'Site', create: 'OpenSite', list: 'sites', name: 'name' },
    { entity: 'Regime', create: 'AdoptRegime', list: 'regimes', name: 'name' },
    { entity: 'Clause', create: 'RecordClause', list: 'clauses', under: 'regime' },
    {
        entity: 'BusinessDomain',
        create: 'DefineBusinessDomain',
        list: 'businessDomains',
        name: 'name',
        below: ['DefineSubdomain', 'parent'],
    },
    { entity: 'BusinessArea', create: 'EstablishBusinessArea', list: 'businessAreas', name: 'name' },
    { entity: 'BusinessProcess', create: 'DefineProcess', list: 'businessProcesses', name: 'name' },
    { entity: 'Characteristic', create: 'DefineCharacteristic', list: 'characteristics', name: 'name' },
    { entity: 'Space', create: 'AddSpace', list: 'spaces', under: 'site', below: ['AddSubSpace', 'parent'] },
    { entity: 'SystemType', create: 'DefineSystemType', list: 'systemTypes', name: 'name' },
    { entity: 'VendorKind', create: 'DefineVendorKind', list: 'vendorKinds', name: 'name' },
    { entity: 'Vendor', create: 'AddVendor', list: 'vendors', name: 'name' },
    {
        entity: 'TechnicalSystem',
        create: 'AddTechnicalSystem',
        list: 'technicalSystems',
        name: 'name',
        below: ['AddSubsystem', 'parent'],
    },
    { entity: 'Maker', create: 'DefineMaker', list: 'makers', name: 'name' },
    { entity: 'HostType', create: 'DefineHostType', list: 'hostTypes', name: 'name' },
    { entity: 'EquipmentType', create: 'DefineEquipmentType', list: 'equipmentTypes', name: 'name' },
    { entity: 'DataStoreType', create: 'DefineDataStoreType', list: 'dataStoreTypes', name: 'name' },
    { entity: 'AccountType', create: 'DefineAccountType', list: 'accountTypes', name: 'name' },
    { entity: 'OperatingSystem', create: 'DefineOperatingSystem', list: 'operatingSystems', name: 'name' },
    { entity: 'Framework', create: 'DefineFramework', list: 'frameworks', name: 'name' },
    { entity: 'DataCategory', create: 'DefineDataCategory', list: 'dataCategories', name: 'name' },
    { entity: 'InterestedParty', create: 'AddInterestedParty', list: 'interestedParties', name: 'name' },
    { entity: 'Requirement', create: 'RecordRequirement', list: 'requirements', name: 'title' },
    { entity: 'ManagementRole', create: 'EstablishRole', list: 'managementRoles', name: 'name' },
    { entity: 'Equipment', create: 'AddEquipment', list: 'equipmentList', name: 'name' },
    { entity: 'Host', create: 'AddHost', list: 'hosts', name: 'name' },
    { entity: 'Application', create: 'AddApplication', list: 'applications', name: 'name' },
    { entity: 'DataStore', create: 'AddDataStore', list: 'dataStores', name: 'name' },
    { entity: 'Device', create: 'AddDevice', list: 'devices', name: 'name' },
    { entity: 'Account', create: 'AddAccount', list: 'accounts', name: 'name' },
    { entity: 'Interface', create: 'AddInterface', list: 'interfaces', name: 'name' },
    { entity: 'NetworkZone', create: 'DefineNetworkZone', list: 'networkZones', name: 'name' },
    { entity: 'Segment', create: 'AddSegment', list: 'segments', name: 'name' },
    { entity: 'NetworkLink', create: 'ConnectLink', list: 'networkLinks', name: 'name' },
    { entity: 'WanLink', create: 'AddWanLink', list: 'wanLinks', name: 'name' },
    { entity: 'Vpn', create: 'AddVpn', list: 'vpns', name: 'name' },
    {
        entity: 'FirewallRule',
        create: 'RecordFirewallRule',
        list: 'firewallRules',
        same: ['firewall', 'name'],
    },
    { entity: 'Need', create: 'RecordNeed', list: 'needs', same: ['process', 'space'] },
    { entity: 'SpaceTypeNeed', create: 'RecordSpaceTypeNeed', list: 'spaceTypeNeeds', same: ['process', 'spaceType'] },
    { entity: 'SystemNeed', create: 'RecordSystemNeed', list: 'systemNeeds', same: ['process', 'technicalSystem'] },
    { entity: 'Contract', create: 'ConcludeContract', list: 'contracts', same: ['vendor', 'subject'] },
    { entity: 'DataStorage', create: 'RecordDataStorage', list: 'dataStorages', same: ['dataStore', 'category'] },
    {
        entity: 'DataProcessing',
        create: 'RecordDataProcessing',
        list: 'dataProcessings',
        same: ['application', 'category'],
    },
    {
        entity: 'ProcessFlow',
        create: 'RecordProcessFlow',
        list: 'processFlows',
        same: ['process', 'direction', 'subject', 'party', 'vendor', 'counterpart'],
    },
    { entity: 'Policy', create: 'DraftPolicy', list: 'policies', same: ['title'] },
    { entity: 'Objective', create: 'SetObjective', list: 'objectives', same: ['title', 'dueOn'] },
    {
        entity: 'ManagementReview',
        create: 'PlanManagementReview',
        list: 'managementReviews',
        same: ['title', 'plannedOn'],
    },
    { entity: 'Communication', create: 'AddCommunication', list: 'communications', same: ['subject', 'audience'] },
    {
        entity: 'ApplicationAccess',
        create: 'GrantApplicationAccess',
        list: 'applicationAccesses',
        same: ['role', 'application'],
    },
    { entity: 'SpaceAccess', create: 'GrantSpaceAccess', list: 'spaceAccesses', same: ['role', 'space'] },
    { entity: 'RoleConflict', create: 'DeclareRoleConflict', list: 'roleConflicts', same: ['role', 'other'] },
    { entity: 'Scope', create: 'SetScope', list: 'scopes', name: 'name' },
    { entity: 'ScopeExclusion', create: 'ExcludeArea', partOf: 'scope' },
    { entity: 'ScopeInterface', create: 'AddScopeInterface', partOf: 'scope' },
    {
        entity: 'Fulfilment',
        create: 'RecordFulfilment',
        list: 'fulfilments',
        same: ['requirement', 'space', 'technicalSystem', 'application', 'host', 'equipment', 'dataStore', 'account'],
    },
    {
        entity: 'Risk',
        create: 'IdentifyRisk',
        list: 'risks',
        same: [
            'title',
            'spaceType',
            'systemType',
            'hostType',
            'equipmentType',
            'dataStoreType',
            'accountType',
            'characteristic',
            'space',
            'technicalSystem',
            'application',
            'host',
            'equipment',
            'dataStore',
            'account',
            'vpn',
        ],
    },
];

/** The states in which an item is no longer there: its name is free again, and nothing new may name it. */
export const ended: ReadonlySet<string> = new Set([
    'Retired',
    'Disbanded',
    'Withdrawn',
    'Ended',
    'Removed',
    'Dropped',
    'Closed',
    'Cancelled',
]);
