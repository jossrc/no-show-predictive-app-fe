# Importación de reservas y retención de clientes · Implementación frontend

Integración con el backend Fastify (`no-show-predictive-app-web`, rama `feature/sprint-03`,
revisión `f2846d8`), consumido solo desde el servidor de Next.js. Todos los ejemplos son
sintéticos.

## 1. Funcionalidades y pantallas

| Ruta                         | Tipo          | Contenido                                                                                                                                                                                                       |
| ---------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/reservation-import`        | Página        | Selección (o arrastre) de un `.csv`/`.xlsx`, validación preliminar, procesamiento explícito, resumen del lote, motivos agrupados, filas rechazadas, reservas aceptadas, plantillas e instrucciones del formato. |
| `/reservation-import/upload` | Route Handler | `POST` multipart: intermediario específico hacia `POST /api/v1/reservation-imports`.                                                                                                                            |
| `/customer-retention`        | Página        | Clientes prioritarios (una fila por reserva), filtros en la URL, paginación por cursor, exportación y registro de la acción de retención.                                                                       |
| `/customer-retention/export` | Route Handler | `GET`: intermediario específico hacia `GET /api/v1/retention/priority-clients/export` (reenvía el CSV en streaming).                                                                                            |
| `/reservations`, `…/[id]`    | Existentes    | Marca discreta «Importada» y dato «Origen» cuando el backend informa `origin`; regreso a la retención conservando filtros.                                                                                      |

Navegación superior con cuatro opciones (Reservas · Optimización · Retención · Importación). En
pantallas menores a `md` ocupa una segunda fila completa; las etiquetas largas se muestran desde
`xl` y el nombre accesible siempre es el completo.

## 2. Organización

```text
src/app/(workspace)/customer-retention/{page,loading,error}.tsx · export/route.ts
src/app/(workspace)/reservation-import/{page,loading,error}.tsx · upload/route.ts
src/features/customer-retention/
  api/        retention.contract.ts · retention.server.ts · retention.actions.ts
  model/      query (URL) · urls (listas blancas) · priority-client-view · labels · errors · diagnostics
  components/ RetentionFilters · PriorityClientsResults · PriorityClientsTable · PriorityClientsStates
              RetentionContactDialog · RetentionStatusBadge · ExportPriorityClientsButton
  validation/ filters-schema.ts
src/features/reservation-import/
  api/        import.contract.ts · reservation-import.server.ts
  model/      import-contract (columnas, plantillas) · limits · import-view · diagnostics
  components/ ReservationImportWorkspace · use-import-upload · ImportFilePicker · ImportOutcomeView
              RejectedRows · AcceptedReservations · LocalPagination · ImportGuide
  validation/ import-file.ts
