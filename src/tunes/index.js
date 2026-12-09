// The tunes that ship with the app (Playback mode). Each is a small ABC file,
// imported as text so the PWA precaches it and it plays offline. Swapping a
// tune is one entry here plus its file. Titles and keys are repeated here so
// the Play sheet can list them before abcjs (loaded on demand) has read them.
import soldiersJoy from "./soldiers-joy.abc?raw";
import oldJoeClark from "./old-joe-clark.abc?raw";
import turkeyInTheStraw from "./turkey-in-the-straw.abc?raw";

export const TUNES = [
  { id: "soldiers-joy", title: "Soldier's Joy", note: "D major · reel", abc: soldiersJoy },
  { id: "old-joe-clark", title: "Old Joe Clark", note: "A Mixolydian · reel", abc: oldJoeClark },
  { id: "turkey-in-the-straw", title: "Turkey in the Straw", note: "G major · reel", abc: turkeyInTheStraw },
];

export const tuneById = (id) => TUNES.find((t) => t.id === id) ?? null;
