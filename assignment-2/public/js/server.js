'use strict';

let csrfToken = '';
let bookingRows = [];
let editingPledge = null;

async function request(method = 'GET', payload) {
  const options = { method, credentials: 'same-origin', cache: 'no-store' };
  if (payload !== undefined) {
    options.headers = { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken };
    options.body = JSON.stringify(payload);
  }
  const response = await fetch('api.php', options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'The request failed.');
  csrfToken = result.csrf;
  return result;
}

function applyState(state) {
  drives = state.drives;
  pledges = state.pledges;
  bookingRows = state.bookings;
  if (document.body.dataset.page === 'registry') {
    byId('coordinator-access').hidden = state.coordinatorSignedIn;
    byId('drive-form').hidden = !state.coordinatorSignedIn;
    byId('create-drive').disabled = !state.coordinatorSignedIn;
  }
}

function refreshRegistry(state) {
  applyState(state);
  fillDriveOptions();
  updateAll();
}

function setStatus(id, message) {
  byId(id).textContent = message;
}

async function saveFromForm(form, method, payload, errorId, statusId, busy, onSuccess) {
  if (form.getAttribute('aria-busy') === 'true') return;
  const button = form.querySelector('[type="submit"]');
  form.setAttribute('aria-busy', 'true');
  button.disabled = true;
  if (method === 'PATCH') byId('edit-cancel').disabled = true;
  showErrors(errorId, []);
  setStatus(statusId, busy);
  try {
    const state = await request(method, payload);
    onSuccess(state);
  } catch (error) {
    setStatus(statusId, '');
    showErrors(errorId, [error.message]);
  } finally {
    form.removeAttribute('aria-busy');
    button.disabled = form.id === 'pledge-form' && !selectedDrive();
    if (method === 'PATCH') byId('edit-cancel').disabled = false;
  }
}

function recordPledge(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  saveFromForm(form, 'POST', {
    ...data,
    type: 'pledge',
    driveId: data.drive,
    quantity: Number(data.quantity),
    surplus: byId('override-deficit').checked,
    attestation: byId('quality-attestation').checked,
  }, 'pledge-errors', 'pledge-status', 'Saving pledge…', state => {
    refreshRegistry(state);
    const pledge = pledges.find(record => record.id === state.reference);
    const drive = drives.find(record => record.id === pledge.driveId);
    form.reset();
    if (!driveIsClosed(drive)) byId('pledge-drive').value = drive.id;
    byId('pledge-date').value = defaultPledgeDate(selectedDrive());
    updateImpact();
    setStatus('pledge-status', state.reference + ' saved in SQLite.');
    renderReceipt(byId('receipt-content'), { pledge, drive });
    byId('receipt-modal').showModal();
  });
}

function createDrive(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  saveFromForm(form, 'POST', {
    ...data,
    type: 'drive',
    targetUnits: Number(data.targetUnits),
    unitWeightKg: Number(data.unitWeightKg),
  }, 'drive-errors', 'drive-message', 'Registering drive…', state => {
    form.reset();
    refreshRegistry(state);
    setStatus('drive-message', state.reference + ' registered. The drive is now in the ledger.');
  });
}

function openEdit(pledge, drive) {
  editingPledge = pledge.id;
  byId('edit-heading').textContent = 'Edit ' + pledge.id;
  byId('edit-drive').textContent = drive.title + ' · ' + drive.hub;
  byId('edit-quantity').value = pledge.quantity;
  byId('edit-date').value = pledge.date;
  byId('edit-date').min = pktDate();
  byId('edit-date').max = drive.deadline;
  byId('edit-slot').value = pledge.slot;
  byId('edit-surplus').checked = pledge.surplus;
  showErrors('edit-errors', []);
  setStatus('edit-status', '');
  byId('edit-modal').showModal();
}

function updatePledge(event) {
  event.preventDefault();
  const form = event.currentTarget;
  saveFromForm(form, 'PATCH', {
    id: editingPledge,
    quantity: Number(byId('edit-quantity').value),
    date: byId('edit-date').value,
    slot: byId('edit-slot').value,
    surplus: byId('edit-surplus').checked,
  }, 'edit-errors', 'edit-status', 'Saving changes…', state => {
    byId('edit-modal').close();
    refreshRegistry(state);
    announceLedger(state.reference + ' updated. The quantity and slot are saved.');
  });
}

function announceLedger(message) {
  const status = byId('ledger-message');
  status.textContent = message;
  status.tabIndex = -1;
  status.focus();
}

async function revokePledge(id, button) {
  button.disabled = true;
  announceLedger('Revoking ' + id + '…');
  try {
    refreshRegistry(await request('DELETE', { id }));
    announceLedger(id + ' revoked. Its units and collection slot were released.');
  } catch (error) {
    announceLedger(error.message);
  } finally {
    button.disabled = false;
  }
}

function loadConfirmation() {
  const container = byId('confirmation-receipt');
  container.replaceChildren();
  const pledge = pledges.at(-1);
  byId('print-confirmation').hidden = !pledge;
  if (!pledge) {
    container.append(node('h2', '', 'No active receipt for this session.'), node('p', '', 'Record a pledge on the donation page to generate a receipt.'));
    return;
  }
  const drive = drives.find(record => record.id === pledge.driveId);
  renderReceipt(container, { pledge, drive });
  byId('print-confirmation').onclick = () => window.print();
}

async function loadPage(page) {
  const status = byId('api-message');
  status.replaceChildren(node('span', '', 'Loading the donation records…'));
  try {
    applyState(await request());
    if (page === 'registry') {
      initRegistry();
      if (location.hash === '#coordinator-desk') byId('coordinator-desk').open = true;
      addOptions(byId('edit-slot'), timeWindows, 'Select a time window');
      byId('edit-form').addEventListener('submit', updatePledge);
      byId('edit-cancel').addEventListener('click', () => byId('edit-modal').close());
      byId('edit-modal').addEventListener('cancel', event => {
        if (byId('edit-save').disabled) event.preventDefault();
      });
      const hub = new URLSearchParams(location.search).get('hub');
      if (getHub(hub)) {
        byId('filter-hub').value = hub;
        renderDrives();
      }
    }
    if (page === 'hubs') renderHubs();
    if (page === 'confirmation') loadConfirmation();
    status.textContent = 'Connected to the donation registry.';
  } catch (error) {
    const retry = node('button', 'text-button', 'Retry');
    retry.type = 'button';
    retry.addEventListener('click', () => loadPage(page), { once: true });
    status.replaceChildren(node('span', '', 'Could not load records. ' + error.message + ' '), retry);
  }
}
