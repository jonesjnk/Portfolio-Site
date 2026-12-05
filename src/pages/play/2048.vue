<script setup lang="ts">
import { onBeforeUnmount, reactive, ref, shallowRef } from 'vue';

import GameControls from '@/components/GameControls.vue';
import GamePage from '@/components/GamePage.vue';
import { useGameKey } from '@/composables/useGameInput';
import { readSave, writeSave } from '@/lib/storage';

definePage({ meta: { title: '2048' } });

interface Point {
  x: number;
  y: number;
}

interface Tile extends Point {
  id: number;
  value: number;
  kind: 'spawned' | 'merged';
  isConsumed: boolean;
}

const SIZE = 4;
const WIN_VALUE = 2048;
const FOUR_CHANCE = 0.1;
const RESULT_DELAY_MS = 400;
const HIGH_SCORE_KEY = '2048-best-score';

const MOVES: { keys: string[]; vector: Point }[] = [
  { keys: ['ArrowUp', 'w'], vector: { x: 0, y: -1 } },
  { keys: ['ArrowRight', 'd'], vector: { x: 1, y: 0 } },
  { keys: ['ArrowDown', 's'], vector: { x: 0, y: 1 } },
  { keys: ['ArrowLeft', 'a'], vector: { x: -1, y: 0 } },
];

const range = (length: number) => Array.from({ length }, (_, index) => index);
const traversal = (direction: number) =>
  range(SIZE).map((index) => (direction === 1 ? SIZE - 1 - index : index));
const isInside = ({ x, y }: Point) => x >= 0 && x < SIZE && y >= 0 && y < SIZE;
const offset = ({ x, y }: Point, vector: Point) => ({ x: x + vector.x, y: y + vector.y });
const createGrid = () =>
  Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, (): Tile | null => null));

const status = ref<'playing' | 'ending' | 'over'>('playing');
const tiles = shallowRef<Tile[]>([]);
const score = ref(0);
const highScore = ref(readSave(HIGH_SCORE_KEY, 0));
const isWon = ref(false);

let grid = createGrid();
let nextId = 0;
let hasWon = false;
let resultTimer: ReturnType<typeof setTimeout> | undefined;

const tileAt = ({ x, y }: Point) => grid[y]?.[x] ?? null;

function setTile({ x, y }: Point, tile: Tile | null) {
  const row = grid[y];
  if (row) row[x] = tile;
}

function placeTile(point: Point, value: number, kind: Tile['kind']) {
  nextId += 1;
  const tile = reactive<Tile>({ ...point, id: nextId, value, kind, isConsumed: false });
  setTile(point, tile);
  return tile;
}

function spawnTile() {
  const empty = grid.flatMap((row, y) => row.flatMap((tile, x) => (tile ? [] : [{ x, y }])));
  const cell = empty[Math.floor(Math.random() * empty.length)];
  return cell ? [placeTile(cell, Math.random() < FOUR_CHANCE ? 4 : 2, 'spawned')] : [];
}

function canMove() {
  return grid
    .flat()
    .some(
      (tile) =>
        !tile || MOVES.some(({ vector }) => tileAt(offset(tile, vector))?.value === tile.value),
    );
}

function updateHighScore() {
  if (score.value <= highScore.value) return;
  highScore.value = score.value;
  writeSave(HIGH_SCORE_KEY, highScore.value);
}

function finish(won: boolean) {
  status.value = 'ending';
  isWon.value = won;
  resultTimer = setTimeout(() => {
    status.value = 'over';
  }, RESULT_DELAY_MS);
}

function move(vector: Point) {
  if (status.value !== 'playing') return;

  const kept = tiles.value.filter((tile) => !tile.isConsumed);
  const merged: Tile[] = [];
  let hasMoved = false;

  for (const y of traversal(vector.y)) {
    for (const x of traversal(vector.x)) {
      const tile = tileAt({ x, y });
      if (!tile) continue;

      let farthest: Point = { x, y };
      let next = offset(farthest, vector);
      while (isInside(next) && !tileAt(next)) {
        farthest = next;
        next = offset(next, vector);
      }

      const target = tileAt(next);
      setTile(tile, null);

      if (target?.value === tile.value && !merged.includes(target)) {
        const value = tile.value * 2;
        merged.push(placeTile(next, value, 'merged'));
        Object.assign(tile, next);
        tile.isConsumed = true;
        target.isConsumed = true;
        score.value += value;
        hasMoved = true;
      } else {
        Object.assign(tile, farthest);
        setTile(tile, tile);
        hasMoved ||= farthest.x !== x || farthest.y !== y;
      }
    }
  }

  if (!hasMoved) return;

  tiles.value = [...kept, ...merged, ...spawnTile()];
  updateHighScore();

  if (!hasWon && merged.some((tile) => tile.value === WIN_VALUE)) {
    hasWon = true;
    finish(true);
  } else if (!canMove()) {
    finish(false);
  }
}

function keepGoing() {
  status.value = 'playing';
  if (!canMove()) finish(false);
}

