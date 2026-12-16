import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SoundPressable } from '../components/sound-pressable';
import type { AppLanguage } from './catalog';

// ─── Types & Constants ────────────────────────────────────────────────────────

export type ClusterType =
  | 'optimized'     // Blue with cyan checkerboard (defragmented)
  | 'unfragmented'   // Cyan
  | 'fragmented'     // Red
  | 'free'           // White
  | 'reading'        // Yellow
  | 'writing'        // Green
  | 'unmovable';     // Dark blue / system

const GRID_ROWS = 22;
const GRID_COLS = 44;
const TOTAL_CLUSTERS = GRID_ROWS * GRID_COLS;

const defragIcon = require('../../assets/icons/win98/classic-programs/disk-defragmenter.png');
const driveIcon = require('../../assets/icons/win98/files/drive.png');

// ─── Initial Grid Generation ─────────────────────────────────────────────────

function createInitialClusters(): ClusterType[] {
  const clusters: ClusterType[] = new Array(TOTAL_CLUSTERS).fill('free');

  // Rows 0 to 5: mostly optimized (blue)
  const initialOptimized = Math.floor(TOTAL_CLUSTERS * 0.22);
  for (let i = 0; i < initialOptimized; i++) {
    clusters[i] = 'optimized';
  }

  // Row 6-7: transition area with contiguous fragmented bands (red), matching Win98 screenshot!
  const redStart = GRID_COLS * 6 + 18;
  const redEnd = redStart + 16;
  for (let i = redStart; i < redEnd; i++) {
    clusters[i] = 'fragmented';
  }

  // Rows 6 to 17: mix of unfragmented (cyan) and some fragmented (red) bands
  for (let i = initialOptimized; i < TOTAL_CLUSTERS * 0.85; i++) {
    if (i >= redStart && i < redEnd) continue;
    const r = Math.random();
    if (r < 0.82) {
      clusters[i] = 'unfragmented';
    } else if (r < 0.94) {
      clusters[i] = 'fragmented';
    } else {
      clusters[i] = 'free';
    }
  }

  // Fixed unmovable clusters (system files)
  const unmovableIndices = [GRID_COLS * 2 + 10, GRID_COLS * 4 + 32, GRID_COLS * 11 + 5];
  for (const idx of unmovableIndices) {
    if (idx < TOTAL_CLUSTERS) clusters[idx] = 'unmovable';
  }

  return clusters;
}

// ─── Cluster Cell Component ──────────────────────────────────────────────────

function ClusterCell({ type }: { type: ClusterType }) {
  if (type === 'optimized') {
    return (
      <View style={[styles.cell, styles.cellOptimized]}>
        <View style={styles.cellPatternDotTop} />
        <View style={styles.cellPatternDotBottom} />
      </View>
    );
  }
  if (type === 'fragmented') {
    return <View style={[styles.cell, styles.cellFragmented]} />;
  }
  if (type === 'unfragmented') {
    return <View style={[styles.cell, styles.cellUnfragmented]} />;
  }
  if (type === 'reading') {
    return <View style={[styles.cell, styles.cellReading]} />;
  }
  if (type === 'writing') {
    return <View style={[styles.cell, styles.cellWriting]} />;
  }
  if (type === 'unmovable') {
    return <View style={[styles.cell, styles.cellUnmovable]} />;
  }
  return <View style={[styles.cell, styles.cellFree]} />;
}

// ─── Progress Bar Component ──────────────────────────────────────────────────

function SegmentedProgressBar({ percent }: { percent: number }) {
  const TOTAL_BLOCKS = 24;
  const filledBlocks = Math.max(0, Math.min(TOTAL_BLOCKS, Math.round((percent / 100) * TOTAL_BLOCKS)));

  return (
    <View style={styles.progressTrack}>
      <View style={styles.progressBlocksRow}>
        {Array.from({ length: filledBlocks }).map((_, i) => (
          <View key={i} style={styles.progressBlock} />
        ))}
      </View>
    </View>
  );
}

// ─── Legend Dialog ───────────────────────────────────────────────────────────

