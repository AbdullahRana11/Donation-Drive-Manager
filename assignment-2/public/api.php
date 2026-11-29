<?php
declare(strict_types=1);

ini_set('display_errors', '0');
require dirname(__DIR__) . '/bootstrap.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_THROW_ON_ERROR);
    exit;
}

function field(array $input, string $key, int $min, int $max, string $label): string
{
    $value = $input[$key] ?? null;
    if (!is_string($value) || preg_match('//u', $value) !== 1) {
        respond(422, ['error' => "$label is required."]);
    }
    $value = trim($value);
    $length = preg_match_all('/./us', $value);
    if ($length < $min || $length > $max || str_contains($value, "\0")) {
        respond(422, ['error' => "$label must contain $min to $max characters."]);
    }
    return $value;
}

function choice(array $input, string $key, array $choices, string $label): string
{
    $value = $input[$key] ?? null;
    if (!in_array($value, $choices, true)) {
        respond(422, ['error' => "Choose a valid $label."]);
    }
    return $value;
}

function wholeNumber(array $input, string $key, string $label): int
{
    $value = $input[$key] ?? null;
    if (!is_int($value) || $value < 1 || $value > 1000000) {
        respond(422, ['error' => "$label must be a whole number from 1 to 1,000,000."]);
    }
    return $value;
}

function day(array $input, string $key, string $label): string
{
    $date = field($input, $key, 10, 10, $label);
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d')) {
        respond(422, ['error' => "$label must be today or a future date in Pakistan."]);
    }
    return $date;
}

function recordId(mixed $reference, string $prefix): int
{
    if (!is_string($reference) || !preg_match('/^' . $prefix . '-([1-9][0-9]{0,14})$/D', $reference, $matches)) {
        respond(422, ['error' => 'The record reference is invalid.']);
    }
    return (int) $matches[1];
}

function driveRows(PDO $db): array
{
    $rows = $db->query('SELECT d.*, d.opening_units + COALESCE(
        (SELECT SUM(p.quantity) FROM pledges p WHERE p.drive_id = d.id), 0
    ) AS pledged_units FROM drives d ORDER BY d.id')->fetchAll();
    return array_map(static fn(array $row): array => [
        'id' => 'DRV-' . $row['id'],
        'title' => $row['title'],
        'category' => $row['category'],
        'hub' => $row['hub'],
        'targetUnits' => $row['target_units'],
        'pledgedUnits' => $row['pledged_units'],
        'unitName' => $row['unit_name'],
        'unitWeightKg' => $row['unit_weight_kg'],
        'urgency' => $row['priority'],
        'deadline' => $row['deadline'],
        'qualityRule' => $row['quality_rule'],
        'coordinator' => HUBS[$row['hub']],
    ], $rows);
}

