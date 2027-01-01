# How levels get made

Nobody edits levels by hand. Code makes many layouts, throws out the bad ones, and ratings steer the next batch.

## What a good hole is

- The fun is picturing a shot (aim, power, timing) and then seeing it work. Every hole is a race to find the hole in one.
- Either two routes a player would really try, on different sides or through different things, or **one gimmick with several ways to win** (different banks, sides or powers). Both kinds are fine, so mix them. Each needs a shot with two bounces at most.
- The interesting route must be worth it. If a plain bridge is easier than the cannon beside it, nobody looks at the cannon.
- No easy straight shot, and never a single narrow jump as the only way past.
- Every piece must matter. If removing it changes nothing, remove it.
- Looking hard but being forgiving is great (ellipses, sticky walls). Looking easy but needing a trick is great too.
- Getting on to a rail, cannon or sticky wall isn't enough. Power has to matter as well.
- Moving parts reward timing. A ball that gets through cleanly should have a good chance, and hitting a blade should never be the plan. Slower is usually better.
- No near copies. A new hole needs its own idea, not just a new shape for an old one.

## What the best batch had in common

The first 10 holes with records, ponds and bricks (25 December 2026) got eight 5s and two 4s, and "really impressive quality". Copy this:

- One new trick per hole, paired with one familiar piece. Two things to think about, not four.
- The trick answers a question you can ask before the shot: which way will it bend, is it fast enough, where does it come back to?
- It has an "it worked!" moment: skipping over water, or coming back through the hole you just made.
- The clever shot is forgiving (86 to 100% chance) once you've seen it. The plain way is there but harder (62 to 80%).
- No easy shot gets in without the far piece, and few shots go in by luck (0.7 to 2.3% of all of them).
- The obstacle shows what it does without words: arrows for spin, ripples for skipping, bricks that look breakable.
- It comes from real life or a well-known game, so people already know how it should behave.
- **The plain way needs a bank first.** If a plain bridge or gap sits between the ball and the hole, everyone aims at it and never looks at the interesting way, even when it only works 70% of the time (Hidden Hatch Hill, 3 stars).
- **Glass needs a reason.** Just hitting through a window is boring (Wild Showroom, 3 stars). Good glass makes power a choice: bounce off it softly, or break it but not at full power. The best find: smash the window, then kiss a second pane into the hole, and full power breaks both.
- **Nothing funnels everything in.** A gold ellipse round the hole made every shot go in.
- **Easy to see counts, not just easy to hit.** Tipsy Tractor Beam's pipe had far more winning shots than its bridge, but the bridge still felt easier, because a pipe and a magnet are harder to picture.
- **A windmill needs more than waiting for a gap.** Timing it alone is boring (Hidden Mill Hill, dropped).
- **The fancy way can't be a sure thing.** If nearly every shot into the cannon wins, nobody tries the bridge (Grand Loop Shot). Aimed straight at the cannon, only about 1 power in 5 should win, and never full power. `direct.ts` in the test tools shows which powers win.
- It feels zen. Decorations drift slowly, and there are few moving parts.
- Lots of empty grass. Nothing overlaps, and the cup is easy to spot.

Both 4s ended on a sticky curved wall. That's too few to be sure, but it steers for you, so there's less to picture. Use it sparingly.

## Sharing the batch out

The user asked for no lean toward any obstacle, new or old. So each way across appears once, each finish about as often as the others, and everything the code can make is in the draw.

## Lessons from the prototypes

