export const WINDOWS = ['09:00-11:00', '11:00-13:00', '14:00-16:00', '16:00-18:00'];
export const CATEGORIES = ['Apparel & Bedding', 'Non-Perishable Food', 'Medical & Hygiene', 'Education & Books', 'Shelter & Utilities'];
export const PRIORITIES = ['STANDARD', 'HIGH', 'CRITICAL'];
export const DONOR_TYPES = ['Individual', 'University / Student group', 'Organization'];
export const PICKUP_STATUSES = ['requested', 'scheduled', 'collected'];
export const PAGE_SIZE = 6;
export const PICKUP_MIN_KG = 50;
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

export function isDriveClosed(drive) {
  return Boolean(drive.closed) || !isFuture(drive.deadline, WINDOWS.at(-1));
}

export function pledgeWeightKg(quantity, unitWeightKg) {
  return Number((Number(quantity) * unitWeightKg).toFixed(2));
}
