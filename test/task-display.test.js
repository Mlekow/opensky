const test = require("node:test");
const assert = require("node:assert/strict");
const { displayHint, pinTaskDisplay } = require("../app/controls/task-display");
const primary = {
  id: 10,
  bounds: { x: 0, y: 0, width: 1707, height: 960 },
  scaleFactor: 1.5,
  rotation: 0,
};
const left = {
  id: 20,
  bounds: { x: -1920, y: 0, width: 1920, height: 1080 },
  scaleFactor: 1,
  rotation: 0,
};
const one = { x: 100, y: 100, width: 400, height: 300 };
const two = { x: -900, y: 50, width: 400, height: 300 };
function setup() {
  let all = [left, primary];
  const screen = {
    getAllDisplays: () => all,
    getPrimaryDisplay: () => primary,
    dipToScreenRect: (_, b) =>
      b.x === 0 ? { ...b, width: 2560, height: 1440 } : b,
  };
  const windows = new Map([
    ["a", { rect: one, owner: 42 }],
    ["b", { rect: two, owner: 43 }],
  ]);
  const driver = {
    windowBounds: (id) => windows.get(id)?.rect,
    windowOwner: (id) => windows.get(id)?.owner,
    visibleWindows: () => [
      { handle: "b", labels: ["Notepad", "Demo - Notepad"] },
    ],
    primaryScreen: () => 0,
  };
  return {
    screen,
    driver,
    windows,
    displays: (value) => {
      all = value;
    },
  };
}

test("#371 explicit secondary reads only the off-focus capture source", () => {
  const { screen, driver } = setup();
  const request = pinTaskDisplay(
    screen,
    driver,
    "Describe the second monitor",
    "a",
  );
  const first = { id: "screen:0:0", display_id: "10", fixture: "MAIN ONLY" };
  const second = {
    id: "screen:1:0",
    display_id: "20",
    fixture: "SECONDARY ONLY",
  };
  assert.equal(request.source([first, second]).fixture, "SECONDARY ONLY");
  assert.equal(request.check().bounds.x, -1920);
  assert.equal(request.hasWindow("a"), false);
  assert.equal(request.hasWindow("b"), true);
  assert.equal(request.source([first]), null);
  assert.equal(request.source([{ id: "screen:1:0", display_id: "" }]), null);
  assert.equal(request.source([second, second]), null);
  assert.deepEqual(displayHint("请描述第二块屏幕"), [2]);
});

test("selects a named app locally, otherwise the foreground; explicit primary wins", () => {
  const { screen, driver } = setup();
  assert.equal(
    pinTaskDisplay(screen, driver, "Find Save in Notepad", "a").check().id,
    20,
  );
  assert.equal(
    pinTaskDisplay(screen, driver, "Describe this", "b").check().id,
    20,
  );
  assert.equal(
    pinTaskDisplay(
      screen,
      driver,
      "Show Notepad on the primary monitor",
      "b",
    ).check().id,
    10,
  );
  assert.throws(
    () => pinTaskDisplay(screen, driver, "Describe monitor 3", "a"),
    /Which screen/,
  );
  const all = driver.visibleWindows;
  driver.visibleWindows = () => [
    ...all(),
    { handle: "a", labels: ["Notepad"] },
  ];
  assert.throws(
    () => pinTaskDisplay(screen, driver, "Read Notepad", "a"),
    /more than one screen/,
  );
});

test("unplug, in-place DPI changes, window moves and recycled handles fail closed", () => {
  const { screen, driver, windows, displays } = setup();
  const explicit = pinTaskDisplay(screen, driver, "screen 2", "a");
  displays([{ ...left, scaleFactor: 1.25 }, primary]);
  assert.throws(() => explicit.source([]), /Display changed/);
  displays([primary]);
  assert.throws(() => explicit.check(), /Display changed/);
  displays([primary, left]);
  const auto = pinTaskDisplay(screen, driver, "Read Notepad", "a");
  windows.set("b", { rect: one, owner: 43 });
  assert.throws(() => auto.check(), /Target window changed/);
  windows.set("b", { rect: two, owner: 44 });
  assert.throws(() => auto.check(), /Target window changed/);
});

test("an unnamed source only maps to the sole display or verifiable primary", () => {
  const { screen, driver, displays } = setup();
  const source = { id: "screen:0:0", display_id: "" };
  displays([primary]);
  assert.equal(
    pinTaskDisplay(screen, driver, "Describe screen", null).source([source]),
    source,
  );
  displays([left, primary]);
  const request = pinTaskDisplay(screen, driver, "screen 1", "a");
  assert.equal(request.source([source]), null);
  assert.equal(
    request.source([{ id: "screen:1:0", display_id: "" }, source]),
    source,
  );
});
