import trashIcon from '../assets/icons/trash-leaf.svg?raw';
import { BY_SLUG, cardsFor } from '../cards/catalog';
import { SLOTS, type ForestTree, type PlacedCard, type Slot } from '../forest/compose';
import { $, el, iconButton, KIND_DE, symbolOf } from './dom';

const UNKNOWN = '?';

/** One card being edited; its selects hold the working copy, so the game's tree stays untouched until saved. */
type Row = { card: PlacedCard; element: HTMLDivElement; number: HTMLSpanElement; species: HTMLSelectElement; symbol: HTMLSelectElement; remove?: HTMLButtonElement };

/** The modal that edits the species and symbols of one tree, and adds or removes its attached cards. */
export class EditDialog {
  private readonly dialog = $<HTMLDialogElement>('edit');
  private tree!: ForestTree;
  private index = 0;
  private treeRow?: Row;
  private rows!: Record<Slot, Row[]>;

  constructor(onSave: (index: number, tree: ForestTree) => void) {
    this.dialog.onclose = () => {
      if (this.dialog.returnValue === 'save') onSave(this.index, this.edited());
    };
  }

  open(tree: ForestTree, index: number): void {
    this.tree = tree;
    this.index = index;
    this.rows = { top: [], bottom: [], left: [], right: [] };
    $('edit-title').textContent = `Baum ${index + 1} bearbeiten`;
    $('edit-cards').replaceChildren(this.treeSection(), ...SLOTS.map((slot) => this.slotSection(slot)));
    this.dialog.returnValue = ''; // Escape keeps the last value
    this.dialog.showModal();
  }

  private treeSection(): HTMLElement {
    const section = el('section', '');
    section.append(el('h3', '', KIND_DE.tree));
    this.treeRow = undefined;
    if (this.tree.tree.kind === 'sapling') {
      section.append(el('div', 'sub', KIND_DE.sapling));
      return section;
    }
    const row = createRow(this.tree.tree);
    describeRow(row, KIND_DE.tree);
    row.species.onchange = () => {
      row.symbol.value = row.species.value;
      if (!row.symbol.value) row.symbol.value = UNKNOWN;
    };
    this.treeRow = row;
    section.append(row.element);
    return section;
  }

  private slotSection(slot: Slot): HTMLElement {
    const section = el('section', '');
    const list = el('div', '');
    const addButton = el('button', '', '+ Karte');
    addButton.type = 'button';
    addButton.ariaLabel = `Karte ${KIND_DE[slot]} hinzufügen`;
    const add = (card: PlacedCard): Row => {
      const row = createRow(card);
      row.remove = iconButton('action remove', trashIcon, '');
      row.remove.onclick = () => this.removeRow(slot, row, addButton);
      row.element.append(row.remove);
      this.rows[slot].push(row);
      list.append(row.element);
      this.number(slot);
      return row;
    };
    addButton.onclick = () => {
      const last = this.rows[slot].at(-1);
      add({ kind: slot, species: last && valueOf(last.species) }).element.focus();
    };
    this.tree[slot].forEach(add);
    section.append(el('h3', '', KIND_DE[slot]), list, addButton);
    return section;
  }

  private removeRow(slot: Slot, row: Row, addButton: HTMLButtonElement): void {
    const rows = this.rows[slot];
    const at = rows.indexOf(row);
    rows.splice(at, 1);
    row.element.remove();
    this.number(slot);
    (rows[at]?.element ?? rows[at - 1]?.element ?? addButton).focus();
  }

  /** Cards sharing a position are told apart by number. */
  private number(slot: Slot): void {
    const rows = this.rows[slot];
    rows.forEach((row, i) => describeRow(row, KIND_DE[slot], rows.length > 1 ? `Karte ${i + 1}` : ''));
  }

  private edited(): ForestTree {
    const slot = (s: Slot) => this.rows[s].map(cardOf);
    return { tree: this.treeRow ? cardOf(this.treeRow) : this.tree.tree, top: slot('top'), bottom: slot('bottom'), left: slot('left'), right: slot('right') };
  }
}

function createRow(card: PlacedCard): Row {
  const element = el('div', 'card-row');
  element.role = 'group';
  element.tabIndex = -1; // focus goes to the row, never to a select: iOS opens the picker of a focused select
  const number = el('span', 'sub');
  const species = select(cardsFor(card.kind).map((c) => c.slug), card.species);
  const symbol = select(cardsFor('tree').map((c) => c.slug), symbolOf(card));
  element.append(number, labelled('Art', species), labelled('Symbol', symbol));
  return { card, element, number, species, symbol };
}

/** A select of card names; the current value is kept even when the list does not allow it. */
function select(slugs: string[], current = UNKNOWN): HTMLSelectElement {
  const values = [UNKNOWN, ...slugs];
  if (!values.includes(current)) values.push(current);
  const element = el('select', '');
  element.append(...values.map((value) => new Option(BY_SLUG.get(value)?.name ?? value, value)));
  element.value = current;
  return element;
}

function labelled(text: string, control: HTMLSelectElement): HTMLLabelElement {
  const label = el('label', '', text);
  label.append(control);
  return label;
}

/** Shows the row's number and gives its controls names that say which card they belong to. */
function describeRow(row: Row, position: string, number = ''): void {
  const card = number ? `${position} ${number}` : position;
  row.number.textContent = number;
  row.element.ariaLabel = card;
  row.species.ariaLabel = `Art, ${card}`;
  row.symbol.ariaLabel = `Symbol, ${card}`;
  if (row.remove) row.remove.ariaLabel = `${card} entfernen`;
}

function valueOf(control: HTMLSelectElement): string | undefined {
  return control.value === UNKNOWN ? undefined : control.value;
}

function cardOf({ card, species, symbol }: Row): PlacedCard {
  return { kind: card.kind, species: valueOf(species), symbol: valueOf(symbol) };
}
