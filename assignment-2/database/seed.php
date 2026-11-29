<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}
require dirname(__DIR__) . '/bootstrap.php';

$db = database(true);
if ($db->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'drives'")->fetchColumn()) {
    fwrite(STDERR, "Database already initialized. Existing records were kept.\n");
    exit(1);
}
$fixtures = json_decode(file_get_contents(__DIR__ . '/fixtures.json'), true, 512, JSON_THROW_ON_ERROR);
$today = new DateTimeImmutable('today');
$tomorrow = $today->modify('+1 day')->format('Y-m-d');
$db->beginTransaction();
try {
    $db->exec(file_get_contents(__DIR__ . '/schema.sql'));
    foreach ($fixtures['drives'] as $index => $drive) {
        $bookedUnits = 0;
        foreach ($fixtures['pledges'] as $pledge) {
            if ($pledge['driveId'] === $drive['id']) {
                $bookedUnits += $pledge['quantity'];
            }
        }
        query($db, 'INSERT INTO drives
            (id, title, category, hub, target_units, opening_units, unit_name, unit_weight_kg, priority, deadline, quality_rule)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
            (int) substr($drive['id'], 4), $drive['title'], $drive['category'], $drive['hub'],
            $drive['targetUnits'], $drive['pledgedUnits'] - $bookedUnits, $drive['unitName'],
            $drive['unitWeightKg'], $drive['baseUrgency'] ?? $drive['urgency'],
            $today->modify('+' . (30 + $index) . ' days')->format('Y-m-d'), $drive['qualityRule'],
        ]);
    }
    foreach ($fixtures['pledges'] as $pledge) {
        query($db, 'INSERT INTO pledges
            (id, drive_id, owner, donor_name, phone, email, category, organization, quantity, drop_date, slot, attested, created_at)
            VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)', [
            (int) substr($pledge['id'], 4), (int) substr($pledge['driveId'], 4), $pledge['donorName'],
            $pledge['phone'], $pledge['email'], $pledge['donorCategory'], $pledge['organization'],
            $pledge['quantity'], $tomorrow, $pledge['slot'], gmdate(DATE_ATOM),
        ]);
    }
    $db->commit();
    echo "Seeded eight drives and six sample bookings. Demo booking date: $tomorrow PKT.\n";
} catch (Throwable $error) {
    $db->rollBack();
    throw $error;
}
