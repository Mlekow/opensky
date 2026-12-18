const { primarySource } = require("../share");

const ordinal = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  一: 1,
  二: 2,
  三: 3,
  四: 4,
};
function displayHint(text) {
  const s = String(text).normalize("NFKC").toLowerCase();
  const values = new Set();
  for (const m of s.matchAll(
    /\b(?:monitor|display|screen)\s*#?\s*(\d+)\b|\b(first|second|third|fourth)\s+(?:monitor|display|screen)\b|第\s*(\d+|[一二三四])\s*(?:块|個|个|台)?\s*(?:显示器|显示屏|屏幕|屏)/gu,
  )) {
    values.add(ordinal[m[1] || m[2] || m[3]] || Number(m[1] || m[2] || m[3]));
  }
  if (/\b(?:main|primary)\s+(?:monitor|display|screen)\b|主[屏顯显]/u.test(s))
    values.add(1);
  if (
    /\bsecondary\s+(?:monitor|display|screen)\b|[副次](?:显示器|显示屏|屏幕|屏)/u.test(
      s,
    )
  )
    values.add("secondary");
  return [...values];
}

function physicalDisplay(screen, rect) {
  if (!rect || !(rect.width > 0 && rect.height > 0)) return null;
  const candidates = screen
    .getAllDisplays()
    .map((d) => {
      const b = screen.dipToScreenRect(null, d.bounds);
      const w = Math.max(
        0,
        Math.min(rect.x + rect.width, b.x + b.width) - Math.max(rect.x, b.x),
      );
      const h = Math.max(
        0,
        Math.min(rect.y + rect.height, b.y + b.height) - Math.max(rect.y, b.y),
      );
      return { d, area: w * h };
    })
    .sort((a, b) => b.area - a.area);
  return candidates[0]?.area && candidates[0].area !== candidates[1]?.area
    ? candidates[0].d
    : null;
}

function orderedDisplays(screen) {
  const primary = screen.getPrimaryDisplay();
  return [
    primary,
    ...screen
      .getAllDisplays()
      .filter((d) => d.id !== primary.id)
      .sort(
        (a, b) =>
          a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y || a.id - b.id,
      ),
  ];
}

function matchingWindows(text, windows) {
  // Titles and application labels stay local. Whole English words or a complete
  // CJK label must be present in the submitted text; don't infer from pixels.
  const norm = (s) =>
    String(s)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  const query = " " + norm(text) + " ";
  return windows.filter(({ labels }) =>
    labels.some((label) => {
      const name = norm(label);
      return (
        name.length >= 2 &&
        (/^[\p{Script=Han}]+$/u.test(name)
          ? query.includes(name)
          : query.includes(" " + name + " "))
      );
    }),
  );
}

function pinTaskDisplay(screen, driver, text, foreground) {
  const displays = orderedDisplays(screen);
  const hints = new Set(
    displayHint(text).map((h) =>
      h === "secondary" && displays.length === 2 ? 2 : h,
    ),
  );
  let selected,
    windows = [];
  if (hints.size) {
    if (hints.size === 1) selected = displays[[...hints][0] - 1];
    if (!selected)
      throw Error(
        "Which screen? Choose screen 1 (primary) or specify another connected screen number.",
      );
  } else {
    const matches =
      displays.length > 1
        ? matchingWindows(text, driver.visibleWindows?.() || [])
        : [];
    if (matches.length) {
      const targets = matches.map(({ handle }) =>
        physicalDisplay(screen, driver.windowBounds(handle)),
      );
      if (!targets[0] || targets.some((d) => d?.id !== targets[0].id))
        throw Error(
          "That app is on more than one screen, or its screen cannot be verified. Specify a screen number.",
        );
      selected = targets[0];
      windows = matches.map(({ handle }) => handle);
    } else {
      selected = physicalDisplay(screen, driver.windowBounds(foreground));
      if (selected) windows = [foreground];
      if (!selected && displays.length === 1) selected = displays[0];
      if (!selected)
        throw Error("Focus the target app or specify a screen number.");
    }
  }
  const stamp = (d) =>
    JSON.stringify([d.id, d.bounds, d.scaleFactor, d.rotation]);
  const expected = stamp(selected);
  const owners = windows.map((handle) => [handle, driver.windowOwner(handle)]);
  return {
    check() {
      const found = screen.getAllDisplays().filter((d) => d.id === selected.id);
      if (
        found.length !== 1 ||
        stamp(found[0]) !== expected ||
        [-1, -10].includes(found[0].id)
      )
        throw Error("Display changed. Ask again.");
      if (
        owners.some(
          ([handle, owner]) =>
            !owner ||
            driver.windowOwner(handle) !== owner ||
            physicalDisplay(screen, driver.windowBounds(handle))?.id !==
              selected.id,
        )
      )
        throw Error("Target window changed screens or closed. Ask again.");
      return found[0];
    },
    hasWindow(window) {
      return (
        physicalDisplay(screen, driver.windowBounds(window))?.id ===
        this.check().id
      );
    },
    source(sources) {
      const id = this.check().id;
      const matches = sources.filter((s) => s.display_id === String(id));
      if (matches.length) return matches.length === 1 ? matches[0] : null;
      // A verified primary may use the existing Windows monitor-number fallback.
      // Never fall back to another display just because it is the only source.
      if (
        screen.getAllDisplays().length === 1 &&
        sources.length === 1 &&
        !sources[0].display_id
      )
        return sources[0];
      if (
        id === screen.getPrimaryDisplay().id &&
        sources.length > 1 &&
        sources.every((s) => !s.display_id)
      )
        return primarySource(sources, id, driver.primaryScreen);
      return null;
    },
  };
}

module.exports = {
  displayHint,
  matchingWindows,
  physicalDisplay,
  pinTaskDisplay,
};
