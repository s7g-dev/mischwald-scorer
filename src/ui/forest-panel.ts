import pencilIcon from '../assets/icons/pencil-sparkles.svg?raw';
import trashIcon from '../assets/icons/trash-leaf.svg?raw';
import type { Card } from '../cards/Card';
import { CARDS } from '../cards/catalog';
import { SLOTS, type ForestTree } from '../forest/compose';
import type { Game } from '../game';
import type { ForestScore, TreeScore } from '../score/score';
import { $, el, iconButton, KIND_DE, withSymbol } from './dom';
import { EditDialog } from './edit-dialog';

type QuestionBox = { slug: string; label: HTMLLabelElement; input: HTMLInputElement };

/** The tree count on the "Wald" button and the forest panel: score summary, inputs, one row per tree and "Neues Spiel". */
export class ForestPanel {
  private readonly caveInput = $<HTMLInputElement>('in-cave');
  private readonly resetButton = $<HTMLButtonElement>('reset');
  /** Not confirm(): on phones the camera stays frozen after a native dialog. */
  private readonly resetDialog = $<HTMLDialogElement>('confirm-reset');
  /** Built once and only hidden later, so typing and ticking keep their focus. */
  private readonly questionBoxes: QuestionBox[];
  private readonly editDialog = new EditDialog((index, tree) => {
    this.game.replace(index, tree);
    this.render();
    this.focusRow(index);
  });

  constructor(
    private readonly game: Game,
    private readonly onRender: () => void,
  ) {
    this.caveInput.oninput = () => {
      this.game.setCave(Number(this.caveInput.value));
      this.render();
    };
    this.questionBoxes = CARDS.filter((card) => card.question).map((card) => this.createQuestionBox(card));
    $('inputs').append(...this.questionBoxes.map((box) => box.label));
    this.resetButton.onclick = () => {
      this.resetDialog.returnValue = ''; // Escape keeps the last value
      this.resetDialog.showModal();
    };
    this.resetDialog.onclose = () => {
      if (this.resetDialog.returnValue === 'reset') this.reset();
    };
  }

  render(): void {
    const score = this.game.score();
    this.renderSummary(score);
    this.renderInputs(score);
    this.renderTrees(score);
    this.resetButton.hidden = !this.game.trees.length;
    this.onRender();
  }

  private createQuestionBox(card: Card): QuestionBox {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.onchange = () => {
      this.game.answer(card.slug, input.checked);
      this.render();
    };
    const label = document.createElement('label');
    label.append(input, ` ${card.question}`);
    return { slug: card.slug, label, input };
  }

  private renderSummary(score: ForestScore): void {
    const count = this.game.trees.length;
    $('forest-count').textContent = String(count);
    const pills = [`${count} ${count === 1 ? 'Baum' : 'Bäume'}`, `${score.total} Punkte`];
    if (score.saplings) pills.push(`${score.saplings} Sprösslinge`);
    $('forest-summary').replaceChildren(...pills.map((text) => el('span', 'pill', text)));
  }

  private renderInputs(score: ForestScore): void {
    const { cave, answers } = this.game.inputs;
    if (document.activeElement !== this.caveInput) this.caveInput.value = String(cave);
    for (const { slug, label, input } of this.questionBoxes) {
      input.checked = answers[slug] ?? false;
      label.hidden = !score.needs.some((card) => card.slug === slug);
    }
  }

  private renderTrees(score: ForestScore): void {
    const rows = this.game.trees.map((tree, i) => this.treeRow(tree, score.trees[i], i));
    if (!rows.length) rows.push(el('li', 'empty-note', 'Noch keine Bäume – scanne deinen ersten Baum.'));
    $('forest-list').replaceChildren(...rows);
  }

  /** Points per card; swiping left reveals the edit and remove buttons. */
  private treeRow(tree: ForestTree, score: TreeScore, index: number): HTMLLIElement {
    const info = el('div', 'info');
    const title = el('strong', '');
    title.append(`${index + 1}. `, ...withSymbol(tree.tree), ` · ${score.total} Punkte`);
    info.append(title);
    if (score.tree.points || score.tree.reason) info.append(pointsLine('', [`Baum ${score.tree.points}`], score.tree.reason));
    for (const slot of SLOTS) {
      tree[slot].forEach((card, k) => info.append(pointsLine(`${KIND_DE[slot]}:`, [...withSymbol(card), ` ${score[slot][k].points}`], score[slot][k].reason)));
    }
    if (!SLOTS.some((slot) => tree[slot].length)) info.append(el('div', 'sub', 'ohne Karten'));

    const editButton = iconButton('action edit', pencilIcon, `Baum ${index + 1} bearbeiten`);
    editButton.onclick = () => this.editDialog.open(tree, index);
    const removeButton = iconButton('action remove', trashIcon, `Baum ${index + 1} entfernen`);
    removeButton.onclick = () => this.remove(index);
    const row = el('li', '');
    row.tabIndex = -1;
    row.append(info, editButton, removeButton);
    return row;
  }

  private remove(index: number): void {
    this.game.remove(index);
    this.render();
    this.focusRow(Math.min(index, this.game.trees.length - 1));
  }

  /** Rows are rebuilt on render. Focusing the row, not a button in it, leaves it unswiped. */
  private focusRow(index: number): void {
    ($('forest-list').children[index] as HTMLElement | undefined)?.focus();
  }

  private reset(): void {
    this.game.reset();
    this.render();
  }
}

function pointsLine(label: string, text: (string | Node)[], reason: string): HTMLDivElement {
  const line = el('div', 'sub points-line');
  const body = el('div', '');
  body.append(...text);
  if (reason) body.append(el('div', 'why', reason));
  line.append(label, body);
  return line;
}
