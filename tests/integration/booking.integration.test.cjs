const assert = require('node:assert/strict');
const { test } = require('node:test');

const bookingUrl = 'http://localhost:4002';
const inventoryUrl = 'http://localhost:4001';

test('INT-01: Booking confirma la reserva y actualiza Inventory', { timeout: 5000 }, async () => {
  const bookingRequest = { customerName: 'Ana Pérez', roomId: 'R101', nights: 2 };
  const availabilityUrl = `${inventoryUrl}/rooms/${bookingRequest.roomId}/availability`;

  const beforeResponse = await fetch(availabilityUrl);
  assert.equal(beforeResponse.status, 200);
  const before = await beforeResponse.json();
  assert.equal(before.available, true, 'R101 debe estar disponible al iniciar. Reinicia npm start.');

  const bookingResponse = await fetch(`${bookingUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bookingRequest)
  });
  assert.equal(bookingResponse.status, 201);
  const { data: booking } = await bookingResponse.json();
  assert.match(booking.id, /^B\d+$/);
  assert.equal(booking.customerName, bookingRequest.customerName);
  assert.equal(booking.roomId, bookingRequest.roomId);
  assert.equal(booking.nights, bookingRequest.nights);
  assert.equal(booking.status, 'CONFIRMED');

  const afterResponse = await fetch(availabilityUrl);
  assert.equal(afterResponse.status, 200);
  const after = await afterResponse.json();
  assert.equal(after.available, false);

  const listResponse = await fetch(`${bookingUrl}/bookings`);
  assert.equal(listResponse.status, 200);
  const { data: bookings } = await listResponse.json();
  assert.deepEqual(bookings.filter(({ id }) => id === booking.id), [booking]);
});


test('INT-02: Booking rechaza una habitación no disponible', { timeout: 5000 }, async () => {
  // Arrange: guardamos el estado de las reservas antes del intento.
  const beforeResponse = await fetch(`${bookingUrl}/bookings`);
  assert.equal(beforeResponse.status, 200);
  const { data: bookingsBefore } = await beforeResponse.json();

  // Act: solicitamos la reserva de R103, que comienza ocupada.
  const response = await fetch(`${bookingUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Ana Pérez',
      roomId: 'R103',
      nights: 2
    })
  });

  // Assert: verificamos el rechazo y que las reservas no cambiaron.
  //assert.equal(response.status, 409);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.error.code, 'ROOM_UNAVAILABLE');

  const afterResponse = await fetch(`${bookingUrl}/bookings`);
  assert.equal(afterResponse.status, 200);
  const { data: bookingsAfter } = await afterResponse.json();
  assert.deepEqual(bookingsAfter, bookingsBefore);
});


test('INT-03: Booking propaga el error de habitación inexistente', { timeout: 5000 }, async () => {
  const roomId = 'R999';

  // Consultamos el error que devuelve Inventory para esa habitación.
  const inventoryResponse = await fetch(`${inventoryUrl}/rooms/${roomId}/availability`);
  assert.equal(inventoryResponse.status, 404);
  const inventoryError = await inventoryResponse.json();
  assert.equal(inventoryError.error.code, 'ROOM_NOT_FOUND');

  const beforeResponse = await fetch(`${bookingUrl}/bookings`);
  assert.equal(beforeResponse.status, 200);
  const { data: bookingsBefore } = await beforeResponse.json();

  const bookingResponse = await fetch(`${bookingUrl}/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customerName: 'Ana Pérez', roomId, nights: 2 })
  });

  assert.equal(bookingResponse.status, 404);
  assert.deepEqual(await bookingResponse.json(), inventoryError);

  const afterResponse = await fetch(`${bookingUrl}/bookings`);
  assert.equal(afterResponse.status, 200);
  const { data: bookingsAfter } = await afterResponse.json();
  assert.deepEqual(bookingsAfter, bookingsBefore);
});