function resetGame() {
  clearTimeout(resultTimer);
  grid = createGrid();
  tiles.value = [...spawnTile(), ...spawnTile()];
  score.value = 0;
  status.value = 'playing';
  isWon.value = false;
  hasWon = false;
}

for (const { keys, vector } of MOVES) {
  useGameKey(keys, (event) => {
    event.preventDefault();
    move(vector);
  });
}
useGameKey(['r'], resetGame);

resetGame();

onBeforeUnmount(() => clearTimeout(resultTimer));
</script>

<template>
  <GamePage>
    <div class="game-wrapper">
      <div class="left-section">
        <div class="board">
          <div v-for="index in SIZE * SIZE" :key="index" class="slot"></div>
          <div
            v-for="tile in tiles"
            :key="tile.id"
            class="tile"
            :class="tile.kind"
            :style="{ '--x': tile.x, '--y': tile.y, '--digits': String(tile.value).length }"
          >
            <div class="tile-face" :data-value="tile.value > WIN_VALUE ? 'super' : tile.value">
              {{ tile.value }}
            </div>
          </div>
        </div>

        <div v-if="status === 'over'" class="overlay-msg">
          <h2 class="menu-title outcome-title" :class="{ won: isWon }">
            {{ isWon ? 'You Win!' : 'Game Over' }}
          </h2>
          <div class="overlay-actions">
            <button v-if="isWon" class="overlay-btn" type="button" @click="keepGoing">
              Keep Going
            </button>
            <button class="overlay-btn" type="button" @click="resetGame">Play Again</button>
          </div>
        </div>
      </div>

      <div class="right-section">
        <h1 class="game-title">2048</h1>

        <div class="info-box score-box">
          <div class="label score-label">Score</div>
          <div class="value score-value">{{ score }}</div>

          <div class="score-divider"></div>

          <div class="label high-score-label">High Score</div>
          <div class="value high-score-value">{{ highScore }}</div>
        </div>

        <GameControls
          :controls="[
            { action: 'Move Tiles', keys: ['↑', '↓', '←', '→'] },
            { action: 'Alternative', keys: ['W', 'A', 'S', 'D'] },
            { action: 'Restart', keys: ['R'] },
          ]"
        />
      </div>
    </div>
  </GamePage>
</template>

<style scoped>
.score-box {
  padding: 16px 10px;
}

.label {
  margin-bottom: 4px;
}

.outcome-title {
  color: #ff4757;
}

.outcome-title.won {
  color: #2ed573;
}

.board {
  --cell: 110px;
  --gap: 12px;
  --step: calc(var(--cell) + var(--gap));
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, var(--cell));
  grid-auto-rows: var(--cell);
  gap: var(--gap);
  padding: var(--gap);
  background: #0d0d0d;
  border-radius: 12px;
}

.slot {
  background: rgba(255, 255, 255, 0.035);
  border-radius: 8px;
}

.tile {
  position: absolute;
  top: var(--gap);
  left: var(--gap);
  width: var(--cell);
  height: var(--cell);
  transform: translate(calc(var(--x) * var(--step)), calc(var(--y) * var(--step)));
  transition: transform 0.1s cubic-bezier(0.25, 1, 0.5, 1);
}

.tile.merged {
  z-index: 1;
}

.tile-face {
  --glow: 0%;
  display: grid;
  place-items: center;
  height: 100%;
  font-size: min(52px, calc(var(--cell) * 1.25 / var(--digits)));
  font-weight: 900;
  line-height: 1;
  color: #ffffff;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
  background: var(--bg);
  border-radius: 8px;
  box-shadow: 0 0 28px color-mix(in srgb, var(--bg) var(--glow), transparent);
}

.spawned .tile-face {
  animation: appear 0.2s cubic-bezier(0.25, 1, 0.5, 1) 0.1s backwards;
}

.merged .tile-face {
  animation: pop 0.2s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s backwards;
}

.tile-face[data-value='2'] {
  --bg: #2f333d;
}

.tile-face[data-value='4'] {
  --bg: #464c5a;
}

.tile-face[data-value='8'] {
  --bg: #4f6a96;
}

.tile-face[data-value='16'] {
  --bg: #3d7be8;
}

.tile-face[data-value='32'] {
  --bg: #1f9bff;
}

.tile-face[data-value='64'] {
  --bg: #f29a2e;
}

.tile-face[data-value='128'] {
  --bg: #ef8522;
  --glow: 30%;
}

.tile-face[data-value='256'] {
  --bg: #ec6f18;
  --glow: 35%;
}

.tile-face[data-value='512'] {
  --bg: #ea5424;
  --glow: 40%;
}

.tile-face[data-value='1024'] {
  --bg: #e43a3a;
  --glow: 45%;
}

.tile-face[data-value='2048'] {
  --bg: #d8102b;
  --glow: 60%;
}

.tile-face[data-value='super'] {
  --bg: #a50f23;
  --glow: 40%;
}

@keyframes appear {
  from {
    opacity: 0;
    transform: scale(0);
  }
}

@keyframes pop {
  from {
    transform: scale(0);
  }
}
</style>
