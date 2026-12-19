import Foundation

func decode(_ text: String) -> Plan? { URL(string: text).flatMap { Plan(url: $0) } }
let prefix = "fuelplanworkout://v1/"
let sample = decode(prefix + "run/120/30/20/150")!
precondition(!sample.cycling)
precondition(sample.steps.map(\.start) == [0, 20, 30, 40, 60, 80, 90, 100])
precondition(sample.steps.map(\.minutes) == [20, 10, 10, 20, 20, 10, 10, 20])
precondition(sample.steps[4].label == "30 g + 150 ml bij dorst")
let hydration = decode(prefix + "bike/51/0/15/0")!
precondition(hydration.cycling && hydration.steps[1].label == "Dorst?")
precondition(hydration.steps.last?.minutes == 6)
let ultra = decode(prefix + "run/4320/60/15/150")!
precondition(ultra.steps.count == 288 && ultra.steps.reduce(0) { $0 + $1.minutes } == 4320)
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
