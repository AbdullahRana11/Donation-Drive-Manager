<?php
declare(strict_types=1);

const TIME_WINDOWS = ['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00'];
const DRIVE_CATEGORIES = ['Apparel & Bedding', 'Non-Perishable Food', 'Medical & Hygiene', 'Education & Books', 'Shelter & Utilities'];
const DONOR_CATEGORIES = ['Individual', 'University / Student group', 'Organization'];
const HUBS = [
    'H-12 NUST Gate 2 Logistics Desk' => 'Ayesha Rahman',
    'F-8 Markaz Civic Relief Center' => 'Hassan Qureshi',
    'Saddar Cantt Depot Rawalpindi' => 'Maryam Shah',
    'I-10/3 Industrial Dry Storage' => 'Bilal Ahmed',
];

date_default_timezone_set('Asia/Karachi');

function startRegistrySession(): void
{
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('amanat_assignment2');
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => getenv('AMANAT_HTTPS') === '1' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);
    if (!session_start()) {
        throw new RuntimeException('Could not start the session.');
    }
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

function registrySignedIn(): bool
{
    return ($_SESSION['signed_in'] ?? false) === true;
}

function database(bool $create = false): PDO
{
    $path = getenv('AMANAT_DB') ?: __DIR__ . '/data/amanat.sqlite';
    if (!$create && !is_file($path)) {
        throw new RuntimeException('Run the seed command before starting AMANAT.');
    }
    if ($create && !is_dir(dirname($path)) && !mkdir(dirname($path), 0700, true) && !is_dir(dirname($path))) {
        throw new RuntimeException('Could not create the database directory.');
    }
    $db = new PDO('sqlite:' . $path, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $db->exec('PRAGMA foreign_keys = ON');
    $db->exec('PRAGMA busy_timeout = 5000');
    return $db;
}

function query(PDO $db, string $sql, array $params = []): PDOStatement
{
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt;
}
