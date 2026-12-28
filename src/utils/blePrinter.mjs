// Finds and prints to a Bluetooth Low Energy printer from the browser (no pairing needed).
// Web Bluetooth only exposes services listed here; these are the usual printer ones.
const SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];
const CHUNK = 180;
let printer = null; // remembered until the page is reloaded

export const canUseBle = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export function forgetBlePrinter() {
  printer?.gatt.disconnect();
  printer = null;
}

// Call directly from a click: the device chooser needs a user gesture.
export async function getBlePrinter() {
  if (!printer) printer = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: SERVICES });
  return printer;
}

async function findWriter(server) {
  for (const service of await server.getPrimaryServices()) {
    const characteristics = await service.getCharacteristics();
    const found = characteristics.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (found) return found;
  }
  return null;
}

export async function sendOverBle(device, bytes) {
  try {
    const server = await device.gatt.connect();
    const target = await findWriter(server);
    if (!target) throw new Error('Connected, but no print channel was found on this device.');
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const part = bytes.slice(i, i + CHUNK);
      if (target.properties.write) await target.writeValueWithResponse(part);
      else {
        await target.writeValueWithoutResponse(part);
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 500)); // let the last bytes arrive
  } catch (error) {
    printer = null; // choose again next time
    throw error;
  } finally {
    if (device.gatt.connected) device.gatt.disconnect();
  }
}
