
CREATE TABLE drives (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    hub TEXT NOT NULL,
    target_units INTEGER NOT NULL CHECK (target_units > 0),
    opening_units INTEGER NOT NULL DEFAULT 0 CHECK (opening_units >= 0),
    unit_name TEXT NOT NULL,
    unit_weight_kg REAL NOT NULL CHECK (unit_weight_kg > 0),
    priority TEXT NOT NULL CHECK (priority IN ('STANDARD', 'HIGH', 'CRITICAL')),
    deadline TEXT NOT NULL,
    quality_rule TEXT NOT NULL
);

CREATE TABLE pledges (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    drive_id INTEGER NOT NULL REFERENCES drives(id),
    owner TEXT,
    donor_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    category TEXT NOT NULL,
    organization TEXT NOT NULL DEFAULT '',
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    drop_date TEXT NOT NULL,
    slot TEXT NOT NULL CHECK (slot IN ('09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00')),
    attested INTEGER NOT NULL CHECK (attested = 1),
    surplus INTEGER NOT NULL DEFAULT 0 CHECK (surplus IN (0, 1)),
    created_at TEXT NOT NULL
);

CREATE INDEX pledges_owner ON pledges(owner, id);
CREATE INDEX pledges_booking ON pledges(drop_date, slot, drive_id);
CREATE INDEX pledges_drive ON pledges(drive_id);
