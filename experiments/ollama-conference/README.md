# Experimento: conferencia Qwen con Ollama

Prototipo temporal e independiente de la app Expo. Usa una instancia de `qwen3-vl:2b` para representar tres personajes en llamadas secuenciales y calcula la decisión por mayoría/confianza en JavaScript.

## Ejecutar

Ollama debe estar activo y el modelo instalado:

```bash
ollama serve
ollama pull qwen3-vl:2b
```

En otra terminal:

```bash
cd experiments/ollama-conference
npm install
npm start
```

Abre <http://127.0.0.1:4174>.

Para conectar Expo Go desde otro dispositivo en la misma red:

```bash
npm run start:lan
```

En Snack Hub abre `Control Panel > AI Engine Wizard`, selecciona `LAN AI Wrapper` y escribe `http://IP_LOCAL_DE_TU_MAC:4174`. También puedes guardar esta dirección desde Network Neighborhood. El puerto separado evita colisiones con la app web en `4173`. No expongas este puerto directamente a Internet: el proxy permite solicitar inferencias a tu Ollama local.

Para obtener la IP Wi-Fi del host en macOS:

```bash
ipconfig getifaddr en0
```

En Windows ejecuta `ipconfig` y usa la dirección IPv4 del adaptador Wi-Fi. El teléfono y el host deben estar en la misma red y el firewall debe permitir conexiones entrantes de Node al puerto `4174`. Puedes comprobar el servicio desde `http://IP_LOCAL_DEL_HOST:4174/api/health` o con el botón `Probar conexión` del asistente.

Variables opcionales:

```bash
OLLAMA_MODEL=qwen3-vl:2b OLLAMA_URL=http://127.0.0.1:11434 PORT=4174 npm start
```

El wrapper desactiva el modo de razonamiento de Ollama por defecto. Para elegir otro modelo explícitamente y mantenerlo desactivado:

```bash
npm run start:qwen9b
```

El navegador sólo habla con el servidor local de este experimento. El servidor reenvía las llamadas a Ollama, evitando depender de la configuración CORS de Ollama.
