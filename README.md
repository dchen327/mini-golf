# Mini Golf

A hole-in-one game: picture the shot, take it, watch it come true.

- `npm run dev` plays the prototype (add `-- --host` to open it on a phone on the same network)
- `npm run analyze` lists every way into each hole and how forgiving it is (`npm run analyze -- 3` for one hole)

`src/sim` is the game without a screen: physics, holes and the shot analyser.
`src/game` draws it and handles input. `src/App.tsx` is the buttons and the tuning panel.

The first attempt is on the `archive/first-attempt` branch.
