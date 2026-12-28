import infoIcon from '../assets/icons/badge-info.svg?raw';
import { $, iconButton } from './dom';
import infoText from './info.html?raw';

export function setUpInfo(): void {
  $('info-text').innerHTML = infoText;
  const button = iconButton('info', infoIcon, 'Info zur App');
  button.onclick = () => $<HTMLDialogElement>('info').showModal();
  $('stage').append(button);
}
