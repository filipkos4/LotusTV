export type Genre =
  | "Romantika"
  | "Xianxia"
  | "Wuxia"
  | "Povijesna"
  | "Moderna"
  | "Krimi"
  | "Komedija"
  | "Obiteljska";

export interface Drama {
  id: string;
  title: string;
  year: number;
  genres: Genre[];
  overview: string;
  /** Poster URL: u fazi 2 dolazi s TMDB-a. Do tada koristimo gradijent. */
  posterUrl?: string;
  backdropUrl?: string;
  /** Boje za privremeni (placeholder) poster */
  colors: [string, string];
}
