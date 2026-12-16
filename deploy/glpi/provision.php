<?php

/*
 * Prepares a fresh GLPI 12 for Tarol Atlas without a browser (D-44). Run inside the GLPI container, after the image's
 * entrypoint has installed the database:
 *
 *   docker compose exec -e GLPI_ADMIN_PASSWORD -e ATLAS_API_PASSWORD -e ATLAS_API_CLIENT_ID -e ATLAS_API_CLIENT_SECRET \
 *     glpi php /opt/atlas/provision.php
 *
 * It is idempotent: every run sets the same state again, so a changed secret is taken over by running it once more.
 *   1. the high-level API (/api.php, OAuth2) on, the legacy REST API (apirest.php) off: Atlas uses only the former; with
 *      GLPI_URL_BASE (the test site: https://glpi.atlas.lorat.eu) GLPI's own links point there
 *   2. the default account `glpi` gets GLPI_ADMIN_PASSWORD; the other default accounts (tech, normal, post-only) are
 *      deactivated, since their passwords are the documented defaults
 *   3. the API user ATLAS_API_USER (default atlas-sync) with the profile Admin on the root entity, recursive, and the
 *      password ATLAS_API_PASSWORD
 *   4. the OAuth client "Tarol Atlas" with the password grant and the scopes api and status, whose id and secret are
 *      ATLAS_API_CLIENT_ID and ATLAS_API_CLIENT_SECRET (GLPI makes up its own on creation; Atlas's are written over them)
 *
 * GLPI has no console command for steps 2 to 4 (upstream: none in 12.0.3's bin/console), hence this script on GLPI's own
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

require '/var/www/glpi/vendor/autoload.php';
$kernel = new Kernel();
$kernel->boot();

/** @var \DBmysql $DB */
global $DB;

// 1. the APIs
$core = ['enable_hlapi' => 1, 'enable_api' => 0];
if ($urlBase !== null) {
    $core += ['url_base' => rtrim($urlBase, '/'), 'url_base_api' => rtrim($urlBase, '/') . '/apirest.php'];
}
Config::setConfigurationValues('core', $core);
Server::generateKeys();
echo 'provision: high-level API on, legacy REST API off' . ($urlBase !== null ? ", links to $urlBase" : '') . "\n";

// 2. the default accounts
$now = date('Y-m-d H:i:s');
$DB->update('glpi_users', ['password' => Auth::getPasswordHash($adminPassword), 'password_last_update' => $now], ['name' => 'glpi']);
$DB->update('glpi_users', ['is_active' => 0], ['name' => ['tech', 'normal', 'post-only']]);
echo "provision: glpi has its password; tech, normal and post-only are deactivated\n";

// 3. the API user
$profile = new Profile();
if (!$profile->getFromDBByCrit(['name' => 'Admin'])) {
    fwrite(STDERR, "provision: the profile Admin is missing\n");
    exit(3);
}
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
$rights = ['users_id' => $user->getID(), 'profiles_id' => $profile->getID(), 'entities_id' => 0];
if (countElementsInTable('glpi_profiles_users', $rights) === 0) {
    $DB->insert('glpi_profiles_users', $rights + ['is_recursive' => 1, 'is_dynamic' => 0, 'is_default_profile' => 1]);
}
echo "provision: $apiUser is active with the profile Admin on the root entity\n";

// 4. the OAuth client
$client = new OAuthClient();
if (!$client->getFromDBByCrit(['name' => $clientName])) {
    $client->add(['name' => $clientName, 'comment' => 'Tarol Atlas pushes its items here (D-44).', 'is_active' => 1]);
}
$DB->update('glpi_oauthclients', [
    'identifier' => $clientId,
    'secret' => (new GLPIKey())->encrypt($clientSecret),
    'grants' => json_encode(['password']),
    'scopes' => json_encode(['api', 'status']),
    'is_active' => 1,
    'is_confidential' => 1,
], ['name' => $clientName]);
echo "provision: the OAuth client \"$clientName\" has Atlas's id and secret (password grant; scopes api, status)\n";
