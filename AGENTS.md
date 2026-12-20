# Local game server

Use the existing game at http://127.0.0.1:5173/ for browser checks. Check it before starting a server.
If the port is free and the game is needed, run `npm run dev` once. If another process owns the port,
report the conflict. Do not start a parallel server or override the port for testing or previews.

# Camera scope

Only third-person driving is required. Keep the existing exterior chase camera for driving and replays.
Preserve the map, scenic viewpoints and exterior orbit controls. Do not add a cockpit or first-person mode.
