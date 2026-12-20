// Render the actual PlanFace branches against conservative text metrics. The
// native SDK is still needed for device fonts, colours and firmware clipping.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const Graphics = {
  FONT_XTINY: 0, FONT_TINY: 1, FONT_SMALL: 2, FONT_MEDIUM: 3, FONT_LARGE: 4, FONT_NUMBER_MEDIUM: 6,
  COLOR_BLACK: 0, COLOR_WHITE: 0xffffff,
  TEXT_JUSTIFY_CENTER: 1, TEXT_JUSTIFY_VCENTER: 2
};
const WatchUi = { DataField: { OBSCURE_LEFT: 1, OBSCURE_TOP: 2, OBSCURE_RIGHT: 4, OBSCURE_BOTTOM: 8 } };
const model = readFileSync(new URL("./shared/PlanFace.mc", import.meta.url), "utf8")
  .replace(/\/\/[^\n]*/g, "").replaceAll("using Toybox.Graphics;", "").replaceAll("using Toybox.WatchUi;", "")
  .split("\n").map(line => line.startsWith("    function ") ? line.replace("function ", "") :
    line.replace(/\b(clock|line|marks|timeline)\(/g, "this.$1(")).join("\n")
  .replace(/(seconds|timer.elapsed) \/ 60/g, "Math.trunc($1 / 60)").replaceAll(".length()", ".length");
const face = runInNewContext("String.prototype.equals = function(x){return String(this)===x};\n" + model +
  "\nnew PlanFace()", { Graphics, WatchUi });
assert.equal(face.clock(1), "0:01");
assert.equal(face.clock(60), "1:00");
assert.equal(face.clock(3599), "59:59");
assert.equal(face.clock(3600), "60:00");

const states = [
  // Message, cue type, seconds left, elapsed seconds, portion, duration, food and drink intervals.
  ["20 min",2,1200,0], ["1 min",3,1,3599], ["60 min",1,3600,0,0,120,60,0], ["Test 1m",4,59,1,0,2,0,0],
  ["30 g",1,0,1800,0,92,30,20], ["150 ml?",2,0,1200], ["Dorst?",2,0,1200,0], ["30 g + 150 ml?",3,0,3600],
  ["30 g + Dorst?",3,0,3600,0], ["TEST",4,0,60,0,2,0,0], ["Pauze"], ["Uit"], ["Start"], ["Klaar",0,0,6500],
  ["Einde",0,0,7200], ["Vervallen"], ["Code?"], ["--"],
  ["Einde",0,0,86400,100,1440,30,15], ["1 min",2,1,899,0,16,0,15]
];

let screens = 0;
for (const size of [260,416,454]) {
  const layouts = [
    [size,size,15], [size,size,0], [size,size/2,7], [size,size/2,13],
    [size/2,size/2,3], [size/2,size/2,6], [size/2,size/2,9], [size/2,size/2,12],
    [size,size/3,5], [size/2,size/4,3], [size/2,size/4,12]
  ];
  for (const [w,h,flags] of layouts) for (const bg of [0,0xffffff]) {
    const full = w === size && h === size;
    for (const [message,kind=0,seconds=0,elapsed=0,volume=150,duration=120,food=60,drink=20] of states) {
      const lines = [];
      const bars = [], ticks = [];
      let colour = bg;
      function record(list,x,y,a,b) {
        assert(full && a > 0 && b > 0 && colour !== bg, message);
        assert(Math.hypot(Math.abs(x+a/2-w/2)+a/2, Math.abs(y+b/2-h/2)+b/2) < size*0.45);
        assert(lines.at(-1).end <= y, message);
        list.push({x,y,a,b,colour});
      }
      const dc = {
        getWidth: () => w, getHeight: () => h,
        getFontHeight: f => Math.floor([0.075,0.09,0.11,0.13,0.15,0.18,0.24][f] * size),
        getTextWidthInPixels: (s,f) => Math.ceil((s.length - (s.split(" ").length - 1) * 0.42) *
          dc.getFontHeight(f) * (f === 6 ? 0.56 : 0.5)),
        clear(){}, setColor(f,b){ colour = f; assert.equal(b,bg); },
        fillRectangle(x,y,a,b){ record(ticks,x,y,a,b); },
        fillRoundedRectangle(x,y,a,b,r){ assert(r > 0 && 2*r <= Math.min(a,b)); record(bars,x,y,a,b); },
        drawText(x,y,f,text,align){
          const dx=dc.getTextWidthInPixels(text,f)/2, dy=dc.getFontHeight(f)/2;
          assert.equal(align,3);
          assert.notEqual(colour,bg);
          assert(x-dx>=0 && x+dx<=w && y-dy>=0 && y+dy<=h, message);
          if (full) assert(Math.hypot(dx+Math.abs(w/2-x),dy+Math.abs(h/2-y)) < size*0.45, text);
          if (lines.length) assert(lines.at(-1).end<=y-dy, message);
          lines.push({text,start:y-dy,end:y+dy});
        }
      };
      face.draw(dc, bg, flags, message, message === "Vervallen" || message === "--" ? null :
        { kind, seconds, elapsed, volume:()=>volume, planCode:()=>12022239, planMinutes:()=>duration,
          foodInterval:()=>food, drinkInterval:()=>drink });
      assert(lines.length>0, message);
      if (full && (kind || ["Start","Klaar","Einde"].includes(message))) {
        const [track] = bars, cursor = bars.at(-1);
        assert(track.a > size * 0.6 && track.b < size * 0.03);
        const travelled = track.a * elapsed / (duration * 60);
        assert(Math.abs(cursor.x + cursor.a/2 - track.x - travelled) < 0.001);
        if (travelled >= track.b) {
          assert.equal(bars.length,3);
          assert.equal(bars[1].x,track.x);
          assert.equal(bars[1].a,travelled);
        } else assert.equal(bars.length,2);
        let i=0;
        for (const [spacing,below] of [[food,false],[drink,true],[kind === 4 ? 1 : 0,false]]) {
          for (let m=spacing; m>0 && m<duration; m+=spacing) {
            const mark=ticks[i++];
            assert(Math.abs(mark.x + mark.a/2 - track.x - track.a*m/duration) < 0.001);
            assert(below ? mark.y >= track.y+track.b : mark.y+mark.b <= track.y);
            assert(mark.y+mark.b <= lines.at(-1).start);
          }
        }
        assert.equal(ticks.length,i);
        assert.equal(lines.at(-1).text.replaceAll(" ","").replace("min",""), Math.trunc(elapsed/60)+"/"+duration);
      } else assert.equal(ticks.length + bars.length,0);
      if (full) {
        assert.equal(lines[1].text, seconds ? face.clock(seconds) : kind === 3 ? "30 g" :
          message === "150 ml?" ? "150 ml" : message);
        if (kind === 3 && !seconds) assert.equal(lines[2].text, volume ? "150 ml bij dorst" : "Dorst?");
      } else {
        if (kind === 3 && !seconds && lines.length === 2) {
          assert.equal(lines[0].text, "30 g");
          assert(lines[1].text.includes("?"));
        }
      }
      screens++;
    }
  }
}
console.log("Layout model passed", screens, "field and alert views (no Garmin SDK).");
