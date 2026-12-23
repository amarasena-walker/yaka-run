# YAKA RUN — End-to-End QA Checklist

## Onboarding
- [ ] First-time launch opens 10-step Ayubowan Onboarding with Yaka mascot
- [ ] Player name validation blocks empty/invalid names with clear feedback
- [ ] Age bracket selection stores range privately (never shown on public card)
- [ ] Avatar selection (Male, Female, Yaka Runner, Sprint Ace) updates 3D athlete
- [ ] Language selector (English / Sinhala / Sinhala + English) updates UI & commentary
- [ ] Camera permission step handles allow, deny, retry, and device selection
- [ ] Calibration wizard verifies 0–5 finger recognition
- [ ] Onboarding persists across reload & can be repeated from Settings

## Webcam & Gestures
- [ ] Permission requested only after explicit action
- [ ] `"WE CANNOT SEE YOUR HAND. PLEASE MOVE IT INTO THE CAMERA FRAME."` appears when hand is absent
- [ ] Low-light warning triggers when camera frame luminance is too dark
- [ ] Left/Right/Auto hand support works
- [ ] 0–5 fingers map smoothly to speed levels without jitter spikes

## Gameplay, Progression & Commentary
- [ ] 60m / 100m / 200m / Practice Mode all function cleanly
- [ ] False-start detection blocks pre-gun movement
- [ ] Sinhala, English, and Mixed commentary captions & audio trigger on race events
- [ ] XP, 10 levels, titles, badges, and earned crowns update accurately
- [ ] Post-race feedback saves locally with transparent storage notice

## Settings, Resets & Build
- [ ] `RESET ALL SETTINGS` resets settings with confirmation while preserving XP/records
- [ ] `RESET PLAYER PROGRESS` requires two-step confirmation and clears records/XP
- [ ] `npm run build` succeeds cleanly with zero TypeScript or console errors
