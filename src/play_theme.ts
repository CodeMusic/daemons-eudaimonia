// E-66: a retro's theme -- its title and columns, from the day it is held. A table and no model, so it is the same for
// everyone in the room and costs nothing. A holiday wins within its days; else the month. Every word DRAFT.
export type Theme = { title: string; start: string; keep: string; stop: string; dial: string; mark: string };

const t = (mark: string, title: string, start: string, keep: string, stop: string, dial: string): Theme => ({ mark, title, start, keep, stop, dial });

const MONTHS: readonly Theme[] = [
  t("❄️", "Fresh Snow", "First tracks", "Good sledding", "Thin ice", "Wax the skis"),
  t("🕯️", "The Long Candle", "Light another", "Keep it lit", "Snuff it out", "Trim the wick"),
  t("🌱", "The Thaw", "Plant it", "Water it", "Weed it", "Turn the soil"),
  t("🌧️", "April Showers", "Open the umbrella", "Good puddles", "Wet socks", "Clear the gutters"),
  t("🌷", "In Bloom", "New buds", "In flower", "Gone to seed", "Prune a little"),
  t("☀️", "The Longest Days", "Pack for the beach", "Sunny spots", "Sunburn", "Tilt the parasol"),
  t("🏕️", "Campfire", "Gather kindling", "Keep it burning", "Let it go out", "Shift a log"),
  t("🌌", "Falling Stars", "Make a wish", "Came true", "Fell to earth", "Nudge the telescope"),
  t("🍎", "The Harvest", "Plant for next year", "Ripe", "Windfalls", "Sharpen the shears"),
  t("🍂", "Turning Leaves", "Climb a new tree", "Evergreen", "Let it drop", "Move the rake"),
  t("🌫️", "First Frost", "Light the stove", "Warm already", "Drafty windows", "Adjust the damper"),
  t("⛄", "Deep Winter", "Build a snowman", "Warm mittens", "Shovel it away", "Tighten the laces"),
];

/** [month, first day, last day, theme] */
const HOLIDAYS: readonly [number, number, number, Theme][] = [
  [1, 1, 4, t("🎆", "The New Year", "Resolve it", "Auld acquaintance", "Last year's news", "Set the clock")],
  [2, 11, 15, t("💌", "Valentines", "Ask it out", "True love", "Break it off", "Change the bouquet")],
  [3, 14, 18, t("☘️", "Lucky Clovers", "Chase the rainbow", "Pot of gold", "Out of luck", "Pick another leaf")],
  [4, 1, 1, t("🃏", "April Fools", "Try the trick", "Still funny", "Joke's over", "Stack the deck")],
  [6, 28, 30, t("🎇", "Fireworks", "Light the fuse", "Ooh, aah", "A dud", "Aim it higher")],
  [7, 1, 5, t("🎇", "Fireworks", "Light the fuse", "Ooh, aah", "A dud", "Aim it higher")],
  [10, 24, 31, t("🎃", "The Haunted House", "Knock on the door", "All treats", "Lay it to rest", "Re-carve the pumpkin")],
  [12, 17, 26, t("🎁", "The Gift Pile", "On the wish list", "Worth unwrapping", "Return to sender", "Straighten the star")],
  [12, 27, 31, t("🎆", "The Old Year Out", "Resolve it", "Auld acquaintance", "Last year's news", "Set the clock")],
];

export function theme(at: Date): Theme {
  const m = at.getMonth() + 1, d = at.getDate();
  return (HOLIDAYS.find(([hm, from, to]) => hm === m && d >= from && d <= to)?.[3]) ?? MONTHS[m - 1];
}