- **An entrance has to take every shot that looks good.** Rails only took balls heading within 50 degrees of the rail's own way, so Grand Switchback refused 4 of 5 balls that touched its ring (2 stars, "AWFUL"). Rails with `mouth` set take balls from any side but behind. `rails.ts` in the test tools measures this. Aim for 90% or more.
- **Color has to mean something, or be the same.** Rainbow baskets on the Ferris wheel and pink and blue balls from the prism made the user look for a rule that wasn't there.
- **Getting on can't be the whole puzzle.** The Ferris wheel took any shot and let it off the same way every time, so nothing was left to picture.
- **It has to be recognizable from straight above.**
- **One gimmick is enough.** After the first few, the user said levels with just one gimmick are fine if it can be won in several ways. It has to be forgiving, with power or timing that matters. Search with `!` after the pair: `npm run blend -- 'seesaw+record!' 60`.
- **Searching for one gimmick.** `npm run blend -- 'portal!' 60` (no `+`) tries one obstacle alone, or two of the same kind. `npm run blend -- solos` lists them all, and `npm run hunt` or the GitHub job takes them too. A level passes with two or more shots of 75% that go through different places, no shot aimed at the flag, and at most about 40% of powers winning. Obstacles that aren't a way across (magnets, hills, wind, records, prisms) mostly need a fence with one gap in front, or there's an easy way round.
- **Not enough alone:** a one-way door, a windmill or a pane of glass is just a gap. Pipes and rails win from nearly every shot that gets in. Moving balls, trampolines, bumpers and buttons gave nothing in several minutes on every core, so pair those with something.
- **Pairing moving balls.** Ways across go with `+` (`'slide+eight!'`, or `'rack+hill!'` for a ball plugging the gap). Obstacles that aren't a way across go with `&` (`'magnets&beach!'`). These are rare, about one in thousands of tries, so use the GitHub job with 200 to 400 seconds each. Leave out cannons that land right next to the ball, since nobody can plan that hit. Beach balls turn up far more than 8 balls, so pick 8 balls on purpose.
- **Pool tables.** `npm run pool -- scatter 60` (also `carom`, `guard`, `door`, `rack`), or `pool-scatter.0,pool-scatter.1...` in the GitHub job. Balls are 5 wide here instead of 3.6, start near the tee, and the hole is close to the last ball hit, because glancing off a ball magnifies any slip in aim. Squeezing past a ball counts as a good shot, but shots that never go near one don't. Very rare: 80 cores for 5 minutes gave six. Racks, rings round the hole and balls in a doorway gave none yet. Two tables where the best shots just went round the balls got 2 stars and were dropped; the two where glancing off a ball works well got 4. So the balls have to be worth hitting.
- **A shot lasts until every ball has stopped**, so a ball can come back and knock yours in. The user loved that on Sly Corner Pocket, and wants the other ball to take a long trip first.
- **Every piece has to do something, loose walls too.** Take each one away: if no good shot changes and the flag is still blocked, it's idle. About one find in eight has one. Throw those out before picking.
- **Comeback shots** (another ball travels and returns to knock yours in) are loved but very rare: random layouts gave none in half an hour of computer time. Sly Corner Pocket came from lifting an existing layout further above its fence.
- **Nobody should wait a full turn.** A ring starts over after every miss, so its good shot has to open 1 to 3 seconds in, once there's been time to aim, and stay open for about a second. Crooked Spin Cycle opened only in the first half second, so every try cost 8 seconds, and got 2 stars. For everything else that moves, the longest wait between openings should be about 2 seconds. `wait2.ts` in the tools folder checks it.
- **Making a very big batch.** On 28 December 2026, 100 levels took about 30 minutes on GitHub and 25 here: `bighunt.py` (every pair, with and without a second way round), `batchpick.ts` and `fine.ts` to measure, `choose.py` to spread them evenly, then a look at pictures to drop about one in six. No pair of obstacles repeats except on purpose. The tools are in the test tools folder.
- **How many of all shots should win.** Levels rated 4 or 5 mostly sit between 0.9% and 1.9%. When sampling shots, vary aim, power and time by unrelated amounts: stepping aim and power together tests only a thin slice, and once threw out every cannon and rail.
- **Don't chain gimmicks that each need the right power.** Wild Circus Trick was a ramp, then a trampoline, then a portal, with 37 winning shots at one power, beside an easier bridge ("awful"). With only trampolines it has three good ways and about 250 winning shots.
- For anything that moves, look at how long the opening lasts. Under half a second is luck. About a second feels fair, and turning slower is the easiest way to get there.

## Targets

