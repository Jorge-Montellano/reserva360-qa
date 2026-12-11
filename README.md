# Reserva360 — Proyecto final de QA Automation

**Autor:** Jorge Montellano Grimaldo

Reserva360 es una aplicación web académica para consultar habitaciones disponibles y registrar reservas. Este proyecto incorpora una estrategia de calidad basada en riesgos, pruebas automatizadas de integración, contrato, UI y rendimiento, además de un pipeline CI/CD ejecutado en GitHub Actions.

## Arquitectura

| Componente | Dirección | Responsabilidad |
|---|---|---|
| Frontend y Gateway | http://localhost:3000 | Interfaz web y enrutamiento de solicitudes. |
| Inventory API | http://localhost:4001 | Habitaciones, disponibilidad y apartado de habitaciones. |
| Booking API | http://localhost:4002 | Validación y registro de reservas mediante la colaboración con Inventory. |

El navegador envía la solicitud de reserva por el gateway. Booking verifica los datos, consulta Inventory y solicita apartar la habitación. Cuando recibe la confirmación de Inventory, registra la reserva.

### Datos iniciales

| Habitación | Estado inicial |
|---|---|
| R101 — Suite Andina | Disponible |
| R102 — Habitación Ejecutiva | Disponible |
| R103 — Habitación Familiar | No disponible |

## Requisitos e instalación

- Node.js 20 o superior y npm.
- Playwright con Chromium para las pruebas UI.
- [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) instalado como ejecutable del sistema para las pruebas de rendimiento.

Clonar el repositorio e instalar las dependencias exactas de `package-lock.json`.

```cmd
git clone https://github.com/Jorge-Montellano/reserva360-qa.git
cd reserva360-qa
npm ci
npx playwright install chromium
```

En Windows, k6 se puede instalar ejecutando `winget install k6 --source winget`. Abrir una nueva terminal y comprobar la instalación con `k6 version`.

## Iniciar la aplicación

Desde la raíz del proyecto, ejecutar:

```cmd
npm start
```

Abrir [Reserva360](http://localhost:3000). El comando inicia gateway, Inventory y Booking. Para detenerlos, usar Ctrl+C.

**Restablecimiento de los datos:** antes de ejecutar cada suite de integración, contrato, UI o perfil k6, reiniciar la aplicación en la primera terminal. Los datos se guardan en memoria y las pruebas exitosas de reserva consumen una habitación.

## Ejecutar las suites

Mantener la aplicación corriendo en la primera terminal y ejecutar los comandos desde una segunda terminal, en la raíz del proyecto.

### Integración

```cmd
node --test tests/integration/booking.integration.test.cjs tests/integration/booking-failure.integration.test.cjs
```

Cinco casos comprueban reserva exitosa, habitación ocupada, habitación inexistente, validación de datos y fallo de Inventory.

### Contratos

```cmd
node --test tests/contract/inventory.contract.test.cjs
```

Cinco casos verifican los métodos HTTP, rutas, códigos, campos y estructuras de las interfaces que Booking consume de Inventory.

### Interfaz de usuario

```cmd
npx playwright test tests/ui/reservations.spec.cjs --workers=1
```

Cinco escenarios verifican la carga inicial, selección de habitaciones, confirmación de reservas, validación del formulario y actualización de la interfaz.

### Rendimiento

```cmd
k6 run -e PROFILE=smoke tests/performance/reserva360.k6.js
k6 run -e PROFILE=load tests/performance/reserva360.k6.js
k6 run -e PROFILE=stress tests/performance/reserva360.k6.js
k6 run -e PROFILE=spike tests/performance/reserva360.k6.js
```

Ejecutar un comando por corrida y reiniciar la aplicación entre perfiles. Smoke mantiene 1 usuario virtual durante 1 minuto. Load dura 6 minutos y aumenta hasta 20 usuarios de consulta. Stress dura 9 minutos y llega a 60. Spike dura 3 minutos y presenta un pico de 40 usuarios de consulta. Cada corrida mide una reserva real de control y las consultas correspondientes a su carga.

## Resultados y documentación

| Suite | Resultado local observado en Windows |
|---|---|
| Integración | 5/5 aprobadas |
| Contrato | 5/5 aprobadas |
| UI | 5/5 aprobadas |
| k6 | 4/4 perfiles aprobados, con 0 % de errores HTTP y 100 % de checks en cada corrida |

- [Test Strategy (Word)](docs/Test_Strategy_Reserva360.docx), con arquitectura, matriz de ocho riesgos, alcance, enfoque de pruebas, ambientes, datos, criterios y Quality Gates.
- [Informe de rendimiento](docs/reporte-rendimiento.md), con todas las métricas de las cuatro corridas locales y análisis técnico.

## Pipeline CI/CD

El workflow [quality.yml](.github/workflows/quality.yml) se ejecuta en pull requests hacia `main`, en pushes a `main` y bajo demanda. Instala las dependencias con `npm ci`, valida JavaScript y ejecuta integración, contrato, UI y el Smoke de k6 en jobs independientes. Cada suite publica sus resultados como artifacts.

El Quality Gate final exige que todas las suites obligatorias terminen correctamente. En el Smoke se verifica el 100 % de checks, menos del 1 % de errores HTTP, p95 de consultas inferior a 800 ms, latencia de la reserva de control inferior a 1.500 ms y exactamente una solicitud de reserva. La regla `set -euo pipefail` permite conservar las salidas con `tee` y mantener los códigos de error de las pruebas.

| Evidencia real en GitHub Actions | Resultado |
|---|---|
| [Ejecución aprobada en main](https://github.com/Jorge-Montellano/reserva360-qa/actions/runs/48689632196) | Cuatro suites y Quality Gate aprobados. 4 artifacts. Duración total 1 min 24 s. |
| [Ejecución del PR de demostración](https://github.com/Jorge-Montellano/reserva360-qa/actions/runs/48692859682) | Una aserción intencionalmente incorrecta en INT-02 provoca el fallo de integración y el rechazo del Quality Gate. |

La rama de demostración del fallo contiene un cambio temporal a la aserción esperada y permite reproducir la evidencia de rechazo mediante el Pull Request.

## Endpoints principales

### Inventory API (4001)

| Método | Ruta | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/rooms` | Listado de habitaciones |
| GET | `/rooms/:id` | Detalle de habitación, 404 si no existe |
| GET | `/rooms/:id/availability` | Disponibilidad |
| POST | `/rooms/:id/reserve` | Apartado de habitación, 409 si no está disponible |

### Booking API (4002)

| Método | Ruta | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/bookings` | Listado de reservas |
| POST | `/bookings` | Valida datos, consulta Inventory y registra una reserva |

Ejemplo de solicitud a Booking API:

```json
{
  "customerName": "Ana Pérez",
  "roomId": "R101",
  "nights": 2
}
```

Una reserva exitosa devuelve HTTP 201 con estado `CONFIRMED`. Los errores esperados incluyen 400 (`VALIDATION_ERROR`), 404 (`ROOM_NOT_FOUND`), 409 (`ROOM_UNAVAILABLE`) y 503 (`INVENTORY_SERVICE_UNAVAILABLE`).

### Gateway (3000)

El gateway expone `/api/health` y enruta las solicitudes del navegador a Inventory mediante `/api/inventory/rooms` y a Booking mediante `/api/bookings/bookings`. Las rutas de Inventory también permiten consultar y reservar habitaciones por identificador.
