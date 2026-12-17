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
  social: [
    { name: 'X', handle: '@SkychaserIO', href: 'https://x.com/SkychaserIO' },
    { name: 'Telegram', handle: 'Telegram', href: TODO }, // TODO_REZI: the Telegram channel or group link
  ],

  /**
   * The Live Telescope is a later goal; the cards and capsules come first. While
   * `live` is false the home page leaves out its night and telescope scenes and
   * no date, model or camera is printed anywhere.
   */
  telescope: {
    live: false,
    firstLightTarget: TODO, // TODO_REZI: target first-light date, once there is one
    model: TODO, // TODO_REZI: the telescope as it should be printed (the site said 'NexStar 6SE · 150 mm')
    camera: TODO, // TODO_REZI: the camera as it should be printed (the node record says 'ZWO ASI585MC')
  },

  /** Awards and grants for the footer. Empty: the footer prints nothing for it. */
  recognition: [
    // TODO_REZI: links needed before these can go in, e.g.
    // { name: 'Tether Frontier — 1st place', href: 'TODO_REZI' },
    // { name: 'Superteam grant', href: 'TODO_REZI' },
  ] as { name: string; href: string }[],

  /**
   * On: the shelf, card pages and the zoom sheet print the release ('Genesis') where they now print
   * '38 of 1,800 left', and the home collection drops '1,800 editions'. Edition numbers (No. 07 of 1,800)
   * on a held edition are its identity and stay.
   */
  hideEditionTotals: false,
  releaseLabel: 'Genesis',

  /** Pages that exist but are not ready to be linked. Off: the route still works, nothing links to it. */
  features: {
    vote: false,
    voyage: false,
  },

  /** The 'Last updated' line on each legal page. */
  legalUpdated: {
    terms: '23 September 2026', // TODO_REZI: move to the date the reviewed terms (eligibility, governing law, redemption) take effect
    privacy: '23 September 2026',
  },

  /** Who may buy. Every line here needs a lawyer before launch. */
  eligibility: {
    minimumAge: '18', // TODO_REZI: 18+ as briefed; confirm with a lawyer
    regions: TODO, // TODO_REZI: the countries where capsules and cards may be bought
    sanctions: TODO, // TODO_REZI: the sanctions clause (which lists, which countries are excluded)
    governingLaw: TODO, // TODO_REZI: the governing law and courts
  },

  /** Physical prizes (specimens today; instruments and stones may follow). */
  redemption: {
    shippingOpens: 'now', // 'now' while items ship today; otherwise a date, or TODO
    regions: TODO, // TODO_REZI: where physical items can be sent
    shippingAndDuties: TODO, // TODO_REZI: who pays shipping and import duties
    timeline: TODO, // TODO_REZI: how long from a redemption request to delivery
    meaning: TODO, // TODO_REZI: what 'redeem' means: what the holder does, what happens to the card
  },

  /** What /proof points at on chain. A value left TODO prints as a dash, never as a link. */
  proof: {
    collectionAddress: TODO, // TODO_REZI: the cards' collection address
    sampleCardSolscan: TODO, // TODO_REZI: a Solscan URL for one minted card
    paymentRecipient: TODO, // TODO_REZI: the program or wallet that receives capsule and card payments
    onChainSummary: TODO, // TODO_REZI: one plain sentence on what is on chain and what is not
    verifierScriptUrl: TODO, // TODO_REZI: a public script that re-runs a capsule's draw from the log (e.g. a GitHub gist or repo file)
  },
};

/** What a card's supply line says: '38 of 1,800 left', or the release while totals are hidden. */
export function supplyLine(remaining: number, editionSize: number): string {
  return site.hideEditionTotals ? site.releaseLabel : `${remaining} of ${editionSize} left`;
}

/** The one promise every page makes about a physical item. */
export const PRIZE_WORDING =
  site.redemption.shippingOpens === 'now'
    ? 'Reserved specimen, ready to ship now'
    : `Reserved specimen, shipping opens ${site.redemption.shippingOpens}`;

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
