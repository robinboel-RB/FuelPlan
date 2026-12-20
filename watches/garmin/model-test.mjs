// Exercise the arithmetic and state transitions written in PlanTimer and its
// unit tests on CI machines without the Garmin compiler. This small, explicit
// translation covers only the syntax below. It cannot verify SDK calls, memory,
// hardware alerts or Monkey C compilation. The simulator tests remain required.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

function read(name, folder = "source") {
  return readFileSync(new URL("./" + folder + "/" + name + ".mc", import.meta.url), "utf8")
    .replace(/\/\/[^\n]*/g, "");
}

const raw = read("PlanTimer", "shared");
const timer = raw.slice(raw.indexOf("class PlanTimer"));
const fields = [...timer.matchAll(/^    (?:private )?var (\w+) = /gm)].map(m => m[1]);
const methods = [...timer.matchAll(/^    function (\w+)\(/gm)].map(m => m[1]);
const instance = new RegExp("(?<![.\\w])(" + fields.concat(methods).join("|") + ")\\b", "g");
const source = timer.split("\n").map(line => {
  if (/^    (?:private )?var /.test(line)) return line.replace(/(?:private )?var /, "");
  if (line.startsWith("    function ")) return line.replace("function ", "");
  return line.replace(instance, "this.$1");
}).join("\n")
  .replace(/(code|value|ms) \/ (\d+)/g, "Math.trunc($1 / $2)")
  .replace(/(code|receipt\[[12]\]) instanceof Lang.Number/g, "Number.isInteger($1)")
  .replace(/text instanceof Lang.String/g, 'typeof text === "string"')
  .replace(/text.toNumber\(\)/g, 'parseInt(text, 10)')
  .replace(/text.length\(\)/g, "text.length")
  .replace(/(stored|receipt) instanceof Lang.Array/g, "Array.isArray($1)")
  .replaceAll(".size()", ".length");

const tests = read("Tests").replace("using Toybox.Activity;", "").replaceAll("(:test)", "").replaceAll(".size()", ".length");
const cases = [...tests.matchAll(/function (\w+)\(logger\)/g)].map(m => m[1]);
const Activity = {
  TIMER_STATE_OFF: 0, TIMER_STATE_STOPPED: 1, TIMER_STATE_PAUSED: 2, TIMER_STATE_ON: 3,
  SPORT_RUNNING: 1, SPORT_CYCLING: 2, SPORT_SWIMMING: 5
};
const suite = runInNewContext(
  'String.prototype.equals = function (x) { return String(this) === x; };\n' +
  source + "\n" + tests + "\n({PlanTimer, " + cases.join(",") + "})", { Activity }
);
for (const name of cases) assert.equal(suite[name](null), true, name);

// All combinations of supported portions and intervals at short and long
// duration boundaries. Check both edges of each active minute.
let plans = 0, minutes = 0;
for (const duration of [1, 15, 16, 45, 60, 75, 76, 90, 92, 120, 150, 151, 180, 600, 1440]) {
  for (const food of [0, 30, 60]) for (const drink of [0, 15, 20, 30, 60]) {
    for (const ml of [0, 100, 150, 200]) {
      if ((food && duration <= 75) || ml * 60 > 600 * drink) continue;
      const data = duration * 1000 + food / 30 * 100 + [0, 15, 20, 30, 60].indexOf(drink) * 10 +
        [0, 100, 150, 200].indexOf(ml);
      const plan = new suite.PlanTimer();
      plan.configure(data * 100 + data % 97);
      assert.equal(plan.planMinutes(), duration);
      assert.equal(plan.foodInterval(), food);
      assert.equal(plan.drinkInterval(), drink);
      plan.identify(100, null);
      for (let m = 0; m <= duration; m++) {
        const eat = !!food && m % food === 0;
        const water = !!drink && m % drink === 0;
        const cue = m > 0 && m < duration && (eat || water);
        const ms = m * 60_000;
        plan.update(ms, Activity.TIMER_STATE_PAUSED);
        assert.equal(plan.notifyNow, false);
        const label = plan.update(ms, Activity.TIMER_STATE_ON);
        assert.equal(plan.notifyNow, cue);
        const firstFood = food ? Math.ceil((m || 1) / food) * food : duration;
        const firstDrink = drink ? Math.ceil((m || 1) / drink) * drink : duration;
        const first = Math.min(firstFood, firstDrink);
        const kind = first >= duration ? 0 : (first === firstFood ? 1 : 0) + (first === firstDrink ? 2 : 0);
        assert.equal(plan.kind, kind);
        assert.equal(plan.seconds, kind ? (first - m) * 60 : 0);
        if (drink) assert.equal(plan.volume(), ml);
        if (food || drink) assert.equal(plan.elapsed, m * 60);
        if (cue) {
          assert.equal(label.includes("30 g"), eat);
          assert.equal(label.includes(ml ? ml + " ml?" : "Dorst?"), water);
          assert.equal(plan.isCurrent(plan.ticket, ms + 9_999, Activity.TIMER_STATE_ON, 100), true);
          assert.equal(plan.isCurrent(plan.ticket, ms + 10_000, Activity.TIMER_STATE_ON, 100), false);
          assert.equal(plan.isCurrent(plan.ticket, ms + 60_000, Activity.TIMER_STATE_ON, 100), false);
          plan.displayed();
        }
        plan.suspend();
        plan.update(ms + 1000, Activity.TIMER_STATE_STOPPED);
        assert.equal(plan.notifyNow, false);
        plan.resume();
        plan.update(ms + 59_999, Activity.TIMER_STATE_ON);
        if (food || drink) assert.equal(plan.elapsed, Math.min(m * 60 + 59, duration * 60));
        assert.equal(plan.notifyNow, false);
        minutes++;
      }
      plans++;
    }
  }
}
console.log("Timer model passed", cases.length, "stories,", plans, "plans,", minutes, "minutes (no Garmin SDK).");
