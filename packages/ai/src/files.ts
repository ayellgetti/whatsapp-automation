// Files the bot may send. Keys are what the AI returns in `sendFiles`; sources are public URLs on eternitybanquet.com.
const SITE = "https://eternitybanquet.com";
const photos = (folder: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${SITE}/decor/${folder}/${String(i + 1).padStart(2, "0")}.webp`);

export type FileEntry =
  | { kind: "document"; description: string; url: string; fileName: string; mimetype: string }
  | { kind: "images"; description: string; urls: string[]; caption: string };

export const FILES = {
  MENU_VEG: { kind: "document", description: "Veg menu PDF", url: `${SITE}/Eternity-Menu.pdf`, fileName: "Eternity Banquet - Veg Menu.pdf", mimetype: "application/pdf" },
  MENU_NONVEG: { kind: "document", description: "Non-veg menu PDF", url: `${SITE}/Eternity-NonVeg-Menu.pdf`, fileName: "Eternity Banquet - Non-Veg Menu.pdf", mimetype: "application/pdf" },
  PHOTOS_BASIC: { kind: "images", description: "Basic decoration included with every booking", urls: photos("basic", 3), caption: "Basic decoration (included in every booking)" },
  PHOTOS_BIRTHDAY: { kind: "images", description: "Birthday decoration photos", urls: photos("birthday", 5), caption: "Birthday decoration" },
  PHOTOS_ENGAGEMENT: { kind: "images", description: "Engagement decoration photos", urls: photos("engagement", 5), caption: "Engagement decoration" },
  PHOTOS_HALDI_SANGEET: { kind: "images", description: "Haldi and sangeet decoration photos", urls: photos("haldi", 5), caption: "Haldi & sangeet decoration" },
  PHOTOS_BABY_SHOWER: { kind: "images", description: "Baby shower decoration photos", urls: photos("baby-shower", 5), caption: "Baby shower decoration" },
  PHOTOS_NAMING_CEREMONY: { kind: "images", description: "Naming ceremony decoration photos", urls: photos("naming-ceremony", 3), caption: "Naming ceremony decoration" },
  PHOTOS_ANNIVERSARY: { kind: "images", description: "Anniversary decoration photos", urls: photos("anniversary", 5), caption: "Anniversary decoration" }
} satisfies Record<string, FileEntry>;

export type FileKey = keyof typeof FILES;
export const FILE_KEYS = Object.keys(FILES) as [FileKey, ...FileKey[]];
