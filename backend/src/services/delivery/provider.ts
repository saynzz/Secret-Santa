import { randomInt } from 'node:crypto';

export interface Address {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  comment?: string | null;
}

export interface DeliveryProvider {
  name: string;
  createShipment(from: Address, to: Address, parcel: 'S' | 'M' | 'L'): Promise<{ trackingCode: string }>;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newTrackingCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `SANTA-${part()}-${part()}`;
}

export const demoCourier: DeliveryProvider = {
  name: 'demo',
  async createShipment() {
    return { trackingCode: newTrackingCode() };
  },
};

export const deliveryProvider: DeliveryProvider = demoCourier;
