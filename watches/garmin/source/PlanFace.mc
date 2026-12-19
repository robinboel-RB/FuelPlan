using Toybox.Graphics;
using Toybox.WatchUi;

// A shared, stateless renderer for the activity page and full-screen alert.
// Every line is measured against the device fonts before it is drawn.
class PlanFace {
    function initialize() {}

    function line(dc, x, y, width, height, text, largest) {
        for (var font = largest; font >= Graphics.FONT_XTINY; font--) {
            if (dc.getFontHeight(font) <= height && dc.getTextWidthInPixels(text, font) <= width) {
                dc.drawText(x, y, font, text, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
                return true;
            }
        }
        return false;
    }

    function clock(seconds) {
        var minutes = seconds / 60;
        var tail = seconds % 60;
        return minutes.toString() + (tail < 10 ? ":0" : ":") + tail.toString();
    }

    function draw(dc, bg, flags, message, timer) {
        var w = dc.getWidth();
        var h = dc.getHeight();
        var dark = bg == Graphics.COLOR_BLACK;
        var ink = dark ? Graphics.COLOR_WHITE : Graphics.COLOR_BLACK;
        var lime = dark ? 0xCCFF55 : 0x005500;
        var blue = dark ? 0x88DDFF : 0x004488;
        var kind = timer == null ? 0 : timer.kind;
        var accent = kind == 2 ? blue : lime;
        var counting = kind != 0 && timer.seconds > 0;
        var title = "FuelPlan";
        var value = message;
        var detail = "";
        var brief = message;
        var extra = "";
        if (kind > 0) {
            var volume = timer.volume();
            var water = volume > 0 ? volume.toString() + " ml" : "Dorst?";
            title = kind == 1 ? "Eten" : kind == 2 ? "Dorstcheck" : kind == 3 ? "Eten + dorst" : "Polstest";
            if (counting) {
                value = clock(timer.seconds);
                detail = kind == 1 ? "30 g" : kind == 2 ? water :
                    kind == 3 ? "30 g + " + water : "Testsignaal";
                if (volume > 0 && (kind == 2 || kind == 3)) { detail += "?"; }
                extra = kind == 3 ? "Eten + dorst" : (kind == 2 ? "Dorst?" : "");
                brief = value;
            } else if (kind == 1) {
                title = "Nu eten";
                detail = "Koolhydraten";
            } else if (kind == 2) {
                value = water;
                detail = volume > 0 ? "Bij dorst" : "Drink op dorst";
                brief = "Dorst?";
            } else if (kind == 3) {
                title = "Nu eten";
                value = "30 g";
                detail = volume > 0 ? water + " bij dorst" : "Dorst?";
                brief = "30g+?";
                extra = "Dorst?";
            } else {
                detail = "Seintje";
            }
        } else if (message.equals("Uit")) {
            detail = "Geen plan";
        } else if (message.equals("Code?")) {
            detail = "Check plancode";
        } else if (message.equals("Start")) {
            detail = "Plan klaar";
        } else if (message.equals("Klaar")) {
            detail = "Geen seintjes meer";
        } else if (message.equals("Einde")) {
            detail = "Plan afgelopen";
        } else if (message.equals("Vervallen")) {
            brief = "--";
            accent = ink;
        }

        dc.setColor(ink, bg);
        dc.clear();
        // Full round watch face. Never draw the perimeter in shared fields.
        var allEdges = WatchUi.DataField.OBSCURE_LEFT | WatchUi.DataField.OBSCURE_RIGHT |
            WatchUi.DataField.OBSCURE_TOP | WatchUi.DataField.OBSCURE_BOTTOM;
        if ((flags == 0 || flags == allEdges) && w >= 210 && h >= 210 && w * 8 <= h * 10 && h * 8 <= w * 10) {
            var side = w < h ? w : h;
            var cx = w / 2;
            var cy = h / 2;
            var radius = side * 46 / 100;
            var weight = side / 36;
            dc.setPenWidth(weight);
            dc.setColor(dark ? 0x335544 : 0xCCCCCC, bg);
            dc.drawArc(cx, cy, radius, Graphics.ARC_CLOCKWISE, 240, 300);
            var pct = timer == null ? 0 : timer.percent;
            if (pct > 0) {
                dc.setColor(accent, bg);
                // Equal start and end angles would draw an entire circle.
                dc.drawArc(cx, cy, radius, Graphics.ARC_CLOCKWISE, 240, (600 - pct * 3) % 360);
            }
            dc.setPenWidth(1);
            dc.setColor(accent, bg);
            var band = side * 27 / 100;
            line(dc, cx, cy - side * 22 / 100, side * 62 / 100, side * 15 / 100, title, Graphics.FONT_SMALL);
            dc.setColor(ink, bg);
            var number = Graphics.FONT_NUMBER_MEDIUM;
            if (counting && dc.getTextWidthInPixels(value, number) <= side * 8 / 10 &&
                    dc.getFontHeight(number) <= band) {
                dc.drawText(cx, cy, number, value, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            } else {
                line(dc, cx, cy, side * 8 / 10, band, value, Graphics.FONT_LARGE);
            }
            if (detail.length() > 0) {
                if (kind == 3 && !counting) { dc.setColor(blue, bg); }
                var lower = cy + side * 22 / 100;
                if (!line(dc, cx, lower, side * 63 / 100, side * 14 / 100, detail, Graphics.FONT_SMALL) &&
                        extra.length() > 0) {
                    line(dc, cx, lower, side * 63 / 100, side * 14 / 100, extra, Graphics.FONT_TINY);
                }
            }
            dc.setColor(accent, bg);
            dc.fillRoundedRectangle(cx - side / 14, cy + side * 37 / 100, side / 7, weight, weight / 2);
            return;
        }

        // Garmin indicates which edges are cut away on the selected page.
        // Shift a compact field toward the watch centre and prioritise its value.
        var left = (flags & WatchUi.DataField.OBSCURE_LEFT) != 0 ? w / 5 : 2;
        var right = (flags & WatchUi.DataField.OBSCURE_RIGHT) != 0 ? w / 5 : 2;
        var top = (flags & WatchUi.DataField.OBSCURE_TOP) != 0 ? h / 5 : 1;
        var bottom = (flags & WatchUi.DataField.OBSCURE_BOTTOM) != 0 ? h / 5 : 1;
        var width = w - left - right;
        var height = h - top - bottom;
        var x = left + width / 2;
        var y = top + height / 2;
        if (kind > 0 && !counting) { value = message; }
        var labelHeight = dc.getFontHeight(Graphics.FONT_XTINY);
        if (height >= 2 * labelHeight + 4) {
            dc.setColor(accent, bg);
            var row = top + labelHeight / 2;
            if (kind == 3 && !counting) {
                // Both parts keep a separate legible line in a quarter field.
                if (line(dc, x, row, width, labelHeight, "30 g", Graphics.FONT_XTINY)) {
                    value = timer.volume() > 0 ? timer.volume().toString() + " ml?" : "Dorst?";
                    brief = "Dorst?";
                    height -= labelHeight;
                    y = top + labelHeight + height / 2;
                    ink = blue;
                }
            } else if (line(dc, x, row, width, labelHeight, title, Graphics.FONT_XTINY)) {
                height -= labelHeight;
                y = top + labelHeight + height / 2;
            }
        }
        dc.setColor(ink, bg);
        if (!line(dc, x, y, width, height, value, Graphics.FONT_LARGE) &&
            !line(dc, x, y, width, height, brief, Graphics.FONT_SMALL)) {
            var shortText = counting ? message : (kind == 3 ? "E+D" : "--");
            line(dc, x, y, width, height, shortText, Graphics.FONT_TINY);
        }
    }
}
