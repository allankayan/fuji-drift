# Fuji Drift · North Shore

![A blue Skyline GT-R drifting above the lake at Mount Fuji](public/og.jpg)

Take a Nissan Skyline GT-R R34 around a 3.56 km dirt circuit at the foot of Mount Fuji. Climb the cedar switchbacks, slide through the rice terraces and follow the cherry trees back to the lake.

## Play

Open the game in a desktop browser and press **Enter** to start at the yellow marker. To practice a corner, click the road just before it and hold **W** to drive.

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Accelerate | W or ↑ | Right trigger |
| Steer | A / D or ← / → | Left stick |
| Brake or reverse | S or ↓ | Left trigger |
| Handbrake | Space | Bottom face button |
| Nitro | Shift | Right bumper |

**Try a drift.** Turn in, tap **Space** and steer against the slide. Ease back onto the throttle as the car lines up with the exit.

Press **R** to recover, **Shift + R** to retry from your start or **M** to return to the map.

## Development

Built with TypeScript and Three.js. The driving simulation runs at 120 Hz and samples the road under each tire.

To play locally, clone the [GitHub repository](https://github.com/diffusionstudio/fuji-drift). With Node.js 22.18+ installed, run `npm ci` and `npm run dev`, then open [Fuji Drift](http://127.0.0.1:5173/).

[Development notes](DEVELOPMENT.md) · [MIT License](LICENSE) © 2026 Diffusion Studio Inc.
