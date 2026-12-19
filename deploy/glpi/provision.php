<?php

/*
 * Prepares a fresh GLPI 12 for Tarol Atlas without a browser (D-44). Run inside the GLPI container, after the image's
 * entrypoint has installed the database:
 *
 *   docker compose exec -e GLPI_ADMIN_PASSWORD -e ATLAS_API_PASSWORD -e ATLAS_API_CLIENT_ID -e ATLAS_API_CLIENT_SECRET \
 *     glpi php /opt/atlas/provision.php
 *
 * It is idempotent: every run sets the same state again, so a changed secret is taken over by running it once more.
 *   1. the high-level API (/api.php, OAuth2) on; with GLPI_URL_BASE (the test site: https://glpi.lorat.eu) GLPI's own links
 *      point there. The older REST API (apirest.php, /api.php/v1) on too, for what the newer one has no route for (D-45),
 *      signing in with a password, for the API client "Tarol Atlas" only: callers from ATLAS_API_NETWORK (an IPv4 range
 *      "start-end", default the private 172.16.0.0/12 Docker uses) with ATLAS_API_CLIENT_SECRET as app token; GLPI's own
 *      "full access from localhost" client is switched off
 *   2. the default account `glpi` gets GLPI_ADMIN_PASSWORD; the other default accounts (tech, normal, post-only) are
 *      deactivated, since their passwords are the documented defaults
 *   3. the API user ATLAS_API_USER (default atlas-sync) with the profile "Atlas sync" (Admin's rights, copied on every
 *      run) on the root entity, recursive, and the password ATLAS_API_PASSWORD
 *   4. the OAuth client "Tarol Atlas" with the password grant and the scopes api, status and graphql (GraphQL reads what
 *      the newer API has no route for, D-45), whose id and secret are ATLAS_API_CLIENT_ID and ATLAS_API_CLIENT_SECRET (GLPI
 *      makes up its own on creation; Atlas's are written over them)
 *   5. the statuses (States) an Atlas item gets in GLPI (G-4, D-50, D-68): "Planned", "Operational" and "Decommissioned"
 *      ("Retired" before D-68, renamed in place), shown in the status list of the item types the sync writes
 *   6. when the Fields plugin is active (install-fields.sh, D-46): the block "Atlas" with the writable text field
 *      "Atlas id" (atlasidfield) on the item types the sync keys by it, Location, Group, Contract and Appliance included (D-48 … D-55; a block
 *      from before gets the types it lacks), and the asset type Process (step 5b); only "Atlas sync" may write it, every other
 *      profile may read it
 *   5c. the custom asset type "Equipment" (D-74) for the infrastructure GLPI has no type for (UPS, SAN storage, other), in
 *      impact analysis like GLPI's network devices and PDUs, which get the statuses of step 5 and the Atlas id too
 *   5d. the custom asset type "Account" (D-81) for service accounts: technical accounts an application runs as (a gMSA, an
 *      AD service account, an Entra managed identity, a local account, an API user), in impact analysis so an account's page
 *      shows the applications that stop without it; no secret is ever written
 *   5e. the custom asset type "Interface" (D-82): an interface between two items, in impact analysis between them, so an
 *      outage of the sending side reaches the receiving one through the interface
 *   5b. the custom asset type "Process" (an asset definition, docs/glpi-processes.md) with impact analysis and history, so a
 *      host's impact analysis reaches the processes that need its system; Admin, Super-Admin and "Atlas sync" may write it,
 *      every other profile may read it. Only a Super-Admin may create a definition, and the newer API has no route for it
 *
 * GLPI has no console command for steps 2 to 6 (upstream: none in 12.0.3's bin/console), hence this script on GLPI's own
 * classes. Prints one line per step and no secret.
 */

declare(strict_types=1);

use Glpi\Kernel\Kernel;
use Glpi\OAuth\Server;

if (PHP_SAPI !== 'cli') {
    exit(1);
}

function required(string $name): string
{
    $value = getenv($name);
    if (!is_string($value) || strlen($value) < 12) {
        fwrite(STDERR, "provision: set $name (12 characters or more)\n");
        exit(2);
    }
    return $value;
}

