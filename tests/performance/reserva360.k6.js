import http from 'k6/http';
import execution from 'k6/execution';
import { check, sleep } from 'k6';

const baseUrl = 'http://localhost:3000';
const profileName = __ENV.PROFILE || 'smoke';

// Cada par indica la duración de la etapa y su número objetivo de VUs.
const profiles = {
  load: {
    stages: [['1m', 20], ['4m', 20], ['1m', 0]],
    bookingAt: '2m'
  },
  stress: {
    stages: [['1m', 20], ['2m', 20], ['1m', 40], ['2m', 40], ['1m', 60], ['1m', 60], ['1m', 0]],
    bookingAt: '7m15s'
  },
  spike: {
    stages: [['30s', 5], ['30s', 5], ['5s', 40], ['55s', 40], ['5s', 5], ['50s', 5], ['5s', 0]],
    bookingAt: '1m15s'
  }
};

function chooseScenarios() {
  if (profileName === 'smoke') {
    return {
      smoke: {
        executor: 'constant-vus',
        exec: 'smokeFlow',
        vus: 1,
        duration: __ENV.SMOKE_DURATION || '1m',
        gracefulStop: '5s'
      }
    };
  }

  if (!Object.hasOwn(profiles, profileName)) {
    throw new Error('PROFILE debe ser smoke, load, stress o spike.');
  }

  const profile = profiles[profileName];
  return {
    queries: {
      executor: 'ramping-vus',
      exec: 'queryRooms',
      startVUs: 0,
      stages: profile.stages.map(([duration, target]) => ({ duration, target })),
      gracefulRampDown: '5s',
      gracefulStop: '5s'
    },
    booking_probe: {
      executor: 'shared-iterations',
      exec: 'reserveRoom',
      startTime: profile.bookingAt,
      vus: 1,
      iterations: 1,
      maxDuration: '10s',
      gracefulStop: '0s'
    }
  };
}

export const options = {
  scenarios: chooseScenarios(),
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{flow:query}': ['p(95)<800'],
    'http_req_duration{flow:booking}': ['p(95)<1500'],
    'http_reqs{flow:booking}': ['count==1'],
    checks: ['rate==1']
  }
};

function readJson(response) {
  try {
    return response.json();
  } catch (_) {
    return null;
  }
}

export function queryRooms() {
  const params = { tags: { flow: 'query' }, timeout: '5s' };
  const list = http.get(`${baseUrl}/api/inventory/rooms`, params);
  const rooms = readJson(list);
  check(list, {
    'listado responde HTTP 200': (response) => response.status === 200,
    'listado incluye R101': () => Array.isArray(rooms?.data) && rooms.data.some((room) => room.id === 'R101')
  });

  const availability = http.get(`${baseUrl}/api/inventory/rooms/R102/availability`, params);
  const room = readJson(availability);
  check(availability, {
    'disponibilidad responde HTTP 200': (response) => response.status === 200,
    'disponibilidad de R102 es booleana': () => room?.roomId === 'R102' && typeof room.available === 'boolean'
  });
  sleep(1);
}

export function reserveRoom() {
  const request = { customerName: 'Prueba k6', roomId: 'R101', nights: 2 };
  const response = http.post(`${baseUrl}/api/bookings/bookings`, JSON.stringify(request), {
    headers: { 'Content-Type': 'application/json' },
    tags: { flow: 'booking' },
    timeout: '5s'
  });
  const booking = readJson(response)?.data;
  check(response, {
    'reserva responde HTTP 201': (result) => result.status === 201,
    'reserva de R101 queda confirmada': () => booking?.roomId === request.roomId && booking.status === 'CONFIRMED'
  });
}

export function smokeFlow() {
  if (execution.vu.iterationInScenario === 0) {
    reserveRoom();
  }
  queryRooms();
}
