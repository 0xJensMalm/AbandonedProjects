// Game time. One waking day (~16 h) lasts about 10 real minutes at 1× (was 15, see FEEL.md A1); nights fast-forward while everyone sleeps.
export const MIN_PER_SEC = (16 * 60) / (10 * 60); // game minutes per real second at 1×
export const FF_MIN_PER_SEC = (16 * 60) / (15 * 60); // what sleep and trip fast-forwards multiply: they keep their pace from before the shorter day
export const SPEEDS = [0, 1, 3, 6]; // paused, normal, fast, superfast (RimWorld)
export const SLEEP_SPEED = 30;
export const hourOf = (min) => (min / 60) % 24;
export const dayOf = (min) => Math.floor(min / 1440) + 1;
export const isNight = (h) => h >= 22 || h < 6;
export const fmtClock = (min) => {
  const h = hourOf(min);
  return `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
};