$adminPassword = required('GLPI_ADMIN_PASSWORD');
$apiPassword = required('ATLAS_API_PASSWORD');
$clientId = required('ATLAS_API_CLIENT_ID');
$clientSecret = required('ATLAS_API_CLIENT_SECRET');
$apiUser = getenv('ATLAS_API_USER') ?: 'atlas-sync';
$clientName = 'Tarol Atlas';
$urlBase = getenv('GLPI_URL_BASE') ?: null;
$apiNetwork = getenv('ATLAS_API_NETWORK') ?: '172.16.0.0-172.31.255.255';
$syncProfileName = 'Atlas sync';
// the item types the sync finds by the Atlas id in the Fields plugin (docs/glpi-mapping.md: the key)
$keyedItemtypes = ['Computer', 'Peripheral', 'Supplier', 'Software', 'DatabaseInstance', 'Cluster', 'Location', 'Group', 'Contract', 'Appliance',
    'Glpi\\CustomAsset\\ProcessAsset', 'NetworkEquipment', 'PDU', 'Glpi\\CustomAsset\\EquipmentAsset', 'Rack',
    'Glpi\\CustomAsset\\AccountAsset', 'Glpi\\CustomAsset\\InterfaceAsset', 'Vlan', 'IPNetwork', 'Cable', 'NetworkPort'];

require '/var/www/glpi/vendor/autoload.php';
$kernel = new Kernel();
$kernel->boot();

/** @var \DBmysql $DB */
global $DB;

// 1. the APIs
$core = [
    'enable_hlapi' => 1,
    'enable_api' => 1,
    'enable_api_login_credentials' => 1,
    'enable_api_login_external_token' => 0,
];
if ($urlBase !== null) {
    $core += ['url_base' => rtrim($urlBase, '/'), 'url_base_api' => rtrim($urlBase, '/') . '/apirest.php'];
}
Config::setConfigurationValues('core', $core);
Server::generateKeys();
[$networkStart, $networkEnd] = array_map('trim', explode('-', $apiNetwork, 2)) + [1 => ''];
if (ip2long($networkStart) === false || ip2long($networkEnd) === false) {
    fwrite(STDERR, "provision: ATLAS_API_NETWORK must be an IPv4 range start-end\n");
    exit(2);
}
$DB->update('glpi_apiclients', ['is_active' => 0], ['name' => 'full access from localhost']);
$apiClient = [
    'name' => $clientName,
    'entities_id' => 0,
    'is_recursive' => 1,
    'is_active' => 1,
    'ipv4_range_start' => ip2long($networkStart),
    'ipv4_range_end' => ip2long($networkEnd),
    'ipv6' => null,
    'app_token' => (new GLPIKey())->encrypt($clientSecret),
    'app_token_date' => date('Y-m-d H:i:s'),
    'comment' => 'Tarol Atlas: what the newer API has no route for (D-45).',
];
if (countElementsInTable('glpi_apiclients', ['name' => $clientName]) === 0) {
    $DB->insert('glpi_apiclients', $apiClient);
} else {
    $DB->update('glpi_apiclients', $apiClient, ['name' => $clientName]);
}
echo 'provision: newer API on; older API on for the client "' . $clientName . '" from ' . $apiNetwork
    . ($urlBase !== null ? "; links to $urlBase" : '') . "\n";

// 2. the default accounts
$now = date('Y-m-d H:i:s');
$DB->update('glpi_users', ['password' => Auth::getPasswordHash($adminPassword), 'password_last_update' => $now], ['name' => 'glpi']);
$DB->update('glpi_users', ['is_active' => 0], ['name' => ['tech', 'normal', 'post-only']]);
echo "provision: glpi has its password; tech, normal and post-only are deactivated\n";

