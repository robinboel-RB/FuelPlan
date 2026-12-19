import Foundation

// The web link and watch presets use the same validated active-time intervals.
// Receiving a link cannot launch a session, grant consent or change a schedule.
struct Plan {
    struct Step {
        let start: Int
        let minutes: Int
        let label: String
    }

    let cycling: Bool
    let duration: Int
    let steps: [Step]
    let isCheck: Bool
    let name: String

    init?(url: URL) {
        let parts = url.pathComponents
        guard parts.count == 6, ["run", "bike"].contains(parts[1]),
              let duration = Int(parts[2]), let carbs = Int(parts[3]),
              let drink = Int(parts[4]), let volume = Int(parts[5]),
              url.absoluteString == "fuelplanworkout://v1/\(parts[1])/\(duration)/\(carbs)/\(drink)/\(volume)"
        else { return nil }
        self.init(cycling: parts[1] == "bike", duration: duration, carbs: carbs,
                  drink: drink, volume: volume)
    }

    // Only the explicit in-app test can construct a plan without real prompts.
    init(checkCycling cycling: Bool) {
        self.cycling = cycling
        duration = 2
        isCheck = true
        name = "FuelPlan TEST 2 min"
        steps = [Step(start: 0, minutes: 1, label: "Start test"),
                 Step(start: 1, minutes: 1, label: "TEST · seintje")]
    }

    static func onWatch(adult: Bool, cycling: Bool, duration: Int, carbs: Int, drink: Int, volume: Int) -> Plan? {
        guard adult, (15...720).contains(duration) else { return nil }
        return Plan(cycling: cycling, duration: duration, carbs: duration > 75 ? carbs : 0,
                    drink: drink, volume: drink == 0 ? 0 : volume)
    }

    private init?(cycling: Bool, duration: Int, carbs: Int, drink: Int, volume: Int) {
        guard (1...4320).contains(duration), [0, 30, 60].contains(carbs),
              duration > 75 || carbs == 0,
              [0, 15, 20, 30, 60].contains(drink),
              [0, 100, 150, 200].contains(volume),
              volume * 60 <= drink * 600 else { return nil }

        // A step name appears at the START of a work interval, never at the
        // finish. A coincident food and fluid check is one transition.
        var steps = [Step]()
        var previous = 0
        var label = "Start"
        for minute in 1...duration {
            let food = carbs > 0 && minute % carbs == 0
            let water = drink > 0 && minute % drink == 0
            guard food || water || minute == duration else { continue }
            steps.append(Step(start: previous, minutes: minute - previous, label: label))
            previous = minute
            var actions = [String]()
            if food { actions.append("30 g") }
            if water { actions.append(volume == 0 ? "Dorst?" : "\(volume) ml bij dorst") }
            label = actions.joined(separator: " + ")
        }
        guard steps.count > 1 else { return nil }
        self.cycling = cycling
        self.duration = duration
        self.steps = steps
        self.isCheck = false
        self.name = "FuelPlan \(duration) min"
    }

    static func matchesDay(_ lhs: DateComponents, _ rhs: DateComponents) -> Bool {
        guard lhs.year != nil, lhs.month != nil, lhs.day != nil else { return false }
        return lhs.year == rhs.year && lhs.month == rhs.month && lhs.day == rhs.day
    }
}
