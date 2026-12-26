import { SoundPressable } from '../components/sound-pressable';
import { useEffect, useRef, useState } from "react";
import { Directory, File, Paths } from "expo-file-system";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { runMiniChat } from "../lib/chat-client";
import { compileAndRunC } from "../lib/mini-c";
import { publishTerminalEvent } from "../lib/terminal-events";
import { IOS_KEYBOARD_ACCESSORY_ID } from "../lib/keyboard";
import { ProxyTextInput } from "../lib/keyboard-proxy";
import { parseMiniCOutput } from "../lib/llm-output";
import { SaveAsDialog, type SaveAsTarget } from "../components/save-as-dialog";
import { ClassicMenuBar } from "../components/classic-menu-bar";
import type { AppId, AppLanguage } from "./catalog";
import type { AiEngineMode } from "../lib/network-config";
import { playSystemSound } from "../lib/system-sounds";
import { nextAnomalyExposure, terminalAnomalyResponse } from "../lib/burning-one-anomaly";

const icon = require("../../assets/icons/win98/mini-codex.png");
const starter = `#include <stdio.h>\n\nint main() {\n    printf("Hello from Mini Codex!\\n");\n    return 0;\n}\n`;
const workspace = new Directory(Paths.document, "Win98C", "MiniCodex");
const sourceFile = new File(workspace, "main.c");

