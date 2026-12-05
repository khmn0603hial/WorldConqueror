// User-defined starting industry; unspecified nations retain their previous civilian baseline.
export const STARTING_INDUSTRY: Record<string, { civilian: number; military: number }> = {
  USA: { civilian: 100, military: 5 },
  GBR: { civilian: 50, military: 15 },
  FRA: { civilian: 30, military: 5 },
  GER: { civilian: 25, military: 3 },
  JPN: { civilian: 20, military: 20 },
  SOV: { civilian: 24, military: 8 },
  ITA: { civilian: 5, military: 0 },
};
export const NORTH_ITALY_REGIONS = ['피에몬테', '롬바르디아', '베네토', '리구리아', '에밀리아로마냐'];
