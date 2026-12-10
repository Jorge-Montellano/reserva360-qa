const { test, expect } = require('@playwright/test');

const appUrl = 'http://localhost:3000';

test.beforeEach(async ({ page }) => {
  await page.goto(appUrl);
  await expect(page.getByText('Servicios operativos', { exact: true })).toBeVisible();
});

function roomCard(page, roomName) {
  return page.getByRole('article').filter({
    has: page.getByRole('heading', { name: roomName, exact: true })
  });
}

async function submitBooking(page, customerName, roomId) {
  await page.getByRole('textbox', { name: 'Nombre del huésped' }).fill(customerName);
  await page.getByRole('combobox').selectOption(roomId);
  await page.getByRole('spinbutton', { name: 'Noches' }).fill('2');
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();
}

test('UI-01: muestra las habitaciones disponibles', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Habitaciones disponibles' })).toBeVisible();
  await expect(roomCard(page, 'Suite Andina').getByText('Disponible', { exact: true })).toBeVisible();
  await expect(roomCard(page, 'Habitación Ejecutiva').getByText('Disponible', { exact: true })).toBeVisible();
});

test('UI-02: una habitación ocupada no aparece en el selector', async ({ page }) => {
  const roomSelect = page.getByRole('combobox');

  await expect(roomCard(page, 'Habitación Familiar').getByText('No disponible', { exact: true })).toBeVisible();
  await expect(roomSelect).toBeVisible();
  await expect(roomSelect.locator('option[value="R103"]')).toHaveCount(0);
});

test('UI-03: una reserva válida recibe confirmación', async ({ page }) => {
  await submitBooking(page, 'Ana Pérez', 'R101');

  await expect(page.getByRole('status')).toHaveText(/^Reserva B\d+ confirmada correctamente\.$/);
});

test('UI-04: el formulario marca el nombre del huésped como obligatorio', async ({ page }) => {
  const guestName = page.getByRole('textbox', { name: 'Nombre del huésped' });

  await page.getByRole('combobox').selectOption('R102');
  await page.getByRole('button', { name: 'Confirmar reserva' }).click();

  await expect(guestName).toBeFocused();
  const missingName = await guestName.evaluate((input) => input.validity.valueMissing);
  expect(missingName).toBe(true);
  const validationMessage = await guestName.evaluate((input) => input.validationMessage);
  expect(validationMessage).toMatch(/\S/);
  await expect(page.getByRole('status')).toBeEmpty();
});

test('UI-05: la reserva aparece en el listado y la habitación deja de ofrecerse', async ({ page }) => {
  await submitBooking(page, 'Lucía Torres', 'R102');

  const bookingRow = page.locator('#booking-list .booking-row').filter({ hasText: 'Lucía Torres' });
  await expect(bookingRow).toHaveText(/Lucía Torres · R102 · 2 noches · CONFIRMED/);
  await expect(roomCard(page, 'Habitación Ejecutiva').getByText('No disponible', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox').locator('option[value="R102"]')).toHaveCount(0);
});
