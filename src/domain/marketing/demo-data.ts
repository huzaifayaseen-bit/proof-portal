export const plans = [
  {
    name: "Free",
    monthly: 0,
    annual: 0,
    features: [
      "1 seat",
      "2 active projects",
      "2 GB storage",
      "Standard watermark & PDF proofing",
      "Proofed with Proof Portal guest footer",
    ],
  },
  {
    name: "Solo",
    monthly: 19,
    annual: 180,
    features: [
      "1 seat",
      "5 active projects",
      "15 GB storage",
      "Studio name watermark",
      "Approval certificates, reminders & Pay-to-Unlock",
      "Slack & Discord webhooks",
    ],
  },
  {
    name: "Studio",
    monthly: 49,
    annual: 468,
    features: [
      "5 seats",
      "Unlimited active projects",
      "150 GB storage",
      "Text and logo watermark presets",
      "Internal studio notes & passphrase links",
      "White-label guest branding",
    ],
  },
] as const;
export const images = { v1: "/amalfi-v1.webp", v2: "/amalfi-v2.webp" };
export type Version = keyof typeof images;
export type Pin = {
  version: Version;
  x: number;
  y: number;
  author: string;
  body: string;
};
export const pins: Pin[] = [
  {
    version: "v1",
    x: 70,
    y: 23,
    author: "Mia Chen",
    body: "Could we try a warmer sky?",
  },
  {
    version: "v2",
    x: 55,
    y: 20,
    author: "Mia Chen",
    body: "Love the new sunset. Can we give the title a little more space?",
  },
  {
    version: "v2",
    x: 67,
    y: 76,
    author: "Leo Park",
    body: "Let’s make the sailboat a touch bigger.",
  },
];
export const revisions = { used: 1, limit: 3 };
