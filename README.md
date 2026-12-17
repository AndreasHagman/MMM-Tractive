# MMM-Tractive

A [MagicMirror²](https://magicmirror.builders/) module that shows your pet's
[Tractive](https://tractive.com/) GPS tracker status: battery level (with colour warnings and
a charging indicator), power saving, last seen, position and daily activity.

```
🐕 Bella   ▮▮▮▯  72 %
🐕 Bella   ▮▯▯▯  15 %     (red below lowBatteryThreshold)
🐕 Bella   ⚡ 48 %        (charging)
```

> Tractive has **no official public API**. This module talks to the same HTTPS endpoints the
> Tractive app uses, as documented by the Python library
> [aiotractive](https://github.com/zhulik/aiotractive). It may break if Tractive changes their API.
> Keep `updateInterval` modest (15 min default, 5 min minimum).

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/AndreasHagman/MMM-Tractive.git
```

No `npm install` is needed: the module has no runtime dependencies (Node 18+ for built-in `fetch`).

### Check your credentials (optional)

```bash
cd ~/MagicMirror/modules/MMM-Tractive
TRACTIVE_EMAIL='you@example.com' TRACTIVE_PASSWORD='secret' node scripts/check.js
```

This prints each pet, its `trackerId` and the current status.

## Configuration

```js
{
  module: "MMM-Tractive",
  position: "top_right",
  config: {
    email: "you@example.com",
    password: "your-tractive-password",
    fields: ["battery"]
  }
}
```

| Option | Default | Description |
|---|---|---|
| `email`, `password` | `""` | Your Tractive account login. |
| `trackerId` | `null` | Show only the pet with this tracker id (e.g. `"ABCDEFGH"`). `null` shows all pets. |
| `fields` | `["battery"]` | What to show: `battery`, `charging`, `powerSaving`, `lastSeen`, `position`, `petName`, `activity`. Only the endpoints needed for the chosen fields are called. |
| `lowBatteryThreshold` | `20` | Battery % below which it turns red. |
| `warnBatteryThreshold` | `40` | Battery % below which it turns yellow. |
| `updateInterval` | `900000` | Poll interval in ms (minimum 5 minutes). |
| `showIcon` | `true` | Show the dog icon in front of each pet. |

`battery` already shows a lightning bolt while charging; `charging` is only needed if you want a
"charging" label without the battery.

When the data is older than two update intervals, or the last poll failed, an "updated HH:MM"
line is shown under the value.

## Development

```bash
npm test
```

## License

MIT
