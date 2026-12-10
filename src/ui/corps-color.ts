export const corpsColor = (id: number, lightness = 43) =>
  `hsl(${(id * 137.508) % 360} 65% ${lightness}%)`;