function LegendDialog({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const es = language === 'es';
  const items: { type: ClusterType; label: string }[] = [
    { type: 'optimized', label: es ? 'Optimizado (defragmentado)' : 'Optimized (defragmented)' },
    { type: 'unfragmented', label: es ? 'No fragmentado' : 'Unfragmented' },
    { type: 'fragmented', label: es ? 'Fragmentado' : 'Fragmented' },
    { type: 'free', label: es ? 'Espacio libre' : 'Free space' },
    { type: 'reading', label: es ? 'Archivo en lectura' : 'File being read' },
    { type: 'writing', label: es ? 'Archivo en escritura' : 'File being written' },
    { type: 'unmovable', label: es ? 'Espacio no reubicable' : 'Unmovable' },
  ];

  return (
    <View style={styles.dialogShade}>
      <View style={styles.dialogBox}>
        <View style={styles.dialogTitleBar}>
          <Text style={styles.dialogTitleText}>{es ? 'Leyenda del desfragmentador' : 'Disk Defragmenter Legend'}</Text>
        </View>
        <View style={styles.dialogBody}>
          {items.map((item) => (
            <View key={item.type} style={styles.legendRow}>
              <View style={styles.legendSwatchContainer}>
                <ClusterCell type={item.type} />
              </View>
              <Text style={styles.legendLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.dialogBtnRow}>
          <SoundPressable onPress={onClose} style={styles.button}>
            <Text style={styles.buttonText}>OK</Text>
          </SoundPressable>
        </View>
      </View>
    </View>
  );
}

// ─── Completion Dialog ───────────────────────────────────────────────────────

function CompleteDialog({ language, onExit, onRestart }: { language: AppLanguage; onExit: () => void; onRestart: () => void }) {
  const es = language === 'es';
  return (
    <View style={styles.dialogShade}>
      <View style={styles.dialogBox}>
        <View style={styles.dialogTitleBar}>
          <Text style={styles.dialogTitleText}>{es ? 'Desfragmentador de disco' : 'Disk Defragmenter'}</Text>
        </View>
        <View style={styles.completeBody}>
          <Image source={defragIcon} style={styles.dialogIcon} />
          <Text style={styles.completeMessage}>
            {es
              ? 'La desfragmentación de la unidad C ha finalizado.\n\n¿Deseas salir del Desfragmentador de disco?'
              : 'Defragmentation of Drive C is complete.\n\nDo you want to exit Disk Defragmenter?'}
          </Text>
        </View>
        <View style={styles.dialogBtnRow}>
          <SoundPressable onPress={onExit} style={[styles.button, styles.primaryBtn]}>
            <Text style={[styles.buttonText, styles.primaryBtnText]}>{es ? 'Sí' : 'Yes'}</Text>
          </SoundPressable>
          <SoundPressable onPress={onRestart} style={styles.button}>
            <Text style={styles.buttonText}>{es ? 'No' : 'No'}</Text>
          </SoundPressable>
        </View>
      </View>
    </View>
  );
}

// ─── Main Disk Defragmenter Component ─────────────────────────────────────────

export function DiskDefragmenterApp({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const es = language === 'es';

  const [clusters, setClusters] = useState<ClusterType[]>(() => createInitialClusters());
  const [running, setRunning] = useState(true);
  const [paused, setPaused] = useState(false);
  const [percent, setPercent] = useState(20);
  const [statusText, setStatusText] = useState(es ? 'Desfragmentando el sistema de archivos…' : 'Defragmenting file system...');
  const [showDetails, setShowDetails] = useState(true);
  const [showLegend, setShowLegend] = useState(false);
  const [showComplete, setShowComplete] = useState(false);

  // References for active simulation step
  const activeReadIdx = useRef<number | null>(null);
  const activeWriteIdx = useRef<number | null>(null);

  // Simulation timer
  useEffect(() => {
    if (!running || paused || showComplete) return;

    const timer = setInterval(() => {
      setClusters((prev) => {
        const next = [...prev];

        // Clear previous active read/write highlights
        if (activeWriteIdx.current !== null && activeWriteIdx.current < next.length) {
          next[activeWriteIdx.current] = 'optimized';
          activeWriteIdx.current = null;
        }
        if (activeReadIdx.current !== null && activeReadIdx.current < next.length) {
          next[activeReadIdx.current] = 'free';
          activeReadIdx.current = null;
        }

        // Find the boundary where optimized clusters end
        let targetSlot = -1;
        for (let i = 0; i < next.length; i++) {
          if (next[i] === 'free' || next[i] === 'unfragmented') {
            targetSlot = i;
            break;
          }
        }

        // Find the next cluster to move (prioritize fragmented red blocks first)
        let sourceSlot = -1;
        for (let i = next.length - 1; i >= 0; i--) {
          if (next[i] === 'fragmented') {
            sourceSlot = i;
            break;
          }
        }
        if (sourceSlot === -1) {
          for (let i = next.length - 1; i > targetSlot; i--) {
            if (next[i] === 'unfragmented') {
              sourceSlot = i;
              break;
            }
          }
        }

        // If no more clusters to move, complete!
        if (targetSlot === -1 || sourceSlot === -1 || targetSlot >= sourceSlot) {
          setPercent(100);
          setStatusText(es ? '100% completado' : '100% Complete');
          setRunning(false);
          setShowComplete(true);
          return next;
        }

        // Mark source as reading (yellow)
        next[sourceSlot] = 'reading';
        activeReadIdx.current = sourceSlot;

        // Mark target as writing (green)
        next[targetSlot] = 'writing';
        activeWriteIdx.current = targetSlot;

        // Calculate progress percentage
        const optimizedCount = next.filter((c) => c === 'optimized').length;
        const totalMovable = next.filter((c) => c !== 'free' && c !== 'unmovable').length;
        const nextPercent = Math.min(99, Math.max(20, Math.floor((optimizedCount / (totalMovable || 1)) * 100)));
        setPercent(nextPercent);

        // Status text update
        const phrases = es
          ? [
              'Desfragmentando el sistema de archivos…',
              `Leyendo clúster ${(sourceSlot * 142).toLocaleString()}…`,
              `Escribiendo clúster ${(targetSlot * 142).toLocaleString()}…`,
              'Consolidando espacio libre…',
              'Desfragmentando la unidad C…',
            ]
          : [
              'Defragmenting file system...',
              `Reading cluster ${(sourceSlot * 142).toLocaleString()}...`,
              `Writing cluster ${(targetSlot * 142).toLocaleString()}...`,
              'Consolidating free space...',
              'Defragmenting Drive C...',
            ];
        setStatusText(phrases[Math.floor(Math.random() * phrases.length)]);

        return next;
      });
    }, 120);

    return () => clearInterval(timer);
  }, [es, paused, running, showComplete]);

  // Restart / Reset
  const handleRestart = useCallback(() => {
    setClusters(createInitialClusters());
    setPercent(20);
    setStatusText(es ? 'Desfragmentando el sistema de archivos…' : 'Defragmenting file system...');
    setRunning(true);
    setPaused(false);
    setShowComplete(false);
    activeReadIdx.current = null;
    activeWriteIdx.current = null;
  }, [es]);

  // Pause / Resume toggle
  const togglePause = useCallback(() => {
    if (!running) {
      handleRestart();
      return;
    }
    setPaused((prev) => !prev);
    setStatusText((prev) =>
      paused
        ? (es ? 'Reanudando desfragmentación…' : 'Resuming defragmentation...')
        : (es ? 'Desfragmentación en pausa.' : 'Defragmentation paused.')
    );
  }, [handleRestart, paused, running, es]);

  // Stop button
  const handleStop = useCallback(() => {
    setRunning(false);
    setPaused(false);
    setStatusText(es ? 'Desfragmentación detenida.' : 'Defragmentation stopped.');
  }, [es]);

  return (
    <View style={styles.root}>
      {/* ─── Compact View (when Details are Hidden) ─── */}
      {!showDetails ? (
        <View style={styles.compactContainer}>
          <View style={styles.compactCard}>
            <View style={styles.compactRow}>
              <Image source={driveIcon} style={styles.driveIcon} />
              <View style={styles.compactTextCol}>
                <Text style={styles.compactDriveTitle}>
                  {es ? 'Desfragmentando la unidad C' : 'Defragmenting Drive C'}
                </Text>
                <Text style={styles.compactStatus}>{statusText}</Text>
              </View>
            </View>

            <View style={styles.compactProgressWrapper}>
              <SegmentedProgressBar percent={percent} />
              <Text style={styles.percentText}>
                {percent}% {es ? 'Completado' : 'Complete'}
              </Text>
            </View>

            <View style={styles.compactBtnRow}>
              <SoundPressable onPress={handleStop} style={styles.button}>
                <Text style={styles.buttonText}>{es ? 'Detener' : 'Stop'}</Text>
              </SoundPressable>
              <SoundPressable onPress={togglePause} style={styles.button}>
                <Text style={styles.buttonText}>
                  {paused ? (es ? 'Reanudar' : 'Resume') : (es ? 'Pausa' : 'Pause')}
                </Text>
              </SoundPressable>
              <SoundPressable onPress={() => setShowDetails(true)} style={styles.button}>
                <Text style={styles.buttonText}>{es ? 'Mostrar detalles' : 'Show Details'}</Text>
              </SoundPressable>
            </View>
          </View>
        </View>
      ) : (
        /* ─── Detailed View (Full Cluster Grid) ─── */
        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainScrollContent}
          showsVerticalScrollIndicator
          persistentScrollbar
          nestedScrollEnabled
        >
          {/* Cluster Grid Inset Box */}
          <View style={styles.clusterGridContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator
              nestedScrollEnabled
              contentContainerStyle={styles.clusterGridContent}
            >
              <View style={styles.gridBoard}>
                {Array.from({ length: GRID_ROWS }).map((_, r) => (
                  <View key={r} style={styles.gridRow}>
                    {Array.from({ length: GRID_COLS }).map((__, c) => {
                      const idx = r * GRID_COLS + c;
                      return <ClusterCell key={c} type={clusters[idx] ?? 'free'} />;
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Bottom Area: Status, Progress Bar, and Control Buttons */}
          <View style={styles.bottomArea}>
            <View style={styles.statusCol}>
              <Text numberOfLines={1} style={styles.statusLine}>
                {statusText}
              </Text>
              <SegmentedProgressBar percent={percent} />
              <Text style={styles.percentText}>
                {percent}% {es ? 'Completado' : 'Complete'}
              </Text>
            </View>

            <View style={styles.buttonsCol}>
              <View style={styles.buttonRow}>
                <SoundPressable onPress={handleStop} style={styles.button}>
                  <Text style={styles.buttonText}>{es ? 'Detener' : 'Stop'}</Text>
                </SoundPressable>
                <SoundPressable onPress={togglePause} style={styles.button}>
                  <Text style={styles.buttonText}>
                    {paused ? (es ? 'Reanudar' : 'Resume') : (es ? 'Pausa' : 'Pause')}
                  </Text>
                </SoundPressable>
              </View>
              <View style={styles.buttonRow}>
                <SoundPressable onPress={() => setShowLegend(true)} style={styles.button}>
                  <Text style={styles.buttonText}>{es ? 'Leyenda' : 'Legend'}</Text>
                </SoundPressable>
                <SoundPressable onPress={() => setShowDetails(false)} style={styles.button}>
                  <Text style={styles.buttonText}>{es ? 'Ocultar detalles' : 'Hide Details'}</Text>
                </SoundPressable>
              </View>
            </View>
          </View>
        </ScrollView>
      )}

      {/* ─── Legend Dialog ─── */}
      {showLegend && <LegendDialog language={language} onClose={() => setShowLegend(false)} />}

      {/* ─── Complete Dialog ─── */}
      {showComplete && (
        <CompleteDialog
          language={language}
          onExit={onClose}
          onRestart={handleRestart}
        />
      )}
    </View>
  );
}

// ─── Windows 98 Styles ────────────────────────────────────────────────────────

const raised = {
  borderTopWidth: 2,
  borderLeftWidth: 2,
  borderTopColor: '#ffffff',
  borderLeftColor: '#ffffff',
  borderRightWidth: 2,
  borderBottomWidth: 2,
  borderRightColor: '#404040',
  borderBottomColor: '#404040',
} as const;

const inset = {
  borderTopWidth: 2,
  borderLeftWidth: 2,
  borderTopColor: '#808080',
  borderLeftColor: '#808080',
  borderRightWidth: 2,
  borderBottomWidth: 2,
  borderRightColor: '#ffffff',
  borderBottomColor: '#ffffff',
} as const;

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    backgroundColor: '#c0c0c0',
  },
  mainScroll: {
    flex: 1,
    minHeight: 0,
  },
  mainScrollContent: {
    flexGrow: 1,
    padding: 6,
    gap: 8,
  },

  // ─── Cluster Grid Frame ───
  clusterGridContainer: {
    ...inset,
    flex: 1,
    minHeight: 220,
    backgroundColor: '#ffffff',
    overflow: 'hidden',
  },
  clusterGridContent: {
    padding: 3,
  },
  gridBoard: {
    backgroundColor: '#ffffff',
    alignSelf: 'flex-start',
  },
  gridRow: {
    flexDirection: 'row',
  },

  // ─── 3D Raised Mosaic Cell ───
  cell: {
    width: 12,
    height: 10,
    marginRight: 1,
    marginBottom: 1,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderTopColor: '#ffffff',
    borderLeftColor: '#ffffff',
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderRightColor: '#000000',
    borderBottomColor: '#000000',
    overflow: 'hidden',
  },
  cellOptimized: {
    backgroundColor: '#0000ff',
  },
  cellPatternDotTop: {
    position: 'absolute',
    top: 1,
    left: 2,
    width: 3,
    height: 2,
    backgroundColor: '#00ffff',
  },
  cellPatternDotBottom: {
    position: 'absolute',
    bottom: 1,
    right: 2,
    width: 3,
    height: 2,
    backgroundColor: '#00ffff',
  },
  cellFragmented: {
    backgroundColor: '#ff0000',
  },
  cellUnfragmented: {
    backgroundColor: '#00ffff',
  },
  cellReading: {
    backgroundColor: '#ffff00',
  },
  cellWriting: {
    backgroundColor: '#00ff00',
  },
  cellUnmovable: {
    backgroundColor: '#000080',
  },
  cellFree: {
    backgroundColor: '#ffffff',
  },

  // ─── Bottom Area ───
  bottomArea: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 12,
  },
  statusCol: {
    flex: 1,
    minWidth: 210,
    gap: 4,
  },
  statusLine: {
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 11,
    lineHeight: 14,
  },
  percentText: {
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 11,
    marginTop: 2,
  },

  // ─── Buttons ───
  buttonsCol: {
    gap: 5,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 6,
  },
  button: {
    ...raised,
    minWidth: 88,
    minHeight: 25,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#c0c0c0',
  },
  buttonText: {
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 11,
  },
  primaryBtn: {
    borderTopColor: '#ffffff',
    borderLeftColor: '#ffffff',
  },
  primaryBtnText: {
    fontFamily: 'MSW98UIBold',
  },

  // ─── Progress Bar (Navy blocks) ───
  progressTrack: {
    ...inset,
    height: 18,
    backgroundColor: '#c0c0c0',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  progressBlocksRow: {
    flexDirection: 'row',
    gap: 2,
  },
  progressBlock: {
    width: 7,
    height: 12,
    backgroundColor: '#000080',
  },

  // ─── Compact View ───
  compactContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  compactCard: {
    ...raised,
    width: '100%',
    maxWidth: 420,
    padding: 16,
    gap: 12,
    backgroundColor: '#c0c0c0',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  driveIcon: {
    width: 36,
    height: 36,
    resizeMode: 'contain',
  },
  compactTextCol: {
    flex: 1,
    gap: 2,
  },
  compactDriveTitle: {
    color: '#000080',
    fontFamily: 'MSW98UIBold',
    fontSize: 13,
  },
  compactStatus: {
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 11,
  },
  compactProgressWrapper: {
    gap: 4,
  },
  compactBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 6,
  },

  // ─── Dialogs (Legend & Completion) ───
  dialogShade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 200,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  dialogBox: {
    ...raised,
    width: '100%',
    maxWidth: 340,
    padding: 3,
    backgroundColor: '#c0c0c0',
    shadowColor: '#000000',
    shadowOpacity: 0.4,
    shadowOffset: { width: 3, height: 3 },
    shadowRadius: 0,
  },
  dialogTitleBar: {
    height: 24,
    backgroundColor: '#000080',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginBottom: 6,
  },
  dialogTitleText: {
    color: '#ffffff',
    fontFamily: 'MSW98UIBold',
    fontSize: 11,
  },
  dialogBody: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendSwatchContainer: {
    width: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendLabel: {
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 10,
  },
  dialogBtnRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 8,
    paddingBottom: 6,
  },
  completeBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
  },
  dialogIcon: {
    width: 32,
    height: 32,
    resizeMode: 'contain',
  },
  completeMessage: {
    flex: 1,
    color: '#000000',
    fontFamily: 'MSW98UI',
    fontSize: 11,
    lineHeight: 15,
  },
});
