/* Puzzle Factory - minimal functional prototype */

(function () {
    'use strict';

    const GRID_SIZE = 6;
    const SOURCE = { row: 2, col: 0 };
    const TARGET = { row: 2, col: GRID_SIZE - 1 };

    const DIRECTIONS = { UP: 'up', RIGHT: 'right', DOWN: 'down', LEFT: 'left' };

    function directionToVector(direction) {
        switch (direction) {
            case DIRECTIONS.UP: return { dr: -1, dc: 0 };
            case DIRECTIONS.RIGHT: return { dr: 0, dc: 1 };
            case DIRECTIONS.DOWN: return { dr: 1, dc: 0 };
            case DIRECTIONS.LEFT: return { dr: 0, dc: -1 };
            default: return { dr: 0, dc: 0 };
        }
    }

    function rotateDirection(direction) {
        switch (direction) {
            case DIRECTIONS.UP: return DIRECTIONS.RIGHT;
            case DIRECTIONS.RIGHT: return DIRECTIONS.DOWN;
            case DIRECTIONS.DOWN: return DIRECTIONS.LEFT;
            case DIRECTIONS.LEFT: return DIRECTIONS.UP;
            default: return DIRECTIONS.RIGHT;
        }
    }

    class Game {
        constructor() {
            this.level = 1;
            this.state = createInitialState(this.level);
            this.gameView = new GameView(this.state, this);
            this.sidePanel = new SidePanel(this.state, this);
            this.simulation = new Simulation(this.state, this.gameView, this);
            this.bindControls();
            this.gameView.renderAll();
            this.sidePanel.render();
            this.updateStatus('Select a part, then click the grid to place →');
            // Show Level 1 intro optionally skipped
        }

        bindControls() {
            const startBtn = document.getElementById('startBtn');
            const stopBtn = document.getElementById('stopBtn');
            const resetBtn = document.getElementById('resetBtn');
            startBtn.addEventListener('click', () => this.simulation.start());
            stopBtn.addEventListener('click', () => this.simulation.pause());
            resetBtn.addEventListener('click', () => this.reset());
        }

        updateStatus(text) {
            const el = document.getElementById('status');
            el.textContent = text;
        }

        reset() {
            this.simulation.pause();
            this.state = createInitialState(this.level);
            this.gameView.setState(this.state);
            this.sidePanel.setState(this.state);
            this.simulation.setState(this.state);
            this.gameView.renderAll();
            this.sidePanel.render();
            this.updateStatus('Reset. Build a path to the target!');
        }

        startLevel(level) {
            this.level = level;
            this.reset();
            if (level === 2) {
                this.updateStatus('Level 2: Pack the object into a parcel and deliver!');
            }
        }

        canPlacePart(row, col, type) {
            if (!inBounds(row, col)) return false;
            if (row === SOURCE.row && col === SOURCE.col) return false;
            if (row === TARGET.row && col === TARGET.col) return false;
            const cell = this.state.grid[row][col];
            if (cell.type) return false;
            if (type === 'conveyor' && this.state.inventory.conveyor <= 0) return false;
            if (type === 'blocker' && this.state.inventory.blocker <= 0) return false;
            return true;
        }

        placePart(row, col, payload) {
            const type = payload.type;
            if (!this.canPlacePart(row, col, type)) return false;
            const cell = this.state.grid[row][col];
            if (type === 'conveyor') {
                cell.type = 'conveyor';
                cell.dir = DIRECTIONS.RIGHT;
                this.state.inventory.conveyor -= 1;
            } else if (type === 'blocker') {
                cell.type = 'blocker';
                this.state.inventory.blocker -= 1;
            } else if (type === 'pack') {
                const dir = DIRECTIONS.RIGHT;
                const v = directionToVector(dir);
                const tailRow = row + v.dr;
                const tailCol = col + v.dc;
                if (!inBounds(tailRow, tailCol)) return false;
                const tailCell = this.state.grid[tailRow][tailCol];
                if (tailCell.type) return false;
                if (row === SOURCE.row && col === SOURCE.col) return false;
                if (tailRow === SOURCE.row && tailCol === SOURCE.col) return false;
                if (row === TARGET.row && col === TARGET.col) return false;
                if (tailRow === TARGET.row && tailCol === TARGET.col) return false;
                const packId = this.state.nextPackId++;
                this.state.grid[row][col] = { type: 'pack', packId, head: true, dir };
                this.state.grid[tailRow][tailCol] = { type: 'pack', packId, head: false, dir };
                this.state.inventory.pack -= 1;
            }
            this.gameView.renderCell(row, col);
            if (type === 'pack') {
                const v2 = directionToVector(DIRECTIONS.RIGHT);
                this.gameView.renderCell(row + v2.dr, col + v2.dc);
            }
            this.sidePanel.render();
            return true;
        }

        deletePart(row, col) {
            if (!inBounds(row, col)) return;
            const cell = this.state.grid[row][col];
            if (!cell.type) return;
            if (cell.type === 'conveyor') this.state.inventory.conveyor += 1;
            if (cell.type === 'blocker') this.state.inventory.blocker += 1;
            if (cell.type === 'pack') {
                const head = cell.head ? { row, col } : findPackHead(this.state, cell.packId);
                if (head) {
                    const v = directionToVector(this.state.grid[head.row][head.col].dir);
                    const tail = { row: head.row + v.dr, col: head.col + v.dc };
                    this.state.grid[head.row][head.col] = { type: null };
                    if (inBounds(tail.row, tail.col)) this.state.grid[tail.row][tail.col] = { type: null };
                    this.state.inventory.pack += 1;
                    this.gameView.renderCell(head.row, head.col);
                    if (inBounds(tail.row, tail.col)) this.gameView.renderCell(tail.row, tail.col);
                    this.sidePanel.render();
                    return;
                }
            }
            this.state.grid[row][col] = { type: null };
            this.gameView.renderCell(row, col);
            this.sidePanel.render();
        }

        setSelected(typeOrNull) {
            this.state.selected = typeOrNull;
            this.sidePanel.renderSelected();
        }

        rotatePart(row, col) {
            const cell = this.state.grid[row][col];
            if (cell.type === 'conveyor') {
                cell.dir = rotateDirection(cell.dir);
                this.gameView.renderCell(row, col);
            } else if (cell.type === 'pack') {
                // Attempt toggle orientation between RIGHT and DOWN, keeping head at this cell
                const isHead = !!cell.head;
                const head = isHead ? { row, col } : findPackHead(this.state, cell.packId);
                if (!head) return;
                const currentDir = this.state.grid[head.row][head.col].dir;
                const newDir = currentDir === DIRECTIONS.RIGHT ? DIRECTIONS.DOWN : DIRECTIONS.RIGHT;
                const vOld = directionToVector(currentDir);
                const oldTail = { row: head.row + vOld.dr, col: head.col + vOld.dc };
                const vNew = directionToVector(newDir);
                const newTail = { row: head.row + vNew.dr, col: head.col + vNew.dc };
                if (!inBounds(newTail.row, newTail.col)) return;
                const newTailCell = this.state.grid[newTail.row][newTail.col];
                // Allow occupying the old tail cell, but otherwise require empty
                const occupyingSamePack = (newTail.row === oldTail.row && newTail.col === oldTail.col);
                if (!occupyingSamePack && newTailCell.type) return;
                // Clear old tail if moving
                if (!occupyingSamePack) {
                    this.state.grid[oldTail.row][oldTail.col] = { type: null };
                }
                // Set new configuration
                this.state.grid[head.row][head.col] = { type: 'pack', packId: cell.packId, head: true, dir: newDir };
                this.state.grid[newTail.row][newTail.col] = { type: 'pack', packId: cell.packId, head: false, dir: newDir };
                this.gameView.renderCell(head.row, head.col);
                this.gameView.renderCell(oldTail.row, oldTail.col);
                this.gameView.renderCell(newTail.row, newTail.col);
            }
        }
    }

    class GameView {
        constructor(state, game) {
            this.state = state;
            this.game = game;
            this.boardEl = document.getElementById('board');
            this.overlayEl = document.getElementById('overlay');
            this.parcelEl = null;
            this.buildGrid();
        }

        setState(state) { this.state = state; }

        buildGrid() {
            this.boardEl.innerHTML = '';
            for (let r = 0; r < GRID_SIZE; r += 1) {
                for (let c = 0; c < GRID_SIZE; c += 1) {
                    const cellEl = document.createElement('div');
                    cellEl.className = 'cell';
                    if (r === SOURCE.row && c === SOURCE.col) cellEl.classList.add('source');
                    if (r === TARGET.row && c === TARGET.col) cellEl.classList.add('target');
                    cellEl.dataset.row = String(r);
                    cellEl.dataset.col = String(c);
                    // Click to place selected or rotate existing conveyor
                    cellEl.addEventListener('click', () => {
                        const row = Number(cellEl.dataset.row);
                        const col = Number(cellEl.dataset.col);
                        const cell = this.state.grid[row][col];
                        if (cell.type) {
                            this.game.rotatePart(row, col);
                        } else if (this.state.selected) {
                            this.game.placePart(row, col, { type: this.state.selected });
                        }
                    });
                    this.boardEl.appendChild(cellEl);
                }
            }
        }

        renderAll() {
            for (let r = 0; r < GRID_SIZE; r += 1) {
                for (let c = 0; c < GRID_SIZE; c += 1) {
                    this.renderCell(r, c);
                }
            }
            this.ensureParcelElement();
            this.positionParcelAtCell(this.state.parcel.row, this.state.parcel.col, 0, this.state.parcel.dir);
        }

        ensureParcelElement() {
            this.overlayEl.innerHTML = '';
            const parcel = document.createElement('div');
            parcel.className = 'parcel';
            if (!this.state.parcel.isPacked) parcel.classList.add('placeholder');
            this.overlayEl.appendChild(parcel);
            this.parcelEl = parcel;
        }

        renderCell(row, col) {
            const index = row * GRID_SIZE + col;
            const cellEl = this.boardEl.children[index];
            cellEl.innerHTML = '';
            const cell = this.state.grid[row][col];
            if (cell.type) {
                const tile = document.createElement('div');
                tile.classList.add('tile');
                if (cell.type === 'conveyor') {
                    tile.classList.add('conveyor');
                    tile.classList.add(`dir-${cell.dir}`);
                } else if (cell.type === 'blocker') {
                    tile.classList.add('blocker');
                } else if (cell.type === 'pack') {
                    tile.classList.add('pack');
                    tile.classList.add(cell.dir === 'right' ? 'horizontal' : 'vertical');
                    if (cell.head) tile.classList.add('head');
                }
                const del = document.createElement('div');
                del.className = 'delete-btn';
                del.textContent = '×';
                del.addEventListener('click', (ev) => {
                    ev.stopPropagation();
                    this.game.deletePart(row, col);
                });
                // For multi-cell pack, show delete only on head
                if (cell.type !== 'pack' || cell.head) tile.appendChild(del);
                cellEl.appendChild(tile);
            }
        }

        positionParcelAtCell(row, col, tBetween, dir) {
            if (!this.parcelEl) return;
            const cellSize = 72; // must match CSS var
            const gap = 6;
            const inset = 16; // padding of board-section
            // Base top-left of cell in overlay space
            const xCell = col * (cellSize + gap);
            const yCell = row * (cellSize + gap);
            // Center offset within cell for the parcel size (46px)
            const centerOffset = (cellSize - 46) / 2;
            let dx = 0;
            let dy = 0;
            const v = directionToVector(dir);
            dx = v.dc * tBetween * (cellSize + gap);
            dy = v.dr * tBetween * (cellSize + gap);
            const x = xCell + centerOffset + dx;
            const y = yCell + centerOffset + dy;
            this.parcelEl.style.transform = `translate(${x}px, ${y}px)`;
        }

        setParcelPacked(isPacked) {
            if (!this.parcelEl) return;
            this.parcelEl.classList.toggle('placeholder', !isPacked);
        }

        triggerConfetti() {
            const colors = ['#ffd34d', '#6c8cff', '#ff668c', '#3ccf6e', '#8b75ff'];
            const wrap = this.overlayEl; // confetti over board
            for (let i = 0; i < 60; i += 1) {
                const p = document.createElement('div');
                p.className = 'confetti';
                p.style.left = `${Math.random() * (wrap.clientWidth - 8)}px`;
                p.style.setProperty('--x', `${(Math.random() * 40 - 20).toFixed(1)}px`);
                p.style.background = colors[Math.floor(Math.random() * colors.length)];
                p.style.top = '-8px';
                wrap.appendChild(p);
                setTimeout(() => p.remove(), 1400);
            }
        }
    }

    class SidePanel {
        constructor(state, game) {
            this.state = state;
            this.game = game;
            this.inventoryEl = document.getElementById('inventory');
            this.selectedEl = document.getElementById('selected');
            this.cards = [
                { type: 'conveyor', label: 'Conveyor', css: 'conveyor' },
                { type: 'pack', label: 'Pack Machine', css: 'pack' },
                { type: 'blocker', label: 'Blocker', css: 'blocker' }
            ];
        }

        setState(state) { this.state = state; }

        render() {
            this.inventoryEl.innerHTML = '';
            for (const card of this.cards) {
                const count = this.state.inventory[card.type];
                const el = document.createElement('div');
                el.className = `card ${card.css}`;
                if (this.state.selected === card.type) {
                    el.style.borderStyle = 'solid';
                }
                el.addEventListener('click', () => {
                    if (count > 0) {
                        this.game.setSelected(card.type);
                        this.render();
                    }
                });
                const icon = document.createElement('div');
                icon.className = `icon`;
                if (card.type === 'conveyor') icon.innerHTML = '➤';
                else if (card.type === 'blocker') icon.innerHTML = '⛔';
                else if (card.type === 'pack') icon.innerHTML = '📦';
                const label = document.createElement('div');
                label.className = 'label';
                label.textContent = card.label;
                const cnt = document.createElement('div');
                cnt.className = 'count';
                cnt.textContent = String(count);
                el.appendChild(icon);
                el.appendChild(label);
                el.appendChild(cnt);
                this.inventoryEl.appendChild(el);
            }
            this.renderSelected();
        }

        renderSelected() {
            if (!this.selectedEl) return;
            this.selectedEl.innerHTML = '';
            const wrap = document.createElement('div');
            const icon = document.createElement('div');
            icon.className = 'icon';
            const label = document.createElement('div');
            label.className = 'label';
            if (!this.state.selected) {
                icon.textContent = '—';
                label.textContent = 'Selected: None';
            } else {
                const map = { conveyor: 'Conveyor', blocker: 'Blocker', pack: 'Pack Machine' };
                const mapIcon = { conveyor: '➤', blocker: '⛔', pack: '📦' };
                label.textContent = 'Selected: ' + (map[this.state.selected] || this.state.selected);
                icon.textContent = mapIcon[this.state.selected] || '?';
            }
            wrap.appendChild(icon);
            wrap.appendChild(label);
            this.selectedEl.appendChild(wrap);
        }
    }

    class Simulation {
        constructor(state, view, game) {
            this.state = state;
            this.view = view;
            this.game = game;
            this.running = false;
            this._raf = 0;
            this.lastTime = 0;
            this.speedCellsPerSecond = 2; // tune for feel
            this.loop = this.loop.bind(this);
        }

        setState(state) { this.state = state; }

        start() {
            if (this.running) return;
            this.running = true;
            this.lastTime = performance.now();
            this.game.updateStatus('Simulating…');
            this._raf = requestAnimationFrame(this.loop);
        }

        pause() {
            if (!this.running) return;
            this.running = false;
            cancelAnimationFrame(this._raf);
            this.game.updateStatus('Stopped');
        }

        resetParcel() {
            this.state.parcel.row = SOURCE.row;
            this.state.parcel.col = SOURCE.col;
            this.state.parcel.dir = DIRECTIONS.RIGHT; // source pushes right
            this.state.parcel.progress = 0;
            this.view.positionParcelAtCell(this.state.parcel.row, this.state.parcel.col, 0, this.state.parcel.dir);
        }

        loop(now) {
            if (!this.running) return;
            const dt = Math.min(0.05, (now - this.lastTime) / 1000);
            this.lastTime = now;
            this.step(dt);
            this._raf = requestAnimationFrame(this.loop);
        }

        step(dt) {
            const parcel = this.state.parcel;
            // If parcel is just started, ensure on source
            if (parcel.row === SOURCE.row && parcel.col === SOURCE.col && parcel.progress === 0) {
                // source behaves like a right conveyor
                parcel.dir = DIRECTIONS.RIGHT;
            }

            // If current cell is blocker, stop at cell center
            const currentCell = this.state.grid[parcel.row][parcel.col];
            if (currentCell.type === 'blocker') {
                parcel.progress = 0;
                this.game.updateStatus('Blocked!');
                this.view.positionParcelAtCell(parcel.row, parcel.col, 0, parcel.dir);
                return;
            }

            // Determine drive direction: tiles drive the parcel, else it waits (source injects)
            const effectiveDir = (parcel.row === SOURCE.row && parcel.col === SOURCE.col)
                ? DIRECTIONS.RIGHT
                : (currentCell.type === 'conveyor' || currentCell.type === 'pack' ? currentCell.dir : null);

            if (!effectiveDir) {
                // No conveyor, parcel rests
                parcel.progress = 0;
                this.game.updateStatus('Parcel is waiting. Build conveyors!');
                this.view.positionParcelAtCell(parcel.row, parcel.col, 0, parcel.dir);
                return;
            }

            parcel.dir = effectiveDir;
            parcel.progress += this.speedCellsPerSecond * dt;
            if (parcel.progress >= 1) {
                // Move to next cell
                parcel.progress -= 1;
                const v = directionToVector(parcel.dir);
                const nextRow = parcel.row + v.dr;
                const nextCol = parcel.col + v.dc;
                // Check bounds
                if (!inBounds(nextRow, nextCol)) {
                    // Fell off board, reset
                    this.game.updateStatus('Fell off the board. Resetting parcel…');
                    this.resetParcel();
                    return;
                }
                const nextCell = this.state.grid[nextRow][nextCol];
                // Pack machine teleport logic when leaving head
                if (currentCell.type === 'pack' && currentCell.head) {
                    // Compute out cell beyond tail
                    const v2 = directionToVector(currentCell.dir);
                    const tailRow = parcel.row + v2.dr;
                    const tailCol = parcel.col + v2.dc;
                    const outRow = tailRow + v2.dr;
                    const outCol = tailCol + v2.dc;
                    // transform to packed parcel
                    parcel.isPacked = true;
                    this.view.setParcelPacked(true);
                    if (inBounds(outRow, outCol)) {
                        const outCell = this.state.grid[outRow][outCol];
                        if (outCell.type !== 'blocker') {
                            parcel.row = outRow;
                            parcel.col = outCol;
                            parcel.progress = 0;
                            return;
                        }
                    }
                    // fallback to tail cell if blocked/out of bounds
                    parcel.row = tailRow;
                    parcel.col = tailCol;
                    parcel.progress = 0;
                    return;
                }

                // If next cell is blocker, stop at current cell edge
                if (nextCell.type === 'blocker') {
                    parcel.progress = 0;
                    this.game.updateStatus('Blocked ahead!');
                } else {
                    parcel.row = nextRow;
                    parcel.col = nextCol;
                }
            }

            // Win condition
            if (parcel.row === TARGET.row && parcel.col === TARGET.col && (!!parcel.isPacked || this.game.level === 1)) {
                this.view.positionParcelAtCell(parcel.row, parcel.col, 0, parcel.dir);
                this.running = false;
                cancelAnimationFrame(this._raf);
                this.game.updateStatus('You delivered the parcel! 🎉');
                this.view.triggerConfetti();
                if (this.game.level === 1) {
                    setTimeout(() => this.game.showLevel2Intro(), 600);
                }
                return;
            }

            this.view.positionParcelAtCell(parcel.row, parcel.col, parcel.progress, parcel.dir);
        }
    }

    function inBounds(row, col) {
        return row >= 0 && row < GRID_SIZE && col >= 0 && col < GRID_SIZE;
    }

    function createInitialState(level) {
        const grid = new Array(GRID_SIZE).fill(null).map(() => new Array(GRID_SIZE).fill(null).map(() => ({ type: null })));
        const isPacked = level === 1; // level 1 starts as parcel; level 2 starts as placeholder
        const inventory = level === 1
            ? { conveyor: 10, blocker: 4, pack: 0 }
            : { conveyor: 10, blocker: 4, pack: 2 };
        return {
            grid,
            inventory,
            parcel: { row: SOURCE.row, col: SOURCE.col, dir: DIRECTIONS.RIGHT, progress: 0, isPacked },
            selected: null,
            nextPackId: 1
        };
    }

    function findPackHead(state, packId) {
        for (let r = 0; r < GRID_SIZE; r += 1) {
            for (let c = 0; c < GRID_SIZE; c += 1) {
                const cell = state.grid[r][c];
                if (cell.type === 'pack' && cell.packId === packId && cell.head) return { row: r, col: c };
            }
        }
        return null;
    }

    // Initialize
    window.addEventListener('DOMContentLoaded', () => {
        const game = new Game();
        game.showLevel2Intro = function () {
            const modal = document.getElementById('modal');
            const title = document.getElementById('modal-title');
            const desc = document.getElementById('modal-desc');
            const btn = document.getElementById('modal-continue');
            title.textContent = 'Level 2';
            desc.textContent = 'New piece: Pack Machine (1x2). Feed the object through to turn it into a parcel!';
            modal.classList.remove('hidden');
            const onClick = () => {
                btn.removeEventListener('click', onClick);
                modal.classList.add('hidden');
                game.startLevel(2);
            };
            btn.addEventListener('click', onClick);
        };
        // expose for debugging in console
        window.__puzzleFactory = game;
    });
})();


