# Running notes

What's going on right now, so nothing depends on anyone's memory. Update this with every push. How levels get made is in [levels.md](levels.md).

## Now

- 25 December 2026: ten holes changed from feedback are in New, waiting for new ratings. Cheeky Velodrome, Sleepy Whispering Wall, Cheeky Sonar and Grand Plank Walk got 5 stars and moved to the favorites and the public site.
- Four new holes from `npm run generate -- mixtape` are in New too: Brave Zipline (rail and slope), Tipsy Pogo (lily pads, hill, moving bridge), Sleepy Moon Landing (jump and magnet), Lucky Guardhouse (sliding block and sticky wall).
- Still without a good layout: `pipeline` (pipe into a sticky wall), `millpond` (windmill into a sticky wall), `ricochet` (cannon into a bumper), `toboggans` (sticky slide into a bumper). The interesting route fails before any bridge is tried, so change those recipes rather than searching longer.

## Decisions

- Public site: favorites only (4 stars or more), reshuffled every time the list changes (this replaced newest first on 25 December 2026). Once a cannon hole gets 4 stars, the best one goes first and another goes among the favorites.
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

## Traps for whoever tests

- The search uses a coarse grid and can miss an easy straight shot or overrate a moving bridge. Check picks on the game's own full grid (`analyze` with its default settings) against the targets before adding them.
- `USED.spinner` is set when a ball passes through the blades' circle, not only when it's hit. To find real hits, look for a bounce inside the circle.
- Test a jump and a bridge apart. "Doesn't use the pads" can mean a long jump, not the bridge.
- A turning bridge or propeller shot has to be judged at the moment it works best (`rateRoutes` does this).
- Browser tests must block `/api/ratings`, or they save fake ratings.
