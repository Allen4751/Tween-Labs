export type CutoutKind = 'pose' | 'head' | 'mouth' | 'hand' | 'prop' | 'fx';

export interface SkitCutoutItem {
  id: string;
  label: string;
  kind: CutoutKind;
  src: string;
  /** Preferred height ratio relative to canvas height when dropped onto stage */
  defaultHeightRatio: number;
}

export interface SkitCutoutPack {
  id: string;
  name: string;
  role: string;
  accent: string;
  kind: 'character' | 'kit';
  items: SkitCutoutItem[];
}

export const SKIT_CUTOUT_PACKS: SkitCutoutPack[] = [
  {
    id: 'marcus',
    name: 'Marcus (Hoodie)',
    role: 'Cool / Skeptical Lead',
    accent: '#881337',
    kind: 'character',
    items: [
      { id: 'marcus-pose-front', label: 'Front · Arms Crossed', kind: 'pose', src: '/assets/skit-packs/marcus/pose-front-crossed.png', defaultHeightRatio: 0.72 },
      { id: 'marcus-pose-34', label: '3/4 · Hands in Pocket', kind: 'pose', src: '/assets/skit-packs/marcus/pose-three-quarter-pocket.png', defaultHeightRatio: 0.72 },
      { id: 'marcus-pose-side', label: 'Side · Profile', kind: 'pose', src: '/assets/skit-packs/marcus/pose-side-profile.png', defaultHeightRatio: 0.72 },
      { id: 'marcus-head-neutral', label: 'Neutral Look', kind: 'head', src: '/assets/skit-packs/marcus/head-neutral.png', defaultHeightRatio: 0.34 },
      { id: 'marcus-head-side-eye', label: 'Side-Eye Doubt', kind: 'head', src: '/assets/skit-packs/marcus/head-side-eye.png', defaultHeightRatio: 0.34 },
      { id: 'marcus-head-angry', label: 'Annoyed / Grumpy', kind: 'head', src: '/assets/skit-packs/marcus/head-angry.png', defaultHeightRatio: 0.34 },
      { id: 'marcus-head-worried', label: 'Worried / Confused', kind: 'head', src: '/assets/skit-packs/marcus/head-worried.png', defaultHeightRatio: 0.34 },
      { id: 'marcus-head-nervous', label: 'Nervous Sweat', kind: 'head', src: '/assets/skit-packs/marcus/head-nervous.png', defaultHeightRatio: 0.34 },
      { id: 'marcus-head-shocked', label: 'Shocked Scream', kind: 'head', src: '/assets/skit-packs/marcus/head-shocked.png', defaultHeightRatio: 0.34 },
    ],
  },
  {
    id: 'devon',
    name: 'Devon (Phone Guy)',
    role: 'Expressive / Chaotic Friend',
    accent: '#1f2937',
    kind: 'character',
    items: [
      { id: 'devon-pose-front', label: 'Front · Pockets', kind: 'pose', src: '/assets/skit-packs/devon/pose-front-pocket.png', defaultHeightRatio: 0.70 },
      { id: 'devon-pose-34', label: '3/4 · Holding Phone', kind: 'pose', src: '/assets/skit-packs/devon/pose-three-quarter-phone.png', defaultHeightRatio: 0.70 },
      { id: 'devon-pose-side', label: 'Side · Checking Phone', kind: 'pose', src: '/assets/skit-packs/devon/pose-side-phone.png', defaultHeightRatio: 0.70 },
      { id: 'devon-head-happy', label: 'Big Happy Laugh', kind: 'head', src: '/assets/skit-packs/devon/head-happy.png', defaultHeightRatio: 0.32 },
      { id: 'devon-head-confused', label: 'Raised Brow Confused', kind: 'head', src: '/assets/skit-packs/devon/head-confused.png', defaultHeightRatio: 0.32 },
      { id: 'devon-head-worried', label: 'Wide-Eyed Worried', kind: 'head', src: '/assets/skit-packs/devon/head-worried.png', defaultHeightRatio: 0.32 },
      { id: 'devon-head-panicked', label: 'Sweating Panic', kind: 'head', src: '/assets/skit-packs/devon/head-panicked.png', defaultHeightRatio: 0.32 },
      { id: 'devon-head-sad', label: 'Sad / Disappointed', kind: 'head', src: '/assets/skit-packs/devon/head-sad.png', defaultHeightRatio: 0.32 },
      { id: 'devon-head-screaming', label: 'Total Panic Scream', kind: 'head', src: '/assets/skit-packs/devon/head-screaming.png', defaultHeightRatio: 0.32 },
    ],
  },
  {
    id: 'maya',
    name: 'Maya (Bomber)',
    role: 'Sassy / Storytelling Bestie',
    accent: '#4d7c0f',
    kind: 'character',
    items: [
      { id: 'maya-pose-front', label: 'Front · Hands on Hips', kind: 'pose', src: '/assets/skit-packs/maya/pose-front-hips.png', defaultHeightRatio: 0.70 },
      { id: 'maya-pose-34', label: '3/4 · Laughing & Pointing', kind: 'pose', src: '/assets/skit-packs/maya/pose-three-quarter-laugh.png', defaultHeightRatio: 0.70 },
      { id: 'maya-pose-side', label: 'Side · Holding Coffee', kind: 'pose', src: '/assets/skit-packs/maya/pose-side-coffee.png', defaultHeightRatio: 0.70 },
      { id: 'maya-head-happy', label: 'Bright Smile', kind: 'head', src: '/assets/skit-packs/maya/head-happy.png', defaultHeightRatio: 0.33 },
      { id: 'maya-head-side-eye', label: 'Skeptical Side-Eye', kind: 'head', src: '/assets/skit-packs/maya/head-side-eye.png', defaultHeightRatio: 0.33 },
      { id: 'maya-head-shocked', label: 'Shocked Jaw-Drop', kind: 'head', src: '/assets/skit-packs/maya/head-shocked.png', defaultHeightRatio: 0.33 },
      { id: 'maya-head-smirk', label: 'Sly Smirk', kind: 'head', src: '/assets/skit-packs/maya/head-smirk.png', defaultHeightRatio: 0.33 },
    ],
  },
  {
    id: 'chloe',
    name: 'Chloe (Cozy)',
    role: 'Relatable / Reacting Bestie',
    accent: '#ca8a04',
    kind: 'character',
    items: [
      { id: 'chloe-pose-front', label: 'Front · Arms Folded', kind: 'pose', src: '/assets/skit-packs/chloe/pose-front-crossed.png', defaultHeightRatio: 0.70 },
      { id: 'chloe-pose-wave', label: '3/4 · Friendly Wave', kind: 'pose', src: '/assets/skit-packs/chloe/pose-three-quarter-wave.png', defaultHeightRatio: 0.70 },
      { id: 'chloe-pose-phone', label: '3/4 · Texting Phone', kind: 'pose', src: '/assets/skit-packs/chloe/pose-side-phone.png', defaultHeightRatio: 0.70 },
      { id: 'chloe-head-laughing', label: 'Crying Laughing', kind: 'head', src: '/assets/skit-packs/chloe/head-laughing-tears.png', defaultHeightRatio: 0.34 },
      { id: 'chloe-head-nervous', label: 'Nervous Sweat', kind: 'head', src: '/assets/skit-packs/chloe/head-nervous.png', defaultHeightRatio: 0.34 },
      { id: 'chloe-head-eyeroll', label: 'Annoyed Eye-Roll', kind: 'head', src: '/assets/skit-packs/chloe/head-eyeroll.png', defaultHeightRatio: 0.34 },
      { id: 'chloe-head-gasping', label: 'Gasping Surprised', kind: 'head', src: '/assets/skit-packs/chloe/head-gasping.png', defaultHeightRatio: 0.34 },
    ],
  },
  {
    id: 'trey',
    name: 'Trey (Varsity)',
    role: 'Hype / Gossip Buddy',
    accent: '#2563eb',
    kind: 'character',
    items: [
      { id: 'trey-pose-front', label: 'Front · Double Thumbs Up', kind: 'pose', src: '/assets/skit-packs/trey/pose-front-thumbsup.png', defaultHeightRatio: 0.70 },
      { id: 'trey-pose-whisper', label: '3/4 · Whispering Gossip', kind: 'pose', src: '/assets/skit-packs/trey/pose-three-quarter-whisper.png', defaultHeightRatio: 0.70 },
      { id: 'trey-pose-running', label: 'Side · Sprinting', kind: 'pose', src: '/assets/skit-packs/trey/pose-side-running.png', defaultHeightRatio: 0.68 },
      { id: 'trey-head-hype', label: 'Hype Grin', kind: 'head', src: '/assets/skit-packs/trey/head-hype.png', defaultHeightRatio: 0.32 },
      { id: 'trey-head-confused', label: 'Confused Squint', kind: 'head', src: '/assets/skit-packs/trey/head-confused.png', defaultHeightRatio: 0.32 },
      { id: 'trey-head-screaming', label: 'Panicked Scream', kind: 'head', src: '/assets/skit-packs/trey/head-screaming.png', defaultHeightRatio: 0.32 },
      { id: 'trey-head-smirk', label: 'Scheming Smirk', kind: 'head', src: '/assets/skit-packs/trey/head-smirk.png', defaultHeightRatio: 0.32 },
    ],
  },
  {
    id: 'vance',
    name: 'Mr. Vance',
    role: 'Strict Dad / Manager',
    accent: '#0f766e',
    kind: 'character',
    items: [
      { id: 'vance-pose-front', label: 'Front · Stern Hips', kind: 'pose', src: '/assets/skit-packs/vance/pose-front-stern.png', defaultHeightRatio: 0.72 },
      { id: 'vance-pose-point', label: '3/4 · Finger Lecture', kind: 'pose', src: '/assets/skit-packs/vance/pose-three-quarter-point.png', defaultHeightRatio: 0.72 },
      { id: 'vance-pose-mug', label: 'Side · Coffee Mug', kind: 'pose', src: '/assets/skit-packs/vance/pose-side-mug.png', defaultHeightRatio: 0.72 },
      { id: 'vance-head-deadpan', label: 'Deadpan Stare', kind: 'head', src: '/assets/skit-packs/vance/head-deadpan.png', defaultHeightRatio: 0.32 },
      { id: 'vance-head-furious', label: 'Steaming Furious', kind: 'head', src: '/assets/skit-packs/vance/head-furious.png', defaultHeightRatio: 0.32 },
      { id: 'vance-head-smug', label: 'Smug Grin', kind: 'head', src: '/assets/skit-packs/vance/head-smug.png', defaultHeightRatio: 0.32 },
      { id: 'vance-head-laugh-front', label: 'Belly Laugh Front', kind: 'head', src: '/assets/skit-packs/vance/head-laugh-front.png', defaultHeightRatio: 0.32 },
      { id: 'vance-head-laugh-side', label: 'Belly Laugh Side', kind: 'head', src: '/assets/skit-packs/vance/head-laugh-side.png', defaultHeightRatio: 0.32 },
      { id: 'vance-head-suspicious', label: 'Suspicious Glance', kind: 'head', src: '/assets/skit-packs/vance/head-suspicious.png', defaultHeightRatio: 0.32 },
    ],
  },
  {
    id: 'hands-props',
    name: 'Hands & Skit Props',
    role: 'Expressive Close-ups & Props',
    accent: '#e8472f',
    kind: 'kit',
    items: [
      { id: 'hand-point', label: 'Pointing Finger', kind: 'hand', src: '/assets/skit-packs/hands/hand-point.png', defaultHeightRatio: 0.28 },
      { id: 'hand-thumbsup', label: 'Thumbs Up', kind: 'hand', src: '/assets/skit-packs/hands/hand-thumbsup.png', defaultHeightRatio: 0.30 },
      { id: 'hand-peace', label: 'Peace Sign', kind: 'hand', src: '/assets/skit-packs/hands/hand-peace.png', defaultHeightRatio: 0.30 },
      { id: 'hand-open', label: 'Open Palm / Stop', kind: 'hand', src: '/assets/skit-packs/hands/hand-open.png', defaultHeightRatio: 0.30 },
      { id: 'hand-phone', label: 'Hand Holding Phone', kind: 'hand', src: '/assets/skit-packs/hands/hand-phone.png', defaultHeightRatio: 0.34 },
      { id: 'prop-smartphone', label: 'Smartphone', kind: 'prop', src: '/assets/skit-packs/props/prop-smartphone.png', defaultHeightRatio: 0.30 },
      { id: 'prop-iced-coffee', label: 'Iced Coffee Cup', kind: 'prop', src: '/assets/skit-packs/props/prop-iced-coffee.png', defaultHeightRatio: 0.30 },
      { id: 'prop-podcast-mic', label: 'Podcast Mic', kind: 'prop', src: '/assets/skit-packs/props/prop-podcast-mic.png', defaultHeightRatio: 0.32 },
      { id: 'prop-cash-stack', label: 'Cash Stack', kind: 'prop', src: '/assets/skit-packs/props/prop-cash-stack.png', defaultHeightRatio: 0.26 },
      { id: 'prop-megaphone', label: 'Megaphone', kind: 'prop', src: '/assets/skit-packs/props/prop-megaphone.png', defaultHeightRatio: 0.28 },
    ],
  },
  {
    id: 'mouths-fx',
    name: 'Mouths & Comic FX',
    role: 'Lip-Sync Cutouts & Reactions',
    accent: '#9333ea',
    kind: 'kit',
    items: [
      { id: 'mouth-rest', label: 'Mouth · Closed Rest', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-rest.png', defaultHeightRatio: 0.14 },
      { id: 'mouth-oh', label: 'Mouth · Oh / Talk', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-oh.png', defaultHeightRatio: 0.16 },
      { id: 'mouth-smile', label: 'Mouth · Big Smile', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-smile.png', defaultHeightRatio: 0.15 },
      { id: 'mouth-shout', label: 'Mouth · Yell / Ah', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-shout.png', defaultHeightRatio: 0.18 },
      { id: 'mouth-ee', label: 'Mouth · Grit / Ee', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-ee.png', defaultHeightRatio: 0.15 },
      { id: 'mouth-laugh', label: 'Mouth · Laugh', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-laugh.png', defaultHeightRatio: 0.16 },
      { id: 'mouth-wide-laugh', label: 'Mouth · Wide Laugh', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-wide-laugh.png', defaultHeightRatio: 0.16 },
      { id: 'mouth-wide-scream', label: 'Mouth · Screaming', kind: 'mouth', src: '/assets/skit-packs/mouths/mouth-wide-scream.png', defaultHeightRatio: 0.20 },
      { id: 'fx-sweat-drops', label: 'Sweat Drops FX', kind: 'fx', src: '/assets/skit-packs/fx/fx-sweat-drops.png', defaultHeightRatio: 0.22 },
      { id: 'fx-lightning-bolt', label: 'Shock Lightning FX', kind: 'fx', src: '/assets/skit-packs/fx/fx-lightning-bolt.png', defaultHeightRatio: 0.24 },
      { id: 'fx-anger-vein', label: 'Anger Vein FX', kind: 'fx', src: '/assets/skit-packs/fx/fx-anger-vein.png', defaultHeightRatio: 0.20 },
    ],
  },
];

export const TOTAL_CUTOUT_COUNT = SKIT_CUTOUT_PACKS.reduce((sum, p) => sum + p.items.length, 0);
