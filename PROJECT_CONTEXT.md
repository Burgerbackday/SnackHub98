# Snack Hub — contexto del proyecto de conferencia local

## Visión

Snack Hub será un escritorio móvil con estética Windows 98 que incluye pequeñas aplicaciones y una **conferencia local de tres personajes de IA**. Los tres participantes analizan una situación desde roles distintos y producen una decisión conjunta sin enviar la conversación a un servidor.

El objetivo no es simular tres inteligencias independientes cargadas al mismo tiempo. El producto cargará **una sola instancia del modelo** y hará tres inferencias secuenciales, cada una con su propia identidad y memoria. Esto reduce considerablemente memoria, batería y tamaño de la aplicación.

Los motores locales actuales son **Qwen3-VL 2B Q4_K_M** para visión y texto estándar, y **Qwen2.5 3B Instruct Q4_K_M** como opción experimental para texto. El motor experimental permanece desactivado por defecto.

## Regla visual no negociable

- La interfaz nunca debe usar emojis como iconos, controles, flechas, indicadores ni sustitutos gráficos.
- Cada aplicación, acceso del escritorio, opción de Inicio y control que históricamente tuviera un icono debe utilizar el bitmap original de Windows 95/98 correspondiente.
- Los símbolos estructurales que no sean iconos —por ejemplo, el triángulo negro de un submenú— deben dibujarse como geometría de interfaz para impedir que iOS los convierta en emoji.
- Si todavía no se dispone del icono original, se debe descargar e incorporar antes de publicar la función; no se debe dejar un emoji provisional.
- Los nuevos componentes deben respetar las proporciones, paleta, biseles, tipografía y densidad visual de Windows 98.

## Regla obligatoria de desbordamiento y desplazamiento

Cada ventana nueva o modificada debe comprobarse en el tamaño horizontal mínimo soportado de iPhone y también maximizada en iPad. Una ventana no se considera terminada si algún control, resultado o fila no puede alcanzarse mediante toque y desplazamiento.

- La raíz de una ventana adaptable debe usar límites flexibles (`flex: 1` y `minHeight: 0`) para que React Native pueda calcular un viewport desplazable real.
- Cuando el contenido pueda superar la altura disponible, la zona central debe estar dentro de un `ScrollView` acotado y debe mostrar su indicador vertical. Las acciones primarias y la barra inferior deben permanecer visibles fuera de ese scroll siempre que sea posible.
- Se debe preferir un solo scroll por eje. Los `ScrollView` anidados en la misma dirección sólo se permiten con una altura explícita y después de comprobar el gesto en un dispositivo táctil.
- Tablas, cuadrículas y documentos anchos deben tener un viewport explícito y desplazamiento horizontal independiente sin bloquear el desplazamiento vertical de la ventana.
- Antes de cerrar un cambio hay que verificar que se puede llegar al primer elemento, al contenido intermedio y al último control o resultado, tanto con poco contenido como con contenido largo.
- Ninguna altura fija puede ser la única forma de acomodar el contenido de una ventana; los pies fijos deben reservar su propio espacio y la zona central debe encogerse y desplazarse.

## Metas del producto

### G1. Roleplay coherente con contexto mínimo obligatorio

Cada personaje debe conservar:

- nombre y función;
- personalidad y postura;
- objetivos y límites;
- hechos confirmados del escenario;
- decisiones ya aceptadas;
- resumen breve de turnos anteriores;
- última intervención de los otros participantes.

La coherencia no dependerá solamente del historial textual. El wrapper mantendrá un **estado estructurado y autoritativo** que el modelo no podrá modificar libremente.

Ejemplo conceptual:

```ts
type ConferenceState = {
  scenario: string;
  immutableFacts: string[];
  agreedDecisions: string[];
  openQuestions: string[];
  round: number;
};

type Participant = {
  id: string;
  role: string;
  goals: string[];
  constraints: string[];
  privateSummary: string;
};
```

El prompt de cada turno se construirá desde esos campos. Los hechos importantes se repetirán en cada llamada y no se confiará en que un modelo de 135M los recuerde implícitamente.

**Viabilidad:** media para roleplay acotado; baja para improvisación abierta y larga. Un modelo de este tamaño puede sostener una personalidad sencilla, pero tenderá a repetir, contradecir o inventar si recibe demasiadas instrucciones o texto libre.

### G2. Tres conversaciones ligeras que interactúan

Se utilizará una sola sesión del motor:

1. El moderador prepara el estado de la ronda.
2. Se genera la propuesta del participante A.
3. Se genera la propuesta de B incluyendo una versión compacta de A.
4. Se genera la propuesta de C incluyendo versiones compactas de A y B.
5. Un coordinador determinista calcula la decisión.
6. Opcionalmente el modelo redacta una conclusión corta sin cambiar el resultado.

No se mantendrán tres cachés KV completas en memoria. Cada personaje tendrá memoria textual/estructurada separada, pero compartirá los mismos pesos del modelo.

**Viabilidad:** alta en memoria y empaquetado; media en latencia. Tres opiniones representan tres inferencias, por lo que una ronda tardará aproximadamente tres veces lo que tarda una respuesta individual. Las llamadas pueden ser secuenciales para que los personajes reaccionen entre sí o paralelas si sólo deben responder al mismo escenario.

