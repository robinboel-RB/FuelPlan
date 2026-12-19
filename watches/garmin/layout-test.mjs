// Render the actual PlanFace branches against conservative text metrics. The
// native SDK is still needed for device fonts, colours and firmware clipping.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const Graphics = {
  FONT_XTINY: 0, FONT_TINY: 1, FONT_SMALL: 2, FONT_MEDIUM: 3, FONT_LARGE: 4, FONT_NUMBER_MEDIUM: 6,
  COLOR_BLACK: 0, COLOR_WHITE: 0xffffff,
  TEXT_JUSTIFY_CENTER: 1, TEXT_JUSTIFY_VCENTER: 2, ARC_CLOCKWISE: 1
};
const WatchUi = { DataField: { OBSCURE_LEFT: 1, OBSCURE_TOP: 2, OBSCURE_RIGHT: 4, OBSCURE_BOTTOM: 8 } };
const model = readFileSync(new URL("./source/PlanFace.mc", import.meta.url), "utf8")
  .replace(/\/\/[^\n]*/g, "").replaceAll("using Toybox.Graphics;", "").replaceAll("using Toybox.WatchUi;", "")
  .split("\n").map(line => line.startsWith("    function ") ? line.replace("function ", "") :
    line.replace(/\b(clock|line)\(/g, "this.$1(")).join("\n")
  .replace("seconds / 60", "Math.trunc(seconds / 60)").replaceAll(".length()", ".length");
const face = runInNewContext("String.prototype.equals = function(x){return String(this)===x};\n" + model +
  "\nnew PlanFace()", { Graphics, WatchUi });
assert.equal(face.clock(1), "0:01");
assert.equal(face.clock(60), "1:00");
assert.equal(face.clock(3599), "59:59");
assert.equal(face.clock(3600), "60:00");

const states = [
  ["20 min",2,1200,0], ["1 min",3,1,49], ["60 min",1,3600,0], ["Test 1m",4,59,1],
  ["30 g",1,0,33], ["150 ml?",2,0,16], ["Dorst?",2,0,16,0], ["30 g + 150 ml?",3,0,50],
  ["30 g + Dorst?",3,0,50,0], ["TEST",4,0,50], ["Pauze"], ["Uit"], ["Start"], ["Klaar"],
  ["Einde",0,0,100], ["Vervallen"], ["Code?"], ["--"]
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
    for (const [message,kind=0,seconds=0,percent=0,volume=150] of states) {
      const lines = [];
      const arcs = [];
      let pen = 1, colour = bg;
      const dc = {
        getWidth: () => w, getHeight: () => h,
        getFontHeight: f => Math.floor([0.075,0.09,0.11,0.13,0.15,0.18,0.24][f] * size),
        getTextWidthInPixels: (s,f) => Math.ceil((s.length - (s.split(" ").length - 1) * 0.42) *
          dc.getFontHeight(f) * (f === 6 ? 0.56 : 0.5)),
        clear(){}, setColor(f,b){ colour = f; assert.equal(b,bg); },
        setPenWidth(n){ pen=n; },
        drawArc(x,y,r,dir,start,end){
          assert(full && r + pen / 2 <= size / 2 && dir === 1 && start !== end);
          arcs.push([start,end]);
        },
        fillRoundedRectangle(x,y,a,b,r){ assert(full && x+a <= w && y+b <= h && r>0); },
        drawText(x,y,f,text,align){
          const dx=dc.getTextWidthInPixels(text,f)/2, dy=dc.getFontHeight(f)/2;
          assert.equal(align,3);
          assert.notEqual(colour,bg);
          assert(x-dx>=0 && x+dx<=w && y-dy>=0 && y+dy<=h, message);
          if (full) assert(Math.hypot(dx+Math.abs(w/2-x),dy+Math.abs(h/2-y)) < size*0.45, text);
          if (lines.length) assert(lines.at(-1).end<=y-dy, message);
          lines.push({text,end:y+dy});
        }
      };
      face.draw(dc, bg, flags, message, message === "Vervallen" || message === "--" ? null :
        { kind, seconds, percent, volume:()=>volume });
      assert(lines.length>0, message);
      assert.equal(pen,1);
      if (full) {
        assert.equal(arcs.length, percent>0 ? 2 : 1);
        assert.equal(lines[1].text, seconds ? face.clock(seconds) : kind === 3 ? "30 g" :
          message === "150 ml?" ? "150 ml" : message);
        if (kind === 3 && !seconds) assert.equal(lines[2].text, volume ? "150 ml bij dorst" : "Dorst?");
      } else {
        assert.equal(arcs.length,0);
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
