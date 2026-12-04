import { randomInt } from 'node:crypto';
import { config } from '../../config.js';

export interface Address {
  fullName: string;
  phone: string;
  city: string;
  address: string;
  comment?: string | null;
}

export type Parcel = 'S' | 'M' | 'L';

export interface ShipmentOrder {
  to: Address;
  parcel: Parcel;
  reference: string;
}

export interface BookedShipment {
  trackingCode: string;
  dropOffCode: string;
}

export interface DeliveryProvider {
  name: string;
  title: string;
  createShipment(order: ShipmentOrder): Promise<BookedShipment>;
  cancelShipment?(trackingCode: string): Promise<void>;
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function newTrackingCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
  return `SANTA-${part()}-${part()}`;
}

export function newDropOffCode() {
  const part = () => String(randomInt(10_000)).padStart(4, '0');
  return `${part()}-${part()}`;
}

export const demoCarrier: DeliveryProvider = {
  name: 'demo',
  title: 'Демо-служба доставки',
  async createShipment() {
    return { trackingCode: newTrackingCode(), dropOffCode: newDropOffCode() };
  },
};

const providers: Record<string, DeliveryProvider> = { demo: demoCarrier };

export function registerProvider(p: DeliveryProvider) {
  providers[p.name] = p;
}

export function deliveryProvider(): DeliveryProvider {
  return providers[config.DELIVERY_PROVIDER] ?? demoCarrier;
}
