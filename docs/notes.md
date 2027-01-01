# Running notes

What's going on right now, so nothing depends on anyone's memory. Update this with every push. How levels get made is in [levels.md](levels.md).

## Now

- 1 January 2027: the daily race is out, with a leaderboard (the user's idea and choice). Five levels a day, easiest first, one clock, only the first run counts. It opens from the Daily button or `#daily`.
  - Levels come from `src/sim/daily.json`, one line per day from 1 January 2027, 46 days planned. **Never change a line that has been played.** Add days with `npm run daily`, which uses favorites that haven't had a day. After the last day it starts over.
  - Times are kept in `daily/<day>/<player>.json` in the blob store through `api/daily.ts`. It never gives out player ids. Times could be faked, which is fine among friends.
  - The clock only runs while a level is on screen (the user's choice). Pause, switching apps or closing the game stops it and hides the level, and starting again takes a 3, 2, 1 countdown. It rests for 0.9 seconds after each ace.
  - Not built: streaks, a live race, yesterday's results.
- 1 January 2027: a Restock run failed because one of its 100 levels had no fair winning shot, which threw away all of them. `verify.ts` now takes out up to 10 such levels and lets the rest through.
- 1 January 2027: Lucky Plinko is first in New, waiting for stars. The first version had 4 rows of pegs ("a great start"); the user wanted more rows, closer together, so it now has 9 rows of smaller ones and each ball hits about 16. The wind covers the whole course, also their wish, so every ball reaches the top from any shot. The user's idea: a prism splits the ball in three, a tailwind blows them through pegs, and winning takes luck, about 2 or 3 tries. It's the only level where the same shot can end differently. A straight shot into the prism wins about 44% of the time, measured with human-sized misses. Banks do worse. The width of the middle slot sets the odds. The automatic level maker doesn't use pegs.
- 30 December 2026: the first automatic batch went out by itself in 30 minutes. All 100 were looked at afterwards: two had bricks sticking out past the border, so they were taken out and `measure.ts` now checks for that. 214 holes are in New.
- 14 of the 18 record, pond and brick holes are rated and are now favorites: 4 stars for Grand Jukebox, Golden Skipping Stone and Hidden Chimney, 5 for the rest.
- The grid pairs a way across (`ACROSS`) with a finish (`FINISH`). `npm run hunt` searches it here. `gh workflow run hunt.yml -f seconds=300 -f seed=32` searches it on 20 GitHub machines in about 10 minutes, free because the repo is public. Fetch the results with `gh run download`. Seeds 1, 2, 11, 21, 31, 61, 71, 81, 1401, 1501 and 3001 are used, among others. Add `-f pairs=skip+hill,carousel+wind` to search only some.
- The public site also has New since 29 December 2026 (the user's choice), behind a menu. Since 30 December 2026 the installed app opens on New, the website on the easy favorites. A new level is in Played once it's beaten or given stars, but also stays in New until the game is next opened, so it can be replayed (the user's wish, 1 January 2027). Beaten levels and best times weren't saved at all before that day. New levels take stars there, from friends too: `npm run ratings` lists those after "public", apart from the user's own in god mode. It has 230 favorites, updated on 28 December 2026. Crooked Subway is the user's favorite so far, but no longer has a fixed spot.
- Never found a good layout for `stargate`, `cannonball`, `asteroid`, `crater`, `pinballpipe`, `echoes`, `snake`, `icebreaker` or `skatepark`, nor most grid pairs with a propeller or bumper finish.
- Grid pairs left out because an easy shot skips the finish: jump with bumper, goalie, mirror or curl; trapdoor with bumper, ice or mirror; turning bridge with hollow, mirror or ice; portal with magnet, hollow or ice; windmill with mirror or ice. One-way doors act like plain gaps, so none were used.
- The computer now gives Linux 12 processors (8 GB of memory). `npm run hunt` and `npm run shots` use them all; a full `shots` check takes about 40 seconds.
- `sift.sh` in the test tools runs every check on found holes at once (every piece matters, no easy shot skips the finish, nothing overlaps) in about 15 seconds.
- 34 more seesaw and wrecking ball holes passed every check but weren't added. Seeds 71 and 81 find them again.
- Obstacle ideas, built and next, are in [ideas.md](ideas.md).
- Still without a good layout: `pipeline` (pipe into a sticky wall), `millpond` (windmill into a sticky wall), `ricochet` (cannon into a bumper), `toboggans` (sticky slide into a bumper). The interesting route fails before any bridge is tried, so change those recipes rather than searching longer.
- 57 more holes with the new obstacles passed every check but weren't added, because New is already long. They can be found again with seeds 11, 31, 41 and 51.

## Decisions

- Public site: favorites only (4 stars or more), reshuffled every time the list changes (this replaced newest first on 25 December 2026). Since 26 December 2026 it always starts with five easy ones that each bring in one idea (`OPENERS` in `src/App.tsx`): Wild Plumber (pipes), Brave Loop the Loop (rails), Quiet Miller (timing), Lucky Cannon Echo (cannon), Quiet Twin Peaks (hills). The user replayed and approved them after a friend found the site too hard. Everything after those is shuffled.
- Both cannons load when the ball gets near the base (`LOAD`), with no black circle.
- With winning shots showing, a nearly right pull snaps to the closest winner, and letting go plays the shot that was on screen. Normal play never snaps.
- Trapdoors wobble gently before they open.
- Dizzy Clockwork's fixed bridge looks easy but only works off the back wall. That's loved, so leave it alone.

## Tried and dropped

- Swift Opera House: everything went in, and it repeated the other ellipse holes. No different layout worked.
- Swift Loose Cannon: its bridge needed too many bounces.
- Cheeky Half Pipe: the bridge was no use, so every win was the rail.
- River current and conveyor belts: the same as arrow slopes.
- Sticky wall past a turning bridge: an ellipse from the pivot to the cup worked far better.

## Lessons

- A rail catches the ball inside a hidden circle, which felt too small and unclear (Swift Corkscrew). Every rail now shows a ring as big as that circle. `mouth` on a rail makes it bigger (8 there, 6 otherwise).
- A cannon tops out at about 70% power, so a hole meant to need the right power has to be reachable with less. `echo.ts` in the test tools finds these with a gold wall.
- A cannon must drop the ball on open grass, never on a rail or curve. Landing on one pushes the ball off in a single tick, which looks like a bug (Grand Loop Shot, reported twice). `loops.ts` now requires at least 8 units of roll first. `slip` in `Game.ts` also draws the ball sliding off smoothly on every hole; it changes only the drawing, not the physics.
- `touch.ts` in the test tools finds holes where glass works both ways (smash one pane, kiss the next). About one good hole a minute per core pair.
- Fixed a real bug: after a flight the ball only checked the outer walls for a while, so it could sink into a curved wall and get thrown out the other side, 27 units away (Grand Loop Shot, 1 star). `jumps.ts` in the test tools looks for this on every hole. Landing right on top of a wall still pushes the ball up to 10 units, about 1 shot in 300 on some jump holes.
- Read the ratings again right before swapping reworked holes in. The user had rated nine of them 4 or 5 in the meantime, so those kept their old layout. A bridge you aim at isn't always bad: Dizzy Gangway has one and got 5.
- Dropped for having no good bridge: Cheeky Swing Hill, Bouncy Boomerang, Brave Ice Keeper, Quiet Pendulum, Quiet Updraft. They're in git before this change.
- The winning shots circle shows every winning spot, even tiny specks, because the dot turns green on them too. The reveal after an ace still skips those.
- A plain bridge can also be too hard: Golden Satellite's had 71% but only 23 winning cells. Aim for 40 or more.
- 30 holes in New had a plain bridge you just aim at. Five got a new bridge that needs a bank first. The search in `scripts/blends.ts` now turns such holes down (`aim at it`).
- Keep sounds soft. The breaking glass was four square waves around 3,000 Hz and "too sharp", so it's now a low thump with quiet sine chimes. Avoid loud square waves above about 1,500 Hz.
- The gear at the bottom right opens settings: sound on or off, and replay tutorial.
- Tapping the level count opens a box to type a number, pick a name, or copy a link like `#crooked-subway`. Links work for every hole on the public site, even ones not in favorites. Numbers change when favorites change, links don't. Favorites has the same numbers in god mode and in public.
- The tutorial (`src/sim/practice.ts`, two practice holes) is on both sites since 2026-12-25. It's offered once to anyone who hasn't seen or skipped it, then only from settings. Someone opening a link to a level is asked first, then lands on that level.
- Wild Showroom got 3 stars because the window, gold wall and cup were in one line. The `showroom` recipe now puts the window off to the side, or needs a bank first.
- Never shake the screen. Bounces, broken glass, bricks and cannons used to, and the user disliked it (Wild Showroom, 3 stars). Use sound and flying bits instead.
- After adding holes, run `npm run mix` to shuffle everything in New, with holes that share an obstacle kept apart. Name any already rated ones so they go last: `npm run mix -- "Cheeky Skimmer"`. New holes no longer go first as a block.
- The reveal only shows shots that also have a blue patch in the winning shots circle (`clearPatches`). Sleepy Music Box used to reveal one too tiny to draw.
- For a second or two during a deploy, the page can ask for a file that was just replaced (404). A small script in `index.html` reloads the page a few times when that happens.
- The reveal used to hide any shot that left the tee within 6 degrees of yours, even if it split off later (Cheeky Skimmer's bricks). Now shots that start alike still count as different if they use different obstacles and spend a quarter of the way apart (`split` in `src/sim/review.ts`).
- `npm run build` also runs `npm run shots`. After a change to `analyze.ts` that takes about 3 minutes, so don't start a second copy.
- A wrecking ball has to block a shot for at least a quarter of its swing, or it's only decoration. The search checks 12 moments.
- Keep it zen: calm movement, and few fast-moving parts. Pond ripples were "wayyy too fast" at 2 seconds a ring, so they take 8 now, and records and magnet rings were slowed to match. The user found the portal swirl overstimulating, so it was slowed by 40%.
- A skipping pond has to be a strip in a deep lake. A whole pond can be crossed anywhere, so an easy bank shot always avoided the rest of the hole.
- A brick fence has to be nearly straight ahead of the tee, or the ball doesn't come back to the gap it made.

## Offline and installing

- `src/sw.js` saves the whole game (every level and its winning shots) on the device. The build fills in the file list and a version mark, in `vite.config.ts`. It isn't there under `npm run dev`.
- Opening the game gets the newest page when there's a connection, and the saved one after 3 seconds or when there's none. A game left open looks for updates when it comes back into view and every half hour, then offers "New version ready".
- The new copy only replaces the old one once every file is saved and the page matches them, so a half finished deploy can't break it.
- A new version loads by itself when the player comes back to the game and hasn't touched it yet, or when they go to another level, once per version. It never interrupts a shot or a menu.
- Phones and tablets show an Install button on the public site's main screen until it's installed. iPhones, and Android when the browser offers nothing, get written steps.
- Stars given offline are sent when the connection returns.
- Only the public site installs as an app, called Mini Golf Zen (the user's choice). God mode drops the manifest in `index.html`, but still opens without a connection.
- `pwa.mjs` in the tools folder tests all of this against two builds.

## Test tools

Throwaway test scripts (play every new hole in a browser, look for escapes, draw candidates, check each piece matters) are kept in `~/.cache/mini-golf-tools`, because a restart can clear the temporary folder. Run `npm install` there first. `JOBS` sets how many searches `blend.sh` runs at once.

## Traps for whoever tests

- Check that no easy shot skips the interesting piece: play the best shots with that piece taken away, and drop the hole if one still sinks.
- Check that every piece matters: take each one away and see if any winning shot changes. Pictures hide this.
- The search uses a coarse grid and can miss an easy straight shot or overrate a moving bridge. Check picks on the game's own full grid (`analyze` with its default settings) against the targets before adding them.
- `USED.spinner` is set when a ball passes through the blades' circle, not only when it's hit. To find real hits, look for a bounce inside the circle.
- Test a jump and a bridge apart. "Doesn't use the pads" can mean a long jump, not the bridge.
- A turning bridge or propeller shot has to be judged at the moment it works best (`rateRoutes` does this).
- Browser tests must block `/api/ratings`, or they save fake ratings.

## New obstacles and the even batch (25 December 2026, evening)

- Eight new obstacles (see `ideas.md`), 24 new levels, 40 in New. The first 8 in New show one prototype each and stay in front: `npm run mix -- --first ...`.
- Each way across is used once and each finish once or twice.
- `USED` has no bits left, so new obstacles share a bit with an old one they never meet on the same hole. Check `DONE` in `scripts/blends.ts` before pairing them.
- After a prism, `ball.twins` holds the other two balls. If the main one stops or sinks, `step` carries on as another, so everything else still follows one ball. `Trail` in `src/sim/review.ts` keeps only the path of the ball that counts.
- Holes with a hoop restart their moving parts after every miss (`since` in `Game.ts`). The race clock keeps going. The first opening comes about 2 seconds in.
- Hard to find in the search: 8 balls (small aiming mistakes grow), bricks and trampolines as the way across (they want full power), blades right before the hole.
- Curved walls are short straight pieces. Until 25 December 2026 a fast ball could hit the corner of the piece next door and bounce the wrong way (Lucky Cannon Echo at full power went right instead of left). That's fixed, but holes rated before then have `oldCurves` in `pack.json` and keep the bounce they were liked with, because several got much easier without it. Never set it on a new hole.
- Level names have to pass the check in `api/ratings.ts`, or the server refuses that player's whole list from then on. "Bouncy B-Side" did that. `names.mjs` in the test tools checks every name.
