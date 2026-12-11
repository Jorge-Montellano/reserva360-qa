# Informe de pruebas de rendimiento de Reserva360

## Objetivo y ambiente

Se evaluó la respuesta de Reserva360 con carga mínima, carga sostenida, incrementos por escalones y un aumento repentino de usuarios. Las cuatro ejecuciones se realizaron en el mismo equipo Windows, con k6 y la aplicación Node.js corriendo localmente. Las solicitudes entraron por el gateway en `http://localhost:3000`.

Antes de cada ejecución se reiniciaron los servicios para restablecer el inventario en memoria. Cada iteración consulta el listado de habitaciones y la disponibilidad de R102, y espera un segundo. En cada perfil se crea una reserva real de R101. Las solicitudes se identifican con las etiquetas `flow:query` y `flow:booking` para medir ambas operaciones por separado.

## Escenarios

| Perfil | Duración prevista | Carga de consultas | Reserva de control |
|---|---:|---|---|
| Smoke | 1 min | 1 usuario virtual constante | Al inicio, con el mismo usuario virtual |
| Load | 6 min | Rampa hasta 20 usuarios virtuales, meseta de 4 min y descenso | A los 2 min |
| Stress | 9 min | Aumentos por escalones hasta 20, 40 y 60 usuarios virtuales, seguidos de descenso | A los 7 min 15 s |
| Spike | 3 min | Subida de 5 a 40 usuarios virtuales en 5 s, 55 s a 40 y regreso a carga baja | Tras 1 min 15 s |

Durante Load, Stress y Spike, la reserva de control se ejecuta con un usuario virtual adicional. Esto explica que k6 muestre hasta 21, 61 y 41 usuarios virtuales asignados, respectivamente.

## Umbrales de aceptación

| Métrica o expresión en k6 | Umbral | Resultado |
|---|---|---|
| `http_req_failed` | Menos del 1 % de solicitudes fallidas | Cumplido en las cuatro ejecuciones |
| `http_req_duration{flow:query}` | p95 de consultas inferior a 800 ms | Cumplido en las cuatro ejecuciones |
| `http_req_duration{flow:booking}` | p95 de reservas inferior a 1.500 ms | Cumplido con una reserva medida por ejecución |
| `http_reqs{flow:booking}` | Exactamente una solicitud de reserva | Cumplido en las cuatro ejecuciones |
| `checks` | 100 % de verificaciones exitosas | Cumplido en las cuatro ejecuciones |

## Resultados medidos en Windows

| Perfil | `http_reqs` | Solicitudes/s | `http_req_failed` | `checks` aprobados | `http_req_duration` p95 global | p95 de consultas | Latencia de la reserva |
|---|---:|---:|---:|---:|---:|---:|---:|
| Smoke | 121 | 1,99 | 0 % | 242/242 | 7,94 ms | 7,62 ms | 205,86 ms |
| Load | 11.937 | 33,10 | 0 % | 23.874/23.874 | 5,64 ms | 5,64 ms | 146,51 ms |
| Stress | 35.731 | 66,10 | 0 % | 71.462/71.462 | 5,46 ms | 5,46 ms | 153,16 ms |
| Spike | 5.797 | 32,12 | 0 % | 11.594/11.594 | 6,33 ms | 6,33 ms | 324,76 ms |

La latencia de reserva se informa como una medición individual. Aunque k6 la muestra en su columna de p95, con una sola observación el valor equivale al tiempo de esa solicitud. Los checks comprueban los estados HTTP, el contenido del listado, el dato de disponibilidad y la confirmación de R101.

## Análisis de cuellos de botella y recomendaciones

- **Carga sostenida y estrés.** De Load a Stress, el rendimiento promedio subió de 33,10 a 66,10 solicitudes/s, con 0 % de errores y p95 de consultas por debajo de 6 ms en ambas corridas. En los niveles evaluados, las métricas globales no muestran una saturación clara de las consultas. El rendimiento promedio incluye las rampas y la espera de un segundo por iteración.
- **Aumento repentino.** Spike alcanzó 40 usuarios de consulta, completó 2.899 iteraciones sin interrupciones y obtuvo un p95 de consultas de 6,33 ms. La reserva tardó 324,76 ms, el mayor valor observado para esa operación. Conviene repetir la medición en condiciones equivalentes y aumentar la muestra de reservas antes de atribuir la diferencia al pico. Los resultados agregados no indican cuánto tardó la latencia en estabilizarse tras reducir la carga.
- **Localización de una posible saturación.** Para identificar el componente responsable, registrar durante cada etapa las solicitudes/s, p95, CPU y memoria, y correlacionar las duraciones del gateway, Booking e Inventory. Repetir cada perfil bajo las mismas condiciones permite distinguir una variación puntual de un patrón reproducible.
- **Pruebas con más reservas.** Usar un inventario de prueba con más habitaciones o restablecimientos controlados. Esto permitiría medir concurrencia de escrituras con varias reservas exitosas. Los resultados actuales corresponden a un laboratorio con datos en memoria y a una carga principalmente de consultas.

## Reproducción

El script está en [tests/performance/reserva360.k6.js](../tests/performance/reserva360.k6.js). Ejecutar `npm start` en una terminal. En otra, desde la raíz del proyecto, usar uno de los siguientes comandos por corrida. Reiniciar la aplicación antes de cada perfil para recuperar R101 y R102.

```cmd
k6 run -e PROFILE=smoke tests\performance\reserva360.k6.js
k6 run -e PROFILE=load tests\performance\reserva360.k6.js
k6 run -e PROFILE=stress tests\performance\reserva360.k6.js
k6 run -e PROFILE=spike tests\performance\reserva360.k6.js
```
