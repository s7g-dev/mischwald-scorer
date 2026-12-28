import { SLOTS, type ForestTree, type PlacedCard, type Tree } from '../forest/compose';
import { $, el, KIND_DE, withSymbol } from './dom';

const FLASH_MS = 1000;
const COOLDOWN_MS = 800;

/** The tree being scanned and the button that adds it. */
export class ScanView {
  private readonly current = $('current');
  private readonly addButton = $<HTMLButtonElement>('add');
  private flashUntil = 0;
  private cooldownUntil = 0;

  onAddTap(handler: () => void): void {
    this.addButton.onclick = handler;
  }

  /** The four slots lie around the tree like the cards on the table. */
  renderTree(tree: ForestTree | undefined): void {
    if (!tree) {
      this.current.replaceChildren(el('p', 'hint', 'Halte einen Baum mittig vor die Kamera'));
      return;
    }
    const grid = el('div', 'cross');
    const slots = SLOTS.map((slot) => slotCell(KIND_DE[slot], tree[slot]));
    const name = el('h2', 'slot-name');
    name.append(...withSymbol(tree.tree));
    grid.append(...slots, name);
    this.current.replaceChildren(grid);
  }

  /** Enables the add button when a tree is ready. */
  setAdd(tree: Tree | undefined): void {
    this.addButton.disabled = !tree;
    if (performance.now() < this.flashUntil) return;
    this.addButton.textContent = 'Hinzufügen';
  }

  /** Call on a tap; false while the cooldown runs, so a double tap adds only once. */
  confirmAdd(): boolean {
    const now = performance.now();
    if (now < this.cooldownUntil) return false;
    this.flashUntil = now + FLASH_MS;
    this.cooldownUntil = now + COOLDOWN_MS;
    this.addButton.textContent = 'Hinzugefügt';
    navigator.vibrate?.(30);
    return true;
  }
}

function slotCell(label: string, cards: PlacedCard[]): HTMLElement {
  const cell = el('div', `slot slot-${label}${cards.length ? '' : ' empty'}`);
  const names = cards.map((card) => {
    const line = el('div', '');
    line.append(...withSymbol(card));
    return line;
  });
  cell.append(el('small', '', label), ...(names.length ? names : ['–']));
  return cell;
}
