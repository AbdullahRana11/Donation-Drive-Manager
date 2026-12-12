export const WINDOWS = ['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00'];
export const CATEGORIES = ['Apparel & Bedding', 'Non-Perishable Food', 'Medical & Hygiene', 'Education & Books', 'Shelter & Utilities'];
export const PRIORITIES = ['STANDARD', 'HIGH', 'CRITICAL'];
export const DONOR_TYPES = ['Individual', 'University / Student group', 'Organization'];
export const HUBS = [
  { id: 'h12', name: 'H-12 NUST Gate 2 Logistics Desk', area: 'Islamabad', coordinator: 'Ayesha Rahman' },
  { id: 'f8', name: 'F-8 Markaz Civic Relief Center', area: 'Islamabad', coordinator: 'Hassan Qureshi' },
  { id: 'saddar', name: 'Saddar Cantt Depot Rawalpindi', area: 'Rawalpindi', coordinator: 'Maryam Shah' },
  { id: 'i10', name: 'I-10/3 Industrial Dry Storage', area: 'Islamabad', coordinator: 'Bilal Ahmed' },
];
export const HUB_BY_ID = Object.fromEntries(HUBS.map(hub => [hub.id, hub]));

export function pktDate(days = 0) {
  return new Date(Date.now() + 5 * 3600000 + days * 86400000).toISOString().slice(0, 10);
}

export function isFuture(date, slot) {
  const now = new Date(Date.now() + 5 * 3600000).toISOString();
  return date + 'T' + slot.slice(0, 5) > now.slice(0, 16);
}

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
