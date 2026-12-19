import Foundation

func decode(_ text: String) -> Plan? { URL(string: text).flatMap { Plan(url: $0) } }
let prefix = "fuelplanworkout://v1/"
let sample = decode(prefix + "run/120/30/20/150")!
precondition(!sample.cycling)
precondition(sample.steps.map(\.start) == [0, 20, 30, 40, 60, 80, 90, 100])
precondition(sample.steps.map(\.minutes) == [20, 10, 10, 20, 20, 10, 10, 20])
precondition(sample.steps[4].label == "30 g + 150 ml bij dorst")
precondition(sample.timeline.count == 7)
precondition(sample.timeline[3].fraction == 0.5 && sample.timeline[3].food && sample.timeline[3].thirst)
precondition(sample.timeline[1].food && !sample.timeline[1].thirst)
let odd = decode(prefix + "run/92/30/20/150")!
precondition(odd.timeline.map { $0.fraction } == [20, 30, 40, 60, 80, 90].map { Double($0) / 92 })
let hydration = decode(prefix + "bike/51/0/15/0")!
precondition(hydration.cycling && hydration.steps[1].label == "Dorst?")
precondition(hydration.timeline.allSatisfy { !$0.food && $0.thirst })
precondition(hydration.steps.last?.minutes == 6)
let ultra = decode(prefix + "run/4320/60/15/150")!
precondition(ultra.steps.count == 288 && ultra.steps.reduce(0) { $0 + $1.minutes } == 4320)
precondition(ultra.timeline.count == 287 && ultra.timeline.allSatisfy { $0.fraction > 0 && $0.fraction < 1 })
for invalid in ["run/120/30/15/200", "run/120/30/0/100", "run/0/0/0/0", "bike/75/30/0/0",
                "run/120/30/0/0?redirect=1", "run/12/0/15/100", "run/4321/60/15/150",
                "bike/120/10/0/0", "bike/120/30/19/0", "run/120/0/0/0", "other/120/30/0/0",
                "run/120/30/0", "run/120/30/0/0/extra"] {
    precondition(decode(prefix + invalid) == nil)
}
precondition(decode("https://v1/run/120/30/0/0") == nil)
print("Apple plan checks passed")
let example = Summary(sport: .running, start: Date(timeIntervalSince1970: 0), seconds: 123, meters: 876.5)
precondition(example.tcx.contains("<Lap StartTime=\"1970-01-01T00:00:00Z\"><TotalTimeSeconds>123</TotalTimeSeconds><DistanceMeters>876.5</DistanceMeters></Lap>"))
precondition(example.tcx.contains("Activity Sport=\"Running\""))
precondition(!example.tcx.contains(example.id.uuidString))
let missing = Summary(sport: .cycling, start: Date(), seconds: 120, meters: nil)
precondition(!missing.tcx.contains("DistanceMeters"))
precondition(missing.tcx.contains("Activity Sport=\"Biking\""))
print("Apple TCX checks passed")

// The manually selected watch preset and the phone transfer must produce
// exactly the same active-time cues without any clock-time dependency.
let watch = Plan.onWatch(adult: true, cycling: false, duration: 120, carbs: 30, drink: 20, volume: 150)!
precondition(watch.steps.map(\.start) == sample.steps.map(\.start))
precondition(watch.steps.map(\.minutes) == sample.steps.map(\.minutes))
precondition(watch.steps.map(\.label) == sample.steps.map(\.label))
precondition(!watch.isCheck && !watch.cycling)
let check = Plan(checkCycling: true)
precondition(check.steps.map(\.start) == [0, 1] && check.duration == 2 && check.isCheck)
precondition(check.steps.allSatisfy { !$0.label.contains("30 g") && !$0.label.contains("ml") })
precondition(Plan.onWatch(adult: false, cycling: true, duration: 110, carbs: 30, drink: 20, volume: 150) == nil)
precondition(Plan.onWatch(adult: true, cycling: true, duration: 60, carbs: 30, drink: 0, volume: 0) == nil)
precondition(Plan.onWatch(adult: true, cycling: true, duration: 60, carbs: 30, drink: 15, volume: 200) == nil)
let short = Plan.onWatch(adult: true, cycling: true, duration: 60, carbs: 30, drink: 15, volume: 0)!
precondition(short.cycling && short.steps.map(\.label) == ["Start", "Dorst?", "Dorst?", "Dorst?"])
for duration in stride(from: 15, through: 720, by: 5) {
    for food in [0, 30, 60] {
        for drink in [0, 15, 20, 30, 60] {
            let item = Plan.onWatch(adult: true, cycling: false, duration: duration, carbs: food, drink: drink, volume: 150)
            let expected = (1..<duration).filter {
                (duration > 75 && food > 0 && $0 % food == 0) || (drink > 0 && $0 % drink == 0)
            }
            if expected.isEmpty { precondition(item == nil) }
            else {
                precondition(item!.steps.map(\.start) == [0] + expected)
                precondition(item!.steps.reduce(0) { $0 + $1.minutes } == duration)
            }
        }
    }
}
let date = DateComponents(year: 2027, month: 1, day: 1)
precondition(Plan.matchesDay(date, DateComponents(year: 2027, month: 1, day: 1, hour: 12)))
precondition(!Plan.matchesDay(date, DateComponents(year: 2027, month: 1, day: 2)))
precondition(!Plan.matchesDay(DateComponents(), DateComponents()))
print("Apple wrist presets, test activity and day selection passed")

// Decimal transfer is a passive preview. Entering a plan never infers a sport.
precondition(!watch.isCheck && watch.link == prefix + "run/120/30/20/150")
precondition(check.link == nil && check.code == nil && ultra.code == nil)
precondition(Plan(code: "2001028", cycling: false)?.steps.last?.start == 15)
precondition(Plan(code: "12020017", cycling: true)?.sport == "Fietsen")
precondition(Plan(code: "12020017", cycling: false)?.sport == "Lopen")
precondition(Plan(code: "12020017", cycling: false)?.countLabel == "1 seintje")
for badCode in ["2001029", "02001028", " 2001028", "0000000", "+2001028", "1.2", "123456789", "-2001028"] {
    precondition(Plan(code: badCode, cycling: false) == nil)
}
for payload in [14010, 721010, 120300, 120050, 120014, 120013, 75110, 120000, 120101] {
    precondition(Plan(code: String(payload * 100 + payload % 97), cycling: true) == nil)
}
var roundTrips = 0
for duration in 15...720 {
    for food in [0, 30, 60] {
        for drink in [0, 15, 20, 30, 60] {
            for volume in [0, 100, 150, 200] {
                guard let p = decode(prefix + "run/\(duration)/\(food)/\(drink)/\(volume)") else { continue }
                let encoded = p.code!
                let restored = Plan(code: encoded, cycling: false)!
                precondition(restored.link == p.link)
                precondition(restored.steps.map(\.start) == p.steps.map(\.start))
                precondition(restored.steps.map(\.label) == p.steps.map(\.label))
                roundTrips += 1
            }
        }
    }
}
precondition(roundTrips == 30955)
print("Apple Watch decimal round trips including exact 92-minute plans:", roundTrips)