// 3. the API user, with a profile of its own: Admin's rights, and alone in writing the Atlas id (step 6)
$admin = new Profile();
if (!$admin->getFromDBByCrit(['name' => 'Admin'])) {
    fwrite(STDERR, "provision: the profile Admin is missing\n");
    exit(3);
}
$profile = new Profile();
if (!$profile->getFromDBByCrit(['name' => $syncProfileName])) {
    $DB->insert('glpi_profiles', [
        'name' => $syncProfileName,
        'interface' => 'central',
        'is_default' => 0,
        'comment' => 'Tarol Atlas\'s API user (D-46): Admin\'s rights, and the only profile that writes the Atlas id.',
        'date_creation' => $now,
    ]);
    $profile->getFromDBByCrit(['name' => $syncProfileName]);
}
ProfileRight::updateProfileRights($profile->getID(), ProfileRight::getProfileRights($admin->getID()));
$user = new User();
if (!$user->getFromDBByCrit(['name' => $apiUser])) {
    $DB->insert('glpi_users', [
        'name' => $apiUser,
        'realname' => 'Tarol Atlas',
        'is_active' => 1,
        'authtype' => 1, // Auth::DB_GLPI
        'profiles_id' => $profile->getID(),
        'entities_id' => 0,
        'date_creation' => $now,
    ]);
    $user->getFromDBByCrit(['name' => $apiUser]);
}
$DB->update('glpi_users', [
    'password' => Auth::getPasswordHash($apiPassword),
    'password_last_update' => $now,
    'is_active' => 1,
    'profiles_id' => $profile->getID(),
], ['id' => $user->getID()]);
$DB->delete('glpi_profiles_users', ['users_id' => $user->getID(), 'NOT' => ['profiles_id' => $profile->getID()]]);
$rights = ['users_id' => $user->getID(), 'profiles_id' => $profile->getID(), 'entities_id' => 0];
if (countElementsInTable('glpi_profiles_users', $rights) === 0) {
    $DB->insert('glpi_profiles_users', $rights + ['is_recursive' => 1, 'is_dynamic' => 0, 'is_default_profile' => 1]);
}
echo "provision: $apiUser is active with the profile \"$syncProfileName\" (Admin's rights) on the root entity\n";

// 4. the OAuth client
$client = new OAuthClient();
if (!$client->getFromDBByCrit(['name' => $clientName])) {
    $client->add(['name' => $clientName, 'comment' => 'Tarol Atlas pushes its items here (D-44).', 'is_active' => 1]);
}
$DB->update('glpi_oauthclients', [
    'identifier' => $clientId,
    'secret' => (new GLPIKey())->encrypt($clientSecret),
    'grants' => json_encode(['password']),
    'scopes' => json_encode(['api', 'status', 'graphql']),
    'is_active' => 1,
    'is_confidential' => 1,
], ['name' => $clientName]);
echo "provision: the OAuth client \"$clientName\" has Atlas's id and secret (password grant; scopes api, status, graphql)\n";

// 5. the statuses an Atlas item gets (G-4, D-68): Planned, Operational, Decommissioned. GLPI shows a State only for the item
// types it is visible for. "Retired" (before D-68) is renamed to Decommissioned in place, so the items that carry it keep it
$statusVisibleFor = ['Computer', 'Peripheral', 'Cluster', 'Appliance', 'Contract', 'DatabaseInstance', 'NetworkEquipment', 'PDU', 'Rack'];
$visibility = [];
foreach ($statusVisibleFor as $itemtype) {
    $visibility['is_visible_' . strtolower($itemtype)] = 1;
}
$old = new State();
$decommissioned = new State();
if (!$decommissioned->getFromDBByCrit(['name' => 'Decommissioned', 'states_id' => 0])
    && $old->getFromDBByCrit(['name' => 'Retired', 'states_id' => 0])) {
    $old->update(['id' => $old->getID(), 'name' => 'Decommissioned']);
}
foreach (['Planned', 'Operational', 'Decommissioned'] as $name) {
    $status = new State();
    if ($status->getFromDBByCrit(['name' => $name, 'states_id' => 0])) {
        $status->update(['id' => $status->getID()] + $visibility);
    } elseif ($status->add(['name' => $name, 'entities_id' => 0, 'is_recursive' => 1] + $visibility) === false) {
        fwrite(STDERR, "provision: the status $name could not be created\n");
        exit(4);
    }
}
echo 'provision: the statuses "Planned", "Operational" and "Decommissioned" for ' . implode(', ', $statusVisibleFor) . "\n";

