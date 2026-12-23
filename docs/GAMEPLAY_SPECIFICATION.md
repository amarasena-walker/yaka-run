# YAKA RUN — Gameplay Specification

## Game Modes
1. **100M Sprint (Primary Mode)**: Classic World Athletics home-straight sprint in front of Sugathadasa Stadium's covered main grandstand (Lane 4).
2. **200M Sprint**: Staggered start on the west bend curving smoothly into the 84.39m home straight.
3. **60M Sprint**: Explosive short-dash acceleration test on the home straight.
4. **Practice Mode**: Continuous loop on the track with zero countdown or false-start penalties to practice finger-level transitions.
5. **Gesture Training**: Interactive calibration & gesture stability test bench with live confidence readouts.

## Race Sequence & Rules
1. `WALK_IN` (1.45s): Athlete walks to starting blocks.
2. `ON_MARKS` (1.55s): Athlete crouches into starting blocks.
3. `SET` (1.15s–1.90s randomized hold): Coiled set position; starter official raises signal arm.
   - **False Start**: Raising Gesture Level >= 3 (`3+ fingers`) before the gun triggers a false-start buzzer and restarts the heat.
4. `RACING`: Gun fires; reaction time measured from gun to first `Level >= 2` gesture; `SpeedController` computes acceleration, momentum, and stamina.
5. `FINISHED`: Photo-finish interpolation determines exact finish time, rank, rating (`S/A/B/C`), XP earned, level-ups, crowns/badges, and replay capture.

## Progression & Crowns
- **10 Levels**: Rookie (`0 XP`) up to Yaka Champion (`4500 XP`).
- **XP Formula**: Base completion XP (`50` for 60m, `75` for 100m, `100` for 200m) + podium bonus (`+60` 1st, `+35` 2nd, `+15` 3rd) + personal best (`+50`) + clean fast reaction (`+25`).
- **Crowns**: Earned exclusively through merit (`Speed Champion`, `Stadium Legend`, or reaching Level 8+ `Stadium Legend` tier).
