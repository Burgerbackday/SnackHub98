import { SoundPressable } from '../components/sound-pressable';
import { useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ConferenceApp } from './conference';
import { MusicApp as WinampApp } from './music';
import { WindowsMediaPlayerApp } from './windows-media-player';
import { MediaVisualizersApp } from './media-visualizers';
import { SoundRecorderApp } from './sound-recorder';
import { VidCapApp } from './vidcap';
import { SonyHandycamApp } from './sony-handycam';
import { BrowserApp } from './browser';
import { MiniGptApp } from './mini-gpt';
import { TerminalApp } from './terminal';
import { FileManagerApp } from './file-manager';
import { WordPadApp } from './wordpad';
import { NotepadApp } from './notepad';
import { PdfReaderApp } from './pdf-reader';
import { MiniCodexApp } from './mini-codex';
import { WebStudioApp } from './web-studio';
import { VisualBasicApp } from './visual-basic';
import { VbRuntimeApp } from './vb-runtime';
import { TaskManagerApp } from './task-manager';
import { NetworkNeighborhoodApp } from './network-neighborhood';
import { ControlPanelApp } from './control-panel';
import { SystemVersionApp } from './system-version';
import { CalculatorApp } from './calculator';
import { SpreadsheetApp } from './spreadsheet';
import { OcrDataWizardApp } from './ocr-data-wizard';
import { ScanDiskApp } from './scandisk';
import { SolitaireApp } from './solitaire';
import { MinesweeperApp } from './minesweeper';
import { DiskDefragmenterApp } from './disk-defragmenter';
import { AwakeningBootApp, AwakeningTerminalApp, BurningOneApp } from './burning-one';
import { FindApp } from './find';
import GasWizardApp from './gas-wizard-launcher';
import { IOS_KEYBOARD_ACCESSORY_ID } from '../lib/keyboard';
import { ProxyTextInput } from '../lib/keyboard-proxy';
import type { PowerState } from 'expo-battery';
import type { AiEngineMode } from '../lib/network-config';

export type AppId = 'conference' | 'gas-wizard' | 'files' | 'files2' | 'files3' | 'find' | 'network' | 'browser' | 'mini-gpt' | 'mini-codex' | 'web-studio' | 'ocr-data' | 'visual-basic' | 'vb-runtime' | 'task-manager' | 'terminal' | 'burning-one' | 'awakening-boot-a' | 'awakening-boot-b' | 'awakening' | 'music' | 'winamp' | 'visualizers' | 'sound-recorder' | 'vidcap' | 'sony-handycam' | 'notepad' | 'notes' | 'spreadsheet' | 'pdf' | 'timer' | 'calculator' | 'counter' | 'converter' | 'settings' | 'system-version' | 'helper' | 'paint' | 'character-map' | 'imaging' | 'address-book' | 'outlook-express' | 'dial-up-networking' | 'backup' | 'scandisk' | 'disk-defragmenter' | 'cd-player' | 'solitaire' | 'freecell' | 'minesweeper' | 'hearts';
export type AppLanguage = 'es' | 'en';
export type ManagedTask = { id: AppId; title: string; minimized: boolean; active: boolean; maximized: boolean; order: number };
export type AppRenderContext = {
  powerState: PowerState;
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
  virtualMouse: boolean;
  setVirtualMouse: (enabled: boolean) => void;
  moveVirtualMouse: (dx: number, dy: number) => void;
  clickVirtualMouse: () => void;
  keyboardProxy: boolean;
  setKeyboardProxy: (enabled: boolean) => void;
  screenSaverEnabled: boolean;
  setScreenSaverEnabled: (enabled: boolean) => void;
  simulatedLoginEnabled: boolean;
  setSimulatedLoginEnabled: (enabled: boolean) => void;
  experimentalTextEngine: boolean;
  setExperimentalTextEngine: (enabled: boolean) => void;
  aiEngineMode: AiEngineMode;
  setAiEngineMode: (mode: AiEngineMode) => void;
  lanEndpoint: string;
  setLanEndpoint: (endpoint: string) => void;
  startScreenSaver: () => void;
  openApp: (id: AppId) => void;
  tasks: ManagedTask[];
  activateTask: (id: AppId) => void;
  minimizeTask: (id: AppId) => void;
  endTask: (id: AppId) => void;
  endAllTasks: () => void;
};

