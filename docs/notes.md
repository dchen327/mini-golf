# Running notes

What's going on right now, so nothing depends on anyone's memory. Update this with every push. How levels get made is in [levels.md](levels.md).

## Now

- 25 December 2026: 16 new holes are in New, waiting for ratings. They come from `npm run blend -- <kind> <seconds>` (kinds are in `scripts/blends.ts`) and add two new obstacles, portals and breakable glass.
- Dizzy Icebound got 5 stars. Add it to `ratings.json` with the next favorites update, and drop the `OPENER` pin then too. The public site was left alone because a friend is testing it.
- No good layout yet for `stargate`, `cannonball`, `asteroid`, `crater` (all cannons), `pinballpipe`, `echoes`, `snake`, `icebreaker` or `skatepark`. Cannon holes mostly fail on the plain bridge.
- Searching is limited by processor cores. `.wslconfig` was raised from 2 to 12 processors on 25 December 2026; it takes effect after `wsl --shutdown`. Run `nproc` to check, then run about 10 searches or tests at once, watching memory (8 GB).
- Still without a good layout: `pipeline` (pipe into a sticky wall), `millpond` (windmill into a sticky wall), `ricochet` (cannon into a bumper), `toboggans` (sticky slide into a bumper). The interesting route fails before any bridge is tried, so change those recipes rather than searching longer.

## Decisions

- Public site: favorites only (4 stars or more), reshuffled every time the list changes (this replaced newest first on 25 December 2026). Tipsy Big Bang is pinned first for now (`OPENER` in `src/App.tsx`), so a friend can test it. Remove the pin the next time favorites are updated, so it's shuffled like the rest. Swift Bombardier, the other cannon, is shuffled in.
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

## Test tools

Throwaway test scripts (play every new hole in a browser, look for escapes, draw candidates, check each piece matters) are kept in `~/.cache/mini-golf-tools`, because a restart can clear the temporary folder. Run `npm install` there first. `JOBS` sets how many searches `blend.sh` runs at once.

## Traps for whoever tests

- Check that every piece matters: take each one away and see if any winning shot changes. Pictures hide this.
- The search uses a coarse grid and can miss an easy straight shot or overrate a moving bridge. Check picks on the game's own full grid (`analyze` with its default settings) against the targets before adding them.
- `USED.spinner` is set when a ball passes through the blades' circle, not only when it's hit. To find real hits, look for a bounce inside the circle.
- Test a jump and a bridge apart. "Doesn't use the pads" can mean a long jump, not the bridge.
- A turning bridge or propeller shot has to be judged at the moment it works best (`rateRoutes` does this).
- Browser tests must block `/api/ratings`, or they save fake ratings.
