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

    // Plot only real transitions, strictly between start and finish. The two
    // lanes keep a combined cue visible even on a monochrome display.
    function marks(dc, x, y, width, height, duration, interval) {
        if (interval <= 0) { return; }
        var weight = width * interval / (duration * 2);
        if (weight < 1) { weight = 1; }
        if (weight > height / 2) { weight = height / 2; }
        for (var minute = interval; minute < duration; minute += interval) {
            var pos = x + width * minute / duration;
            dc.fillRectangle(pos - weight / 2, y, weight, height);
        }
    }

    function timeline(dc, cx, cy, side, timer, ink, bg, lime, blue) {
        var duration = timer.planMinutes();
        var width = side * 64 / 100;
        var x = cx - width / 2;
        var y = cy + side * 26 / 100;
        var radius = side / 100;
        var tick = side / 40;
        var progress = width * timer.elapsed / (duration * 60);
        dc.setColor(bg == Graphics.COLOR_BLACK ? 0x556666 : 0xAAAAAA, bg);
        dc.fillRoundedRectangle(x, y - radius, width, 2 * radius, radius);
        dc.setColor(lime, bg);
        if (progress >= 2 * radius) {
            dc.fillRoundedRectangle(x, y - radius, progress, 2 * radius, radius);
        }
        marks(dc, x, y - radius - tick - 1, width, tick, duration, timer.foodInterval());
        dc.setColor(blue, bg);
        marks(dc, x, y + radius + 1, width, tick, duration, timer.drinkInterval());
        dc.setColor(ink, bg);
        if (timer.kind == 4) {
            marks(dc, x, y - radius - tick - 1, width, tick, duration, 1);
        }
        dc.fillRoundedRectangle(x + progress - radius, y - 2 * radius, 2 * radius, 4 * radius, radius);
        var minutes = (timer.elapsed / 60).toString();
        var label = minutes + "/" + duration.toString() + " min";
        var bottom = cy + side * 35 / 100;
        if (!line(dc, cx, bottom, side * 43 / 100, side * 8 / 100, label, Graphics.FONT_XTINY)) {
            line(dc, cx, bottom, side * 43 / 100, side * 8 / 100, minutes + "/" + duration.toString(), Graphics.FONT_XTINY);
        }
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
            detail = timer == null ? "Plan klaar" :
                timer.planCode() == 1 ? "Polstest" : "Code " + timer.planCode().toString();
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
        // Full watch face. Keep the track clear of the curved screen edges.
        var allEdges = WatchUi.DataField.OBSCURE_LEFT | WatchUi.DataField.OBSCURE_RIGHT |
            WatchUi.DataField.OBSCURE_TOP | WatchUi.DataField.OBSCURE_BOTTOM;
        if ((flags == 0 || flags == allEdges) && w >= 210 && h >= 210 && w * 8 <= h * 10 && h * 8 <= w * 10) {
            var side = w < h ? w : h;
            var cx = w / 2;
            var cy = h / 2;
            var showPlan = timer != null && timer.planMinutes() > 0 &&
                (kind > 0 || message.equals("Start") || message.equals("Klaar") || message.equals("Einde"));
            var middle = showPlan ? cy - side * 7 / 100 : cy;
            dc.setColor(accent, bg);
            var band = side * 27 / 100;
            line(dc, cx, middle - side * 21 / 100, side * 55 / 100, side * 14 / 100, title, Graphics.FONT_SMALL);
            dc.setColor(ink, bg);
            var number = Graphics.FONT_NUMBER_MEDIUM;
            if (counting && dc.getTextWidthInPixels(value, number) <= side * 8 / 10 &&
                    dc.getFontHeight(number) <= band) {
                dc.drawText(cx, middle, number, value, Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
            } else {
                line(dc, cx, middle, side * 8 / 10, band, value, Graphics.FONT_LARGE);
            }
            if (detail.length() > 0) {
                if (kind == 3 && !counting) { dc.setColor(blue, bg); }
                var lower = middle + side * 21 / 100;
                if (!line(dc, cx, lower, side * 63 / 100, side * 14 / 100, detail, Graphics.FONT_SMALL) &&
                        extra.length() > 0) {
                    line(dc, cx, lower, side * 63 / 100, side * 14 / 100, extra, Graphics.FONT_TINY);
                }
            }
            if (showPlan) { timeline(dc, cx, cy, side, timer, ink, bg, lime, blue); }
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
