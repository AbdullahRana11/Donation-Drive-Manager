import { CATEGORIES, DONOR_TYPES, HUBS, PRIORITIES, WINDOWS, pktDate } from '../shared/constants.js';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function invalid(label) { throw new HttpError(422, label); }

function text(value, label, min, max) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    invalid(label + ' must be ' + min + '–' + max + ' characters.');
  }
  return value.trim();
}

function choice(value, options, label) {
  if (!options.includes(value)) invalid('Choose a valid ' + label + '.');
  return value;
}

function integer(value, label) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 1_000_000) {
    invalid(label + ' must be a whole number between 1 and 1,000,000.');
  }
  return value;
}

export function dateField(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)
      || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value
      || value < pktDate() || value > pktDate(365)) invalid('Choose a valid date within the next year.');
  return value;
}

export function driveInput(input) {
  const unitWeightKg = input.unitWeightKg;
  if (typeof unitWeightKg !== 'number' || !Number.isFinite(unitWeightKg)
      || unitWeightKg < 0.01 || unitWeightKg > 10_000
      || Math.abs(unitWeightKg * 100 - Math.round(unitWeightKg * 100)) > 0.000001) {
    invalid('Unit weight must be 0.01–10,000 kg with at most two decimal places.');
  }
  return {
    title: text(input.title, 'Title', 5, 140),
    category: choice(input.category, CATEGORIES, 'category'),
    hub: choice(input.hub, HUBS.map(hub => hub.id), 'hub'),
    targetUnits: integer(input.targetUnits, 'Target units'),
    unitName: text(input.unitName, 'Unit', 1, 25),
    unitWeightKg,
    priority: choice(input.priority, PRIORITIES, 'priority'),
    deadline: dateField(input.deadline),
    qualityRule: text(input.qualityRule, 'Quality rule', 10, 350),
  };
}

export function bookingInput(input) {
  return {
    quantity: integer(input.quantity, 'Quantity'),
    date: dateField(input.date),
    slot: choice(input.slot, WINDOWS, 'collection window'),
    surplus: input.surplus === true,
  };
}

export function donorInput(input) {
  const name = text(input.name, 'Donor name', 2, 80);
  const email = text(input.email, 'Email', 3, 160).toLowerCase();
  const phone = text(input.phone, 'Phone', 12, 12);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Enter a valid email address.');
  if (!/^03\d{2}-\d{7}$/.test(phone)) invalid('Use the phone format 0300-0000000.');
  const donorType = choice(input.donorType, DONOR_TYPES, 'donor type');
  const organization = text(input.organization ?? '', 'Organization', donorType === 'Individual' ? 0 : 1, 100);
  if (input.attested !== true) invalid('Confirm that the items meet the drive quality rule.');
  return { name, email, phone, donorType, organization, attested: true };
}

export function registerInput(input) {
  const name = text(input.name, 'Name', 2, 80);
  const email = text(input.email, 'Email', 3, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Enter a valid email address.');
  if (typeof input.password !== 'string' || input.password.length < 10 || input.password.length > 128) {
    invalid('Password must be 10–128 characters.');
  }
  return { name, email, password: input.password };
}

export function pickupInput(input) {
  const pledgeId = text(input.pledgeId, 'Pledge reference', 4, 40);
  const address = text(input.address, 'Pickup address', 5, 200);
  const area = text(input.area, 'Area', 2, 100);
  const contactPhone = text(input.contactPhone, 'Contact phone', 12, 12);
  if (!/^03\d{2}-\d{7}$/.test(contactPhone)) invalid('Use the phone format 0300-0000000.');
  const notes = text(input.notes ?? '', 'Notes', 0, 300);
  return { pledgeId, address, area, contactPhone, notes };
}

export function pickupDispatchInput(input) {
  const status = choice(input.status, ['scheduled', 'collected'], 'pickup status');
  const volunteerName = text(input.volunteerName ?? '', 'Volunteer name', 0, 80);
  const dispatchNote = text(input.dispatchNote ?? '', 'Dispatch note', 0, 300);
  return { status, volunteerName, dispatchNote };
}

export function driveUpdateInput(input) {
  const updates = {};
  if (input.title !== undefined) updates.title = text(input.title, 'Title', 5, 140);
  if (input.priority !== undefined) updates.priority = choice(input.priority, PRIORITIES, 'priority');
  if (input.deadline !== undefined) updates.deadline = dateField(input.deadline);
  if (input.targetUnits !== undefined) updates.targetUnits = integer(input.targetUnits, 'Target units');
  if (input.qualityRule !== undefined) updates.qualityRule = text(input.qualityRule, 'Quality rule', 10, 350);
  if (input.closed !== undefined) {
    if (typeof input.closed !== 'boolean') invalid('Closed flag must be true or false.');
    updates.closed = input.closed;
  }
  if (input.distributionNote !== undefined) {
    updates.distributionNote = text(input.distributionNote, 'Distribution note', 0, 300);
  }
  if (!Object.keys(updates).length) invalid('Provide at least one drive field to update.');
  return updates;
}
