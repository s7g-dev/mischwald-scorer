export type PwaState = {
  forestEmpty: boolean;
  treeShown: boolean;
  /** Already runs as an installed app. */
  installed: boolean;
  /** The browser offered its install prompt, or it is iOS. */
  canInstall: boolean;
  updateReady: boolean;
};

/** Which of the install button and the update banner to show; a reload would lose a forest. */
export function offers({ forestEmpty, treeShown, installed, canInstall, updateReady }: PwaState): { install: boolean; update: boolean } {
  return { install: forestEmpty && !treeShown && !installed && canInstall, update: forestEmpty && updateReady };
}