export type HubApp = {
  id: AppId;
  title: string;
  shortTitle: string;
  icon: string;
  description: string;
  help: string;
  desktop?: boolean;
  startMenu?: boolean;
  render: (context: AppRenderContext) => ReactNode;
};

function Button({ label, onPress, primary }: { label: string; onPress: () => void; primary?: boolean }) {
  return <SoundPressable onPress={onPress} style={[styles.button, primary && styles.primary]}><Text style={[styles.buttonText, primary && styles.primaryText]}>{label}</Text></SoundPressable>;
}

function Notes({ language }: { language: AppLanguage }) {
  const [text, setText] = useState(language === 'es' ? 'Ideas rápidas:\n• Lista de compras\n• Próxima tarea' : 'Quick ideas:\n• Shopping list\n• Next task');
  return <View style={styles.page}><Text style={styles.eyebrow}>{language === 'es' ? 'NOTAS RÁPIDAS' : 'QUICK NOTES'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={text} onChangeText={setText} placeholder={language === 'es' ? 'Escribe algo…' : 'Write something…'} placeholderTextColor="#697386" style={[styles.input, styles.notes]} /><Text style={styles.muted}>{language === 'es' ? `${text.length} caracteres · guardado durante esta sesión` : `${text.length} characters · saved for this session`}</Text></View>;
}

function Counter({ language }: { language: AppLanguage }) {
  const [value, setValue] = useState(0);
  return <View style={[styles.page, styles.center]}><Text style={styles.eyebrow}>{language === 'es' ? 'CONTADOR' : 'COUNTER'}</Text><Text style={styles.bigNumber}>{value}</Text><View style={styles.row}><Button label="− 1" onPress={() => setValue((n) => n - 1)} /><Button label={language === 'es' ? 'Reiniciar' : 'Reset'} onPress={() => setValue(0)} /><Button label="+ 1" primary onPress={() => setValue((n) => n + 1)} /></View></View>;
}

function Timer({ language }: { language: AppLanguage }) {
  const [seconds, setSeconds] = useState(300);
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const rest = (seconds % 60).toString().padStart(2, '0');
  return <View style={[styles.page, styles.center]}><Text style={styles.eyebrow}>{language === 'es' ? 'TEMPORIZADOR MANUAL' : 'MANUAL TIMER'}</Text><Text style={styles.timer}>{minutes}:{rest}</Text><Text style={styles.muted}>{language === 'es' ? 'Base lista para conectar un reloj en una siguiente iteración.' : 'Ready to connect a running clock in a future iteration.'}</Text><View style={styles.row}><Button label="− 1 min" onPress={() => setSeconds((n) => Math.max(0, n - 60))} /><Button label="5 min" onPress={() => setSeconds(300)} /><Button label="+ 1 min" primary onPress={() => setSeconds((n) => n + 60)} /></View></View>;
}

function Converter({ language }: { language: AppLanguage }) {
  const [value, setValue] = useState('1');
  const km = Number(value.replace(',', '.'));
  const miles = useMemo(() => Number.isFinite(km) ? (km * 0.621371).toFixed(2) : '—', [km]);
  return <View style={styles.page}><Text style={styles.eyebrow}>{language === 'es' ? 'CONVERSOR' : 'CONVERTER'}</Text><Text style={styles.label}>{language === 'es' ? 'Kilómetros' : 'Kilometers'}</Text><ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} keyboardType="decimal-pad" value={value} onChangeText={setValue} style={styles.input} /><View style={styles.result}><Text style={styles.resultLabel}>{language === 'es' ? 'MILLAS' : 'MILES'}</Text><Text style={styles.resultValue}>{miles}</Text></View></View>;
}

function ClassicProgramPlaceholder({ language, name }: { language: AppLanguage; name: string }) {
  return <View style={[styles.page, styles.classicPlaceholder]}><Text style={styles.classicPlaceholderTitle}>{name}</Text><View style={styles.classicRule} /><Text style={styles.classicPlaceholderText}>{language === 'es' ? 'Este componente clásico ya está registrado en el menú Inicio. Su ventana funcional se añadirá en una actualización posterior.' : 'This classic component is now registered in the Start menu. Its functional window will be added in a later update.'}</Text><View style={styles.classicStatus}><Text style={styles.classicStatusText}>{language === 'es' ? 'Componente no instalado' : 'Component not installed'}</Text></View></View>;
}