public/templates/reservation_import_v1_template.{csv,xlsx}   copias exactas (SHA-256 verificado)
```

Reutilizados: `PageHeader`, `RefreshButton`, `Notice`, `ApiErrorNotice`, `EmptyState`,
`SectionCard`, `DescriptionList`, `CursorPagination`, `FilterField`, `OperationalBlock`,
`ResponsiveRecords` (tabla en escritorio, tarjetas en móvil), `RecordDetailLink`,
`OperationalTableSkeleton`, `useOperationalWrite` y `WriteResultMessage`, y los contratos
`scoreSummarySchema` y `experimentalRiskPolicySchema` (mismo `ScoreSummarySchema` del backend).

## 3. Endpoints y contratos

| Método | Endpoint                                                  | Cliente                          | Contrato Zod                                  |
| ------ | --------------------------------------------------------- | -------------------------------- | --------------------------------------------- |
| POST   | `/api/v1/reservation-imports`                             | `fastifyMultipartRequest`        | `importResponseSchema`                        |
| GET    | `/api/v1/retention/priority-clients`                      | `fastifyRequest`                 | `priorityClientListSchema`                    |
| GET    | `/api/v1/retention/priority-clients/export`               | `fastifyDownload`                | cuerpo `text/csv` (errores con el sobre JSON) |
| POST   | `/api/v1/reservations/{reservationId}/retention-contacts` | `fastifyRequest` (Server Action) | `recordRetentionContactResponseSchema`        |

Identificadores BIGINT como cadenas; `clinicId` como entero (como lo devuelve el backend). El
cuerpo del registro es estricto: `{ clientId, modelKey, predictionRunId }` tomados de la fila
(`clientId`, `prediction.modelKey`, `prediction.predictionRunId`); nunca fechas ni autor.

## 4. Transporte HTTP (cambios aditivos)

`src/lib/api/fastify-client.ts` separa el transporte común (`sendToFastify`: configuración,
credencial `x-api-key`, `cache: 'no-store'`, `redirect: 'error'`, timeout) de la interpretación:

- `fastifyRequest` (JSON): comportamiento idéntico al anterior.
- `fastifyMultipartRequest`: envía `FormData` sin fijar `Content-Type` (el boundary lo pone `fetch`).
- `fastifyDownload`: no interpreta el cuerpo exitoso; exige el tipo de contenido esperado (si no,
  `INVALID_RESPONSE`), usa `interpretFailure` para errores JSON y combina el timeout con la
  cancelación del navegador (`AbortSignal.any`).

`ApiError.details` (opcional) conserva por lista blanca y con tipos verificados solo `columns`,
`maxRows` y `existingContact`; el resto de `error.details` se descarta. Presupuestos nuevos en
`API_TIMEOUTS`: `fileImport` 90 s, `fileExport` 120 s (incluye la transferencia), `retentionWrite` 15 s.

## 5. Carga y descarga de archivos

**Importación.** El navegador valida existencia, extensión (`.csv`/`.xlsx`; se rechazan `.xls`,
`.xlsm`, etc.) y tamaño; el contenido lo valida solo el backend. El envío usa `fetch` al Route
Handler, un único envío a la vez, sin reintentos ni progreso ficticio. El Route Handler verifica,
antes de leer el cuerpo, origen (`Origin` obligatorio e idéntico al host loopback, `Sec-Fetch-Site`),
`multipart/form-data` y `Content-Length` ≤ límite + 64 KiB; luego exige exactamente un campo `file`.
El archivo solo vive en memoria durante la solicitud (sin disco, almacenamiento del navegador ni
consola). Límite local: `RESERVATION_IMPORT_MAX_FILE_BYTES` (solo servidor; por defecto 5 MiB,
admite hasta 20 MiB). Debe coincidir con el del backend, que además aplica su límite de filas.
`next.config.ts` fija `experimental.proxyClientMaxBodySize = '21mb'`: `src/proxy.ts` bufferiza el
cuerpo de cada solicitud y, sin ese valor, truncaría archivos de más de 10 MB.

**Resultado.** 201 = lote registrado (no implica filas aceptadas). Se muestran estado, fecha,
conteos del backend (sin recalcular), motivos agrupados (aclarando que una fila puede sumar varios),
filas rechazadas con varios errores por fila (`reservationId`/`field` nulos ⇒ «Sin identificador» /
«Fila completa»), columnas ignoradas y enlaces al detalle de las aceptadas (pestaña nueva: no hay
endpoint para recuperar un lote). Listas grandes con paginación local (25 rechazos / 50 aceptadas).
Errores generales del archivo (422/413/415) muestran el mensaje funcional del backend y, si existen,
las columnas faltantes o repetidas y el máximo de filas. Timeout, red o respuesta no interpretable:
«No pudimos confirmar el resultado del procesamiento», sin asumir rechazos.

**Exportación.** «Exportar CSV» llama a `/customer-retention/export` con los mismos filtros y orden
(`modelKey`, `clinicId`, `retentionStatus`, `sort`, `direction`), sin `limit`, `cursor` ni `prev`.
El Route Handler valida con lista blanca estricta (clave desconocida, repetida o de paginación ⇒ 400)
y reenvía el flujo conservando `Content-Type`, `Content-Disposition` y `x-request-id`; un error del
backend se responde como JSON y el botón lo informa sin descargar nada. Se aclara que el archivo
incluye todas las filas filtradas y que puede diferir de la pantalla (ventana móvil).

## 6. Retención

- Filtros en la URL (`modelKey`, `clinicId`, `retentionStatus`, `sort`, `direction`, `limit`,
  `cursor`/`prev`); predeterminados RF, fecha de la cita, ascendente, 25. Sin filtros de fecha: la
  ventana (`window.*`) la define el backend y se muestra en horario de Lima. Aplicar filtros o
  cambiar de modelo descarta el cursor; `INVALID_CURSOR` ofrece volver a la primera página con los
  filtros vigentes.
- Estados diferenciados: listado, sin registros, sin política experimental vigente
  (`experimentalClassificationUnavailable`), almacén no disponible (`predictiveStoreAvailable=false`
  o `PERSISTENCE_UNAVAILABLE`), validación, comunicación.
- Banda «Alto (exploratorio)» con aviso experimental; nunca se usa `riskLevel` ni se combinan
  modelos. El aviso técnico de la política del backend queda en el diagnóstico.
- Registro: diálogo con cliente, reserva, fecha, sede, modelo, estimación y banda, y la aclaración
  de que el sistema no envía comunicaciones. Cancelar/cerrar no escribe. Una escritura por apertura.
  201/200 (`replayed`) muestran la fecha del servidor y se anuncian también con un aviso (la fila
  puede salir del listado filtrado). Conflictos (`RETENTION_NOT_ELIGIBLE` con sus motivos,
  `PREDICTION_NOT_LATEST`, `RETENTION_CONTACT_ALREADY_RECORDED` con la fecha existente,
  `PREDICTION_RESERVATION_MISMATCH`, `RESERVATION_CLIENT_MISMATCH`, `RESERVATION_NOT_FOUND`) y
  timeouts vuelven a leer la ruta (`refresh()`), nunca repiten el POST.

## 7. Integración con reservas

`reservations/api/contract.ts` agrega `origin` (`SOURCE` | `IMPORT`) e `importBatchId` como
**opcionales**: un backend anterior no los envía y su ausencia se trata como «procedencia no
informada» (no como `SOURCE`). El detalle de una reserva importada aclara que la estimación requiere
evidencia temporal; los motivos de indisponibilidad (`HISTORY_COVERAGE_INCOMPLETE`,
`RESCHEDULED_WITHOUT_ORIGINAL_SNAPSHOT`, `SCHEDULED_SERVICES_NOT_POINT_IN_TIME`) se muestran con el
mensaje del backend en la sección de estimación existente. La importación no solicita predicciones.

## 8. Seguridad

- `FASTIFY_INTERNAL_API_KEY` y `RESERVATION_IMPORT_MAX_FILE_BYTES` solo se leen en el servidor.
- Los Route Handlers no son proxies genéricos: ruta y parámetros fijos, métodos únicos (`GET`/`POST`),
  verificación de host loopback y de origen (`isSameOriginRequest`), además de `src/proxy.ts`.
- La Server Action de registro valida la entrada con Zod; Next.js verifica su origen.
- Restricciones existentes intactas: `live` y `mock` rechazados con `NODE_ENV=production`.

## 9. Modo mock

`src/tests/mocks/fastify/` agrega: importación multipart (`reservation-import-routes.ts` y
`-rules.ts`; un `.xlsx` se procesa como la plantilla), clientes prioritarios con cursor firmado por
contexto (`retention-rules.ts`, `retention-routes.ts`), exportación CSV con el formato del backend
(`retention-export.ts`) y registros de retención (`retention-store.ts`). Las reservas importadas se
guardan en memoria (`mock-reservations.ts`) y aparecen en el listado y el detalle con
`origin = IMPORT`. Escenarios de retención en `fixtures/retention.ts` (citas de los días 1 y 2 siempre
dentro de la ventana; no se agregan al listado de reservas para conservar sus escenarios). Sedes
especiales: `998` sin política vigente, `997` almacén no disponible, `999` sede inexistente, `503`
fuente no disponible. Almacenes restablecibles (`resetRetentionStore`, `resetImportedReservations`).

```sh
FRONTEND_DATA_MODE=mock npm run dev   # http://127.0.0.1:3001/customer-retention · /reservation-import
```

## 10. Pruebas

```sh
npm run test:sprint3   # vitest run reservation-import customer-retention
```

| Archivo                                                     | Cobertura                                                                                           |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `unit/customer-retention/retention-query.test.ts`           | URL, predeterminados, listas blancas, reinicio de cursor, parámetros de exportación, regreso seguro |
| `components/customer-retention/priority-clients.test.tsx`   | filas por reserva, modelo, paginación, `INVALID_CURSOR`, filtros, estados, exportación en la UI     |
| `components/customer-retention/retention-contact.test.tsx`  | cancelar sin escribir, cuerpo exacto, 201/200, sin segunda gestión, conflictos, timeout             |
| `integration/customer-retention/retention-http.test.ts`     | rutas, credencial, contrato, detalles 409 por lista blanca                                          |
| `integration/customer-retention/retention-actions.test.ts`  | validación Zod de la Server Action, `refresh()` sin reintentos                                      |
| `integration/customer-retention/retention-export.test.ts`   | Route Handler: filtros exactos, CSV y cabeceras, errores JSON, origen, modo mock                    |
| `components/reservation-import/reservation-import.test.tsx` | selección y formatos, envío único, resultados completos/parciales/sin filas, errores, plantillas    |
| `components/reservation-import/reservation-origin.test.tsx` | `origin`/`importBatchId` compatibles con respuestas sin procedencia                                 |
| `integration/reservation-import/import-http.test.ts`        | multipart con boundary, rechazos locales, límites y configuración, errores, modo mock unificado     |

Se adaptaron dos aserciones existentes a las cuatro opciones de navegación
(`components/layout.test.tsx` y `e2e/reservations-list.spec.ts`).

## 11. Limitaciones

- No existe historial de lotes: el resumen de una importación solo está disponible en la pantalla.
- El límite local de tamaño no se obtiene del backend (no hay endpoint): debe configurarse igual.
- El mock no interpreta Excel ni replica todas las reglas por fila del backend.
- Next.js 16.4.0 informa una vulnerabilidad conocida al ejecutar `build`/`dev` (existe la rama local
  `chore/next-16.4.5-security`); la actualización queda fuera de este alcance.