export function MiniCodexApp({
  language,
  openApp,
  experimentalTextEngine,
  aiEngineMode,
}: {
  language: AppLanguage;
  openApp: (id: AppId) => void;
  experimentalTextEngine: boolean;
  aiEngineMode: AiEngineMode;
}) {
  const anomalyExposure = useRef(0);
  const es = language === "es";
  const [code, setCode] = useState(starter);
  const [proposal, setProposal] = useState("");
  const [instruction, setInstruction] = useState(
    es
      ? "Cambia el mensaje y agrega un bucle que imprima los números del 1 al 5."
      : "Change the message and add a loop that prints the numbers 1 through 5.",
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState(es ? "Listo." : "Ready.");
  const [error, setError] = useState("");
  const [fileUri, setFileUri] = useState<string | null>(null);
  const [fileName, setFileName] = useState("main.c");
  const [windowsFilePath, setWindowsFilePath] = useState("");
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [contextMode, setContextMode] = useState<"edit" | "fresh">("edit");

  useEffect(() => {
    try {
      if (!workspace.exists)
        workspace.create({ intermediates: true, idempotent: true });
      if (sourceFile.exists)
        sourceFile
          .text()
          .then((value) => {
            setCode(value);
            setFileUri(sourceFile.uri);
            setFileName(sourceFile.name);
            setWindowsFilePath("C:\\MiniCodex\\main.c");
          })
          .catch(() => undefined);
    } catch (reason) {
      queueMicrotask(() => setError(String(reason)));
    }
  }, []);

  const writeFile = (target: File, displayPath: string) => {
    try {
      if (!target.exists) target.create();
      target.write(code);
      setFileUri(target.uri);
      setFileName(target.name);
      setWindowsFilePath(displayPath);
      setSaveAsOpen(false);
      setStatus(`${es ? "Guardado en" : "Saved to"} ${displayPath}`);
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      throw reason;
    }
  };
  const saveTo = (target: SaveAsTarget) =>
    writeFile(
      new File(
        target.directory,
        target.name.toLowerCase().endsWith(".c")
          ? target.name
          : `${target.name}.c`,
      ),
      target.windowsPath.toLowerCase().endsWith(".c")
        ? target.windowsPath
        : `${target.windowsPath}.c`,
    );
  const save = () => {
    if (!fileUri) {
      setSaveAsOpen(true);
      return;
    }
    writeFile(new File(fileUri), windowsFilePath);
  };
  const newFile = () => {
    setCode(starter);
    setProposal("");
    setFileUri(null);
    setFileName("main.c");
    setWindowsFilePath("");
    setStatus(es ? "Nuevo archivo sin guardar." : "New unsaved file.");
    setError("");
  };

  const askQwen = async () => {
    if (!instruction.trim() || busy) return;
    setBusy(true);
    setError("");
    setProposal("");
    setProgress(0);
    setStatus(es ? "Qwen está editando una copia…" : "Qwen is editing a copy…");
    const limits =
      "The available Mini C subset supports #include, signed/unsigned numeric variables, multiple declarations, printf, puts, scanf with &variable, assignments, arithmetic, bitwise operators, comparisons, if/else, while, for, break, continue, ++, --, return, and common math/string scalar functions. It does not yet support arrays, structs, user-defined functions, malloc or file I/O.";
    const sourceContext =
      contextMode === "edit"
        ? `\n\nCURRENT SOURCE (modify this exact program):\n${code}`
        : "\n\nSTART A NEW PROGRAM. Do not reuse code, names, strings or structure from an earlier program.";
    const request = `You are Mini Codex in a 1998 C IDE. ${contextMode === "edit" ? "Modify the complete source according to the request." : "Create a complete new program only from the request."} ${limits} Return ONLY the complete C source, no markdown and no explanation.\n\nREQUEST:\n${instruction.trim()}${sourceContext}`;
    const exposure = nextAnomalyExposure(anomalyExposure.current, instruction);
    anomalyExposure.current = exposure;
    try {
      const interruption = terminalAnomalyResponse(exposure, language);
      if (interruption) throw new Error(interruption);
      const answer = await runMiniChat({
        endpoint: "local://qwen3-vl-2b",
        model: "qwen3-vl:2b",
        language,
        messages: [{ role: "user", content: request }],
        onLoadProgress: setProgress,
        anomalyExposure: exposure,
      });
      let next = parseMiniCOutput(answer);
      if (!/(?:int|void)\s+main\s*\(/.test(next))
        throw new Error(
          es
            ? "Qwen no devolvió un programa C completo."
            : "Qwen did not return a complete C program.",
        );
      const validation = compileAndRunC(next);
      if (validation.exitCode !== 0 && validation.diagnostics.length) {
        setStatus(es ? "Mini C encontró errores; Qwen está reparando con diagnósticos reales…" : "Mini C found errors; Qwen is repairing from deterministic diagnostics…");
        const repairRequest = `Repair this complete Mini C program using the compiler diagnostics. Do not change the user's requested behavior. Return ONLY the entire corrected C source.\n\nDIAGNOSTIC TYPE: ${validation.diagnosticKind ?? "error"}\nDIAGNOSTICS:\n${validation.diagnostics.join("\n")}\n\nSOURCE:\n${next}`;
        const repairedAnswer = await runMiniChat({ endpoint: "local://qwen3-vl-2b", model: "qwen3-vl:2b", language, messages: [{ role: "user", content: repairRequest }], onLoadProgress: setProgress, anomalyExposure: exposure });
        const repaired = parseMiniCOutput(repairedAnswer);
        const repairedValidation = compileAndRunC(repaired);
        if (repairedValidation.exitCode !== 0) throw new Error(`${es ? "La reparación todavía falla" : "The repaired program still fails"}: ${repairedValidation.diagnostics.join("; ")}`);
        next = repaired;
      }
      setProposal(next);
      setStatus(
        es
          ? "Cambio propuesto. Revísalo antes de aplicar."
          : "Change proposed. Review it before applying.",
      );
      void playSystemSound("tada");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      setStatus(es ? "Falló la generación." : "Generation failed.");
      void playSystemSound("error");
    } finally {
      setBusy(false);
    }
  };

  const run = () => {
    save();
    const result = compileAndRunC(code);
    const diagnostics = result.diagnostics
      .map(
        (message) => `mini-cc: ${result.diagnosticKind ?? "error"}: ${message}`,
      )
      .join("\n");
    publishTerminalEvent({
      command: `MINICC ${windowsFilePath || `C:\\MiniCodex\\${fileName}`}`,
      output: result.inputRequest
        ? ""
        : [
            result.output,
            diagnostics,
            `Program exited with code ${result.exitCode}.`,
          ]
            .filter(Boolean)
            .join("\n"),
      error: result.exitCode !== 0,
      cSource: result.inputRequest ? code : undefined,
    });
    openApp("terminal");
  };

  return (
    <View style={styles.root}>
      <ClassicMenuBar menus={[
        { id: "file", label: es ? "Archivo" : "File", items: [
          { label: es ? "Nuevo" : "New", shortcut: "Ctrl+N", onPress: newFile },
          { separator: true, label: "" },
          { label: es ? "Guardar" : "Save", shortcut: "Ctrl+S", onPress: save },
          { label: es ? "Guardar como…" : "Save As…", onPress: () => setSaveAsOpen(true) },
        ] },
        { id: "view", label: es ? "Ver" : "View" },
        { id: "help", label: es ? "Ayuda" : "Help" },
      ]} />
      <View style={styles.toolbar}>
        <Image source={icon} style={styles.toolIcon} />
        <Text style={styles.brand}>MINI CODEX C IDE</Text>
        <SoundPressable onPress={run} style={styles.button}>
          <Text style={styles.buttonText}>
            {es ? "Compilar y ejecutar" : "Build & Run"}
          </Text>
        </SoundPressable>
      </View>
      <View style={styles.main}>
        <View style={styles.explorer}>
          <Text style={styles.panelTitle}>
            {es ? "EXPLORADOR" : "EXPLORER"}
          </Text>
          <View style={styles.treeRow}>
            <Image source={icon} style={styles.fileIcon} />
            <Text style={styles.treeText}>MiniCodex</Text>
          </View>
          <View style={styles.treeChild}>
            <Text style={styles.cBadge}>C</Text>
            <Text style={styles.treeText}>{fileName}</Text>
          </View>
          <View style={styles.info}>
            <Text style={styles.infoText}>
              {es ? "Espacio aislado" : "Sandboxed workspace"}
            </Text>
            <Text numberOfLines={2} style={styles.infoText}>
              {windowsFilePath || (es ? "Sin guardar" : "Unsaved")}
            </Text>
          </View>
        </View>
        <View style={styles.editorPane}>
          <View style={styles.tab}>
            <Text style={styles.tabText}>{fileName}</Text>
          </View>
          <ScrollView
            style={styles.editorScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.editorRow}>
              <Text style={styles.lineNumbers}>
                {Array.from(
                  { length: Math.max(20, code.split("\n").length) },
                  (_, index) => index + 1,
                ).join("\n")}
              </Text>
              <ProxyTextInput
                inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID}
                multiline
                autoCapitalize="none"
                autoCorrect={false}
                value={code}
                onChangeText={setCode}
                textAlignVertical="top"
                style={styles.editor}
              />
            </View>
          </ScrollView>
        </View>
      </View>
      <View style={styles.aiPanel}>
        <View style={styles.aiTitleRow}>
          <Text style={styles.panelTitle}>QWEN MINI CODER</Text>
          <Text style={styles.aiState}>
            {busy
              ? progress > 0 && progress < 100
                ? `${Math.round(progress)}%`
                : "THINKING"
              : proposal
                ? "REVIEW"
                : "READY"}
          </Text>
        </View>
        <View style={styles.contextRow}>
          <SoundPressable
            disabled={busy}
            onPress={() => setContextMode("edit")}
            style={[
              styles.contextButton,
              contextMode === "edit" && styles.contextActive,
            ]}
          >
            <Text style={styles.contextText}>
              {es ? "Editar actual" : "Edit current"}
            </Text>
          </SoundPressable>
          <SoundPressable
            disabled={busy}
            onPress={() => {
              setContextMode("fresh");
              setProposal("");
              setInstruction("");
              setStatus(
                es
                  ? "Conversación limpia: no se enviará el código anterior."
                  : "Clean conversation: previous source will not be sent.",
              );
            }}
            style={[
              styles.contextButton,
              contextMode === "fresh" && styles.contextActive,
            ]}
          >
            <Text style={styles.contextText}>
              {es ? "Nueva conversación" : "New conversation"}
            </Text>
          </SoundPressable>
          <Text style={styles.contextHint}>
            {contextMode === "edit"
              ? es
                ? "Incluye main.c"
                : "Includes main.c"
              : es
                ? "Sin contexto anterior"
                : "No previous context"}
          </Text>
        </View>
        <View style={styles.promptRow}>
          <ProxyTextInput
            inputAccessoryViewID={IOS_KEYBOARD_ACCESSORY_ID}
            multiline
            value={instruction}
            onChangeText={setInstruction}
            editable={!busy}
            placeholder={es ? "Describe el cambio…" : "Describe the change…"}
            placeholderTextColor="#666"
            style={styles.prompt}
          />
          <SoundPressable
            disabled={busy || !instruction.trim()}
            onPress={() => void askQwen()}
            style={[styles.askButton, busy && styles.disabled]}
          >
            <Text style={styles.buttonText}>
              {contextMode === "edit"
                ? es
                  ? "Proponer cambio"
                  : "Propose edit"
                : es
                  ? "Crear programa"
                  : "Create program"}
            </Text>
          </SoundPressable>
        </View>
        {!!proposal && (
          <View style={styles.review}>
            <ScrollView style={styles.reviewCode}>
              <Text selectable style={styles.reviewText}>
                {proposal}
              </Text>
            </ScrollView>
            <View style={styles.reviewActions}>
              <SoundPressable
                onPress={() => {
                  setCode(proposal);
                  setProposal("");
                  setStatus(
                    es
                      ? "Cambio aplicado. Aún no se ha ejecutado."
                      : "Edit applied. It has not run yet.",
                  );
                }}
                style={styles.button}
              >
                <Text style={styles.buttonText}>
                  {es ? "Aplicar" : "Apply"}
                </Text>
              </SoundPressable>
              <SoundPressable onPress={() => setProposal("")} style={styles.button}>
                <Text style={styles.buttonText}>
                  {es ? "Descartar" : "Discard"}
                </Text>
              </SoundPressable>
            </View>
          </View>
        )}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.status}>
        <Text numberOfLines={1} style={styles.statusText}>
          {status}
        </Text>
        <Text style={styles.statusText}>
          Mini C · {aiEngineMode === 'lan' ? 'LAN WRAPPER' : experimentalTextEngine ? "Qwen2.5 3B EXP" : "Qwen3-VL 2B"}
        </Text>
      </View>
      <SaveAsDialog
        key={`${saveAsOpen}-${fileName}`}
        visible={saveAsOpen}
        language={language}
        defaultName={fileName}
        onCancel={() => setSaveAsOpen(false)}
        onSave={saveTo}
      />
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
  borderTopColor: "#707070",
  borderLeftColor: "#707070",
  borderRightWidth: 2,
  borderBottomWidth: 2,
  borderRightColor: "#fff",
  borderBottomColor: "#fff",
} as const;
const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#c0c0c0" },
  toolbar: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    padding: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#808080",
  },
  toolIcon: { width: 24, height: 24 },
  brand: { flex: 1, color: "#000080", fontFamily: "MSW98UIBold", fontSize: 12 },
  button: {
    ...bevel,
    minHeight: 27,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    backgroundColor: "#c0c0c0",
  },
  buttonText: { color: "#111", fontFamily: "MSW98UIBold", fontSize: 10 },
  main: { flex: 1, flexDirection: "row", margin: 4, gap: 3 },
  explorer: { ...inset, width: 138, padding: 5, backgroundColor: "#fff" },
  panelTitle: { color: "#333", fontFamily: "MSW98UIBold", fontSize: 9 },
  treeRow: { marginTop: 8, flexDirection: "row", alignItems: "center", gap: 4 },
  treeChild: {
    marginTop: 5,
    marginLeft: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  fileIcon: { width: 18, height: 18 },
  cBadge: {
    width: 16,
    height: 16,
    color: "#fff",
    backgroundColor: "#000080",
    fontFamily: "MSW98UIBold",
    fontSize: 10,
    textAlign: "center",
  },
  treeText: { color: "#111", fontFamily: "MSW98UI", fontSize: 10 },
  info: {
    marginTop: "auto",
    paddingTop: 7,
    borderTopWidth: 1,
    borderTopColor: "#c0c0c0",
  },
  infoText: { color: "#555", fontFamily: "MSW98UI", fontSize: 8 },
  editorPane: { ...inset, flex: 1, backgroundColor: "#fff" },
  tab: {
    ...bevel,
    alignSelf: "flex-start",
    minWidth: 82,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: "#d4d0c8",
  },
  tabText: { color: "#111", fontFamily: "MSW98UI", fontSize: 9 },
  editorScroll: { flex: 1, backgroundColor: "#fff" },
  editorRow: { minHeight: 300, flexDirection: "row" },
  lineNumbers: {
    minWidth: 29,
    padding: 6,
    color: "#666",
    backgroundColor: "#e8e8e8",
    fontFamily: "MSW98UI",
    fontSize: 10,
    lineHeight: 14,
    textAlign: "right",
  },
  editor: {
    flex: 1,
    minHeight: 300,
    padding: 6,
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 10,
    lineHeight: 14,
    outlineStyle: "none",
  } as never,
  aiPanel: {
    ...inset,
    maxHeight: 245,
    margin: 4,
    marginTop: 0,
    padding: 5,
    gap: 4,
    backgroundColor: "#d4d0c8",
  },
  aiTitleRow: { flexDirection: "row", justifyContent: "space-between" },
  aiState: { color: "#08752b", fontFamily: "MSW98UIBold", fontSize: 9 },
  contextRow: { minHeight: 25, flexDirection: "row", alignItems: "center", gap: 4 },
  contextButton: { ...bevel, minHeight: 23, justifyContent: "center", paddingHorizontal: 6, backgroundColor: "#c0c0c0" },
  contextActive: { ...inset, backgroundColor: "#aaa" },
  contextText: { color: "#111", fontFamily: "MSW98UI", fontSize: 8 },
  contextHint: { flex: 1, color: "#555", fontFamily: "MSW98UI", fontSize: 8, textAlign: "right" },
  promptRow: { flexDirection: "row", gap: 5 },
  prompt: {
    ...inset,
    flex: 1,
    minHeight: 45,
    maxHeight: 75,
    padding: 5,
    color: "#111",
    backgroundColor: "#fff",
    fontFamily: "MSW98UI",
    fontSize: 10,
    textAlignVertical: "top",
  },
  askButton: {
    ...bevel,
    width: 98,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    backgroundColor: "#c0c0c0",
  },
  disabled: { opacity: 0.45 },
  review: { height: 104, flexDirection: "row", gap: 5 },
  reviewCode: { ...inset, flex: 1, padding: 4, backgroundColor: "#ffffe1" },
  reviewText: {
    color: "#111",
    fontFamily: "MSW98UI",
    fontSize: 9,
    lineHeight: 12,
  },
  reviewActions: { width: 76, gap: 4 },
  error: {
    marginHorizontal: 4,
    padding: 4,
    color: "#a00000",
    backgroundColor: "#fff0f0",
    fontFamily: "MSW98UI",
    fontSize: 9,
  },
  status: {
    ...inset,
    minHeight: 23,
    margin: 4,
    marginTop: 0,
    paddingHorizontal: 5,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusText: { color: "#333", fontFamily: "MSW98UI", fontSize: 8 },
});
