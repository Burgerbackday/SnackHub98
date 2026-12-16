import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { SoundPressable } from '../components/sound-pressable';
import type { AppLanguage } from './catalog';

// ─── Types ───────────────────────────────────────────────────────────────────

type CellState = {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  question: boolean;
  adjacent: number; // 0-8
};

type GameStatus = 'idle' | 'playing' | 'won' | 'lost';

type Difficulty = 'beginner' | 'intermediate' | 'expert' | 'custom';

const DIFFICULTIES: Record<Difficulty, { rows: number; cols: number; mines: number; label: string; labelEs: string }> = {
  beginner:     { rows: 9,  cols: 9,  mines: 10, label: 'Beginner',     labelEs: 'Principiante' },
  intermediate: { rows: 16, cols: 16, mines: 40, label: 'Intermediate', labelEs: 'Intermedio' },
  expert:       { rows: 16, cols: 30, mines: 99, label: 'Expert',       labelEs: 'Experto' },
  custom:       { rows: 9,  cols: 9,  mines: 10, label: 'Custom',       labelEs: 'Personalizado' },
};

// Number colors matching original Winmine
const NUMBER_COLORS: Record<number, string> = {
  1: '#0000ff',
  2: '#007b00',
  3: '#ff0000',
  4: '#00007b',
  5: '#7b0000',
  6: '#007b7b',
  7: '#000000',
  8: '#7b7b7b',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

function buildBoard(rows: number, cols: number): CellState[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false, revealed: false, flagged: false, question: false, adjacent: 0,
    })),
  );
}

function placeMines(board: CellState[][], mines: number, firstRow: number, firstCol: number): CellState[][] {
  const rows = board.length;
  const cols = board[0].length;
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  // Forbidden: 3x3 around first click
  const forbidden = new Set<string>();
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const r = firstRow + dr;
      const c = firstCol + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) forbidden.add(`${r},${c}`);
    }
  }
  let placed = 0;
  while (placed < mines) {
    const r = Math.floor(Math.random() * rows);
    const c = Math.floor(Math.random() * cols);
    const key = `${r},${c}`;
    if (!next[r][c].mine && !forbidden.has(key)) {
      next[r][c].mine = true;
      placed += 1;
    }
  }
  // Compute adjacency
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (next[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && next[nr][nc].mine) count += 1;
        }
      }
      next[r][c].adjacent = count;
    }
  }
  return next;
}

function floodReveal(board: CellState[][], startRow: number, startCol: number): CellState[][] {
  const rows = board.length;
  const cols = board[0].length;
  const next = board.map((row) => row.map((cell) => ({ ...cell })));
  const queue: [number, number][] = [[startRow, startCol]];
  const visited = new Set<string>([`${startRow},${startCol}`]);
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (next[r][c].flagged || next[r][c].question) continue;
    next[r][c].revealed = true;
    if (next[r][c].adjacent === 0 && !next[r][c].mine) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = r + dr;
          const nc = c + dc;
          const key = `${nr},${nc}`;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited.has(key) && !next[nr][nc].revealed && !next[nr][nc].mine) {
            visited.add(key);
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
  return next;
}

function chord(board: CellState[][], row: number, col: number): CellState[][] | null {
  const cell = board[row][col];
  if (!cell.revealed || cell.adjacent === 0) return null;
  const rows = board.length;
  const cols = board[0].length;
  // Count flags around cell
  let flagCount = 0;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc].flagged) flagCount += 1;
    }
  }
  if (flagCount !== cell.adjacent) return null;
  let next = board.map((r) => r.map((c) => ({ ...c })));
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = row + dr;
      const nc = col + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !next[nr][nc].revealed && !next[nr][nc].flagged) {
        if (next[nr][nc].mine) return null; // Will hit a mine
        next = floodReveal(next, nr, nc);
      }
    }
  }
  return next;
}

function checkWin(board: CellState[][]): boolean {
  for (const row of board) {
    for (const cell of row) {
      if (!cell.mine && !cell.revealed) return false;
    }
  }
  return true;
}

