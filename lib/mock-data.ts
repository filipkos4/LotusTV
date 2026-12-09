import type { Drama } from "./types";

// PRIVREMENI podaci za fazu 1.
// U fazi 2 ovo zamjenjuje stvarni katalog s TMDB-a (posteri, opisi, ocjene, glumci).
export const mockDramas: Drama[] = [
  { id: "nirvana-in-fire", title: "Nirvana in Fire", year: 2015, genres: ["Povijesna"], overview: "Politička drama o osveti i odanosti na carskom dvoru.", colors: ["#7c2d12", "#1c1917"] },
  { id: "the-untamed", title: "The Untamed", year: 2019, genres: ["Xianxia", "Wuxia"], overview: "Fantastična priča o kultivatorima, prijateljstvu i misteriji.", colors: ["#1e3a8a", "#0f172a"] },
  { id: "love-between-fairy-and-devil", title: "Love Between Fairy and Devil", year: 2022, genres: ["Xianxia", "Romantika"], overview: "Vila i gospodar demona čije su sudbine neočekivano povezane.", colors: ["#6b21a8", "#1e1b4b"] },
  { id: "hidden-love", title: "Hidden Love", year: 2023, genres: ["Romantika", "Moderna"], overview: "Nježna priča o tajnoj ljubavi koja raste godinama.", colors: ["#be185d", "#3b0764"] },
  { id: "story-of-yanxi-palace", title: "Story of Yanxi Palace", year: 2018, genres: ["Povijesna"], overview: "Spletke i borba za moć u Zabranjenom gradu.", colors: ["#b45309", "#422006"] },
  { id: "till-the-end-of-the-moon", title: "Till the End of the Moon", year: 2023, genres: ["Xianxia", "Romantika"], overview: "Putovanje kroz vrijeme kako bi se spriječio uspon demona.", colors: ["#0e7490", "#082f49"] },
  { id: "joy-of-life", title: "Joy of Life", year: 2019, genres: ["Povijesna", "Komedija"], overview: "Duhovit i pametan mladić snalazi se u svijetu dvorskih intriga.", colors: ["#15803d", "#052e16"] },
  { id: "love-like-the-galaxy", title: "Love Like the Galaxy", year: 2022, genres: ["Povijesna", "Romantika"], overview: "Ljubav i rat u vremenu podijeljenih kraljevstava.", colors: ["#9f1239", "#1c1917"] },
  { id: "the-story-of-ming-lan", title: "The Story of Ming Lan", year: 2018, genres: ["Povijesna", "Obiteljska"], overview: "Mudra kći ugledne obitelji pronalazi svoj put.", colors: ["#a16207", "#292524"] },
  { id: "lost-you-forever", title: "Lost You Forever", year: 2023, genres: ["Xianxia", "Romantika"], overview: "Epska fantastika o izgubljenom identitetu i sudbini.", colors: ["#4338ca", "#020617"] },
  { id: "go-ahead", title: "Go Ahead", year: 2020, genres: ["Obiteljska", "Moderna"], overview: "Neobična obitelj koju povezuju ljubav i gubitak.", colors: ["#0369a1", "#172554"] },
  { id: "reset", title: "Reset", year: 2022, genres: ["Krimi", "Moderna"], overview: "Vremenska petlja u autobusu i utrka da se spriječi katastrofa.", colors: ["#334155", "#020617"] },
  { id: "blossoms-shanghai", title: "Blossoms Shanghai", year: 2023, genres: ["Moderna"], overview: "Uspon poduzetnika u Šangaju devedesetih.", colors: ["#c2410c", "#1c1917"] },
  { id: "the-long-ballad", title: "The Long Ballad", year: 2021, genres: ["Povijesna", "Wuxia"], overview: "Princeza koja se bori da vrati čast svojoj obitelji.", colors: ["#991b1b", "#0c0a09"] },
  { id: "a-journey-to-love", title: "A Journey to Love", year: 2023, genres: ["Wuxia", "Romantika"], overview: "Tajna agentica i misija koja postaje osobna.", colors: ["#7e22ce", "#18181b"] },
];

export const rows: { title: string; ids: string[] }[] = [
  { title: "Trending", ids: ["love-between-fairy-and-devil", "hidden-love", "till-the-end-of-the-moon", "lost-you-forever", "a-journey-to-love", "blossoms-shanghai", "reset"] },
  { title: "Najbolje ocijenjene", ids: ["nirvana-in-fire", "the-untamed", "joy-of-life", "the-story-of-ming-lan", "go-ahead", "story-of-yanxi-palace"] },
  { title: "Xianxia i fantastika", ids: ["the-untamed", "love-between-fairy-and-devil", "till-the-end-of-the-moon", "lost-you-forever"] },
  { title: "Povijesne drame", ids: ["nirvana-in-fire", "story-of-yanxi-palace", "love-like-the-galaxy", "the-long-ballad", "the-story-of-ming-lan", "joy-of-life"] },
];

export const getDrama = (id: string) => mockDramas.find((d) => d.id === id);
