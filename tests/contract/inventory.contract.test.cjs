const assert = require('node:assert/strict');
const { test } = require('node:test');

const inventoryUrl = 'http://localhost:4001';

async function expectJson(method, route, status) {
  const response = await fetch(`${inventoryUrl}${route}`, {
    method,
    signal: AbortSignal.timeout(5000)
  });
  assert.equal(response.status, status, `${method} ${route}`);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json\b/);
  return response.json();
}

function assertError(body, expectedCode) {
  assert.equal(body.error?.code, expectedCode);
  assert.equal(typeof body.error.message, 'string');
  assert.ok(body.error.message.trim().length > 0);
}

test('CON-01: Inventory devuelve el contrato de disponibilidad', async () => {
  const roomId = 'R102';
  const body = await expectJson('GET', `/rooms/${roomId}/availability`, 200);

  assert.equal(body.roomId, roomId);
  assert.equal(typeof body.available, 'boolean');
  assert.equal(typeof body.checkedAt, 'string');
  assert.ok(Number.isFinite(Date.parse(body.checkedAt)), 'checkedAt debe ser una fecha válida');
});

test('CON-02: Consultar una habitación inexistente devuelve 404', async () => {
  const body = await expectJson('GET', '/rooms/R999/availability', 404);

  assertError(body, 'ROOM_NOT_FOUND');
});

test('CON-03: Reservar una habitación ocupada devuelve 409', async () => {
  const body = await expectJson('POST', '/rooms/R103/reserve', 409);

  assertError(body, 'ROOM_UNAVAILABLE');
});

test('CON-04: Reservar una habitación disponible devuelve 200', async () => {
  const roomId = 'R102';
  const availability = await expectJson('GET', `/rooms/${roomId}/availability`, 200);
  assert.equal(availability.available, true, 'R102 debe estar disponible. Reinicia npm start.');

  // Booking envía la solicitud de reserva sin un cuerpo JSON.
  const body = await expectJson('POST', `/rooms/${roomId}/reserve`, 200);

  assert.equal(body.roomId, roomId);
  assert.equal(body.reserved, true);
  assert.equal(body.status, 'HELD');
});

test('CON-05: Reservar una habitación inexistente devuelve 404', async () => {
  const body = await expectJson('POST', '/rooms/R999/reserve', 404);

  assertError(body, 'ROOM_NOT_FOUND');
});
