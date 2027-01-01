# Mini Golf Zen

A hole-in-one game: picture the shot, take it, watch it come true.

- `npm run dev` plays the prototype (add `-- --host` to open it on a phone on the same network)
- `npm run analyze` lists every way into each hole and how forgiving it is (`npm run analyze -- 3` for one hole)
- `npm run generate` makes holes that mix gimmicks and adds the best as new sets to `src/sim/pack.json` (about a minute)
- `npm run generate -- new` does the same for the newer obstacles (bumpers, pipes, ramps, water, ice, hills and more)
- `npm run generate -- ramps` makes ramp holes, and `-- terrain` mixes ramps with slopes, hills and dips
- `npm run generate -- fields` makes holes from arrow fields, bridges, hills and gates, with no snap boosters
- `npm run generate -- tour` makes one each of ten more styles (moats, roundabouts, guarded bridges, ice rinks and so on)
- `npm run generate -- rails` makes holes with walled bridges
- `npm run generate -- gadgets` makes holes with ice slides, buttons, windmills, magnets, sand and moving bridges
- `npm run generate -- crossings` makes holes about getting over water: slides, buttons that move bridges, moving bridges, islands and bunkers
- `npm run generate -- rivers` makes more of those without buttons: ice, slopes, dips, double rivers and a ski jump
- `npm run generate -- islands` makes holes with cannons, and more double rivers, ice and sand
- `npm run generate -- prototypes` makes holes with grind rails, turning bridges, trapdoors, trampolines and soft walls to ride
- `npm run generate -- echoes` makes holes with part of an ellipse round the cup
- `gh workflow run restock.yml -f force=true` makes 100 more levels and puts them live. It also runs by itself (see `docs/levels.md`)
- `npm run ratings` shows the star ratings people gave on the live site (needs `.env.local`, from `npx vercel env pull`)
- `npm run shots` saves every hole's winning shots so the game shows them at once (`npm run build` does this too)

The menu at the top picks which holes to play: New (the latest levels, listed in `src/sim/fresh.json`), Played (new ones you've beaten or given stars), Favorites (four stars or more, plus the project's list in `ratings.json`) or All.

`src/sim` is the game without a screen: physics, holes and the shot analyser.
`src/game` draws it and handles input. `src/App.tsx` is the buttons and menus.

Every push to `main` goes live at https://mini-golf-zen.vercel.app.

The first attempt is on the `archive/first-attempt` branch.

## Public site and full game

Every push to `main` updates both. The public address (named in `src/ratings.ts`) shows the favorites in `ratings.json` and the new levels, and only the new ones can be rated. Any other address, including localhost, is the full game. Add `?public` to preview the public one.

How levels get made, and what makes a good one: [docs/levels.md](docs/levels.md). What is in progress: [docs/notes.md](docs/notes.md).

## Daily race

The Daily button opens five levels that are the same for everyone that day. `src/daily.ts` has the rules, `src/Daily.tsx` the screens and `api/daily.ts` the leaderboard. `npm run daily` plans more days.