"Chance" is how often a decent player sinks a shot they picked (`rateRoutes` in `src/sim/analyze.ts`).

| What | Aim for |
| --- | --- |
| Interesting route | 80% or more |
| Plain route | 60 to 75%, and clearly below the interesting one |
| Share of all shots that go in | About 0.5 to 2.5%. Over 3% tends to feel too easy |
| Balls that cross a turning bridge | Most of them should go in |
| Bounces | Two at most on each main route |

## Steps

1. Write or pick a recipe in `src/sim/recipes.ts`. It draws one random layout of a style.
2. `npm run generate -- <plan> <style>` tries layouts for that style and prints the best as JSON. `judge` in `scripts/generate.ts` holds the rules above.
   `npm run blend -- <kind> <seconds>` is the faster way for new kinds (`scripts/blends.ts`). It puts the cup on the path of a real shot, checks that shot is forgiving, then builds the plain route where working shots cross the lake or fence. It checks the targets on the game's full grid.
   For a big varied batch, use `npm run hunt`, or the GitHub job, which tries every pair of a way across and a finish.
3. Look at pictures of the best ones, and pick by hand for variety.
4. Add them to `src/sim/pack.json`, and their names to `src/sim/fresh.json` so they show under New.
5. `npm run shots` works out the winning shots. After a change to `physics.ts` it replays samples of every hole and redoes only the ones that play differently (about 40 seconds). A change to `analyze.ts`, or `npm run shots -- all`, redoes everything (about 5 minutes). Don't touch `pack.json` while it runs.
6. Check that:
   - older holes still play exactly the same,
   - no ball escapes or gets stuck,
   - both routes really win in a browser, and the revealed shots look right.
7. Push `main`. Both sites update: the full game, and the public one with Favorites and New, with stars only on New.

## Levels that make themselves

The user asked for 100 more whenever fewer than 100 new ones are left. `.github/workflows/restock.yml` looks every three hours. It counts from whoever has played the most in the last two weeks (`/api/played`, a bare number each game sends), at most once in 20 hours, and never past 500 in New. Then:

1. `ideas.ts` lists every mix of obstacles, and 20 machines try each for 150 seconds.
2. `measure.ts` applies every rule on this page that a computer can check, including that each piece changes something.
3. `add.ts` picks an even spread with no near copies, and names them.
4. New is shuffled, winning shots are worked out, `verify.ts` checks that old levels didn't change and the new ones can be won, and it's pushed to `main`.

All in `scripts/restock/`. When feedback turns up a new rule, add it to `measure.ts`, or the next batch will break it again. Nobody looks at pictures first, so do that when working here next: commits start with "Restock:". Always `git pull` before starting work.

## Fixing a hole after feedback

- Keep the part people like fixed, and search only the part they don't.
- Test each part alone first (just the bridge, say). It's much faster than testing whole layouts.
- If nothing works, drop the hole.
- Raise its number in `REWORKED` in `src/ratings.ts` after any edit, even one that only changes its looks. That clears the old stars.

## After a round of ratings

- What stars mean: 5 is loved, so make more like it. 4 is pretty good, so keep it. 3 or below needs work, so fix or drop it.
- A rated hole with no comment is liked as it is. Take it out of `fresh.json` and don't ask for a replay.
- Clear stars only on holes that were changed because of a comment.
- `npm run ratings` prints them. Copy new ones to `ratings.json`.
- Four stars or more makes a favorite. The public site starts with five fixed easy ones and reshuffles the rest by itself whenever the favorites change, so new holes land all through the list.

## Pegs and luck

Pegs (`pegs` on a hole) are the one thing that isn't the same every time: each shot gets its own `luck` in `Game.launch`. `shoot` takes a luck number too, so a test can play the same shot many times. `src/sim/luck.ts` works out the odds for "Reveal winning shots": only good bets show, the best ones brightest, and nothing snaps or turns green because no shot is certain. Such a hole has no saved winning routes.

A peg must always send the ball off to one side. When it only turned the bounce a little, the wind pinned balls against pegs and one shot in six ran to the 10 second limit.
