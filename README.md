# Snack Hub

Un escritorio móvil inspirado en HUB/Trip Wizard para reunir pequeñas herramientas útiles.

```bash
npm install
npm start
```

Incluye la estética Windows 98 del proyecto original: escritorio turquesa, ventanas biseladas, barra de tareas, menú Inicio, tipografía pixelada, iconos retro y HUB Helper con su mascota. Las ventanas son movibles, redimensionables, minimizables y maximizables.

Las apps de ejemplo viven en `src/apps/catalog.tsx`; agrega una entrada allí para extender el hub. No contiene lógica, datos ni módulos nativos relacionados con vehículos.

La visión y criterios de viabilidad para la conferencia local de tres modelos/personajes están documentados en [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md).

El prototipo temporal para probar esa conferencia con `smollm2:135m` en Ollama vive en [`experiments/ollama-conference`](./experiments/ollama-conference/README.md) y mantiene sus dependencias separadas de la aplicación Expo.

## Conferencia local en iOS

La conferencia puede ejecutar sus tres opiniones completamente en el dispositivo mediante `llama.rn`. Qwen3-VL 2B funciona como motor estándar y visual; Qwen2.5 3B puede activarse como motor experimental de texto desde Panel de control > Sistema. Ninguno requiere Ollama ni una conexión de red.

Este motor nativo no funciona dentro de la app genérica Expo Go. Usa el development build del proyecto:

```bash
npm install
npx expo prebuild --platform ios
npx expo run:ios
```

También puedes abrir `ios/SnackHub.xcworkspace` en Xcode, seleccionar tu iPhone y configurar tu equipo en **Signing & Capabilities**. Después inicia Metro con `npx expo start --dev-client`. La primera carga del modelo puede tardar y requiere aproximadamente 258 MB adicionales dentro de la aplicación.
