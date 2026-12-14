/**
 * Facts the site states in more than one place, kept here so each is written once.
 * A value still to be supplied is TODO: visitors see a dash, and `grep TODO_REZI`
 * lists every one of them.
 */
export const TODO = '—';

export const site = {
  /**
   * The Live Telescope is a later goal; the cards and capsules come first. While
   * `live` is false the home page leaves out its night and telescope scenes and
   * no date, model or camera is printed anywhere.
   */
  telescope: {
    live: false,
    firstLightTarget: TODO, // TODO_REZI: target first-light date, once there is one
  },
};

/** One line for every place that says where the telescope stands. */
export function telescopeStatus(): string {
  const { firstLightTarget } = site.telescope;
  return firstLightTarget === TODO ? 'Live Telescope · planned' : `Live Telescope · planned, target ${firstLightTarget}`;
}

/** The same, as a sentence for running text. */
export function telescopeSentence(): string {
  const { firstLightTarget } = site.telescope;
  return firstLightTarget === TODO ? 'A Live Telescope is planned.' : `A Live Telescope is planned, with first light targeted for ${firstLightTarget}.`;
}

/** When a telescope perk opens, as a clause: "Voting opens once the Live Telescope is running." */
export const TELESCOPE_WHEN = 'once the Live Telescope is running';