function pledgeRows(PDO $db, string $owner): array
{
    $rows = query($db, 'SELECT p.*, d.hub FROM pledges p JOIN drives d ON d.id = p.drive_id
        WHERE p.owner = ? ORDER BY p.id', [$owner])->fetchAll();
    return array_map(static fn(array $row): array => [
        'id' => 'PLG-' . $row['id'],
        'driveId' => 'DRV-' . $row['drive_id'],
        'hub' => $row['hub'],
        'donorName' => $row['donor_name'],
        'phone' => $row['phone'],
        'email' => $row['email'],
        'donorCategory' => $row['category'],
        'organization' => $row['organization'],
        'quantity' => $row['quantity'],
        'date' => $row['drop_date'],
        'slot' => $row['slot'],
        'surplus' => (bool) $row['surplus'],
        'createdAt' => $row['created_at'],
    ], $rows);
}

function snapshot(PDO $db, string $owner, string $csrf): array
{
    return [
        'csrf' => $csrf,
        'drives' => driveRows($db),
        'pledges' => pledgeRows($db, $owner),
        'bookings' => $db->query('SELECT d.hub, p.drop_date AS date, p.slot, COUNT(*) AS count
            FROM pledges p JOIN drives d ON d.id = p.drive_id GROUP BY d.hub, p.drop_date, p.slot')->fetchAll(),
    ];
}

function createDrive(PDO $db, array $input): string
{
    $title = field($input, 'title', 5, 140, 'Drive title');
    $category = choice($input, 'category', DRIVE_CATEGORIES, 'drive category');
    $hub = choice($input, 'hub', array_keys(HUBS), 'hub');
    $target = wholeNumber($input, 'targetUnits', 'Target units');
    $unit = field($input, 'unitName', 1, 25, 'Unit name');
    $weight = $input['unitWeightKg'] ?? null;
    if (!(is_int($weight) || is_float($weight)) || $weight < 0.01 || $weight > 10000 || abs($weight - round($weight, 2)) > 0.000001) {
        respond(422, ['error' => 'Unit weight must be 0.01 to 10,000 kg with at most two decimal places.']);
    }
    $priority = choice($input, 'urgency', ['STANDARD', 'HIGH', 'CRITICAL'], 'priority');
    $deadline = day($input, 'deadline', 'Deadline');
    $rule = field($input, 'qualityRule', 10, 350, 'Quality rule');
    query($db, 'INSERT INTO drives (title, category, hub, target_units, unit_name, unit_weight_kg, priority, deadline, quality_rule)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$title, $category, $hub, $target, $unit, $weight, $priority, $deadline, $rule]);
    return 'DRV-' . $db->lastInsertId();
}

function ownedPledge(PDO $db, int $id, string $owner): array
{
    $pledge = query($db, 'SELECT * FROM pledges WHERE id = ? AND owner = ?', [$id, $owner])->fetch();
    if (!$pledge) {
        respond(404, ['error' => 'This pledge is unavailable in your session.']);
    }
    return $pledge;
}

function allocation(PDO $db, array $input, int $driveId, int $exclude): array
{
    $drive = query($db, 'SELECT * FROM drives WHERE id = ?', [$driveId])->fetch();
    if (!$drive) {
        respond(422, ['error' => 'Choose a registered drive.']);
    }
    $quantity = wholeNumber($input, 'quantity', 'Quantity');
    $date = day($input, 'date', 'Drop-off date');
    $slot = choice($input, 'slot', TIME_WINDOWS, 'collection window');
    $surplus = ($input['surplus'] ?? false) === true;
    if ($date > $drive['deadline'] || "$date " . substr($slot, 0, 5) <= date('Y-m-d H:i')) {
        respond(422, ['error' => 'Choose a future collection window on or before the drive deadline.']);
    }
    $existing = (int) query($db, 'SELECT COALESCE(SUM(quantity), 0) FROM pledges WHERE drive_id = ? AND id <> ?',
        [$driveId, $exclude])->fetchColumn();
    if (!$surplus && $quantity > max(0, $drive['target_units'] - $drive['opening_units'] - $existing)) {
        respond(409, ['error' => 'The quantity exceeds the remaining need. Check the current figures or allow a surplus.']);
    }
    $counts = query($db, 'SELECT p.slot, COUNT(*) FROM pledges p JOIN drives d ON d.id = p.drive_id
        WHERE d.hub = ? AND p.drop_date = ? AND p.id <> ? GROUP BY p.slot',
        [$drive['hub'], $date, $exclude])->fetchAll(PDO::FETCH_KEY_PAIR);
    if (($counts[$slot] ?? 0) >= 2) {
        $message = 'This hub already has two bookings in the selected window.';
        foreach (TIME_WINDOWS as $candidate) {
            if ($candidate > $slot && ($counts[$candidate] ?? 0) < 2 && "$date " . substr($candidate, 0, 5) > date('Y-m-d H:i')) {
                $message .= " Try $candidate PKT.";
                break;
            }
        }
        respond(409, ['error' => $message]);
    }
    return [$quantity, $date, $slot, (int) $surplus];
}

function createPledge(PDO $db, array $input, string $owner): string
{
    $driveId = recordId($input['driveId'] ?? null, 'DRV');
    $name = field($input, 'donorName', 2, 80, 'Donor name');
    $phone = field($input, 'phone', 12, 12, 'Phone');
    if (!preg_match('/^03[0-9]{2}-[0-9]{7}$/D', $phone)) {
        respond(422, ['error' => 'Phone must use the format 03XX-XXXXXXX.']);
    }
    $email = field($input, 'email', 3, 160, 'Email');
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        respond(422, ['error' => 'Enter a valid email address.']);
    }
    $category = choice($input, 'donorCategory', DONOR_CATEGORIES, 'donor category');
    $organization = field($input, 'organization', $category === 'Individual' ? 0 : 1, 100, 'Organization');
    if (($input['attestation'] ?? false) !== true) {
        respond(422, ['error' => 'Confirm the drive quality rule and donor terms.']);
    }
    [$quantity, $date, $slot, $surplus] = allocation($db, $input, $driveId, 0);
    query($db, 'INSERT INTO pledges (drive_id, owner, donor_name, phone, email, category, organization,
        quantity, drop_date, slot, attested, surplus, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        [$driveId, $owner, $name, $phone, $email, $category, $organization, $quantity, $date, $slot, $surplus, gmdate(DATE_ATOM)]);
    return 'PLG-' . $db->lastInsertId();
}

$method = $_SERVER['REQUEST_METHOD'];
if (!in_array($method, ['GET', 'POST', 'PATCH', 'DELETE'], true)) {
    header('Allow: GET, POST, PATCH, DELETE');
    respond(405, ['error' => 'This request method is not supported.']);
}

try {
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
    $owner = $_SESSION['owner'] ??= bin2hex(random_bytes(32));
    $csrf = $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    session_write_close();

    if ($method === 'GET') {
        $db = database();
        $db->beginTransaction();
        $state = snapshot($db, $owner, $csrf);
        $db->commit();
        respond(200, $state);
    }

    if (!hash_equals($csrf, $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) {
        respond(403, ['error' => 'The security token is missing or expired. Reload the page and try again.']);
    }
    if (strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0])) !== 'application/json') {
        respond(415, ['error' => 'Send this request as JSON.']);
    }
    $raw = file_get_contents('php://input', false, null, 0, 16385);
    if ($raw === false || strlen($raw) > 16384) {
        respond(413, ['error' => 'The request is too large.']);
    }
    try {
        $input = json_decode($raw, true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException) {
        respond(400, ['error' => 'The JSON request could not be read.']);
    }
    if (!is_array($input) || array_is_list($input)) {
        respond(400, ['error' => 'Send a JSON object with the record fields.']);
    }

    $db = database();
    // Reserve the write before checking totals or window capacity.
    $db->exec('BEGIN IMMEDIATE');
    if ($method === 'POST') {
        $reference = match ($input['type'] ?? null) {
            'drive' => createDrive($db, $input),
            'pledge' => createPledge($db, $input, $owner),
            default => respond(400, ['error' => 'Choose the type of record to create.']),
        };
    } else {
        $reference = $input['id'] ?? null;
        $id = recordId($reference, 'PLG');
        $pledge = ownedPledge($db, $id, $owner);
        if ($method === 'PATCH') {
            [$quantity, $date, $slot, $surplus] = allocation($db, $input, $pledge['drive_id'], $id);
            query($db, 'UPDATE pledges SET quantity = ?, drop_date = ?, slot = ?, surplus = ? WHERE id = ? AND owner = ?',
                [$quantity, $date, $slot, $surplus, $id, $owner]);
        } else {
            query($db, 'DELETE FROM pledges WHERE id = ? AND owner = ?', [$id, $owner]);
        }
    }
    $state = snapshot($db, $owner, $csrf);
    $db->exec('COMMIT');
    respond($method === 'POST' ? 201 : 200, ['reference' => $reference] + $state);
} catch (Throwable $error) {
    // Closing the connection rolls back any unfinished SQLite transaction.
    unset($db);
    error_log('AMANAT: ' . $error->getMessage());
    respond(500, ['error' => 'The server could not finish the request. Check the setup and try again.']);
}