// 5b. the asset type Process: its class (Glpi\CustomAsset\ProcessAsset) exists once the definition is added, in this run too
$processRights = [];
foreach ($DB->request(['SELECT' => ['id', 'name'], 'FROM' => 'glpi_profiles']) as $row) {
    $processRights[(string) $row['id']] = in_array($row['name'], ['Super-Admin', 'Admin', $syncProfileName], true) ? ALLSTANDARDRIGHT : READ;
}
$process = new Glpi\Asset\AssetDefinition();
$processDefinition = [
    'label' => 'Process',
    'comment' => 'A business process from Tarol Atlas: what a host, a software or a system affects (impact analysis).',
    'is_active' => 1,
    'capacities' => [
        ['name' => Glpi\Asset\Capacity\HasImpactCapacity::class],
        ['name' => Glpi\Asset\Capacity\HasHistoryCapacity::class],
    ],
    'profiles' => $processRights,
];
if (!$process->getFromDBByCrit(['system_name' => 'Process'])) {
    if ($process->add(['system_name' => 'Process'] + $processDefinition) === false) {
        fwrite(STDERR, "provision: the asset type Process could not be created\n");
        exit(4);
    }
} elseif (!$process->update(['id' => $process->getID()] + $processDefinition)) {
    fwrite(STDERR, "provision: the asset type Process could not be updated\n");
    exit(4);
}
echo "provision: the asset type \"Process\" with impact analysis; Admin, Super-Admin and \"$syncProfileName\" write it\n";

// 5c. the asset type Equipment (D-74): infrastructure GLPI has no type of its own for (a UPS, SAN storage, other), typed by
// Atlas's kind, in impact analysis like the network equipment and PDUs GLPI has
$equipment = new Glpi\Asset\AssetDefinition();
$equipmentDefinition = [
    'label' => 'Equipment',
    'comment' => 'Infrastructure from Tarol Atlas GLPI has no type for (UPS, SAN storage, other): what the hosts depend on.',
    'is_active' => 1,
    'capacities' => [
        ['name' => Glpi\Asset\Capacity\HasImpactCapacity::class],
        ['name' => Glpi\Asset\Capacity\HasHistoryCapacity::class],
    ],
    'profiles' => $processRights,
];
if (!$equipment->getFromDBByCrit(['system_name' => 'Equipment'])) {
    if ($equipment->add(['system_name' => 'Equipment'] + $equipmentDefinition) === false) {
        fwrite(STDERR, "provision: the asset type Equipment could not be created\n");
        exit(4);
    }
} elseif (!$equipment->update(['id' => $equipment->getID()] + $equipmentDefinition)) {
    fwrite(STDERR, "provision: the asset type Equipment could not be updated\n");
    exit(4);
}
echo "provision: the asset type \"Equipment\" with impact analysis; Admin, Super-Admin and \"$syncProfileName\" write it\n";

// 5d. the asset type Account (D-81): service accounts, affecting the applications that run as them
$account = new Glpi\Asset\AssetDefinition();
$accountDefinition = [
    'label' => 'Account',
    'comment' => 'A service account from Tarol Atlas (gMSA, AD service account, managed identity, API user): what runs as it.',
    'is_active' => 1,
    'capacities' => [
        ['name' => Glpi\Asset\Capacity\HasImpactCapacity::class],
        ['name' => Glpi\Asset\Capacity\HasHistoryCapacity::class],
    ],
    'profiles' => $processRights,
];
if (!$account->getFromDBByCrit(['system_name' => 'Account'])) {
    if ($account->add(['system_name' => 'Account'] + $accountDefinition) === false) {
        fwrite(STDERR, "provision: the asset type Account could not be created\n");
        exit(4);
    }
} elseif (!$account->update(['id' => $account->getID()] + $accountDefinition)) {
    fwrite(STDERR, "provision: the asset type Account could not be updated\n");
    exit(4);
}
echo "provision: the asset type \"Account\" with impact analysis; Admin, Super-Admin and \"$syncProfileName\" write it\n";