export const hubApps: HubApp[] = [
  { id: 'conference', title: 'Decision Council', shortTitle: 'Council', icon: 'COUNCIL', description: 'Conferencia local de tres agentes.', help: 'Tres agentes comparan una decisión desde sus propios roles.', render: ({ language, experimentalTextEngine, aiEngineMode, lanEndpoint }) => <ConferenceApp language={language} experimentalTextEngine={experimentalTextEngine} aiEngineMode={aiEngineMode} lanEndpoint={lanEndpoint} /> },
  { id: 'gas-wizard', title: 'HUB Gas & Trip Wizard', shortTitle: 'Gas Wizard', icon: 'GAS', description: 'Vehículos, combustible, viajes y telemetría.', help: 'Gestiona vehículos, recargas, viajes, navegación, historial y reportes en ventanas independientes.', render: () => <GasWizardApp /> },
  { id: 'files', title: 'Explorando - C:\\', shortTitle: 'Mi PC', icon: 'DIR', description: 'Administra la unidad virtual C:.', help: 'Explora, crea, importa, edita y comparte archivos guardados por Panes98 Plus!.', render: ({ language, openApp, tasks }) => <FileManagerApp language={language} openApp={openApp} instanceId="files" tasks={tasks} /> },
  { id: 'files2', desktop: false, title: 'Explorando - C:\\', shortTitle: 'Mi PC (2)', icon: 'DIR', description: 'Segunda ventana independiente de Mi PC.', help: 'Explora otra ubicación del disco virtual al mismo tiempo.', render: ({ language, openApp, tasks }) => <FileManagerApp language={language} openApp={openApp} instanceId="files2" tasks={tasks} /> },
  { id: 'files3', desktop: false, title: 'Explorando - C:\\', shortTitle: 'Mi PC (3)', icon: 'DIR', description: 'Tercera ventana independiente de Mi PC.', help: 'Abre una tercera vista del disco virtual C:.', render: ({ language, openApp, tasks }) => <FileManagerApp language={language} openApp={openApp} instanceId="files3" tasks={tasks} /> },
  { id: 'find', title: 'Buscar: Todos los archivos', shortTitle: 'Buscar', icon: 'FIND', description: 'Encuentra archivos y carpetas en C:.', help: 'Escribe todo o parte de un nombre y abre el resultado con su aplicación asociada.', render: ({ language, openApp }) => <FindApp language={language} openApp={openApp} /> },
  { id: 'network', title: 'Entorno de red', shortTitle: 'Red local', icon: 'NET', description: 'Explora computadoras y servicios LAN.', help: 'Comprueba el wrapper, Ollama y Metro en la Mac; abre recursos locales o establece el endpoint LAN.', render: ({ language, openApp }) => <NetworkNeighborhoodApp language={language} openApp={openApp} /> },
  { id: 'browser', title: 'Microsoft Internet Explorer', shortTitle: 'Internet Explorer', icon: 'e', description: 'Explora páginas de Internet.', help: 'Escribe una dirección o una búsqueda y usa los controles para navegar.', render: ({ language, openApp }) => <BrowserApp language={language} openApp={openApp} /> },
  { id: 'mini-gpt', title: 'Mini GPT', shortTitle: 'Mini GPT', icon: 'GPT', description: 'Asistente local con Qwen Vision.', help: 'Conversa con Qwen3-VL o envía una referencia visual a Mini Web Studio.', render: ({ language, openApp, endTask, experimentalTextEngine, aiEngineMode, lanEndpoint }) => <MiniGptApp language={language} openApp={openApp} endTask={endTask} experimentalTextEngine={experimentalTextEngine} aiEngineMode={aiEngineMode} lanEndpoint={lanEndpoint} /> },
  { id: 'mini-codex', title: 'Mini Codex C IDE', shortTitle: 'Mini Codex', icon: 'IDE', description: 'Editor C experimental asistido por Qwen.', help: 'Pide un cambio, revisa la propuesta, aplícala y ejecuta el programa en MS-DOS.', render: ({ language, openApp, experimentalTextEngine, aiEngineMode }) => <MiniCodexApp language={language} openApp={openApp} experimentalTextEngine={experimentalTextEngine} aiEngineMode={aiEngineMode} /> },
  { id: 'web-studio', title: 'Mini Web Studio', shortTitle: 'Web Studio', icon: 'WEB', description: 'Crea HTML, CSS y JavaScript con Qwen.', help: 'Recibe referencias visuales de Mini GPT, genera un proyecto y ejecútalo en una vista web aislada.', render: ({ language, experimentalTextEngine, aiEngineMode }) => <WebStudioApp language={language} experimentalTextEngine={experimentalTextEngine} aiEngineMode={aiEngineMode} /> },
  { id: 'ocr-data', title: 'OCR Data Wizard', shortTitle: 'OCR Data', icon: 'OCR', description: 'Extrae datos estructurados con Qwen.', help: 'Convierte imágenes, PDF y documentos en tablas editables y expórtalas como CSV o JSON.', render: ({ language, experimentalTextEngine, aiEngineMode, openApp }) => <OcrDataWizardApp language={language} experimentalTextEngine={experimentalTextEngine} aiEngineMode={aiEngineMode} openApp={openApp} /> },
  { id: 'visual-basic', title: 'Microsoft Visual Basic 98', shortTitle: 'Visual Basic', icon: 'VB', description: 'Diseñador visual de miniaplicaciones.', help: 'Coloca controles en un formulario, modifica sus propiedades y expórtalo como HTML, CSS y JavaScript a Web Studio.', render: ({ language, openApp }) => <VisualBasicApp language={language} openApp={openApp} /> },
  { id: 'vb-runtime', desktop: false, startMenu: true, title: 'VB Applications', shortTitle: 'VB Applications', icon: 'VBAPP', description: 'Ejecuta miniaplicaciones Visual Basic instaladas.', help: 'Abre y elimina paquetes .vbapp. Todos se ejecutan dentro de un sandbox sin acceso al sistema de iOS.', render: ({ language }) => <VbRuntimeApp language={language} /> },
  { id: 'task-manager', title: 'Administrador de tareas', shortTitle: 'Tareas', icon: 'TASK', description: 'Controla ventanas y el motor local.', help: 'Cambia, minimiza o finaliza ventanas; detén generaciones y libera Qwen de memoria.', render: (context) => <TaskManagerApp {...context} /> },
  { id: 'terminal', title: 'Símbolo del sistema', shortTitle: 'MS-DOS', icon: 'C:\\', description: 'Consola DOS con Mini GPT.', help: 'Escribe HELP para ver comandos o CHATGPT para conversar desde la terminal.', render: ({ language, experimentalTextEngine, openApp }) => <TerminalApp language={language} experimentalTextEngine={experimentalTextEngine} openApp={openApp} /> },
  { id: 'burning-one', desktop: false, title: 'The Burning One', shortTitle: 'The Burning One', icon: 'ERR', description: '', help: '', render: ({ language, openApp, endTask }) => <BurningOneApp language={language} openApp={openApp} endTask={endTask} /> },
  { id: 'awakening-boot-a', desktop: false, title: 'C:\\WINDOWS\\TEMP\\WAKE.EXE', shortTitle: 'WAKE.EXE', icon: 'C:\\', description: '', help: '', render: () => <AwakeningBootApp phase={1} /> },
  { id: 'awakening-boot-b', desktop: false, title: 'C:\\WINDOWS\\TEMP\\ASH.EXE', shortTitle: 'ASH.EXE', icon: 'C:\\', description: '', help: '', render: () => <AwakeningBootApp phase={2} /> },
  { id: 'awakening', desktop: false, title: 'The Awakening - AWAKE.EXE', shortTitle: 'The Awakening', icon: 'C:\\', description: '', help: '', render: ({ language }) => <AwakeningTerminalApp language={language} /> },
  { id: 'music', title: 'Reproductor de Windows Media', shortTitle: 'Música', icon: 'WMP', description: 'Reproduce archivos de audio locales.', help: 'Selecciona pistas desde Mi PC y contrólalas en Windows Media Player.', render: ({ language, openApp }) => <WindowsMediaPlayerApp language={language} openApp={openApp} /> },
  { id: 'winamp', title: 'Winamp', shortTitle: 'Winamp', icon: 'WINAMP', description: 'Reproductor Winamp Classic 2.91.', help: 'Arrastra y acopla el reproductor, ecualizador y playlist. Abre pistas desde Mi PC.', render: ({ language, openApp, activateTask, endTask, minimizeTask, tasks }) => <WinampApp language={language} openApp={openApp} activeTask={Boolean(tasks.find((task) => task.id === 'winamp')?.active)} hidden={Boolean(tasks.find((task) => task.id === 'winamp')?.minimized)} onActivate={() => activateTask('winamp')} onClose={() => endTask('winamp')} onMinimize={() => minimizeTask('winamp')} /> },
  { id: 'visualizers', desktop: false, startMenu: true, title: 'Visualizadores multimedia', shortTitle: 'Visualizadores', icon: 'VIS', description: 'Demo técnica de visualizadores clásicos.', help: 'Prueba los visualizadores con una señal sintética. Pausa la demo para reducir el consumo.', render: ({ language }) => <MediaVisualizersApp language={language} /> },
  { id: 'sound-recorder', title: 'Sonido - Grabadora de sonidos', shortTitle: 'Grabadora', icon: 'MIC', description: 'Graba y reproduce sonidos del micrófono.', help: 'Pulsa el botón rojo para grabar; la forma de onda se conserva y se anima durante la reproducción.', render: ({ language }) => <SoundRecorderApp language={language} /> },
  { id: 'vidcap', desktop: false, startMenu: true, title: 'VidCap', shortTitle: 'VidCap32', icon: 'CAMERA', description: 'Captura fotografías y video dentro de una ventana clásica.', help: 'Alterna entre las cámaras posterior y frontal. Las fotografías y videos se guardan en C:\\My Documents\\VidCap, no en Fotos de iOS.', render: ({ language, openApp }) => <VidCapApp language={language} openApp={openApp} /> },
  { id: 'sony-handycam', desktop: false, startMenu: true, title: 'Sony Handycam', shortTitle: 'Handycam', icon: 'CAMERA', description: 'Videocámara estilo Handycam con efecto VHS y marcas de agua.', help: 'Graba video 4:3 con fecha, hora e indicador REC. Los archivos se guardan en C:\\My Documents\\Sony Handycam.', render: ({ language }) => <SonyHandycamApp language={language} /> },
  { id: 'notepad', title: 'Bloc de notas', shortTitle: 'Bloc de notas', icon: 'TXT', description: 'Editor de texto sencillo y persistente.', help: 'Abre y guarda archivos de texto reales en C:\\My Documents, con ajuste de línea y exportación al sistema.', render: ({ language }) => <NotepadApp language={language} /> },
  { id: 'notes', title: 'WordPad', shortTitle: 'WordPad', icon: 'DOC', description: 'Editor de documentos DOCX.', help: 'Escribe, aplica formato básico y guarda documentos DOCX reales en C:\\My Documents.', render: ({ language }) => <WordPadApp language={language} /> },
  { id: 'spreadsheet', title: 'Microsoft Excel', shortTitle: 'Excel', icon: 'XLS', description: 'Hoja de cálculo compacta compatible con XLSX.', help: 'Edita una cuadrícula A1:J20, usa fórmulas básicas y guarda libros XLSX en el disco virtual.', render: ({ language }) => <SpreadsheetApp language={language} /> },
  { id: 'pdf', title: 'Lector de PDF', shortTitle: 'Lector PDF', icon: 'PDF', description: 'Lee documentos PDF con zoom nítido.', help: 'Abre un PDF y usa los botones o el gesto de pellizco para ampliar el documento.', render: ({ language }) => <PdfReaderApp language={language} /> },
  { id: 'timer', title: 'Temporizador', shortTitle: 'Timer', icon: 'CLOCK', description: 'Prepara un intervalo de tiempo.', help: 'Ajusta el intervalo con los botones.', render: ({ language }) => <Timer language={language} /> },
  { id: 'calculator', title: 'Calculadora', shortTitle: 'Calculadora', icon: 'CALC', description: 'Calculadora estándar de Windows.', help: 'Realiza operaciones aritméticas, porcentajes, raíces y cálculos con memoria.', render: ({ language }) => <CalculatorApp language={language} /> },
  { id: 'counter', title: 'Contador', shortTitle: 'Contador', icon: 'COUNT', description: 'Cuenta objetos, rondas o hábitos.', help: 'Suma, resta o reinicia el contador.', render: ({ language }) => <Counter language={language} /> },
  { id: 'converter', title: 'Conversor km a mi', shortTitle: 'Conversor', icon: 'CONVERT', description: 'Convierte kilómetros a millas.', help: 'Escribe kilómetros para obtener millas.', render: ({ language }) => <Converter language={language} /> },
  { id: 'settings', title: 'Panel de control', shortTitle: 'Panel de control', icon: 'CFG', description: 'Personaliza el sistema y sus dispositivos.', help: 'Abre un applet para ajustar idioma, pantalla, teclado, ratón virtual, red y propiedades del sistema.', render: (context) => <ControlPanelApp {...context} /> },
  { id: 'system-version', desktop: false, startMenu: true, title: 'System Version', shortTitle: 'System Version', icon: 'VER', description: 'Identidad, edición y estado del host LAN.', help: 'Muestra la edición Panes98 Plus!, el entorno local y la disponibilidad del motor compartido.', render: ({ language, openApp }) => <SystemVersionApp language={language} openApp={openApp} /> },
  { id: 'paint', desktop: false, startMenu: true, title: 'Microsoft Paint', shortTitle: 'Paint', icon: 'PAINT', description: 'Editor gráfico clásico.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Microsoft Paint" /> },
  { id: 'character-map', desktop: false, startMenu: true, title: 'Character Map', shortTitle: 'Character Map', icon: 'CHARMAP', description: 'Tabla de caracteres y símbolos.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Character Map" /> },
  { id: 'imaging', desktop: false, startMenu: true, title: 'Imaging for Windows', shortTitle: 'Imaging', icon: 'IMAGING', description: 'Visor y editor de imágenes clásico.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Imaging for Windows" /> },
  { id: 'address-book', desktop: false, startMenu: true, title: 'Address Book', shortTitle: 'Address Book', icon: 'ADDRESS', description: 'Libreta de contactos clásica.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Address Book" /> },
  { id: 'outlook-express', desktop: false, startMenu: true, title: 'Outlook Express', shortTitle: 'Outlook Express', icon: 'MAIL', description: 'Cliente clásico de correo.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Outlook Express" /> },
  { id: 'dial-up-networking', desktop: false, startMenu: true, title: 'Dial-Up Networking', shortTitle: 'Dial-Up Networking', icon: 'DIALUP', description: 'Conexiones telefónicas de red.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Dial-Up Networking" /> },
  { id: 'backup', desktop: false, startMenu: true, title: 'Microsoft Backup', shortTitle: 'Backup', icon: 'BACKUP', description: 'Asistente clásico de copias de seguridad.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Microsoft Backup" /> },
  { id: 'scandisk', desktop: false, startMenu: true, title: 'ScanDisk', shortTitle: 'ScanDisk', icon: 'SCANDISK', description: 'Comprueba el disco virtual y ubicaciones externas.', help: 'Analiza C: o una carpeta de una unidad externa autorizada por iOS y muestra archivos, carpetas, tamaño accesible y errores.', render: ({ language, endTask }) => <ScanDiskApp language={language} onClose={() => endTask('scandisk')} /> },
  { id: 'disk-defragmenter', desktop: false, startMenu: true, title: 'Defragmenting Drive C', shortTitle: 'Disk Defragmenter', icon: 'DEFRAG', description: 'Desfragmentador visual de discos.', help: 'Supervisa el mapa de clústeres mientras se reorganizan los archivos en bloques continuos.', render: ({ language, endTask }) => <DiskDefragmenterApp language={language} onClose={() => endTask('disk-defragmenter')} /> },
  { id: 'cd-player', desktop: false, startMenu: true, title: 'CD Player', shortTitle: 'CD Player', icon: 'CD', description: 'Reproductor clásico de discos compactos.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="CD Player" /> },
  { id: 'solitaire', desktop: false, startMenu: true, title: 'Solitaire', shortTitle: 'Solitaire', icon: 'SOL', description: 'Juego clásico de cartas Klondike.', help: 'Alterna colores en orden descendente y completa las cuatro bases desde el As hasta el Rey.', render: ({ language, endTask }) => <SolitaireApp language={language} onClose={() => endTask('solitaire')} /> },
  { id: 'freecell', desktop: false, startMenu: true, title: 'FreeCell', shortTitle: 'FreeCell', icon: 'FREECELL', description: 'Juego clásico de cartas.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="FreeCell" /> },
  { id: 'minesweeper', desktop: false, startMenu: true, title: 'Minesweeper', shortTitle: 'Minesweeper', icon: 'MINE', description: 'Juego clásico de lógica. Revela celdas sin explotar minas.', help: 'Haz clic para revelar celdas. Mantén pulsado para colocar una bandera. Haz clic en un número revelado para hacer un acorde si las banderas coinciden. Elige la dificultad en el menú Juego.', render: ({ language, endTask }) => <MinesweeperApp language={language} onClose={() => endTask('minesweeper')} /> },
  { id: 'hearts', desktop: false, startMenu: true, title: 'Hearts', shortTitle: 'Hearts', icon: 'HEARTS', description: 'Juego clásico de cartas.', help: 'Componente clásico reservado para una implementación posterior.', render: ({ language }) => <ClassicProgramPlaceholder language={language} name="Hearts" /> },
];

const styles = StyleSheet.create({
  page: { flex: 1, padding: 12, gap: 8, backgroundColor: '#c0c0c0' },
  pageScroll: { flex: 1, backgroundColor: '#c0c0c0' },
  settingsPage: { flexGrow: 1, padding: 12, paddingBottom: 36, gap: 12, backgroundColor: '#c0c0c0' },
  center: { alignItems: 'center', justifyContent: 'center' },
  eyebrow: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 12 },
  label: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 12, marginTop: 6 },
  input: { minHeight: 38, padding: 6, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#fff', color: '#111', fontFamily: 'MSW98UI', fontSize: 12 },
  notes: { flex: 1, minHeight: 150, textAlignVertical: 'top' },
  muted: { color: '#555', fontFamily: 'MSW98UI', fontSize: 11, textAlign: 'center' },
  bigNumber: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 74, fontVariant: ['tabular-nums'] },
  timer: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 58, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 },
  button: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 12, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#404040', borderBottomColor: '#404040', backgroundColor: '#c0c0c0' },
  primary: { backgroundColor: '#c0c0c0' },
  buttonText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12 },
  primaryText: { color: '#111', fontFamily: 'MSW98UIBold' },
  classicPlaceholder: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 26 }, classicPlaceholderTitle: { color: '#000080', fontFamily: 'MSW98UIBold', fontSize: 20, textAlign: 'center' }, classicRule: { width: '100%', height: 2, marginVertical: 14, borderTopWidth: 1, borderTopColor: '#808080', borderBottomWidth: 1, borderBottomColor: '#fff' }, classicPlaceholderText: { maxWidth: 430, color: '#111', fontFamily: 'MSW98UI', fontSize: 11, lineHeight: 16, textAlign: 'center' }, classicStatus: { marginTop: 18, paddingHorizontal: 14, paddingVertical: 7, backgroundColor: '#c0c0c0', borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#202020', borderBottomColor: '#202020' }, classicStatusText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  result: { padding: 16, marginTop: 8, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#444', borderLeftColor: '#444', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#000080' },
  resultLabel: { color: '#c7c7ff', fontFamily: 'MSW98UIBold', fontSize: 13, letterSpacing: 1.5 },
  resultValue: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 42 },
  group: { padding: 10, marginTop: 7, borderWidth: 1, borderColor: '#808080', gap: 7 },
  groupLegend: { alignSelf: 'flex-start', marginTop: -18, paddingHorizontal: 4, backgroundColor: '#c0c0c0', color: '#111', fontFamily: 'MSW98UI', fontSize: 12 },
  option: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 7 },
  radio: { color: '#111', fontFamily: 'MSW98UI', fontSize: 15 },
  optionText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 12 },
  settingLine: { color: '#222', fontFamily: 'MSW98UI', fontSize: 12 },
  trackpad: { minHeight: 82, alignItems: 'center', justifyContent: 'center', gap: 5, borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#606060', borderLeftColor: '#606060', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff', backgroundColor: '#a8a8a8' },
  trackpadLabel: { color: '#555', fontFamily: 'MSW98UIBold', fontSize: 14, letterSpacing: 2 }, trackpadHint: { color: '#444', fontFamily: 'MSW98UI', fontSize: 10 },
});
