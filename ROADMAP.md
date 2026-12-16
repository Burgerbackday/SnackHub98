# Snack Hub 98 — Roadmap

## Fase actual

El proyecto está en la fase 3 de 4: integración, consistencia entre aplicaciones y validación. La base del escritorio, el sistema de archivos virtual y las principales aplicaciones ya funcionan. Quedan pruebas integrales, ampliaciones de Mini Visual Basic e integraciones que requieren hardware físico.

## Mini Web Studio — proyecto autocontenido y supervisión

Estado: **implementado; pendiente de validación táctil en dispositivo físico**.

- Cada proyecto se guarda dentro de una carpeta con nombre propio y contiene `index.html`, `styles.css`, `script.js`, `webproject.json` y `assets/`.
- El `index.html` exportado enlaza realmente los archivos CSS y JavaScript, por lo que el ZIP puede descomprimirse y ejecutarse fuera de Snack Hub.
- El menú File incluye New, Save, Save As, Import Assets y Export Project.
- El supervisor compacta el contexto antes de cada generación y puede iniciar una conversación nueva manualmente.
- Si la puntuación cae de forma marcada o permanece baja durante varios ciclos, se descarta la conversación de supervisión y se solicita una revisión nueva sin borrar el proyecto generado.
- Las reglas deterministas son prohibiciones de seguridad y calidad; no obligan a crear navegación, formularios, secciones, animaciones o interacciones no solicitadas.

## Task Manager — telemetría real del dispositivo

Estado: **primera entrega implementada; pendiente de validación en dispositivo físico**.

### Primera entrega: datos en vivo

- Porcentaje real de batería.
- Estado de alimentación: desconectado, cargando o carga completa.
- Estado de bajo consumo.
- Estado térmico oficial de iOS: nominal, fair, serious o critical.
- Modelo del dispositivo, versión de iOS/iPadOS y arquitectura disponible.
- Memoria física total y tiempo desde el último reinicio.
- Capacidad y espacio disponible del almacenamiento accesible para la aplicación.
- Memoria aproximada utilizada por el proceso de Snack Hub, cuando la API nativa lo permita de forma estable.
- Actualización mediante eventos para batería, alimentación, bajo consumo y estado térmico.

Implementado en Task Manager: batería, fuente de alimentación, modo de bajo consumo, estado térmico nativo de iOS, modelo, sistema, arquitectura, procesadores activos, RAM física total, uptime y almacenamiento. Las lecturas se refrescan periódicamente y la vista completa es desplazable en ventanas pequeñas.

### Presentación

- Nueva pestaña `Performance` en Task Manager, conservando el aspecto de Windows 98.
- Indicadores separados para batería, memoria, almacenamiento y temperatura.
- La temperatura se mostrará como **estado térmico**, nunca como grados inventados.
- Aviso cuando el estado sea `serious` o `critical` y recomendación de pausar inferencias LLM.
- Distinción visible entre información del dispositivo y métricas exclusivas de Snack Hub.

### Segunda entrega: historial y diagnósticos

- Historial corto en memoria de batería, estado térmico y consumo aproximado durante inferencias.
- Marcas de inicio y fin para generaciones de Mini GPT, Conference, OCR, Explorer Copilot y Web Studio.
- Resumen de MetricKit para CPU, memoria máxima, energía, red y escrituras a disco cuando iOS entregue el reporte.
- MetricKit se tratará como información histórica —normalmente del periodo anterior— y no como un monitor instantáneo.

### Límites de iOS

- iOS no ofrece públicamente la temperatura interna exacta en grados Celsius.
- No se prometerá porcentaje global instantáneo de CPU/GPU para todo el sistema.
- No se mostrará la RAM libre total como si fuera equivalente al Administrador de tareas de macOS.
- El simulador puede no ofrecer batería ni estados térmicos representativos; la validación final debe realizarse en iPhone y iPad físicos.

### Implementación prevista

1. Usar `expo-battery` para nivel, carga y modo de bajo consumo.
2. Usar `expo-device` para modelo, sistema, RAM total, arquitectura y uptime.
3. Crear un módulo Expo nativo pequeño para `ProcessInfo.thermalState`, notificaciones térmicas, memoria del proceso y almacenamiento.
4. Integrarlo en Task Manager mediante un servicio compartido de telemetría.
5. Probar primero con simulador existente y terminar la validación en dispositivo físico.

