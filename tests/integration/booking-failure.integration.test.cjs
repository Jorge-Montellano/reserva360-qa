const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { createServer } = require('node:http');
const path = require('node:path');
const { after, before, test } = require('node:test');

const bookingPort = 4402;
const bookingUrl = `http://127.0.0.1:${bookingPort}`;
const inventoryRequests = [];
const inventory = createServer((request) => {
  inventoryRequests.push({ method: request.method, url: request.url });
  // Simula que Inventory pierde la conexión antes de responder.
  request.socket.destroy();
});

let booking;
let bookingClosed;

before(async () => {
  inventory.listen(0, '127.0.0.1');
  await once(inventory, 'listening');

  booking = spawn(process.execPath, [path.join(__dirname, '../../src/booking.js')], {
    env: {
      ...process.env,
      BOOKING_PORT: String(bookingPort),
      INVENTORY_URL: `http://127.0.0.1:${inventory.address().port}`
    },
    stdio: ['ignore', 'pipe', 'inherit']
  });
  bookingClosed = once(booking, 'close');
  const [startup] = await once(booking.stdout, 'data', { signal: AbortSignal.timeout(5000) });
  assert.match(startup.toString(), /Booking API listening on 4402/);
});

after(async () => {
  if (booking) {
    booking.kill();
    await bookingClosed;
  }
  if (inventory.listening) {
    inventory.close();
    await once(inventory, 'close');
  }
});

async function submitBooking(nights) {
  return fetch(`${bookingUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Ana Pérez', roomId: 'R101', nights }),
    signal: AbortSignal.timeout(5000)
  });
}

async function assertNoBookings() {
  const response = await fetch(`${bookingUrl}/bookings`, { signal: AbortSignal.timeout(5000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { data: [] });
}

test('INT-04: Booking rechaza datos inválidos sin consultar Inventory', async () => {
  const requestCount = inventoryRequests.length;
  const response = await submitBooking(0);

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'VALIDATION_ERROR');
  assert.equal(inventoryRequests.length, requestCount);
  await assertNoBookings();
});

test('INT-05: Booking controla el fallo de Inventory sin confirmar la reserva', async () => {
  const requestCount = inventoryRequests.length;
  const response = await submitBooking(2);

  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'INVENTORY_SERVICE_UNAVAILABLE');
  assert.deepEqual(inventoryRequests[requestCount], {
    method: 'GET',
    url: '/rooms/R101/availability'
  });
  await assertNoBookings();
});
