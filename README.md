# Polymer Chain Rush | Free-Radical Frenzy

Standalone browser prototype for a student-facing polymerization survival game.

## Files
- `index.html`: page shell, HUD, and canvas mount
- `styles.css`: bright lab-arcade UI styling and responsive layout
- `game.js`: simulation, rendering, input, scoring, rival AI, and persistence

## How To Run
1. Open `polymer-chain-rush/index.html` in a browser.
2. Click `Initiate Run` or press `Space`.
3. Move with `WASD` or the arrow keys.
4. Collect glowing green monomers, avoid red oxygen pockets, and stay clear of rival radical heads.
5. Press `ESC` to stop game and `p` to pause. 

## MVP Features
- Endless top-down chain-survival run
- Visible polymer chain growth tied to monomer collection
- Three AI ghost rivals with their own chain lengths and scores
- Oxygen ambush hazards with warning and activation phases
- Single short-lived termination species that hunts the nearest live radical
- Polymerization fact unlocks tied to score milestones
- Local persistence for `highScore` and `bestChain`
