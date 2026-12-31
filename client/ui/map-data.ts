import type { MisiId } from "../../shared/map.ts";

export type Geo = readonly (readonly [number, number])[];

// Skema Jakarta. Titik ditulis sebagai seperseribu derajat: [808, 119] = 106,808 BT dan 6,119 LS.
// Bentuknya perkiraan yang disederhanakan, bukan data survei.
export const COAST: Geo = [[688, 112], [702, 100], [722, 97], [745, 105], [768, 107], [790, 108], [808, 119], [828, 121], [848, 119], [868, 105], [890, 100], [912, 106], [940, 94], [970, 92]];
const NORTH_WEST: Geo = [[806, 137], [790, 132], [762, 130], [735, 126], [712, 124], [688, 128]];
const NORTH_MID: Geo = [[878, 158], [858, 148], [835, 138], [806, 137]];
const NORTH_EAST: Geo = [[972, 150], [945, 158], [925, 165], [905, 174], [890, 172], [878, 158]];
const WEST_SOUTH: Geo = [[724, 226], [745, 224], [765, 222], [782, 218], [798, 207]];
const WEST_CENTER: Geo = [[798, 207], [799, 185], [806, 165], [806, 137]];
const CENTER_SOUTH: Geo = [[798, 207], [799, 222], [808, 224], [820, 208], [836, 204], [852, 207]];
const CENTER_EAST: Geo = [[878, 158], [880, 178], [868, 192], [852, 207]];
const SOUTH_EAST: Geo = [[852, 207], [860, 218], [866, 232], [862, 250], [858, 270], [852, 290], [846, 310], [840, 335], [836, 362]];
const back = (g: Geo): Geo => [...g].reverse();

export interface Place { name: string; at: readonly [number, number]; path: Geo }
/** Lima kota administrasi. Batas yang sama dipakai dua wilayah supaya tidak ada celah. */
export const CITIES: readonly Place[] = [
  { name: "Jakarta Utara", at: [922, 137], path: [...COAST, ...NORTH_EAST, ...NORTH_MID, ...NORTH_WEST] },
  { name: "Jakarta Barat", at: [752, 190], path: [...NORTH_WEST, [686, 160], [700, 172], [714, 188], [716, 212], ...WEST_SOUTH, ...WEST_CENTER] },
  { name: "Jakarta Pusat", at: [841, 160], path: [...back(WEST_CENTER), ...CENTER_SOUTH.slice(1), ...back(CENTER_EAST), ...NORTH_MID] },
  { name: "Jakarta Selatan", at: [806, 300], path: [...WEST_SOUTH, ...CENTER_SOUTH, ...SOUTH_EAST, [812, 360], [798, 350], [794, 325], [780, 318], [766, 312], [752, 290], [742, 268], [738, 246]] },
  { name: "Jakarta Timur", at: [921, 196], path: [...back(SOUTH_EAST), ...back(CENTER_EAST), ...back(NORTH_EAST), [972, 196], [950, 206], [944, 225], [946, 250], [930, 256], [912, 266], [920, 290], [914, 312], [922, 335], [918, 362], [900, 366], [880, 350], [860, 352]] }
];
export interface River extends Place { turn: number }
export const RIVERS: readonly River[] = [
  { name: "Ciliwung", at: [861, 318], turn: -79, path: [[838, 366], [842, 348], [848, 318], [853, 292], [860, 268], [863, 250], [866, 232], [858, 216], [851, 208], [846, 196], [838, 184], [832, 168], [830, 150], [829, 121]] },
  { name: "Banjir Kanal Barat", at: [778, 143], turn: 68, path: [[851, 208], [836, 205], [820, 202], [810, 196], [802, 182], [800, 168], [792, 152], [782, 135], [776, 108]] },
  { name: "Banjir Kanal Timur", at: [921, 242], turn: 0, path: [[874, 224], [900, 229], [922, 230], [940, 226], [948, 212], [952, 190], [956, 165], [960, 130], [962, 93]] },
  { name: "Pesanggrahan", at: [769, 262], turn: 74, path: [[766, 312], [764, 295], [757, 268], [752, 248], [746, 228], [742, 205], [744, 180], [742, 155], [747, 130], [750, 105]] },
  { name: "Sunter", at: [903, 300], turn: 83, path: [[902, 352], [900, 320], [896, 290], [893, 262], [891, 235], [890, 205], [893, 180], [884, 160], [886, 135], [896, 101]] }
];
/** Tol lingkar dalam. */
export const RING_ROAD: Geo = [[872, 243], [850, 240], [830, 236], [815, 221], [799, 205], [797, 185], [793, 168], [788, 150], [793, 128], [812, 128], [835, 129], [860, 124], [880, 118], [884, 140], [877, 165], [875, 185], [874, 205], [873, 225]];
export const MONAS = [827, 176] as const;
/** Rute tiap misi, dan ujung kanan tulisannya. */
export const OUR_ROUTE: Readonly<Record<MisiId, { path: Geo; label: readonly [number, number] }>> = {
  mampang: { path: [[819, 247], [826, 243], [829, 238], [831, 224], [829, 208]], label: [813, 250] },
  kemang: { path: [[815, 277], [813, 267], [816, 259], [817, 253], [811, 248]], label: [804, 268] },
  "daan-mogot": { path: [[728, 154], [744, 155], [758, 157], [775, 161]], label: [764, 144] }
};
