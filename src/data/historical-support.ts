// Election results converted into the game's four blocs. Unclassified votes
// are excluded before normalization, and the scenario parliament stays separate.
export const historicalSupport: Readonly<Record<string, readonly number[]>> = {
  // 1928 presidential election, socialist/communist, Democratic, Republican.
  // https://www.govinfo.gov/content/pkg/GPO-CRECB-1929-pt3-v71/pdf/GPO-CRECB-1929-pt3-v71-4.pdf
  USA: [0.86, 40.8, 58.1, 0],
  // 1929 Commons, Labour and Liberal in the social-democratic/liberal bloc.
  // https://researchbriefings.files.parliament.uk/documents/RP08-12/RP08-12.pdf
  GBR: [0, 37 + 23.4, 38.2, 0],
  // 1928 Reichstag, KPD; SPD/DDP; Centre/BVP/DVP/DNVP; NSDAP.
  // https://www.bpb.de/system/files/dokument_pdf/bpb_NS%20I_barrierefrei.pdf
  GER: [10.6, 29.8 + 4.9, 15.2 + 8.7 + 14.2, 2.6],
  // 1928 Chamber, Communists; SFIO and the named Radical party; Republican Union.
  // Georges Lachapelle, Elections legislatives 22 et 29 avril 1928: Resultats officiels.
  // https://gallica.bnf.fr/ark:/12148/bpt6k320439r
  FRA: [11.26, 18.05 + 17.77, 21.99, 0],
  // 1928 Lower House, labour parties; Minseito; Seiyukai.
  // https://www.cambridge.org/core/journals/american-political-science-review/article/abs/japanese-general-election-of-1928/73185D88BB261E4A1FC1E2EF2F52C61E
  JPN: [4.6, 43.1, 43.1, 0],
};