function countFlags(board: CellState[][]): number {
  let count = 0;
  for (const row of board) for (const cell of row) if (cell.flagged) count += 1;
  return count;
}

function revealAllMines(board: CellState[][], triggerRow: number, triggerCol: number): CellState[][] {
  return board.map((row, r) =>
    row.map((cell, c) => {
      if (cell.mine && !cell.flagged) return { ...cell, revealed: true };
      if (!cell.mine && cell.flagged) return { ...cell, revealed: true }; // wrong flag
      if (r === triggerRow && c === triggerCol) return { ...cell, revealed: true };
      return { ...cell };
    }),
  );
}

function formatCounter(value: number): string {
  const clamped = Math.max(-99, Math.min(999, value));
  if (clamped < 0) return `-${Math.abs(clamped).toString().padStart(2, '0')}`;
  return clamped.toString().padStart(3, '0');
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/** 7-segment LED display matching Win98 Minesweeper style */
function LedDisplay({ value, digits = 3 }: { value: number; digits?: number }) {
  const str = formatCounter(value).slice(-digits).padStart(digits, '0');
  return (
    <View style={styles.ledDisplay}>
      {str.split('').map((ch, i) => (
        <LedDigit key={i} ch={ch} />
      ))}
    </View>
  );
}

function LedDigit({ ch }: { ch: string }) {
  // 7-segment: segments a-g
  // a=top, b=top-right, c=bottom-right, d=bottom, e=bottom-left, f=top-left, g=middle
  type Seg = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';
  const SEGMENTS: Record<string, Seg[]> = {
    '0': ['a', 'b', 'c', 'd', 'e', 'f'],
    '1': ['b', 'c'],
    '2': ['a', 'b', 'd', 'e', 'g'],
    '3': ['a', 'b', 'c', 'd', 'g'],
    '4': ['b', 'c', 'f', 'g'],
    '5': ['a', 'c', 'd', 'f', 'g'],
    '6': ['a', 'c', 'd', 'e', 'f', 'g'],
    '7': ['a', 'b', 'c'],
    '8': ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
    '9': ['a', 'b', 'c', 'd', 'f', 'g'],
    '-': ['g'],
    ' ': [],
  };
  const on = new Set<Seg>(SEGMENTS[ch] ?? []);
  const W = 13; const H = 23; const T = 2; const PAD = 1;
  const seg = (s: Seg) => on.has(s) ? '#ff0000' : '#3a0000';
  return (
    <View style={{ width: W, height: H, backgroundColor: '#000' }}>
      {/* a - top */}
      <View style={{ position: 'absolute', left: PAD + T, top: PAD, width: W - 2 * PAD - 2 * T, height: T, backgroundColor: seg('a') }} />
      {/* b - top-right */}
      <View style={{ position: 'absolute', right: PAD, top: PAD + T, width: T, height: (H - 2 * PAD - 3 * T) / 2, backgroundColor: seg('b') }} />
      {/* c - bottom-right */}
      <View style={{ position: 'absolute', right: PAD, top: PAD + T + (H - 2 * PAD - 3 * T) / 2 + T, width: T, height: (H - 2 * PAD - 3 * T) / 2, backgroundColor: seg('c') }} />
      {/* d - bottom */}
      <View style={{ position: 'absolute', left: PAD + T, bottom: PAD, width: W - 2 * PAD - 2 * T, height: T, backgroundColor: seg('d') }} />
      {/* e - bottom-left */}
      <View style={{ position: 'absolute', left: PAD, top: PAD + T + (H - 2 * PAD - 3 * T) / 2 + T, width: T, height: (H - 2 * PAD - 3 * T) / 2, backgroundColor: seg('e') }} />
      {/* f - top-left */}
      <View style={{ position: 'absolute', left: PAD, top: PAD + T, width: T, height: (H - 2 * PAD - 3 * T) / 2, backgroundColor: seg('f') }} />
      {/* g - middle */}
      <View style={{ position: 'absolute', left: PAD + T, top: PAD + T + (H - 2 * PAD - 3 * T) / 2, width: W - 2 * PAD - 2 * T, height: T, backgroundColor: seg('g') }} />
    </View>
  );
}

/** Smiley reset button in Win98 style */
function SmileyButton({ status, onPress, pressing }: { status: GameStatus; onPress: () => void; pressing: boolean }) {
  return (
    <SoundPressable onPress={onPress} style={[styles.smileyBtn, pressing && styles.smileyBtnPressed]}>
      <SmileyFace status={status} pressing={pressing} />
    </SoundPressable>
  );
}

function SmileyFace({ status, pressing }: { status: GameStatus; pressing: boolean }) {
  // Draw the Win98 smiley in React Native primitives
  const size = 16;
  const isWon = status === 'won';
  const isLost = status === 'lost';
  const isOhFace = pressing; // O-mouth when pressing a cell

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Face circle - yellow */}
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: '#ffff00', borderWidth: 1, borderColor: '#000' }} />

      {isLost ? (
        // Dead face: X eyes
        <>
          <View style={{ position: 'absolute', top: 4, left: 2, width: 4, height: 4 }}>
            <View style={{ position: 'absolute', left: 0, top: 1, width: 4, height: 1, backgroundColor: '#000', transform: [{ rotate: '45deg' }] }} />
            <View style={{ position: 'absolute', left: 0, top: 1, width: 4, height: 1, backgroundColor: '#000', transform: [{ rotate: '-45deg' }] }} />
          </View>
          <View style={{ position: 'absolute', top: 4, right: 2, width: 4, height: 4 }}>
            <View style={{ position: 'absolute', left: 0, top: 1, width: 4, height: 1, backgroundColor: '#000', transform: [{ rotate: '45deg' }] }} />
            <View style={{ position: 'absolute', left: 0, top: 1, width: 4, height: 1, backgroundColor: '#000', transform: [{ rotate: '-45deg' }] }} />
          </View>
          {/* Wavy sad mouth */}
          <View style={{ position: 'absolute', bottom: 3, left: 3, width: 10, height: 3, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, borderBottomWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#000' }} />
        </>
      ) : isWon ? (
        // Cool face: sunglasses
        <>
          <View style={{ position: 'absolute', top: 5, left: 2, right: 2, height: 3, backgroundColor: '#000', borderRadius: 1 }} />
          <View style={{ position: 'absolute', top: 5, left: 1, width: 5, height: 3, backgroundColor: '#000', borderRadius: 1 }} />
          <View style={{ position: 'absolute', top: 5, right: 1, width: 5, height: 3, backgroundColor: '#000', borderRadius: 1 }} />
          {/* Smile */}
          <View style={{ position: 'absolute', bottom: 3, left: 3, width: 10, height: 3, borderTopLeftRadius: 2, borderTopRightRadius: 2, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#000' }} />
        </>
      ) : isOhFace ? (
        // O-face: dot eyes, oval mouth
        <>
          <View style={{ position: 'absolute', top: 5, left: 4, width: 2, height: 2, backgroundColor: '#000', borderRadius: 1 }} />
          <View style={{ position: 'absolute', top: 5, right: 4, width: 2, height: 2, backgroundColor: '#000', borderRadius: 1 }} />
          <View style={{ position: 'absolute', bottom: 3, left: 5, width: 6, height: 4, borderRadius: 3, borderWidth: 1, borderColor: '#000' }} />
        </>
      ) : (
        // Normal smile face
        <>
          <View style={{ position: 'absolute', top: 5, left: 4, width: 2, height: 2, backgroundColor: '#000', borderRadius: 1 }} />
          <View style={{ position: 'absolute', top: 5, right: 4, width: 2, height: 2, backgroundColor: '#000', borderRadius: 1 }} />
          {/* Smile arc */}
          <View style={{ position: 'absolute', bottom: 3, left: 3, width: 10, height: 4, borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, borderBottomWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#000' }} />
        </>
      )}
    </View>
  );
}

/** Individual board cell */
function Cell({
  cell,
  revealed,
  lost,
  triggerCell,
  row,
  col,
  onReveal,
  onFlag,
  onChord,
  onPressIn,
  onPressOut,
  size,
}: {
  cell: CellState;
  revealed: boolean;
  lost: boolean;
  triggerCell: [number, number] | null;
  row: number;
  col: number;
  onReveal: (r: number, c: number) => void;
  onFlag: (r: number, c: number) => void;
  onChord: (r: number, c: number) => void;
  onPressIn: () => void;
  onPressOut: () => void;
  size: number;
}) {
  const isDetonated = lost && cell.mine && !cell.flagged && triggerCell?.[0] === row && triggerCell?.[1] === col;
  const isWrongFlag = lost && !cell.mine && cell.flagged;
  const isMineRevealed = lost && cell.mine && !cell.flagged && !isDetonated;

  if (cell.revealed || (lost && cell.mine && !cell.flagged)) {
    // Revealed state
    return (
      <SoundPressable
        disabled={cell.revealed && !cell.mine && cell.adjacent > 0}
        onPress={() => { if (cell.revealed && !cell.mine) onChord(row, col); }}
        style={[
          styles.cellRevealed,
          { width: size, height: size },
          isDetonated && styles.cellDetonated,
        ]}
      >
        {isWrongFlag ? (
          // Wrong flag: show flag with X
          <WrongFlagIcon size={size} />
        ) : isMineRevealed || isDetonated ? (
          // Mine icon
          <MineIcon size={size} detonated={isDetonated} />
        ) : cell.adjacent > 0 ? (
          <Text style={[styles.cellNumber, { fontSize: size * 0.56, color: NUMBER_COLORS[cell.adjacent] ?? '#000' }]}>
            {cell.adjacent}
          </Text>
        ) : null}
      </SoundPressable>
    );
  }

  // Unrevealed state
  return (
    <SoundPressable
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      onPress={() => { if (cell.flagged || cell.question) return; onReveal(row, col); }}
      onLongPress={() => onFlag(row, col)}
      delayLongPress={300}
      style={[styles.cellHidden, { width: size, height: size }]}
    >
      {cell.flagged ? (
        <FlagIcon size={size} />
      ) : cell.question ? (
        <Text style={[styles.questionMark, { fontSize: size * 0.6 }]}>?</Text>
      ) : null}
    </SoundPressable>
  );
}

/** Mine icon — classic black mine with spikes */
function MineIcon({ size, detonated }: { size: number; detonated?: boolean }) {
  const s = size * 0.52;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Body */}
      <View style={{ width: s, height: s, borderRadius: s / 2, backgroundColor: '#000' }} />
      {/* Spikes: horizontal, vertical, diagonals */}
      {[0, 45, 90, 135].map((angle) => (
        <View key={angle} style={{
          position: 'absolute', left: (size - s * 1.3) / 2, top: (size - 2) / 2,
          width: s * 1.3, height: 2, backgroundColor: '#000',
          transform: [{ rotate: `${angle}deg` }],
        }} />
      ))}
      {/* White highlight */}
      <View style={{ position: 'absolute', left: size / 2 - s * 0.18, top: size / 2 - s * 0.3, width: s * 0.22, height: s * 0.22, backgroundColor: '#fff', borderRadius: s * 0.11 }} />
    </View>
  );
}

/** Flag icon — red flag on a pole */
function FlagIcon({ size }: { size: number }) {
  const scale = size / 16;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Flag (red triangle / rectangle) */}
      <View style={{ position: 'absolute', left: size * 0.35, top: size * 0.15, width: size * 0.38, height: size * 0.3, backgroundColor: '#ff0000' }} />
      {/* Pole */}
      <View style={{ position: 'absolute', left: size * 0.35 - 1 * scale, top: size * 0.15, width: Math.max(1, 1 * scale), height: size * 0.6, backgroundColor: '#000' }} />
      {/* Base */}
      <View style={{ position: 'absolute', bottom: size * 0.18, left: size * 0.2, right: size * 0.2, height: Math.max(1, 1 * scale), backgroundColor: '#000' }} />
    </View>
  );
}

