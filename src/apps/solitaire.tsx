import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ClassicMenuBar } from '../components/classic-menu-bar';
import { SoundPressable } from '../components/sound-pressable';
import type { AppLanguage } from './catalog';

type Suit = 'spades' | 'hearts' | 'clubs' | 'diamonds';
type Card = { id: string; suit: Suit; rank: number; faceUp: boolean };
type GameState = { stock: Card[]; waste: Card[]; tableau: Card[][]; foundations: Record<Suit, Card[]> };
type Selection = { kind: 'waste' } | { kind: 'tableau'; column: number; index: number } | { kind: 'foundation'; suit: Suit };

const cardsSprite = require('../../assets/images/solitaire/cards.png');
const SUITS: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
const SUIT_ROW: Record<Suit, number> = { spades: 0, hearts: 1, clubs: 2, diamonds: 3 };
const CARD_WIDTH = 58;
const CARD_HEIGHT = 78;
const CELL_WIDTH = 71;
const CELL_HEIGHT = 96;
const SCALE_X = CARD_WIDTH / CELL_WIDTH;
const SCALE_Y = CARD_HEIGHT / CELL_HEIGHT;

function emptyFoundations(): Record<Suit, Card[]> {
  return { spades: [], hearts: [], clubs: [], diamonds: [] };
}

function cloneState(state: GameState): GameState {
  return {
    stock: state.stock.map((card) => ({ ...card })),
    waste: state.waste.map((card) => ({ ...card })),
    tableau: state.tableau.map((column) => column.map((card) => ({ ...card }))),
    foundations: Object.fromEntries(SUITS.map((suit) => [suit, state.foundations[suit].map((card) => ({ ...card }))])) as Record<Suit, Card[]>,
  };
}

function shuffledDeck(): Card[] {
  const deck = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, index) => ({ id: `${suit}-${index + 1}`, suit, rank: index + 1, faceUp: false })));
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1));
    [deck[index], deck[target]] = [deck[target], deck[index]];
  }
  return deck;
}

function deal(): GameState {
  const deck = shuffledDeck();
  const tableau: Card[][] = Array.from({ length: 7 }, () => []);
  for (let column = 0; column < 7; column += 1) {
    for (let row = 0; row <= column; row += 1) {
      const card = deck.pop()!;
      card.faceUp = row === column;
      tableau[column].push(card);
    }
  }
  return { stock: deck, waste: [], tableau, foundations: emptyFoundations() };
}

function isRed(card: Card) {
  return card.suit === 'hearts' || card.suit === 'diamonds';
}

function canPlaceOnTableau(card: Card, destination?: Card) {
  return destination ? destination.faceUp && destination.rank === card.rank + 1 && isRed(destination) !== isRed(card) : card.rank === 13;
}

function canPlaceOnFoundation(card: Card, pile: Card[]) {
  const top = pile[pile.length - 1];
  return card.suit === (top?.suit ?? card.suit) && card.rank === (top ? top.rank + 1 : 1);
}

function selectedCards(state: GameState, selection: Selection): Card[] {
  if (selection.kind === 'waste') return state.waste.length ? [state.waste[state.waste.length - 1]] : [];
  if (selection.kind === 'foundation') {
    const pile = state.foundations[selection.suit];
    return pile.length ? [pile[pile.length - 1]] : [];
  }
  return state.tableau[selection.column].slice(selection.index);
}

function removeSelection(state: GameState, selection: Selection): Card[] {
  if (selection.kind === 'waste') return state.waste.splice(-1, 1);
  if (selection.kind === 'foundation') return state.foundations[selection.suit].splice(-1, 1);
  return state.tableau[selection.column].splice(selection.index);
}

function SpriteCard({ card, selected, onPress }: { card?: Card; selected?: boolean; onPress?: () => void }) {
  const column = card?.rank ? card.rank - 1 : 0;
  const row = card?.faceUp ? SUIT_ROW[card.suit] : 4;
  return <SoundPressable disabled={!onPress} onPress={onPress} style={[styles.card, selected && styles.cardSelected]}>
    {card ? <Image source={cardsSprite} resizeMode="stretch" style={[styles.sprite, { left: -column * CARD_WIDTH, top: -row * CARD_HEIGHT }]} /> : <View style={styles.emptyCard}><Text style={styles.emptyCardText}>A</Text></View>}
  </SoundPressable>;
}

function formatTime(total: number) {
  const minutes = Math.floor(total / 60).toString().padStart(2, '0');
  return `${minutes}:${(total % 60).toString().padStart(2, '0')}`;
}

