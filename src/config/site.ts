/**
 * Facts the site states in more than one place, kept here so each is written once.
 * A value still to be supplied is TODO: visitors see a dash, and `grep TODO_REZI`
 * lists every one of them.
 */
export const TODO = '—';

export const site = {
  contactEmail: TODO, // TODO_REZI: the contact mailbox (intended hello@skychaser.io, once it receives mail)
  /** Where the home page's 'new series' sign-up note is mailed. Kept as it was until contactEmail is set. */
  signupEmail: 'info@astroman.ge', // TODO_REZI: switch to contactEmail once that mailbox exists

  founder: { name: 'Rezi', x: 'https://x.com/Rezz992', handle: '@Rezz992' },
  legalEntity: TODO, // TODO_REZI: the legal entity that operates Skychaser
  operatorDisclosure: TODO, // TODO_REZI: who operates the site and sells the capsules, in one sentence

  /** The brand's own profiles, for the footer and the JSON-LD sameAs. */
  social: [{ name: 'X', handle: '@SkychaserIO', href: 'https://x.com/SkychaserIO' }],

  /**
   * The Live Telescope is a later goal; the cards and capsules come first. While
   * `live` is false the home page leaves out its night and telescope scenes and
   * no date, model or camera is printed anywhere.
   */
  telescope: {
    live: false,
    firstLightTarget: TODO, // TODO_REZI: target first-light date, once there is one
  },

  /** What /proof points at on chain. A value left TODO prints as a dash, never as a link. */
  proof: {
    collectionAddress: TODO, // TODO_REZI: the cards' collection address
    sampleCardSolscan: TODO, // TODO_REZI: a Solscan URL for one minted card
    paymentRecipient: TODO, // TODO_REZI: the program or wallet that receives capsule and card payments
    onChainSummary: TODO, // TODO_REZI: one plain sentence on what is on chain and what is not
  },
};

/** A mailto link for an address, or null while it is still TODO. */
export function mailto(address: string): string | null {
  return address === TODO ? null : `mailto:${address}`;
}

/** A Solscan account link for an address, or null while the address is still TODO. */
export function solscanAccount(address: string): string | null {
  return address === TODO ? null : `https://solscan.io/account/${address}`;
}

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
