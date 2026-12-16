import { SoundPressable } from '../components/sound-pressable';
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  type ImageSourcePropType,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import JSZip from "jszip";
import { compileAndRunC } from "../lib/mini-c";
import { publishTerminalEvent } from "../lib/terminal-events";
import { getMediaOpenMode, getMediaOpenTarget, requestMediaOpen, requestMediaOpenMany, setMediaOpenTarget, type MediaPlayerTarget } from "../lib/media-events";
import { requestSoundRecorderOpen } from "../lib/sound-recorder-events";
import { onWordPadSaved, requestWordPadOpen } from "../lib/wordpad-events";
import { onSpreadsheetSaved, requestSpreadsheetOpen } from "../lib/spreadsheet-events";
import { onNotepadSaved, requestNotepadOpen } from "../lib/notepad-events";
import { onFileManagerNavigate } from "../lib/file-manager-events";
import { requestPdfOpen } from "../lib/pdf-events";
import { IOS_KEYBOARD_ACCESSORY_ID } from "../lib/keyboard";
import { ProxyTextInput } from "../lib/keyboard-proxy";
import { generateExplorerCopilotPlan, type ExplorerCopilotPlan } from "../lib/local-llm";
import { installWinampSkin } from "../lib/winamp-skins";
import type { AppId, AppLanguage, ManagedTask } from "./catalog";

type ViewMode = "icons" | "list" | "details";
type Entry = {
  name: string;
  uri: string;
  kind: "file" | "directory";
  size: number;
  modified: number | null;
  extension: string;
};
type ClipboardState = { entries: Entry[]; operation: "copy" | "cut" } | null;
type DialogState =
  | {
      kind: "name";
      action: "folder" | "file" | "rename";
      title: string;
      value: string;
    }
  | { kind: "properties"; entry: Entry }
  | { kind: "context"; entry: Entry }
  | null;
type OpenFileState = {
  entry: Entry;
  mode: "text" | "image" | "unknown";
  text: string;
} | null;

const root = new Directory(Paths.document, "Win98C");
const recycleBin = new Directory(root, "Recycled");
const recycleIndex = new File(recycleBin, ".recycle-index.json");
const textExtensions = new Set([".txt", ".log", ".ini", ".bat", ".cfg", ".md", ".c", ".h", ".html", ".htm", ".css", ".js", ".json", ".csv"]);
const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp"]);
const mediaExtensions = new Set([".mp3", ".wav", ".m4a", ".aac", ".flac", ".mp4", ".mov", ".m4v", ".webm"]);
const fileIcons = {
  folder: require("../../assets/icons/win98/files/folder.png"),
  document: require("../../assets/icons/win98/files/document.png"),
  image: require("../../assets/icons/win98/files/image.png"),
  archive: require("../../assets/icons/win98/files/archive.png"),
  computer: require("../../assets/icons/win98/files/computer.png"),
  recycleBin: require("../../assets/icons/win98/files/recycle-bin.png"),
  warning: require("../../assets/icons/win98/files/warning.png"),
  pdf: require("../../assets/icons/win98/pdf-reader.png"),
  shortcut: require("../../assets/icons/win98/shortcut.png"),
  spreadsheet: require("../../assets/icons/win98/spreadsheet.png"),
  mp3: require("../../assets/icons/win98/files/mp3.png"),
} satisfies Record<string, ImageSourcePropType>;