export function SolitaireApp({ language, onClose }: { language: AppLanguage; onClose: () => void }) {
  const es = language === 'es';
  const first = useMemo(() => deal(), []);
  const [game, setGame] = useState<GameState>(() => cloneState(first));
  const [initial, setInitial] = useState<GameState>(() => cloneState(first));
  const [selection, setSelection] = useState<Selection | null>(null);
  const [history, setHistory] = useState<GameState[]>([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState(es ? 'Selecciona una carta para moverla.' : 'Select a card to move it.');
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const won = SUITS.every((suit) => game.foundations[suit].length === 13);

  useEffect(() => {
    if (won) return;
    timerRef.current = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [won]);

  const commit = (next: GameState, text?: string) => {
    setHistory((current) => [...current.slice(-39), cloneState(game)]);
    setGame(next);
    setSelection(null);
    setMoves((value) => value + 1);
    if (text) setMessage(text);
  };

  const newDeal = () => {
    const next = deal();
    setGame(cloneState(next)); setInitial(cloneState(next)); setHistory([]); setSelection(null); setMoves(0); setSeconds(0);
    setMessage(es ? 'Nueva partida repartida.' : 'A new game was dealt.');
  };

  const restart = () => {
    setGame(cloneState(initial)); setHistory([]); setSelection(null); setMoves(0); setSeconds(0);
    setMessage(es ? 'Partida reiniciada.' : 'Game restarted.');
  };

  const undo = () => {
    if (!history.length) return;
    setGame(cloneState(history[history.length - 1]));
    setHistory((current) => current.slice(0, -1));
    setSelection(null); setMoves((value) => Math.max(0, value - 1));
    setMessage(es ? 'Movimiento deshecho.' : 'Move undone.');
  };

  const draw = () => {
    const next = cloneState(game);
    if (next.stock.length) {
      const card = next.stock.pop()!; card.faceUp = true; next.waste.push(card);
      commit(next);
    } else if (next.waste.length) {
      next.stock = next.waste.reverse().map((card) => ({ ...card, faceUp: false })); next.waste = [];
      commit(next, es ? 'Se volvió a preparar el mazo.' : 'The stock was recycled.');
    }
  };

  const choose = (nextSelection: Selection) => {
    if (nextSelection.kind === 'tableau') {
      const card = game.tableau[nextSelection.column][nextSelection.index];
      if (!card.faceUp) {
        if (nextSelection.index !== game.tableau[nextSelection.column].length - 1) return;
        const next = cloneState(game); next.tableau[nextSelection.column][nextSelection.index].faceUp = true;
        commit(next, es ? 'Carta descubierta.' : 'Card revealed.');
        return;
      }
    }
    if (selection && JSON.stringify(selection) === JSON.stringify(nextSelection)) setSelection(null);
    else setSelection(nextSelection);
  };

  const moveToTableau = (column: number) => {
    if (!selection) return;
    if (selection.kind === 'tableau' && selection.column === column) { setSelection(null); return; }
    const moving = selectedCards(game, selection);
    const destination = game.tableau[column].at(-1);
    if (!moving.length || !canPlaceOnTableau(moving[0], destination)) {
      setMessage(es ? 'Ese movimiento no está permitido.' : 'That move is not allowed.'); return;
    }
    const next = cloneState(game);
    const removed = removeSelection(next, selection);
    next.tableau[column].push(...removed);
    commit(next);
  };

  const moveToFoundation = (suit: Suit) => {
    if (!selection) return;
    const moving = selectedCards(game, selection);
    if (moving.length !== 1 || moving[0].suit !== suit || !canPlaceOnFoundation(moving[0], game.foundations[suit])) {
      setMessage(es ? 'La base necesita la siguiente carta del mismo palo.' : 'The foundation needs the next card of the same suit.'); return;
    }
    const next = cloneState(game);
    next.foundations[suit].push(...removeSelection(next, selection));
    commit(next);
  };

  return <View style={styles.root}>
    <ClassicMenuBar menus={[
      { id: 'game', label: es ? 'Juego' : 'Game', items: [
        { label: es ? 'Repartir…' : 'Deal...', shortcut: 'F2', onPress: newDeal },
        { label: es ? 'Reiniciar partida' : 'Restart game', onPress: restart },
        { label: es ? 'Deshacer' : 'Undo', shortcut: 'Ctrl+Z', disabled: !history.length, onPress: undo },
        { label: '', separator: true },
        { label: es ? 'Salir' : 'Exit', onPress: onClose },
      ] },
      { id: 'help', label: es ? 'Ayuda' : 'Help', items: [
        { label: es ? 'Cómo jugar' : 'How to play', onPress: () => setMessage(es ? 'Alterna colores y ordena en descenso. Lleva cada palo del As al Rey.' : 'Alternate colors in descending order. Build each suit from Ace to King.') },
        { label: es ? 'Acerca de Solitario' : 'About Solitaire', onPress: () => setMessage(es ? 'Solitario para Panes98 Plus!.' : 'Solitaire for Panes98 Plus!.') },
      ] },
    ]} />
    <ScrollView style={styles.verticalScroll} contentContainerStyle={styles.verticalContent} showsVerticalScrollIndicator persistentScrollbar nestedScrollEnabled>
      <ScrollView horizontal style={styles.horizontalScroll} contentContainerStyle={styles.board} showsHorizontalScrollIndicator persistentScrollbar nestedScrollEnabled>
        <View style={styles.boardInner}>
          <View style={styles.topRow}>
            <View style={styles.stockArea}>
              <SpriteCard card={game.stock.at(-1)} onPress={game.stock.length || game.waste.length ? draw : undefined} />
              <SpriteCard card={game.waste.at(-1)} selected={selection?.kind === 'waste'} onPress={game.waste.length ? () => choose({ kind: 'waste' }) : undefined} />
            </View>
            <View style={styles.foundationArea}>{SUITS.map((suit) => {
              const pile = game.foundations[suit];
              return <SpriteCard key={suit} card={pile.at(-1)} selected={selection?.kind === 'foundation' && selection.suit === suit} onPress={selection ? () => moveToFoundation(suit) : pile.length ? () => choose({ kind: 'foundation', suit }) : undefined} />;
            })}</View>
          </View>
          <View style={styles.tableau}>{game.tableau.map((column, columnIndex) => <SoundPressable key={columnIndex} onPress={() => moveToTableau(columnIndex)} style={[styles.column, { minHeight: Math.max(245, 88 + column.length * 24) }]}>
            {column.length === 0 && <View style={styles.emptyColumn}><Text style={styles.emptyColumnText}>K</Text></View>}
            {column.map((card, cardIndex) => <View key={card.id} style={[styles.tableauCard, { top: cardIndex * (card.faceUp ? 25 : 14), zIndex: cardIndex + 1 }]}><SpriteCard card={card} selected={selection?.kind === 'tableau' && selection.column === columnIndex && cardIndex >= selection.index} onPress={() => choose({ kind: 'tableau', column: columnIndex, index: cardIndex })} /></View>)}
          </SoundPressable>)}</View>
        </View>
      </ScrollView>
    </ScrollView>
    <View style={styles.statusBar}><Text numberOfLines={1} style={[styles.statusText, won && styles.wonText]}>{won ? (es ? 'Ganaste la partida.' : 'You won the game.') : message}</Text><Text style={styles.counterText}>{es ? 'Movimientos' : 'Moves'}: {moves}   {es ? 'Tiempo' : 'Time'}: {formatTime(seconds)}</Text></View>
  </View>;
}

const inset = { borderTopWidth: 2, borderLeftWidth: 2, borderTopColor: '#404040', borderLeftColor: '#404040', borderRightWidth: 2, borderBottomWidth: 2, borderRightColor: '#fff', borderBottomColor: '#fff' } as const;
const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, backgroundColor: '#008000' },
  verticalScroll: { flex: 1, minHeight: 0 }, verticalContent: { flexGrow: 1 }, horizontalScroll: { flex: 1, minHeight: 0 },
  board: { flexGrow: 1, minWidth: 560, padding: 12, paddingBottom: 22 }, boardInner: { flex: 1, minHeight: 390 },
  topRow: { minHeight: 84, flexDirection: 'row', justifyContent: 'space-between' }, stockArea: { flexDirection: 'row', gap: 10 }, foundationArea: { flexDirection: 'row', gap: 10 },
  card: { width: CARD_WIDTH, height: CARD_HEIGHT, overflow: 'hidden', backgroundColor: 'transparent' }, cardSelected: { borderWidth: 3, borderColor: '#ffff00' },
  sprite: { position: 'absolute', width: 923 * SCALE_X, height: 576 * SCALE_Y },
  emptyCard: { flex: 1, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#006000', borderRadius: 3 }, emptyCardText: { color: '#006000', fontFamily: 'MSW98UIBold', fontSize: 18 },
  tableau: { minHeight: 275, flexDirection: 'row', gap: 10, paddingTop: 12 }, column: { position: 'relative', width: CARD_WIDTH, minHeight: 245 }, tableauCard: { position: 'absolute', left: 0 },
  emptyColumn: { width: CARD_WIDTH, height: CARD_HEIGHT, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#006000', borderRadius: 3 }, emptyColumnText: { color: '#006000', fontFamily: 'MSW98UIBold', fontSize: 18 },
  statusBar: { ...inset, flexShrink: 0, minHeight: 27, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6, backgroundColor: '#c0c0c0' }, statusText: { flex: 1, color: '#111', fontFamily: 'MSW98UI', fontSize: 8 }, wonText: { color: '#000080', fontFamily: 'MSW98UIBold' }, counterText: { color: '#111', fontFamily: 'MSW98UI', fontSize: 8 },
});
