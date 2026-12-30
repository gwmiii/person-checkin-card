# Person Check-in Card for Home Assistant

A small dashboard card that shows where someone is, and **warns you when that may be out of date**.

A phone that has lost its connection keeps its last known place in Home Assistant, so the map can say "Work" long after someone left. This card puts a small dot on a person whose phone hasn't checked in for a while.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="images/card-light.png">
  <img src="images/card-dark.png" alt="Four cards. Alex is home, with a green dot. Sam is 23 minutes away. Robin is at work, with a yellow dot. Kim is away, with a red dot." width="520">
</picture>

It shows:

- photo, name, and where they are: Home, Away or the name of a zone
- travel time, if you have a sensor for it. While they're away, but not in a zone, it takes the place of the word Away
- phone battery: green while it's plugged in, red at 20% or less
- Wi-Fi or mobile connection; nothing when the phone says it has none
- a dot in the corner. When it turns yellow or red, the battery and connection fade, because they're just as old

| Dot | Meaning |
|---|---|
| Yellow | Not home, and the phone hasn't checked in for more than 5 minutes |
| Red | Not home, and it's been more than 15 minutes |
| Gray | Not home, and the card can't tell: it found no phone with the Home Assistant app |
| Green | The phone is in high-accuracy location mode (Android), also at home. Green hides yellow, but never red |
| None | The phone checked in recently, or they're home |

Nothing on it moves and it needs no other cards, so it's fine for old wall tablets.

## What you need

- Home Assistant 2026.10 or newer
- The Home Assistant app on the phone, set as a tracker of the person under **Settings → People**

## Install

### From the Marketplace

The Marketplace is built into Home Assistant 2026.11 and newer, where it replaced HACS.

1. Go to **Settings → Marketplace**. You need to be an administrator. The first time, read the notice and select **I understand the risks and agree**.
2. Select **Add from link** in the upper-right corner. Under **GitHub link**, enter `https://github.com/gwmiii/person-checkin-card` and select **Add**. If you're asked for a type, choose **Dashboard**. The first time, Home Assistant asks you to connect a GitHub account.
3. Open **Person Check-in Card** in the list, select **Install**, and **Install** again in the window. Then reload your browser.

Used the Marketplace before? [**Open Person Check-in Card there directly**](https://my.home-assistant.io/redirect/hacs_repository/?owner=gwmiii&repository=person-checkin-card&category=plugin).

Still on 2026.10? If you have HACS, open it: menu (⋮) → **Custom repositories**, add the same address with the type **Dashboard**, download it, and reload your browser. If not, install by hand.

### By hand

1. Copy `dist/person-checkin-card.js` to the `www` folder next to your `configuration.yaml`.
2. Go to **Settings → Dashboards → ⋮ → Resources** and add `/local/person-checkin-card.js` as a **JavaScript module**.

## Use it

Edit a dashboard, tap **Add card**, choose **Person Check-in Card**, and pick a person. The card finds the phone and its sensors by itself.

**More than one device with the app?** Someone can also have a tablet or a car screen. The card follows the one their place comes from, for the battery **and for the dot**. To make it always follow the phone, choose it under **Phone**.

For travel time, choose a sensor in minutes, for example from the Waze Travel Time integration.

Two people in a row:

```yaml
type: horizontal-stack
cards:
  - type: custom:person-checkin-card
    entity: person.alex
    travel_entity: sensor.alex_travel_time
  - type: custom:person-checkin-card
    entity: person.sam
```

### All options

| Option | What it does |
|---|---|
| `entity` | The person. The only one you need. |
| `name` | Another name to show. |
| `device` | The phone, when the card picks the wrong device. |
| `travel_entity` | Travel time in minutes. |
| `stale_minutes`, `old_minutes` | When the dot turns yellow and red. Normally 5 and 15. |
| `fade_old` | `false` keeps the battery and connection from fading with a yellow or red dot. |
| `dot_size` | The size of the dot in pixels. Normally 4. |
| `show_battery`, `show_connection`, `show_dot` | `false` hides that part. |
| `battery_entity`, `battery_state_entity`, `network_entity`, `high_accuracy_entity` | Use these sensors instead of the ones found on the phone. The dot is then about the phone they belong to; choose another one with `device`. |
| `checkin_entity` | Your own sensor with the minutes since the last check-in. |
| `tap_action`, `hold_action`, `double_tap_action` | [Actions](https://www.home-assistant.io/dashboards/actions/). A tap opens the person's details unless you change it. |

## Good to know

- **A check-in is any news from the phone's app**, not only a new location. Sending a message to the phone doesn't count.
- After Home Assistant restarts, every phone looks as if it just checked in.
- iPhones only report changes. A phone that lies still and changes nothing can get a yellow or red dot while it's fine. Raise both limits if you see that often.
- The card uses your screen's clock. If that is wrong by minutes, so is the dot.

## Coming from the button-card template?

Change `type:` to `custom:person-checkin-card` and remove `template:`. Move what is under `variables:` up a level, or the visual editor won't show it.

## License

Copyright (C) 2026 gwmiii

[GNU General Public License v3.0](LICENSE). You can use, change and share this. If you share it, changed or not, you have to pass it on under the same license, with the source code. There is no warranty.
