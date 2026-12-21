import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { MongoClient } from 'mongodb';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../server/app.js';
import { initialize } from '../server/db.js';
import { pktDate } from '../shared/constants.js';
import { demoUsers, seed } from '../server/seed.js';

test('50 kg+ pickup dispatch and coordinator drive edit workflows', { timeout: 240_000 }, async t => {
  const mongo = await MongoMemoryReplSet.create({ binary: { version: '8.0.17' }, replSet: { count: 1 } });
  t.after(() => mongo.stop());
  const client = new MongoClient(mongo.getUri());
  await client.connect();
  t.after(() => client.close());
  const db = client.db('amanat_pickups_tests');
  await initialize(db);
  const secrets = Object.fromEntries(demoUsers.map(user => [user.env, randomBytes(16).toString('hex')]));
  await seed(client, db, secrets);
  const app = await createApp({ client, db, secret: randomBytes(32).toString('hex') });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port + '/api';

  function browser() {
    let cookie;
    let csrf;
    async function call(path, { method = 'GET', body, status = 200 } = {}) {
      const headers = { Accept: 'application/json' };
      if (cookie) headers.Cookie = cookie;
      if (csrf) headers['X-CSRF-Token'] = csrf;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(url + path, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = response.headers.get('Set-Cookie');
      if (setCookie) cookie = setCookie.split(';')[0];
      const json = status === 204 ? null : await response.json();
      assert.equal(response.status, status, method + ' ' + path + ': ' + JSON.stringify(json));
      if (json?.csrf) csrf = json.csrf;
      return json;
    }
    return {
      call,
      login: account => call('/auth/login', {
        method: 'POST', body: { email: account.email, password: secrets[account.env] },
      }),
    };
  }

  const donor = browser();
  const other = browser();
  const coordinator = browser();
  await donor.login(demoUsers[0]);
  await other.login(demoUsers[1]);
  await coordinator.login(demoUsers[2]);

  const { drives } = await donor.call('/drives');
  const heavyDrive = drives.find(drive => drive.unitWeightKg >= 2);
  assert.ok(heavyDrive, 'expected a seeded drive with unitWeightKg >= 2');

  const smallQty = Math.max(1, Math.floor(40 / heavyDrive.unitWeightKg));
  const heavyQty = Math.ceil(50 / heavyDrive.unitWeightKg);

  const basePledge = {
    driveId: heavyDrive.id,
    date: pktDate(3),
    slot: '14:00-16:00',
    surplus: true,
    name: 'Bulk Donor',
    email: 'bulk@example.com',
    phone: '0300-1234567',
    donorType: 'Individual',
    organization: '',
    attested: true,
  };

  const pickupBody = {
    address: 'House 14, Street 6, Sector G-10/2',
    area: 'Islamabad G-10',
    contactPhone: '0300-1234567',
    notes: 'Call on arrival',
  };

  await t.test('rejects < 50 kg pickup, accepts >= 50 kg, prevents duplicates', async () => {
    const { pledge: smallPledge } = await donor.call('/pledges', {
      method: 'POST', body: { ...basePledge, quantity: smallQty }, status: 201,
    });
    assert.ok(smallPledge.quantity * heavyDrive.unitWeightKg < 50);
    await donor.call('/pickups', {
      method: 'POST', body: { ...pickupBody, pledgeId: smallPledge.id }, status: 422,
    });

    const { pledge: heavyPledge } = await donor.call('/pledges', {
      method: 'POST', body: { ...basePledge, quantity: heavyQty, slot: '16:00-18:00' }, status: 201,
    });
    assert.ok(heavyPledge.quantity * heavyDrive.unitWeightKg >= 50);

    // Other donor cannot request pickup for someone else's pledge
    await other.call('/pickups', {
      method: 'POST', body: { ...pickupBody, pledgeId: heavyPledge.id }, status: 404,
    });

    const { pickup } = await donor.call('/pickups', {
      method: 'POST', body: { ...pickupBody, pledgeId: heavyPledge.id }, status: 201,
    });
    assert.equal(pickup.status, 'requested');
    assert.equal(pickup.pledgeId, heavyPledge.id);
    assert.ok(pickup.weightKg >= 50);

    // Duplicate pickup request returns 409
    await donor.call('/pickups', {
      method: 'POST', body: { ...pickupBody, pledgeId: heavyPledge.id }, status: 409,
    });

    // Donor sees own pickup, other donor sees none
    assert.equal((await donor.call('/pickups')).pickups.length, 1);
    assert.equal((await other.call('/pickups')).pickups.length, 0);

    // Donor forbidden from dispatch
    await donor.call('/pickups/' + pickup.id, {
      method: 'PATCH', body: { status: 'scheduled' }, status: 403,
    });

    // While pickup is requested: reject dropping pledge below 50 kg, sync weightKg when still >= 50 kg
    await donor.call('/pledges/' + heavyPledge.id, {
      method: 'PATCH',
      body: { ...basePledge, quantity: smallQty, slot: '16:00-18:00' },
      status: 409,
    });
    const bumpedQty = heavyQty + 2;
    await donor.call('/pledges/' + heavyPledge.id, {
      method: 'PATCH',
      body: { ...basePledge, quantity: bumpedQty, slot: '16:00-18:00' },
    });
    const synced = (await donor.call('/pickups')).pickups.find(item => item.id === pickup.id);
    assert.equal(synced.weightKg, Number((bumpedQty * heavyDrive.unitWeightKg).toFixed(2)));

    // Invalid transition requested -> collected rejected
    await coordinator.call('/pickups/' + pickup.id, {
      method: 'PATCH', body: { status: 'collected' }, status: 409,
    });

    // Full valid coordinator lifecycle: requested -> scheduled -> collected
    const scheduled = await coordinator.call('/pickups/' + pickup.id, {
      method: 'PATCH', body: { status: 'scheduled', volunteerName: 'Usman Tariq', dispatchNote: 'Van at 15:00' },
    });
    assert.equal(scheduled.pickup.status, 'scheduled');
    assert.equal(scheduled.pickup.volunteerName, 'Usman Tariq');

    // Once pickup is scheduled, donor cannot edit or revoke the pledge
    await donor.call('/pledges/' + heavyPledge.id, {
      method: 'PATCH',
      body: { ...basePledge, quantity: bumpedQty + 1, slot: '16:00-18:00' },
      status: 409,
    });
    await donor.call('/pledges/' + heavyPledge.id, { method: 'DELETE', status: 409 });

    const collected = await coordinator.call('/pickups/' + pickup.id, {
      method: 'PATCH', body: { status: 'collected', dispatchNote: 'Loaded and signed off' },
    });
    assert.equal(collected.pickup.status, 'collected');
    assert.equal(collected.pickup.dispatchNote, 'Loaded and signed off');

    // Cannot transition after collected
    await coordinator.call('/pickups/' + pickup.id, {
      method: 'PATCH', body: { status: 'scheduled' }, status: 409,
    });

    // Revoking a pledge with a requested pickup removes the orphan pickup
    const { pledge: tempPledge } = await donor.call('/pledges', {
      method: 'POST',
      body: { ...basePledge, date: pktDate(5), slot: '11:00-13:00', quantity: heavyQty },
      status: 201,
    });
    const { pickup: tempPickup } = await donor.call('/pickups', {
      method: 'POST', body: { ...pickupBody, pledgeId: tempPledge.id }, status: 201,
    });
    await donor.call('/pledges/' + tempPledge.id, { method: 'DELETE', status: 204 });
    assert.ok(!(await coordinator.call('/pickups')).pickups.some(item => item.id === tempPickup.id));
  });

  await t.test('coordinator drive edit, target floor validation, close flag and impact note', async () => {
    const { pledge } = await donor.call('/pledges', {
      method: 'POST',
      body: { ...basePledge, date: pktDate(4), slot: '09:00-11:00', quantity: 5 },
      status: 201,
    });
    await coordinator.call('/check-ins/' + pledge.id, { method: 'PATCH', body: { status: 'received' } });

    // Donor forbidden from editing drives
    await donor.call('/drives/' + heavyDrive.id, {
      method: 'PATCH', body: { closed: true }, status: 403,
    });

    // Cannot lower targetUnits below received units (5)
    await coordinator.call('/drives/' + heavyDrive.id, {
      method: 'PATCH', body: { targetUnits: 4 }, status: 422,
    });

    // Valid coordinator update with closed flag and impact note
    const note = '120 quilts delivered to Sector H-12 shelter';
    const { drive } = await coordinator.call('/drives/' + heavyDrive.id, {
      method: 'PATCH',
      body: { priority: 'CRITICAL', closed: true, distributionNote: note, targetUnits: heavyDrive.targetUnits + 10 },
    });
    assert.equal(drive.priority, 'CRITICAL');
    assert.equal(drive.closed, true);
    assert.equal(drive.distributionNote, note);

    // Manually closed drive blocks new pledges with 409 on the server
    await donor.call('/pledges', {
      method: 'POST',
      body: { ...basePledge, date: pktDate(6), slot: '09:00-11:00', quantity: 1 },
      status: 409,
    });

    // Closed drive is hidden when onlyOpen=true
    const openList = await donor.call('/drives?onlyOpen=true');
    assert.ok(!openList.drives.some(item => item.id === heavyDrive.id));
  });
});
