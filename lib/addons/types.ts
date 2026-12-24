// Tipovi prema Stremio addon protokolu:
// https://github.com/Stremio/stremio-addon-sdk/tree/master/docs/api

export type ResourceName = "catalog" | "meta" | "stream" | "subtitles" | string;

export interface ManifestResource {
  name: ResourceName;
  types?: string[];
  idPrefixes?: string[];
}

export interface ManifestCatalog {
  type: string;
  id: string;
  name?: string;
  extra?: { name: string; isRequired?: boolean; options?: string[] }[];
  extraSupported?: string[];
  extraRequired?: string[];
}

export interface Manifest {
  id: string;
  version: string;
  name: string;
  description?: string;
  logo?: string;
  types: string[];
  resources: (ResourceName | ManifestResource)[];
  idPrefixes?: string[];
  catalogs?: ManifestCatalog[];
  behaviorHints?: { configurable?: boolean; configurationRequired?: boolean };
}

/** Addon kako ga mi spremamo */
export interface InstalledAddon {
  /** URL do manifest.json, točno kako ga je korisnik zalijepio */
  manifestUrl: string;
  manifest: Manifest;
  enabled: boolean;
  /** Prikaži kataloge ovog addona na početnoj stranici */
  showCatalogs: boolean;
  /** koji katalozi ("tip/id") idu na početnu; bez popisa svi */
  homeCatalogs?: string[];
}

export interface MetaPreview {
  id: string;
  type: string;
  name: string;
  poster?: string;
  background?: string;
  releaseInfo?: string;
  description?: string;
  genres?: string[];
  imdbRating?: string;
}

export interface Video {
  id: string;
  title?: string;
  name?: string;
  season?: number;
  episode?: number;
  released?: string;
  thumbnail?: string;
  overview?: string;
  description?: string;
}

export interface Meta extends MetaPreview {
  logo?: string;
  cast?: string[];
  director?: string[];
  runtime?: string;
  country?: string;
  videos?: Video[];
  links?: { name: string; category: string; url: string }[];
}

export interface Stream {
  url?: string;
  ytId?: string;
  infoHash?: string;
  fileIdx?: number;
  externalUrl?: string;
  name?: string;
  title?: string;
  description?: string;
  subtitles?: Subtitle[];
  behaviorHints?: {
    notWebReady?: boolean;
    bingeGroup?: string;
    filename?: string;
    videoSize?: number;
    proxyHeaders?: { request?: Record<string, string>; response?: Record<string, string> };
  };
}

export interface Subtitle {
  id?: string;
  url: string;
  lang: string;
  // neobavezno, ovisi o addonu: po ovome se titl uspoređuje s datotekom (lib/subtitleRank.ts)
  label?: string;
  title?: string;
  name?: string;
  fileName?: string;
  releaseName?: string;
  releases?: string[];
  /** izvor unutar addona (npr. subdl) */
  source?: string;
}

/** Rezultat jednog addona: koristi se za streamove i titlove */
export interface AddonResult<T> {
  addon: string;
  addonId: string;
  items: T[];
  error?: string;
}
