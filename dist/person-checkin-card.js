/*
 * Person Check-in Card for Home Assistant
 * One person: photo, name, place, battery, connection, and a dot when the phone hasn't checked in for a while.
 *
 * Copyright (C) 2026 gwmiii. GNU General Public License v3.0 or later: see LICENSE.
 *
 * Written for old wall tablets too: no libraries, no animation, no recent syntax (one unknown token would stop the whole
 * file from loading), and the page is only touched when something visible changed.
 */
(function () {
  "use strict";

  var VERSION = "0.1.1";
  var TYPE = "person-checkin-card";
  var NOTHING = { unknown: 1, unavailable: 1, "": 1 };
  // what phones say when there is no connection at all
  var OFFLINE = { none: 1, "no connection": 1, "not connected": 1, disconnected: 1, offline: 1 };
  var GREEN = "#4caf50";
  var RED = "#f44336";
  var YELLOW = "#ffeb3b";
  var GREY = "#9e9e9e";
  var TICK = 30000; // nothing redraws a card when only time passes
  var HOLD = 500;
  var DOUBLE = 250;
  var NARROW = 125; // pixels: "100%" would run into the photo

  var WIFI =
    "M12,21L15.6,16.2C14.6,15.45 13.35,15 12,15C10.65,15 9.4,15.45 8.4,16.2L12,21M12,3C7.95,3 4.21,4.34 1.2,6.6L3,9C5.5,7.12 8.62,6 12,6C15.38,6 18.5,7.12 21,9L22.8,6.6C19.79,4.34 16.05,3 12,3M12,9C9.3,9 6.81,9.89 4.8,11.4L6.6,13.8C8.1,12.67 9.97,12 12,12C14.03,12 15.9,12.67 17.4,13.8L19.2,11.4C17.19,9.89 14.7,9 12,9Z";
  var CELL =
    "M17,19H7V5H17M17,1H7C5.89,1 5,1.89 5,3V21A2,2 0 0,0 7,23H17A2,2 0 0,0 19,21V3C19,1.89 18.1,1 17,1Z";

  var CSS =
    ":host{display:block}" +
    "ha-card{position:relative;box-sizing:border-box;height:100%;padding:8px 4px;border-radius:12px;overflow:hidden;" +
    "display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;line-height:normal;" +
    "-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;" +
    "-webkit-tap-highlight-color:transparent;outline:none}" +
    "ha-card.tap{cursor:pointer}" +
    "ha-card:focus-visible{box-shadow:0 0 0 2px var(--primary-color)}" +
    "ha-ripple{--ha-ripple-color:var(--pcc-color)}" +
    ".pic{width:40%;pointer-events:none}" +
    ".pic img{display:block;width:100%;height:auto;border-radius:50%}" +
    ".pic ha-state-icon{display:block;color:var(--pcc-color);--mdc-icon-size:100%;--ha-icon-display:block}" +
    ".name{width:100%;margin-top:6px;font-size:14px;font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".label{width:100%;height:34px;font-size:12px;line-height:1.3;color:var(--secondary-text-color);display:flex;" +
    "flex-direction:column;justify-content:center;align-items:center}" +
    ".label span{display:block;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
    ".label .zone{color:var(--primary-text-color)}" +
    ".label .zone+.time{font-size:11px;opacity:.8}" +
    ".battery{position:absolute;top:10px;left:10px;font-size:11px;font-weight:bold;line-height:1}" +
    ".network{position:absolute;top:10px;right:10px;width:20px;height:20px;display:flex;justify-content:center;align-items:center}" +
    ".network svg{display:block;width:18px;height:18px;fill:var(--primary-text-color)}" +
    ".dot{position:absolute;bottom:12px;right:10px;width:4px;height:4px;border-radius:50%;" +
    "box-shadow:0 0 0 .5px rgba(0,0,0,.4)}" + // yellow on a white card
    ".error{padding:8px;font-size:12px;color:var(--error-color,#f44336)}" +
    "[hidden]{display:none!important}" +
    ".faded .battery,.faded .network{opacity:.4}" +
    ".narrow .battery{left:6px;font-size:10px}";

  function el(tag, cls, parent) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (parent) parent.appendChild(node);
    return node;
  }

  function has(state) {
    return !!state && !NOTHING[String(state.state).toLowerCase()];
  }

  /** "71.6" -> 71; null when it isn't a number. */
  function whole(state) {
    if (!has(state) || String(state.state).trim() === "" || !isFinite(state.state)) return null;
    var n = Number(state.state);
    return n < 0 ? Math.ceil(n) : Math.floor(n);
  }

  function duration(mins) {
    var h = Math.floor(mins / 60);
    return (h > 0 ? h + "h " : "") + (mins % 60) + "m";
  }

  /** Like Home Assistant's own colours for a person. */
  function personColor(state) {
    if (state === "unavailable") return "var(--state-unavailable-color)";
    if (state === "not_home" || state === "unknown") return "var(--state-icon-color,var(--state-inactive-color))";
    if (state === "home") return "var(--state-person-home-color,var(--state-person-active-color,var(--state-active-color)))";
    return "var(--state-person-active-color,var(--state-active-color))";
  }

  /** An option that was left empty, as in "stale_minutes:" with nothing after it, isn't set. */
  function set(value) {
    return value !== undefined && value !== null && value !== "";
  }

  function acts(action) {
    return !!action && action.action !== "none";
  }

  class PersonCheckinCard extends HTMLElement {
    constructor() {
      super();
      this._config = null;
      this._hass = null;
      this._timer = null;
      this._shown = "";
      this._phone = null; // what was found on the phone, and the registry it was found in
      this.attachShadow({ mode: "open" });
    }

    setConfig(config) {
      if (!config) throw new Error("No configuration");
      // cards made with the button-card template kept these under "variables"
      var merged = Object.assign({}, config.variables || {}, config);
      if (!/^(person|device_tracker)\../.test(String(merged.entity))) throw new Error("Choose a person (entity: person.…)");
      ["stale_minutes", "old_minutes", "dot_size"].forEach(function (key) {
        if (set(merged[key]) && !(Number(merged[key]) >= 0)) throw new Error(key + " must be a number");
      });
      if (merged.tap_action === undefined) merged.tap_action = { action: "more-info" };
      this._config = merged;
      this._phone = null;
      this._used = null;
      this._shown = "";
      this._build();
      this._update();
    }

    set hass(hass) {
      var before = this._hass;
      this._hass = hass;
      if (!this._same(before, hass)) this._update();
    }

    /** Home Assistant calls this for every change in the house. Hardly any is about this person. */
    _same(before, hass) {
      var used = this._used;
      if (!before || !hass || !used || !this._shown) return false;
      if (before.entities !== hass.entities || before.connected !== hass.connected) return false;
      if (before.formatEntityState !== hass.formatEntityState || before.locale !== hass.locale) return false;
      for (var i = 0; i < used.length; i++) if (before.states[used[i]] !== hass.states[used[i]]) return false;
      return true;
    }

    get hass() {
      return this._hass;
    }

    connectedCallback() {
      var card = this;
      if (!this._timer)
        this._timer = setInterval(function () {
          card._update();
        }, TICK);
      if (!this._sizes && window.ResizeObserver)
        this._sizes = new ResizeObserver(function () {
          card._narrow();
        });
      if (this._sizes) this._sizes.observe(this);
      this._update();
    }

    disconnectedCallback() {
      if (this._sizes) this._sizes.disconnect();
      clearInterval(this._timer);
      clearTimeout(this._holding);
      clearTimeout(this._waiting);
      this._timer = this._holding = this._waiting = null;
    }

    getCardSize() {
      return 3;
    }

    getGridOptions() {
      return { columns: 3, min_columns: 2, min_rows: 2 }; // four in a row
    }

    _narrow() {
      if (this._card && this.offsetWidth) this._card.classList.toggle("narrow", this.offsetWidth <= NARROW);
    }

    // --- finding things out ---

    /** The phone's own entities, found again only when the entity registry or the person's trackers change. */
    _find(person) {
      var hass = this._hass;
      var config = this._config;
      // the one the place came from first: whether that is old is what the dot is about
      var trackers = [person.attributes.source, config.entity].concat(person.attributes.device_trackers || []).join();
      var old = this._phone;
      if (old && old.registry === hass.entities && old.trackers === trackers) return old;
      var registry = hass.entities || {}; // null while Home Assistant is still loading
      function ofApp(id) {
        var entry = registry[id];
        return entry && entry.platform === "mobile_app" && entry.device_id ? entry.device_id : null;
      }
      var device = config.device || null;
      // a chosen sensor comes first: it says which device is the phone, also when the person's place comes from another one
      var hints = [config.battery_entity, config.network_entity, config.battery_state_entity, config.high_accuracy_entity].concat(trackers.split(","));
      for (var i = 0; !device && i < hints.length; i++) device = ofApp(hints[i]);
      var ids = device
        ? Object.keys(registry).filter(function (id) {
            return registry[id].device_id === device && registry[id].platform === "mobile_app";
          })
        : [];
      function ending(domain, pattern, other) {
        var found = ids.filter(function (id) {
          return id.indexOf(domain + ".") === 0 && pattern.test(id);
        });
        // a phone also reports its watch's and its car's battery
        found = found.filter(function (id) {
          return /_(watch|car)_battery_/.test(id) === !!other;
        });
        found.sort(function (a, b) {
          return a.length - b.length || (a < b ? -1 : 1);
        });
        return found[0] || null;
      }
      this._phone = {
        registry: hass.entities,
        trackers: trackers,
        battery: ending("sensor", /_battery_level(_\d+)?$/),
        charging: ending("sensor", /_battery_state(_\d+)?$/),
        // for a phone that is itself called "Night watch"
        watchBattery: ending("sensor", /_battery_level(_\d+)?$/, true),
        watchCharging: ending("sensor", /_battery_state(_\d+)?$/, true),
        network: ending("sensor", /_(connection_type|network_type)(_\d+)?$/),
        accuracy: ending("binary_sensor", /_high_accuracy_mode(_\d+)?$/),
        // sending the phone a message changes its notify entity: that isn't the phone checking in
        all: ids.filter(function (id) {
          return id.indexOf("notify.") !== 0;
        }),
      };
      return this._phone;
    }

    /** The phone's battery sensor. When it was renamed: only when there is no doubt. */
    _batteryOf(phone) {
      if (phone.battery) return phone.battery;
      var states = this._hass.states;
      var found = phone.all.filter(function (id) {
        return id.indexOf("sensor.") === 0 && !/watch|car_battery/.test(id) && states[id] && states[id].attributes.device_class === "battery";
      });
      return found.length === 1 ? found[0] : found.length ? null : phone.watchBattery;
    }

    /** The state behind an option: the one that was chosen, or else the one that was found. */
    _state(option, found) {
      var id = this._config[option];
      return this._hass.states[set(id) ? id : found];
    }

    /** Minutes since the phone was last heard from, or null when that can't be told. */
    _age(phone, battery) {
      var states = this._hass.states;
      var helper = this._config.checkin_entity && states[this._config.checkin_entity];
      if (helper) {
        var told = parseFloat(helper.state);
        return isNaN(told) ? null : told;
      }
      var newest = 0;
      phone.all.forEach(function (id) {
        if (has(states[id])) newest = Math.max(newest, Date.parse(states[id].last_updated) || 0);
      });
      if (!newest && has(battery)) newest = Date.parse(battery.last_updated) || 0;
      return newest ? Math.max(0, (Date.now() - newest) / 60000) : null;
    }

    /** Home Assistant's word for a state, in the user's language. */
    _word(person) {
      var word = this._hass.formatEntityState ? this._hass.formatEntityState(person) : person.state;
      return word === "not_home" ? "Away" : word === "home" ? "Home" : word;
    }

    /** Everything that is shown, as plain data. */
    _view() {
      var config = this._config;
      var states = this._hass.states;
      var person = states[config.entity];
      this._used = [config.entity];
      if (!person) return { error: "Not found: " + config.entity };
      var phone = this._find(person);
      this._used = [
        config.entity,
        config.travel_entity,
        config.battery_entity,
        config.battery_state_entity,
        config.network_entity,
        config.high_accuracy_entity,
        config.checkin_entity,
      ]
        .filter(set)
        .concat(phone.all);
      var view = { state: person.state };

      var name = String(config.name || person.attributes.friendly_name || "Unknown");
      view.name = name.charAt(0).toUpperCase() + name.slice(1);
      view.picture = person.attributes.entity_picture || "";
      view.icon = person.attributes.icon || "";

      var travel = states[config.travel_entity];
      var mins = whole(travel);
      var time = mins !== null ? duration(mins) : has(travel) ? String(travel.state).trim() : "";
      if (person.state === "home") {
        view.place = this._word(person);
      } else if (person.state === "not_home") {
        view.place = time || this._word(person);
      } else {
        view.zone = this._word(person);
        view.time = time;
      }

      var batteryId = this._batteryOf(phone);
      var battery = this._state("battery_entity", batteryId);
      if (config.show_battery !== false) {
        view.battery = whole(battery);
        var charging = this._state(
          "battery_state_entity",
          phone.charging || (batteryId && batteryId === phone.watchBattery ? phone.watchCharging : null)
        );
        var how = charging ? charging.state.toLowerCase() : "";
        view.charging = how === "charging" || how === "full";
      }

      var network = this._state("network_entity", phone.network);
      if (config.show_connection !== false && has(network) && !OFFLINE[String(network.state).toLowerCase()]) {
        var kind = network.state.toLowerCase();
        view.network = kind === "wifi" || kind === "wi-fi" ? "wifi" : "cell";
        view.networkName = network.state;
      }

      if (config.show_dot !== false) {
        var accuracy = this._state("high_accuracy_entity", phone.accuracy);
        var precise = !!accuracy && accuracy.state === "on";
        var away = person.state !== "home";
        var age = away ? this._age(phone, battery) : null;
        var stale = set(config.stale_minutes) ? Number(config.stale_minutes) : 5;
        var old = set(config.old_minutes) ? Number(config.old_minutes) : Math.max(15, stale);
        // red, green, yellow: "high accuracy" from a phone that went silent is old news, but a short gap is normal on the road
        if (age !== null && age > old) view.dot = RED;
        else if (precise) view.dot = GREEN;
        else if (age !== null && age > stale) view.dot = YELLOW;
        else if (away && age === null) view.dot = GREY; // no dot would look like all is well
        // the battery and the connection are as old as the last check-in
        view.faded = (view.dot === RED || view.dot === YELLOW) && config.fade_old !== false;
        if (view.dot === GREEN) view.dotTitle = "High-accuracy location is on";
        else if (view.dot === GREY) view.dotTitle = "Can't tell when the phone last checked in";
        else if (view.dot) view.dotTitle = "Last check-in " + duration(Math.floor(age)) + " ago";
      }
      return view;
    }

    // --- showing it ---

    _build() {
      var root = this.shadowRoot;
      clearTimeout(this._holding);
      clearTimeout(this._waiting);
      this._holding = this._waiting = null;
      root.innerHTML = "";
      el("style", "", root).textContent = CSS;
      var card = (this._card = el("ha-card", "", root));
      this._error = el("div", "error", card);
      this._pic = el("div", "pic", card);
      this._name = el("div", "name", card);
      this._label = el("div", "label", card);
      this._battery = el("div", "battery", card);
      this._network = el("div", "network", card);
      this._dot = el("div", "dot", card);
      if (set(this._config.dot_size)) this._dot.style.width = this._dot.style.height = Number(this._config.dot_size) + "px";
      this._narrow();
      this._img = this._icon = null;
      var config = this._config;
      if (acts(config.tap_action) || acts(config.hold_action) || acts(config.double_tap_action)) {
        card.classList.add("tap");
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        el("ha-ripple", "", card);
        this._listen(card);
      }
    }

    _update() {
      if (!this._hass || !this._config || !this._card) return;
      // without Home Assistant there is no news from anyone: that doesn't make the phones old
      if (this._hass.connected === false && this._shown) return;
      var view = this._view();
      if (this._icon) this._icon.hass = this._hass;
      var key = JSON.stringify(view);
      if (key === this._shown) return;
      this._shown = key;

      var parts = [this._pic, this._name, this._label, this._battery, this._network, this._dot];
      this._error.hidden = !view.error;
      parts.forEach(function (part) {
        part.hidden = !!view.error;
      });
      if (view.error) {
        this._error.textContent = view.error;
        return;
      }

      this._card.style.setProperty("--pcc-color", personColor(view.state));
      this._picture(view);
      this._name.textContent = view.name;

      this._label.textContent = "";
      if (view.place) el("span", "place", this._label).textContent = view.place;
      if (view.zone) el("span", "zone", this._label).textContent = view.zone;
      if (view.time) el("span", "time", this._label).textContent = view.time;

      this._battery.hidden = view.battery === null || view.battery === undefined;
      if (!this._battery.hidden) {
        this._battery.textContent = view.battery + "%";
        this._battery.style.color = view.charging ? GREEN : view.battery <= 20 ? RED : "var(--primary-text-color)";
        this._battery.title = view.charging ? "Battery, plugged in" : "Battery";
      }

      this._network.hidden = !view.network;
      if (view.network) {
        // both paths are constants from this file
        this._network.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + (view.network === "wifi" ? WIFI : CELL) + '"/></svg>';
        this._network.title = view.networkName;
      }

      this._card.classList.toggle("faded", !!view.faded);
      this._dot.hidden = !view.dot;
      if (view.dot) {
        this._dot.style.backgroundColor = view.dot;
        this._dot.title = view.dotTitle;
      }
      this._card.setAttribute(
        "aria-label",
        [view.name, view.place, view.zone, view.time, this._battery.hidden ? "" : this._battery.title + " " + view.battery + "%", view.networkName, view.dotTitle]
          .filter(Boolean)
          .join(", ")
      );
    }

    _picture(view) {
      if (view.picture) {
        if (!this._img) {
          this._pic.textContent = "";
          this._icon = null;
          this._img = el("img", "", this._pic);
          this._img.alt = "";
          this._img.draggable = false;
        }
        var url = this._hass.hassUrl ? this._hass.hassUrl(view.picture) : view.picture;
        if (this._img.getAttribute("src") !== url) this._img.src = url;
        return;
      }
      if (!this._icon) {
        this._pic.textContent = "";
        this._img = null;
        this._icon = el("ha-state-icon", "", this._pic);
      }
      this._icon.hass = this._hass;
      this._icon.stateObj = this._hass.states[this._config.entity];
    }

    // --- touching it ---

    /** Home Assistant carries the action out, but which kind it was is for the card to tell. */
    _act(kind) {
      this.dispatchEvent(
        new CustomEvent("hass-action", { bubbles: true, composed: true, detail: { config: this._config, action: kind } })
      );
    }

    _listen(card) {
      var self = this;
      var config = this._config;
      var pressed = 0; // when a finger went down, 0 when that isn't a press any more
      var handled = 0;
      var held = false;
      var touched = false;
      var second = false; // the finger is down again before a first tap was settled
      var x = 0;
      var y = 0;
      function stop() {
        clearTimeout(self._holding);
        self._holding = null;
      }
      card.addEventListener("pointerdown", function (ev) {
        if (ev.isPrimary === false) return;
        held = second = false;
        touched = ev.pointerType === "touch";
        handled = 0; // a new touch: its click counts
        stop();
        x = ev.clientX;
        y = ev.clientY;
        pressed = ev.button ? 0 : Date.now();
        if (pressed && self._waiting) {
          clearTimeout(self._waiting);
          self._waiting = null;
          second = true;
        }
        // without a hold action, letting go after a long press is still a tap
        if (ev.button || !acts(config.hold_action)) return;
        self._holding = setTimeout(function () {
          held = true;
          second = false;
          self._act("hold");
        }, HOLD);
      });
      ["pointercancel", "pointerleave"].forEach(function (name) {
        card.addEventListener(name, function (ev) {
          if (ev.isPrimary === false) return;
          var down = pressed;
          pressed = 0;
          stop();
          if (second && down) {
            second = false;
            tap(); // the first tap was a real one
          }
        });
      });
      card.addEventListener("pointerup", function (ev) {
        if (ev.isPrimary === false) return;
        stop();
        // the browser sends no click after a long press with a finger
        var box = card.getBoundingClientRect();
        var inside = ev.clientX >= box.left && ev.clientX <= box.right && ev.clientY >= box.top && ev.clientY <= box.bottom;
        var still = Math.abs(ev.clientX - x) < 10 && Math.abs(ev.clientY - y) < 10;
        if (ev.pointerType !== "mouse" && pressed && !held && inside && still && Date.now() - pressed >= HOLD) {
          handled = Date.now();
          second = false;
          // when the finger is really gone, or what opens could be closed by the same touch
          setTimeout(tap, 0);
        }
        pressed = 0;
        if (second)
          self._waiting = setTimeout(function () {
            self._waiting = null;
            second = false;
            tap();
          }, DOUBLE);
      });
      card.addEventListener("contextmenu", function (ev) {
        if (touched) ev.preventDefault(); // a long press, not a right click
      });
      function tap() {
        if (acts(config.tap_action)) self._act("tap");
      }
      function click() {
        if (Date.now() - handled < 700) return;
        if (held) {
          held = false;
          return;
        }
        if (!acts(config.double_tap_action)) {
          tap();
        } else if (second || self._waiting) {
          clearTimeout(self._waiting);
          self._waiting = null;
          second = false;
          self._act("double_tap");
        } else {
          self._waiting = setTimeout(function () {
            self._waiting = null;
            tap();
          }, DOUBLE);
        }
      }
      card.addEventListener("click", click);
      card.addEventListener("keydown", function (ev) {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        if (!ev.repeat) tap();
      });
    }

    // --- the visual editor ---

    static getStubConfig(hass) {
      var people = Object.keys(hass.states).filter(function (id) {
        return id.indexOf("person.") === 0;
      });
      return { entity: people[0] || "" };
    }

    static getConfigForm() {
      function entity(name, domain) {
        return { name: name, selector: { entity: { domain: domain } } };
      }
      function minutes(name) {
        return { name: name, selector: { number: { min: 0, max: 1440, mode: "box", unit_of_measurement: "min" } } };
      }
      function toggle(name) {
        return { name: name, default: true, selector: { boolean: {} } };
      }
      var labels = {
        entity: "Person",
        name: "Name",
        device: "Phone",
        travel_entity: "Travel time",
        phone: "Phone sensors",
        battery_entity: "Battery",
        battery_state_entity: "Charging",
        network_entity: "Connection",
        high_accuracy_entity: "High-accuracy location",
        checkin_entity: "Last check-in, in minutes",
        dot: "What to show",
        show_battery: "Battery",
        show_connection: "Connection",
        show_dot: "Check-in dot",
        fade_old: "Fade battery and connection when the dot is yellow or red",
        stale_minutes: "Yellow dot after (5 if empty)",
        old_minutes: "Red dot after (15 if empty)",
        dot_size: "Size of the dot (4 if empty)",
        actions: "Tapping",
        tap_action: "Tap",
        hold_action: "Hold",
        double_tap_action: "Double tap",
      };
      var helpers = {
        device: "The phone. Leave empty to use the one this person's place comes from. Choose it if they have more than one device with the app: the battery and the dot are about this one.",
        travel_entity: "Optional. A sensor in minutes, such as one from Waze Travel Time.",
        battery_entity: "Leave these empty to use the phone's own.",
        checkin_entity: "Leave empty to let the card work it out.",
      };
      return {
        schema: [
          { name: "entity", required: true, selector: { entity: { domain: "person" } } },
          { name: "name", selector: { text: {} } },
          { name: "device", selector: { device: { integration: "mobile_app" } } },
          entity("travel_entity", "sensor"),
          {
            name: "dot",
            type: "expandable",
            flatten: true,
            schema: [toggle("show_battery"), toggle("show_connection"), toggle("show_dot"), toggle("fade_old"), minutes("stale_minutes"), minutes("old_minutes"), { name: "dot_size", selector: { number: { min: 2, max: 20, mode: "box", unit_of_measurement: "px" } } }],
          },
          {
            name: "phone",
            type: "expandable",
            flatten: true,
            schema: [
              entity("battery_entity", "sensor"),
              entity("battery_state_entity", "sensor"),
              entity("network_entity", "sensor"),
              entity("high_accuracy_entity", "binary_sensor"),
              entity("checkin_entity", "sensor"),
            ],
          },
          {
            name: "actions",
            type: "expandable",
            flatten: true,
            schema: ["tap_action", "hold_action", "double_tap_action"].map(function (name) {
              return { name: name, selector: { ui_action: { default_action: name === "tap_action" ? "more-info" : "none" } } };
            }),
          },
        ],
        computeLabel: function (item) {
          return labels[item.name] || item.name;
        },
        computeHelper: function (item) {
          return helpers[item.name];
        },
      };
    }
  }

  if (!customElements.get(TYPE)) {
    customElements.define(TYPE, PersonCheckinCard);
    window.customCards = window.customCards || [];
    window.customCards.push({
      type: TYPE,
      name: "Person Check-in Card",
      description: "Where someone is, their phone's battery, and a dot when the phone hasn't checked in for a while.",
      preview: true,
      documentationURL: "https://github.com/gwmiii/person-checkin-card",
    });
    console.info("Person Check-in Card " + VERSION);
  }
})();