### G3. Decisiones basadas en las tres opiniones

El modelo no será el único juez. Cada participante deberá responder en un formato restringido:

```json
{
  "choice": "A",
  "confidence": 0.72,
  "reason": "texto corto",
  "risk": "texto corto"
}
```

El coordinador en TypeScript validará la respuesta y aplicará una regla conocida:

- mayoría simple para opciones discretas;
- puntuación ponderada cuando los roles tengan pesos distintos;
- empate resuelto mediante una ronda adicional de crítica;
- ausencia de consenso declarada explícitamente si no se alcanza el umbral.

El modelo puede redactar el acta final, pero no cambiar silenciosamente los votos. Esto hace el resultado observable y comprobable.

**Viabilidad:** alta para seleccionar entre alternativas concretas; baja para delegar decisiones críticas, médicas, financieras o de seguridad.

### G4. Integración con el proyecto Expo

La interfaz, el escritorio, las ventanas y el orquestador permanecerán en Expo/React Native.

Hay dos modos de ejecución:

#### Modo prototipo — compatible con Expo Go

El motor vive fuera del teléfono, por ejemplo en un servicio local o remoto HTTP. Expo Go muestra la experiencia y ejecuta el orquestador TypeScript, pero no realiza inferencia nativa local.

Este modo sirve para diseñar personajes, reglas, memoria, UI y métricas antes de comprometerse con un runtime móvil.

#### Modo local — development build de Expo

El motor se integra mediante un Expo Module nativo, por ejemplo `modules/hub-llm`, respaldado por llama.cpp o ExecuTorch. La app continúa siendo un proyecto Expo, pero se instala como un development build propio y deja de abrirse dentro de la aplicación Expo Go.

**Restricción no negociable:** Expo Go no permite agregar un motor nativo personalizado. No es posible combinar inferencia nativa local y la aplicación oficial Expo Go sin modificar/recompilar esa aplicación. El sustituto correcto es un development build, que mantiene Metro, Fast Refresh y el flujo de trabajo de Expo.

## Presupuesto inicial de contexto

Si el modelo dispone de unas 2048 tokens, una llamada debería reservar aproximadamente:

| Sección | Presupuesto |
|---|---:|
| Reglas fijas y formato | 180–250 tokens |
| Identidad del participante | 100–160 |
| Estado y hechos obligatorios | 250–400 |
| Resumen de memoria | 150–250 |
| Opiniones de esta ronda | 200–350 |
| Respuesta | 80–160 |

Meta operativa: mantener el prompt por debajo de 1,400 tokens y dejar margen para la generación. Los historiales completos no deben viajar en cada llamada; se compactan a hechos, decisiones y un resumen limitado.

## Límites intencionales

- Máximo inicial: tres participantes y cinco rondas.
- Respuestas individuales de 40–100 palabras.
- Decisiones entre 2–5 opciones explícitas.
- Sin navegación web autónoma en la primera versión.
- Sin herramientas que produzcan efectos externos en la primera versión.
- La aplicación debe distinguir hechos del escenario, propuestas y ficción de roleplay.
- Si el parser no valida una salida, se reintenta una vez con temperatura baja; después se registra como abstención.

## Criterios de éxito del prototipo

En un conjunto de al menos 30 escenarios:

- cada personaje mantiene su rol en al menos 90% de los turnos;
- ningún personaje contradice hechos inmutables en más de 5% de los turnos;
- al menos 95% de las respuestas cumplen el esquema esperado tras un máximo de un reintento;
- el resultado del coordinador coincide siempre con los votos registrados;
- una ronda completa permanece dentro del objetivo de latencia definido para el dispositivo de referencia;
- la aplicación recupera memoria limpiamente al cerrar la conferencia;
- el modelo funciona sin red en el development build final.

## Riesgos

1. **Capacidad del modelo.** 135M/150M puede no seguir simultáneamente personalidad, hechos, formato y deliberación.
2. **Español.** La calidad depende de cuánto español exista en el entrenamiento o ajuste instruct.
3. **Salida estructurada.** Los modelos pequeños suelen romper JSON; será necesario un parser tolerante o una gramática de generación.
4. **Latencia acumulada.** Una conferencia implica al menos tres generaciones por ronda.
5. **Falsa diversidad.** Tres prompts sobre los mismos pesos no equivalen a tres modelos realmente independientes; los sesgos estarán correlacionados.
6. **Contexto corto.** La continuidad dependerá de resumir bien, no de conservar una transcripción ilimitada.

## Estrategia de validación

Antes de implementar código nativo:

1. Ejecutar el modelo candidato en escritorio o servidor local.
2. Implementar el protocolo de tres participantes en TypeScript.
3. Construir escenarios de prueba en español.
4. Medir coherencia, formato, contradicciones, latencia y longitud.
5. Comparar 135M con un modelo de 360M usando exactamente las mismas pruebas.
6. Integrar el runtime móvil sólo si el modelo cumple los umbrales mínimos.

## Decisión arquitectónica provisional

El proyecto seguirá siendo Expo. Durante la validación seguirá funcionando en Expo Go mediante un motor externo. Para inferencia completamente local se migrará a un development build de Expo con un módulo nativo; no se reescribirá toda la interfaz en Swift.

