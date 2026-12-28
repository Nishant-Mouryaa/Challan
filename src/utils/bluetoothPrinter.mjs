// Sends bytes to a paired Bluetooth (classic SPP) printer using Web Serial.
const CHUNK = 512; // the MLP 360 has a small (1.5K) input buffer
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const canPrintDirect = () => typeof navigator !== 'undefined' && 'serial' in navigator;

// Call directly from a click: the printer chooser needs a user gesture.
export async function getPrinterPort() {
  const [known] = await navigator.serial.getPorts();
  return known || navigator.serial.requestPort();
}

export async function forgetPrinter() {
  const ports = await navigator.serial.getPorts();
  await Promise.all(ports.map((port) => port.forget?.()));
}

export async function sendToPrinter(port, bytes) {
  try {
    await port.open({ baudRate: 9600 }); // required by the API, ignored over Bluetooth
  } catch {
    throw new Error('Could not connect. Check the printer is on, paired and not in use by another app.');
  }
  const writer = port.writable.getWriter();
  try {
    for (let i = 0; i < bytes.length; i += CHUNK) {
      await writer.write(bytes.slice(i, i + CHUNK));
      await pause(20);
    }
    await writer.close(); // waits for queued data to be sent
  } finally {
    writer.releaseLock();
    await port.close();
  }
}
