/* The sound files the game plays. To add or swap one: put the file in sound/mp3 and write its name here. That is all.
   MP3 or WAV both work; MP3 loads much faster. A loop without a file gets a simple wind or water sound made by the game instead. */
const SOUND_FILES={
  // loops: one file each
  wind_soft:   ['wind_soft.mp3'],      // light wind
  wind_strong: ['wind_strong.mp3'],    // hard wind
  wind_rigging:['wind_rigging.mp3'],   // wind whistling in the ropes
  sea_calm:    ['sea_calm.mp3'],
  sea_storm:   ['sea_storm.mp3'],
  hull_slow:   ['hull_slow.mp3'],      // water along the hull at low speed
  hull_fast:   ['hull_fast.mp3'],      // and at high speed
  wood_creak:  ['wood_creak.mp3'],
  // single sounds: give several files and the game varies between them
  gust:        ['gust_1.mp3','gust_2.mp3','gust_3.mp3','gust_4.mp3'],                         // the wind picks up
  bow_splash:  ['bow_splash_1.mp3','bow_splash_2.mp3','bow_splash_3.mp3','bow_splash_4.mp3'], // the bow drops into a wave
  wave_pass:   ['wave_pass_1.mp3','wave_pass_2.mp3','wave_pass_3.mp3','wave_pass_4.mp3'],     // a big wave rolls under the boat
  sail_flap:   ['sail_flap_1.mp3','sail_flap_2.mp3','sail_flap_3.mp3','sail_flap_4.mp3'],     // the sail is badly trimmed
  surf_start:  ['surf_start_1.mp3','surf_start_2.mp3','surf_start_3.mp3','surf_start_4.mp3']  // the boat starts to surf
};
/* Everything together. Lower is quieter; keep it at 1 or below. */
const SOUND_VOLUME=.9;
/* How loud each one is. 1 is the file as it was made. */
const SOUND_LEVEL={wind_soft:.7,wind_strong:.65,wind_rigging:.22,sea_calm:.65,sea_storm:.7,hull_slow:.7,hull_fast:.7,wood_creak:.32,
  gust:.2,bow_splash:.32,wave_pass:.36,sail_flap:.2,surf_start:.3};
