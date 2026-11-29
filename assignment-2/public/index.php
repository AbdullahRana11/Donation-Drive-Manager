<?php
declare(strict_types=1);

$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// The local PHP server uses this file as its router. Apache serves assets and
// the two public PHP endpoints directly.
if (PHP_SAPI === 'cli-server' && (
    in_array($path, ['/login.php', '/api.php'], true)
    || (is_string($path) && preg_match('~^/(?:assets|css|js)/(?:[\w-]+/)*[\w.-]+\.[a-z0-9]+$~Di', $path)
        && is_file(__DIR__ . $path))
)) {
    return false;
}

require dirname(__DIR__) . '/bootstrap.php';
startRegistrySession();
$signedIn = registrySignedIn();
session_write_close();
header('Cache-Control: no-store');

if (!$signedIn) {
    header('Location: /login.php', true, 303);
    exit;
}

$page = match ($path) {
    '/', '/index.php', '/index.html' => 'index.html',
    '/about.html', '/drives.html', '/hubs.html', '/legal.html', '/reports.html', '/thank-you.html' => substr($path, 1),
    default => '404.html',
};
if ($page === '404.html') {
    http_response_code(404);
}
header('Content-Type: text/html; charset=utf-8');
readfile(dirname(__DIR__) . '/pages/' . $page);