/** Wrong flag icon — flag with an X over it */
function WrongFlagIcon({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <FlagIcon size={size} />
      {/* Red X */}
      <View style={{ position: 'absolute', left: size * 0.1, top: size * 0.1, width: size * 0.8, height: size * 0.8 }}>
        <View style={{ position: 'absolute', left: 0, top: '45%', width: '100%', height: 2, backgroundColor: '#ff0000', transform: [{ rotate: '45deg' }] }} />
        <View style={{ position: 'absolute', left: 0, top: '45%', width: '100%', height: 2, backgroundColor: '#ff0000', transform: [{ rotate: '-45deg' }] }} />
      </View>
    </View>
  );
}

// ─── Custom difficulty dialog ─────────────────────────────────────────────────

function CustomDialog({
  language,
  onConfirm,
  onCancel,
}: {
  language: AppLanguage;
  onConfirm: (rows: number, cols: number, mines: number) => void;
  onCancel: () => void;
}) {
  const es = language === 'es';
  const [rows, setRows] = useState(16);
  const [cols, setCols] = useState(16);
  const [mines, setMines] = useState(40);

  const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

  return (
    <View style={styles.dialogShade}>
      <View style={styles.dialog}>
        <View style={styles.dialogTitle}>
          <Text style={styles.dialogTitleText}>{es ? 'Personalizado' : 'Custom Field'}</Text>
        </View>
        <View style={styles.dialogBody}>
          {([
            [es ? 'Filas (1-24):' : 'Height (1-24):', rows, (v: number) => setRows(clamp(v, 1, 24))],
            [es ? 'Columnas (1-30):' : 'Width (1-30):', cols, (v: number) => setCols(clamp(v, 1, 30))],
            [es ? 'Minas (1-668):' : 'Mines (1-668):', mines, (v: number) => setMines(clamp(v, 1, 668))],
          ] as [string, number, (v: number) => void][]).map(([label, val, setter]) => (
            <View key={label} style={styles.dialogRow}>
              <Text style={styles.dialogLabel}>{label}</Text>
              <View style={styles.dialogStepper}>
                <SoundPressable onPress={() => setter(val - 1)} style={styles.stepBtn}><Text style={styles.stepText}>-</Text></SoundPressable>
                <Text style={styles.stepValue}>{val}</Text>
                <SoundPressable onPress={() => setter(val + 1)} style={styles.stepBtn}><Text style={styles.stepText}>+</Text></SoundPressable>
              </View>
            </View>
          ))}
        </View>
        <View style={styles.dialogButtons}>
          <SoundPressable onPress={() => onConfirm(rows, cols, Math.min(mines, rows * cols - 1))} style={styles.dialogBtn}>
            <Text style={styles.dialogBtnText}>OK</Text>
          </SoundPressable>
          <SoundPressable onPress={onCancel} style={styles.dialogBtn}>
            <Text style={styles.dialogBtnText}>{es ? 'Cancelar' : 'Cancel'}</Text>
          </SoundPressable>
        </View>
      </View>
    </View>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function MinesweeperApp({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const es = language === 'es';

  const [difficulty, setDifficulty] = useState<Difficulty>('beginner');
  const [config, setConfig] = useState(DIFFICULTIES.beginner);
  const [board, setBoard] = useState<CellState[][]>(() => buildBoard(DIFFICULTIES.beginner.rows, DIFFICULTIES.beginner.cols));
  const [status, setStatus] = useState<GameStatus>('idle');
  const [triggerCell, setTriggerCell] = useState<[number, number] | null>(null);
  const [seconds, setSeconds] = useState(0);
  const [pressingCell, setPressingCell] = useState(false);
  const [showCustom, setShowCustom] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const minesLeft = config.mines - countFlags(board);

  // Timer
  useEffect(() => {
    if (status === 'playing') {
      timerRef.current = setInterval(() => setSeconds((s) => Math.min(999, s + 1)), 1000);
    } else {
      if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [status]);

  const startNew = useCallback((diff?: Difficulty, customCfg?: { rows: number; cols: number; mines: number }) => {
    const d = diff ?? difficulty;
    const cfg = customCfg ?? (d === 'custom' ? config : DIFFICULTIES[d]);
    setDifficulty(d);
    setConfig({ ...DIFFICULTIES[d], ...cfg });
    setBoard(buildBoard(cfg.rows, cfg.cols));
    setStatus('idle');
    setSeconds(0);
    setTriggerCell(null);
    setPressingCell(false);
  }, [config, difficulty]);

  const handleReveal = useCallback((row: number, col: number) => {
    setBoard((prev) => {
      const cell = prev[row][col];
      if (cell.revealed || cell.flagged || cell.question) return prev;

      let next = prev;

      // First click: place mines
      if (status === 'idle') {
        next = placeMines(prev, config.mines, row, col);
        setStatus('playing');
      }

      next = floodReveal(next, row, col);

      if (next[row][col].mine) {
        // Hit a mine
        const exploded = revealAllMines(next, row, col);
        setTriggerCell([row, col]);
        setStatus('lost');
        return exploded;
      }

      if (checkWin(next)) {
        setStatus('won');
        // Auto-flag remaining mines on win
        const flagged = next.map((r) => r.map((c) => c.mine ? { ...c, flagged: true } : { ...c }));
        return flagged;
      }

      return next;
    });
  }, [config.mines, status]);

  const handleFlag = useCallback((row: number, col: number) => {
    if (status === 'won' || status === 'lost') return;
    setBoard((prev) => {
      const cell = prev[row][col];
      if (cell.revealed) return prev;
      const next = prev.map((r) => r.map((c) => ({ ...c })));
      if (!cell.flagged && !cell.question) {
        next[row][col].flagged = true;
      } else if (cell.flagged) {
        next[row][col].flagged = false;
        next[row][col].question = true;
      } else {
        next[row][col].question = false;
      }
      return next;
    });
  }, [status]);

  const handleChord = useCallback((row: number, col: number) => {
    if (status !== 'playing') return;
    setBoard((prev) => {
      const result = chord(prev, row, col);
      if (!result) return prev;
      // Check if any mine was hit
      let hitMine: [number, number] | null = null;
      for (let r = 0; r < result.length; r++) {
        for (let c = 0; c < result[r].length; c++) {
          if (result[r][c].revealed && result[r][c].mine) { hitMine = [r, c]; break; }
        }
        if (hitMine) break;
      }
      if (hitMine) {
        const exploded = revealAllMines(result, hitMine[0], hitMine[1]);
        setTriggerCell(hitMine);
        setStatus('lost');
        return exploded;
      }
      if (checkWin(result)) {
        setStatus('won');
        return result.map((row) => row.map((cell) => cell.mine ? { ...cell, flagged: true } : { ...cell }));
      }
      return result;
    });
  }, [status]);

  // Determine cell size: beginner 24px, intermediate 20px, expert 16px
  const cellSize = config.cols <= 9 ? 24 : config.cols <= 16 ? 20 : 16;

  const menuItems = [
    {
      id: 'game', label: es ? 'Juego' : 'Game', items: [
        { label: es ? 'Nueva partida' : 'New Game', shortcut: 'F2', onPress: () => startNew() },
        { label: '', separator: true },
        { label: DIFFICULTIES.beginner[es ? 'labelEs' : 'label'],     onPress: () => { setDifficulty('beginner');     startNew('beginner'); } },
        { label: DIFFICULTIES.intermediate[es ? 'labelEs' : 'label'], onPress: () => { setDifficulty('intermediate'); startNew('intermediate'); } },
        { label: DIFFICULTIES.expert[es ? 'labelEs' : 'label'],       onPress: () => { setDifficulty('expert');       startNew('expert'); } },
        { label: es ? 'Personalizado…' : 'Custom…',                   onPress: () => setShowCustom(true) },
        { label: '', separator: true },
        { label: es ? 'Salir' : 'Exit', onPress: onClose },
      ],
    },
    {
      id: 'help', label: es ? 'Ayuda' : 'Help', items: [
        {
          label: es ? 'Cómo jugar' : 'How to play',
          onPress: () => {/* no-op: rules are shown in status bar */ },
        },
      ],
    },
  ];

  return (
    <View style={styles.root}>
      <ClassicMenuBar menus={menuItems} />

      {/* Panel exterior Win98 */}
      <ScrollView
        style={styles.outerScroll}
        contentContainerStyle={styles.outerContent}
        showsVerticalScrollIndicator
        persistentScrollbar
        nestedScrollEnabled
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator
          contentContainerStyle={styles.horizontalContent}
          nestedScrollEnabled
        >
          <View style={styles.gamePanel}>
            {/* Top panel: counters + smiley */}
            <View style={styles.topPanel}>
              {/* Mine counter */}
              <View style={styles.ledPanel}>
                <LedDisplay value={minesLeft} digits={3} />
              </View>

              {/* Smiley reset button */}
              <SmileyButton
                status={status}
                onPress={() => startNew()}
                pressing={pressingCell && status === 'playing'}
              />

              {/* Timer */}
              <View style={styles.ledPanel}>
                <LedDisplay value={seconds} digits={3} />
              </View>
            </View>

            {/* Board */}
            <View style={[styles.boardPanel, { borderTopWidth: 3, borderLeftWidth: 3, borderRightWidth: 3, borderBottomWidth: 3, borderTopColor: '#808080', borderLeftColor: '#808080', borderRightColor: '#fff', borderBottomColor: '#fff' }]}>
              {board.map((row, rowIndex) => (
                <View key={rowIndex} style={styles.boardRow}>
                  {row.map((cell, colIndex) => (
                    <Cell
                      key={colIndex}
                      cell={cell}
                      revealed={cell.revealed}
                      lost={status === 'lost'}
                      triggerCell={triggerCell}
                      row={rowIndex}
                      col={colIndex}
                      onReveal={handleReveal}
                      onFlag={handleFlag}
                      onChord={handleChord}
                      onPressIn={() => setPressingCell(true)}
                      onPressOut={() => setPressingCell(false)}
                      size={cellSize}
                    />
                  ))}
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </ScrollView>

      {/* Status bar */}
      <View style={styles.statusBar}>
        <Text numberOfLines={1} style={[styles.statusText, status === 'won' && styles.statusWon, status === 'lost' && styles.statusLost]}>
          {status === 'won'
            ? (es ? '¡Ganaste! Tablero despejado.' : 'You win! Field cleared.')
            : status === 'lost'
            ? (es ? 'Kaboom. Fin del juego.' : 'Kaboom. Game over.')
            : status === 'playing'
            ? (es ? 'Haz clic para revelar. Mantén pulsado para marcar.' : 'Tap to reveal. Hold to flag.')
            : (es ? 'Haz clic en cualquier celda para comenzar.' : 'Tap any cell to start.')}
        </Text>
        <Text style={styles.statusDiff}>
          {DIFFICULTIES[difficulty][es ? 'labelEs' : 'label']}
        </Text>
      </View>

      {showCustom && (
        <CustomDialog
          language={language}
          onConfirm={(rows, cols, mines) => {
            setShowCustom(false);
            const cfg = { rows, cols, mines };
            setDifficulty('custom');
            setConfig({ ...DIFFICULTIES.custom, ...cfg });
            startNew('custom', cfg);
          }}
          onCancel={() => setShowCustom(false)}
        />
      )}
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const raisedBorder = {
  borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#fff', borderLeftColor: '#fff',
  borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#808080', borderBottomColor: '#808080',
} as const;

const insetBorder = {
  borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#808080', borderLeftColor: '#808080',
  borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff',
} as const;

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#c0c0c0' },
  outerScroll: { flex: 1, minHeight: 0 },
  outerContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'flex-start', padding: 10 },
  horizontalContent: { flexGrow: 1, alignItems: 'flex-start' },

  // Game panel: outer raised frame
  gamePanel: {
    ...raisedBorder,
    padding: 6,
    backgroundColor: '#c0c0c0',
    alignSelf: 'flex-start',
  },

  // Top info panel
  topPanel: {
    ...insetBorder,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 5,
    marginBottom: 6,
    backgroundColor: '#c0c0c0',
  },

  // LED display panel (inset)
  ledPanel: {
    ...insetBorder,
    paddingHorizontal: 2,
    paddingVertical: 2,
    backgroundColor: '#000',
    flexDirection: 'row',
  },
  ledDisplay: { flexDirection: 'row', gap: 1 },

  // Smiley button
  smileyBtn: {
    ...raisedBorder,
    width: 26, height: 26,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#c0c0c0',
  },
  smileyBtnPressed: {
    borderTopColor: '#808080', borderLeftColor: '#808080',
    borderRightColor: '#fff', borderBottomColor: '#fff',
  },

  // Board
  boardPanel: {
    backgroundColor: '#c0c0c0',
    alignSelf: 'flex-start',
  },
  boardRow: { flexDirection: 'row' },

  // Cells
  cellHidden: {
    ...raisedBorder,
    backgroundColor: '#c0c0c0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellRevealed: {
    borderTopWidth: 1, borderLeftWidth: 1, borderTopColor: '#808080', borderLeftColor: '#808080',
    borderRightWidth: 1, borderBottomWidth: 1, borderRightColor: '#808080', borderBottomColor: '#808080',
    backgroundColor: '#c0c0c0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellDetonated: { backgroundColor: '#ff0000' },

  // Number text
  cellNumber: {
    fontFamily: 'MSW98UIBold',
    lineHeight: undefined,
    includeFontPadding: false,
  },
  questionMark: {
    fontFamily: 'MSW98UIBold',
    color: '#000',
    lineHeight: undefined,
    includeFontPadding: false,
  },

  // Status bar
  statusBar: {
    flexShrink: 0, minHeight: 25, flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 6, gap: 8,
    borderTopWidth: 2, borderTopColor: '#808080',
    backgroundColor: '#c0c0c0',
  },
  statusText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
  statusWon: { color: '#007700', fontFamily: 'MSW98UIBold' },
  statusLost: { color: '#aa0000', fontFamily: 'MSW98UIBold' },
  statusDiff: { color: '#555', fontFamily: 'MSW98UI', fontSize: 8 },

  // Custom dialog
  dialogShade: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  dialog: {
    ...raisedBorder,
    width: 240, padding: 3,
    backgroundColor: '#c0c0c0',
    shadowColor: '#000', shadowOpacity: 0.35, shadowOffset: { width: 3, height: 3 }, shadowRadius: 0,
  },
  dialogTitle: {
    height: 25, alignItems: 'flex-start', justifyContent: 'center',
    paddingLeft: 6, backgroundColor: '#000080', marginBottom: 8,
  },
  dialogTitleText: { color: '#fff', fontFamily: 'MSW98UIBold', fontSize: 11 },
  dialogBody: { paddingHorizontal: 10, paddingBottom: 8, gap: 8 },
  dialogRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dialogLabel: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
  dialogStepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: {
    width: 22, height: 22, alignItems: 'center', justifyContent: 'center',
    ...raisedBorder, backgroundColor: '#c0c0c0',
  },
  stepText: { color: '#111', fontFamily: 'MSW98UIBold', fontSize: 12 },
  stepValue: { width: 32, textAlign: 'center', color: '#111', fontFamily: 'MSW98UI', fontSize: 11,
    ...insetBorder, backgroundColor: '#fff', paddingVertical: 1,
  },
  dialogButtons: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingBottom: 8 },
  dialogBtn: {
    minWidth: 70, minHeight: 25, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 10, ...raisedBorder, backgroundColor: '#c0c0c0',
  },
  dialogBtnText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 10 },
});