// 5e. the asset type Interface (D-82): an interface, in the impact chain between the items at its ends
$interface = new Glpi\Asset\AssetDefinition();
$interfaceDefinition = [
    'label' => 'Interface',
    'comment' => 'An interface from Tarol Atlas: how data moves from one item to another, automatically or by people.',
    'is_active' => 1,
    'capacities' => [
        ['name' => Glpi\Asset\Capacity\HasImpactCapacity::class],
        ['name' => Glpi\Asset\Capacity\HasHistoryCapacity::class],
    ],
    'profiles' => $processRights,
];
if (!$interface->getFromDBByCrit(['system_name' => 'Interface'])) {
    if ($interface->add(['system_name' => 'Interface'] + $interfaceDefinition) === false) {
        fwrite(STDERR, "provision: the asset type Interface could not be created\n");
        exit(4);
    }
} elseif (!$interface->update(['id' => $interface->getID()] + $interfaceDefinition)) {
    fwrite(STDERR, "provision: the asset type Interface could not be updated\n");
    exit(4);
}
echo "provision: the asset type \"Interface\" with impact analysis; Admin, Super-Admin and \"$syncProfileName\" write it\n";

// 6. the Atlas id in the Fields plugin
if (!Plugin::isPluginActive('fields')) {
    echo "provision: the Fields plugin is not active; no Atlas id field (run install-fields.sh first)\n";
    exit(0);
}
$container = new PluginFieldsContainer();
if (!$container->getFromDBByCrit(['label' => 'Atlas'])) {
    $id = $container->add([
        'label' => 'Atlas',
        'type' => 'dom',
        'itemtypes' => $keyedItemtypes,
        'is_active' => 1,
        'entities_id' => 0,
        'is_recursive' => 1,
    ]);
    if ($id === false) {
        fwrite(STDERR, "provision: the Fields block Atlas could not be created\n");
        exit(4);
    }
    $container->getFromDB($id);
}
// an item type added later (Location, D-48) joins the block: Fields keeps one table per item type and one class per table;
// the classes are written again and only the new types' tables installed (installing an existing table once more adds
// is_recursive, which the plugin's own check_database then reports as a dead field)
$itemtypes = json_decode($container->fields['itemtypes'], true) ?? [];
$missing = array_values(array_diff($keyedItemtypes, $itemtypes));
if ($missing !== []) {
    if (!$container->update(['id' => $container->getID(), 'itemtypes' => array_merge($itemtypes, $missing)])) {
        fwrite(STDERR, 'provision: the Fields block Atlas could not take ' . implode(', ', $missing) . "\n");
        exit(4);
    }
    $container->getFromDB($container->getID());
    PluginFieldsContainer::generateTemplate($container->fields);
    foreach ($missing as $itemtype) {
        $classname = PluginFieldsContainer::getClassname($itemtype, $container->fields['name']);
        $classname::install();
    }
}
$field = new PluginFieldsField();
if (!$field->getFromDBByCrit(['plugin_fields_containers_id' => $container->getID(), 'name' => 'atlasidfield'])) {
    $id = $field->add([
        'label' => 'Atlas id',
        'type' => 'text',
        'plugin_fields_containers_id' => $container->getID(),
        'is_active' => 1,
        'ranking' => 1,
    ]);
    if ($id === false) {
        fwrite(STDERR, "provision: the Fields field Atlas id could not be created\n");
        exit(4);
    }
    $field->getFromDB($id);
}
// every item type's table has the field's column: install() above makes a new type's table without the block's fields, which
// Fields adds only when a field is added (the plugin's addField leaves a column it finds)
foreach ($keyedItemtypes as $itemtype) {
    $classname = PluginFieldsContainer::getClassname($itemtype, $container->fields['name']);
    $classname::addField('atlasidfield', 'text');
}
// a read-only field refuses the API's writes too, so it stays writable; the profiles decide who writes it
$DB->update('glpi_plugin_fields_fields', ['is_readonly' => 0, 'is_active' => 1, 'mandatory' => 0], ['id' => $field->getID()]);
foreach ($DB->request(['SELECT' => 'id', 'FROM' => 'glpi_profiles']) as $row) {
    $right = (int) $row['id'] === $profile->getID() ? CREATE : READ;
    $where = ['profiles_id' => $row['id'], 'plugin_fields_containers_id' => $container->getID()];
    if (countElementsInTable('glpi_plugin_fields_profiles', $where) === 0) {
        $DB->insert('glpi_plugin_fields_profiles', $where + ['right' => $right]);
    } else {
        $DB->update('glpi_plugin_fields_profiles', ['right' => $right], $where);
    }
}
echo 'provision: the Fields block "Atlas" with "Atlas id" on ' . implode(', ', $keyedItemtypes) . "; only \"$syncProfileName\" writes it\n";
