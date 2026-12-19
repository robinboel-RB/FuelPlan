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
    let carbs: Int
    let drink: Int
    let volume: Int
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
        carbs = 0
        drink = 0
        volume = 0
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
        self.carbs = carbs
        self.drink = drink
        self.volume = volume
        self.steps = steps
        self.isCheck = false
        self.name = "FuelPlan \(duration) min"
    }

    var sport: String { cycling ? "Fietsen" : "Lopen" }
    var symbol: String { cycling ? "figure.outdoor.cycle" : "figure.run" }
    var countLabel: String { steps.count == 2 ? "1 seintje" : "\(steps.count - 1) seintjes" }

    // The preview uses the same transitions as Work-out. A combined cue is
    // one position with two marks. There is no cue at the start or finish.
    var timeline: [(fraction: Double, food: Bool, thirst: Bool)] {
        steps.dropFirst().map { step in
            (Double(step.start) / Double(duration),
             carbs > 0 && step.start % carbs == 0,
             drink > 0 && step.start % drink == 0)
        }
    }

    // Only store confirmed user plans. Test activities never replace a saved plan.
    var link: String? {
        guard !isCheck else { return nil }
        return "fuelplanworkout://v1/\(cycling ? "bike" : "run")/\(duration)/\(carbs)/\(drink)/\(volume)"
    }

    private static let foodOptions = [0, 30, 60]
    private static let drinkOptions = [0, 15, 20, 30, 60]
    private static let volumes = [0, 100, 150, 200]

    // Match the web and Android decimal format. A code is just a portable
    // schedule, never a sport, a pairing credential or consent to start.
    var code: String? {
        guard !isCheck, (15...720).contains(duration),
              let f = Self.foodOptions.firstIndex(of: carbs),
              let d = Self.drinkOptions.firstIndex(of: drink),
              let v = Self.volumes.firstIndex(of: volume) else { return nil }
        let payload = duration * 1000 + f * 100 + d * 10 + v
        return String(payload * 100 + payload % 97)
    }

    init?(code: String, cycling: Bool) {
        guard (7...8).contains(code.utf8.count),
              let number = Int(code), number > 0, String(number) == code else { return nil }
        let payload = number / 100
        let duration = payload / 1000
        let f = payload / 100 % 10, d = payload / 10 % 10, v = payload % 10
        guard payload % 97 == number % 100, (15...720).contains(duration),
              Self.foodOptions.indices.contains(f), Self.drinkOptions.indices.contains(d),
              Self.volumes.indices.contains(v) else { return nil }
        self.init(cycling: cycling, duration: duration, carbs: Self.foodOptions[f],
                  drink: Self.drinkOptions[d], volume: Self.volumes[v])
    }

    static func matchesDay(_ lhs: DateComponents, _ rhs: DateComponents) -> Bool {
        guard lhs.year != nil, lhs.month != nil, lhs.day != nil else { return false }
        return lhs.year == rhs.year && lhs.month == rhs.month && lhs.day == rhs.day
    }
}