function cleanName(value: string) {
  return value.trim().replace(/[\\/:*?"<>|]/g, "_");
}

function humanSize(size: number) {
  if (!size) return "0 bytes";
  if (size < 1024) return `${size} bytes`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

function winPath(directory: Directory) {
  const relative = decodeURIComponent(directory.uri).split("/Win98C/")[1] ?? "";
  return relative
    ? `C:\\${relative.replaceAll("/", "\\").replace(/\\$/, "")}`
    : "C:\\";
}

function makeEntry(item: Directory | File): Entry {
  const directory = item instanceof Directory;
  const info = item.info();
  return {
    name: item.name,
    uri: item.uri,
    kind: directory ? "directory" : "file",
    size: info.size ?? 0,
    modified: info.modificationTime ?? null,
    extension: directory ? "" : (item as File).extension.toLowerCase(),
  };
}

function fileType(entry: Entry, language: AppLanguage) {
  if (entry.kind === "directory")
    return language === "es" ? "Carpeta de archivos" : "File Folder";
  if (textExtensions.has(entry.extension))
    return language === "es" ? "Documento de texto" : "Text Document";
  if (entry.extension === ".docx")
    return language === "es" ? "Documento de WordPad" : "WordPad Document";
  if (entry.extension === ".xlsx" || entry.extension === ".xls")
    return language === "es" ? "Hoja de cálculo de Excel" : "Microsoft Excel Worksheet";
  if (entry.extension === ".pdf")
    return language === "es" ? "Documento PDF" : "PDF Document";
  if (entry.extension === ".wsz")
    return language === "es" ? "Skin de Winamp" : "Winamp Skin";
  if (mediaExtensions.has(entry.extension))
    return language === "es" ? "Archivo multimedia" : "Media File";
  if (imageExtensions.has(entry.extension))
    return language === "es" ? "Imagen" : "Image";
  if (entry.extension === ".lnk")
    return language === "es" ? "Acceso directo" : "Shortcut";
  return entry.extension
    ? `${entry.extension.slice(1).toUpperCase()} File`
    : language === "es"
      ? "Archivo"
      : "File";
}

function EntryIcon({ entry, size = 30 }: { entry: Entry; size?: number }) {
  const source =
    entry.kind === "directory"
      ? fileIcons.folder
      : entry.extension === ".mp3"
        ? fileIcons.mp3
      : imageExtensions.has(entry.extension)
        ? fileIcons.image
        : entry.extension === ".pdf"
          ? fileIcons.pdf
        : entry.extension === ".lnk"
          ? fileIcons.shortcut
        : entry.extension === ".xlsx" || entry.extension === ".xls"
          ? fileIcons.spreadsheet
        : textExtensions.has(entry.extension) || entry.extension === ".docx"
          ? fileIcons.document
          : fileIcons.archive;
  return <Image source={source} resizeMode="contain" style={{ width: size, height: size }} />;
}

function FileIcon({ source, size = 16 }: { source: ImageSourcePropType; size?: number }) {
  return <Image source={source} resizeMode="contain" style={{ width: size, height: size }} />;
}

function PixelArrow({ direction, disabled }: { direction: "left" | "up"; disabled?: boolean }) {
  return <View style={[styles.pixelArrow, direction === "up" && styles.pixelArrowUp, disabled && styles.pixelArrowDisabled]}>
    <View style={styles.pixelArrowHead} />
    <View style={styles.pixelArrowStem} />
  </View>;
}

function RetroButton({
  label,
  icon,
  arrow,
  onPress,
  disabled,
  compact,
}: {
  label: string;
  icon?: ImageSourcePropType;
  arrow?: "left" | "up";
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  return (
    <SoundPressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        compact && styles.buttonCompact,
        (pressed || disabled) && styles.buttonPressed,
      ]}
    >
      <View style={styles.buttonContent}>
        {icon && <FileIcon source={icon} size={16} />}
        {arrow && <PixelArrow direction={arrow} disabled={disabled} />}
        <Text style={[styles.buttonText, disabled && styles.disabledText]}>{label}</Text>
      </View>
    </SoundPressable>
  );
}

export function FileManagerApp({ language, openApp, instanceId = "files", tasks = [] }: { language: AppLanguage; openApp: (id: AppId) => void; instanceId?: "files" | "files2" | "files3"; tasks?: ManagedTask[] }) {
  const t = useCallback(
    (es: string, en: string) => (language === "es" ? es : en),
    [language],
  );
  const [current, setCurrent] = useState(root);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<ViewMode>("details");
  const [treeOpen, setTreeOpen] = useState(true);
  const [menu, setMenu] = useState<"file" | "edit" | "view" | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [openFile, setOpenFile] = useState<OpenFileState>(null);
  const [clipboard, setClipboard] = useState<ClipboardState>(null);
  const [address, setAddress] = useState("C:\\");
  const [error, setError] = useState("");
  const [multiSelect, setMultiSelect] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [copilotStage, setCopilotStage] = useState<"request" | "plan" | "confirm">("request");
  const [copilotPrompt, setCopilotPrompt] = useState("");
  const [copilotPlan, setCopilotPlan] = useState<ExplorerCopilotPlan | null>(null);
  const [copilotBusy, setCopilotBusy] = useState(false);
  const [copilotProgress, setCopilotProgress] = useState(0);
  const [copilotError, setCopilotError] = useState("");
  const [copilotEntries, setCopilotEntries] = useState<Entry[]>([]);
  const [copilotDirectoryUri, setCopilotDirectoryUri] = useState(root.uri);
  const [copilotScopeLabel, setCopilotScopeLabel] = useState("C:\\");

  const refresh = useCallback(() => {
    try {
      if (!root.exists) root.create({ intermediates: true, idempotent: true });
      if (!recycleBin.exists)
        recycleBin.create({ intermediates: true, idempotent: true });
      const docs = new Directory(root, "My Documents");
      if (!docs.exists) docs.create({ intermediates: true, idempotent: true });
      const system = new Directory(root, "Windows", "System");
      if (!system.exists)
        system.create({ intermediates: true, idempotent: true });
      const welcome = new File(root, "welcome.txt");
      if (!welcome.exists) {
        welcome.create();
        welcome.write(
          "Welcome to Snack Hub 98!\n\nThis C: drive belongs to your app. Create folders, import files and explore safely.",
        );
      }
      setEntries(
        current
          .list()
          .filter(
            (item) => (item.uri !== recycleBin.uri || current.uri === root.uri) && item.name !== ".recycle-index.json",
          )
          .map(makeEntry)
          .sort((a, b) =>
            a.kind === b.kind
              ? a.name.localeCompare(b.name)
              : a.kind === "directory"
                ? -1
                : 1,
          ),
      );
      setAddress(winPath(current));
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, [current]);

  useEffect(() => {
    const timer = setTimeout(refresh, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => onWordPadSaved(refresh), [refresh]);
  useEffect(() => onSpreadsheetSaved(refresh), [refresh]);
  useEffect(() => onNotepadSaved(refresh), [refresh]);
  useEffect(() => onFileManagerNavigate((uri) => {
    const destination = new Directory(uri);
    if (destination.exists && destination.uri.startsWith(root.uri)) {
      setCurrent(destination);
      setSelected([]);
      setMenu(null);
    }
  }), []);

  const selectedEntries = useMemo(
    () => entries.filter((entry) => selected.includes(entry.uri)),
    [entries, selected],
  );
  const selectionSize = selectedEntries.reduce(
    (total, entry) => total + entry.size,
    0,
  );

  const openCopilot = () => {
    let scopeDirectory = current;
    let scopeEntries = selectedEntries.length ? selectedEntries : entries;
    if (selectedEntries.length === 1 && selectedEntries[0].kind === "directory") {
      scopeDirectory = new Directory(selectedEntries[0].uri);
      try { scopeEntries = scopeDirectory.list().map(makeEntry).sort((a, b) => a.name.localeCompare(b.name)); }
      catch { scopeEntries = []; }
    }
    setCopilotEntries(scopeEntries);
    setCopilotDirectoryUri(scopeDirectory.uri);
    setCopilotScopeLabel(winPath(scopeDirectory));
    setMenu(null); setCopilotStage("request"); setCopilotPrompt(""); setCopilotPlan(null); setCopilotError(""); setCopilotProgress(0); setCopilotOpen(true);
  };

  const copilotFacts = useMemo(() => {
    const files = copilotEntries.filter((entry) => entry.kind === "file");
    const folders = copilotEntries.length - files.length;
    const bytes = files.reduce((total, entry) => total + entry.size, 0);
    const types = new Map<string, number>();
    files.forEach((entry) => {
      const type = entry.extension || t("sin extensión", "no extension");
      types.set(type, (types.get(type) ?? 0) + 1);
    });
    const typeSummary = [...types.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([type, count]) => `${type}: ${count}`).join(", ");
    return {
      text: t(
        `${files.length} archivo(s), ${folders} carpeta(s), ${humanSize(bytes)} en archivos${typeSummary ? `. Tipos: ${typeSummary}` : ""}.`,
        `${files.length} file(s), ${folders} folder(s), ${humanSize(bytes)} in files${typeSummary ? `. Types: ${typeSummary}` : ""}.`,
      ),
    };
  }, [copilotEntries, t]);

  const buildCopilotInventory = async () => {
    const records: string[] = [];
    let remainingText = 2400;
    for (const entry of copilotEntries.slice(0, 30)) {
      let record = `- name=${JSON.stringify(entry.name)}; kind=${entry.kind}; type=${fileType(entry, language)}; extension=${entry.extension || "none"}; size=${entry.size}; modified=${entry.modified ?? "unknown"}`;
      if (entry.kind === "directory") {
        try {
          const children = new Directory(entry.uri).list();
          const childFiles = children.filter((item) => item instanceof File).length;
          const childFolders = children.length - childFiles;
          record += `; immediate_children=${children.length}; child_files=${childFiles}; child_folders=${childFolders}; child_names=${JSON.stringify(children.slice(0, 12).map((item) => item.name))}`;
        } catch { record += "; immediate_children=unavailable"; }
      }
      if (entry.kind === "file" && entry.size <= 2 * 1024 * 1024) {
        try {
          const bytes = await new File(entry.uri).bytes();
          let hash = 2166136261;
          for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
          record += `; exact_fingerprint=fnv1a-${(hash >>> 0).toString(16).padStart(8, "0")}`;
        } catch { record += "; exact_fingerprint=unavailable"; }
      }
      if (entry.kind === "file" && textExtensions.has(entry.extension) && remainingText > 0) {
        try {
          const sample = (await new File(entry.uri).text()).slice(0, Math.min(700, remainingText));
          remainingText -= sample.length;
          record += `; content_sample=${JSON.stringify(sample)}`;
        } catch { record += "; content_sample=unavailable"; }
      }
      records.push(record);
    }
    if (copilotEntries.length > 30) records.push(`- ${copilotEntries.length - 30} additional items omitted from content analysis`);
    return `SCOPE=${JSON.stringify(copilotScopeLabel)}\nLOCAL_FACTS=${JSON.stringify(copilotFacts.text)}\n${records.join("\n")}`;
  };

  const validLeaf = (value: string) => Boolean(value) && value === cleanName(value) && value !== "." && value !== ".." && !value.includes("/") && !value.includes("\\");
  const analyzeWithCopilot = async () => {
    if (!copilotPrompt.trim() || copilotBusy) return;
    setCopilotBusy(true); setCopilotProgress(0); setCopilotError("");
    try {
      const raw = await generateExplorerCopilotPlan({ request: copilotPrompt, inventory: await buildCopilotInventory(), language, onLoadProgress: setCopilotProgress });
      const selectedNames = new Set(copilotEntries.map((entry) => entry.name));
      const claimedSources = new Set<string>();
      const operations = raw.operations.filter((operation) => {
        if (operation.action === "mkdir") return validLeaf(operation.destination);
        if (!selectedNames.has(operation.source)) return false;
        if (claimedSources.has(operation.source)) return false;
        if (operation.action === "recycle") { claimedSources.add(operation.source); return true; }
        if (!validLeaf(operation.destination)) return false;
        claimedSources.add(operation.source);
        return true;
      });
      const factsNote = `${copilotScopeLabel}: ${copilotFacts.text}`;
      setCopilotPlan({ ...raw, notes: [factsNote, ...raw.notes.filter((note) => note !== factsNote)].slice(0, 7), operations });
      setCopilotStage("plan");
    } catch (reason) { setCopilotError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setCopilotBusy(false); }
  };

  const applyCopilotPlan = async () => {
    if (!copilotPlan || copilotBusy) return;
    setCopilotBusy(true); setCopilotError("");
    try {
      const scopeDirectory = new Directory(copilotDirectoryUri);
      if (!scopeDirectory.exists || !scopeDirectory.uri.startsWith(root.uri)) throw new Error(t("La carpeta analizada ya no existe.", "The analyzed folder no longer exists."));
      const sources = new Map(copilotEntries.map((entry) => [entry.name, entry.kind === "directory" ? new Directory(entry.uri) : new File(entry.uri)]));
      for (const operation of copilotPlan.operations) {
        if (operation.action === "mkdir") {
          const folder = new Directory(scopeDirectory, operation.destination);
          if (!folder.exists) folder.create();
          continue;
        }
        const source = sources.get(operation.source);
        if (!source?.exists) throw new Error(`${operation.source}: ${t("el archivo ya no existe", "the item no longer exists")}`);
        if (operation.action === "rename") {
          const collision = source instanceof Directory ? new Directory(scopeDirectory, operation.destination) : new File(scopeDirectory, operation.destination);
          if (collision.exists) throw new Error(`${operation.destination}: ${t("el nombre ya existe", "the name already exists")}`);
          source.rename(operation.destination); sources.delete(operation.source); continue;
        }
        if (operation.action === "move") {
          const folder = new Directory(scopeDirectory, operation.destination); if (!folder.exists) folder.create();
          const destination = source instanceof Directory ? new Directory(folder, source.name) : new File(folder, source.name);
          if (destination.exists) throw new Error(`${operation.destination}\\${source.name}: ${t("el destino ya existe", "destination already exists")}`);
          await source.move(destination); sources.delete(operation.source); continue;
        }
        const targetName = recycleBin.list().some((item) => item.name === source.name) ? `${Date.now()}_${source.name}` : source.name;
        const destination = source instanceof Directory ? new Directory(recycleBin, targetName) : new File(recycleBin, targetName);
        let records: Record<string, string> = {}; if (recycleIndex.exists) try { records = JSON.parse(await recycleIndex.text()) as Record<string, string>; } catch { records = {}; }
        records[targetName] = source.uri; await source.move(destination); if (!recycleIndex.exists) recycleIndex.create(); recycleIndex.write(JSON.stringify(records)); sources.delete(operation.source);
      }
      setCopilotOpen(false); setSelected([]); refresh();
    } catch (reason) { setCopilotError(reason instanceof Error ? reason.message : String(reason)); setCopilotStage("plan"); }
    finally { setCopilotBusy(false); }
  };

  const navigate = (directory: Directory) => {
    setCurrent(directory);
    setSelected([]);
    setMenu(null);
  };
  const openEntry = async (entry: Entry) => {
    setMenu(null);
    if (entry.kind === "directory") {
      navigate(new Directory(entry.uri));
      return;
    }
    const file = new File(entry.uri);
    try {
      if (entry.extension === ".wsz") {
        await installWinampSkin(entry.uri, entry.name);
        openApp("winamp");
      } else if (entry.extension === ".lnk") {
        const shortcut = JSON.parse(await file.text()) as { target: string; kind: "file" | "directory" };
        const target = shortcut.kind === "directory" ? new Directory(shortcut.target) : new File(shortcut.target);
        if (!target.exists) throw new Error(t("No se encontró el destino del acceso directo.", "The shortcut target could not be found."));
        await openEntry(makeEntry(target));
      } else if (entry.extension === ".docx") {
        openApp("notes");
        setTimeout(() => requestWordPadOpen(entry.uri), 0);
      } else if (entry.extension === ".xlsx" || entry.extension === ".xls") {
        openApp("spreadsheet");
        setTimeout(() => requestSpreadsheetOpen(entry.uri), 0);
      } else if (entry.extension === ".pdf") {
        openApp("pdf");
        setTimeout(() => requestPdfOpen(entry.uri, entry.name), 0);
      } else if (entry.extension === ".wav" || entry.extension === ".m4a") {
        openApp("sound-recorder");
        setTimeout(() => requestSoundRecorderOpen(entry.uri, entry.name), 0);
      } else if (mediaExtensions.has(entry.extension)) {
        const target = getMediaOpenTarget();
        const mode = getMediaOpenMode();
        setMediaOpenTarget(target, mode);
        openApp(target);
        setTimeout(() => requestMediaOpen(entry.uri, entry.name), 0);
      } else if (textExtensions.has(entry.extension)) {
        openApp("notepad");
        setTimeout(() => requestNotepadOpen(entry.uri), 0);
      }
      else if (imageExtensions.has(entry.extension))
        setOpenFile({ entry, mode: "image", text: "" });
      else setOpenFile({ entry, mode: "unknown", text: "" });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const goUp = () => {
    if (current.uri !== root.uri)
      navigate(
        current.parentDirectory.uri.startsWith(root.uri)
          ? current.parentDirectory
          : root,
      );
  };
  const goAddress = () => {
    const relative = address
      .replace(/^C:\\?/i, "")
      .split("\\")
      .filter(Boolean);
    const target = new Directory(root, ...relative);
    if (target.exists && target.uri.startsWith(root.uri)) navigate(target);
    else setError(t("No se encontró la ruta.", "The path could not be found."));
  };

  const commitName = () => {
    if (!dialog || dialog.kind !== "name") return;
    const name = cleanName(dialog.value);
    if (!name) return;
    try {
      if (dialog.action === "folder") new Directory(current, name).create();
      else if (dialog.action === "file") {
        const file = new File(
          current,
          name.includes(".") ? name : `${name}.txt`,
        );
        file.create();
        file.write(file.extension.toLowerCase() === ".c" ? '#include <stdio.h>\n\nint main() {\n    printf("Hello from Mini C!\\n");\n    return 0;\n}\n' : "");
      } else if (selectedEntries[0]) {
        const entry = selectedEntries[0];
        if (entry.kind === "directory") new Directory(entry.uri).rename(name);
        else new File(entry.uri).rename(name);
      }
      setDialog(null);
      setSelected([]);
      refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setDialog(null);
    }
  };

  const importFiles = async () => {
    setMenu(null);
    const result = await DocumentPicker.getDocumentAsync({
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (result.canceled) return;
    try {
      for (const asset of result.assets) {
        const safe = cleanName(asset.name);
        await new File(asset.uri).copy(new File(current, safe), {
          overwrite: true,
        });
      }
      refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const placeInClipboard = (operation: "copy" | "cut", override?: Entry) => {
    const entriesToStore = override && !selected.includes(override.uri) ? [override] : selectedEntries;
    if (entriesToStore.length)
      setClipboard({ entries: entriesToStore.map((entry) => ({ ...entry })), operation });
    setMenu(null);
    setDialog(null);
  };
  const availableDestination = (entry: Entry) => {
    const dot = entry.kind === "file" ? entry.name.lastIndexOf(".") : -1;
    const base = dot > 0 ? entry.name.slice(0, dot) : entry.name;
    const extension = dot > 0 ? entry.name.slice(dot) : "";
    let name = entry.name;
    let index = 2;
    let destination = entry.kind === "directory" ? new Directory(current, name) : new File(current, name);
    while (destination.exists && destination.uri !== entry.uri) {
      name = `${base} (${index++})${extension}`;
      destination = entry.kind === "directory" ? new Directory(current, name) : new File(current, name);
    }
    return destination;
  };
  const paste = async () => {
    if (!clipboard) return;
    const failures: string[] = [];
    try {
      for (const entry of clipboard.entries) {
        try {
          const source = entry.kind === "directory" ? new Directory(entry.uri) : new File(entry.uri);
          if (!source.exists) throw new Error(t("ya no existe", "no longer exists"));
          const destination = availableDestination(entry);
          if (destination.uri === source.uri) {
            if (clipboard.operation === "cut") continue;
            const duplicate = (() => {
              const dot = entry.kind === "file" ? entry.name.lastIndexOf(".") : -1;
              const base = dot > 0 ? entry.name.slice(0, dot) : entry.name;
              const extension = dot > 0 ? entry.name.slice(dot) : "";
              let index = 2;
              let candidate: Directory | File;
              do {
                const name = `${base} (${index++})${extension}`;
                candidate = entry.kind === "directory" ? new Directory(current, name) : new File(current, name);
              } while (candidate.exists);
              return candidate;
            })();
            await source.copy(duplicate);
          } else if (clipboard.operation === "copy") await source.copy(destination);
          else await source.move(destination);
        } catch (reason) { failures.push(`${entry.name}: ${reason instanceof Error ? reason.message : String(reason)}`); }
      }
      if (clipboard.operation === "cut" && failures.length === 0) setClipboard(null);
      setSelected([]);
      refresh();
      if (failures.length) setError(failures.join(" · "));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const removeSelected = (override?: Entry) => {
    const items = override && !selected.includes(override.uri) ? [override] : selectedEntries;
    if (!items.length) return;
    Alert.alert(
      t("Confirmar eliminación", "Confirm File Delete"),
      t(
        items.length === 1 ? `¿Deseas enviar "${items[0].name}" a la Papelera de reciclaje?` : `¿Deseas enviar ${items.length} elementos a la Papelera de reciclaje?`,
        items.length === 1 ? `Are you sure you want to send "${items[0].name}" to the Recycle Bin?` : `Are you sure you want to send ${items.length} items to the Recycle Bin?`,
      ),
      [
        { text: t("No", "No"), style: "cancel" },
        {
          text: t("Sí", "Yes"),
          style: "destructive",
          onPress: async () => {
            try {
              let records: Record<string, string> = {};
              if (recycleIndex.exists) try { records = JSON.parse(await recycleIndex.text()) as Record<string, string>; } catch { records = {}; }
              for (const item of items) {
                const source = item.kind === "directory" ? new Directory(item.uri) : new File(item.uri);
                if (!source.exists) continue;
                if (current.uri === recycleBin.uri) source.delete();
                else {
                  const suffix = new Date().getTime();
                  const targetName = recycleBin.list().some((entry) => entry.name === item.name) ? `${suffix}_${item.name}` : item.name;
                  const destination = item.kind === "directory" ? new Directory(recycleBin, targetName) : new File(recycleBin, targetName);
                  await source.move(destination);
                  records[targetName] = item.uri;
                }
              }
              if (current.uri !== recycleBin.uri) { if (!recycleIndex.exists) recycleIndex.create(); recycleIndex.write(JSON.stringify(records)); }
              setSelected([]);
              refresh();
            } catch (reason) {
              setError(
                reason instanceof Error ? reason.message : String(reason),
              );
            }
          },
        },
      ],
    );
  };

  const restoreEntry = async (entry: Entry) => {
    try {
      let records: Record<string, string> = {};
      if (recycleIndex.exists) try { records = JSON.parse(await recycleIndex.text()) as Record<string, string>; } catch { records = {}; }
      const originalUri = records[entry.name];
      const destination = originalUri
        ? (entry.kind === "directory" ? new Directory(originalUri) : new File(originalUri))
        : (entry.kind === "directory" ? new Directory(root, entry.name) : new File(root, entry.name));
      if (!destination.parentDirectory.exists) destination.parentDirectory.create({ intermediates: true, idempotent: true });
      const source = entry.kind === "directory" ? new Directory(entry.uri) : new File(entry.uri);
      await source.move(destination, { overwrite: false });
      delete records[entry.name];
      if (!recycleIndex.exists) recycleIndex.create();
      recycleIndex.write(JSON.stringify(records));
      setDialog(null); setSelected([]); refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const emptyRecycleBin = () => Alert.alert(
    t("Vaciar Papelera de reciclaje", "Empty Recycle Bin"),
    t("¿Deseas eliminar permanentemente todos los elementos?", "Are you sure you want to permanently delete all items?"),
    [{ text: t("Cancelar", "Cancel"), style: "cancel" }, { text: t("Sí", "Yes"), style: "destructive", onPress: () => { try { for (const item of recycleBin.list()) item.delete(); refresh(); } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); } } }],
  );

  const createShortcut = (entry: Entry) => {
    try {
      const base = entry.name.replace(/\.[^.]+$/, "");
      let name = `${base} - Shortcut.lnk`; let suffix = 2;
      while (new File(current, name).exists) name = `${base} - Shortcut (${suffix++}).lnk`;
      const shortcut = new File(current, name);
      shortcut.create();
      shortcut.write(JSON.stringify({ target: entry.uri, kind: entry.kind }));
      setDialog(null); refresh();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const openNewWindow = () => {
    const next = (["files", "files2", "files3"] as const).find((id) => id !== instanceId && !tasks.some((task) => task.id === id));
    if (next) openApp(next);
    else setError(t("Ya están abiertas las tres ventanas de Mi PC.", "All three My Computer windows are already open."));
  };

  const collectMedia = (entry: Entry, output: { uri: string; name: string }[]) => {
    if (entry.kind === "file") { if (mediaExtensions.has(entry.extension)) output.push({ uri: entry.uri, name: entry.name }); return; }
    for (const item of new Directory(entry.uri).list()) collectMedia(makeEntry(item), output);
  };
  const playEntries = (source: Entry[], explicitTarget?: MediaPlayerTarget) => {
    const media: { uri: string; name: string }[] = [];
    source.forEach((entry) => collectMedia(entry, media));
    if (!media.length) { setError(t("La selección no contiene audio o video.", "The selection contains no audio or video.")); return; }
    const target = explicitTarget ?? getMediaOpenTarget();
    const mode = explicitTarget ? 'replace' : getMediaOpenMode();
    setMediaOpenTarget(target, mode);
    requestMediaOpenMany(media); openApp(target); setDialog(null);
  };

  const addDirectoryToZip = async (zip: JSZip, directory: Directory, prefix: string) => {
    for (const item of directory.list()) {
      if (item instanceof Directory) await addDirectoryToZip(zip, item, `${prefix}${item.name}/`);
      else zip.file(`${prefix}${item.name}`, await item.bytes());
    }
  };

  const shareEntry = async (entry: Entry) => {
    setDialog(null);
    try {
      let exportUri = entry.uri;
      let mimeType: string | undefined;
      if (entry.kind === "directory") {
        const zip = new JSZip();
        await addDirectoryToZip(zip, new Directory(entry.uri), `${entry.name}/`);
        const archive = new File(Paths.cache, `${cleanName(entry.name)}.zip`);
        if (archive.exists) archive.delete();
        archive.create();
        archive.write(await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }));
        exportUri = archive.uri;
        mimeType = "application/zip";
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(exportUri, {
          mimeType,
          dialogTitle: t("Exportar al sistema", "Export to system"),
        });
        setError("");
      } else
      setError(t("Compartir no está disponible.", "Sharing is not available."));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const runCProgram = async (entry: Entry) => {
    setDialog(null);
    try {
      const source = await new File(entry.uri).text();
      const result = compileAndRunC(source);
      const diagnostics = result.diagnostics.map((message) => `mini-cc: error: ${message}`).join("\n");
      publishTerminalEvent({
        command: `MINICC "${entry.name}"`,
        output: result.inputRequest ? "" : [result.output, diagnostics, `Program exited with code ${result.exitCode}.`].filter(Boolean).join("\n"),
        error: result.diagnostics.length > 0,
        cSource: result.inputRequest ? source : undefined,
      });
      openApp("terminal");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const selectOne = (entry: Entry) => setSelected([entry.uri]);
  const renderEntry = (entry: Entry) => {
    const active = selected.includes(entry.uri);
    const activate = () => {
      if (multiSelect) setSelected((items) => items.includes(entry.uri) ? items.filter((uri) => uri !== entry.uri) : [...items, entry.uri]);
      else if (active) void openEntry(entry);
      else selectOne(entry);
    };
    if (mode === "icons")
      return (
        <SoundPressable
          key={entry.uri}
          onPress={activate}
          onLongPress={() => {
            selectOne(entry);
            setDialog({ kind: "context", entry });
          }}
          style={[styles.iconEntry, active && styles.selected]}
        >
          <EntryIcon entry={entry} size={34} />
          <Text
            numberOfLines={2}
            style={[styles.entryName, active && styles.selectedText]}
          >
            {entry.name}
          </Text>
        </SoundPressable>
      );
    if (mode === "list")
      return (
        <SoundPressable
          key={entry.uri}
          onPress={activate}
          onLongPress={() => {
            selectOne(entry);
            setDialog({ kind: "context", entry });
          }}
          style={[styles.listEntry, active && styles.selected]}
        >
          <EntryIcon entry={entry} size={20} />
          <Text
            numberOfLines={1}
            style={[
              styles.entryName,
              styles.listName,
              active && styles.selectedText,
            ]}
          >
            {entry.name}
          </Text>
        </SoundPressable>
      );
    return (
      <SoundPressable
        key={entry.uri}
        onPress={activate}
        onLongPress={() => {
          selectOne(entry);
          setDialog({ kind: "context", entry });
        }}
        style={[styles.detailRow, active && styles.selected]}
      >
        <View style={styles.detailName}>
          <EntryIcon entry={entry} size={18} />
          <Text
            numberOfLines={1}
            style={[
              styles.entryName,
              styles.flexText,
              active && styles.selectedText,
            ]}
          >
            {entry.name}
          </Text>
        </View>
        <Text
          numberOfLines={1}
          style={[styles.detailSize, active && styles.selectedText]}
        >
          {entry.kind === "file" ? humanSize(entry.size) : ""}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.detailType, active && styles.selectedText]}
        >
          {fileType(entry, language)}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.detailDate, active && styles.selectedText]}
        >
          {entry.modified ? new Date(entry.modified).toLocaleDateString() : ""}
        </Text>
      </SoundPressable>
    );
  };

  return (
    <View style={styles.shell}>
      <View style={styles.menus}>
        <SoundPressable onPress={() => setMenu(menu === "file" ? null : "file")}>
          <Text style={styles.menuText}>{t("Archivo", "File")}</Text>
        </SoundPressable>
        <SoundPressable onPress={() => setMenu(menu === "edit" ? null : "edit")}>
          <Text style={styles.menuText}>{t("Edición", "Edit")}</Text>
        </SoundPressable>
        <SoundPressable onPress={() => setMenu(menu === "view" ? null : "view")}>
          <Text style={styles.menuText}>{t("Ver", "View")}</Text>
        </SoundPressable>
        <Text style={styles.menuText}>{t("Ir", "Go")}</Text>
        <Text style={styles.menuText}>{t("Favoritos", "Favorites")}</Text>
        <Text style={styles.menuText}>{t("Herramientas", "Tools")}</Text>
        <Text style={styles.menuText}>{t("Ayuda", "Help")}</Text>
      </View>
      {menu && (
        <View style={styles.dropdown}>
          {menu === "file" ? (
            <>
              <SoundPressable onPress={openNewWindow}><Text style={styles.dropdownItem}>{t("Nueva ventana", "New Window")}</Text></SoundPressable>
              <SoundPressable
                onPress={() =>
                  setDialog({
                    kind: "name",
                    action: "folder",
                    title: t("Nueva carpeta", "New Folder"),
                    value: t("Nueva carpeta", "New Folder"),
                  })
                }
              >
                <Text style={styles.dropdownItem}>
                  {t("Nuevo > Carpeta", "New > Folder")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() =>
                  setDialog({
                    kind: "name",
                    action: "file",
                    title: t("Nuevo documento", "New Text Document"),
                    value: t(
                      "Nuevo documento de texto.txt",
                      "New Text Document.txt",
                    ),
                  })
                }
              >
                <Text style={styles.dropdownItem}>
                  {t("Nuevo > Documento de texto", "New > Text Document")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() =>
                  setDialog({
                    kind: "name",
                    action: "file",
                    title: t("Nuevo programa C", "New C Source File"),
                    value: "program.c",
                  })
                }
              >
                <Text style={styles.dropdownItem}>
                  {t("Nuevo > Programa C", "New > C Source File")}
                </Text>
              </SoundPressable>
              <SoundPressable onPress={importFiles}>
                <Text style={styles.dropdownItem}>
                  {t("Importar archivo…", "Import File…")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => selectedEntries[0] && void shareEntry(selectedEntries[0])}
                disabled={!selectedEntries.length}
              >
                <Text style={[styles.dropdownItem, !selectedEntries.length && styles.disabledText]}>
                  {t("Exportar al sistema…", "Export to System…")}
                </Text>
              </SoundPressable>
              {current.uri === recycleBin.uri && <SoundPressable onPress={emptyRecycleBin}><Text style={styles.dropdownItem}>{t("Vaciar Papelera de reciclaje", "Empty Recycle Bin")}</Text></SoundPressable>}
            </>
          ) : menu === "edit" ? (
            <>
              <SoundPressable onPress={() => placeInClipboard("cut")}>
                <Text style={styles.dropdownItem}>{t("Cortar", "Cut")}</Text>
              </SoundPressable>
              <SoundPressable onPress={() => placeInClipboard("copy")}>
                <Text style={styles.dropdownItem}>{t("Copiar", "Copy")}</Text>
              </SoundPressable>
              <SoundPressable onPress={paste}>
                <Text style={styles.dropdownItem}>{t("Pegar", "Paste")}</Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => setSelected(entries.map((entry) => entry.uri))}
              >
                <Text style={styles.dropdownItem}>
                  {t("Seleccionar todo", "Select All")}
                </Text>
              </SoundPressable>
            </>
          ) : (
            <>
              <SoundPressable
                onPress={() => {
                  setMode("icons");
                  setMenu(null);
                }}
              >
                <Text style={styles.dropdownItem}>
                  [*] {t("Iconos grandes", "Large Icons")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => {
                  setMode("list");
                  setMenu(null);
                }}
              >
                <Text style={styles.dropdownItem}>[ ] {t("Lista", "List")}</Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => {
                  setMode("details");
                  setMenu(null);
                }}
              >
                <Text style={styles.dropdownItem}>
                  [ ] {t("Detalles", "Details")}
                </Text>
              </SoundPressable>
            </>
          )}
        </View>
      )}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.toolbarScroll}
        contentContainerStyle={styles.toolbar}
      >
        <RetroButton
          label={t("Atrás", "Back")}
          arrow="left"
          onPress={goUp}
          disabled={current.uri === root.uri}
        />
        <RetroButton
          label={t("Arriba", "Up")}
          arrow="up"
          onPress={goUp}
          disabled={current.uri === root.uri}
        />
        <View style={styles.separator} />
        <RetroButton
          label={t("Cortar", "Cut")}
          onPress={() => placeInClipboard("cut")}
          disabled={!selectedEntries.length}
        />
        <RetroButton
          label={t("Copiar", "Copy")}
          onPress={() => placeInClipboard("copy")}
          disabled={!selectedEntries.length}
        />
        <RetroButton
          label={t("Pegar", "Paste")}
          onPress={paste}
          disabled={!clipboard}
        />
        <RetroButton label={multiSelect ? t("Terminar selección", "Done Selecting") : t("Selección múltiple", "Multi-select")} onPress={() => { setMultiSelect((value) => !value); setSelected([]); }} />
        <RetroButton label="Explorer Copilot" icon={fileIcons.computer} onPress={openCopilot} />
        <RetroButton label={t("Reproducir", "Play")} onPress={() => playEntries(selectedEntries)} disabled={!selectedEntries.length} />
        <RetroButton
          label={t("Eliminar", "Delete")}
          onPress={removeSelected}
          disabled={!selectedEntries.length}
        />
        <RetroButton
          label={t("Propiedades", "Properties")}
          onPress={() =>
            selectedEntries[0] &&
            setDialog({ kind: "properties", entry: selectedEntries[0] })
          }
          disabled={!selectedEntries.length}
        />
        <RetroButton
          label={`${t("Vistas", "Views")} v`}
          onPress={() => setMenu(menu === "view" ? null : "view")}
        />
      </ScrollView>
      <View style={styles.addressRow}>
        <Text style={styles.addressLabel}>{t("Dirección", "Address")}</Text>
        <ProxyTextInput
          inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID}
          value={address}
          onChangeText={setAddress}
          onSubmitEditing={goAddress}
          autoCapitalize="none"
          style={styles.addressInput}
        />
        <RetroButton compact label={t("Ir", "Go")} onPress={goAddress} />
      </View>
      <View style={styles.workspace}>
        {treeOpen && (
          <ScrollView style={styles.tree}>
            <Text style={styles.treeTitle}>{t("Carpetas", "Folders")}</Text>
            <SoundPressable onPress={() => navigate(root)}>
              <View style={styles.treeItem}><Text style={styles.treeBranch}>[-]</Text><FileIcon source={fileIcons.computer} /><Text style={styles.treeLabel}>C:</Text></View>
            </SoundPressable>
            <SoundPressable
              onPress={() => navigate(new Directory(root, "My Documents"))}
            >
              <View style={styles.treeChild}><Text style={styles.treeBranch}>|-</Text><FileIcon source={fileIcons.folder} /><Text style={styles.treeLabel}>My Documents</Text></View>
            </SoundPressable>
            <SoundPressable onPress={() => navigate(new Directory(root, "Windows"))}>
              <View style={styles.treeChild}><Text style={styles.treeBranch}>|-</Text><FileIcon source={fileIcons.folder} /><Text style={styles.treeLabel}>Windows</Text></View>
            </SoundPressable>
            <SoundPressable onPress={() => navigate(recycleBin)}>
              <View style={styles.treeChild}><Text style={styles.treeBranch}>`-</Text><FileIcon source={fileIcons.recycleBin} /><Text style={styles.treeLabel}>Recycled</Text></View>
            </SoundPressable>
          </ScrollView>
        )}
        <View style={styles.content}>
          <SoundPressable
            onPress={() => setTreeOpen((value) => !value)}
            style={styles.treeToggle}
          >
            <View style={[styles.treeToggleArrow, treeOpen && styles.treeToggleArrowOpen]} />
            <Text style={styles.treeToggleText}>{t("Carpetas", "Folders")}</Text>
          </SoundPressable>
          {mode === "details" && (
            <View style={styles.detailHeader}>
              <Text style={styles.detailNameHeader}>{t("Nombre", "Name")}</Text>
              <Text style={styles.detailSize}>Size</Text>
              <Text style={styles.detailType}>{t("Tipo", "Type")}</Text>
              <Text style={styles.detailDate}>
                {t("Modificado", "Modified")}
              </Text>
            </View>
          )}
          <ScrollView
            contentContainerStyle={[
              styles.fileArea,
              mode === "icons" && styles.iconGrid,
              mode === "list" && styles.listGrid,
            ]}
          >
            {entries.map(renderEntry)}
          </ScrollView>
        </View>
      </View>
      {!!error && (
        <SoundPressable onPress={() => setError("")} style={styles.error}>
          <FileIcon source={fileIcons.warning} size={18} />
          <Text style={styles.errorText}>{error} [{t("cerrar", "close")}]</Text>
        </SoundPressable>
      )}
      <View style={styles.status}>
        <Text style={styles.statusPanel}>
          {selected.length
            ? t(
                `${selected.length} objeto(s) seleccionado(s)`,
                `${selected.length} object(s) selected`,
              )
            : t(`${entries.length} objeto(s)`, `${entries.length} object(s)`)}
        </Text>
        <Text style={styles.statusPanel}>{humanSize(selectionSize)}</Text>
        <View style={[styles.statusPanel, styles.statusIconPanel]}><FileIcon source={fileIcons.computer} size={14} /><Text style={styles.statusText}>My Computer</Text></View>
      </View>

      {dialog && <View style={styles.modalLayer}>
        {dialog?.kind === "name" ? (
          <View style={styles.modalShade}>
            <View style={styles.dialog}>
              <Text style={styles.dialogTitle}>{dialog.title}</Text>
              <Text style={styles.dialogLabel}>
                {t("Escribe un nombre:", "Type a name:")}
              </Text>
              <ProxyTextInput
                inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID}
                autoFocus
                selectTextOnFocus
                value={dialog.value}
                onChangeText={(value) => setDialog({ ...dialog, value })}
                onSubmitEditing={commitName}
                style={styles.promptInput}
              />
              <View style={styles.dialogButtons}>
                <RetroButton label="OK" onPress={commitName} />
                <RetroButton
                  label={t("Cancelar", "Cancel")}
                  onPress={() => setDialog(null)}
                />
              </View>
            </View>
          </View>
        ) : dialog?.kind === "properties" ? (
          <View style={styles.modalShade}>
            <View style={styles.dialog}>
              <Text style={styles.dialogTitle}>
                {dialog.entry.name} {t("Propiedades", "Properties")}
              </Text>
              <View style={styles.properties}>
                <EntryIcon entry={dialog.entry} size={36} />
                <Text style={styles.propertyText}>{dialog.entry.name}</Text>
              </View>
              <Text style={styles.propertyText}>
                {t("Tipo", "Type")}: {fileType(dialog.entry, language)}
              </Text>
              <Text style={styles.propertyText}>
                {t("Ubicación", "Location")}: {winPath(current)}
              </Text>
              <Text style={styles.propertyText}>
                {t("Tamaño", "Size")}: {humanSize(dialog.entry.size)}
              </Text>
              <View style={styles.dialogButtons}>
                <RetroButton label="OK" onPress={() => setDialog(null)} />
              </View>
            </View>
          </View>
        ) : dialog?.kind === "context" ? (
          <SoundPressable onPress={() => setDialog(null)} style={styles.modalShade}>
            <View style={styles.context}>
              <SoundPressable
                onPress={() => {
                  setDialog(null);
                  openEntry(dialog.entry);
                }}
              >
                <Text style={[styles.contextItem, styles.contextStrong]}>
                  {t("Abrir", "Open")}
                </Text>
              </SoundPressable>
              {dialog.entry.extension === ".c" && (
                <SoundPressable onPress={() => runCProgram(dialog.entry)}>
                  <Text style={[styles.contextItem, styles.contextStrong]}>
                    [&#62;] {t("Ejecutar programa C", "Run C Program")}
                  </Text>
                </SoundPressable>
              )}
              {dialog.entry.extension === ".wsz" && <SoundPressable onPress={() => { const entry = dialog.entry; setDialog(null); void installWinampSkin(entry.uri, entry.name).then(() => openApp("winamp")).catch(reason => setError(reason instanceof Error ? reason.message : String(reason))); }}><Text style={[styles.contextItem, styles.contextStrong]}>{t("Instalar skin de Winamp", "Install Winamp skin")}</Text></SoundPressable>}
              {current.uri === recycleBin.uri ? <SoundPressable onPress={() => void restoreEntry(dialog.entry)}><Text style={[styles.contextItem, styles.contextStrong]}>{t("Restaurar", "Restore")}</Text></SoundPressable> : <SoundPressable onPress={() => createShortcut(dialog.entry)}><Text style={styles.contextItem}>{t("Crear acceso directo", "Create Shortcut")}</Text></SoundPressable>}
              {(dialog.entry.kind === "directory" || mediaExtensions.has(dialog.entry.extension)) && <><SoundPressable onPress={() => playEntries([dialog.entry], "music")}><Text style={styles.contextItem}>{t("Reproducir en Media Player", "Play in Media Player")}</Text></SoundPressable><SoundPressable onPress={() => playEntries([dialog.entry], "winamp")}><Text style={styles.contextItem}>{t("Abrir con Winamp", "Open with Winamp")}</Text></SoundPressable></>}
              {(dialog.entry.extension === ".wav" || dialog.entry.extension === ".m4a") && <SoundPressable onPress={() => { const entry = dialog.entry; openApp("sound-recorder"); setTimeout(() => requestSoundRecorderOpen(entry.uri, entry.name), 0); setDialog(null); }}><Text style={styles.contextItem}>{t("Abrir con Grabadora de sonidos", "Open with Sound Recorder")}</Text></SoundPressable>}
              <SoundPressable
                onPress={() => {
                  placeInClipboard("cut", dialog.entry);
                }}
              >
                <Text style={styles.contextItem}>{t("Cortar", "Cut")}</Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => {
                  placeInClipboard("copy", dialog.entry);
                }}
              >
                <Text style={styles.contextItem}>{t("Copiar", "Copy")}</Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => {
                  setDialog({
                    kind: "name",
                    action: "rename",
                    title: t("Cambiar nombre", "Rename"),
                    value: dialog.entry.name,
                  });
                  setSelected([dialog.entry.uri]);
                }}
              >
                <Text style={styles.contextItem}>
                  {t("Cambiar nombre", "Rename")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() => {
                  setDialog(null);
                  removeSelected(dialog.entry);
                }}
              >
                <Text style={styles.contextItem}>
                  {t("Eliminar", "Delete")}
                </Text>
              </SoundPressable>
              <SoundPressable onPress={() => shareEntry(dialog.entry)}>
                <Text style={styles.contextItem}>
                  {t("Exportar al sistema…", "Export to System…")}
                </Text>
              </SoundPressable>
              <SoundPressable
                onPress={() =>
                  setDialog({ kind: "properties", entry: dialog.entry })
                }
              >
                <Text style={styles.contextItem}>
                  {t("Propiedades", "Properties")}
                </Text>
              </SoundPressable>
            </View>
          </SoundPressable>
        ) : null}
      </View>}

      {openFile && <View style={styles.modalLayer}>
        <View style={styles.modalShade}>
          {openFile && (
            <View style={styles.viewer}>
              <View style={styles.viewerTitle}>
                <Text numberOfLines={1} style={styles.viewerTitleText}>
                  {openFile.mode === "text"
                    ? `Notepad - ${openFile.entry.name}`
                    : `Imaging - ${openFile.entry.name}`}
                </Text>
                <RetroButton
                  compact
                  label="X"
                  onPress={() => setOpenFile(null)}
                />
              </View>
              {openFile.mode === "text" ? (
                <>
                  <ProxyTextInput
                    inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID}
                    multiline
                    value={openFile.text}
                    onChangeText={(text) => setOpenFile({ ...openFile, text })}
                    textAlignVertical="top"
                    style={styles.editor}
                  />
                  <View style={styles.dialogButtons}>
                    <RetroButton
                      label={t("Guardar", "Save")}
                      onPress={() => {
                        new File(openFile.entry.uri).write(openFile.text);
                        setOpenFile(null);
                        refresh();
                      }}
                    />
                    <RetroButton
                      label={t("Cerrar", "Close")}
                      onPress={() => setOpenFile(null)}
                    />
                  </View>
                </>
              ) : openFile.mode === "image" ? (
                <>
                  <View style={styles.imageCanvas}>
                    <Image
                      source={{ uri: openFile.entry.uri }}
                      resizeMode="contain"
                      style={styles.previewImage}
                    />
                  </View>
                  <View style={styles.dialogButtons}>
                    <RetroButton
                      label={t("Exportar…", "Export…")}
                      onPress={() => shareEntry(openFile.entry)}
                    />
                    <RetroButton
                      label={t("Cerrar", "Close")}
                      onPress={() => setOpenFile(null)}
                    />
                  </View>
                </>
              ) : (
                <View style={styles.unknown}>
                  <FileIcon source={fileIcons.archive} size={48} />
                  <Text style={styles.propertyText}>
                    {t(
                      "Windows no reconoce este tipo de archivo.",
                      "Windows does not recognize this file type.",
                    )}
                  </Text>
                  <RetroButton
                    label={t("Abrir con / Exportar…", "Open With / Export…")}
                    onPress={() => shareEntry(openFile.entry)}
                  />
                </View>
              )}
            </View>
          )}
        </View>
      </View>}

      <Modal visible={copilotOpen} transparent animationType="fade" supportedOrientations={["landscape", "portrait"]} onRequestClose={() => !copilotBusy && setCopilotOpen(false)}>
        <View style={styles.copilotShade}>
          <View style={styles.copilotWindow}>
            <View style={styles.copilotTitleBar}><FileIcon source={fileIcons.computer} size={18} /><Text style={styles.copilotTitle}>Explorer Copilot</Text><SoundPressable disabled={copilotBusy} onPress={() => setCopilotOpen(false)} style={styles.copilotClose}><Text style={styles.copilotCloseText}>x</Text></SoundPressable></View>
            {copilotStage === "request" ? <ScrollView style={styles.copilotBody} contentContainerStyle={styles.copilotBodyContent} keyboardShouldPersistTaps="handled">
              <Text style={styles.copilotHeading}>{t("¿Qué quieres saber o hacer con esta carpeta?", "What should Copilot learn or do with this folder?")}</Text>
              <Text style={styles.copilotCopy}>{copilotScopeLabel} · {copilotFacts.text}</Text>
              <Text style={styles.copilotCopy}>{t("Copilot analizará nombres, tipos, tamaños, fechas, huellas digitales y muestras limitadas de texto. Los cambios siempre requieren confirmación.", "Copilot will inspect names, types, sizes, dates, fingerprints and limited text samples. Changes always require confirmation.")}</Text>
              <View style={styles.copilotQuickRow}>
                <SoundPressable onPress={() => setCopilotPrompt(t("Describe el contenido de esta carpeta, sus tipos de archivo, tamaños y posibles grupos. No modifiques nada.", "Describe this folder's contents, file types, sizes and possible groups. Do not modify anything."))} style={styles.copilotQuick}><Text style={styles.copilotQuickText}>{t("Información", "Information")}</Text></SoundPressable>
                <SoundPressable onPress={() => setCopilotPrompt(t("Organiza estos archivos en carpetas lógicas según su tipo y contenido.", "Organize these files into logical folders based on type and content."))} style={styles.copilotQuick}><Text style={styles.copilotQuickText}>{t("Organizar", "Organize")}</Text></SoundPressable>
                <SoundPressable onPress={() => setCopilotPrompt(t("Propón nombres claros y consistentes para estos archivos sin perder sus extensiones.", "Propose clear, consistent names for these files without changing their extensions."))} style={styles.copilotQuick}><Text style={styles.copilotQuickText}>{t("Renombrar", "Rename")}</Text></SoundPressable>
                <SoundPressable onPress={() => setCopilotPrompt(t("Compara estos archivos y explica sus diferencias. No modifiques nada.", "Compare these files and explain their differences. Do not modify anything."))} style={styles.copilotQuick}><Text style={styles.copilotQuickText}>{t("Comparar", "Compare")}</Text></SoundPressable>
                <SoundPressable onPress={() => setCopilotPrompt(t("Encuentra posibles archivos duplicados. No elimines nada si no hay evidencia suficiente.", "Find possible duplicate files. Do not remove anything without sufficient evidence."))} style={styles.copilotQuick}><Text style={styles.copilotQuickText}>{t("Duplicados", "Duplicates")}</Text></SoundPressable>
              </View>
              <ProxyTextInput inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID} multiline value={copilotPrompt} onChangeText={setCopilotPrompt} placeholder={t("Ejemplo: organiza las facturas por año…", "Example: organize invoices by year…")} placeholderTextColor="#666" textAlignVertical="top" style={styles.copilotInput} />
              <View style={styles.copilotSelection}>{copilotEntries.length ? copilotEntries.map((entry) => <View key={entry.uri} style={styles.copilotSelectedRow}><EntryIcon entry={entry} size={18} /><Text numberOfLines={1} style={styles.copilotSelectedName}>{entry.name}</Text><Text numberOfLines={1} style={styles.copilotSelectedSize}>{entry.kind === "file" ? `${fileType(entry, language)} · ${humanSize(entry.size)}` : t("Carpeta", "Folder")}</Text></View>) : <Text style={styles.copilotEmpty}>{t("La carpeta está vacía.", "The folder is empty.")}</Text>}</View>
            </ScrollView> : copilotStage === "plan" && copilotPlan ? <ScrollView style={styles.copilotBody} contentContainerStyle={styles.copilotBodyContent}>
              <Text style={styles.copilotHeading}>{t("Propuesta de Explorer Copilot", "Explorer Copilot proposal")}</Text><Text style={styles.copilotCopy}>{copilotPlan.summary}</Text>
              {!!copilotPlan.notes.length && <View style={styles.copilotGroup}><Text style={styles.copilotGroupTitle}>{t("Observaciones", "Notes")}</Text>{copilotPlan.notes.map((note, index) => <Text key={index} style={styles.copilotLine}>- {note}</Text>)}</View>}
              {!!copilotPlan.comparisons.length && <View style={styles.copilotGroup}><Text style={styles.copilotGroupTitle}>{t("Comparación", "Comparison")}</Text>{copilotPlan.comparisons.map((item, index) => <View key={index} style={styles.copilotFinding}><Text style={styles.copilotFindingFiles}>{item.files}</Text><Text style={styles.copilotLine}>{item.finding}</Text></View>)}</View>}
              <View style={styles.copilotGroup}><Text style={styles.copilotGroupTitle}>{t("Cambios propuestos", "Proposed changes")}</Text>{copilotPlan.operations.length ? copilotPlan.operations.map((operation, index) => <View key={index} style={styles.copilotOperation}><Text style={styles.copilotOperationTitle}>{index + 1}. {operation.action.toUpperCase()} {operation.source || operation.destination}{operation.source && operation.destination ? ` -> ${operation.destination}` : ""}</Text><Text style={styles.copilotLine}>{operation.reason}</Text></View>) : <Text style={styles.copilotLine}>{t("Análisis de solo lectura. No se modificará ningún archivo.", "Read-only analysis. No files will be changed.")}</Text>}</View>
            </ScrollView> : <ScrollView style={styles.copilotBody} contentContainerStyle={styles.copilotConfirmBody}>
              <Image source={fileIcons.warning} style={styles.copilotWarning} /><Text style={styles.copilotHeading}>{t("Confirmar operaciones de archivo", "Confirm file operations")}</Text><Text style={styles.copilotCopy}>{t("Explorer Copilot sólo ejecutará las operaciones mostradas abajo. Los elementos enviados a la Papelera pueden restaurarse.", "Explorer Copilot will execute only the operations shown below. Items sent to the Recycle Bin can be restored.")}</Text>
              <View style={styles.copilotConfirmList}>{copilotPlan?.operations.map((operation, index) => <Text key={index} style={styles.copilotLine}>{index + 1}. {operation.action.toUpperCase()} {operation.source || operation.destination}{operation.source && operation.destination ? ` -> ${operation.destination}` : ""}</Text>)}</View>
            </ScrollView>}
            {!!copilotError && <Text style={styles.copilotError}>{copilotError}</Text>}
            <View style={styles.copilotFooter}>
              {copilotStage !== "request" && <RetroButton label={t("< Atrás", "< Back")} onPress={() => { setCopilotError(""); setCopilotStage(copilotStage === "confirm" ? "plan" : "request"); }} disabled={copilotBusy} />}
              <View style={styles.copilotSpacer} />
              {copilotStage === "request" && <RetroButton label={copilotBusy ? `${t("Analizando", "Analyzing")} ${copilotProgress > 0 ? `${Math.round(copilotProgress)}%` : "..."}` : t("Analizar", "Analyze")} onPress={() => void analyzeWithCopilot()} disabled={!copilotPrompt.trim() || copilotBusy} />}
              {copilotStage === "plan" && copilotPlan?.operations.length ? <RetroButton label={t("Revisar y aplicar…", "Review and Apply…")} onPress={() => setCopilotStage("confirm")} /> : copilotStage === "plan" ? <RetroButton label="OK" onPress={() => setCopilotOpen(false)} /> : null}
              {copilotStage === "confirm" && <RetroButton label={copilotBusy ? t("Aplicando…", "Applying…") : t("Confirmar cambios", "Confirm Changes")} onPress={() => void applyCopilotPlan()} disabled={copilotBusy} />}
              <RetroButton label={t("Cancelar", "Cancel")} onPress={() => setCopilotOpen(false)} disabled={copilotBusy} />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const bevel = {
  borderTopWidth: 2,
  borderLeftWidth: 2,
  borderTopColor: "#fff",
  borderLeftColor: "#fff",
  borderRightWidth: 2,
  borderBottomWidth: 2,
  borderRightColor: "#404040",
  borderBottomColor: "#404040",
} as const;
const inset = {
  borderTopWidth: 2,
  borderLeftWidth: 2,
  borderTopColor: "#606060",
  borderLeftColor: "#606060",
  borderRightWidth: 2,
  borderBottomWidth: 2,
  borderRightColor: "#fff",
  borderBottomColor: "#fff",
} as const;
const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: "#c0c0c0" },
  menus: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    paddingHorizontal: 8,
  },
  menuText: {
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
    textDecorationLine: "underline",
  },
  dropdown: {
    position: "absolute",
    zIndex: 20,
    top: 22,
    left: 5,
    minWidth: 185,
    padding: 3,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  dropdownItem: {
    minHeight: 24,
    paddingHorizontal: 9,
    paddingVertical: 5,
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
  },
  toolbarScroll: {
    flexGrow: 0,
    borderTopWidth: 1,
    borderTopColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#777",
  },
  toolbar: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    padding: 4,
  },
  button: {
    minHeight: 32,
    justifyContent: "center",
    paddingHorizontal: 8,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  buttonCompact: { minHeight: 26, paddingHorizontal: 8 },
  buttonPressed: {
    borderTopColor: "#404040",
    borderLeftColor: "#404040",
    borderRightColor: "#fff",
    borderBottomColor: "#fff",
  },
  buttonContent: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  buttonText: { fontFamily: "MSW98UI", fontSize: 10, color: "#111" },
  pixelArrow: { width: 16, height: 14, justifyContent: "center" },
  pixelArrowUp: { transform: [{ rotate: "90deg" }] },
  pixelArrowDisabled: { opacity: 0.35 },
  pixelArrowHead: {
    width: 0,
    height: 0,
    borderTopWidth: 6,
    borderBottomWidth: 6,
    borderRightWidth: 8,
    borderTopColor: "transparent",
    borderBottomColor: "transparent",
    borderRightColor: "#183d70",
  },
  pixelArrowStem: { position: "absolute", left: 7, top: 5, width: 8, height: 4, backgroundColor: "#183d70" },
  disabledText: {
    color: "#808080",
    textShadowColor: "#fff",
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 0,
  },
  separator: {
    width: 1,
    height: 35,
    marginHorizontal: 3,
    backgroundColor: "#777",
  },
  addressRow: {
    minHeight: 31,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 5,
    borderBottomWidth: 1,
    borderBottomColor: "#777",
  },
  addressLabel: { fontFamily: "MSW98UI", fontSize: 11, color: "#111" },
  addressInput: {
    flex: 1,
    height: 25,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: "#fff",
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
    ...inset,
  },
  workspace: { flex: 1, minHeight: 0, flexDirection: "row", padding: 3 },
  tree: {
    width: 150,
    maxWidth: "35%",
    backgroundColor: "#fff",
    padding: 6,
    ...inset,
  },
  treeTitle: {
    marginBottom: 8,
    fontFamily: "MSW98UIBold",
    fontSize: 12,
    color: "#000080",
  },
  treeItem: {
    paddingVertical: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  treeChild: {
    paddingVertical: 4,
    paddingLeft: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  treeBranch: { width: 15, fontFamily: "MSW98UI", fontSize: 8, color: "#555" },
  treeLabel: { flexShrink: 1, fontFamily: "MSW98UI", fontSize: 10, color: "#111" },
  content: { flex: 1, minWidth: 0, backgroundColor: "#fff", ...inset },
  treeToggle: {
    height: 22,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
    backgroundColor: "#c0c0c0",
    borderBottomWidth: 1,
    borderBottomColor: "#777",
  },
  treeToggleText: { fontFamily: "MSW98UI", fontSize: 9, color: "#111" },
  treeToggleArrow: { width: 0, height: 0, marginRight: 5, borderTopWidth: 4, borderBottomWidth: 4, borderLeftWidth: 6, borderTopColor: "transparent", borderBottomColor: "transparent", borderLeftColor: "#111" },
  treeToggleArrowOpen: { transform: [{ rotate: "180deg" }] },
  fileArea: { flexGrow: 1, padding: 3 },
  iconGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
  },
  listGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
  },
  iconEntry: {
    width: 82,
    minHeight: 72,
    alignItems: "center",
    padding: 4,
    margin: 2,
  },
  listEntry: {
    width: 170,
    height: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  entryName: {
    fontFamily: "MSW98UI",
    fontSize: 10,
    lineHeight: 12,
    color: "#111",
    textAlign: "center",
  },
  listName: { flex: 1, textAlign: "left" },
  selected: { backgroundColor: "#000080" },
  selectedText: { color: "#fff" },
  detailHeader: {
    height: 24,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  detailNameHeader: {
    flex: 1,
    minWidth: 90,
    paddingHorizontal: 5,
    fontFamily: "MSW98UI",
    fontSize: 10,
    color: "#111",
  },
  detailRow: { minHeight: 27, flexDirection: "row", alignItems: "center" },
  detailName: {
    flex: 1,
    minWidth: 90,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  flexText: { flex: 1, textAlign: "left" },
  detailSize: {
    width: 62,
    paddingHorizontal: 3,
    fontFamily: "MSW98UI",
    fontSize: 9,
    color: "#111",
  },
  detailType: {
    width: 96,
    paddingHorizontal: 3,
    fontFamily: "MSW98UI",
    fontSize: 9,
    color: "#111",
  },
  detailDate: {
    width: 78,
    paddingHorizontal: 3,
    fontFamily: "MSW98UI",
    fontSize: 9,
    color: "#111",
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    padding: 4,
    backgroundColor: "#fff0f0",
    borderWidth: 1,
    borderColor: "#a00000",
  },
  errorText: { fontFamily: "MSW98UI", fontSize: 10, color: "#a00000" },
  status: { height: 25, flexDirection: "row", gap: 3, padding: 2 },
  statusPanel: {
    flex: 1,
    paddingHorizontal: 5,
    paddingVertical: 2,
    fontFamily: "MSW98UI",
    fontSize: 9,
    color: "#111",
    ...inset,
  },
  statusIconPanel: { flexDirection: "row", alignItems: "center", gap: 4 },
  statusText: { fontFamily: "MSW98UI", fontSize: 9, color: "#111" },
  copilotShade: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 10,
    backgroundColor: "#0008",
  },
  copilotWindow: {
    width: "94%",
    height: "88%",
    maxWidth: 720,
    maxHeight: 620,
    minHeight: 270,
    padding: 3,
    backgroundColor: "#c0c0c0",
    overflow: "hidden",
    ...bevel,
  },
  copilotTitleBar: {
    height: 29,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 5,
    backgroundColor: "#000080",
  },
  copilotTitle: {
    flex: 1,
    color: "#fff",
    fontFamily: "MSW98UIBold",
    fontSize: 12,
  },
  copilotClose: {
    width: 25,
    height: 23,
    marginRight: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  copilotCloseText: {
    color: "#111",
    fontFamily: "MSW98UIBold",
    fontSize: 12,
  },
  copilotBody: {
    flex: 1,
    minHeight: 0,
    margin: 5,
    backgroundColor: "#c0c0c0",
    ...inset,
  },
  copilotBodyContent: {
    flexGrow: 1,
    gap: 9,
    padding: 11,
    paddingBottom: 16,
  },
  copilotHeading: {
    color: "#111",
    fontFamily: "MSW98UIBold",
    fontSize: 13,
  },
  copilotCopy: {
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 11,
    lineHeight: 16,
  },
  copilotQuickRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  copilotQuick: {
    minWidth: 92,
    minHeight: 30,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  copilotQuickText: {
    color: "#111",
    fontFamily: "MSW98UIBold",
    fontSize: 10,
  },
  copilotInput: {
    minHeight: 82,
    maxHeight: 145,
    padding: 7,
    color: "#111",
    backgroundColor: "#fff",
    fontFamily: "MSW98UI",
    fontSize: 11,
    ...inset,
  },
  copilotSelection: {
    backgroundColor: "#fff",
    ...inset,
  },
  copilotSelectedRow: {
    minHeight: 27,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: "#d8d8d8",
  },
  copilotSelectedName: {
    flex: 1,
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 10,
  },
  copilotSelectedSize: {
    color: "#444",
    fontFamily: "MSW98UI",
    fontSize: 9,
    maxWidth: "48%",
  },
  copilotEmpty: {
    padding: 10,
    color: "#444",
    fontFamily: "MSW98UI",
    fontSize: 10,
  },
  copilotGroup: {
    padding: 7,
    backgroundColor: "#e7e7e7",
    borderWidth: 1,
    borderColor: "#808080",
  },
  copilotGroupTitle: {
    marginBottom: 5,
    color: "#000080",
    fontFamily: "MSW98UIBold",
    fontSize: 11,
  },
  copilotLine: {
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 10,
    lineHeight: 15,
  },
  copilotFinding: {
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: "#aaa",
  },
  copilotFindingFiles: {
    marginBottom: 2,
    color: "#111",
    fontFamily: "MSW98UIBold",
    fontSize: 10,
  },
  copilotOperation: {
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: "#aaa",
  },
  copilotOperationTitle: {
    color: "#111",
    fontFamily: "MSW98UIBold",
    fontSize: 10,
  },
  copilotConfirmBody: {
    flexGrow: 1,
    alignItems: "center",
    gap: 9,
    padding: 14,
    paddingBottom: 18,
  },
  copilotWarning: { width: 32, height: 32, resizeMode: "contain" },
  copilotConfirmList: {
    width: "100%",
    padding: 8,
    backgroundColor: "#fff",
    ...inset,
  },
  copilotError: {
    marginHorizontal: 5,
    padding: 5,
    color: "#a00000",
    backgroundColor: "#fff0f0",
    borderWidth: 1,
    borderColor: "#a00000",
    fontFamily: "MSW98UI",
    fontSize: 10,
  },
  copilotFooter: {
    minHeight: 43,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: "#808080",
  },
  copilotSpacer: { flex: 1, minWidth: 8 },
  modalShade: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    backgroundColor: "#0007",
  },
  modalLayer: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 100,
    elevation: 100,
  },
  dialog: {
    width: 330,
    maxWidth: "95%",
    padding: 3,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  dialogTitle: {
    padding: 5,
    marginBottom: 10,
    backgroundColor: "#000080",
    color: "#fff",
    fontFamily: "MSW98UIBold",
    fontSize: 11,
  },
  dialogLabel: {
    paddingHorizontal: 9,
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
  },
  promptInput: {
    height: 30,
    margin: 9,
    paddingHorizontal: 5,
    backgroundColor: "#fff",
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
    ...inset,
  },
  dialogButtons: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 7,
    padding: 8,
  },
  properties: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#808080",
  },
  propertyText: {
    margin: 5,
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
  },
  context: {
    position: "absolute",
    width: 170,
    padding: 3,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  contextItem: {
    minHeight: 25,
    paddingHorizontal: 10,
    paddingVertical: 5,
    fontFamily: "MSW98UI",
    fontSize: 11,
    color: "#111",
  },
  contextStrong: { fontFamily: "MSW98UIBold" },
  viewer: {
    width: 620,
    height: 430,
    maxWidth: "96%",
    maxHeight: "90%",
    padding: 3,
    backgroundColor: "#c0c0c0",
    ...bevel,
  },
  viewerTitle: {
    height: 29,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 6,
    backgroundColor: "#000080",
  },
  viewerTitleText: {
    flex: 1,
    fontFamily: "MSW98UIBold",
    fontSize: 11,
    color: "#fff",
  },
  editor: {
    flex: 1,
    margin: 3,
    padding: 7,
    backgroundColor: "#fff",
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 12,
    ...inset,
  },
  imageCanvas: {
    flex: 1,
    margin: 3,
    padding: 5,
    backgroundColor: "#808080",
    ...inset,
  },
  previewImage: { width: "100%", height: "100%" },
  unknown: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 20,
  },
});
